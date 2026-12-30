// 규칙 엔진을 실제 행동(옮기기, 신호 사기, 시간 흐름)으로 조작하는 가상 플레이어. 테스트와 균형 점검에 쓴다.
import { step, gradesOf, visibleSignals, createRound } from '../src/engine/round.js';
import { bestOrder, gain, light } from '../src/engine/metrics.js';
import { makeRng } from '../src/engine/rng.js';

const MOVE_SECONDS = 0.7;

const tick = (state, dt) => step(state, { type: 'tick', dt });

// 정답을 아는 풀이기. 시선이 지나가기 전에 한 번에 한 장씩, 옮길 때마다 0.7초를 쓰며 최선의 순서를 만든다.
export function solve(question, options) {
  let state = createRound(question, { ...options, waiting: false });
  const target = bestOrder(state.rule, gradesOf(question)).order;
  let moves = 0;
  target.forEach((doc, index) => {
    if (state.order[index] === doc) return;
    state = tick(state, MOVE_SECONDS);
    state = step(state, { type: 'place', doc, index });
    moves++;
  });
  while (state.phase === 'play') state = tick(state, 0.5);
  return { state, moves };
}

// 등급은 알지만 질의가 바뀔 것은 모르는 풀이기. 바뀐 뒤에야 새 등급으로 다시 세운다.
// 처음 의도에서 등급이 같은 글이 여럿이면 나중에 더 아까운 쪽을 골라 버리는 최악의 경우를 따른다.
export function solveWithoutForesight(question, options) {
  let state = createRound(question, { ...options, waiting: false });
  const grades = gradesOf(question);
  while (state.phase === 'play') {
    const { intent, locked } = state;
    const open = state.order.slice(locked);
    const doc = open.sort((a, b) => grades[b][intent] - grades[a][intent] || (intent === 0 ? grades[b][1] - grades[a][1] : 0))[0];
    state = step(state, { type: 'hoist', doc });
    while (state.phase === 'play' && state.locked === locked) state = tick(state, 0.25);
  }
  return state;
}

// 사람에 가깝게 흉내 낸 플레이어.
//   제목을 훑어 흐릿한 추정을 갖는다. 함정은 제목만 보면 그럴듯하다.
//   본문은 한 장씩, 읽는 속도만큼 시간을 들여 읽고 나서야 등급을 안다.
//   신호를 사면 그 값으로 추정을 고쳐 읽을 순서를 정한다.
export function playLikeHuman(question, options, { seed, charsPerSecond, buy = [] }) {
  const rng = makeRng(`human|${seed}|${question.id}`);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next());
  const grades = gradesOf(question);
  let state = createRound(question, { ...options, waiting: false });
  const readers = state.rule.kind === 'plain' ? 1 : 2;
  const known = new Set();
  const guesses = question.docs.map((doc, d) => Array.from({ length: readers }, (_, r) => (doc.trap ? 2.2 : grades[d][r]) + gauss() * 0.9));

  for (const id of buy) {
    state = step(state, { type: 'signal', id });
    if (!state.bought.includes(id)) continue;
    const values = visibleSignals(state)[id].map((v) => v.value);
    const ranked = values.map((_, i) => i).sort((a, b) => values[b] - values[a]);
    ranked.forEach((d, rank) => {
      const hint = 3 * (1 - rank / (ranked.length - 1));
      guesses[d] = guesses[d].map((g) => g * 0.35 + hint * 0.65);
    });
  }

  const column = () => (state.rule.kind === 'shift' ? [state.intent] : state.rule.kind === 'duo' ? [0, 1] : [0]);
  const believed = (d) => column().map((c) => (known.has(d) ? grades[d][c] : guesses[d][c]));
  const sum = (xs) => xs.reduce((a, b) => a + b, 0);
  // 두 사람 판에서는 지금까지 덜 받은 쪽을 먼저 챙긴다.
  const worth = (d) => {
    if (state.rule.kind !== 'duo') return believed(d)[0];
    const got = [0, 1].map((r) => sum(state.order.slice(0, state.locked).map((x, i) => gain(grades[x][r]) * light(i))));
    const poor = got[0] <= got[1] ? 0 : 1;
    return believed(d)[poor] + believed(d)[1 - poor] * 0.4;
  };
  const arrange = () => {
    const open = state.order.slice(state.locked);
    const best = open.reduce((a, b) => (worth(b) > worth(a) + 0.01 ? b : a), open[0]);
    if (state.order[state.locked] === best) return;
    state = tick(state, MOVE_SECONDS);
    state = step(state, { type: 'hoist', doc: best });
  };
  const chars = (text) => text.length / charsPerSecond;

  state = tick(state, chars(question.q + question.docs.map((d) => d.t).join('')) / 1.4);
  while (state.phase === 'play') {
    arrange();
    if (state.phase !== 'play') break;
    const unread = state.order.slice(state.locked).filter((d) => !known.has(d));
    if (!unread.length || state.blackout) {
      state = tick(state, 0.5);
      continue;
    }
    const next = unread.reduce((a, b) => (worth(b) > worth(a) ? b : a));
    state = tick(state, 0.5 + chars(question.docs[next].b));
    known.add(next);
  }
  return state;
}

