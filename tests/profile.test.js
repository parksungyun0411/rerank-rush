import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chapterStars, emptyProfile, isUnlocked, nextChapter, parseProfile, recordRound, recordSession, campaignDone,
} from '../src/engine/profile.js';
import { CHAPTERS } from '../src/engine/session.js';

const chapterSession = (id, scores) => ({ mode: 'chapter', chapterId: id, results: scores.map((score) => ({ score })) });

test('비었거나 깨진 저장 내용은 처음 상태로 읽는다', () => {
  for (const bad of [null, '', '{', '[]', '"x"', '42', 'null']) assert.deepEqual(parseProfile(bad), emptyProfile());
});

test('저장했다가 다시 읽어도 같다', () => {
  let p = emptyProfile();
  p = recordSession(p, 'ko', chapterSession('first', [0.9, 1, 0.8]), '');
  p = recordSession(p, 'en', { mode: 'night', points: 4200, results: [1, 2, 3] }, '');
  p = recordSession(p, 'en', chapterSession('first', [1]), '', true);
  p = recordSession(p, 'ko', { mode: 'daily', date: '2026-12-30', results: [{ score: 0.5 }] }, '복사 문구');
  p = recordRound(p, { trapsHit: ['bait'], trapsDodged: ['stuff', 'stuff'], caught: true });
  assert.deepEqual(parseProfile(JSON.stringify(p)), p);
});

test('예전에 쌓인 함정 수는 그대로 읽고 그 위에 이어서 센다', () => {
  const old = parseProfile(JSON.stringify({ traps: { bait: { hit: 4, dodged: 1 } } }));
  const next = recordRound(old, { trapsHit: [], trapsDodged: ['bait'], caught: null });
  assert.deepEqual(next.traps, { bait: { hit: 4, dodged: 2 } });
});

test('모르는 값과 범위를 벗어난 값은 버린다', () => {
  const p = parseProfile(JSON.stringify({
    lang: 'fr', sound: 'loud', pace: 'toString', caught: -3,
    stars: { ko: { first: 7, nope: 1, stuffing: 0.8 } }, night: { ko: { points: 'x' } },
    daily: { '<b>': { mean: 1, share: 'x' } }, traps: { bait: { hit: 'a' } },
  }));
  assert.deepEqual(p, { ...emptyProfile(), stars: { ko: { stuffing: 0.8 }, en: {} } });
});

test('앞 근무에서 별을 받아야 다음 근무가 열린다', () => {
  let p = emptyProfile();
  assert.equal(isUnlocked(p, 'ko', 0), true);
  assert.equal(isUnlocked(p, 'ko', 1), false);
  p = recordSession(p, 'ko', chapterSession('first', [0.6]), '');
  assert.equal(isUnlocked(p, 'ko', 1), false);
  p = recordSession(p, 'ko', chapterSession('first', [0.75]), '');
  assert.equal(isUnlocked(p, 'ko', 1), true);
  assert.equal(nextChapter(p, 'ko'), 1);
  assert.equal(isUnlocked(p, 'en', 1), false);
});

test('더 낮은 점수로 다시 해도 최고 기록은 남는다', () => {
  let p = recordSession(emptyProfile(), 'ko', chapterSession('first', [0.96]), '');
  p = recordSession(p, 'ko', chapterSession('first', [0.71]), '');
  assert.equal(chapterStars(p, 'ko', 'first'), 3);
});

test('오늘의 질의는 첫 기록만 남긴다', () => {
  const day = (score) => ({ mode: 'daily', date: '2026-12-30', results: [{ score }] });
  let p = recordSession(emptyProfile(), 'ko', day(0.5), 'a');
  p = recordSession(p, 'ko', day(1), 'b');
  assert.deepEqual(p.daily['ko|2026-12-30'], { mean: 0.5, share: 'a' });
});

test('모든 근무에서 별을 받으면 완주다', () => {
  let p = emptyProfile();
  for (const { id } of CHAPTERS) {
    assert.equal(campaignDone(p, 'ko'), false);
    p = recordSession(p, 'ko', chapterSession(id, [0.8]), '');
  }
  assert.equal(campaignDone(p, 'ko'), true);
});

test('직접 넘기기로 받은 별에는 표시가 남고, 시간을 지켜 같은 점수를 받으면 지워진다', () => {
  const run = (p, score, untimed) => recordSession(p, 'ko', chapterSession('first', [score]), '', untimed);
  let p = run(emptyProfile(), 0.9, true);
  assert.equal(p.untimed.ko.first, true);
  p = run(p, 0.8, false);
  assert.deepEqual([p.stars.ko.first, p.untimed.ko.first], [0.9, true]);
  p = run(p, 0.9, false);
  assert.deepEqual([p.stars.ko.first, p.untimed.ko.first], [0.9, undefined]);
  p = run(p, 0.9, true);
  assert.equal(p.untimed.ko.first, undefined);
});
