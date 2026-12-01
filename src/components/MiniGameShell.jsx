import React, { useState, useEffect, useRef } from 'react';
import { CHARACTER_SPRITES } from '../data/characterSprites';
import { createMiniGameBgmController, loadBgmMuted } from '../utils/miniGameAudio';
import { setMiniGameFreePlayMode } from '../config/minigamesConfig';
import { navigateSpa, createSpaLinkHandler } from '../utils/spaNav';
import {
  getDailyPlayInfo,
  consumeMiniGamePlay,
  purchaseExtraMiniGamePlay,
  getStarBalance,
  getStoredBadgeCount,
  isMiniGameUnlocked,
  unlockMiniGameWithStars,
} from '../utils/miniGameEconomy';

/**
 * FULL-SCREEN MINI-GAME ENGINE (PC & MOBILE NGANG — 100vw × 100dvh)
 * - Bỏ hoàn toàn header trắng & khung card gò bó: thế giới game phủ tràn 100% màn hình.
 * - Floating Transparent Top HUD nổi trực tiếp trên đỉnh màn hình (Back, Status, Score/Timer, Lượt, Sao, Loa).
 * - Bảng Kết Quả 3 Ngôi Sao phong cách Game Mobile Kawaii (Thắng/Thua, Đổi lượt -30⭐, Chơi lại / Sảnh / Về Thị Trấn).
 */
