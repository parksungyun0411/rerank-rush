import { mean } from './session.js';

export const GAME_URL = 'https://parksungyun0411.github.io/rerank-rush/';
const MARKS = ['·', '▵', '◇', '◆'];

// 읽힌 순서를 기호로 적는다. 두 사람 판은 각자 받은 등급을 빗금으로 나눈다.
export const marksOf = (grades) => grades.map((g) => g.map((x) => MARKS[x]).join('/')).join(grades.some((g) => g.length > 1) ? ' ' : '');

const two = (x) => x.toFixed(2);

export function shareText(session, text, { pace, chapterName, metNdcg }) {
  const head = session.mode === 'daily' ? `${text.daily} ${session.date}`
    : session.mode === 'night' ? `${text.night} ${text.points(session.points)}`
      : chapterName;
  const rounds = session.mode === 'night' ? session.results.slice(-5) : session.results;
  // 게임에서 이름을 알려 주기 전이거나, nDCG 를 바꾼 점수(질의가 바뀌는 판, 두 사람 판)가 섞이면 nDCG 라고 부르지 않는다.
  const average = metNdcg && session.queue.every((item) => item.question.kind === 'plain') ? text.averageNdcg : text.average;
  return [
    `${text.title} | ${head}`,
    `${average} ${two(mean(session.results))} (${text.untouched} ${two(mean(session.results, 'baseline'))})`,
    ...(session.mode === 'night' ? [text.lastFive] : []),
    ...rounds.map((r) => `${marksOf(r.grades)} ${two(r.score)}`),
    ...(pace === 'normal' ? [] : [text.paceNote[pace]]),
    GAME_URL,
  ].join('\n');
}

export function localDate(now) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
