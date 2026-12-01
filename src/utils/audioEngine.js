/**
 * Audio Engine nhẹ & êm ái chạy 100% offline trên trình duyệt / PWA (iOS & Android):
 * 1. Đài Phát Thanh 5 Kênh Nhạc Chill (Anh Tia Chớp):
 *    - Hỗ trợ 5 kênh nhạc nền thư giãn (Lofi Trà Chiều, Hộp Nhạc Sao Bông, Piano Sương Sớm, Lofi Đêm Đom Đóm, Gió Đồng Cỏ).
 *    - Sẵn sàng phát file MP3 bản quyền sạch đặt tại `public/audio/town/bgm-*.mp3` (khi bật `hasMp3: true`)
 *      và tự động chạy bộ Web Audio API 5 giai điệu riêng biệt, không gây lỗi 404.
 * 2. White Noise / Ambient Ru Ngủ (Bé Đom Đóm): Mưa rơi êm dịu, Đêm hè gió nhẹ, Lửa trại tí tách.
 */

const TOWN_BGM_TRACK_STORAGE_KEY = 'TTSB_TOWN_BGM_TRACK_V1';

export const TOWN_BGM_TRACKS = [
  {
    id: 'lofi_cafe',
    icon: '☕',
    name: 'Lofi Trà Chiều',
    mood: 'Ấm áp • Rhodes chill nhẹ',
    fileUrl: '/audio/town/bgm-lofi-cafe.mp3',
    hasMp3: false,
    accentBg: '#FFF3B0',
    barMs: 3200,
    filterHz: 900,
    wave: 'triangle',
    chords: [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [146.83, 174.61, 220.0, 261.63], // Dm7
      [130.81, 164.81, 196.0, 246.94], // Cmaj7
    ],
    melody: [523.25, 440.0, 392.0, 329.63, 349.23, 392.0, 440.0, 523.25],
  },
  {
    id: 'music_box',
    icon: '🌸',
    name: 'Hộp Nhạc Sao Bông',
    mood: 'Trong trẻo • Đáng yêu',
    fileUrl: '/audio/town/bgm-music-box.mp3',
    hasMp3: false,
    accentBg: '#FFE4EE',
    barMs: 2200,
    filterHz: 1900,
    wave: 'sine',
    chords: [
      [261.63, 329.63, 392.0], // C
      [220.0, 261.63, 329.63], // Am
      [174.61, 220.0, 261.63], // F
      [196.0, 246.94, 293.66], // G
    ],
    melody: [783.99, 659.25, 587.33, 523.25, 659.25, 783.99, 880.0, 783.99],
  },
  {
    id: 'cozy_piano',
    icon: '🎹',
    name: 'Piano Sương Sớm',
    mood: 'Thư giãn • Chữa lành',
    fileUrl: '/audio/town/bgm-cozy-piano.mp3',
    hasMp3: false,
    accentBg: '#E0F2FE',
    barMs: 2800,
    filterHz: 1250,
    wave: 'sine',
    chords: [
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [130.81, 164.81, 196.0, 246.94], // Cmaj7
      [146.83, 185.0, 220.0, 261.63],  // D7
    ],
    melody: [587.33, 493.88, 392.0, 440.0, 493.88, 587.33, 659.25, 587.33],
  },
  {
    id: 'night_rain_lofi',
    icon: '🌙',
    name: 'Lofi Đêm Đom Đóm',
    mood: 'Êm dịu • Ru ngủ chậm',
    fileUrl: '/audio/town/bgm-night-lofi.mp3',
    hasMp3: false,
    accentBg: '#EFE5FF',
    barMs: 3800,
    filterHz: 680,
    wave: 'triangle',
    chords: [
      [130.81, 155.56, 196.0, 233.08], // Cm7
      [116.54, 146.83, 174.61, 220.0], // Bbmaj7
      [103.83, 130.81, 155.56, 196.0], // Abmaj7
      [116.54, 146.83, 174.61, 196.0], // Bb6
    ],
    melody: [392.0, 349.23, 311.13, 293.66, 311.13, 349.23, 392.0, 466.16],
  },
  {
    id: 'meadow_breeze',
    icon: '🍃',
    name: 'Gió Đồng Cỏ Pastel',
    mood: 'Tươi mát • Nhẹ nhõm',
    fileUrl: '/audio/town/bgm-meadow.mp3',
    hasMp3: false,
    accentBg: '#DFF8EB',
    barMs: 2500,
    filterHz: 1450,
    wave: 'triangle',
    chords: [
      [146.83, 185.0, 220.0, 277.18], // Dmaj7
      [123.47, 146.83, 185.0, 220.0], // Bm7
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [110.0, 138.59, 164.81, 220.0], // A
    ],
    melody: [587.33, 659.25, 739.99, 659.25, 587.33, 493.88, 587.33, 440.0],
  },
];

