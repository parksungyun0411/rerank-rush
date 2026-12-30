import { s, h } from './dom.js';
import { gain, light } from '../engine/metrics.js';

// 넓이 그림. 칸의 너비가 자리의 빛, 높이가 보석이라 색칠된 넓이가 곧 DCG 다.
const W = 300, H = 74, TOP = 14, BASE = TOP + H, GAP = 3, MAX = 7;

export function areaChart(rows, { slots, tone, label, splitAt = null, showLight = false }) {
  const total = Array.from({ length: slots }, (_, i) => light(i)).reduce((a, b) => a + b, 0);
  const unit = (W - GAP * (slots - 1)) / total;
  let x = 0;
  const cells = rows.flatMap(({ grade }, i) => {
    const width = light(i) * unit;
    const height = (gain(grade) / MAX) * H;
    const left = x;
    x += width + GAP;
    return [
      s('rect.room', { x: left, y: TOP, width, height: H }),
      s(`rect.area.${tone}`, { x: left, y: BASE - height, width, height }),
      s('text.num', { x: left + width / 2, y: BASE - height - 4, 'text-anchor': 'middle' }, String(gain(grade))),
      showLight ? s('text.pct', { x: left + width / 2, y: BASE + 12, 'text-anchor': 'middle' }, `${Math.round(light(i) * 100)}%`) : null,
      splitAt === i ? s('path.split', { d: `M${left - GAP / 2} 0V${BASE + 4}` }) : null,
    ];
  });
  return h('div.chart', null, s('svg', {
    viewBox: `0 0 ${W} ${BASE + (showLight ? 16 : 3)}`, role: 'img', 'aria-label': label,
  }, ...cells));
}
