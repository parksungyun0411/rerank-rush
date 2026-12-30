import { makeRng } from './rng.js';
import { SIGNAL_IDS } from './signals.js';
import { allQuestions } from '../content/index.js';

// 여러 판을 묶은 한 번의 근무. 연산 토큰과 아낀 시간이 판 사이로 이어진다.

export const SECONDS_PER_UNIT = 8;
export const MAX_UNITS = 9;
export const STAR_LINES = [0.7, 0.85, 0.95];
export const MAX_TRUST = 3;

const ALL = SIGNAL_IDS;

// 근무표. 신호는 그 신호가 가장 잘 통하는 함정과 함께 하나씩 열린다.
export const CHAPTERS = [
  { id: 'first', slots: 3, lead: 20, pace: 8, signals: [], units: 0 },
  { id: 'stuffing', slots: 5, lead: 20, pace: 6, signals: ['words'], units: 2 },
  { id: 'staleness', slots: 5, lead: 18, pace: 6, signals: ['words', 'date'], units: 3 },
  { id: 'homonyms', slots: 5, lead: 17, pace: 5.5, signals: ['words', 'date', 'meaning'], units: 5 },
  { id: 'negations', slots: 5, lead: 17, pace: 5.5, signals: ['words', 'date', 'meaning'], units: 5 },
  { id: 'baits', slots: 5, lead: 16, pace: 5.5, signals: ALL, units: 6 },
  { id: 'shifts', slots: 5, lead: 16, pace: 5, signals: ALL, units: 6 },
  { id: 'duos', slots: 5, lead: 18, pace: 5.5, signals: ALL, units: 5 },
  { id: 'liars', slots: 5, lead: 18, pace: 5.5, signals: ALL, units: 0, mod: 'liar' },
  { id: 'finals', slots: 5, lead: 16, pace: 5, signals: ALL, units: 6 },
];

export const PACES = { calm: 1.6, normal: 1, hasty: 0.72, manual: 1 };

// 화면에 두 자리로 보이는 값으로 판정한다. 0.95 로 보이는데 0.95 기준에 못 미치는 일이 없게.
export const reaches = (score, line) => Math.round(score * 100) >= Math.round(line * 100);

export function starsFor(mean) {
  return STAR_LINES.filter((line) => reaches(mean, line)).length;
}

export function addSaved(bank, seconds) {
  const total = bank.seconds + Math.max(0, seconds);
  const units = Math.min(MAX_UNITS, bank.units + Math.floor(total / SECONDS_PER_UNIT));
  return { units, seconds: total % SECONDS_PER_UNIT, earned: units - bank.units };
}

const slotsFor = (question, slots) => Math.min(slots, question.docs.length - 1);

function item(question, chapter, seed, extra = {}) {
  const mod = extra.mod ?? null;
  const open = mod === 'liar' || mod === 'blackout';
  const speed = extra.speed ?? 1;
  return {
    question, mod,
    options: {
      slots: slotsFor(question, chapter.slots), lead: chapter.lead * speed, pace: chapter.pace * speed,
      seed, signals: open ? ALL : chapter.signals, free: open, blackout: mod === 'blackout',
      broken: mod === 'liar' ? makeRng(`${seed}|${question.id}|broken`).pick(ALL) : null,
      waiting: extra.waiting ?? false,
    },
  };
}

export function startChapter(pack, chapterIndex, seed) {
  const chapter = CHAPTERS[chapterIndex];
  const queue = pack.chapters[chapter.id].map((question, i) => item(question, chapter, `${seed}|${i}`, {
    mod: chapter.mod, waiting: i === 0,
  }));
  return { mode: 'chapter', chapterIndex, chapterId: chapter.id, queue, index: 0, bank: { units: chapter.units, seconds: 0 }, results: [] };
}

const DAILY = { slots: 5, lead: 18, pace: 5.5, signals: ALL, units: 5 };

