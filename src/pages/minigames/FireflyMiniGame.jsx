import React, { useState, useEffect, useRef, useCallback } from 'react';
import MiniGameShell from '../../components/MiniGameShell';
import { getMiniGameById, queueMiniGameReward } from '../../config/minigamesConfig';

const GOAL_POINTS = 20;
const TIME_LIMIT = 30;
const MAX_HP = 3;

export default function FireflyMiniGame() {
  const game = getMiniGameById('firefly');
  const [slots, setSlots] = useState(() => Array(9).fill(null)); // null | { kind: 'firefly' | 'golden' | 'bat', id }
  const [points, setPoints] = useState(0);
  const [hp, setHp] = useState(MAX_HP);
  const [timeLeft, setTimeLeft] = useState(TIME_LIMIT);
  const [result, setResult] = useState(null);

  const pointsRef = useRef(0);
  pointsRef.current = points;
  const hpRef = useRef(MAX_HP);
  hpRef.current = hp;
  const idRef = useRef(1);

  const handleRestart = useCallback(() => {
    setSlots(Array(9).fill(null));
    setPoints(0);
    setHp(MAX_HP);
    setTimeLeft(TIME_LIMIT);
    setResult(null);
  }, []);

  // Đếm ngược 30 giây
  useEffect(() => {
    if (result) return undefined;
    const t = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setResult({
            won: false,
            title: 'Hết Giờ Săn Đom Đóm! 🌙',
            summary: `Bạn ghi được ${pointsRef.current}/${GOAL_POINTS} điểm đom đóm. Thử lại nhanh tay hơn nhé!`,
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [result]);

  // Sinh đom đóm ngẫu nhiên ở 9 bụi cỏ đèn lồng
  useEffect(() => {
    if (result) return undefined;
    const spawner = setInterval(() => {
      const next = Array(9).fill(null);
      const count = 2 + (Math.random() < 0.45 ? 1 : 0);
      const picked = new Set();
      while (picked.size < count) {
        picked.add(Math.floor(Math.random() * 9));
      }
      picked.forEach((idx) => {
        const r = Math.random();
        const kind = r < 0.22 ? 'bat' : r < 0.42 ? 'golden' : 'firefly';
        next[idx] = { kind, id: idRef.current++ };
      });
      setSlots(next);
    }, 820);
    return () => clearInterval(spawner);
  }, [result]);

  const handleSlotTap = (idx) => {
    if (result) return;
    const item = slots[idx];
    if (!item) return;

    setSlots((prev) => prev.map((s, i) => (i === idx ? null : s)));

    if (item.kind === 'bat') {
      const nextHp = Math.max(0, hpRef.current - 1);
      hpRef.current = nextHp;
      setHp(nextHp);
      if (nextHp <= 0) {
        setResult({
          won: false,
          title: 'Đánh Thức Dơi Ngủ Gật Rồi! 🦇',
          summary: `Bạn ghi được ${pointsRef.current}/${GOAL_POINTS} điểm. Tránh chạm vào dơi 🦇 và thử lại nhé!`,
        });
      }
      return;
    }

    const add = item.kind === 'golden' ? 3 : 1;
    const nextPoints = pointsRef.current + add;
    pointsRef.current = nextPoints;
    setPoints(nextPoints);

    if (nextPoints >= GOAL_POINTS) {
      queueMiniGameReward({
        gameId: game.id,
        gameTitle: game.title,
        hearts: game.rewardHearts,
        stars: game.rewardStars,
      });
      setResult({
        won: true,
        title: 'Lọ Đom Đóm Rực Sáng! 🏮✨',
        summary: `Bạn đã bắt đủ ${nextPoints} điểm đom đóm thắp sáng khu vườn đêm cùng Bé Đom Đóm!`,
        rewardHearts: game.rewardHearts,
        rewardStars: game.rewardStars,
      });
    }
  };

  return (
    <MiniGameShell
      game={game}
      result={result}
      onRestart={handleRestart}
      themeBg="bg-gradient-to-b from-[#0F172A] via-[#1E1B4B] to-[#312E81]"
      headerCenter={
        <span className="px-3.5 py-1 rounded-full bg-[#FEF08A] border-2 border-[#593A47] shadow-[0_3px_0_#593A47] text-xs sm:text-sm font-black text-[#593A47]">
          ⏱️ {timeLeft}s
        </span>
      }
    >
      <div className="w-full h-full pt-12 sm:pt-16 pb-3 px-3 sm:px-6 flex items-center justify-center gap-4 sm:gap-8">
        {/* LEFT NIGHT HUD DOCK */}
        <aside className="w-[165px] sm:w-[215px] shrink-0 p-3 sm:p-4 rounded-3xl bg-[#1E1B4B]/90 backdrop-blur-sm border-[3px] border-[#FDE047]/70 shadow-[0_6px_0_rgba(0,0,0,0.45)] flex flex-col gap-2.5 text-center text-[#FEF9C3]">
          <div className="px-2.5 py-1.5 rounded-2xl bg-white/10 border border-[#FDE047]/40">
            <div className="text-[10px] font-black text-[#FDE047] uppercase">Đom đóm</div>
            <div className="text-lg sm:text-2xl font-black">✨ {points}/{GOAL_POINTS}</div>
          </div>

          <div className="w-full h-2.5 rounded-full bg-white/15 border border-[#FDE047]/50 overflow-hidden">
            <div
              style={{ width: `${Math.min(100, (points / GOAL_POINTS) * 100)}%` }}
              className="h-full bg-gradient-to-r from-[#FDE047] to-[#4ADE80] transition-all duration-200"
            />
          </div>

          <div className="text-base sm:text-xl tracking-widest">{'❤️'.repeat(hp)}</div>

          <div className="text-[10px] sm:text-xs font-black space-y-1 pt-1 border-t border-white/15">
            <div>✨ +1đ • 🌟 +3đ</div>
            <div className="text-[#FDA4AF]">Tránh 🦇 (-1❤️)</div>
          </div>
        </aside>

        {/* GIANT 3x3 FIREFLY GARDEN (~82dvh) */}
        <div className="p-3 sm:p-4 rounded-[1.75rem] bg-[#1E1B4B]/80 backdrop-blur-sm border-[3px] border-[#FDE047]/75 shadow-[0_8px_24px_rgba(253,224,71,0.2)] aspect-square h-[min(82dvh,520px)] max-w-full">
          <div className="grid grid-cols-3 grid-rows-3 gap-2.5 sm:gap-3.5 w-full h-full">
            {slots.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onPointerDown={() => handleSlotTap(idx)}
                className={`rounded-2xl border-2 flex flex-col items-center justify-center transition-all cursor-pointer active:scale-90 ${
                  item
                    ? item.kind === 'bat'
                      ? 'bg-[#4C1D95] border-[#FB7185] shadow-[0_0_16px_rgba(251,113,133,0.5)]'
                      : item.kind === 'golden'
                        ? 'bg-[#FEF08A]/25 border-[#FACC15] shadow-[0_0_18px_rgba(250,204,21,0.75)] scale-105'
                        : 'bg-[#FEF9C3]/20 border-[#FDE047] shadow-[0_0_14px_rgba(253,224,71,0.5)]'
                    : 'bg-white/5 border-white/15'
                }`}
              >
                {item ? (
                  <span className="text-3xl sm:text-5xl animate-bounce select-none">
                    {item.kind === 'bat' ? '🦇' : item.kind === 'golden' ? '🌟' : '✨'}
                  </span>
                ) : (
                  <span className="text-lg opacity-25 select-none">🌿</span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </MiniGameShell>
  );
}
