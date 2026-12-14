import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { TOWN_CHARACTERS, CHARACTER_SPRITES } from '../data/characterSprites';
import { getPlayerSkinById } from '../config/progressionConfig';
import { getTownObstacles, getHillLandmarks } from '../data/townHousesConfig';

// Danh sách toạ độ tương tác và hộp va chạm vật lý
export const HILL_LANDMARKS = getHillLandmarks();
export const TOWN_OBSTACLES = getTownObstacles();

// BẢNG TOẠ ĐỘ CÁC ĐIỂM CHỐT RANH GIỚI BẦU TRỜI & SƯỜN ĐỒI CỎ MỚI (UỐN CONG TỰ NHIÊN)
export const SKY_HORIZON_POINTS = [
  { x: 0.0, y: 32.0 },
  { x: 8.0, y: 28.0 },
  { x: 20.0, y: 24.0 },
  { x: 35.0, y: 18.0 },
  { x: 45.0, y: 14.0 },
  { x: 50.0, y: 12.8 },
  { x: 55.0, y: 14.0 },
  { x: 65.0, y: 18.0 },
  { x: 80.0, y: 24.0 },
  { x: 92.0, y: 28.0 },
  { x: 100.0, y: 32.0 }
];

export const calcHorizonY = (points, x) => {
  const pts = points && points.length > 0 ? points : SKY_HORIZON_POINTS;
  if (x <= pts[0].x) return pts[0].y;
  const lastIdx = pts.length - 1;
  if (x >= pts[lastIdx].x) return pts[lastIdx].y;

  for (let i = 0; i < lastIdx; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    if (x >= p1.x && x <= p2.x) {
      const dx = p2.x - p1.x;
      const ratio = dx !== 0 ? (x - p1.x) / dx : 0;
      return p1.y + ratio * (p2.y - p1.y);
    }
  }
  return pts[lastIdx].y;
};

export const getSkyHorizonY = (x) => calcHorizonY(SKY_HORIZON_POINTS, x);