export function getTownBgmTrackById(trackId) {
  return TOWN_BGM_TRACKS.find((t) => t.id === trackId) || TOWN_BGM_TRACKS[0];
}

export function getSavedTownBgmTrackId() {
  if (typeof window === 'undefined') return TOWN_BGM_TRACKS[0].id;
  try {
    const saved = localStorage.getItem(TOWN_BGM_TRACK_STORAGE_KEY);
    if (saved && TOWN_BGM_TRACKS.some((t) => t.id === saved)) return saved;
  } catch {
    // ignore
  }
  return TOWN_BGM_TRACKS[0].id;
}

export function saveTownBgmTrackId(trackId) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TOWN_BGM_TRACK_STORAGE_KEY, trackId);
  } catch {
    // ignore
  }
}

class TownAudioEngine {
  constructor() {
    this.ctx = null;
    this.lofiTimer = null;
    this.lofiAudioEl = null;
    this.isLofiPlaying = false;
    this.currentTrackId = getSavedTownBgmTrackId();

    this.ambientNodes = null;
    this.activeAmbientType = null; // null | 'rain' | 'night_breeze' | 'fireplace'
    this.ambientVolume = 0.45;
  }

  ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  getCurrentTrack() {
    return getTownBgmTrackById(this.currentTrackId);
  }

  // ==================== 1. ĐÀI PHÁT THANH 5 KÊNH NHẠC CHILL (ANH TIA CHỚP) ====================
  startLofi(trackId = this.currentTrackId) {
    const track = getTownBgmTrackById(trackId);
    this.currentTrackId = track.id;
    saveTownBgmTrackId(track.id);

    // Nếu đang phát kênh khác thì dừng sạch trước khi chuyển
    this.stopLofi();
    this.isLofiPlaying = true;

    // Ưu tiên phát MP3 nếu đã bổ sung file thật vào public/audio/town/
    if (track.hasMp3 && track.fileUrl && typeof Audio !== 'undefined') {
      const el = new Audio(track.fileUrl);
      el.loop = true;
      el.volume = 0.34;
      this.lofiAudioEl = el;
      el.addEventListener(
        'error',
        () => {
          if (this.lofiAudioEl === el) {
            this.lofiAudioEl = null;
            if (this.isLofiPlaying) this._startSynthTrack(track);
          }
        },
        { once: true }
      );
      el.play().catch(() => {
        if (this.lofiAudioEl === el) {
          this.lofiAudioEl = null;
          if (this.isLofiPlaying) this._startSynthTrack(track);
        }
      });
      return true;
    }

    return this._startSynthTrack(track);
  }

