import { hash } from './rng.js';

// 신호 네 가지. 카드 전체를 한꺼번에 훑어 주지만 저마다 속는 함정이 있다.
//   words   질의 단어가 몇 개 겹치는가(본문과 제목에서 실제로 센다)
//   date    언제 쓴 글인가
//   meaning 주제가 얼마나 가까운가(임베딩 유사도 흉내. 글에 적어 둔 sim 값에 잡음을 섞는다)
//   clicks  지금까지 몇 번 눌렸는가
export const SIGNALS = {
  words: { cost: 1, fooledBy: ['stuff', 'stale', 'homonym', 'negation', 'bait', 'offside'] },
  date: { cost: 1, fooledBy: ['stuff', 'homonym', 'negation', 'bait', 'offside'] },
  meaning: { cost: 3, fooledBy: ['stale', 'negation', 'offside'] },
  clicks: { cost: 2, fooledBy: ['stale', 'homonym', 'negation', 'bait'] },
};
export const SIGNAL_IDS = Object.keys(SIGNALS);

const lower = (s) => s.toLowerCase();

// 질의 단어가 글 안에서 겹치는 구간을 [시작, 끝) 목록으로 준다. 화면의 형광펜도 이 값을 그대로 쓴다.
export function matchRanges(terms, text) {
  const hay = lower(text);
  const hits = [];
  for (const term of terms) {
    const needle = lower(term);
    for (let at = hay.indexOf(needle); at !== -1; at = hay.indexOf(needle, at + needle.length)) {
      hits.push([at, at + needle.length]);
    }
  }
  hits.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged = [];
  for (const [s, e] of hits) {
    const last = merged[merged.length - 1];
    if (last && s < last[1]) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  return merged;
}

export function wordOverlap(terms, doc) {
  const text = lower(`${doc.t} ${doc.b}`);
  const distinct = terms.filter((term) => text.includes(lower(term))).length;
  const total = matchRanges(terms, text).length;
  return { distinct, total, of: terms.length, value: (distinct / terms.length) * 0.75 + (Math.min(total, 6) / 6) * 0.25 };
}

const jitter = (doc, salt) => (hash(`${doc.t}|${salt}`) % 1000) / 1000;

// 잡음을 더해도 1~99 안에 머문다.
// intent 가 'any' 면 두 뜻 가운데 가까운 쪽을 쓴다. 뜻이 둘인 질의에서 임베딩은 어느 쪽인지 가려 주지 못한다.
export function meaningScore(doc, intent) {
  const sim = !Array.isArray(doc.sim) ? doc.sim : intent === 'any' ? Math.max(...doc.sim) : doc.sim[intent];
  return Math.round([18, 39, 61, 82][sim] + (jitter(doc, `m${intent}`) - 0.5) * 34);
}

export function clickCount(doc) {
  return Math.round([24, 180, 1300, 9200][doc.pop] * (0.6 + jitter(doc, 'c')));
}

// 카드 목록 전체에 대해 한 신호를 읽는다. value 는 클수록 "좋아 보이는" 쪽이다.
// broken 이면 순위를 거꾸로 뒤집어, 가장 좋아 보여야 할 글이 가장 나빠 보인다.
export function readSignal(id, docs, { terms, intent = 0, broken = false }) {
  const readings = docs.map((doc) => {
    if (id === 'words') {
      const o = wordOverlap(terms, doc);
      return { value: o.value, distinct: o.distinct, total: o.total, of: o.of };
    }
    if (id === 'date') return { value: -doc.age, age: doc.age };
    if (id === 'meaning') {
      const score = meaningScore(doc, intent);
      return { value: score, score };
    }
    const count = clickCount(doc);
    return { value: count, count };
  });
  if (!broken) return readings;
  const ranked = readings.map((_, i) => i).sort((a, b) => readings[b].value - readings[a].value || a - b);
  const out = new Array(docs.length);
  ranked.forEach((docIndex, rank) => {
    out[docIndex] = readings[ranked[ranked.length - 1 - rank]];
  });
  return out;
}

// 신호 하나만 믿고 줄 세우면 나오는 순서. 균형 테스트와 결과 화면의 비교에 쓴다.
export function orderBySignal(id, docs, context) {
  const values = readSignal(id, docs, context);
  return docs.map((_, i) => i).sort((a, b) => values[b].value - values[a].value || a - b);
}
