import React, { useState, useEffect, useRef, useCallback } from 'react';
import CharacterAvatar from './CharacterAvatar';
import TownHillBackgroundSvg from './TownHillBackgroundSvg';
import TownSideScenery from './TownSideScenery';
import CozyWalkAvatar, { calcHorizonY } from './CozyWalkAvatar';
import {
  UserHouseSvg,
  ScenicHouseSvg,
  TownArchedHeaderSvg
} from './TownHousesSvg';
import {
  TOWN_MAPS,
  MAP_DICT,
  resolvePlotForViewport,
  getMapObstacles,
  getMapLandmarks,
  getMapSkyHorizonPoints,
  getMapWalkBounds
} from '../data/townMapsConfig';
import TownMapSwitcher, { CloudTransitionOverlay } from './TownMapSwitcher';
import MapIntroModal from './MapIntroModal';
import DecorShopModal from './DecorShopModal';
import ShopBuildingPlot from './ShopBuildingPlot';
import DecorArt from './DecorArt';
import QuestTrackerHud from './QuestTrackerHud';
import { TOWN_CHARACTERS, CHARACTER_SPRITES } from '../data/characterSprites';
import {
  getResidentUnlockLevel,
  getMapUnlockLevel,
  isMapUnlockedAtLevel,
} from '../config/progressionConfig';
import {
  DECOR_SLOTS,
  DECOR_ITEM_DICT,
  getShopByMapId,
} from '../config/houseDecorConfig';
import { getStarBalance, STAR_WALLET_UPDATED_EVENT } from '../utils/miniGameEconomy';
import { createSpaLinkHandler } from '../utils/spaNav';
import { loadHouseDecorState, DECOR_UPDATED_EVENT } from '../utils/houseDecorService';

const VISITED_MAPS_STORAGE_KEY = 'TTSB_VISITED_MAPS_V1';

const MAP_ASPECT_RATIO = 16 / 9;

function HillHouseItem({
  char,
  houseData,
  isMobileSp = false,
  isTownUnlocked,
  isResidentUnlocked = true,
  unlockLevel = 0,
  questStatus = null,
  delay = '0ms'
}) {
  if (!char || !houseData) return null;

  const canInteract = isTownUnlocked && isResidentUnlocked;
  const resolved = resolvePlotForViewport(houseData, isMobileSp);

  return (
    <div
      style={{
        left: `${resolved.xPct}%`,
        top: `${resolved.yPct}%`,
        zIndex: Math.round(resolved.yPct * 10),
        transform: `translate(-50%, -82%) scale(${resolved.scale || 1.0})`,
        transformOrigin: 'bottom center'
      }}
      className="absolute transition-all duration-500 pointer-events-none select-none"
    >
      <div
        className={`relative flex flex-col items-center ${
          canInteract ? '' : 'opacity-75 grayscale-[35%]'
        }`}
      >
        <ScenicHouseSvg id={char.id} isDoorOpen={canInteract} />

        {/* Nhãn khóa khi chưa đủ Level mở khóa cư dân */}
        {!isResidentUnlocked && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-40 px-2.5 py-1 rounded-full bg-[#593A47]/90 border-2 border-[#FFE066] text-[#FFE066] text-[10px] sm:text-xs font-black shadow-md whitespace-nowrap">
            🔒 Mở ở Lv.{unlockLevel}
          </div>
        )}

        <div
          style={{ transitionDelay: delay }}
          className={`town-npc-scale absolute -bottom-1.5 z-30 transition-all duration-700 ease-out flex flex-col items-center ${
            canInteract
              ? 'opacity-100 scale-100 translate-y-0'
              : 'opacity-0 scale-0 translate-y-6'
          }`}
        >
          {/* Bong bóng trạng thái nhiệm vụ In-World trên đầu cư dân */}
          {questStatus && (
            <span
              className={`-mb-1 z-40 px-1.5 py-0.5 rounded-full border-2 border-[#593A47] shadow-[0_2px_0_#593A47] text-[10px] font-black leading-none ${
                questStatus === 'idle'
                  ? 'bg-[#FFE066] text-[#593A47] animate-bounce'
                  : questStatus === 'ready_to_claim'
                  ? 'bg-[#6EE7B7] text-[#593A47] animate-bounce'
                  : questStatus === 'active'
                  ? 'bg-[#E0F2FE] text-[#0369A1]'
                  : 'bg-[#DFF8EB] text-[#16805D]'
              }`}
            >
              {questStatus === 'idle'
                ? '!'
                : questStatus === 'ready_to_claim'
                ? '🎁'
                : questStatus === 'active'
                ? '⏳'
                : '✓'}
            </span>
          )}
          <CharacterAvatar
            id={char.id}
            className="w-11 h-11 sm:w-14 sm:h-14 md:w-16 md:h-16 drop-shadow-[0_4px_6px_rgba(89,58,71,0.28)]"
          />
        </div>
      </div>
    </div>
  );
}

