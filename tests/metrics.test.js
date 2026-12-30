import test from 'node:test';
import assert from 'node:assert/strict';
import { GAINS, gain, light, dcg, idcg, ndcg, rawScore, bestOrder, scoreOrder } from '../src/engine/metrics.js';
import { makeRng } from '../src/engine/rng.js';
import { PACKS, allQuestions } from '../src/content/index.js';
import { gradesOf, ruleOf } from '../src/engine/round.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} !== ${b}`);

test('이득은 등급이 하나 오를 때마다 두 배 남짓 커진다', () => {
  assert.deepEqual([0, 1, 2, 3].map(gain), GAINS);
});

test('빛은 1위가 100%이고 아래로 갈수록 줄어든다', () => {
  near(light(0), 1);
  near(light(1), 1 / Math.log2(3));
  near(light(2), 0.5);
  for (let i = 1; i < 10; i++) assert.ok(light(i) < light(i - 1));
});

test('nDCG 를 손으로 계산한 값과 맞춘다', () => {
  // 등급 3,2,3,0,1,2 를 이 순서로 놓은 경우. 이득 7,3,7,0,1,3
  const grades = [3, 2, 3, 0, 1, 2];
  const byHand = 7 + 3 / Math.log2(3) + 7 / 2 + 0 + 1 / Math.log2(6) + 3 / Math.log2(7);
  const ideal = 7 + 7 / Math.log2(3) + 3 / 2 + 3 / Math.log2(5) + 1 / Math.log2(6);
  near(dcg(grades), byHand);
  near(idcg(grades, 6), ideal);
  near(ndcg(grades, grades, 6), byHand / ideal);
});

test('최선의 순서는 1.0, 관련 글이 하나도 없으면 0', () => {
  near(ndcg([3, 2, 1], [1, 3, 2], 3), 1);
  assert.equal(ndcg([0, 0], [0, 0], 2), 0);
});

test('위쪽 자리의 실수가 아래쪽 실수보다 비싸다', () => {
  const all = [3, 2, 2, 1, 0];
  const topSwap = ndcg([0, 2, 2, 1, 3], all, 5);
  const bottomSwap = ndcg([3, 2, 2, 0, 1], all, 5);
  assert.ok(topSwap < bottomSwap);
});

test('보통 판에서 전수 탐색한 최선은 정렬로 구한 IDCG 와 같다', () => {
  const rng = makeRng(7);
  for (let i = 0; i < 40; i++) {
    const grades = Array.from({ length: 7 }, () => [rng.int(4)]);
    const rule = { kind: 'plain', slots: 5, after: 0 };
    near(bestOrder(rule, grades).score, idcg(grades.map((g) => g[0]), 5));
  }
});

test('질의가 바뀌는 판은 바뀐 자리부터 새 등급으로 센다', () => {
  const grades = [[3, 0], [0, 3], [2, 1]];
  const rule = { kind: 'shift', slots: 3, after: 1 };
  near(rawScore(rule, grades, [0, 1, 2]), 7 * light(0) + 7 * light(1) + 1 * light(2));
  assert.deepEqual(bestOrder(rule, grades).order, [0, 1, 2]);
});

test('두 사람 판은 덜 만족한 쪽이 점수다', () => {
  const grades = [[3, 0], [3, 0], [0, 3], [0, 3]];
  const rule = { kind: 'duo', slots: 4, after: 0 };
  const oneSided = scoreOrder(rule, grades, [0, 1, 2, 3]);
  const mixed = scoreOrder(rule, grades, [0, 2, 3, 1]);
  assert.ok(mixed > oneSided);
  assert.ok(oneSided < 0.85);
});

test('어떤 순서도 최선보다 높을 수 없다', () => {
  const rng = makeRng(11);
  for (const kind of ['plain', 'shift', 'duo']) {
    for (let i = 0; i < 30; i++) {
      const grades = Array.from({ length: 6 }, () => (kind === 'plain' ? [rng.int(4)] : [rng.int(4), rng.int(4)]));
      grades[0] = kind === 'plain' ? [3] : [3, 3];
      const rule = { kind, slots: 4, after: 2 };
      const order = rng.shuffle([0, 1, 2, 3, 4, 5]);
      const score = scoreOrder(rule, grades, order);
      assert.ok(score >= 0 && score <= 1 + 1e-9, `${kind} ${score}`);
    }
  }
});

test('실제 두 사람 판은 둘 다 만점일 수 없고, 점수는 낮은 쪽 nDCG 를 그 최댓값으로 나눈 값이다', () => {
  for (const q of Object.values(PACKS).flatMap(allQuestions).filter((x) => x.kind === 'duo')) {
    const rule = ruleOf(q, 5), grades = gradesOf(q);
    const lower = (order) => Math.min(...[0, 1].map((r) => ndcg(order.map((d) => grades[d][r]), grades.map((g) => g[r]), 5)));
    const best = bestOrder(rule, grades).order;
    assert.ok(lower(best) < 0.95, q.id);
    const plainOrder = [0, 1, 2, 3, 4];
    near(scoreOrder(rule, grades, plainOrder), lower(plainOrder) / lower(best));
    near(scoreOrder(rule, grades, best), 1);
  }
});