export function startDaily(pack, date) {
  const rng = makeRng(`daily|${pack.lang}|${date}`);
  const pool = rng.shuffle(allQuestions(pack).filter((q) => !pack.chapters.first.includes(q)));
  const plain = pool.filter((q) => q.kind === 'plain');
  const picks = [plain[0], plain[1], pool.find((q) => q.kind === 'shift'), pool.find((q) => q.kind === 'duo'), plain[2]];
  const queue = picks.map((question, i) => item(question, DAILY, `${date}|${i}`, { mod: i === 4 ? 'liar' : null, waiting: i === 0 }));
  return { mode: 'daily', date, queue, index: 0, bank: { units: DAILY.units, seconds: 0 }, results: [] };
}

export const nightSpeed = (index) => Math.max(0.55, 1 - 0.05 * Math.floor(index / 2));
export const nightLine = (index) => Math.min(0.85, 0.7 + 0.05 * Math.floor(index / 6));

// 야간 근무의 n번째 판. 앞 판들과 같은 질의가 바로 다시 나오지 않도록 한 바퀴를 다 돌고 나서 다시 섞는다.
export function nightItem(pack, seed, index) {
  const pool = allQuestions(pack).filter((q) => !pack.chapters.first.includes(q));
  const lap = Math.floor(index / pool.length);
  const question = makeRng(`night|${seed}|${lap}`).shuffle(pool)[index % pool.length];
  const rng = makeRng(`night|${seed}|${index}|mod`);
  const roll = rng.next();
  let mod = null;
  if (question.kind === 'plain' && index >= 3) mod = roll < 0.22 ? 'blackout' : roll < 0.44 ? 'liar' : null;
  return item(question, DAILY, `${seed}|${index}`, { mod, speed: nightSpeed(index), waiting: index === 0 });
}

export function startNight(pack, seed) {
  return {
    mode: 'night', seed, queue: [nightItem(pack, seed, 0)], index: 0,
    bank: { units: 4, seconds: 0 }, results: [], trust: MAX_TRUST, streak: 0, points: 0,
  };
}

export const currentItem = (session) => session.queue[session.index];

export function mean(results, key = 'score') {
  return results.length ? results.reduce((s, r) => s + r[key], 0) / results.length : 0;
}

// 한 판의 결과를 근무에 반영한다. caught 는 고장 난 신호를 맞혔는지(해당 없으면 null).
export function finishRound(session, summary, { caught = null } = {}) {
  const banked = addSaved({ units: summary.units, seconds: session.bank.seconds }, summary.savedSeconds);
  const result = {
    id: currentItem(session).question.id, mod: currentItem(session).mod,
    score: summary.score, baseline: summary.baseline, caught, earned: banked.earned,
    grades: summary.mine.map((row) => row.grades), trapsHit: summary.trapsHit, trapsDodged: summary.trapsDodged,
  };
  const next = { ...session, bank: { units: banked.units, seconds: banked.seconds }, results: [...session.results, result] };
  if (session.mode !== 'night') return next;

  // 본문을 못 읽는 판은 확인할 길이 적으니 기준을 낮춘다.
  const line = nightLine(session.index) - (result.mod === 'blackout' ? 0.1 : 0);
  const kept = reaches(summary.score, line);
  const streak = reaches(summary.score, 0.95) ? session.streak + 1 : 0;
  const healed = streak > 0 && streak % 3 === 0;
  result.line = line;
  result.kept = kept;
  result.points = Math.round(summary.score * 1000)
    + (reaches(summary.score, 0.9) ? Math.floor(summary.savedSeconds) * 10 : 0)
    + (caught ? 200 : 0);
  return {
    ...next, streak,
    trust: Math.min(MAX_TRUST, session.trust - (kept ? 0 : 1) + (healed ? 1 : 0)),
    points: session.points + result.points,
    bank: { ...next.bank, units: Math.min(MAX_UNITS, next.bank.units + 1) },
  };
}

export function isOver(session) {
  if (session.mode === 'night') return session.trust <= 0;
  return session.results.length >= session.queue.length;
}

export function advance(session, pack) {
  const index = session.index + 1;
  const queue = session.mode === 'night' ? [...session.queue, nightItem(pack, session.seed, index)] : session.queue;
  return { ...session, index, queue };
}
