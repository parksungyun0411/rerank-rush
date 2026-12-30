import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKS, allQuestions } from '../src/content/index.js';
import { TRAPS } from '../src/engine/profile.js';
import { CHAPTERS } from '../src/engine/session.js';
import { SIGNALS, SIGNAL_IDS, meaningScore, wordOverlap } from '../src/engine/signals.js';

const packs = Object.values(PACKS);
const each = (fn) => packs.forEach((pack) => allQuestions(pack).forEach((q) => fn(q, pack)));
const eachDoc = (fn) => each((q, pack) => q.docs.forEach((d) => fn(d, q, pack)));
const at = (q, d) => `${q.id} / ${d.t}`;
const list = (x) => (Array.isArray(x) ? x : [x]);
const readers = (q) => (q.kind === 'plain' ? 1 : 2);

test('질의 묶음의 분량: 한국어 48개 이상, 영어 33개 이상, 근무마다 세 개 이상', () => {
  assert.ok(allQuestions(PACKS.ko).length >= 48);
  assert.ok(allQuestions(PACKS.en).length >= 33);
  for (const pack of packs) {
    for (const { id } of CHAPTERS) assert.ok(pack.chapters[id].length >= 3, `${pack.lang} ${id}`);
  }
});

test('질의 이름과 글 제목은 묶음 안에서 겹치지 않는다', () => {
  for (const pack of packs) {
    const ids = allQuestions(pack).map((q) => q.id);
    assert.equal(new Set(ids).size, ids.length);
    const titles = allQuestions(pack).flatMap((q) => q.docs.map((d) => d.t));
    assert.deepEqual(titles.filter((t, i) => titles.indexOf(t) !== i), []);
  }
});

test('글마다 값의 모양과 범위가 맞다', () => {
  eachDoc((d, q) => {
    assert.equal(list(d.g).length, readers(q), at(q, d));
    assert.equal(Array.isArray(d.g), readers(q) === 2, at(q, d));
    for (const v of [...list(d.g), ...list(d.sim), d.pop]) assert.ok(Number.isInteger(v) && v >= 0 && v <= 3, at(q, d));
    assert.ok(Number.isInteger(d.age) && d.age >= 0 && d.age <= 120, at(q, d));
  });
});

test('제목과 본문은 화면에 들어갈 길이다', () => {
  eachDoc((d, q, pack) => {
    const [title, body] = pack.lang === 'ko' ? [22, 48] : [42, 92];
    assert.ok(d.t.length <= title, `${at(q, d)} 제목 ${d.t.length}자`);
    assert.ok(d.b.length >= 8 && d.b.length <= body, `${at(q, d)} 본문 ${d.b.length}자`);
  });
});

test('질의마다, 읽는 사람마다 딱 맞는 글이 적어도 하나 있고 쓸모없는 글도 있다', () => {
  each((q) => {
    for (let r = 0; r < readers(q); r++) {
      assert.ok(q.docs.some((d) => list(d.g)[r] === 3), `${q.id} 의도 ${r}`);
      assert.ok(q.docs.some((d) => list(d.g)[r] === 0), `${q.id} 의도 ${r}`);
    }
  });
});

test('등급이 한쪽으로 몰리지 않는다: 질의마다 서로 다른 등급이 세 가지 이상', () => {
  each((q) => {
    for (let r = 0; r < readers(q); r++) {
      assert.ok(new Set(q.docs.map((d) => list(d.g)[r])).size >= 3, `${q.id} 의도 ${r}`);
    }
  });
});

test('라벨 규칙: 함정이 아닌 글은 등급과 주제 가까움이 같다', () => {
  eachDoc((d, q) => {
    if (!d.trap) assert.deepEqual(d.g, d.sim, at(q, d));
  });
});

