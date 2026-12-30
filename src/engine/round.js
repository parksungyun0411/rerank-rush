import { makeRng } from './rng.js';
import { SIGNALS, SIGNAL_IDS, readSignal, wordOverlap } from './signals.js';
import { bestOrder, gain, intentAt, light, rawScore, scoreOrder, idcg, dcg } from './metrics.js';

// 한 질의를 처리하는 한 판. 상태를 바꾸지 않고 새 상태를 돌려준다.
//
// 시선은 1위부터 내려온다. timer 가 0이 되면 지금 자리의 글이 읽히고(locked) 다음 자리로 간다.
// manual 이면 시간이 흐르지 않고 readNow 로만 내려온다. 대신 아낀 시간도 없다.
// 읽힌 자리는 더 바꿀 수 없고, 아직 안 읽힌 자리끼리는 마음대로 바꿀 수 있다.

export const SHIFT_GRACE = 7;
export const MAX_LAZY_BASELINE = 0.8;

export const gradesOf = (question) => question.docs.map((d) => (Array.isArray(d.g) ? d.g : [d.g]));

export const ruleOf = (question, slots) => ({
  kind: question.kind,
  slots: Math.min(slots, question.docs.length),
  after: question.after ?? 0,
});

// 1차 검색 결과. 단어 겹침 점수에 잡음을 더해 줄 세운다.
// 이미 좋은 순서면 다시 정렬할 이유가 없으니, 그대로 두었을 때 점수가 기준을 넘는 순서는 버린다.
export function firstStageOrder(question, slots, seed) {
  const rng = makeRng(`${seed}|${question.id}`);
  const rule = ruleOf(question, slots);
  const grades = gradesOf(question);
  const base = question.docs.map((d) => wordOverlap(question.terms, d).value);
  let fallback = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    const noise = 0.25 + attempt * 0.05;
    const value = base.map((v) => v + (rng.next() - 0.5) * noise);
    const order = base.map((_, i) => i).sort((a, b) => value[b] - value[a]);
    const score = scoreOrder(rule, grades, order);
    if (score <= MAX_LAZY_BASELINE) return order;
    if (!fallback || score < fallback.score) fallback = { score, order };
  }
  return fallback.order;
}

export function createRound(question, options) {
  const {
    slots, lead, pace, seed = 1, units = 0, signals = [], free = false, broken = null,
    blackout = false, waiting = false, manual = false,
  } = options;
  const rule = ruleOf(question, slots);
  const order = firstStageOrder(question, slots, seed);
  return {
    question, rule, order, firstOrder: order,
    lead, pace, timer: lead, span: lead,
    locked: 0, intent: 0, phase: 'play', waiting, manual,
    signals: [...signals], bought: free ? [...signals] : [], free, broken, blackout,
    units, savedSeconds: 0, spent: 0, events: [],
  };
}

const isOpen = (state, index) => index >= state.locked && index < state.order.length;

function lockNext(state) {
  const events = [...state.events, { type: 'lock', index: state.locked, doc: state.order[state.locked] }];
  const locked = state.locked + 1;
  if (locked === state.rule.slots) return { ...state, locked, timer: 0, span: 0, phase: 'done', events: [...events, { type: 'done' }] };
  if (state.rule.kind === 'shift' && locked === state.rule.after) {
    const span = state.pace + SHIFT_GRACE;
    return { ...state, locked, intent: 1, timer: span, span, events: [...events, { type: 'shift' }] };
  }
  return { ...state, locked, timer: state.pace, span: state.pace, events };
}

function moveTo(state, doc, index) {
  const from = state.order.indexOf(doc);
  const to = Math.min(Math.max(index, state.locked), state.order.length - 1);
  if (state.phase !== 'play' || !isOpen(state, from) || from === to) return { ...state, events: [] };
  const order = [...state.order];
  order.splice(from, 1);
  order.splice(to, 0, doc);
  return { ...state, order, waiting: false, events: [{ type: 'move', doc, from, to }] };
}