export default function TownStreetScene({
  isNightMode = false,
  isMusicPlaying = false,
  activeAmbientSound = null,
  onToggleMusic,
  onStopAmbient,
  hasUnreadDailyComic = false,
  onOpenComicModal,
  levelInfo = null,
  unlockedBadgeCount = 0,
  totalBadgeCount = 30,
  onLockedResidentClick,
  dailyQuestsState = null,
  onClaimDailyBox,
  onCompleteDailyQuiz,
  onCollectDailyQuestItem,
  inWorldQuests = null,
  isQuestHudOpen = false,
  onToggleQuestHud,
  onCollectQuestTarget,
  isTownUnlocked,
  remainingStarsCount,
  remainingCooldownMs,
  formatDurationHMS,
  resident,
  historyCount = 0,
  isMovementLocked = false,
  onOpenHistoryModal,
  onSelectCharacter,
  onOpenUserHouse,
  onClickCentralStarFountain
}) {
  const charMap = {};
  TOWN_CHARACTERS.forEach((c) => {
    charMap[c.id] = c;
  });

  const userHouseTitle =
    resident.isLoggedIn && resident.nickname ? `Nhà của ${resident.nickname}` : 'Nhà Của Bạn';

  // --- QUẢN LÝ VIEWPORT & CAMERA PANNING 2D GIỮ TỈ LỆ 16:9 CHO MOBILE ---
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720
  }));

  useEffect(() => {
    const updateSize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', updateSize);
    window.addEventListener('orientationchange', updateSize);
    return () => {
      window.removeEventListener('resize', updateSize);
      window.removeEventListener('orientationchange', updateSize);
    };
  }, []);

  // Khi màn hình hẹp hơn tỉ lệ 1.35 (điện thoại dọc, tablet dọc), giữ khung thế giới đúng 16:9 và bật pan ngang
  const isMobileSp = viewport.h <= 540 || viewport.w < 768;
  const isPannable = viewport.w / Math.max(1, viewport.h) < 1.35;
  const worldWidth = isPannable
    ? Math.max(viewport.w, Math.round(viewport.h * MAP_ASPECT_RATIO))
    : viewport.w;
  const maxCameraX = Math.max(0, worldWidth - viewport.w);

  const calcCenteredCamX = useCallback(
    (xPct) => {
      if (!isPannable || maxCameraX <= 0) return 0;
      const avatarPx = (xPct / 100) * worldWidth;
      return Math.max(0, Math.min(maxCameraX, avatarPx - viewport.w / 2));
    },
    [isPannable, maxCameraX, worldWidth, viewport.w]
  );

  // State quản lý Hệ thống 4 Map độc lập (lưu map đang đứng để khi từ Mini-Game quay về sẽ trở lại đúng map đó)
  const currentLevel = levelInfo?.level ?? 0;
  const [currentMapId, setCurrentMapId] = useState(() => {
    try {
      const saved = sessionStorage.getItem('TTSB_LAST_TOWN_MAP_ID');
      if (saved && MAP_DICT[saved]) return saved;
    } catch {
      // ignore storage errors
    }
    return 'map_hope_hill';
  });
  const [introMapData, setIntroMapData] = useState(null);
  const [isWalkGuideOpen, setIsWalkGuideOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return !localStorage.getItem('tts_has_seen_walk_guide');
    } catch {
      return false;
    }
  });
  const [activeShop, setActiveShop] = useState(null);
  const [decorState, setDecorState] = useState(loadHouseDecorState);
  const [starBalance, setStarBalance] = useState(getStarBalance);
  const [mapLockNotice, setMapLockNotice] = useState('');
  const [isTransitioning, setIsTransitioning] = useState(false);

  useEffect(() => {
    const syncDecor = () => setDecorState(loadHouseDecorState());
    const syncStars = () => setStarBalance(getStarBalance());
    window.addEventListener(DECOR_UPDATED_EVENT, syncDecor);
    window.addEventListener(STAR_WALLET_UPDATED_EVENT, syncStars);
    window.addEventListener('storage', syncStars);
    window.addEventListener('focus', syncStars);
    return () => {
      window.removeEventListener(DECOR_UPDATED_EVENT, syncDecor);
      window.removeEventListener(STAR_WALLET_UPDATED_EVENT, syncStars);
      window.removeEventListener('storage', syncStars);
      window.removeEventListener('focus', syncStars);
    };
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem('TTSB_LAST_TOWN_MAP_ID', currentMapId);
    } catch {
      // ignore storage errors
    }
  }, [currentMapId]);

  // Nếu người chơi đang ở Map chưa mở khóa (ví dụ reload ở Map 4 khi mới LV.0) thì tự đưa về Map 1
  useEffect(() => {
    if (!isMapUnlockedAtLevel(currentMapId, currentLevel)) {
      setCurrentMapId('map_hope_hill');
    }
  }, [currentMapId, currentLevel]);

  // Tự động hiện Popup Giới Thiệu Bản Đồ khi người chơi LẦN ĐẦU đặt chân đến map đó (đợi đóng Hướng Dẫn Đi Dạo trước để không chồng 2 modal)
  useEffect(() => {
    if (!isTownUnlocked || isTransitioning || isWalkGuideOpen) return undefined;
    try {
      // Chặn race condition lúc vừa mở khóa Thị Trấn: nếu chưa từng đóng WalkGuide thì chưa hiện MapIntroModal
      if (!localStorage.getItem('tts_has_seen_walk_guide')) return undefined;
      const raw = localStorage.getItem(VISITED_MAPS_STORAGE_KEY);
      const visited = raw ? JSON.parse(raw) : [];
      const list = Array.isArray(visited) ? visited : [];
      if (!list.includes(currentMapId)) {
        const nextList = [...list, currentMapId];
        localStorage.setItem(VISITED_MAPS_STORAGE_KEY, JSON.stringify(nextList));
        const targetMap = MAP_DICT[currentMapId] || TOWN_MAPS[0];
        const timer = setTimeout(() => {
          setIntroMapData(targetMap);
        }, 280);
        return () => clearTimeout(timer);
      }
    } catch {
      // ignore storage errors
    }
    return undefined;
  }, [currentMapId, isTownUnlocked, isTransitioning, isWalkGuideOpen]);
  const currentMapData = MAP_DICT[currentMapId] || TOWN_MAPS[0];
  const currentObstacles = getMapObstacles(currentMapId, isMobileSp);
  const currentMapShop = getShopByMapId(currentMapId);
  const currentLandmarks = (() => {
    const base = getMapLandmarks(currentMapId, isMobileSp) || [];
    if (!currentMapShop) return base;
    const shopPos = resolvePlotForViewport(currentMapShop, isMobileSp);
    return [
      ...base,
      {
        id: `shop_${currentMapShop.id}`,
        type: 'shop',
        shopData: currentMapShop,
        x: shopPos.xPct,
        y: shopPos.yPct,
        radius: 11.5,
        speaker: currentMapShop.name,
        icon: currentMapShop.icon || '🛍️',
        badgeBg: currentMapShop.themeColor || '#FFF4BD',
        dialogue:
          currentMapShop.greeting ||
          `Chào bạn nhỏ! Ghé ${currentMapShop.name} chọn đồ trang trí thật xinh cho Ngôi Nhà của bạn nhé!`,
        actionText: `🛍️ Ghé ${currentMapShop.shortName || currentMapShop.name}`,
      },
    ];
  })();
  const currentSkyHorizon = getMapSkyHorizonPoints(currentMapId);
  const currentBounds = getMapWalkBounds(currentMapId);
  const [avatarResetPos, setAvatarResetPos] = useState(currentMapData.startPos);

  // State vị trí Avatar & Camera
  const [currentAvatarPos, setCurrentAvatarPos] = useState(currentMapData.startPos);
  const [cameraX, setCameraX] = useState(() => calcCenteredCamX(currentMapData.startPos.x));
  const [isFollowAvatar, setIsFollowAvatar] = useState(true);
  const [isPanning, setIsPanning] = useState(false);

  // State hội thoại nói chuyện (được CozyWalkAvatar gửi lên để render cố định giữa màn hình)
  const [dialogueData, setDialogueData] = useState(null);

  // Đồng bộ camera khi đổi kích thước màn hình hoặc chế độ auto-follow
  useEffect(() => {
    if (!isPannable) {
      setCameraX(0);
      return;
    }
    if (isFollowAvatar && !isPanning) {
      setCameraX(calcCenteredCamX(currentAvatarPos.x));
    } else {
      setCameraX((prev) => Math.max(0, Math.min(maxCameraX, prev)));
    }
  }, [isPannable, isFollowAvatar, isPanning, currentAvatarPos.x, calcCenteredCamX, maxCameraX]);

  const showMapLockHint = useCallback((targetMapId) => {
    const reqLv = getMapUnlockLevel(targetMapId);
    const targetName = MAP_DICT[targetMapId]?.name || 'Khu vực bí mật';
    setMapLockNotice(
      `🔒 ${targetName} mở khóa ở LV.${reqLv} (chỉ cần 2 Huy Hiệu — hoàn thành 1–2 nhiệm vụ là mở ngay!)`
    );
    setTimeout(() => setMapLockNotice(''), 3400);
  }, []);

  const handleSelectMap = (newMapId) => {
    if (newMapId === currentMapId || isTransitioning) return;
    if (!isMapUnlockedAtLevel(newMapId, currentLevel)) {
      showMapLockHint(newMapId);
      return;
    }
    setIsTransitioning(true);
    setTimeout(() => {
      setCurrentMapId(newMapId);
      const targetMap = MAP_DICT[newMapId] || TOWN_MAPS[0];
      setAvatarResetPos(targetMap.startPos);
      setCurrentAvatarPos(targetMap.startPos);
      setIsFollowAvatar(true);
      setCameraX(calcCenteredCamX(targetMap.startPos.x));
    }, 350);
    setTimeout(() => {
      setIsTransitioning(false);
    }, 700);
  };

  // Xử lý khi nhân vật bước chân vào Cổng Dịch Chuyển (Warp Portal)
  const handleTriggerPortal = useCallback(
    (portal) => {
      if (isTransitioning) return;
      if (!isMapUnlockedAtLevel(portal.targetMapId, currentLevel)) {
        showMapLockHint(portal.targetMapId);
        return;
      }
      setIsTransitioning(true);
      setTimeout(() => {
        setCurrentMapId(portal.targetMapId);
        setAvatarResetPos(portal.targetPos);
        setCurrentAvatarPos(portal.targetPos);
        setIsFollowAvatar(true);
        setCameraX(calcCenteredCamX(portal.targetPos.x));
      }, 350);
      setTimeout(() => {
        setIsTransitioning(false);
      }, 700);
    },
    [isTransitioning, calcCenteredCamX, currentLevel, showMapLockHint]
  );

  const handlePlayerMove = useCallback(
    (pos) => {
      setCurrentAvatarPos(pos);
      if (isPannable && isFollowAvatar && !isPanning) {
        setCameraX(calcCenteredCamX(pos.x));
      }
    },
    [isPannable, isFollowAvatar, isPanning, calcCenteredCamX]
  );

  // --- VIRTUAL JOYSTICK (GIỮ NGÓN TAY / GIỮ CHUỘT KÉO DI CHUYỂN NHƯ GAME MOBILE) ---
  const JOYSTICK_MAX_RADIUS = 44;
  const WORLD_DRAG_THRESHOLD = 8;
  const joystickVectorRef = useRef({ vx: 0, vy: 0 });
  const containerRef = useRef(null);
  const suppressClickUntilRef = useRef(0);
  const [townOverlayHost, setTownOverlayHost] = useState(null);
  const [joystickUi, setJoystickUi] = useState(null); // { originX, originY, dx, dy }
  const pointerStateRef = useRef({
    active: false,
    pending: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    dragged: false,
  });

  const handleContainerRef = useCallback((node) => {
    containerRef.current = node;
    setTownOverlayHost(node);
  }, []);

  // Chỉ chặn Joystick khi chạm đúng nút HUD cố định, modal, link hoặc ô nhập liệu.
  // Các vật thể nằm trên bản đồ (data-world-interactive="true") vẫn cho phép kéo Joystick khi di chuyển >= 8px.
  const isHudControlTarget = (target) => {
    if (!target || typeof target.closest !== 'function') return true;
    const btn = target.closest('button');
    if (btn && btn.dataset.worldInteractive !== 'true') return true;
    return Boolean(
      target.closest('nav') ||
      target.closest('.kawaii-card') ||
      target.closest('a') ||
      target.closest('input') ||
      target.closest('textarea') ||
      target.closest('[role="button"]')
    );
  };

  const isWorldInteractiveTarget = (target) => {
    if (!target || typeof target.closest !== 'function') return false;
    return Boolean(target.closest('[data-world-interactive="true"]'));
  };

  const clampJoystickOrigin = (x, y) => {
    const pad = 48;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    return {
      x: Math.max(pad, Math.min(vw - pad, x)),
      y: Math.max(pad, Math.min(vh - pad, y)),
    };
  };

  const resetJoystick = useCallback(() => {
    pointerStateRef.current.active = false;
    pointerStateRef.current.pending = false;
    pointerStateRef.current.pointerId = null;
    pointerStateRef.current.dragged = false;
    joystickVectorRef.current = { vx: 0, vy: 0 };
    setJoystickUi(null);
  }, []);

  useEffect(() => {
    if (isMovementLocked) {
      resetJoystick();
    }
  }, [isMovementLocked, resetJoystick]);

  // Reset joystick sạch khi chuyển map
  useEffect(() => {
    resetJoystick();
  }, [currentMapId, resetJoystick]);

  // Dự phòng bắt pointerup/pointercancel/blur toàn cục (tránh kẹt trên iOS Safari / Android)
  useEffect(() => {
    const handleGlobalPointerEnd = (e) => {
      const ps = pointerStateRef.current;
      if ((!ps.active && !ps.pending) || (e.pointerId != null && ps.pointerId !== e.pointerId)) {
        return;
      }
      if (ps.dragged) {
        suppressClickUntilRef.current = Date.now() + 350;
      }
      resetJoystick();
    };
    const handleWindowBlur = () => {
      const ps = pointerStateRef.current;
      if (ps.active || ps.pending) {
        resetJoystick();
      }
    };
    window.addEventListener('pointerup', handleGlobalPointerEnd);
    window.addEventListener('pointercancel', handleGlobalPointerEnd);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('pointerup', handleGlobalPointerEnd);
      window.removeEventListener('pointercancel', handleGlobalPointerEnd);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [resetJoystick]);

  const handlePointerDown = (e) => {
    if (isMovementLocked) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (isHudControlTarget(e.target)) return;

    const isWorldObj = isWorldInteractiveTarget(e.target);

    if (isWorldObj) {
      // Chạm lên vật thể trên bản đồ (thú cưng, cổng, lọ sao, hộp thoại):
      // Tap (< 8px) vẫn click bình thường; kéo (>= 8px) lập tức chuyển sang Joystick!
      pointerStateRef.current = {
        active: false,
        pending: true,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        dragged: false,
      };
      return;
    }

    const origin = clampJoystickOrigin(e.clientX, e.clientY);
    pointerStateRef.current = {
      active: true,
      pending: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dragged: false,
    };
    joystickVectorRef.current = { vx: 0, vy: 0 };
    setJoystickUi({
      originX: origin.x,
      originY: origin.y,
      dx: 0,
      dy: 0,
    });
    setIsFollowAvatar(true);
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e) => {
    const ps = pointerStateRef.current;
    if ((!ps.active && !ps.pending) || ps.pointerId !== e.pointerId) return;

    const rawDx = e.clientX - ps.startX;
    const rawDy = e.clientY - ps.startY;
    const dist = Math.hypot(rawDx, rawDy);

    // Nếu đang chờ kéo từ vật thể bản đồ: vượt ngưỡng 8px sẽ lập tức kích hoạt Joystick
    if (ps.pending) {
      if (dist < WORLD_DRAG_THRESHOLD) return;
      ps.pending = false;
      ps.active = true;
      ps.dragged = true;
      setIsFollowAvatar(true);
      try {
        containerRef.current?.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore
      }
    }

    const origin = clampJoystickOrigin(ps.startX, ps.startY);

    if (dist < 4) {
      joystickVectorRef.current = { vx: 0, vy: 0 };
      setJoystickUi({ originX: origin.x, originY: origin.y, dx: 0, dy: 0 });
      return;
    }

    if (dist >= WORLD_DRAG_THRESHOLD) {
      ps.dragged = true;
    }

    const clamped = Math.min(dist, JOYSTICK_MAX_RADIUS);
    const nx = rawDx / dist;
    const ny = rawDy / dist;
    const strength = Math.max(0.35, clamped / JOYSTICK_MAX_RADIUS);

    joystickVectorRef.current = {
      vx: nx * strength,
      vy: ny * strength,
    };
    setJoystickUi({
      originX: origin.x,
      originY: origin.y,
      dx: nx * clamped,
      dy: ny * clamped,
    });
  };

  const handlePointerUpOrCancel = (e) => {
    const ps = pointerStateRef.current;
    if ((!ps.active && !ps.pending) || ps.pointerId !== e.pointerId) return;
    if (ps.dragged) {
      suppressClickUntilRef.current = Date.now() + 350;
    }
    resetJoystick();
  };

  const handleClickCapture = (e) => {
    if (Date.now() < suppressClickUntilRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const hasActiveDialogue = Boolean(dialogueData?.activeNearLandmark && !isMovementLocked);

  return (
    <div
      id="town-street-container"
      style={{
        height: '100dvh',
        minHeight: '100vh',
        maxHeight: '100dvh',
        touchAction: 'none'
      }}
      className="relative w-screen overflow-hidden select-none cursor-grab active:cursor-grabbing"
      ref={handleContainerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onClickCapture={handleClickCapture}
    >
      {/* ================= HUD CỐ ĐỊNH TRÊN CÙNG: TIÊU ĐỀ & BỘ ĐẾM SAO ================= */}
      <div
        style={{ top: 'max(0.4rem, env(safe-area-inset-top))' }}
        className="town-title-anchor fixed left-1/2 -translate-x-1/2 z-[880] pointer-events-none flex flex-col items-center w-full max-w-[96vw] px-2"
      >
        <div className="landscape-header-wrap scale-[0.82] sm:scale-100 origin-top">
          <TownArchedHeaderSvg />
        </div>

        <button
          type="button"
          onClick={onClickCentralStarFountain}
          className="landscape-star-pill pointer-events-auto -mt-4 sm:-mt-1.5 px-3 py-1 rounded-full bg-[#593A47]/45 sm:bg-transparent backdrop-blur-[2px] sm:backdrop-blur-none border border-white/25 sm:border-0 flex items-center gap-1.5 sm:gap-2.5 text-[11px] sm:text-sm font-black text-white cursor-pointer transition-transform duration-200 hover:scale-105 active:scale-95 drop-shadow-[0_2px_4px_rgba(89,58,71,0.95)] whitespace-nowrap"
        >
          <span className="text-sm sm:text-base animate-pulse">🌟</span>
          <span className="tracking-wide">
            Sao:{' '}
            <strong className="text-[#FFE066] drop-shadow-[0_1px_2px_rgba(89,58,71,1)]">
              {remainingStarsCount.toLocaleString('vi-VN')}
            </strong>
          </span>
          <span className="text-white/60">•</span>
          <span className="text-[#FF9BB7] underline decoration-2 underline-offset-4 hover:text-[#FFC4D5] drop-shadow-[0_1px_2px_rgba(89,58,71,1)]">
            {remainingCooldownMs > 0
              ? `Chờ ${formatDurationHMS(remainingCooldownMs)}`
              : 'Mở Hộp Sao ✨'}
          </span>
        </button>
      </div>

      {/* CỤM TOP-RIGHT MENU: VÍ SAO + NHIỆM VỤ + SÁCH TRUYỆN + ÂM THANH (SAFE-AREA XOAY NGANG) */}
      <div
        style={{
          top: 'max(0.6rem, env(safe-area-inset-top))',
          right: 'max(0.75rem, env(safe-area-inset-right))',
        }}
        className="fixed z-[895] flex items-center gap-1.5 pointer-events-auto"
      >
        {/* 0. PILL VÍ SAO BÔNG GỌN (ĐỒNG BỘ TỨC THÌ KHI MUA ĐỒ / NHẬN THƯỞNG / CHƠI MINI-GAME) */}
        {isTownUnlocked && (
          <a
            href="/minigame"
            onClick={createSpaLinkHandler('/minigame')}
            aria-label={`Ví Sao Bông hiện có ${starBalance} Sao — Chạm để mở Sảnh Mini-Game`}
            title={`Ví Sao Bông: ${starBalance} ⭐ (Chạm để vào Sảnh Mini-Game kiếm thêm Sao)`}
            className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-full bg-[#FFF3B0]/95 hover:bg-[#FFE066] border-[2.5px] border-[#593A47] shadow-[0_3px_0_#593A47] flex items-center gap-1 text-xs sm:text-sm font-black text-[#593A47] transition active:translate-y-0.5 select-none whitespace-nowrap"
          >
            <span className="text-sm sm:text-base leading-none">⭐</span>
            <span>{starBalance.toLocaleString('vi-VN')}</span>
          </a>
        )}

        {/* 1. ICON SỔ TAY NHIỆM VỤ (ĐÃ CHUYỂN SANG GÓC PHẢI) */}
        <QuestTrackerHud
          levelInfo={levelInfo}
          unlockedBadgeCount={unlockedBadgeCount}
          totalBadgeCount={totalBadgeCount}
          dailyQuestsState={dailyQuestsState}
          questsState={inWorldQuests}
          isOpen={isQuestHudOpen}
          onToggleOpen={onToggleQuestHud}
          onClaimDailyBox={onClaimDailyBox}
          onCompleteDailyQuiz={onCompleteDailyQuiz}
          currentMapId={currentMapId}
          onJumpToMap={handleSelectMap}
          isTownUnlocked={isTownUnlocked}
        />

        {/* 2. ICON SÁCH TRUYỆN TRANH MỖI NGÀY & TỦ TRUYỆN (CÓ CHẤM ĐỎ KHI CHƯA ĐỌC HÔM NAY) */}
        {isTownUnlocked && (
          <button
            type="button"
            onClick={onOpenComicModal}
            aria-label="Mở Tủ Truyện Tranh Mỗi Ngày"
            title="Truyện Tranh Mỗi Ngày & Tủ Truyện"
            className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#FFF4BD] hover:bg-[#FFE066] border-[2.5px] border-[#593A47] shadow-[0_3px_0_#593A47] flex items-center justify-center text-sm sm:text-base transition active:translate-y-0.5"
          >
            <span>📖</span>
            {hasUnreadDailyComic && (
              <span
                aria-label="Có truyện mới hôm nay"
                className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#EF4444] border-2 border-white shadow-sm animate-pulse"
              />
            )}
          </button>
        )}

        {/* 3. NÚT TẮT WHITE NOISE (NẾU ĐANG BẬT) & NÚT BẬT/TẮT NHẠC LOFI */}
        {activeAmbientSound && (
          <button
            type="button"
            onClick={onStopAmbient}
            title="Tắt âm thanh ru ngủ của Bé Đom Đóm"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#FEF9C3]/95 border-[2.5px] border-[#593A47] shadow-[0_3px_0_#593A47] flex items-center justify-center text-sm sm:text-base active:translate-y-0.5"
          >
            {activeAmbientSound === 'rain' ? '🌧️' : activeAmbientSound === 'fireplace' ? '🔥' : '🌙'}
          </button>
        )}
        <button
          type="button"
          onClick={onToggleMusic}
          title={isMusicPlaying ? 'Tắt nhạc Lofi' : 'Bật nhạc Lofi chữa lành'}
          aria-label={isMusicPlaying ? 'Tắt nhạc Lofi' : 'Bật nhạc Lofi chữa lành'}
          className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full border-[2.5px] border-[#593A47] shadow-[0_3px_0_#593A47] flex items-center justify-center text-sm sm:text-base transition active:translate-y-0.5 ${
            isMusicPlaying ? 'bg-[#FFE066] animate-pulse' : 'bg-white/95 hover:bg-[#FFF4BD]'
          }`}
        >
          {isMusicPlaying ? '🎧' : '🔇'}
        </button>
      </div>

      {/* LỚP PHỦ BẦU TRỜI ĐÊM & ĐOM ĐÓM (KHI BẬT KỸ NĂNG CHÚ TRĂNG KHUYẾT) */}
      {isNightMode && (
        <div className="fixed inset-0 z-[850] pointer-events-none select-none transition-opacity duration-700">
          <div className="absolute inset-0 bg-[#121B42]/45 mix-blend-multiply" />
          {[
            { top: '14%', left: '16%', delay: '0s' },
            { top: '22%', left: '78%', delay: '0.7s' },
            { top: '38%', left: '28%', delay: '1.3s' },
            { top: '52%', left: '84%', delay: '0.4s' },
            { top: '65%', left: '18%', delay: '1.8s' },
            { top: '44%', left: '62%', delay: '1.1s' },
          ].map((dot, idx) => (
            <span
              key={idx}
              style={{ top: dot.top, left: dot.left, animationDelay: dot.delay }}
              className="absolute w-2.5 h-2.5 rounded-full bg-[#FFF3B0] shadow-[0_0_12px_4px_rgba(255,243,176,0.9)] animate-pulse"
            />
          ))}
        </div>
      )}

      {/* NÚT NỔI "VỀ BÉ" KHI NGƯỜI DÙNG VUỐT NGẮM PHỐ TRÊN MOBILE */}
      {isPannable && !isFollowAvatar && !hasActiveDialogue && !isMovementLocked && (
        <button
          type="button"
          onClick={() => {
            setIsFollowAvatar(true);
            setCameraX(calcCenteredCamX(currentAvatarPos.x));
          }}
          style={{ bottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          className="fixed right-3 z-[910] px-3 py-2 rounded-full bg-[#FFE066] border-[2.5px] border-[#593A47] shadow-[0_3px_0_#593A47] text-xs font-black text-[#593A47] flex items-center gap-1 active:translate-y-0.5 pop-in"
        >
          <span>📍</span>
          <span>Về Bé</span>
        </button>
      )}

      {/* THÔNG BÁO KHI CHẠM CỔNG / ICON MAP 4 CHƯA MỞ KHÓA */}
      {mapLockNotice && (
        <div
          style={{ top: 'calc(max(0.75rem, env(safe-area-inset-top)) + 56px)' }}
          className="fixed left-1/2 -translate-x-1/2 z-[1150] px-4 py-2.5 rounded-2xl bg-[#FFF3B0] border-[2.5px] border-[#593A47] shadow-[0_5px_0_#593A47] text-xs sm:text-sm font-black text-[#593A47] text-center max-w-[92vw] pointer-events-none pop-in"
        >
          {mapLockNotice}
        </div>
      )}

      {/* 4 ICON MAP GÓC TRÊN PHẢI (PC XẾP DỌC 50% / MOBILE DROPDOWN MODAL) */}
      <TownMapSwitcher
        currentMapId={currentMapId}
        currentLevel={currentLevel}
        onSelectMap={handleSelectMap}
        isTransitioning={isTransitioning}
      />

      {/* POPUP GIỚI THIỆU BẢN ĐỒ LẦN ĐẦU ĐẶT CHÂN ĐẾN */}
      <MapIntroModal mapData={introMapData} onClose={() => setIntroMapData(null)} />

      {/* MODAL CỬA HÀNG TRANG TRÍ NGÔI NHÀ THEO CHỦ ĐỀ BẢN ĐỒ */}
      <DecorShopModal shop={activeShop} onClose={() => setActiveShop(null)} />

      {/* HIỆU ỨNG MÂY TRẮNG CHUYỂN CẢNH */}
      <CloudTransitionOverlay
        isTransitioning={isTransitioning}
        activeMap={currentMapData}
      />

      {/* ================= KHUNG THẾ GIỚI 16:9 (WORLD CONTAINER) ================= */}
      <div
        id="town-world-container"
        style={{
          width: isPannable ? `${worldWidth}px` : '100%',
          minWidth: '100vw',
          height: '100dvh',
          transform: isPannable ? `translate3d(-${cameraX}px, 0, 0)` : 'none',
          transformOrigin: 'top center',
          transition: isPanning
            ? 'none'
            : 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: isPannable ? 'transform' : 'auto'
        }}
        className="relative h-full isolate z-[1]"
      >
        {/* 1. PHÔNG NỀN BẢN ĐỒ 16:9 */}
        <TownHillBackgroundSvg customBgImage={currentMapData.bgImage} />

        {/* 2. CÂY CỐI & ĐỘNG VẬT COZY */}
        <TownSideScenery currentMapId={currentMapId} />

        {/* ================= NGÔI NHÀ CỦA BẠN (ĐỈNH ĐỒI HY VỌNG — CHỈ TƯƠNG TÁC KHI ĐẾN GẦN) ================= */}
        {currentMapData.houses.some((h) => h.id === 'user_house') && (() => {
          const userPlot = currentMapData.houses.find((h) => h.id === 'user_house');
          const resolvedUser = resolvePlotForViewport(userPlot, isMobileSp);
          return (
            <div
              style={{
                left: `${resolvedUser.xPct}%`,
                top: `${resolvedUser.yPct}%`,
                zIndex: Math.round(resolvedUser.yPct * 10),
                transform: `translate(-50%, -82%) scale(${resolvedUser.scale || 0.78})`,
                transformOrigin: 'bottom center'
              }}
              className="absolute transition-all duration-500 pointer-events-none select-none flex items-center"
            >
              <div className="relative flex flex-col items-center">
                <div className="relative">
                  <UserHouseSvg houseTitle={userHouseTitle} isRegistered={resident.isLoggedIn} />
                  {/* Hiển thị trực tiếp 6 vị trí đồ trang trí đã gắn lên Ngôi Nhà */}
                  {DECOR_SLOTS.map((slot) => {
                    const eqId = decorState.equipped?.[slot.id];
                    const eqItem = eqId ? DECOR_ITEM_DICT[eqId] : null;
                    if (!eqItem) return null;
                    return (
                      <div
                        key={slot.id}
                        style={{ top: slot.pos.top, left: slot.pos.left }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none"
                      >
                        <DecorArt item={eqItem} className={slot.sizeClass} />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()}

        {/* ================= LỌ SAO TRUNG TÂM GIỮA MAP (XEM THẺ SAO ĐÃ MỞ HÔM NAY) ================= */}
        {currentMapId === 'map_hope_hill' && (
          <button
            type="button"
            data-world-interactive="true"
            onClick={(e) => {
              e.stopPropagation();
              onOpenHistoryModal?.();
            }}
            aria-label="Mở Lọ Sao để xem Thẻ Sao May Mắn Đã Mở Hôm Nay"
            title="Chạm vào Lọ Sao để xem các Thẻ Sao Đã Mở Hôm Nay"
            style={{
              left: '51.2%',
              top: '48.2%',
              zIndex: 495,
              transform: 'translate(-50%, -50%)'
            }}
            className="group absolute w-[11%] min-w-[78px] max-w-[140px] aspect-[4/5] rounded-3xl pointer-events-auto cursor-pointer focus:outline-none flex flex-col items-center justify-start"
          >
            {/* Badge số thẻ sao đã mở gắn tinh tế trên miệng lọ */}
            <span className="town-starjar-badge -mt-2 px-2 py-0.5 rounded-full bg-[#FFF3B0] group-hover:bg-[#FFE066] border-2 border-[#593A47] shadow-[0_2px_0_#593A47] text-[10px] sm:text-[11px] font-black text-[#593A47] flex items-center gap-1 whitespace-nowrap transition-transform group-hover:scale-105">
              <span>🗂️</span>
              <span>{historyCount}</span>
              <span className="hidden sm:inline">Thẻ sao</span>
            </span>
          </button>
        )}

        {/* ================= CÁC NGÔI NHÀ TRONG PHÂN KHU MAP HIỆN TẠI ================= */}
        {currentMapData.houses.filter((h) => h.type === 'character').map((house, idx) => {
          const cid = house.charId || house.id;
          const isResUnlocked = !levelInfo || levelInfo.unlockedResidentIds.has(cid);
          const unlockLv = getResidentUnlockLevel(cid);
          return (
            <HillHouseItem
              key={house.id}
              char={charMap[cid]}
              houseData={house}
              isMobileSp={isMobileSp}
              isTownUnlocked={isTownUnlocked}
              isResidentUnlocked={isResUnlocked}
              unlockLevel={unlockLv}
              questStatus={isResUnlocked ? inWorldQuests?.quests?.[cid]?.status || null : null}
              delay={`${(idx % 8) * 60 + 60}ms`}
            />
          );
        })}

        {/* ================= VẬT PHẨM NHIỆM VỤ TƯƠNG TÁC TRỰC TIẾP TRÊN BẢN ĐỒ ================= */}
        {[
          ...Object.values(inWorldQuests?.quests || {})
            .filter((q) => q.status === 'active')
            .flatMap((q) =>
              q.targets
                .filter((t) => !t.collected && t.mapId === currentMapId)
                .map((t) => ({ kind: 'inworld', quest: q, target: t }))
            ),
          ...(dailyQuestsState?.quests || [])
            .filter((q) => !q.done && q.questType === 'collect' && Array.isArray(q.targets))
            .flatMap((q) =>
              q.targets
                .filter((t) => !t.collected && t.mapId === currentMapId)
                .map((t) => ({ kind: 'daily_collect', quest: q, target: t }))
            ),
        ].map(({ kind, quest, target }) => (
            <button
              key={`${kind}_${quest.id}_${target.id}`}
              type="button"
              data-world-interactive="true"
              onClick={(e) => {
                e.stopPropagation();
                if (kind === 'daily_collect') {
                  onCollectDailyQuestItem?.(quest.id, target.id);
                } else if (typeof onCollectQuestTarget === 'function') {
                  onCollectQuestTarget(quest.id, target.id);
                }
              }}
              style={{
                left: `${target.x}%`,
                top: `${target.y}%`,
                zIndex: Math.round(target.y * 10) + 25,
                transform: 'translate(-50%, -50%)'
              }}
              title={`Chạm để thu thập: ${target.label}`}
              className="absolute pointer-events-auto select-none group flex flex-col items-center focus:outline-none cursor-pointer"
            >
              <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#FFF4BD]/95 border-[3px] border-[#593A47] shadow-[0_4px_0_#593A47,0_0_18px_rgba(255,224,102,0.95)] flex items-center justify-center text-2xl sm:text-3xl animate-bounce group-hover:scale-110 active:scale-95 transition">
                <span>{target.icon}</span>
                <span className="absolute -top-1 -right-1 text-xs animate-ping">✨</span>
              </div>
              <span className="mt-1 px-2 py-0.5 rounded-full bg-[#593A47] text-[#FFE066] border border-[#FFE066] text-[10px] font-black shadow-sm whitespace-nowrap">
                {target.label}
              </span>
            </button>
          ))}

        {/* ================= NGÔI NHÀ CỬA TIỆM + NPC CHỦ TIỆM TRÊN Ô ĐẤT TRỐNG ================= */}
        {isTownUnlocked && currentMapShop && (
          <ShopBuildingPlot shop={currentMapShop} isMobileSp={isMobileSp} />
        )}

        {/* CÁC CỔNG DỊCH CHUYỂN (WARP PORTALS) THIẾT KẾ DẠNG CỔNG VÒM PHÁT SÁNG NỔI BẬT */}
        {currentMapData.portals &&
          currentMapData.portals.map((portal) => {
            const isPortalUnlocked = isMapUnlockedAtLevel(portal.targetMapId, currentLevel);
            const reqLv = getMapUnlockLevel(portal.targetMapId);
            const isMischief = portal.targetMapId === 'map_mischief_alley';
            const portalPos = resolvePlotForViewport(portal, isMobileSp);
            return (
              <div
                key={portal.id}
                style={{
                  left: `${portalPos.xPct}%`,
                  top: `${portalPos.yPct}%`,
                  zIndex: Math.floor(portalPos.yPct * 10) + 18,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-auto select-none"
              >
                <button
                  type="button"
                  data-world-interactive="true"
                  onClick={() => handleTriggerPortal(portal)}
                  title={
                    isPortalUnlocked
                      ? `Đi qua cổng đến ${portal.label}`
                      : `Cổng đến ${portal.label} — Mở khóa ở LV.${reqLv}`
                  }
                  className="town-portal-scale group flex flex-col items-center focus:outline-none transition-transform duration-300 hover:scale-110 active:scale-95 cursor-pointer"
                >
                  {/* Cổng vòm phép thuật Kawaii tương phản cao & phát sáng nổi bật trên bản đồ */}
                  <div className="relative flex items-center justify-center">
                    {/* Hào quang 2 lớp tỏa sáng rực nổi bật khỏi nền bản đồ */}
                    <div
                      className={`pointer-events-none absolute -inset-3 rounded-full blur-md animate-pulse ${
                        !isPortalUnlocked
                          ? 'bg-[#475569]/55'
                          : isMischief
                            ? 'bg-[#A855F7]/80'
                            : 'bg-[#FACC15]/85'
                      }`}
                    />
                    <div
                      className={`pointer-events-none absolute -inset-1 rounded-full border-[2.5px] animate-ping opacity-55 ${
                        !isPortalUnlocked
                          ? 'border-[#CBD5E1]'
                          : isMischief
                            ? 'border-[#E9D5FF]'
                            : 'border-[#FEF08A]'
                      }`}
                    />
                    <svg
                      viewBox="0 0 110 110"
                      className={`relative w-[70px] h-[70px] sm:w-[86px] sm:h-[86px] ${
                        !isPortalUnlocked
                          ? 'grayscale-[35%] opacity-95 drop-shadow-[0_6px_8px_rgba(30,20,35,0.55)]'
                          : isMischief
                            ? 'drop-shadow-[0_0_12px_rgba(192,132,252,0.95)] drop-shadow-[0_6px_7px_rgba(40,18,45,0.55)]'
                            : 'drop-shadow-[0_0_12px_rgba(255,224,102,0.95)] drop-shadow-[0_6px_7px_rgba(59,30,43,0.52)]'
                      }`}
                    >
                      <defs>
                        <radialGradient id={`portalGlow_${portal.id}`} cx="50%" cy="50%" r="50%">
                          <stop offset="0%" stopColor="#FFFFFF" />
                          <stop
                            offset="48%"
                            stopColor={!isPortalUnlocked ? '#94A3B8' : isMischief ? '#C084FC' : '#38BDF8'}
                          />
                          <stop
                            offset="100%"
                            stopColor={!isPortalUnlocked ? '#475569' : isMischief ? '#6B21A8' : '#EC4899'}
                          />
                        </radialGradient>
                      </defs>

                      {/* Nền bệ đá chân cổng tương phản đậm */}
                      <ellipse cx="55" cy="96" rx="46" ry="10" fill="#FFD166" stroke="#3B1E2B" strokeWidth="4.5" />

                      {/* Vòm ngoài của cổng dày nét & sáng nổi */}
                      <path
                        d="M15 95 L15 51 A40 40 0 0 1 95 51 L95 95 Z"
                        fill={isMischief ? '#E9D5FF' : '#FFFDF9'}
                        stroke="#3B1E2B"
                        strokeWidth="5.5"
                        strokeLinejoin="round"
                      />

                      {/* Lõi xoáy phép thuật rực màu bên trong */}
                      <path
                        d="M26 94 L26 53 A29 29 0 0 1 84 53 L84 94 Z"
                        fill={`url(#portalGlow_${portal.id})`}
                        stroke="#3B1E2B"
                        strokeWidth="3.5"
                      />

                      {/* Vòng xoáy năng lượng trắng rõ nét */}
                      <circle
                        cx="55"
                        cy="60"
                        r="19"
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="3.2"
                        strokeDasharray="8 5"
                        opacity="0.95"
                      />

                      {/* Ngôi sao đỉnh cổng */}
                      <circle cx="55" cy="13" r="11" fill="#FFD166" stroke="#3B1E2B" strokeWidth="3.5" />
                    </svg>

                    {/* Icon phân khu ở giữa lõi cổng */}
                    <span className="absolute top-[45%] text-xl sm:text-2xl drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)] group-hover:-translate-y-1 transition-transform">
                      {isPortalUnlocked ? portal.icon : '🔒'}
                    </span>

                    {/* Chấm sao nhấp nháy trang trí */}
                    {isPortalUnlocked && (
                      <span className="absolute -top-1.5 -right-1.5 text-base animate-bounce pointer-events-none drop-shadow">
                        ✨
                      </span>
                    )}
                  </div>

                  {/* Chỉ hiện badge khóa nhỏ nếu cổng chưa mở khóa (đã xóa nhãn bảng tên cổng) */}
                  {!isPortalUnlocked && (
                    <div className="-mt-1 px-2 py-0.5 rounded-full bg-[#593A47] text-[#FFE066] border-2 border-[#FFE066] text-[9.5px] font-black shadow-[0_2px_0_#593A47] whitespace-nowrap">
                      🔒 LV.{reqLv}
                    </div>
                  )}
                </button>
              </div>
            );
          })}

        {/* NHÂN VẬT ĐI DẠO COZY WALK 2.5D */}
        <CozyWalkAvatar
          resident={resident}
          customSkyHorizon={currentSkyHorizon}
          customBounds={currentBounds}
          isMovementLocked={isMovementLocked}
          onSelectCharacter={onSelectCharacter}
          onOpenUserHouse={onOpenUserHouse}
          onOpenShop={setActiveShop}
          onOpenHistoryModal={onOpenHistoryModal}
          onClickCentralStarFountain={onClickCentralStarFountain}
          isTownUnlocked={isTownUnlocked}
          onPlayerMove={handlePlayerMove}
          joystickVectorRef={joystickVectorRef}
          onDialogueChange={setDialogueData}
          customObstacles={currentObstacles}
          customLandmarks={currentLandmarks}
          resetPosition={avatarResetPos}
          portals={(currentMapData.portals || []).map((p) => {
            const pos = resolvePlotForViewport(p, isMobileSp);
            return { ...p, x: pos.xPct, y: pos.yPct };
          })}
          onTriggerPortal={handleTriggerPortal}
          onWalkGuideChange={setIsWalkGuideOpen}
          tutorialOverlayHost={townOverlayHost}
        />
      </div>

      {/* ================= FLOATING VIRTUAL JOYSTICK (HIỆN KHI GIỮ TAY / GIỮ CHUỘT KÉO) ================= */}
      {joystickUi && !isMovementLocked && (
        <div
          style={{
            left: `${joystickUi.originX}px`,
            top: `${joystickUi.originY}px`,
          }}
          className="fixed -translate-x-1/2 -translate-y-1/2 z-[965] pointer-events-none select-none"
        >
          <div className="w-[88px] h-[88px] rounded-full bg-white/35 border-[2.5px] border-[#593A47]/65 backdrop-blur-[1px] shadow-[0_4px_12px_rgba(89,58,71,0.2)] flex items-center justify-center">
            <div
              style={{
                transform: `translate3d(${joystickUi.dx}px, ${joystickUi.dy}px, 0)`,
              }}
              className="w-10 h-10 rounded-full bg-[#FFE066]/95 border-[2.5px] border-[#593A47] shadow-[0_3px_0_#593A47] flex items-center justify-center text-sm"
            >
              ✨
            </div>
          </div>
        </div>
      )}

      {/* ================= HỘP THOẠI HỘI THOẠI CỐ ĐỊNH Ở ĐÁY MÀN HÌNH (SAFE-AREA) ================= */}
      {hasActiveDialogue && (
        <div
          data-world-interactive="true"
          style={{ bottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
          className="fixed left-1/2 !-translate-x-1/2 z-[960] w-full max-w-xl sm:max-w-2xl px-3 sm:px-4 pointer-events-auto dialogue-box pop-in select-none"
        >
          <div className="landscape-dialogue-card relative p-3.5 sm:p-5 rounded-3xl bg-white/95 backdrop-blur-md border-[3.5px] border-[#593A47] shadow-[0_8px_0_#593A47]">
            <div
              style={{ backgroundColor: dialogueData.activeNearLandmark.badgeBg }}
              className="absolute -top-4 left-5 sm:left-6 px-3 sm:px-3.5 py-1 rounded-xl border-[2.5px] border-[#593A47] shadow-[0_3px_0_#593A47] text-[11px] sm:text-xs font-black text-[#593A47] flex items-center gap-1.5 uppercase tracking-wide"
            >
              <span>{dialogueData.activeNearLandmark.icon}</span>
              <span>{dialogueData.activeNearLandmark.speaker}</span>
            </div>

            <button
              type="button"
              onClick={() => setDialogueData(null)}
              aria-label="Đóng hộp thoại nhanh"
              title="Đóng"
              className="absolute -top-3 right-3 w-7 h-7 rounded-full bg-[#FFE4EE] hover:bg-[#FFC9DC] border-2 border-[#593A47] text-[#593A47] font-black text-xs flex items-center justify-center shadow-[0_2px_0_#593A47] cursor-pointer"
            >
              ✕
            </button>

            <div className="pt-2 pb-1">
              <p className="text-xs sm:text-base font-extrabold text-[#593A47] leading-relaxed min-h-[38px] sm:min-h-[44px]">
                &ldquo;{dialogueData.displayedText}&rdquo;
                {!dialogueData.isTypingDone && (
                  <span className="inline-block w-1.5 h-4 ml-1 bg-[#D9386A] animate-pulse" />
                )}
              </p>
            </div>

            <div className="landscape-dialogue-footer mt-2 pt-2 border-t-2 border-dashed border-[#F0DCE5] flex items-center justify-end sm:justify-between gap-2">
              <span className="dialogue-space-hint text-[11px] font-bold text-[#8C6575] hidden sm:inline">
                * Nhấn phím <kbd className="px-1.5 py-0.5 rounded bg-gray-100 border border-[#593A47] font-mono text-[10px]">Space</kbd> để trò chuyện với {dialogueData.activeNearLandmark.speaker}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (typeof dialogueData.handleTriggerLandmark === 'function') {
                    dialogueData.handleTriggerLandmark();
                  }
                }}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#FFE066] hover:bg-[#FFD166] border-2 border-[#593A47] text-xs sm:text-sm font-black text-[#593A47] shadow-[0_2px_0_#593A47] active:translate-y-0.5"
              >
                {dialogueData.activeNearLandmark.actionText || 'Trò chuyện ✨'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