test('라벨 규칙: 함정 글의 등급은 0이고, 낡은 글과 방향이 다른 글만 1까지 받는다', () => {
  eachDoc((d, q) => {
    if (!d.trap) return;
    const cap = d.trap === 'stale' || d.trap === 'offside' ? 1 : 0;
    assert.ok(Math.max(...list(d.g)) <= cap, at(q, d));
    assert.ok(Math.max(...list(d.sim)) >= Math.max(...list(d.g)), at(q, d));
  });
});

test('겹침 함정은 실제로 질의 단어를 절반 넘게 담고 있다', () => {
  eachDoc((d, q) => {
    if (d.trap !== 'stuff') return;
    const { distinct, of } = wordOverlap(q.terms, d);
    assert.ok(distinct / of >= 0.5, `${at(q, d)} ${distinct}/${of}`);
  });
});

test('겹침 근무에서는 함정 글이 정답 글보다 평균적으로 단어가 더 많이 겹친다', () => {
  for (const pack of packs) {
    for (const q of pack.chapters.stuffing) {
      const avg = (docs) => docs.reduce((s, d) => s + wordOverlap(q.terms, d).value, 0) / docs.length;
      assert.ok(avg(q.docs.filter((d) => d.trap)) > avg(q.docs.filter((d) => d.g >= 2)), q.id);
    }
  }
});

test('동음이의 함정은 단어가 하나 이상 겹치지만 주제는 멀다', () => {
  eachDoc((d, q) => {
    if (d.trap !== 'homonym') return;
    assert.ok(wordOverlap(q.terms, d).distinct >= 1, at(q, d));
    assert.equal(Math.max(...list(d.sim)), 0, at(q, d));
  });
});

test('낡은 글 함정은 때를 타는 질의에만 있고, 3년 넘었고, 많이 눌렸다', () => {
  eachDoc((d, q) => {
    if (d.trap !== 'stale') return;
    assert.ok(d.age >= 36 && d.pop >= 2, at(q, d));
  });
  each((q) => {
    if (q.docs.filter((d) => d.trap === 'stale').length >= 2) assert.equal(q.fresh, true, q.id);
  });
});

test('때를 타는 질의에서 딱 맞는 글은 모두 여섯 달 안에 쓴 글이다', () => {
  each((q) => {
    if (q.fresh) q.docs.filter((d) => d.g === 3).forEach((d) => assert.ok(d.age <= 6, at(q, d)));
  });
});

test('오래됐어도 여전히 딱 맞는 글이 있어 작성일만 믿으면 틀린다', () => {
  for (const pack of packs) {
    const evergreen = allQuestions(pack).filter((q) => q.kind === 'plain' && !q.fresh)
      .filter((q) => q.docs.some((d) => d.g === 3 && d.age >= 18));
    assert.ok(evergreen.length >= 4, `${pack.lang} ${evergreen.length}`);
  }
});

test('부정문 함정은 뜻을 뒤집는 말을 실제로 담고 있다', () => {
  const marks = { ko: /없|안 |않|못|빠져|뺐/, en: /\b(no|not|nothing|never|without|unless|do not|least)\b/i };
  eachDoc((d, q, pack) => {
    if (d.trap === 'negation') assert.match(`${d.t} ${d.b}`, marks[pack.lang], at(q, d));
  });
});

test('낚시 함정은 클릭 규모가 가장 큰 글이다', () => {
  eachDoc((d, q) => {
    if (d.trap === 'bait') assert.equal(d.pop, 3, at(q, d));
  });
});

test('질의가 바뀌는 판은 바뀐 뒤 읽을 자리가 남아 있고, 앞뒤로 좋은 글이 서로 다르다', () => {
  each((q) => {
    if (q.kind !== 'shift') return;
    assert.ok(q.after >= 1 && q.after <= 3, q.id);
    assert.ok(q.shift.q && q.shift.terms.length && q.shift.want, q.id);
    const best = (r) => q.docs.filter((d) => d.g[r] === 3).map((d) => d.t);
    assert.ok(!best(0).some((t) => best(1).includes(t)), q.id);
  });
});