export function step(state, action) {
  switch (action.type) {
    case 'tick': {
      if (state.phase !== 'play' || state.waiting || state.manual) return state.events.length ? { ...state, events: [] } : state;
      let next = { ...state, events: [], timer: state.timer - action.dt };
      while (next.phase === 'play' && next.timer <= 0) {
        const over = next.timer;
        next = lockNext(next);
        if (next.phase === 'play') next = { ...next, timer: next.timer + over };
      }
      return next;
    }
    case 'place':
      return moveTo(state, action.doc, action.index);
    case 'nudge':
      return moveTo(state, action.doc, state.order.indexOf(action.doc) + action.delta);
    case 'hoist':
      return moveTo(state, action.doc, state.locked);
    case 'readNow': {
      if (state.phase !== 'play') return { ...state, events: [] };
      const savedSeconds = state.savedSeconds + (state.manual ? 0 : Math.max(0, state.timer));
      return lockNext({ ...state, savedSeconds, waiting: false, events: [] });
    }
    case 'signal': {
      const { id } = action;
      const cost = SIGNALS[id].cost;
      if (state.phase !== 'play' || !state.signals.includes(id) || state.bought.includes(id)) return { ...state, events: [] };
      if (state.units < cost) return { ...state, events: [{ type: 'denied', id }] };
      return {
        ...state, units: state.units - cost, spent: state.spent + cost,
        bought: [...state.bought, id], events: [{ type: 'signal', id }],
      };
    }
    default:
      throw new Error(`알 수 없는 행동: ${action.type}`);
  }
}

export const currentQuery = (state) => (state.intent === 1 ? state.question.shift : state.question);

export const signalIntent = (state) => (state.rule.kind === 'duo' ? 'any' : state.intent);

// 산 신호를 지금 질의 기준으로 읽는다. 질의가 바뀌면 단어와 의미 값도 새 질의로 다시 계산된다.
export function visibleSignals(state) {
  const { terms } = currentQuery(state);
  return Object.fromEntries(SIGNAL_IDS.filter((id) => state.bought.includes(id)).map((id) => [
    id, readSignal(id, state.question.docs, { terms, intent: signalIntent(state), broken: state.broken === id }),
  ]));
}

// 지금까지 모은 만족과, 남은 자리를 가장 잘 채웠을 때의 만족(둘 다 최선 대비 비율)
export function progress(state) {
  const { rule, question } = state;
  const grades = gradesOf(question);
  const read = state.order.slice(0, state.locked);
  const best = bestOrder(rule, grades).score;
  return { now: rawScore(rule, grades, read) / best, max: bestOrder(rule, grades, read).score / best };
}

// 끝난 판을 채점하고 결과 화면이 그릴 재료를 만든다.
export function summarize(state) {
  const { rule, question } = state;
  const grades = gradesOf(question);
  const mine = state.order.slice(0, rule.slots);
  const best = bestOrder(rule, grades);
  const lazy = rawScore(rule, grades, state.firstOrder.slice(0, rule.slots));
  const raw = rawScore(rule, grades, mine);
  const gradeAt = (doc, i) => (rule.kind === 'duo' ? grades[doc] : [grades[doc][intentAt(rule, i)]]);
  const rows = (order) => order.map((doc, i) => ({
    doc, light: light(i), grades: gradeAt(doc, i), gains: gradeAt(doc, i).map(gain),
  }));
  const [read, ideal] = [rows(mine), rows(best.order)];
  // 함정이 앉은 자리에 더 값진 글이 있어야 했다면 걸린 것이다. 가장 좋은 순서에서도 읽히는 함정이 있으므로 읽혔다고 다 세지 않는다.
  const worth = (row) => row.gains.reduce((sum, x) => sum + x, 0);
  const fooled = (doc) => {
    const at = mine.indexOf(doc);
    return at >= 0 && raw < best.score - 1e-9 && worth(read[at]) < worth(ideal[at]);
  };
  const traps = question.docs.flatMap((d, doc) => (d.trap ? [{ id: d.trap, hit: fooled(doc) }] : []));
  const ratio = (x) => (best.score === 0 ? 0 : x / best.score);
  const result = {
    score: ratio(raw), baseline: ratio(lazy), raw, bestRaw: best.score,
    mine: read, best: ideal,
    trapsHit: traps.filter((x) => x.hit).map((x) => x.id),
    trapsDodged: traps.filter((x) => !x.hit).map((x) => x.id),
    savedSeconds: state.savedSeconds, spent: state.spent, units: state.units,
  };
  if (rule.kind === 'duo') {
    result.readers = [0, 1].map((r) => dcg(mine.map((d) => grades[d][r])) / idcg(grades.map((g) => g[r]), rule.slots));
  }
  return result;
}
