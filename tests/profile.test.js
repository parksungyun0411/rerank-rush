import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chapterStars, dailyRecord, emptyProfile, isNightBest, isUnlocked, nextChapter, parseProfile, recordRound, recordSession, campaignDone,
} from '../src/engine/profile.js';
import { CHAPTERS } from '../src/engine/session.js';

const chapterSession = (id, scores) => ({ mode: 'chapter', chapterId: id, results: scores.map((score) => ({ score })) });

test('비었거나 깨진 저장 내용이면 null 을 준다', () => {
  for (const bad of [null, '', '{', '[]', '"x"', '42', 'null']) assert.equal(parseProfile(bad), null);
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
  assert.deepEqual(dailyRecord(p, 'ko', '2026-12-30'), { mean: 0.5, share: 'a' });
  assert.equal(dailyRecord(p, 'ko', '2026-12-31'), undefined);
  assert.equal(dailyRecord(p, 'en', '2026-12-30'), undefined);
});

test('야간 근무의 새 최고 기록은 첫 판이거나 전보다 점수가 높을 때뿐이고, 저장되는 기록도 그때만 바뀐다', () => {
  const night = (points, rounds = 5) => ({ mode: 'night', points, results: Array(rounds).fill({ score: 0.8 }) });
  const p = recordSession(emptyProfile(), 'ko', night(1000), '');
  const again = parseProfile(JSON.stringify(p)); // 저장소에서 다시 읽으면 값이 같아도 다른 객체다
  for (const [name, before, points, best] of [
    ['첫 판', emptyProfile(), 0, true], ['더 높음', again, 1001, true], ['같음', again, 1000, false], ['더 낮음', again, 999, false],
  ]) {
    assert.equal(isNightBest(before, 'ko', night(points)), best, name);
    assert.equal(recordSession(before, 'ko', night(points, 9), '').night.ko.points, best ? points : 1000, name);
  }
  assert.equal(isNightBest(again, 'en', night(1)), true, '언어마다 따로 센다');
});

test('야간 근무도 같은 점수면 시간을 지킨 기록이 남는다', () => {
  const night = { mode: 'night', points: 1000, results: [{ score: 1 }] };
  const manual = recordSession(emptyProfile(), 'ko', night, '', true);
  const timed = recordSession(manual, 'ko', night, '', false);
  assert.equal(timed.night.ko.untimed, false);
  assert.equal(recordSession(timed, 'ko', night, '', true).night.ko.untimed, false);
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
