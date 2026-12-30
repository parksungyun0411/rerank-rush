import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKS, allQuestions } from '../src/content/index.js';
import {
  CHAPTERS, MAX_TRUST, MAX_UNITS, SECONDS_PER_UNIT, addSaved, advance, currentItem, finishRound, isOver,
  mean, nightItem, nightLine, nightSpeed, startChapter, startDaily, startNight, starsFor,
} from '../src/engine/session.js';
import { createRound, step, summarize } from '../src/engine/round.js';
import { SIGNAL_IDS, SIGNALS } from '../src/engine/signals.js';
import { localDate, marksOf, shareText } from '../src/engine/share.js';
import { TEXT } from '../src/ui/i18n.js';

const { ko, en } = PACKS;
const summaryWith = (extra) => ({
  score: 1, baseline: 0.4, savedSeconds: 0, units: 3, mine: [{ grades: [3] }], trapsHit: [], trapsDodged: [], ...extra,
});

test('별은 0.7, 0.85, 0.95 에서 하나씩 늘어난다', () => {
  assert.deepEqual([0.69, 0.7, 0.84, 0.85, 0.95, 1].map(starsFor), [0, 1, 1, 2, 3, 3]);
  // 화면에 0.95 로 보이면 0.95 로 친다
  assert.deepEqual([0.9469, 0.944].map(starsFor), [3, 2]);
});

test('아낀 시간은 8초마다 연산 하나가 되고 나머지는 이월된다', () => {
  assert.deepEqual(addSaved({ units: 1, seconds: 5 }, 12), { units: 3, seconds: 1, earned: 2 });
  assert.equal(addSaved({ units: MAX_UNITS, seconds: 0 }, SECONDS_PER_UNIT * 5).units, MAX_UNITS);
});

test('연산이 가득 차면 실제로 늘어난 만큼만 받았다고 알린다', () => {
  assert.deepEqual(addSaved({ units: MAX_UNITS - 1, seconds: 0 }, 33), { units: MAX_UNITS, seconds: 1, earned: 1 });
  assert.equal(addSaved({ units: MAX_UNITS, seconds: 0 }, 33).earned, 0);
});

test('신호는 근무가 지나며 늘어나기만 하고, 마지막에는 네 가지가 모두 열린다', () => {
  for (let i = 1; i < CHAPTERS.length; i++) {
    assert.ok(CHAPTERS[i - 1].signals.every((id) => CHAPTERS[i].signals.includes(id)));
  }
  assert.deepEqual([...CHAPTERS.at(-1).signals].sort(), [...SIGNAL_IDS].sort());
});

test('근무의 연산으로는 모든 질의에 모든 신호를 살 수 없다', () => {
  for (const c of CHAPTERS.filter((x) => x.signals.length && x.mod !== 'liar')) {
    const all = c.signals.reduce((s, id) => s + SIGNALS[id].cost, 0) * ko.chapters[c.id].length;
    assert.ok(c.units < all, c.id);
  }
});

test('첫 근무의 첫 판만 시선이 기다리고 신호 없이 시작한다', () => {
  const s = startChapter(ko, 0, 'x');
  assert.equal(s.queue[0].options.waiting, true);
  assert.equal(s.queue[1].options.waiting, false);
  assert.deepEqual(s.queue[0].options.signals, []);
});

test('고장 난 신호 근무는 신호가 공짜이고 하나가 고장 나 있다', () => {
  const s = startChapter(ko, CHAPTERS.findIndex((c) => c.id === 'liars'), 'x');
  for (const it of s.queue) {
    assert.ok(SIGNAL_IDS.includes(it.options.broken));
    const round = createRound(it.question, { ...it.options, units: 0 });
    assert.deepEqual([...round.bought].sort(), [...SIGNAL_IDS].sort());
  }
});

test('오늘의 질의는 날짜가 같으면 같고, 날짜가 다르면 달라진다', () => {
  const ids = (d, pack = ko) => startDaily(pack, d).queue.map((it) => it.question.id).join();
  assert.equal(ids('2026-12-30'), ids('2026-12-30'));
  const days = new Set(Array.from({ length: 20 }, (_, i) => ids(`2027-01-${String(i + 1).padStart(2, '0')}`)));
  assert.ok(days.size >= 18);
});

test('오늘의 질의는 다섯 개이고 서로 다르며 의도 전환과 두 사람 판을 하나씩 담는다', () => {
  for (const pack of [ko, en]) {
    for (let d = 1; d <= 28; d++) {
      const { queue } = startDaily(pack, `2027-02-${String(d).padStart(2, '0')}`);
      assert.equal(new Set(queue.map((it) => it.question.id)).size, 5);
      assert.equal(queue.filter((it) => it.question.kind === 'shift').length, 1);
      assert.equal(queue.filter((it) => it.question.kind === 'duo').length, 1);
    }
  }
});

