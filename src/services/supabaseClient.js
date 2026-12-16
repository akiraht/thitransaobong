/**
 * Lightweight Supabase Auth + REST Client (0 dependency, không làm phình bundle).
 * - Tự động kích hoạt khi có VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY trong .env / Cloudflare.
 * - Khi chưa cấu hình hoặc mất mạng sẽ trả về null / fallback mượt mà để game chạy offline 100%.
 */

import { SafeStorage } from '../utils/storage';

const RAW_SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_URL = (() => {
  if (!RAW_SUPABASE_URL) return '';
  try {
    return new URL(RAW_SUPABASE_URL).origin;
  } catch {
    return RAW_SUPABASE_URL.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
  }
})();
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
const SESSION_STORAGE_KEY = 'TTSB_SB_SESSION_V1';

export const isSupabaseConfigured = Boolean(
  SUPABASE_URL && SUPABASE_URL.startsWith('http') && SUPABASE_ANON_KEY
);

/**
 * Chuyển username cư dân bất kỳ (kể cả có dấu/khoảng trắng) thành email hợp lệ cho Supabase Auth.
 * Dùng tên miền chuẩn `@ttsb.com` và loại bỏ dấu chấm đầu/cuối để luôn vượt qua bộ lọc email của GoTrue.
 */
export function usernameToAuthEmail(username) {
  const clean = String(username || '').trim().toLowerCase();
  if (!clean) return '';
  if (/^[a-z0-9][a-z0-9_-]{1,30}[a-z0-9]$/.test(clean)) {
    return `${clean}@ttsb.com`;
  }
  const bytes = new TextEncoder().encode(clean);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `u${hex}@ttsb.com`;
}

// ============================================================================
// 1. QUẢN LÝ PHIÊN ĐĂNG NHẬP (SESSION & AUTO REFRESH TOKEN)
// ============================================================================

