/**
 * game/assets/sounds.ts
 * Định nghĩa thông số tổng hợp âm thanh Web Audio API (nhạc nền synth không gian + SFX)
 * giúp game chạy ngay không cần tải tệp âm thanh bên ngoài (0 lỗi 404).
 */

export interface SynthNote {
  freq: number;
  duration: number;
}

// Hợp âm arpeggio nền vũ trụ theo điệu D minor pentatonic
export const SPACE_ARP_FREQS = [
  146.83, // D3
  174.61, // F3
  220.0, // A3
  261.63, // C4
  293.66, // D4
  261.63, // C4
  220.0, // A3
  174.61, // F3
];

export const BASS_PAD_FREQS = [73.42, 65.41, 58.27, 65.41]; // D2, C2, Bb1, C2

/**
 * Tạo độ lệch cao độ ngẫu nhiên nhẹ (±8%) giúp hiệu ứng SFX tự nhiên, không bị nhàm chán
 */
export function jitterPitch(baseFreq: number, variance = 0.08): number {
  const factor = 1 + (Math.random() * 2 - 1) * variance;
  return baseFreq * factor;
}
