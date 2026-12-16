/**
 * DỊCH VỤ ĐỒNG BỘ 2 CHIỀU (OFFLINE-FIRST) GIỮA TRÌNH DUYỆT & SUPABASE
 * - Tự động gom toàn bộ dữ liệu cư dân (Ví Sao, Tim, Huy hiệu, Skin, Trang trí nhà,
 *   Mini-Game, Nhiệm vụ ngày, Truyện sưu tầm, Lời chúc) để đồng bộ lên bảng `profiles` & `daily_progress`.
 * - Hỗ trợ di trú dữ liệu `localStorage` cũ lên Cloud ở lần đăng nhập đầu tiên.
 */

import {
  isSupabaseConfigured,
  loadSupabaseSession,
  fetchMyProfileFromCloud,
  upsertMyProfileToCloud,
  fetchDailyProgressFromCloud,
  upsertDailyProgressToCloud,
} from './supabaseClient';
import { getTodayDateString } from '../utils/storage';
import { loadHouseDecorState, hydrateHouseDecorState } from '../utils/houseDecorService';
import {
  getStarBalance,
  setStarBalance,
  getTodayPlayStoreSnapshot,
  hydrateTodayPlayStore,
  getPurchasedMiniGameUnlocks,
  hydratePurchasedMiniGameUnlocks,
} from '../utils/miniGameEconomy';
import { getOrCreateDeviceId, getCachedClientIp } from '../utils/userAuthService';

export function canSyncWithCloud(resident) {
  if (!isSupabaseConfigured) return false;
  if (!resident?.isLoggedIn || resident?.testPresetType) return false;
  return Boolean(loadSupabaseSession()?.user?.id);
}

/**
 * Kiểm tra hồ sơ trên Cloud đã có tiến độ thật chưa (hay mới là dòng mặc định vừa tạo).
 */
export function hasMeaningfulCloudProgress(cloudProfile) {
  if (!cloudProfile) return false;
  const decorOwned = Array.isArray(cloudProfile.house_decor?.ownedIds)
    ? cloudProfile.house_decor.ownedIds.length
    : 0;
  const savedStarsCount = Array.isArray(cloudProfile.saved_stars)
    ? cloudProfile.saved_stars.length
    : 0;
  const collectedComicsCount = Array.isArray(cloudProfile.collected_comics)
    ? cloudProfile.collected_comics.length
    : 0;
  const unlockedGamesCount = Array.isArray(cloudProfile.unlocked_minigames)
    ? cloudProfile.unlocked_minigames.length
    : 0;
  const moodCount = Array.isArray(cloudProfile.mood_calendar)
    ? cloudProfile.mood_calendar.length
    : 0;

  return Boolean(
    (Number(cloudProfile.town_hearts) || 0) > 0 ||
      (Number(cloudProfile.total_quests_completed) || 0) > 0 ||
      (Number(cloudProfile.daily_streak) || 0) > 0 ||
      (typeof cloudProfile.star_balance === 'number' && cloudProfile.star_balance !== 100) ||
      decorOwned > 0 ||
      savedStarsCount > 0 ||
      collectedComicsCount > 0 ||
      unlockedGamesCount > 0 ||
      moodCount > 0
  );
}