export function loadSupabaseSession() {
  try {
    const raw = SafeStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.access_token || !parsed.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSupabaseSession(session) {
  try {
    if (!session) {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      }
      delete SafeStorage.mem[SESSION_STORAGE_KEY];
      return;
    }
    const expiresAt =
      session.expires_at ||
      (session.expires_in ? Math.floor(Date.now() / 1000) + Number(session.expires_in) : null);
    const payload = {
      access_token: session.access_token,
      refresh_token: session.refresh_token || '',
      expires_at: expiresAt,
      user: session.user || null,
    };
    SafeStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
}

export function clearSupabaseSession() {
  saveSupabaseSession(null);
}

let refreshPromise = null;

async function refreshSessionIfNeeded() {
  const session = loadSupabaseSession();
  if (!session || !isSupabaseConfigured) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  // Còn hạn > 60 giây -> dùng luôn
  if (!session.expires_at || session.expires_at - nowSec > 60) {
    return session;
  }

  if (!session.refresh_token) {
    return session;
  }

  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refresh_token: session.refresh_token }),
      });
      if (!res.ok) {
        if (res.status === 400 || res.status === 401) {
          clearSupabaseSession();
        }
        return null;
      }
      const data = await res.json();
      if (data?.access_token && data?.user?.id) {
        saveSupabaseSession(data);
        return loadSupabaseSession();
      }
      return null;
    } catch {
      return session;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function getActiveAuthToken() {
  const session = await refreshSessionIfNeeded();
  return session?.access_token || null;
}

export function getCurrentCloudUser() {
  return loadSupabaseSession()?.user || null;
}

// ============================================================================
// 2. SUPABASE AUTH API (ĐĂNG KÝ / ĐĂNG NHẬP / ĐỔI MẬT KHẨU / ĐĂNG XUẤT)
// ============================================================================

async function authRequest(path, { method = 'POST', body = null, useUserToken = false } = {}) {
  if (!isSupabaseConfigured) {
    return { ok: false, offline: true, error: 'Chưa cấu hình Supabase.' };
  }
  try {
    const token = useUserToken ? await getActiveAuthToken() : null;
    const headers = {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!res.ok) {
      const msg =
        data?.msg ||
        data?.error_description ||
        data?.message ||
        data?.error ||
        `HTTP ${res.status}`;
      return { ok: false, status: res.status, error: String(msg), data };
    }
    return { ok: true, data };
  } catch (err) {
    return { ok: false, networkError: true, error: err?.message || 'Lỗi kết nối mạng.' };
  }
}

export async function signUpResidentOnCloud({ username, password }) {
  const email = usernameToAuthEmail(username);
  const result = await authRequest('signup', {
    method: 'POST',
    body: {
      email,
      password,
      data: {
        username: String(username || '').trim(),
        nickname: String(username || '').trim(),
      },
    },
  });

  if (!result.ok) return result;

  const data = result.data || {};
  const sessionObj = data.session?.access_token ? data.session : data.access_token ? data : null;
  const userObj = sessionObj?.user || data.user || (data.id ? data : null);

  // 1. Trường hợp signup trả luôn session (ở root hoặc lồng trong data.session)
  if (sessionObj?.access_token && userObj?.id) {
    saveSupabaseSession({ ...sessionObj, user: userObj });
    return { ok: true, session: loadSupabaseSession(), user: userObj };
  }

  // 2. Fallback: nếu signup tạo user xong nhưng chưa kèm token -> thử đăng nhập luôn
  const autoLogin = await signInResidentOnCloud({ username, password });
  if (autoLogin.ok && autoLogin.user?.id) {
    return autoLogin;
  }

  // 3. Chỉ báo cần tắt Confirm email khi đăng nhập thực sự bị chặn do chưa xác minh email
  const loginErr = String(autoLogin.error || '').toLowerCase();
  if (loginErr.includes('not confirmed') || loginErr.includes('confirm')) {
    return {
      ok: true,
      needsEmailConfirm: true,
      user: userObj,
      session: null,
    };
  }

  return {
    ok: false,
    error: autoLogin.error || 'Tài khoản đã được tạo nhưng chưa lấy được phiên đăng nhập.',
  };
}

export async function signInResidentOnCloud({ username, password }) {
  const email = usernameToAuthEmail(username);
  const result = await authRequest('token?grant_type=password', {
    method: 'POST',
    body: { email, password },
  });

  if (!result.ok) return result;

  const data = result.data || {};
  if (data.access_token && data.user?.id) {
    saveSupabaseSession(data);
    return { ok: true, session: loadSupabaseSession(), user: data.user };
  }
  return { ok: false, error: 'Không nhận được phiên đăng nhập từ Supabase.' };
}

export async function changeCloudPassword(newPassword) {
  const token = await getActiveAuthToken();
  if (!token) return { ok: false, error: 'Chưa đăng nhập phiên Cloud.' };
  return authRequest('user', {
    method: 'PUT',
    useUserToken: true,
    body: { password: newPassword },
  });
}

export async function signOutFromCloud() {
  const token = await getActiveAuthToken();
  clearSupabaseSession();
  if (!token || !isSupabaseConfigured) return { ok: true };
  try {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // ignore
  }
  return { ok: true };
}

// ============================================================================
// 3. REST / RPC HELPER
// ============================================================================

async function supabaseFetch(path, options = {}, { requireAuth = false } = {}) {
  if (!isSupabaseConfigured) return null;
  const userToken = await getActiveAuthToken();
  if (requireAuth && !userToken) return null;

  const authHeader = userToken ? `Bearer ${userToken}` : `Bearer ${SUPABASE_ANON_KEY}`;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      ...options,
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: authHeader,
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    if (!res.ok) return null;
    const text = await res.text();
    return text ? JSON.parse(text) : true;
  } catch {
    return null;
  }
}

// ============================================================================
// 4. PROFILES & DAILY PROGRESS (ĐỒNG BỘ 2 CHIỀU CƯ DÂN)
// ============================================================================

