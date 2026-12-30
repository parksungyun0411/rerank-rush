// 점수 계산. 화면과 무관한 순수 함수만 둔다.
// 관련도 등급 g(0~3)의 이득은 2^g-1, i번째 자리(0부터)의 빛은 1/log2(i+2).

export const GAINS = [0, 1, 3, 7];

export const gain = (grade) => 2 ** grade - 1;

export const light = (index) => 1 / Math.log2(index + 2);

export const dcg = (grades) => grades.reduce((sum, g, i) => sum + gain(g) * light(i), 0);

export const idcg = (grades, slots) => dcg([...grades].sort((a, b) => b - a).slice(0, slots));

export function ndcg(ranked, all, slots) {
  const best = idcg(all, slots);
  return best === 0 ? 0 : dcg(ranked.slice(0, slots)) / best;
}

// 채점 방식 세 가지를 한 모양으로 다룬다. 표준 nDCG 는 plain 뿐이고 나머지 둘은 그것을 바꾼 값이다.
//   plain  글마다 등급 [g]
//   shift  글마다 등급 [처음 의도, 바뀐 의도]. after 번째 자리부터 두 번째 등급을 쓴다.
//   duo    글마다 등급 [왼쪽 사람, 오른쪽 사람]. 두 사람 nDCG 가운데 낮은 쪽을 쓴다.
//          둘 다 1 일 수는 없어서, 점수는 낮은 쪽을 가장 높일 수 있는 값으로 한 번 더 나눈다(scoreOrder).
//
// grades: 글 번호 -> 등급 배열, order: 읽힌 순서대로 글 번호
export function rawScore(rule, grades, order) {
  if (rule.kind === 'duo') {
    return Math.min(...[0, 1].map((r) => {
      const best = idcg(grades.map((g) => g[r]), rule.slots);
      return best === 0 ? 0 : dcg(order.map((d) => grades[d][r])) / best;
    }));
  }
  return dcg(order.map((d, i) => grades[d][intentAt(rule, i)]));
}

export const intentAt = (rule, index) => (rule.kind === 'shift' && index >= rule.after ? 1 : 0);

// 가능한 최선의 순서를 전부 뒤져서 찾는다. 등급이 같은 글은 서로 바꿔도 점수가 같으니 한 번만 본다.
// prefix 를 주면 앞자리를 그렇게 굳힌 채 나머지만 고른다.
export function bestOrder(rule, grades, prefix = []) {
  const used = grades.map((_, d) => prefix.includes(d));
  const order = [...prefix];
  let best = { score: -1, order: [] };
  const depth = Math.min(rule.slots, grades.length);
  const visit = () => {
    if (order.length === depth) {
      const score = rawScore(rule, grades, order);
      if (score > best.score + 1e-9) best = { score, order: [...order] };
      return;
    }
    const seen = new Set();
    for (let d = 0; d < grades.length; d++) {
      const key = grades[d].join();
      if (used[d] || seen.has(key)) continue;
      seen.add(key);
      used[d] = true;
      order.push(d);
      visit();
      order.pop();
      used[d] = false;
    }
  };
  visit();
  return best;
}

export function scoreOrder(rule, grades, order) {
  const best = bestOrder(rule, grades);
  return best.score === 0 ? 0 : rawScore(rule, grades, order.slice(0, rule.slots)) / best.score;
}
