import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKS, allQuestions } from '../src/content/index.js';
import { CHAPTERS, STAR_LINES, nightItem, startChapter, startDaily } from '../src/engine/session.js';
import { summarize } from '../src/engine/round.js';
import { SIGNAL_IDS } from '../src/engine/signals.js';
import { solve, solveWithoutForesight } from '../tools/bots.mjs';
import { READING, humanMean, lazyMean, signalOnly } from '../tools/balance.mjs';

const packs = Object.values(PACKS);
const chapterItems = packs.flatMap((pack) => CHAPTERS.flatMap((c, i) => ['a', 'b', 'c'].flatMap((seed) => (
  startChapter(pack, i, seed).queue.map((it) => ({ ...it, name: `${pack.lang} ${c.id} ${it.question.id}` }))))));

test('모든 근무의 모든 질의는 제한 시간 안에 1.0 으로 풀 수 있다(정답을 아는 풀이기)', () => {
  for (const { question, options, name } of chapterItems) {
    const { state, moves } = solve(question, options);
    assert.ok(summarize(state).score > 1 - 1e-9, name);
    assert.ok(moves <= options.slots, name);
  }
});

test('만점을 받으면 걸린 함정이 없고, 만난 함정은 모두 피한 것으로 남는다', () => {
  for (const { question, options, name } of chapterItems) {
    const { trapsHit, trapsDodged } = summarize(solve(question, options).state);
    assert.deepEqual(trapsHit, [], name);
    assert.equal(trapsDodged.length, question.docs.filter((d) => d.trap).length, name);
  }
});

test('가장 빠른 야간 근무에서도 모든 질의를 1.0 으로 풀 수 있다', () => {
  for (const pack of packs) {
    const size = allQuestions(pack).length;
    for (let i = 100; i < 100 + size * 2; i++) {
      const { question, options } = nightItem(pack, 'fast', i);
      assert.ok(summarize(solve(question, options).state).score > 1 - 1e-9, `${pack.lang} ${question.id}`);
    }
  }
});

test('오늘의 질의도 한 해 어느 날이든 1.0 으로 풀 수 있다', () => {
  for (const pack of packs) {
    for (let d = 0; d < 365; d += 7) {
      const date = new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10);
      for (const { question, options } of startDaily(pack, date).queue) {
        assert.ok(summarize(solve(question, options).state).score > 1 - 1e-9, `${date} ${question.id}`);
      }
    }
  }
});

test('질의가 바뀔 것을 미리 몰라도 별 세 개를 받을 수 있다', () => {
  for (const { question, options, name } of chapterItems.filter((it) => it.question.kind === 'shift')) {
    const { score } = summarize(solveWithoutForesight(question, options));
    assert.ok(score >= STAR_LINES[2], `${name} ${score.toFixed(3)}`);
  }
});

test('가만히 있으면 어느 근무도 통과하지 못한다', () => {
  for (const pack of packs) {
    CHAPTERS.forEach((c, i) => {
      const score = lazyMean(pack, i, 4);
      assert.ok(score < STAR_LINES[0], `${pack.lang} ${c.id} ${score.toFixed(2)}`);
    });
  }
});

test('신호마다 그것만 믿으면 통과하지 못하는 근무가 있다', () => {
  for (const pack of packs) {
    for (const id of SIGNAL_IDS) {
      const worst = Math.min(...CHAPTERS.map((c) => signalOnly(pack, c, id)));
      assert.ok(worst < STAR_LINES[0], `${pack.lang} ${id} ${worst.toFixed(2)}`);
    }
  }
});

test('천천히 읽는 사람을 흉내 낸 플레이어도 신호 없이 모든 근무를 통과한다', () => {
  for (const pack of packs) {
    CHAPTERS.forEach((c, i) => {
      const score = humanMean(pack, i, { charsPerSecond: READING[pack.lang].slow, seeds: 4 });
      assert.ok(score >= STAR_LINES[0], `${pack.lang} ${c.id} ${score.toFixed(2)}`);
    });
  }
});

test('알맞은 신호는 점수를 올리고, 속는 신호는 점수를 내린다', () => {
  for (const pack of packs) {
    const charsPerSecond = READING[pack.lang].slow;
    const run = (id, buy) => humanMean(pack, CHAPTERS.findIndex((c) => c.id === id), { charsPerSecond, buy, seeds: 4 });
    for (const [chapter, good, bad] of [['staleness', 'date', 'words'], ['homonyms', 'meaning', 'words'], ['baits', 'meaning', 'clicks']]) {
      const none = run(chapter, []);
      assert.ok(run(chapter, [good]) > none, `${pack.lang} ${chapter} ${good}`);
      assert.ok(run(chapter, [bad]) < none, `${pack.lang} ${chapter} ${bad}`);
    }
  }
});

test('살 수 있는 신호 하나만 믿어서는 어느 근무에서도 별 세 개를 받지 못한다', () => {
  for (const pack of packs) {
    for (const c of CHAPTERS) {
      for (const id of c.signals) {
        const score = signalOnly(pack, c, id);
        assert.ok(score < STAR_LINES[2], `${pack.lang} ${c.id} ${id} ${score.toFixed(2)}`);
      }
    }
  }
});
