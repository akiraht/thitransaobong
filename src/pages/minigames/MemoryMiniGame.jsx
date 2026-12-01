import React, { useState, useEffect, useCallback } from 'react';
import MiniGameShell from '../../components/MiniGameShell';
import { getMiniGameById, queueMiniGameReward } from '../../config/minigamesConfig';
import { CHARACTER_SPRITES } from '../../data/characterSprites';

const CARD_CHARACTERS = [
  { id: 'star', name: 'Bé Sao Bông' },
  { id: 'moon', name: 'Chú Trăng' },
  { id: 'sun', name: 'Cô Nắng Mai' },
  { id: 'rainbow', name: 'Chị Cầu Vồng' },
  { id: 'aurora', name: 'Bà Cực Quang' },
  { id: 'snowflake', name: 'Cô Tuyết' },
  { id: 'firefly', name: 'Bé Đom Đóm' },
  { id: 'breeze', name: 'Chú Gió Mát' },
];

const TIME_LIMIT_SEC = 65;

function createShuffledDeck() {
  const doubled = [...CARD_CHARACTERS, ...CARD_CHARACTERS].map((char, idx) => ({
    uid: `${char.id}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    charId: char.id,
    name: char.name,
  }));
  for (let i = doubled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [doubled[i], doubled[j]] = [doubled[j], doubled[i]];
  }
  return doubled;
}

export default function MemoryMiniGame() {
  const game = getMiniGameById('memory');
  const [cards, setCards] = useState(createShuffledDeck);
  const [flippedIndices, setFlippedIndices] = useState([]);
  const [matchedIds, setMatchedIds] = useState(() => new Set());
  const [moves, setMoves] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TIME_LIMIT_SEC);
  const [isBusy, setIsBusy] = useState(false);
  const [result, setResult] = useState(null);

  const handleRestart = useCallback(() => {
    setCards(createShuffledDeck());
    setFlippedIndices([]);
    setMatchedIds(new Set());
    setMoves(0);
    setTimeLeft(TIME_LIMIT_SEC);
    setIsBusy(false);
    setResult(null);
  }, []);

  useEffect(() => {
    if (result) return undefined;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setResult({
            won: false,
            title: 'Hết Thời Gian Rồi! ⏳',
            summary: `Bạn đã ghép được ${matchedIds.size}/8 cặp thẻ cư dân. Thử lại nhanh tay hơn nhé!`,
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [result, matchedIds.size]);

  const handleCardClick = (idx) => {
    if (result || isBusy) return;
    const card = cards[idx];
    if (matchedIds.has(card.charId) || flippedIndices.includes(idx)) return;

    const nextFlipped = [...flippedIndices, idx];
    setFlippedIndices(nextFlipped);

    if (nextFlipped.length === 2) {
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const [i1, i2] = nextFlipped;

      if (cards[i1].charId === cards[i2].charId) {
        const nextMatched = new Set(matchedIds);
        nextMatched.add(cards[i1].charId);
        setMatchedIds(nextMatched);
        setFlippedIndices([]);

        if (nextMatched.size === CARD_CHARACTERS.length) {
          queueMiniGameReward({
            gameId: game.id,
            gameTitle: game.title,
            hearts: game.rewardHearts,
            stars: game.rewardStars,
          });
          setResult({
            won: true,
            title: 'Trí Nhớ Siêu Phàm! 🃏✨',
            summary: `Bạn đã ghép đủ 8/8 cặp thẻ cư dân chỉ trong ${nextMoves} lượt lật (còn dư ${timeLeft} giây)!`,
            rewardHearts: game.rewardHearts,
            rewardStars: game.rewardStars,
          });
        }
      } else {
        setIsBusy(true);
        setTimeout(() => {
          setFlippedIndices([]);
          setIsBusy(false);
        }, 620);
      }
    }
  };

  return (
    <MiniGameShell
      game={game}
      result={result}
      onRestart={handleRestart}
      themeBg="bg-gradient-to-br from-[#3B1D60] via-[#7E3AF2]/55 to-[#F9A8D4]"
      headerCenter={
        <span
          className={`px-3.5 py-1 rounded-full border-2 border-[#593A47] shadow-[0_3px_0_#593A47] text-xs sm:text-sm font-black ${
            timeLeft <= 15 ? 'bg-[#FECACA] text-[#B91C1C] animate-pulse' : 'bg-[#FFF3B0] text-[#593A47]'
          }`}
        >
          ⏱️ {timeLeft}s
        </span>
      }
    >
      <div className="w-full h-full pt-12 sm:pt-16 pb-3 px-3 sm:px-6 flex items-center justify-center gap-4 sm:gap-8">
        {/* LEFT KAWAII HUD DOCK */}
        <aside className="w-[165px] sm:w-[215px] shrink-0 p-3 sm:p-4 rounded-3xl bg-white/90 backdrop-blur-sm border-[3px] border-[#593A47] shadow-[0_6px_0_#593A47] flex flex-col gap-2.5 text-center">
          <div className="px-2.5 py-1.5 rounded-2xl bg-[#F3E8FF] border-2 border-[#593A47]">
            <div className="text-[10px] font-black text-[#7C3AED] uppercase">Mục tiêu</div>
            <div className="text-base sm:text-xl font-black text-[#593A47]">🃏 {matchedIds.size}/8 cặp</div>
          </div>

          <div className="w-full h-3 rounded-full bg-[#F1F5F9] border-2 border-[#593A47] overflow-hidden">
            <div
              style={{ width: `${(matchedIds.size / 8) * 100}%` }}
              className="h-full bg-gradient-to-r from-[#FF85A9] to-[#FFE066] transition-all duration-300"
            />
          </div>

          <div className="px-2.5 py-1.5 rounded-2xl bg-[#FFFDF2] border-2 border-[#E5D3DC]">
            <div className="text-[10px] font-black text-[#8C6575] uppercase">Số lượt lật</div>
            <div className="text-base sm:text-lg font-black text-[#593A47]">{moves}</div>
          </div>
        </aside>

        {/* GIANT 4x4 BOARD (~82dvh) */}
        <div className="p-2.5 sm:p-3.5 rounded-[1.75rem] bg-white/85 backdrop-blur-sm border-[3px] border-[#593A47] shadow-[0_8px_0_#593A47] aspect-square h-[min(82dvh,540px)] max-w-full">
          <div className="grid grid-cols-4 grid-rows-4 gap-2 sm:gap-2.5 w-full h-full">
            {cards.map((card, idx) => {
              const isMatched = matchedIds.has(card.charId);
              const isRevealed = isMatched || flippedIndices.includes(idx);

              return (
                <button
                  key={card.uid}
                  type="button"
                  onClick={() => handleCardClick(idx)}
                  className={`rounded-xl sm:rounded-2xl border-[2.5px] flex flex-col items-center justify-center p-1 transition-all duration-200 cursor-pointer ${
                    isMatched
                      ? 'bg-[#DFF8EB] border-[#16805D] scale-[0.97]'
                      : isRevealed
                        ? 'bg-[#FFFDF9] border-[#593A47] shadow-[0_3px_0_#593A47]'
                        : 'bg-gradient-to-br from-[#C4B5FD] to-[#F9A8D4] border-[#593A47] shadow-[0_4px_0_#593A47] hover:scale-[1.03]'
                  }`}
                >
                  {isRevealed ? (
                    <>
                      <img
                        src={CHARACTER_SPRITES[card.charId]}
                        alt={card.name}
                        className="w-8 h-8 sm:w-14 sm:h-14 object-contain drop-shadow"
                      />
                      <span className="hidden sm:block text-[9px] font-black text-[#593A47] truncate max-w-full">
                        {card.name}
                      </span>
                    </>
                  ) : (
                    <span className="text-xl sm:text-3xl drop-shadow">🌌</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </MiniGameShell>
  );
}