export default function CozyWalkAvatar({
  customSkyHorizon,
  customBounds,
  resident,
  isMovementLocked = false,
  onSelectCharacter,
  onOpenUserHouse,
  onOpenShop,
  onOpenHistoryModal,
  onClickCentralStarFountain,
  isTownUnlocked = true,
  onPlayerMove,
  externalTargetPos,
  joystickVectorRef = null,
  onDialogueChange,
  renderDialogueDirectly = false,
  customObstacles,
  customLandmarks,
  resetPosition,
  portals,
  onTriggerPortal,
  onWalkGuideChange,
  tutorialOverlayHost
}) {
  const activeObstacles = customObstacles || TOWN_OBSTACLES;
  const activeLandmarks = customLandmarks || HILL_LANDMARKS;

  // Toạ độ thực tế của người chơi (Tỉ lệ % trên sườn đồi)
  const [playerPos, setPlayerPos] = useState({ x: 50, y: 72 });
  const [isWalking, setIsWalking] = useState(false);
  const [facingRight, setFacingRight] = useState(true);
  const [activeNearLandmark, setActiveNearLandmark] = useState(null);

  // Hiệu ứng Typewriter thoại nói chuyện
  const [displayedText, setDisplayedText] = useState('');
  const [isTypingDone, setIsTypingDone] = useState(false);

  // Hiệu ứng Click Ripple (Đốm sao lấp lánh khi click chuột trái di chuyển)
  const [clickRipple, setClickRipple] = useState(null);

  // Hướng dẫn tương tác lần đầu (2 bước: 1. Giữ-kéo di chuyển -> 2. Ghé thăm ngôi nhà được focus)
  const [tutorialStep, setTutorialStep] = useState(() => {
    if (typeof window === 'undefined') return 'done';
    try {
      return localStorage.getItem('tts_has_seen_walk_guide') ? 'done' : 'move';
    } catch {
      return 'done';
    }
  });
  const [tutorialMovePct, setTutorialMovePct] = useState(0);
  const tutorialDistRef = useRef(0);
  const tutorialStepRef = useRef(tutorialStep);
  tutorialStepRef.current = tutorialStep;

  const finishTutorial = useCallback(() => {
    setTutorialStep('done');
    try {
      localStorage.setItem('tts_has_seen_walk_guide', 'true');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (typeof onWalkGuideChange === 'function') {
      onWalkGuideChange(Boolean(isTownUnlocked && tutorialStep !== 'done'));
    }
  }, [isTownUnlocked, tutorialStep, onWalkGuideChange]);

  // Hoàn tất Bước 2 ngay khi người chơi di chuyển đến gần bất kỳ ngôi nhà nào
  useEffect(() => {
    if (
      tutorialStep === 'visit_house' &&
      activeNearLandmark &&
      (activeNearLandmark.type === 'character' || activeNearLandmark.type === 'user')
    ) {
      finishTutorial();
    }
  }, [tutorialStep, activeNearLandmark, finishTutorial]);

  // Ngôi nhà được focus ở Bước 2 hướng dẫn (ưu tiên Bé Sao Bông trên Map 1)
  const tutorialTargetHouse = useMemo(() => {
    if (tutorialStep !== 'visit_house') return null;
    return (
      activeLandmarks.find((lm) => lm.id === 'star' || lm.charId === 'star') ||
      activeLandmarks.find((lm) => lm.type === 'character') ||
      null
    );
  }, [tutorialStep, activeLandmarks]);

  // Cooldown bảo vệ cổng dịch chuyển (ngăn chuyển đổi map liên tục)
  const portalCooldownRef = useRef(Date.now() + 2500);
  const stuckFrameCountRef = useRef(0);

  // Đặt lại toạ độ Avatar khi chuyển Map
  useEffect(() => {
    if (resetPosition && typeof resetPosition.x === 'number') {
      setPlayerPos({ x: resetPosition.x, y: resetPosition.y });
      targetClickPosRef.current = null;
      stuckFrameCountRef.current = 0;
      setIsWalking(false);
      portalCooldownRef.current = Date.now() + 2500; // Bảo vệ 2.5s không trigger portal lặp lại
    }
  }, [resetPosition]);

  // Kiểm tra khi nhân vật bước chân vào Cổng Dịch Chuyển (Portal)
  useEffect(() => {
    if (!portals || portals.length === 0 || isMovementLocked) return;
    if (Date.now() < portalCooldownRef.current) return; // Đang trong thời gian cooldown

    for (const p of portals) {
      const dist = Math.hypot(playerPos.x - p.x, (playerPos.y - p.y) * 1.25);
      if (dist <= (p.radius || 4.8)) {
        portalCooldownRef.current = Date.now() + 3500;
        if (typeof onTriggerPortal === 'function') {
          onTriggerPortal(p);
        }
        break;
      }
    }
  }, [playerPos, portals, isMovementLocked, onTriggerPortal]);

  // Nhận lệnh Click to Move từ bên ngoài
  useEffect(() => {
    if (externalTargetPos && !isMovementLocked) {
      targetClickPosRef.current = { x: externalTargetPos.x, y: externalTargetPos.y };
      stuckFrameCountRef.current = 0;
      setIsWalking(true);
      setClickRipple({ x: externalTargetPos.x, y: externalTargetPos.y, id: Date.now() });
      setTimeout(() => setClickRipple(null), 650);
    }
  }, [externalTargetPos, isMovementLocked]);

  // Throttle thông báo toạ độ lên cha (100ms) để không re-render Scene 60 FPS
  const lastReportTimeRef = useRef(0);
  useEffect(() => {
    const now = performance.now();
    if (now - lastReportTimeRef.current > 100) {
      lastReportTimeRef.current = now;
      if (onPlayerMove) {
        onPlayerMove(playerPos);
      }
    }
  }, [playerPos, onPlayerMove]);

  // Ref lưu trạng thái game loop di chuyển liên tục
  const posRef = useRef(playerPos);
  posRef.current = playerPos;

  // Lựa chọn Avatar của người chơi (hỗ trợ đủ 18 skin + chế độ Bé Ngái Ngủ 22h-04h)
  const activeUserAvatar = useMemo(() => {
    const currentHour = new Date().getHours();
    const isNightSleepHours = currentHour >= 22 || currentHour < 4;
    if (isNightSleepHours && !resident?.disableNightSleepy && CHARACTER_SPRITES.user_sleepy) {
      return {
        key: 'user_sleepy',
        src: CHARACTER_SPRITES.user_sleepy,
        name: 'Bé Ngái Ngủ (22h - 4h)',
        isNightAuto: true
      };
    }
    const choiceKey = resident?.avatarChoice || 'user_character';
    const skinMeta = getPlayerSkinById(choiceKey);
    return {
      key: skinMeta.id,
      src: CHARACTER_SPRITES[skinMeta.id] || skinMeta.image || CHARACTER_SPRITES.user_character,
      name: skinMeta.name,
      isNightAuto: false
    };
  }, [resident?.avatarChoice, resident?.disableNightSleepy]);

  const keysDownRef = useRef(new Set());
  const targetClickPosRef = useRef(null);
  const animLoopRef = useRef(null);
  const typewriterTimerRef = useRef(null);

  // Phối cảnh 2.5D
  const currentScale = Number((0.72 + (playerPos.y / 100) * 0.45).toFixed(3));

  const clampPos = useCallback((x, y) => {
    const minX = customBounds?.minX || 3.0;
    const maxX = customBounds?.maxX || 97.0;
    const maxY = customBounds?.maxY || 93.0;
    const clampedX = Math.max(minX, Math.min(maxX, x));
    const skyMinY = calcHorizonY(customSkyHorizon, clampedX);
    return {
      x: clampedX,
      y: Math.max(skyMinY, Math.min(maxY, y))
    };
  }, [customSkyHorizon, customBounds]);

  const isPositionBlocked = useCallback((x, y) => {
    if (y - 1.2 < calcHorizonY(customSkyHorizon, x)) {
      return true;
    }
    const padX = 2.2;
    const padY = 1.4;
    for (const obs of activeObstacles) {
      if (
        x + padX >= obs.xMin &&
        x - padX <= obs.xMax &&
        y + padY >= obs.yMin &&
        y - padY <= obs.yMax
      ) {
        return true;
      }
    }
    return false;
  }, [activeObstacles, customSkyHorizon]);

  // Trượt dọc mép tường (Wall Sliding)
  const stepWithCollision = useCallback((curX, curY, nextX, nextY) => {
    let resolvedX = curX;
    if (!isPositionBlocked(nextX, curY)) {
      resolvedX = nextX;
    }
    let resolvedY = curY;
    if (!isPositionBlocked(resolvedX, nextY)) {
      resolvedY = nextY;
    }
    return clampPos(resolvedX, resolvedY);
  }, [clampPos, isPositionBlocked]);

  // Dừng di chuyển khi mở modal
  useEffect(() => {
    if (isMovementLocked) {
      keysDownRef.current.clear();
      targetClickPosRef.current = null;
      stuckFrameCountRef.current = 0;
      setIsWalking(false);
    }
  }, [isMovementLocked]);

  // Vòng lặp Game Loop 60 FPS
  useEffect(() => {
    let lastTime = performance.now();

    const gameLoop = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      if (isMovementLocked) {
        setIsWalking(false);
        animLoopRef.current = requestAnimationFrame(gameLoop);
        return;
      }

      let vx = 0;
      let vy = 0;
      const speed = 36.0; // Tốc độ di chuyển nhanh nhẹn, tự nhiên (36% / giây)

      const keys = keysDownRef.current;
      if (keys.has('ArrowUp') || keys.has('KeyW') || keys.has('w')) vy -= 1;
      if (keys.has('ArrowDown') || keys.has('KeyS') || keys.has('s')) vy += 1;
      if (keys.has('ArrowLeft') || keys.has('KeyA') || keys.has('a')) {
        vx -= 1;
        setFacingRight(false);
      }
      if (keys.has('ArrowRight') || keys.has('KeyD') || keys.has('d')) {
        vx += 1;
        setFacingRight(true);
      }

      if (vx !== 0 && vy !== 0) {
        vx *= 0.7071;
        vy *= 0.7071;
      }

      // Đọc Virtual Joystick (giữ ngón tay / giữ chuột kéo) nếu bàn phím không bấm
      if (vx === 0 && vy === 0 && joystickVectorRef?.current) {
        const jv = joystickVectorRef.current;
        if (Math.hypot(jv.vx, jv.vy) > 0.05) {
          vx = jv.vx;
          vy = jv.vy;
          if (vx > 0.08) setFacingRight(true);
          else if (vx < -0.08) setFacingRight(false);
        }
      }

      let isMovingNow = false;

      if (vx !== 0 || vy !== 0) {
        targetClickPosRef.current = null;
        stuckFrameCountRef.current = 0;
        isMovingNow = true;

        const prevX = posRef.current.x;
        const prevY = posRef.current.y;
        const nextX = prevX + vx * speed * dt;
        const nextY = prevY + vy * speed * dt;
        const resolved = stepWithCollision(prevX, prevY, nextX, nextY);
        setPlayerPos(resolved);

        // Cập nhật tiến độ Bước 1 của Hướng Dẫn Tương Tác (di chuyển đủ 12 đơn vị)
        if (tutorialStepRef.current === 'move') {
          const moved = Math.hypot(resolved.x - prevX, resolved.y - prevY);
          if (moved > 0.01) {
            tutorialDistRef.current += moved;
            const pct = Math.min(100, Math.round((tutorialDistRef.current / 12) * 100));
            setTutorialMovePct(pct);
            if (pct >= 100) {
              setTutorialStep('visit_house');
            }
          }
        }
      } else if (targetClickPosRef.current) {
        const target = targetClickPosRef.current;
        const dx = target.x - posRef.current.x;
        const dy = target.y - posRef.current.y;
        const dist = Math.hypot(dx, dy);

        if (dist > 0.6) {
          isMovingNow = true;
          const moveStep = Math.min(speed * dt, dist);
          const nextX = posRef.current.x + (dx / dist) * moveStep;
          const nextY = posRef.current.y + (dy / dist) * moveStep;
          const resolved = stepWithCollision(posRef.current.x, posRef.current.y, nextX, nextY);

          // Kiểm tra xem có bị kẹt hoàn toàn không
          const deltaMove = Math.hypot(resolved.x - posRef.current.x, resolved.y - posRef.current.y);
          if (deltaMove < 0.02) {
            stuckFrameCountRef.current = (stuckFrameCountRef.current || 0) + 1;
            // Chỉ huỷ target khi kẹt liên tiếp hơn 15 frames (~250ms)
            if (stuckFrameCountRef.current > 15) {
              targetClickPosRef.current = null;
              stuckFrameCountRef.current = 0;
              isMovingNow = false;
            }
          } else {
            stuckFrameCountRef.current = 0;
            setPlayerPos(resolved);
            if (dx > 0.15) setFacingRight(true);
            else if (dx < -0.15) setFacingRight(false);
          }
        } else {
          targetClickPosRef.current = null;
          stuckFrameCountRef.current = 0;
          isMovingNow = false;
        }
      }

      setIsWalking(isMovingNow);
      animLoopRef.current = requestAnimationFrame(gameLoop);
    };

    animLoopRef.current = requestAnimationFrame(gameLoop);
    return () => {
      if (animLoopRef.current) cancelAnimationFrame(animLoopRef.current);
    };
  }, [isMovementLocked, stepWithCollision]);

  // Kiểm tra địa danh gần nhất
  useEffect(() => {
    let closest = null;
    let minDistance = Infinity;

    for (const lm of activeLandmarks) {
      const dx = playerPos.x - lm.x;
      const dy = (playerPos.y - lm.y) * 1.25;
      const dist = Math.hypot(dx, dy);

      if (dist <= lm.radius && dist < minDistance) {
        minDistance = dist;
        closest = lm;
      }
    }

    if (closest?.id !== activeNearLandmark?.id) {
      setActiveNearLandmark(closest);
    }
  }, [playerPos, activeLandmarks, activeNearLandmark]);

  // Typewriter hội thoại (Đảm bảo luôn có nội dung lời thoại không bao giờ rỗng)
  useEffect(() => {
    if (!activeNearLandmark) {
      setDisplayedText('');
      setIsTypingDone(false);
      if (typewriterTimerRef.current) clearInterval(typewriterTimerRef.current);
      return;
    }

    const fullText =
      activeNearLandmark.dialogue ||
      (activeNearLandmark.speaker
        ? `Chào bạn nhỏ! Mình là ${activeNearLandmark.speaker}, rất vui được gặp bạn ở Thị Trấn Sao Bông nhé~`
        : 'Chào bạn nhỏ ghé thăm Thị Trấn Sao Bông~');

    setDisplayedText('');
    setIsTypingDone(false);

    let charIndex = 0;
    if (typewriterTimerRef.current) clearInterval(typewriterTimerRef.current);

    typewriterTimerRef.current = setInterval(() => {
      charIndex += 1;
      setDisplayedText(fullText.slice(0, charIndex));

      if (charIndex >= fullText.length) {
        clearInterval(typewriterTimerRef.current);
        setIsTypingDone(true);
      }
    }, 20);

    return () => {
      if (typewriterTimerRef.current) clearInterval(typewriterTimerRef.current);
    };
  }, [activeNearLandmark?.id]);

  // Kích hoạt tương tác
  const handleTriggerLandmark = useCallback(() => {
    if (!activeNearLandmark) return;

    if (activeNearLandmark.type === 'character') {
      const charMeta = TOWN_CHARACTERS.find(
        (c) => c.id === activeNearLandmark.charId || c.id === activeNearLandmark.id
      );
      if (charMeta && typeof onSelectCharacter === 'function') {
        onSelectCharacter(charMeta);
      }
    } else if (activeNearLandmark.type === 'user') {
      if (typeof onOpenUserHouse === 'function') onOpenUserHouse();
    } else if (activeNearLandmark.type === 'shop') {
      if (typeof onOpenShop === 'function' && activeNearLandmark.shopData) {
        onOpenShop(activeNearLandmark.shopData);
      }
    } else if (activeNearLandmark.type === 'fountain' || activeNearLandmark.id === 'wishing_star_jar') {
      if (typeof onOpenHistoryModal === 'function') onOpenHistoryModal();
      else if (typeof onClickCentralStarFountain === 'function') onClickCentralStarFountain();
    }
  }, [activeNearLandmark, onSelectCharacter, onOpenUserHouse, onOpenShop, onOpenHistoryModal, onClickCentralStarFountain]);

  // Báo dữ liệu hội thoại lên cha
  useEffect(() => {
    if (onDialogueChange) {
      onDialogueChange({
        activeNearLandmark,
        displayedText,
        isTypingDone,
        handleTriggerLandmark
      });
    }
  }, [activeNearLandmark, displayedText, isTypingDone, handleTriggerLandmark, onDialogueChange]);

  // Bắt phím
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (isMovementLocked) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'W', 's', 'S', 'a', 'A', 'd', 'D'].includes(e.key)) {
        e.preventDefault();
        keysDownRef.current.add(e.key);
      }

      if (e.key === ' ' || e.key === 'Enter') {
        if (activeNearLandmark) {
          e.preventDefault();
          handleTriggerLandmark();
        }
      }
    };

    const handleKeyUp = (e) => {
      keysDownRef.current.delete(e.key);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [isMovementLocked, activeNearLandmark, handleTriggerLandmark]);

  const residentDisplayName = resident?.nickname ? resident.nickname : 'Bạn Nhỏ Đáng Yêu';
  const isTouchDevice =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)')?.matches || navigator.maxTouchPoints > 0);

  return (
    <>
      {/* ================= HIỆU ỨNG CLICK RIPPLE (ĐỐM SAO CHỈ ĐÍCH ĐẾN) ================= */}
      {clickRipple && (
        <div
          style={{
            left: `${clickRipple.x}%`,
            top: `${clickRipple.y}%`,
            zIndex: Math.round(clickRipple.y * 10)
          }}
          className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none select-none"
        >
          <div className="relative flex items-center justify-center">
            <span className="w-8 h-8 rounded-full border-2 border-[#FFE066] bg-[#FFE066]/30 animate-ping" />
            <span className="absolute text-sm">✨</span>
          </div>
        </div>
      )}

      {/* ================= 1. HỘP THOẠI HỘI THOẠI (NẾU ĐƯỢC CHỈ ĐỊNH RENDER TRỰC TIẾP) ================= */}
      {renderDialogueDirectly && activeNearLandmark && !isMovementLocked && (
        <div className="fixed bottom-4 sm:bottom-6 left-1/2 !-translate-x-1/2 z-[930] w-full max-w-xl px-4 pointer-events-auto dialogue-box pop-in select-none">
          <div className="relative p-4 sm:p-5 rounded-3xl bg-white/95 backdrop-blur-md border-[3.5px] border-[#593A47] shadow-[0_8px_0_#593A47]">
            <div
              style={{ backgroundColor: activeNearLandmark.badgeBg || '#FFF4BD' }}
              className="absolute -top-4 left-6 px-3.5 py-1 rounded-xl border-[2.5px] border-[#593A47] shadow-[0_3px_0_#593A47] text-xs font-black text-[#593A47] flex items-center gap-1.5 uppercase tracking-wide"
            >
              <span>{activeNearLandmark.icon || '⭐'}</span>
              <span>{activeNearLandmark.speaker}</span>
            </div>

            <div className="pt-2 pb-1">
              <p className="text-sm sm:text-base font-extrabold text-[#593A47] leading-relaxed min-h-[44px]">
                &ldquo;{displayedText}&rdquo;
                {!isTypingDone && <span className="inline-block w-1.5 h-4 ml-1 bg-[#D9386A] animate-pulse" />}
              </p>
            </div>

            <div className="mt-2 pt-2 border-t-2 border-dashed border-[#F0DCE5] flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#8C6575] hidden sm:inline">
                * Nhấn phím <kbd className="px-1.5 py-0.5 rounded bg-gray-100 border border-[#593A47] font-mono text-[10px]">Space</kbd> để trò chuyện với {activeNearLandmark.speaker}
              </span>
              <button
                type="button"
                onClick={handleTriggerLandmark}
                className="px-3.5 py-1.5 rounded-xl bg-[#FFE066] hover:bg-[#FFD166] border-2 border-[#593A47] text-xs font-black text-[#593A47] shadow-[0_2px_0_#593A47] active:translate-y-0.5"
              >
                {activeNearLandmark.actionText || 'Trò chuyện ✨'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= 2. NHÂN VẬT ĐẠI DIỆN 2.5D (PLAYER SPRITE) ================= */}
      <div
        style={{
          left: `${playerPos.x}%`,
          top: `${playerPos.y}%`,
          zIndex: Math.round(playerPos.y * 10) + 1,
          transform: `translate(-50%, -85%) scale(${currentScale})`,
          transformOrigin: 'bottom center'
          // Đã bỏ transition: 'transform 0.08s' để chuyển động 60 FPS phản hồi tức thời, không giật lag
        }}
        className="absolute pointer-events-auto flex flex-col items-center select-none cursor-pointer"
        onClick={handleTriggerLandmark}
        title={`${residentDisplayName} — Chạm hoặc dùng phím để đi dạo khắp đồi!`}
      >
        {/* Bảng Tên Gỗ + Sprite bọc trong town-player-scale để chuẩn tỷ lệ Mobile/iPad mà giữ nguyên PC */}
        <div className="town-player-scale flex flex-col items-center">
        {/* Bảng Tên Gỗ Cư Dân gắn trên đầu */}
        <div className="mb-1 px-2.5 py-0.5 rounded-full bg-[#FFE57F] border-2 border-[#593A47] shadow-[0_2px_0_#593A47] text-[10px] sm:text-[11px] font-extrabold text-[#593A47] flex items-center gap-1 whitespace-nowrap">
          <span>🌟</span>
          <span>{residentDisplayName}</span>
        </div>

        {/* Sprite Bạn Nhỏ: Nhún nhẹ tự nhiên khi bước đi */}
        <div
          style={{
            transform: `scaleX(${facingRight ? 1 : -1})`,
            transition: 'transform 0.12s ease'
          }}
          className={`relative flex items-center justify-center ${
            isWalking ? 'translate-y-[-2px]' : ''
          }`}
        >
          {activeUserAvatar.src ? (
            <img
              src={activeUserAvatar.src}
              alt={activeUserAvatar.name || residentDisplayName}
              draggable={false}
              className="w-14 h-16 sm:w-16 sm:h-20 object-contain select-none drop-shadow-[0_4px_6px_rgba(89,58,71,0.35)]"
            />
          ) : (
            <svg
              viewBox="0 0 100 100"
              className="w-14 h-14 sm:w-16 sm:h-16 overflow-visible filter drop-shadow-[0_4px_6px_rgba(89,58,71,0.35)]"
            >
              <ellipse cx="50" cy="56" rx="34" ry="30" fill="#FFF4BD" stroke="#593A47" strokeWidth="3.5" />
              <path
                d="M50 14 L56 28 L70 30 L59 40 L62 54 L50 46 L38 54 L41 40 L30 30 L44 28 Z"
                fill="#FFE066"
                stroke="#593A47"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <circle cx="50" cy="34" r="4" fill="#FF85A9" stroke="#593A47" strokeWidth="1.8" />
              <ellipse cx="40" cy="52" rx="4" ry="5.5" fill="#593A47" />
              <circle cx="41.5" cy="50" r="1.8" fill="#FFFFFF" />
              <ellipse cx="60" cy="52" rx="4" ry="5.5" fill="#593A47" />
              <circle cx="61.5" cy="50" r="1.8" fill="#FFFFFF" />
              <ellipse cx="33" cy="58" rx="5" ry="3" fill="#FF85A9" opacity="0.65" />
              <ellipse cx="67" cy="58" rx="5" ry="3" fill="#FF85A9" opacity="0.65" />
              <path d="M46 59 Q50 63 54 59" fill="none" stroke="#593A47" strokeWidth="2.4" strokeLinecap="round" />
              <rect x="34" y="80" width="10" height="11" rx="5" fill="#FFD166" stroke="#593A47" strokeWidth="2.8" />
              <rect x="56" y="80" width="10" height="11" rx="5" fill="#FFD166" stroke="#593A47" strokeWidth="2.8" />
              <ellipse cx="20" cy="56" rx="6" ry="6" fill="#FFF4BD" stroke="#593A47" strokeWidth="2.8" />
              <ellipse cx="80" cy="56" rx="6" ry="6" fill="#FFF4BD" stroke="#593A47" strokeWidth="2.8" />
            </svg>
          )}
        </div>

        {/* Đổ bóng mặt cỏ dưới chân avatar */}
        <div className="w-12 h-3.5 -mt-1 rounded-full bg-[#593A47]/20 blur-[1px]" />
        </div>
      </div>

      {/* ================= 3. HƯỚNG DẪN TƯƠNG TÁC LẦN ĐẦU (FOCUS SPOTLIGHT 2 BƯỚC) ================= */}
      {/* Vòng sáng Focus trên ngôi nhà mục tiêu ở Bước 2 */}
      {isTownUnlocked && tutorialStep === 'visit_house' && tutorialTargetHouse && (
        <div
          style={{
            left: `${tutorialTargetHouse.x}%`,
            top: `${tutorialTargetHouse.y}%`,
            zIndex: 870,
          }}
          className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none select-none flex flex-col items-center"
        >
          <span className="mb-1 px-2.5 py-0.5 rounded-full bg-[#FFE066] border-2 border-[#593A47] shadow-[0_3px_0_#593A47] text-[10px] sm:text-xs font-black text-[#593A47] animate-bounce whitespace-nowrap">
            👇 Đi tới đây nhé!
          </span>
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full border-[4px] border-[#FFE066] bg-[#FFE066]/20 shadow-[0_0_24px_rgba(255,224,102,0.95)] animate-ping" />
        </div>
      )}

      {/* Thanh hướng dẫn nổi gọn phía dưới đỉnh màn hình (KHÔNG chặn kéo Joystick!) */}
      {isTownUnlocked && tutorialStep !== 'done' && tutorialOverlayHost && createPortal(
        <div
          style={{ top: 'calc(max(0.5rem, env(safe-area-inset-top)) + 48px)' }}
          className="fixed inset-x-0 mx-auto z-[920] w-[92vw] max-w-md pointer-events-none select-none pop-in"
        >
          <div className="pointer-events-auto px-3.5 py-2 rounded-2xl bg-[#FFFDF9]/95 border-[2.5px] border-[#593A47] shadow-[0_5px_0_#593A47] flex items-center gap-2.5 text-[#593A47]">
            <span className="w-9 h-9 rounded-xl bg-[#FFE066] border-2 border-[#593A47] flex items-center justify-center text-lg shrink-0 animate-bounce">
              {tutorialStep === 'move' ? '🕹️' : '🏡'}
            </span>
            <div className="flex-1 min-w-0">
              <div className="text-[11px] sm:text-xs font-black leading-snug">
                {tutorialStep === 'move'
                  ? 'Bước 1/2: Giữ ngón tay (hoặc giữ chuột) & kéo để bé di chuyển!'
                  : `Bước 2/2: Kéo bé đến gần cửa nhà ${tutorialTargetHouse?.speaker || 'cư dân'} để trò chuyện!`}
              </div>
              {tutorialStep === 'move' && (
                <div className="mt-1 w-full h-2 rounded-full bg-[#FFE4EE] border border-[#593A47] overflow-hidden">
                  <div
                    style={{ width: `${tutorialMovePct}%` }}
                    className="h-full bg-[#22C55E] transition-all duration-150"
                  />
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={finishTutorial}
              className="px-2 py-1 rounded-lg bg-[#FFE4EE] hover:bg-[#FFC9DC] border border-[#593A47] text-[10px] font-black text-[#593A47] shrink-0 cursor-pointer"
            >
              Bỏ qua
            </button>
          </div>
        </div>,
        tutorialOverlayHost
      )}
    </>
  );
}