test('두 사람 판에는 양쪽 모두에게 조금씩 쓸모 있는 글이 하나 이상 있다', () => {
  each((q) => {
    if (q.kind !== 'duo') return;
    assert.equal(q.wants.length, 2, q.id);
    assert.ok(q.docs.some((d) => d.g[0] >= 1 && d.g[1] >= 1), q.id);
  });
});

test('질의 단어는 질의 문장 안에 있거나, 바뀐 질의에서만 풀어 쓴다', () => {
  each((q) => {
    const hits = q.terms.filter((t) => q.q.toLowerCase().includes(t.toLowerCase()));
    assert.ok(hits.length >= Math.ceil(q.terms.length * 0.6), `${q.id} ${hits.length}/${q.terms.length}`);
    assert.ok(q.terms.length >= 2, q.id);
  });
});

test('화면에 보이는 글에 줄표와 주소, 전화번호, 메일이 없다', () => {
  eachDoc((d, q) => {
    assert.doesNotMatch(`${q.q} ${d.t} ${d.b}`, /[—–]|https?:|@|\d{2,4}-\d{3,4}-\d{4}/, at(q, d));
  });
});

test('의미 신호 값은 잡음을 더해도 1에서 99 사이다', () => {
  eachDoc((d, q) => {
    for (const intent of Array.isArray(d.sim) ? [0, 1, 'any'] : [0]) {
      const score = meaningScore(d, intent);
      assert.ok(score >= 1 && score <= 99, `${at(q, d)} ${score}`);
    }
  });
});

test('두 언어 모두 근무만 끝까지 해도 여섯 함정을 다 만난다', () => {
  for (const pack of packs) {
    const met = new Set(Object.values(pack.chapters).flat().flatMap((q) => q.docs.map((d) => d.trap)).filter(Boolean));
    assert.deepEqual([...met].sort(), [...TRAPS].sort(), pack.lang);
    const last = new Set(pack.chapters.finals.flatMap((q) => q.docs.map((d) => d.trap)).filter(Boolean));
    assert.equal(last.size, TRAPS.length, `${pack.lang} 마지막 근무`);
  }
});

// 도감의 속음 표는 이 표시(fooledBy)를 그대로 그린다. 글을 고쳐 표가 거짓이 되면 여기서 걸린다.
test('속는 함정 표시는 실제 글과 맞다: 함정 글을 딱 맞는 글만큼 좋게 보는 일이 절반 이상일 때만 속음이다', () => {
  const pick = (x, i) => (Array.isArray(x) ? x[i] : x);
  const looks = {
    words: (d, terms) => wordOverlap(terms, d).value, date: (d) => -d.age, meaning: (d, _, i) => pick(d.sim, i), clicks: (d) => d.pop,
  };
  for (const id of SIGNAL_IDS) {
    const tally = Object.fromEntries(TRAPS.map((trap) => [trap, { won: 0, of: 0 }]));
    for (const q of packs.flatMap(allQuestions)) {
      for (const i of q.kind === 'plain' ? [0] : [0, 1]) {
        const value = (d) => looks[id](d, q.kind === 'shift' && i === 1 ? q.shift.terms : q.terms, i);
        const best = q.docs.filter((d) => pick(d.g, i) === 3).map(value);
        for (const d of q.docs.filter((x) => x.trap)) {
          for (const b of best) {
            tally[d.trap].won += value(d) > b ? 1 : value(d) === b ? 0.5 : 0;
            tally[d.trap].of += 1;
          }
        }
      }
    }
    for (const trap of TRAPS) {
      const rate = tally[trap].won / tally[trap].of;
      assert.equal(SIGNALS[id].fooledBy.includes(trap), rate >= 0.5, `${id} ${trap} ${rate.toFixed(2)}`);
    }
  }
});
