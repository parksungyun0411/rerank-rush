// 효과음. 음원 파일 없이 WebAudio 로 만든다. 첫 손짓이 있어야 소리가 열린다.
let audio = null;
let enabled = true;

export const setSound = (on) => { enabled = on; };

function tone(freq, { at = 0, length = 0.12, type = 'sine', volume = 0.12, slide = 1 } = {}) {
  const start = audio.currentTime + at;
  const osc = audio.createOscillator();
  const amp = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  osc.frequency.exponentialRampToValueAtTime(freq * slide, start + length);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(amp).connect(audio.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

const SOUNDS = {
  pick: () => tone(520, { length: 0.05, volume: 0.05 }),
  move: () => tone(300, { length: 0.09, type: 'triangle', slide: 1.5 }),
  tick: () => tone(900, { length: 0.03, volume: 0.035, type: 'square' }),
  denied: () => tone(150, { length: 0.16, type: 'square', volume: 0.05, slide: 0.8 }),
  signal: () => [660, 990].forEach((f, i) => tone(f, { at: i * 0.05, length: 0.1, type: 'triangle', volume: 0.08 })),
  shift: () => [700, 500, 760].forEach((f, i) => tone(f, { at: i * 0.09, length: 0.14, type: 'sawtooth', volume: 0.05 })),
  grade0: () => tone(170, { length: 0.28, type: 'triangle', slide: 0.6, volume: 0.14 }),
  grade1: () => tone(330, { length: 0.16, type: 'triangle' }),
  grade2: () => [440, 554].forEach((f, i) => tone(f, { at: i * 0.05, length: 0.2 })),
  grade3: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.055, length: 0.28, volume: 0.1 })),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { at: i * 0.09, length: 0.35, volume: 0.09 })),
  over: () => [440, 370, 294].forEach((f, i) => tone(f, { at: i * 0.14, length: 0.3, type: 'triangle' })),
};

export function play(name) {
  if (!enabled) return;
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (!Context) return;
  audio ??= new Context();
  if (audio.state === 'suspended') audio.resume().catch(() => {}); // 새로 고치거나 떠나면 거부된다
  SOUNDS[name]();
}