test('야간 근무는 한 바퀴를 돌 때까지 같은 질의를 다시 내지 않는다', () => {
  const size = allQuestions(ko).length - ko.chapters.first.length;
  const ids = Array.from({ length: size }, (_, i) => nightItem(ko, 's', i).question.id);
  assert.equal(new Set(ids).size, size);
  assert.ok(nightItem(ko, 's', size + 3).question);
});

test('야간 근무는 갈수록 빨라지고 기준도 오르지만 바닥과 천장이 있다', () => {
  for (let i = 1; i < 100; i++) {
    assert.ok(nightSpeed(i) <= nightSpeed(i - 1));
    assert.ok(nightLine(i) >= nightLine(i - 1));
  }
  assert.equal(nightSpeed(1000), 0.55);
  assert.equal(nightLine(1000), 0.85);
});

test('야간 근무에서 기준에 못 미치면 신뢰를 잃고, 세 번이면 끝난다', () => {
  let s = startNight(ko, 'x');
  for (let i = 0; i < 3; i++) {
    assert.equal(isOver(s), false);
    s = finishRound(s, summaryWith({ score: 0.3 }));
    if (!isOver(s)) s = advance(s, ko);
  }
  assert.equal(s.trust, 0);
  assert.equal(isOver(s), true);
});

test('야간 근무에서 0.95 이상을 세 번 이어 가면 신뢰를 하나 되찾는다', () => {
  let s = finishRound(startNight(ko, 'x'), summaryWith({ score: 0.2 }));
  assert.equal(s.trust, MAX_TRUST - 1);
  for (let i = 0; i < 3; i++) s = finishRound(advance(s, ko), summaryWith({ score: 0.96 }));
  assert.equal(s.trust, MAX_TRUST);
});

test('빠르기 점수는 0.9 이상일 때만 붙어, 대충 빨리 넘기는 것이 이득이 되지 않는다', () => {
  const points = (extra) => finishRound(startNight(ko, 'x'), summaryWith(extra)).points;
  assert.equal(points({ score: 0.5, savedSeconds: 40 }), 500);
  assert.equal(points({ score: 1, savedSeconds: 40 }), 1400);
});

test('판이 끝나면 쓰고 남은 연산과 아낀 시간이 다음 판으로 이어진다', () => {
  const s = finishRound(startChapter(ko, 1, 'x'), summaryWith({ units: 1, savedSeconds: 9 }));
  assert.deepEqual(s.bank, { units: 2, seconds: 1 });
  assert.equal(isOver(s), false);
  assert.equal(currentItem(advance(s, ko)).question.id, ko.chapters.stuffing[1].id);
});

test('실제 판 결과를 끝까지 넣으면 근무가 끝나고 평균이 나온다', () => {
  let s = startChapter(ko, 0, 'x');
  while (!isOver(s)) {
    const { question, options } = currentItem(s);
    let r = createRound(question, { ...options, units: s.bank.units });
    while (r.phase === 'play') r = step(r, { type: 'readNow' });
    s = finishRound(s, summarize(r));
    if (!isOver(s)) s = advance(s, ko);
  }
  assert.equal(s.results.length, 3);
  assert.ok(mean(s.results) > 0 && mean(s.results) < 1);
});

test('공유 문구에는 날짜, 평균, 판별 기호, 주소가 들어가고 질의 내용은 들어가지 않는다', () => {
  let s = startDaily(ko, '2026-12-30');
  s = finishRound(s, summaryWith({ score: 0.912, mine: [{ grades: [3] }, { grades: [0] }, { grades: [2] }] }));
  const text = shareText(s, TEXT.ko.share, { pace: 'calm', chapterName: '' });
  assert.match(text, /2026-12-30/);
  assert.match(text, /◆·◇ 0\.91/);
  assert.match(text, /rerank-rush\/$/);
  assert.ok(text.includes(TEXT.ko.share.paceNote.calm));
  assert.ok(!text.includes(s.queue[0].question.q));
});

test('nDCG 평균이라는 말은 이름을 알려 준 뒤, 표준 nDCG 로 채점한 판만 모였을 때 쓴다', () => {
  const head = (s, metNdcg = true) => shareText(finishRound(s, summaryWith({ score: 0.9 })), TEXT.ko.share, { pace: 'normal', chapterName: '근무', metNdcg }).split('\n')[1];
  const chapter = (id) => startChapter(ko, CHAPTERS.findIndex((c) => c.id === id), 'x');
  assert.match(head(chapter('stuffing')), /^nDCG 평균/);
  assert.match(head(chapter('stuffing'), false), /^평균 점수/);
  for (const s of [chapter('shifts'), chapter('duos'), startDaily(ko, '2026-12-30')]) assert.match(head(s), /^평균 점수/);
});

test('두 사람 판의 기호는 두 등급을 빗금으로 나눈다', () => {
  assert.equal(marksOf([[3, 0], [2, 1]]), '◆/· ◇/▵');
});

test('날짜는 기기의 현지 날짜를 쓴다', () => {
  assert.equal(localDate(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});
