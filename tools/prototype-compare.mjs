// 설계 단계에서 핵심 규칙 후보 세 개를 비교한 모의 실험.
// 화면 없이 규칙만 옮긴 프로토타입이고, 가상 플레이어가 같은 질의 묶음을 세 규칙으로 플레이한다.
// 실행: node tools/prototype-compare.mjs
//
// 후보
//   A 정렬 제출: 제한 시간 안에 전부 정렬하고 한 번에 제출한다.
//   B 낙장불입: 카드가 한 장씩 나오고, 보는 즉시 빈 자리에 꽂는다. 옮길 수 없다.
//   C 내려오는 시선: 시선이 1위부터 내려오며 지나간 자리를 굳힌다. 아래쪽은 계속 바꿀 수 있다.
//
// 가상 플레이어
//   제목은 모두 훑어 흐릿한 추정을 갖고, 본문을 읽으면 정확한 등급을 안다. 본문 한 장에 3.2초.
//   순진: 위에서부터 차례로 읽는다.
//   영리: 추정 등급이 높은 카드부터 읽는다(지금 1위에 올릴 후보부터 확인).

const DOCS = 7, SLOTS = 5, READ = 3.2, TITLE_NOISE = 1.1, ROUNDS = 4000;
const gain = (g) => 2 ** g - 1;
const light = (i) => 1 / Math.log2(i + 2);

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry(20261229);
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());

function makeRound() {
  const base = [3, 2, 2, 1, 0, 0, rnd() < 0.5 ? 3 : 0];
  const docs = base.map((g) => {
    // 함정 카드: 등급은 0인데 제목은 그럴듯하다.
    const looks = g === 0 && rnd() < 0.6 ? 2.6 : g;
    return { g, guess: looks + gauss() * TITLE_NOISE };
  });
  for (let i = docs.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [docs[i], docs[j]] = [docs[j], docs[i]];
  }
  return docs;
}
const ndcg = (grades) => (ideal) =>
  grades.reduce((s, g, i) => s + gain(g) * light(i), 0) /
  [...ideal].sort((a, b) => b - a).slice(0, SLOTS).reduce((s, g, i) => s + gain(g) * light(i), 0);

const est = (d, read) => (read.has(d) ? d.g : d.guess);
const nextToRead = (pool, read, smart) => {
  const rest = pool.filter((d) => !read.has(d));
  if (!smart) return rest[0];
  return rest.sort((a, b) => b.guess - a.guess)[0];
};

function playA(docs, smart, time) {
  const read = new Set();
  for (let t = READ; t <= time && read.size < docs.length; t += READ) read.add(nextToRead(docs, read, smart));
  const order = [...docs].sort((a, b) => est(b, read) - est(a, read)).slice(0, SLOTS);
  return { score: ndcg(order.map((d) => d.g))(docs.map((d) => d.g)), turns: 1 };
}

function playB(docs, smart, time) {
  // 카드마다 같은 시간을 받는다. 본문까지 읽을지는 영리한 쪽만 고른다(그럴듯한 카드에 시간을 몰아 쓴다).
  const slots = Array(DOCS).fill(null);
  let bank = time, turns = 0;
  for (const [i, d] of docs.entries()) {
    const left = docs.length - i;
    const wantRead = smart ? d.guess > 1.2 : bank / left >= READ;
    let e = d.guess;
    if (wantRead && bank >= READ) { bank -= READ; e = d.g; }
    const want = Math.round((1 - Math.min(Math.max(e, 0), 3) / 3) * (DOCS - 1));
    const free = slots.map((s, k) => (s ? -1 : k)).filter((k) => k >= 0);
    free.sort((x, y) => Math.abs(x - want) - Math.abs(y - want) || x - y);
    if (free.length > 1) turns++;
    slots[free[0]] = d;
  }
  return { score: ndcg(slots.slice(0, SLOTS).map((d) => d.g))(docs.map((d) => d.g)), turns };
}

function playC(docs, smart, time) {
  const pace = 5, lead = time - pace * (SLOTS - 1);
  const read = new Set(), locked = [];
  let clock = 0, turns = 0;
  for (let i = 0; i < SLOTS; i++) {
    const until = lead + pace * i;
    const pool = () => docs.filter((d) => !locked.includes(d));
    const best = () => [...pool()].sort((a, b) => est(b, read) - est(a, read))[0];
    const before = best();
    while (clock + READ <= until && pool().some((d) => !read.has(d))) {
      clock += READ;
      read.add(nextToRead(pool(), read, smart));
    }
    if (best() !== before) turns++; // 새로 읽은 내용 때문에 이 자리에 올릴 카드가 바뀌었다
    locked.push(best());
  }
  return { score: ndcg(locked.map((d) => d.g))(docs.map((d) => d.g)), turns };
}

const rounds = Array.from({ length: ROUNDS }, makeRound);
const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
console.log(`질의 ${ROUNDS}개, 후보 ${DOCS}장, 채점 ${SLOTS}자리, 총 시간은 규칙끼리 같게 맞춤`);
console.log('규칙\t시간(초)\t순진\t영리\t차이\t판단이 바뀐 자리(영리, 회/판)');
for (const time of [24, 32, 40]) {
  for (const [name, play] of [['A 정렬 제출', playA], ['B 낙장불입', playB], ['C 내려오는 시선', playC]]) {
    const naive = rounds.map((r) => play(r, false, time));
    const smart = rounds.map((r) => play(r, true, time));
    const [n, s] = [avg(naive.map((x) => x.score)), avg(smart.map((x) => x.score))];
    const turns = name[0] === 'A' ? '제출 1회' : avg(smart.map((x) => x.turns)).toFixed(2);
    console.log([name, time, n.toFixed(3), s.toFixed(3), (s - n).toFixed(3), turns].join('\t'));
  }
}
