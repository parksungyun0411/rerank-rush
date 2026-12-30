// 작은 DOM 도우미. h('button.main', { onclick, 'aria-label': '...' }, 자식들)

const SVG = 'http://www.w3.org/2000/svg';

function build(node, props, children) {
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'style') Object.entries(value).forEach(([k, v]) => node.style.setProperty(k, v));
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

function split(name) {
  const [tag, ...classes] = name.split('.');
  return [tag || 'div', classes.join(' ')];
}

export function h(name, props, ...children) {
  const [tag, cls] = split(name);
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  return build(node, props, children);
}

export function s(name, props, ...children) {
  const [tag, cls] = split(name);
  const node = document.createElementNS(SVG, tag);
  if (cls) node.setAttribute('class', cls);
  return build(node, props, children);
}

export const calmMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// 등급 표시. 색이 아니라 모양과 숫자로 구분한다. 0 빈 원, 1 세모, 2 마름모, 3 여덟 모 보석
const GEMS = [
  () => s('circle', { cx: 12, cy: 12, r: 7.5, fill: 'none', 'stroke-width': 2.4 }),
  () => s('path', { d: 'M12 4 21 19.5H3Z' }),
  () => s('path', { d: 'M12 2.5 21.5 12 12 21.5 2.5 12Z' }),
  () => s('path', { d: 'M12 1 15 8 22.5 5.5 18.5 12 22.5 18.5 15 16 12 23 9 16 1.5 18.5 5.5 12 1.5 5.5 9 8Z' }),
];

export const gem = (grade, label) => s(`svg.gem.g${grade}`, {
  viewBox: '0 0 24 24', ...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' }),
}, GEMS[grade]());

export const icon = (path) => s('svg.icon', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: path }));

export const ICONS = {
  lens: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5 21 21',
  pause: 'M8 5v14M16 5v14',
  play: 'M7 4.5 19 12 7 19.5Z',
  sound: 'M4 9.5v5h3.5L12 19V5L7.5 9.5ZM16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  mute: 'M4 9.5v5h3.5L12 19V5L7.5 9.5ZM16 9.5l5 5M21 9.5l-5 5',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  hoist: 'M5 4h14M12 21V9M6.5 14.5 12 9l5.5 5.5',
  words: 'M4 18 9 5l5 13M5.8 14h6.4M17 9v9M14.5 18h5M14.5 9h5',
  date: 'M4.5 6.5h15v13h-15ZM4.5 11h15M8.5 4v4M15.5 4v4',
  meaning: 'M7 7.5a3 3 0 1 0 0-.01M17 16.5a3 3 0 1 0 0-.01M9.5 9.5l5 5M17 7.5h.01M7 16.5h.01',
  clicks: 'M9 9l11 4-4.8 2.2L13 20ZM9 3.5V6M3.5 9H6M5 5l1.8 1.8',
};
