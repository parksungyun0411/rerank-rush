import { s, calmMotion } from './dom.js';

// 시선. 눈동자는 보는 곳을 따라가고, 눈꺼풀은 기분을 나타낸다.
const LID = { shut: 0, sour: -15, calm: -24, wide: -36 };
const RING = 2 * Math.PI * 22;
let serial = 0;

export function createEye({ variant = 0 } = {}) {
  const id = `eye-clip-${serial++}`;
  const iris = s('g.iris', null,
    variant === 0 ? s('circle.disc', { cx: 24, cy: 24, r: 8 }) : s('rect.disc', { x: 17, y: 17, width: 14, height: 14, rx: 2, transform: 'rotate(45 24 24)' }),
    s('circle.pupil', { cx: 24, cy: 24, r: 3.6 }),
    s('circle.glint', { cx: 26.8, cy: 21, r: 1.6 }));
  const lid = s('rect.lid', { x: 6, y: 6, width: 36, height: 36 });
  const ring = s('circle.ring', { cx: 24, cy: 24, r: 22, 'stroke-dasharray': RING, 'stroke-dashoffset': 0, transform: 'rotate(-90 24 24)' });
  const svg = s(`svg.eye.v${variant}`, { viewBox: '0 0 48 48', 'aria-hidden': 'true' },
    s('clipPath', { id }, s('circle', { cx: 24, cy: 24, r: 17 })),
    s('circle.track', { cx: 24, cy: 24, r: 22 }), ring,
    s('circle.ball', { cx: 24, cy: 24, r: 17 }),
    s('g', { 'clip-path': `url(#${id})` }, iris, lid));

  let mood = 'calm';
  let timers = [];
  const setLid = (name) => { lid.style.transform = `translateY(${LID[name]}px)`; };
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const blink = () => {
    if (!calmMotion() && mood === 'calm') {
      setLid('shut');
      later(() => setLid(mood), 110);
    }
    later(blink, 2400 + Math.random() * 3200);
  };
  setLid(mood);
  later(blink, 1800);

  return {
    node: svg,
    look(dx, dy) {
      const far = Math.hypot(dx, dy) || 1;
      const reach = Math.min(8, far / 12);
      iris.style.transform = `translate(${(dx / far) * reach}px, ${(dy / far) * reach}px)`;
    },
    // 기분을 잠깐 바꿨다가 돌아온다.
    feel(name, ms = 900) {
      mood = name;
      setLid(name);
      later(() => {
        mood = 'calm';
        setLid(mood);
      }, ms);
    },
    // 다음 글을 읽기까지 남은 비율(1에서 0으로)
    remain(ratio) {
      ring.setAttribute('stroke-dashoffset', RING * (1 - ratio));
      svg.classList.toggle('soon', ratio < 0.3);
    },
    stop() {
      timers.forEach(clearTimeout);
      timers = [];
    },
  };
}
