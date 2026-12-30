// 균형 점검표. 실행: node tools/balance.mjs
//   1) 그 근무에서 살 수 있는 신호 하나만 믿고 줄 세웠을 때의 평균 점수
//   2) 사람에 가깝게 흉내 낸 플레이어의 평균 점수(읽는 속도별, 느린 쪽이 신호 하나를 사서 그대로 믿을 때)
import { PACKS } from '../src/content/index.js';
import { CHAPTERS, startChapter } from '../src/engine/session.js';
import { orderBySignal } from '../src/engine/signals.js';
import { gradesOf, ruleOf, summarize } from '../src/engine/round.js';
import { scoreOrder } from '../src/engine/metrics.js';
import { playLikeHuman } from './bots.mjs';

const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const SEEDS = 6;
// 글자/초. 한국어와 영어는 글자 하나에 담기는 양이 달라 따로 둔다.
export const READING = { ko: { slow: 7, normal: 10 }, en: { slow: 15, normal: 21 } };

export function signalOnly(pack, chapter, id) {
  return avg(pack.chapters[chapter.id].map((q) => {
    const rule = ruleOf(q, Math.min(chapter.slots, q.docs.length - 1));
    return scoreOrder(rule, gradesOf(q), orderBySignal(id, q.docs, { terms: q.terms, intent: q.kind === 'duo' ? 'any' : 0 }));
  }));
}

export function humanMean(pack, index, { charsPerSecond, buy = [], seeds = SEEDS }) {
  const scores = [];
  for (let seed = 0; seed < seeds; seed++) {
    for (const { question, options } of startChapter(pack, index, `b${seed}`).queue) {
      scores.push(summarize(playLikeHuman(question, { ...options, units: 9 }, { seed, charsPerSecond, buy })).score);
    }
  }
  return avg(scores);
}

export function lazyMean(pack, index, seeds = SEEDS) {
  const scores = [];
  for (let seed = 0; seed < seeds; seed++) {
    for (const { question, options } of startChapter(pack, index, `b${seed}`).queue) {
      const rule = ruleOf(question, options.slots);
      const { firstOrder } = playLikeHuman(question, options, { seed, charsPerSecond: 10 });
      scores.push(scoreOrder(rule, gradesOf(question), firstOrder));
    }
  }
  return avg(scores);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const pack of Object.values(PACKS)) {
    console.log(`\n[${pack.lang}] 가만히 두기 / 신호 하나만 믿기 / 사람 흉내(느림, 보통, 느림+신호)`);
    CHAPTERS.forEach((chapter, i) => {
      const speed = READING[pack.lang];
      const cells = [
        `그대로 ${lazyMean(pack, i).toFixed(2)}`,
        ...chapter.signals.map((id) => `${id} ${signalOnly(pack, chapter, id).toFixed(2)}`),
        `느림 ${humanMean(pack, i, { charsPerSecond: speed.slow }).toFixed(2)}`,
        `보통 ${humanMean(pack, i, { charsPerSecond: speed.normal }).toFixed(2)}`,
        ...chapter.signals.map((id) => `+${id} ${humanMean(pack, i, { charsPerSecond: speed.slow, buy: [id] }).toFixed(2)}`),
      ];
      console.log(chapter.id.padEnd(10), cells.join('  '));
    });
  }
}
