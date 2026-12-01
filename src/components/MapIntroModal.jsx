import React from 'react';
import { CHARACTER_SPRITES, TOWN_CHARACTERS } from '../data/characterSprites';
import { getMiniGameByNpcId } from '../config/minigamesConfig';
import { createSpaLinkHandler } from '../utils/spaNav';

const MAP_STORY_META = {
  map_hope_hill: {
    badge: 'Khu Vực Khởi Đầu',
    accentBg: '#FFF4BD',
    description:
      'Trái tim ấm áp của Thị Trấn Sao Bông với Đài Sao Hy Vọng, Tòa Thị Chính, Tiệm Bánh Bình Minh và Ngôi Nhà Của Bạn.',
  },
  map_astronomy_valley: {
    badge: 'Thung Lũng Huyền Diệu',
    accentBg: '#EFE5FF',
    description:
      'Vùng đất lung linh ánh trăng và dải ngân hà — nơi lý tưởng để nghe kể chuyện đêm, ngắm sao và thư giãn bên tách trà ấm.',
  },
  map_weather_lane: {
    badge: 'Con Phố Năng Lượng',
    accentBg: '#DFF8EB',
    description:
      'Con ngõ rộn ràng giai điệu Lofi, những cơn gió mát lành, kem tuyết mát rượi và tách cà phê chiều hoàng hôn.',
  },
  map_mischief_alley: {
    badge: 'Khu Phố Bí Mật • Map 4',
    accentBg: '#FFE4EE',
    description:
      'Góc phố tinh nghịch của Biệt Đội Siêu Quậy! Nơi diễn ra những màn ném tuyết kịch tính và loạt nhiệm vụ vui nhộn.',
  },
};

export default function MapIntroModal({ mapData, onClose }) {
  if (!mapData) return null;

  const meta = MAP_STORY_META[mapData.id] || {
    badge: 'Khu Vực Thị Trấn',
    accentBg: '#FFF4BD',
    description: mapData.subtitle || 'Khám phá những người bạn dễ thương và các hoạt động thú vị tại đây!',
  };

  const residentIds = (mapData.houses || [])
    .filter((h) => h.type === 'character')
    .map((h) => h.charId || h.id);

  const residents = residentIds
    .map((id) => TOWN_CHARACTERS.find((c) => c.id === id))
    .filter(Boolean);

  const mapMiniGames = residents
    .map((r) => getMiniGameByNpcId(r.id))
    .filter(Boolean);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[1200] bg-[#593A47]/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
    >
      <div className="kawaii-card w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden bg-gradient-to-b from-[#FFFDF9] to-[#FFF6FA] border-[3px] border-[#593A47] shadow-[0_8px_0_#593A47] pop-in text-[#593A47]">
        {/* Header bản đồ cố định trên cùng */}
        <div className="px-4 py-2.5 sm:py-3 border-b-2 border-[#E5D3DC] flex items-center justify-between gap-3 shrink-0 bg-white/75">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              style={{ backgroundColor: meta.accentBg }}
              className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl border-[2.5px] border-[#593A47] shadow-[0_3px_0_#593A47] flex items-center justify-center text-2xl sm:text-3xl shrink-0"
            >
              {mapData.icon || '🗺️'}
            </div>
            <div className="min-w-0">
              <span
                style={{ backgroundColor: meta.accentBg }}
                className="inline-block px-2 py-0.5 rounded-full border border-[#593A47] text-[9.5px] font-black mb-0.5"
              >
                ✨ Lần Đầu Đặt Chân • {meta.badge}
              </span>
              <h2 className="text-base sm:text-lg font-black leading-tight truncate">{mapData.name}</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-full bg-[#FFE4EE] hover:bg-[#FFC9DC] border-2 border-[#593A47] font-black text-sm flex items-center justify-center shrink-0 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Nội dung chính cuộn độc lập — 2 cột ngang trên mobile landscape & desktop */}
        <div className="p-3 sm:p-4 overflow-y-auto flex-1 space-y-2.5 sm:space-y-3">
          {/* Mô tả khu vực */}
          <p className="text-xs font-bold text-[#7D5867] leading-snug bg-white/90 rounded-2xl border-2 border-[#E5D3DC] px-3 py-2">
            {meta.description}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
            {/* Cột trái: Danh sách cư dân NPC trong map */}
            <div className="space-y-1.5">
              <div className="text-xs font-black text-[#593A47]">
                🏡 Cư dân sinh sống tại đây ({residents.length}):
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {residents.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center gap-1.5 p-1.5 rounded-xl bg-white border-2 border-[#593A47]/20"
                  >
                    <img
                      src={CHARACTER_SPRITES[r.id]}
                      alt={r.name}
                      className="w-8 h-8 object-contain shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-black truncate">{r.name}</div>
                      <div className="text-[9px] font-bold text-[#8C6575] truncate">{r.signName}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Cột phải: Danh sách Mini-Game có thể chơi tại map này */}
            <div className="space-y-1.5">
              <div className="text-xs font-black text-[#593A47]">
                🎮 Mini-Game tại khu vực này ({mapMiniGames.length}):
              </div>
              {mapMiniGames.length > 0 ? (
                <div className="space-y-1.5">
                  {mapMiniGames.map((mg) => (
                    <div
                      key={mg.id}
                      style={{ backgroundColor: mg.accentBg }}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl border-2 border-[#593A47]"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-black truncate">
                          {mg.icon} {mg.title}
                        </div>
                        <div className="text-[10px] font-bold text-[#7D5867] truncate">
                          Nhà {mg.npcName} • {mg.genre}
                        </div>
                      </div>
                      <a
                        href={`/minigame/${mg.id}`}
                        onClick={createSpaLinkHandler(`/minigame/${mg.id}`)}
                        className="kawaii-btn shrink-0 px-2.5 py-1 bg-[#FFE066] hover:bg-[#FFD166] text-[#593A47] font-black text-[11px]"
                      >
                        Chơi ▶
                      </a>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-[#FFF9FC] border-2 border-dashed border-[#E5D3DC] text-xs font-bold text-[#7D5867]">
                  ✨ Khu vực này có nhiều kỹ năng chữa lành &amp; nhiệm vụ thú vị cùng các cư dân!
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer dính đáy: Nút CTA chính luôn hiển thị không cần cuộn */}
        <div className="px-4 py-2.5 border-t-2 border-[#E5D3DC] bg-white/85 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="kawaii-btn w-full py-2 bg-[#FF85A9] hover:bg-[#FF6E99] text-[#593A47] font-black text-xs sm:text-sm cursor-pointer"
          >
            ✨ Bắt Đầu Khám Phá {mapData.shortName || mapData.name}!
          </button>
        </div>
      </div>
    </div>
  );
}