export default function MiniGameShell({
  game,
  statusBadge = null,
  headerCenter = null,
  headerRight = null,
  result = null, // { won: boolean, title: string, summary: string, rewardHearts?: number, rewardStars?: number, starsEarned?: number }
  onRestart = null,
  themeBg = 'bg-gradient-to-b from-[#BCE7FD] via-[#E8F8FF] to-[#FFFDF9]',
  children,
}) {
  const npcSprite = game?.npcId ? CHARACTER_SPRITES[game.npcId] : null;
  const [bgmMuted, setBgmMuted] = useState(loadBgmMuted);
  const bgmRef = useRef(null);

  const [starBalance, setStarBalance] = useState(getStarBalance);
  const [badgeCount] = useState(getStoredBadgeCount);
  const [unlocked, setUnlocked] = useState(() => isMiniGameUnlocked(game));
  const [playInfo, setPlayInfo] = useState(() => getDailyPlayInfo(game?.id));
  const [gateActive, setGateActive] = useState(
    () => !isMiniGameUnlocked(game) || getDailyPlayInfo(game?.id).remainingPlays <= 0
  );
  const [isFreePlay, setIsFreePlay] = useState(false);
  const [shopMsg, setShopMsg] = useState('');
  const [shareMsg, setShareMsg] = useState('');

  const consumedForResultRef = useRef(false);

  // Đồng bộ cờ Chơi Tự Do vào minigamesConfig (để queueMiniGameReward không cộng Sao/Tim khi đang chơi tự do)
  useEffect(() => {
    setMiniGameFreePlayMode(isFreePlay);
    return () => {
      setMiniGameFreePlayMode(false);
    };
  }, [isFreePlay]);

  useEffect(() => {
    if (!game?.id || gateActive) return;
    if (result && !consumedForResultRef.current) {
      consumedForResultRef.current = true;
      if (!isFreePlay) {
        const updated = consumeMiniGamePlay(game.id);
        setPlayInfo(updated);
      }
      setStarBalance(getStarBalance());
      setShopMsg('');
      setShareMsg('');
    } else if (!result) {
      consumedForResultRef.current = false;
    }
  }, [result, game?.id, gateActive, isFreePlay]);

  useEffect(() => {
    if (!game?.id) return undefined;
    const ctrl = createMiniGameBgmController(game.id);
    bgmRef.current = ctrl;

    const unlockAndPlay = () => {
      if (!ctrl.isMuted()) ctrl.tryPlay();
    };
    if (!ctrl.isMuted()) {
      ctrl.tryPlay();
    }
    window.addEventListener('pointerdown', unlockAndPlay, { once: true });
    window.addEventListener('keydown', unlockAndPlay, { once: true });

    return () => {
      window.removeEventListener('pointerdown', unlockAndPlay);
      window.removeEventListener('keydown', unlockAndPlay);
      ctrl.destroy();
      bgmRef.current = null;
    };
  }, [game?.id]);

  const handleToggleBgm = () => {
    const next = !bgmMuted;
    setBgmMuted(next);
    if (bgmRef.current) {
      bgmRef.current.setMuted(next);
    }
  };

  const handleReturnTown = () => {
    setMiniGameFreePlayMode(false);
    navigateSpa('/');
  };

  const handleStartFreePlay = () => {
    setMiniGameFreePlayMode(true);
    setIsFreePlay(true);
    setShopMsg('');
    setShareMsg('');
    consumedForResultRef.current = false;
    setGateActive(false);
    if (typeof onRestart === 'function') {
      onRestart();
    }
  };

  const handleShareAchievement = async () => {
    if (!result) return;
    const modeLabel = isFreePlay ? '🎮 Chế độ Tự Do' : '🏆 Chế độ Chính Thức';
    const starsLine = '⭐'.repeat(Math.max(1, starCount));
    const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const text = `${game?.icon || '🎮'} ${game?.title || 'Mini-Game'} — Thị Trấn Sao Bông\n${starsLine} ${result.title}\n${result.summary}\n(${modeLabel})\n👉 Chơi cùng mình tại: ${shareUrl}`;

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `Thành tích ${game?.title || 'Thị Trấn Sao Bông'}`,
          text,
          url: shareUrl || undefined,
        });
        setShareMsg('🎉 Đã mở chia sẻ thành tích thành công!');
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setShareMsg('📋 Đã sao chép thành tích! Dán gửi khoe bạn bè ngay nhé!');
        return;
      }
      setShareMsg('✨ Hãy chụp màn hình bảng thành tích này để khoe bạn bè nhé!');
    } catch {
      // Người dùng hủy hộp thoại share native -> fallback copy nhẹ
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          setShareMsg('📋 Đã sao chép thành tích vào bộ nhớ tạm!');
        }
      } catch {
        // ignore
      }
    }
  };

  const handleUnlockByStars = () => {
    const res = unlockMiniGameWithStars(game);
    setStarBalance(getStarBalance());
    if (res.ok) {
      const latestPlay = getDailyPlayInfo(game?.id);
      setUnlocked(true);
      setPlayInfo(latestPlay);
      setShopMsg('');
      if (latestPlay.remainingPlays > 0) {
        consumedForResultRef.current = false;
        setGateActive(false);
        if (typeof onRestart === 'function') {
          onRestart();
        }
      }
    } else {
      setShopMsg(res.message || 'Chưa đủ Sao để mở khóa!');
    }
  };

  const handleBuyExtraPlay = (autoRestart = false) => {
    const res = purchaseExtraMiniGamePlay(game?.id);
    setStarBalance(res.balance);
    setPlayInfo(res.info);
    if (res.ok) {
      setMiniGameFreePlayMode(false);
      setIsFreePlay(false);
      setShopMsg('');
      setShareMsg('');
      consumedForResultRef.current = false;
      setGateActive(false);
      if (autoRestart && typeof onRestart === 'function') {
        onRestart();
      }
    } else {
      setShopMsg(res.message || 'Không thể đổi thêm lượt!');
    }
  };

  const isOutOfPlaysBeforeStart = unlocked && gateActive && playInfo.remainingPlays <= 0;
  const starCount = result ? (result.starsEarned ?? (result.won ? 3 : 1)) : 0;

  return (
    <div
      className={`mg-fs-root relative w-screen h-[100dvh] overflow-hidden select-none text-[#593A47] ${themeBg}`}
    >
      {/* ================= FLOATING TRANSPARENT TOP HUD (KHÔNG NỀN, KHÔNG VIỀN HEADER) ================= */}
      <header className="mg-fs-hud fixed top-0 inset-x-0 z-30 pointer-events-none px-2.5 sm:px-5 pt-2 sm:pt-3 flex items-start justify-between gap-2">
        {/* Cụm Trái: Nút Quay Về + Avatar/Tên Game + Status Badge */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 pointer-events-auto min-w-0">
          <button
            type="button"
            onClick={handleReturnTown}
            aria-label="Về Thị Trấn"
            title="Về Thị Trấn"
            className="w-8 h-8 sm:w-10 sm:h-10 rounded-2xl bg-[#FFE4EE]/95 hover:bg-[#FFC9DC] border-[2.5px] border-[#593A47] shadow-[0_3px_0_#593A47] flex items-center justify-center text-sm sm:text-base font-black text-[#593A47] active:translate-y-0.5 transition cursor-pointer shrink-0"
          >
            ⬅️
          </button>

          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/85 backdrop-blur-xs border-2 border-[#593A47] shadow-[0_3px_0_#593A47] min-w-0">
            {npcSprite && (
              <img
                src={npcSprite}
                alt={game?.npcName}
                className="w-6 h-6 object-contain shrink-0"
              />
            )}
            <span className="font-black text-xs text-[#593A47] truncate max-w-[170px]">
              {game?.icon} {game?.title}
            </span>
          </div>

          {statusBadge && <div className="shrink-0">{statusBadge}</div>}
        </div>

        {/* Cụm Giữa: Điểm số / Đồng hồ nổi (nếu game truyền vào) */}
        {headerCenter && (
          <div className="pointer-events-none flex items-center justify-center shrink-0">
            {headerCenter}
          </div>
        )}

        {/* Cụm Phải: Số lượt (hoặc badge Tự Do) + Ví Sao + Nút Loa */}
        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto shrink-0">
          {isFreePlay ? (
            <span
              title="Chế độ Chơi Tự Do: tính điểm khoe thành tích, không thưởng Sao"
              className="px-2 sm:px-2.5 py-1 rounded-full bg-[#EFE5FF]/95 border-2 border-[#593A47] shadow-[0_2.5px_0_#593A47] text-[10px] sm:text-xs font-black text-[#6B21A8] flex items-center gap-1"
            >
              <span>🎮</span>
              <span>Tự Do</span>
            </span>
          ) : (
            <span
              title="Số lượt chơi còn lại hôm nay"
              className="px-2 sm:px-2.5 py-1 rounded-full bg-[#E8F6FF]/95 border-2 border-[#593A47] shadow-[0_2.5px_0_#593A47] text-[10px] sm:text-xs font-black flex items-center gap-1"
            >
              <span>🎟️</span>
              <span>{playInfo.remainingPlays}</span>
            </span>
          )}
          <span
            title="Số Sao Bông hiện có"
            className="px-2 sm:px-2.5 py-1 rounded-full bg-[#FFF3B0]/95 border-2 border-[#593A47] shadow-[0_2.5px_0_#593A47] text-[10px] sm:text-xs font-black flex items-center gap-1"
          >
            <span>⭐</span>
            <span>{starBalance}</span>
          </span>
          {headerRight}
          <button
            type="button"
            onClick={handleToggleBgm}
            aria-label={bgmMuted ? 'Bật nhạc nền' : 'Tắt nhạc nền'}
            title={bgmMuted ? 'Bật nhạc nền mini-game' : 'Tắt nhạc nền mini-game'}
            className={`w-8 h-8 sm:w-10 sm:h-10 rounded-2xl border-[2.5px] border-[#593A47] shadow-[0_3px_0_#593A47] flex items-center justify-center text-sm sm:text-base font-black cursor-pointer active:translate-y-0.5 transition ${
              bgmMuted ? 'bg-[#F1F5F9]/95 text-[#64748B]' : 'bg-[#FFF3B0]/95 text-[#593A47]'
            }`}
          >
            {bgmMuted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      {/* ================= VÙNG CHƠI GAME FULL-SCREEN 100vw × 100dvh ================= */}
      <main className="relative w-full h-full overflow-hidden">
        <div
          className={`w-full h-full ${!unlocked || isOutOfPlaysBeforeStart ? 'pointer-events-none select-none' : ''}`}
          aria-hidden={!unlocked || isOutOfPlaysBeforeStart ? 'true' : undefined}
        >
          {children}
        </div>

        {!unlocked && (
          <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#593A47]/45 backdrop-blur-xs">
            <div className="mg-gate-card kawaii-card w-full max-w-md p-5 sm:p-6 bg-gradient-to-b from-[#FFFDF9] to-[#FFF4F8] border-[3px] border-[#593A47] shadow-[0_8px_0_#593A47] text-center space-y-3 pop-in">
              <div className="mg-gate-icon mx-auto w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#F3E8FF] border-[3px] border-[#593A47] shadow-[0_4px_0_#593A47] flex items-center justify-center text-3xl">
                🔒
              </div>
              <div className="space-y-1">
                <h2 className="text-base sm:text-xl font-black text-[#593A47]">
                  Mở Khóa {game?.icon} {game?.title}
                </h2>
                <p className="text-xs sm:text-sm font-bold text-[#7D5867] leading-snug">
                  Mở khóa miễn phí khi đạt <strong>{game?.unlockBadges} Huy Hiệu</strong> (hiện có {badgeCount}) hoặc mở khóa sớm bằng Sao Bông!
                </p>
              </div>
              <div className="px-3 py-1.5 rounded-2xl bg-[#FFF3B0] border-2 border-[#593A47] text-xs font-black">
                ⭐ Số dư hiện tại: {starBalance} Sao Bông
              </div>
              {shopMsg && (
                <div className="px-3 py-1.5 rounded-xl bg-[#FFE4EE] border-2 border-[#E11D48] text-xs font-extrabold text-[#B91C1C]">
                  {shopMsg}
                </div>
              )}
              <div className="flex flex-col gap-2">
                {game?.unlockStars > 0 && (
                  <button
                    type="button"
                    onClick={handleUnlockByStars}
                    className="kawaii-btn w-full py-2.5 bg-[#FFE066] hover:bg-[#FFD166] text-[#593A47] font-black text-xs sm:text-sm cursor-pointer"
                  >
                    ⭐ Mở Khóa Ngay (-{game.unlockStars} Sao)
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleReturnTown}
                  className="kawaii-btn w-full py-2 bg-[#FFE4EE] hover:bg-[#FFC9DC] text-[#593A47] font-black text-xs sm:text-sm cursor-pointer"
                >
                  🏡 Về Thị Trấn
                </button>
              </div>
            </div>
          </div>
        )}

        {isOutOfPlaysBeforeStart && (
          <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#593A47]/45 backdrop-blur-xs">
            <div className="mg-gate-card kawaii-card w-full max-w-md p-5 sm:p-6 bg-gradient-to-b from-[#FFFDF9] to-[#FFF4F8] border-[3px] border-[#593A47] shadow-[0_8px_0_#593A47] text-center space-y-3 pop-in">
              <div className="mg-gate-icon mx-auto w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#FFF3B0] border-[3px] border-[#593A47] shadow-[0_4px_0_#593A47] flex items-center justify-center text-3xl">
                🎟️
              </div>
              <div className="space-y-1">
                <h2 className="text-base sm:text-xl font-black text-[#593A47]">Đã Hết Lượt Hôm Nay!</h2>
                <p className="text-xs sm:text-sm font-bold text-[#7D5867] leading-snug">
                  Mỗi game có <strong>1 lượt miễn phí / ngày</strong> (làm mới lúc 00:00) &amp; tối đa <strong>3 lần đổi bằng Sao</strong> (30 → 50 → 70 ⭐).
                </p>
              </div>
              <div className="flex items-center justify-center gap-3 px-3 py-1.5 rounded-2xl bg-[#FFFDF2] border-2 border-[#593A47] text-xs font-black">
                <span>⭐ Ví: {starBalance} Sao</span>
                <span>•</span>
                <span>Đã đổi: {playInfo.purchasesToday}/{playInfo.maxPurchases}</span>
              </div>
              {shopMsg && (
                <div className="px-3 py-1.5 rounded-xl bg-[#FFE4EE] border-2 border-[#E11D48] text-xs font-extrabold text-[#B91C1C]">
                  {shopMsg}
                </div>
              )}
              <div className="flex flex-col gap-2">
                {playInfo.canBuyMore ? (
                  <button
                    type="button"
                    onClick={() => handleBuyExtraPlay(true)}
                    className="kawaii-btn w-full py-2.5 bg-[#FFE066] hover:bg-[#FFD166] text-[#593A47] font-black text-xs sm:text-sm cursor-pointer"
                  >
                    🎟️ Đổi Thêm 1 Lượt (-{playInfo.nextBuyCost} ⭐ • Lần {playInfo.purchasesToday + 1}/{playInfo.maxPurchases})
                  </button>
                ) : (
                  <div className="px-3 py-2 rounded-2xl bg-[#F1F5F9] border-2 border-[#CBD5E1] text-xs font-black text-[#64748B]">
                    🌙 Bạn đã đổi tối đa 3 lượt hôm nay. Hẹn gặp lại lúc 00:00 ngày mai nhé!
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleStartFreePlay}
                  className="kawaii-btn w-full py-2 bg-[#EFE5FF] hover:bg-[#DDD6FE] text-[#593A47] font-black text-xs sm:text-sm cursor-pointer"
                >
                  🎮 Chơi Tự Do (Tính Điểm Khoe Bạn • Không Thưởng Sao)
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href="/minigame"
                    onClick={createSpaLinkHandler('/minigame')}
                    className="kawaii-btn py-2 bg-[#E8F6FF] hover:bg-[#BAE6FD] text-[#593A47] font-black text-xs sm:text-sm text-center"
                  >
                    🎮 Game Khác
                  </a>
                  <button
                    type="button"
                    onClick={handleReturnTown}
                    className="kawaii-btn py-2 bg-[#FF85A9] hover:bg-[#FF6E99] text-[#593A47] font-black text-xs sm:text-sm cursor-pointer"
                  >
                    🏡 Về Thị Trấn
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ================= BẢNG KẾT QUẢ 3 NGÔI SAO (PHONG CÁCH GAME MOBILE KAWAII) ================= */}
      {result && !gateActive && (
        <div className="fixed inset-0 z-50 bg-[#3A222D]/65 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
          <div className="mg-result-card relative w-full max-w-md pt-6 pb-4 px-5 rounded-[2rem] bg-gradient-to-b from-[#FFFDF7] via-[#FFF6E9] to-[#FFE8D6] border-[3.5px] border-[#593A47] shadow-[0_10px_0_#593A47] text-center space-y-2.5 sm:space-y-3.5 pop-in my-auto">
            {/* Dải Ruy-Băng Tiêu Đề Nổi Đỉnh Bảng */}
            <div
              className={`inline-flex items-center gap-1.5 px-5 py-1 rounded-full border-[3px] border-[#593A47] shadow-[0_4px_0_#593A47] font-black text-sm sm:text-base tracking-wide uppercase ${
                result.won
                  ? 'bg-gradient-to-r from-[#FFE066] via-[#FFD166] to-[#FFE066] text-[#593A47]'
                  : 'bg-gradient-to-r from-[#E9D5FF] via-[#FBCFE8] to-[#E9D5FF] text-[#593A47]'
              }`}
            >
              <span>{result.won ? '🏆' : '🌟'}</span>
              <span>{result.won ? 'CHIẾN THẮNG!' : 'THỬ LẠI NHÉ!'}</span>
            </div>

            {/* Hàng 3 Ngôi Sao Thành Tích */}
            <div className="flex items-end justify-center gap-2 pt-0.5">
              {[1, 2, 3].map((idx) => {
                const earned = idx <= starCount;
                return (
                  <span
                    key={idx}
                    className={`transition-transform duration-300 select-none ${
                      idx === 2 ? 'text-4xl sm:text-5xl -translate-y-1' : 'text-3xl sm:text-4xl'
                    } ${earned ? 'drop-shadow-[0_3px_0_#593A47]' : 'opacity-25 grayscale'}`}
                  >
                    ⭐
                  </span>
                );
              })}
            </div>

            {/* Tiêu đề & Tóm tắt */}
            <div className="space-y-0.5">
              <h2 className="text-base sm:text-xl font-black text-[#593A47] leading-tight">{result.title}</h2>
              <p className="text-[11px] sm:text-sm font-bold text-[#7D5867] leading-snug">
                {result.summary}
              </p>
            </div>

            {/* Khung Quà Thưởng (nếu chơi chính thức) hoặc Nhãn Chế Độ Tự Do */}
            {isFreePlay ? (
              <div className="py-1.5 px-3 rounded-2xl bg-[#EFE5FF] border-2 border-[#593A47] inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-black text-[#6B21A8]">
                <span>🎮</span>
                <span>Chế Độ Tự Do • Tính điểm khoe thành tích (Không cộng Sao)</span>
              </div>
            ) : (
              result.won && (result.rewardHearts || result.rewardStars) && (
                <div className="py-1.5 px-3 rounded-2xl bg-[#DFF8EB] border-2 border-[#593A47] inline-flex items-center justify-center gap-4 text-xs sm:text-sm font-black text-[#16805D]">
                  {result.rewardHearts > 0 && <span>💖 +{result.rewardHearts} Tim</span>}
                  {result.rewardStars > 0 && <span>⭐ +{result.rewardStars} Sao</span>}
                </div>
              )
            )}

            {/* Thanh Lượt Chơi & Ví Sao + Nút Chia Sẻ Thành Tích */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <div className="px-3 py-1 rounded-xl bg-white/90 border-2 border-[#E5D3DC] text-[11px] font-black text-[#7D5867] flex items-center justify-center gap-2.5">
                <span>{isFreePlay ? '🎮 Tự Do' : `🎟️ Còn ${playInfo.remainingPlays} lượt`}</span>
                <span>•</span>
                <span>⭐ Ví: {starBalance} Sao</span>
              </div>
              <button
                type="button"
                onClick={handleShareAchievement}
                className="px-3 py-1 rounded-xl bg-[#DFF8EB] hover:bg-[#A7F3D0] border-2 border-[#593A47] shadow-[0_2px_0_#593A47] text-[11px] font-black text-[#16805D] cursor-pointer active:translate-y-0.5 transition"
              >
                📸 Khoe Thành Tích
              </button>
            </div>

            {shareMsg && (
              <div className="px-3 py-1 rounded-xl bg-[#DFF8EB] border-2 border-[#16805D] text-[11px] font-extrabold text-[#065F46]">
                {shareMsg}
              </div>
            )}

            {shopMsg && (
              <div className="px-3 py-1 rounded-xl bg-[#FFE4EE] border-2 border-[#E11D48] text-[11px] font-extrabold text-[#B91C1C]">
                {shopMsg}
              </div>
            )}

            {/* Nút Đổi Lượt / Chơi Tự Do (khi hết lượt) + 3 nút hành động gọn 1 hàng ngang */}
            <div className="space-y-2 pt-0.5">
              {!isFreePlay && onRestart && playInfo.remainingPlays <= 0 && (
                <div className="flex flex-col sm:flex-row gap-1.5">
                  {playInfo.canBuyMore && (
                    <button
                      type="button"
                      onClick={() => handleBuyExtraPlay(true)}
                      className="kawaii-btn flex-1 py-2 bg-[#FFE066] hover:bg-[#FFD166] text-[#593A47] font-black text-xs sm:text-sm cursor-pointer"
                    >
                      🎟️ Đổi Lượt (-{playInfo.nextBuyCost}⭐)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleStartFreePlay}
                    className="kawaii-btn flex-1 py-2 bg-[#EFE5FF] hover:bg-[#DDD6FE] text-[#593A47] font-black text-xs sm:text-sm cursor-pointer"
                  >
                    🎮 Chơi Tự Do (0⭐)
                  </button>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                {onRestart && (isFreePlay || playInfo.remainingPlays > 0) ? (
                  <button
                    type="button"
                    onClick={onRestart}
                    className="kawaii-btn py-2 bg-[#FFE066] hover:bg-[#FFD166] text-[#593A47] font-black text-xs sm:text-sm cursor-pointer"
                  >
                    🔄 Chơi lại
                  </button>
                ) : (
                  <a
                    href="/minigame"
                    onClick={createSpaLinkHandler('/minigame')}
                    className="kawaii-btn py-2 bg-[#E8F6FF] hover:bg-[#BAE6FD] text-[#593A47] font-black text-xs sm:text-sm text-center flex items-center justify-center"
                  >
                    🎮 Sảnh
                  </a>
                )}
                {onRestart && (isFreePlay || playInfo.remainingPlays > 0) && (
                  <a
                    href="/minigame"
                    onClick={createSpaLinkHandler('/minigame')}
                    className="kawaii-btn py-2 bg-[#E8F6FF] hover:bg-[#BAE6FD] text-[#593A47] font-black text-xs sm:text-sm text-center flex items-center justify-center"
                  >
                    🎮 Sảnh
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleReturnTown}
                  className={`kawaii-btn py-2 bg-[#FF85A9] hover:bg-[#FF6E99] text-[#593A47] font-black text-xs sm:text-sm cursor-pointer ${
                    onRestart && (isFreePlay || playInfo.remainingPlays > 0) ? '' : 'col-span-2'
                  }`}
                >
                  🏡 Thị Trấn
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
