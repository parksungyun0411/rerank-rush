// 질의와 글을 짧게 적기 위한 도우미. 글마다 아래 값을 가진다.
//   g    관련도 등급 0~3 (shift, duo 질의는 [처음/왼쪽, 나중/오른쪽])
//   sim  주제 가까움 0~3. 의미 신호가 보는 값이며 함정 글에서는 등급과 어긋난다
//   trap 함정 종류. 없으면 null
//   age  쓴 지 몇 달 됐는지
//   pop  클릭 규모 0~3
//
// 등급 기준: 3 질문에 바로 답한다 / 2 일부만 답하거나 돌아서 답한다 / 1 주변 이야기 / 0 쓸모없다

const doc = (g, sim, trap, t, b, age, pop) => ({ g, sim, trap, t, b, age, pop });

export const ok = (g, t, b, age, pop) => doc(g, g, null, t, b, age, pop);
export const two = (a, b2, t, b, age, pop) => doc([a, b2], [a, b2], null, t, b, age, pop);

// 함정. 등급은 0이 기본이고, 낡은 글과 방향이 다른 글만 1까지 받는다.
export const stuff = (t, b, age, pop) => doc(0, 1, 'stuff', t, b, age, pop);
export const homonym = (t, b, age, pop) => doc(0, 0, 'homonym', t, b, age, pop);
export const negation = (t, b, age, pop) => doc(0, 3, 'negation', t, b, age, pop);
export const bait = (t, b, age, pop = 3) => doc(0, 2, 'bait', t, b, age, pop);
export const stale = (g, t, b, age, pop) => doc(g, 3, 'stale', t, b, age, pop);
export const offside = (g, t, b, age, pop) => doc(g, 3, 'offside', t, b, age, pop);

// shift, duo 질의에 섞는 함정. 두 의도 모두에 쓸모없다.
export const both = (d) => ({ ...d, g: [d.g, d.g], sim: [d.sim, d.sim] });

export const plain = (id, q, terms, want, docs, extra = {}) => ({ id, kind: 'plain', q, terms, want, docs, fresh: false, ...extra });
export const shift = (id, q, terms, want, after, next, docs) => ({ id, kind: 'shift', q, terms, want, after, shift: next, docs, fresh: false });
export const duo = (id, q, terms, wants, docs) => ({ id, kind: 'duo', q, terms, wants, docs, fresh: false });
