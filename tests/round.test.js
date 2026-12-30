import test from 'node:test';
import assert from 'node:assert/strict';
import { createRound, progress, step, summarize, visibleSignals, SHIFT_GRACE, currentQuery } from '../src/engine/round.js';
import { matchRanges, readSignal, wordOverlap } from '../src/engine/signals.js';
import { PACKS } from '../src/content/index.js';

const plainQ = PACKS.ko.chapters.stuffing[0];
const shiftQ = PACKS.ko.chapters.shifts[0];
const duoQ = PACKS.ko.chapters.duos[0];
const base = { slots: 5, lead: 10, pace: 4, seed: 'test', units: 5, signals: ['words', 'date', 'meaning', 'clicks'] };
const tick = (s, dt) => step(s, { type: 'tick', dt });

test('첫 자리는 준비 시간이 지나야 읽히고, 그 뒤로는 일정한 간격으로 읽힌다', () => {
  let s = createRound(plainQ, base);
  s = tick(s, 9.9);
  assert.equal(s.locked, 0);
  s = tick(s, 0.2);
  assert.equal(s.locked, 1);
  s = tick(s, 4);
  assert.equal(s.locked, 2);
});

test('한 번에 긴 시간이 흘러도 자리를 건너뛰지 않고 끝까지 간다', () => {
  const s = tick(createRound(plainQ, base), 1000);
  assert.equal(s.phase, 'done');
  assert.equal(s.locked, 5);
  assert.deepEqual(s.events.filter((e) => e.type === 'lock').map((e) => e.index), [0, 1, 2, 3, 4]);
});

test('시간을 잘게 나눠 흘려도 한꺼번에 흘린 것과 결과가 같다', () => {
  let fine = createRound(plainQ, base);
  for (let i = 0; i < 1300; i++) fine = tick(fine, 0.01);
  const coarse = tick(createRound(plainQ, base), 13);
  assert.equal(fine.locked, coarse.locked);
  assert.ok(Math.abs(fine.timer - coarse.timer) < 1e-6);
});

test('이미 읽힌 글은 옮길 수 없고, 읽힌 자리로 끼워 넣을 수도 없다', () => {
  let s = tick(createRound(plainQ, base), 10.5);
  const top = s.order[0];
  assert.deepEqual(step(s, { type: 'place', doc: top, index: 3 }).order, s.order);
  const last = s.order[6];
  s = step(s, { type: 'place', doc: last, index: 0 });
  assert.equal(s.order[0], top);
  assert.equal(s.order[1], last);
});

test('다음 자리로 올리기는 시선 바로 아래에 꽂고 나머지 순서는 지킨다', () => {
  const s = createRound(plainQ, base);
  const doc = s.order[4];
  const after = step(s, { type: 'hoist', doc });
  assert.equal(after.order[0], doc);
  assert.deepEqual(after.order.slice(1), s.order.filter((d) => d !== doc));
});

test('어떤 행동을 해도 글이 사라지거나 두 번 나오지 않는다', () => {
  let s = createRound(plainQ, base);
  for (let i = 0; i < 200; i++) {
    const type = ['place', 'nudge', 'hoist', 'tick'][i % 4];
    s = step(s, { type, doc: i % 7, index: (i * 5) % 9, delta: i % 2 ? 1 : -1, dt: 0.1 });
    assert.deepEqual([...s.order].sort(), [0, 1, 2, 3, 4, 5, 6]);
  }
});

test('상태를 바꾸지 않고 새 상태를 돌려준다', () => {
  const s = createRound(plainQ, base);
  const copy = JSON.stringify(s);
  step(s, { type: 'hoist', doc: s.order[3] });
  step(s, { type: 'readNow' });
  step(s, { type: 'signal', id: 'words' });
  assert.equal(JSON.stringify(s), copy);
});

test('지금 읽기는 남은 시간을 아낀 시간으로 쌓는다', () => {
  let s = tick(createRound(plainQ, base), 4);
  s = step(s, { type: 'readNow' });
  assert.equal(s.locked, 1);
  assert.ok(Math.abs(s.savedSeconds - 6) < 1e-9);
  s = step(s, { type: 'readNow' });
  assert.ok(Math.abs(s.savedSeconds - 10) < 1e-9);
});

test('직접 넘기기에서는 시간이 흐르지 않고 아낀 시간도 없다', () => {
  let s = createRound(plainQ, { ...base, manual: true });
  s = tick(s, 500);
  assert.equal(s.locked, 0);
  s = step(s, { type: 'readNow' });
  assert.equal(s.locked, 1);
  assert.equal(s.savedSeconds, 0);
});

test('첫 판은 카드를 움직이거나 읽기 전까지 시선이 기다린다', () => {
  let s = createRound(plainQ, { ...base, waiting: true });
  s = tick(s, 60);
  assert.equal(s.locked, 0);
  s = step(s, { type: 'hoist', doc: s.order[2] });
  assert.equal(s.waiting, false);
  assert.equal(tick(s, 10.1).locked, 1);
});

test('신호는 값만큼 연산을 쓰고, 두 번 사도 한 번만 받는다', () => {
  let s = createRound(plainQ, base);
  s = step(s, { type: 'signal', id: 'meaning' });
  assert.equal(s.units, 2);
  s = step(s, { type: 'signal', id: 'meaning' });
  assert.equal(s.units, 2);
  assert.deepEqual(Object.keys(visibleSignals(s)), ['meaning']);
});