  _startSynthTrack(track) {
    const ctx = this.ensureContext();
    if (!ctx) {
      this.isLofiPlaying = false;
      return false;
    }

    let step = 0;
    const barSec = (track.barMs || 3200) / 1000;

    const playBar = () => {
      if (!this.ctx || !this.isLofiPlaying) return;
      const now = this.ctx.currentTime;
      const chord = track.chords[step % track.chords.length];

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(track.filterHz || 920, now);
      filter.Q.setValueAtTime(0.7, now);
      filter.connect(this.ctx.destination);

      // Rải hợp âm mềm mại (arpeggio nhẹ cho piano/music_box, chord ấm cho lofi)
      const spread = track.id === 'music_box' || track.id === 'cozy_piano' ? 0.14 : 0.06;
      chord.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = track.wave || 'triangle';
        const t0 = now + idx * spread;
        osc.frequency.setValueAtTime(freq, t0);

        const peak = track.id === 'music_box' ? 0.02 : 0.022;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(peak, t0 + (track.id === 'music_box' ? 0.05 : 0.3));
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(1.2, barSec - 0.15));

        osc.connect(gain);
        gain.connect(filter);
        osc.start(t0);
        osc.stop(t0 + barSec);
      });

      // Điểm xuyết 2 nốt giai điệu đặc trưng của kênh
      const melFreq1 = track.melody[(step * 2) % track.melody.length];
      const melFreq2 = track.melody[(step * 2 + 1) % track.melody.length];
      [
        { freq: melFreq1, offset: barSec * 0.28 },
        { freq: melFreq2, offset: barSec * 0.62 },
      ].forEach(({ freq, offset }) => {
        const melOsc = this.ctx.createOscillator();
        const melGain = this.ctx.createGain();
        melOsc.type = 'sine';
        const tStart = now + offset;
        melOsc.frequency.setValueAtTime(freq, tStart);
        melGain.gain.setValueAtTime(0.0001, tStart);
        melGain.gain.linearRampToValueAtTime(0.017, tStart + 0.06);
        melGain.gain.exponentialRampToValueAtTime(0.0001, tStart + Math.min(1.6, barSec * 0.52));
        melOsc.connect(melGain);
        melGain.connect(filter);
        melOsc.start(tStart);
        melOsc.stop(tStart + Math.min(1.7, barSec * 0.55));
      });

      step += 1;
    };

    playBar();
    this.lofiTimer = setInterval(playBar, track.barMs || 3200);
    return true;
  }

  stopLofi() {
    this.isLofiPlaying = false;
    if (this.lofiTimer) {
      clearInterval(this.lofiTimer);
      this.lofiTimer = null;
    }
    if (this.lofiAudioEl) {
      try {
        this.lofiAudioEl.pause();
        this.lofiAudioEl.src = '';
      } catch {
        // ignore
      }
      this.lofiAudioEl = null;
    }
  }

  // ==================== 2. WHITE NOISE / AMBIENT RU NGỦ (BÉ ĐOM ĐÓM) ====================
  createNoiseBuffer(ctx, durationSec = 3) {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * durationSec;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // Brown/Pink hybrid noise mềm tai, không chói gắt
    let lastOut = 0.0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.8;
    }
    return buffer;
  }

  startAmbient(type = 'rain', volume = this.ambientVolume) {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    this.stopAmbient();
    this.ambientVolume = volume;
    this.activeAmbientType = type;

    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.createNoiseBuffer(ctx, 4);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    let lfo = null;
    let crackleTimer = null;

    if (type === 'rain') {
      // Mưa rơi trên mái hiên: bandpass mượt 650Hz
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(680, now);
      filter.Q.setValueAtTime(0.45, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(volume * 0.22, now + 0.8);
    } else if (type === 'night_breeze') {
      // Đêm hè gió nhẹ: lowpass dịu lượn sóng theo LFO chậm
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, now);
      lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(0.16, now);
      lfoGain.gain.setValueAtTime(140, now);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start(now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(volume * 0.26, now + 0.8);
    } else {
      // Lửa trại tí tách: nền trầm ấm + tiếng tách củi ngẫu nhiên
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(220, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(volume * 0.28, now + 0.8);

      crackleTimer = setInterval(() => {
        if (!this.ctx || this.activeAmbientType !== 'fireplace') return;
        if (Math.random() > 0.55) return;
        const t = this.ctx.currentTime;
        const popOsc = this.ctx.createOscillator();
        const popGain = this.ctx.createGain();
        popOsc.type = 'triangle';
        popOsc.frequency.setValueAtTime(900 + Math.random() * 1400, t);
        popGain.gain.setValueAtTime(0.0001, t);
        popGain.gain.linearRampToValueAtTime(this.ambientVolume * 0.035, t + 0.004);
        popGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
        popOsc.connect(popGain);
        popGain.connect(this.ctx.destination);
        popOsc.start(t);
        popOsc.stop(t + 0.04);
      }, 240);
    }

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);

    this.ambientNodes = { source, filter, gain, lfo, crackleTimer };
    return true;
  }

  setAmbientVolume(volume) {
    this.ambientVolume = volume;
    if (this.ambientNodes?.gain && this.ctx) {
      const factor =
        this.activeAmbientType === 'rain'
          ? 0.22
          : this.activeAmbientType === 'night_breeze'
          ? 0.26
          : 0.28;
      this.ambientNodes.gain.gain.setTargetAtTime(volume * factor, this.ctx.currentTime, 0.1);
    }
  }

  stopAmbient() {
    if (this.ambientNodes) {
      try {
        this.ambientNodes.source?.stop();
        this.ambientNodes.lfo?.stop();
        if (this.ambientNodes.crackleTimer) clearInterval(this.ambientNodes.crackleTimer);
        this.ambientNodes.source?.disconnect();
        this.ambientNodes.gain?.disconnect();
      } catch {
        // ignore
      }
      this.ambientNodes = null;
    }
    this.activeAmbientType = null;
  }
}

export const townAudio = new TownAudioEngine();
