import test from 'node:test';
import assert from 'node:assert/strict';
import { TEXT } from '../src/ui/i18n.js';
import { CHAPTERS } from '../src/engine/session.js';
import { SIGNALS } from '../src/engine/signals.js';
import { TRAPS } from '../src/engine/profile.js';

const shape = (x) => {
  if (typeof x === 'function') return `함수 ${x.length}`;
  if (typeof x !== 'object') return typeof x;
  return Object.fromEntries(Object.keys(x).sort().map((k) => [k, shape(x[k])]));
};
const strings = (x) => (typeof x === 'string' ? [x] : typeof x === 'object' ? Object.values(x).flatMap(strings) : []);

test('두 언어의 문구 열쇠와 인자 수가 같다', () => {
  assert.deepEqual(shape(TEXT.ko), shape(TEXT.en));
});

test('빈 문구와 줄표가 없다', () => {
  for (const lang of ['ko', 'en']) {
    for (const s of strings(TEXT[lang])) {
      assert.ok(s.trim().length > 0);
      assert.doesNotMatch(s, /[—–]/, s);
    }
  }
});

test('영어 문구에 한글이 남아 있지 않다', () => {
  for (const s of strings(TEXT.en)) assert.doesNotMatch(s, /[가-힣]/, s);
});

test('근무, 신호, 함정마다 이름과 설명이 있다', () => {
  for (const t of Object.values(TEXT)) {
    CHAPTERS.forEach((c) => assert.ok(t.chapters[c.id].name && t.chapters[c.id].intro, c.id));
    Object.keys(SIGNALS).forEach((id) => assert.ok(t.signals[id].name, id));
    TRAPS.forEach((id) => assert.ok(t.traps[id].name && t.traps[id].term, id));
  }
});