export async function fetchMyProfileFromCloud() {
  const session = await refreshSessionIfNeeded();
  const uid = session?.user?.id;
  if (!uid) return null;
  const rows = await supabaseFetch(`profiles?id=eq.${encodeURIComponent(uid)}&select=*&limit=1`, {}, { requireAuth: true });
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

export async function upsertMyProfileToCloud(profilePatch) {
  const session = await refreshSessionIfNeeded();
  const uid = session?.user?.id;
  if (!uid) return null;

  const payload = {
    id: uid,
    ...profilePatch,
  };

  return supabaseFetch(
    'profiles?on_conflict=id',
    {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(payload),
    },
    { requireAuth: true }
  );
}

export async function fetchDailyProgressFromCloud(dateKey) {
  const session = await refreshSessionIfNeeded();
  const uid = session?.user?.id;
  if (!uid || !dateKey) return null;
  const rows = await supabaseFetch(
    `daily_progress?user_id=eq.${encodeURIComponent(uid)}&date_key=eq.${encodeURIComponent(dateKey)}&select=*&limit=1`,
    {},
    { requireAuth: true }
  );
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

export async function upsertDailyProgressToCloud(dateKey, progressPatch) {
  const session = await refreshSessionIfNeeded();
  const uid = session?.user?.id;
  if (!uid || !dateKey) return null;

  const payload = {
    user_id: uid,
    date_key: dateKey,
    ...progressPatch,
  };

  return supabaseFetch(
    'daily_progress?on_conflict=user_id,date_key',
    {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(payload),
    },
    { requireAuth: true }
  );
}

// ============================================================================
// 5. WISHES, COMICS, CUSTOM QUESTS & RPC AN TOÀN
// ============================================================================

export async function fetchApprovedWishesFromCloud(limit = 60) {
  const rows = await supabaseFetch(
    `wishes?approved=eq.true&order=created_at.desc&limit=${limit}`
  );
  if (!Array.isArray(rows)) return null;
  return rows.map((r) => ({
    id: r.id,
    nickname: r.nickname,
    authorTitle: r.author_title,
    stamp: r.stamp,
    mood: r.mood,
    message: r.message,
    likes: Number(r.likes) || 0,
    approved: Boolean(r.approved),
    createdAt: r.created_at,
    timestamp: r.created_at
      ? new Date(r.created_at).toLocaleDateString('vi-VN')
      : 'Gần đây',
  }));
}

export async function insertWishToCloud(wishRow) {
  const session = await refreshSessionIfNeeded();
  const uid = session?.user?.id;
  if (!uid || !wishRow?.id || !wishRow?.message) return null;

  return supabaseFetch(
    'wishes',
    {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        id: wishRow.id,
        author_id: uid,
        nickname: wishRow.nickname || 'Người lạ',
        author_title: wishRow.authorTitle || '🕊️ Sứ Giả Bầu Trời',
        stamp: wishRow.stamp || 'star',
        mood: wishRow.mood || 'all',
        message: String(wishRow.message).slice(0, 220),
        approved: false,
      }),
    },
    { requireAuth: true }
  );
}

export async function likeWishInCloud(wishId) {
  if (!wishId) return null;
  return supabaseFetch(
    'rpc/increment_wish_like',
    {
      method: 'POST',
      body: JSON.stringify({ p_wish_id: wishId }),
    },
    { requireAuth: true }
  );
}

export async function checkClientBlockedOnCloud(deviceId, ip) {
  if (!isSupabaseConfigured) return { isBlocked: false, reason: '' };
  const rows = await supabaseFetch('rpc/check_client_blocked', {
    method: 'POST',
    body: JSON.stringify({
      p_device_id: deviceId || null,
      p_ip: ip && ip !== 'Offline / Local' ? ip : null,
    }),
  });
  if (Array.isArray(rows) && rows.length > 0 && rows[0]?.is_blocked) {
    return {
      isBlocked: true,
      reason: rows[0].reason || 'Thiết bị hoặc IP này đã bị tạm khóa.',
    };
  }
  return { isBlocked: false, reason: '' };
}

export async function fetchApprovedComicsFromCloud() {
  const rows = await supabaseFetch('comics?status=eq.approved&order=publish_date.desc&limit=30');
  if (!Array.isArray(rows)) return null;
  return rows.map((r) => ({
    id: r.id,
    publishDate: r.publish_date,
    minLevel: Number(r.min_level) || 0,
    pinAsToday: Boolean(r.pin_as_today),
    title: r.title,
    author: r.author,
    moral: r.moral,
    pages: Array.isArray(r.pages_json) ? r.pages_json : [],
    isAdminImageComic: true,
  }));
}

export async function submitComicDraftToCloud(comicDraft) {
  return supabaseFetch(
    'comics',
    {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        id: comicDraft.id,
        status: 'pending',
        title: comicDraft.title,
        author: comicDraft.author,
        moral: comicDraft.moral,
        pages_json: comicDraft.pages,
      }),
    },
    { requireAuth: true }
  );
}

export async function fetchEnabledCustomQuestsFromCloud() {
  const rows = await supabaseFetch('custom_quests?enabled=eq.true&order=created_at.desc');
  if (!Array.isArray(rows)) return null;
  return rows.map((r) => ({
    id: r.id,
    questType: r.quest_type,
    enabled: Boolean(r.enabled),
    title: r.title,
    npcId: r.npc_id,
    npcName: r.npc_name,
    icon: r.icon,
    mapId: r.map_id,
    mapName: r.map_name,
    actionType: r.action_type,
    rewardStars: Number(r.reward_stars) || 20,
    payload: r.payload_json || {},
  }));
}