test('연산이 모자라면 신호를 살 수 없다', () => {
  const s = step(createRound(plainQ, { ...base, units: 2 }), { type: 'signal', id: 'meaning' });
  assert.equal(s.units, 2);
  assert.deepEqual(s.bought, []);
  assert.deepEqual(s.events, [{ type: 'denied', id: 'meaning' }]);
});

test('아직 열리지 않은 신호는 살 수 없다', () => {
  const s = step(createRound(plainQ, { ...base, signals: ['words'] }), { type: 'signal', id: 'clicks' });
  assert.deepEqual(s.bought, []);
});

test('질의가 바뀌면 시선이 잠깐 더 머물고 신호도 새 질의로 다시 계산된다', () => {
  let s = createRound(shiftQ, base);
  s = step(s, { type: 'signal', id: 'meaning' });
  const before = visibleSignals(s).meaning.map((v) => v.score);
  s = step(step(s, { type: 'readNow' }), { type: 'readNow' });
  assert.equal(s.intent, 1);
  assert.ok(s.events.some((e) => e.type === 'shift'));
  assert.equal(s.timer, base.pace + SHIFT_GRACE);
  assert.equal(currentQuery(s).q, shiftQ.shift.q);
  assert.notDeepEqual(visibleSignals(s).meaning.map((v) => v.score), before);
});

test('두 사람 판의 결과에는 각자의 만족도가 있고 낮은 쪽이 점수를 정한다', () => {
  const s = tick(createRound(duoQ, base), 1000);
  const r = summarize(s);
  assert.equal(r.readers.length, 2);
  assert.ok(Math.abs(r.raw - Math.min(...r.readers)) < 1e-9);
});

test('결과의 자리별 넓이를 더하면 점수가 된다', () => {
  const r = summarize(tick(createRound(plainQ, base), 1000));
  const area = (rows) => rows.reduce((sum, row) => sum + row.gains[0] * row.light, 0);
  assert.ok(Math.abs(area(r.mine) / area(r.best) - r.score) < 1e-9);
});

test('가장 좋은 순서보다 위에 둔 함정만 걸린 것으로 센다', () => {
  const doc = (g, trap) => ({ t: '글', b: '본문', g, trap, age: 0, clicks: 1, topic: 0.5 });
  const question = { id: 'x', kind: 'plain', q: '글', terms: ['글'], docs: [doc(3), doc(2), doc(1, 'stale'), doc(0, 'bait'), doc(0)] };
  const read = (order) => {
    const { trapsHit, trapsDodged } = summarize({ ...createRound(question, { ...base, slots: 4 }), order });
    return [trapsHit, trapsDodged];
  };
  assert.deepEqual(read([0, 1, 2, 3, 4]), [[], ['stale', 'bait']], '제자리에서 읽힌 함정');
  assert.deepEqual(read([0, 1, 2, 4, 3]), [[], ['stale', 'bait']], '읽히지 않은 함정');
  assert.deepEqual(read([0, 2, 1, 3, 4]), [['stale'], ['bait']], '한 칸 위에 둔 함정');
  assert.deepEqual(read([3, 0, 1, 2, 4]), [['bait'], ['stale']], '맨 위에 둔 함정. 밀려 내려간 함정은 세지 않는다');
});

test('손대지 않으면 점수가 1차 검색 점수와 같다', () => {
  const r = summarize(tick(createRound(plainQ, base), 1000));
  assert.equal(r.score, r.baseline);
});

test('모은 만족은 늘기만 하고 가능한 최대는 줄기만 하다가, 끝에서 점수로 만난다', () => {
  for (const q of [plainQ, shiftQ, duoQ]) {
    let s = createRound(q, base);
    let last = progress(s);
    assert.deepEqual([last.now, last.max], [0, 1]);
    while (s.phase === 'play') {
      s = step(s, { type: 'readNow' });
      const next = progress(s);
      assert.ok(next.now >= last.now - 1e-9 && next.max <= last.max + 1e-9);
      last = next;
    }
    const { score } = summarize(s);
    assert.ok(Math.abs(last.now - score) < 1e-9 && Math.abs(last.max - score) < 1e-9);
  }
});

test('형광펜은 겹치는 구간을 합치고 대소문자를 가리지 않는다', () => {
  assert.deepEqual(matchRanges(['bat', 'bats'], 'Bats and a bat'), [[0, 4], [11, 14]]);
  assert.deepEqual(matchRanges(['배'], '사과'), []);
  assert.equal(wordOverlap(['배', '깎'], { t: '배 깎기', b: '배' }).total, 3);
});

test('고장 난 신호는 순위를 거꾸로 말하지만 값 자체는 있는 값만 쓴다', () => {
  const docs = plainQ.docs;
  const context = { terms: plainQ.terms };
  for (const id of ['words', 'date', 'meaning', 'clicks']) {
    const good = readSignal(id, docs, context).map((v) => v.value);
    const bad = readSignal(id, docs, { ...context, broken: true }).map((v) => v.value);
    assert.deepEqual([...good].sort((a, b) => a - b), [...bad].sort((a, b) => a - b));
    const top = good.indexOf(Math.max(...good));
    assert.equal(bad[top], Math.min(...good));
  }
});

test('모르는 행동은 조용히 넘기지 않고 오류를 낸다', () => {
  assert.throws(() => step(createRound(plainQ, base), { type: 'fly' }));
});