export function buildProfileCloudPayload({
  resident,
  residentStats,
  dailyQuestsState,
  collectedComics,
}) {
  const houseDecor = loadHouseDecorState();
  const unlockedMiniGames = getPurchasedMiniGameUnlocks();
  const starBalance = getStarBalance();
  const deviceId = getOrCreateDeviceId();
  const lastIp = getCachedClientIp();

  return {
    username: resident?.username || resident?.nickname || null,
    nickname: resident?.nickname || resident?.username || 'Bạn nhỏ đáng yêu',
    avatar_choice: resident?.avatarChoice || 'user_character',
    star_balance: starBalance,
    town_hearts: Math.max(0, Number(resident?.townHearts) || 0),
    daily_streak: Math.max(0, Number(dailyQuestsState?.dailyStreak) || 0),
    total_quests_completed: Math.max(0, Number(dailyQuestsState?.totalQuestsCompleted) || 0),
    last_streak_date: dailyQuestsState?.lastStreakDate || null,
    unlocked_skins: Array.isArray(residentStats?.unlockedSkins)
      ? residentStats.unlockedSkins.map((s) => s.id)
      : [],
    earned_badges: Array.isArray(residentStats?.unlockedBadges)
      ? residentStats.unlockedBadges.map((b) => b.id)
      : [],
    explored_actions: Array.isArray(resident?.claimedDailyRewards)
      ? resident.claimedDailyRewards.slice(-40)
      : [],
    house_decor: houseDecor,
    unlocked_minigames: unlockedMiniGames,
    minigame_stats: {
      exploredActionsCount: Math.max(0, Number(resident?.exploredActionsCount) || 0),
    },
    saved_stars: Array.isArray(resident?.savedStars) ? resident.savedStars.slice(0, 10) : [],
    collected_comics: Array.isArray(collectedComics) ? collectedComics : [],
    mood_calendar: Array.isArray(resident?.moodCalendar) ? resident.moodCalendar.slice(-90) : [],
    liked_wish_ids: Array.isArray(resident?.likedWishIds) ? resident.likedWishIds.slice(-200) : [],
    last_device_id: deviceId || null,
    last_ip: lastIp && lastIp !== 'Offline / Local' ? lastIp : null,
  };
}

export function buildDailyProgressCloudPayload({ dailyQuestsState, inWorldQuests }) {
  const playStore = getTodayPlayStoreSnapshot();
  const completedIds = Array.isArray(dailyQuestsState?.quests)
    ? dailyQuestsState.quests.filter((q) => q.done).map((q) => q.id)
    : [];

  return {
    completed_quest_ids: completedIds,
    inworld_quests: inWorldQuests || {},
    minigame_plays: playStore?.games || {},
    reward_claimed: Boolean(dailyQuestsState?.dailyBoxClaimed),
  };
}

export async function pushResidentSnapshotToCloud({
  resident,
  residentStats,
  dailyQuestsState,
  inWorldQuests,
  collectedComics,
}) {
  if (!canSyncWithCloud(resident)) return false;

  const todayKey = getTodayDateString();
  const profilePayload = buildProfileCloudPayload({
    resident,
    residentStats,
    dailyQuestsState,
    collectedComics,
  });
  const dailyPayload = buildDailyProgressCloudPayload({
    dailyQuestsState,
    inWorldQuests,
  });

  const [pRes, dRes] = await Promise.all([
    upsertMyProfileToCloud(profilePayload),
    upsertDailyProgressToCloud(todayKey, dailyPayload),
  ]);

  return Boolean(pRes && dRes);
}

export async function pullResidentSnapshotFromCloud(dateKey = getTodayDateString()) {
  if (!isSupabaseConfigured || !loadSupabaseSession()?.user?.id) {
    return { profile: null, dailyProgress: null };
  }
  const [profile, dailyProgress] = await Promise.all([
    fetchMyProfileFromCloud(),
    fetchDailyProgressFromCloud(dateKey),
  ]);
  return { profile, dailyProgress };
}

/**
 * Nạp dữ liệu ngoại vi (Ví Sao, Đồ trang trí nhà, Mở khóa Mini-Game, Lượt chơi hôm nay) từ Cloud về localStorage.
 */
export function hydrateLocalStoresFromCloud({ profile, dailyProgress, dateKey = getTodayDateString() }) {
  if (profile) {
    if (typeof profile.star_balance === 'number' && Number.isFinite(profile.star_balance)) {
      setStarBalance(profile.star_balance);
    }
    if (profile.house_decor && typeof profile.house_decor === 'object') {
      hydrateHouseDecorState(profile.house_decor);
    }
    if (Array.isArray(profile.unlocked_minigames)) {
      hydratePurchasedMiniGameUnlocks(profile.unlocked_minigames);
    }
  }
  if (dailyProgress?.minigame_plays && typeof dailyProgress.minigame_plays === 'object') {
    hydrateTodayPlayStore(dailyProgress.minigame_plays, dateKey);
  }
}
