import { CHAPTERS, PACES, starsFor, mean } from './session.js';

// 저장 내용. 브라우저 저장소에서 읽은 값은 믿지 않고 아는 모양만 받아들인다.

export const PROFILE_KEY = 'rerank-rush/v1';
export const TRAPS = ['stuff', 'stale', 'homonym', 'negation', 'bait', 'offside'];

export const emptyProfile = () => ({
  lang: 'ko', sound: true, pace: 'normal',
  stars: { ko: {}, en: {} },
  untimed: { ko: {}, en: {} }, // 그 별을 직접 넘기기로 받았으면 true
  night: { ko: null, en: null },
  daily: {},
  traps: {},
  caught: 0,
  metNdcg: false,
});

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const isObj = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);

/** 저장된 글자를 읽는다. 비었거나 깨졌으면 null. */
export function parseProfile(text) {
  const out = emptyProfile();
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(raw)) return null;
  if (raw.lang === 'ko' || raw.lang === 'en') out.lang = raw.lang;
  if (typeof raw.sound === 'boolean') out.sound = raw.sound;
  if (Object.hasOwn(PACES, raw.pace)) out.pace = raw.pace;
  if (raw.metNdcg === true) out.metNdcg = true;
  if (isNum(raw.caught) && raw.caught >= 0) out.caught = Math.floor(raw.caught);
  for (const lang of ['ko', 'en']) {
    for (const { id } of CHAPTERS) {
      const best = raw.stars?.[lang]?.[id];
      if (!isNum(best) || best < 0 || best > 1.000001) continue;
      out.stars[lang][id] = best;
      if (raw.untimed?.[lang]?.[id] === true) out.untimed[lang][id] = true;
    }
    const night = raw.night?.[lang];
    if (isObj(night) && isNum(night.points) && isNum(night.rounds)) {
      out.night[lang] = { points: night.points, rounds: night.rounds, untimed: night.untimed === true };
    }
  }
  if (isObj(raw.daily)) {
    for (const [key, day] of Object.entries(raw.daily)) {
      if (/^(ko|en)\|\d{4}-\d{2}-\d{2}$/.test(key) && isObj(day) && isNum(day.mean) && typeof day.share === 'string') {
        out.daily[key] = { mean: day.mean, share: day.share };
      }
    }
  }
  for (const trap of TRAPS) {
    const seen = raw.traps?.[trap];
    if (isObj(seen) && isNum(seen.hit) && isNum(seen.dodged)) out.traps[trap] = { hit: seen.hit, dodged: seen.dodged };
  }
  return out;
}

export const chapterStars = (profile, lang, id) => (id in profile.stars[lang] ? starsFor(profile.stars[lang][id]) : 0);

// 앞 근무에서 별을 하나라도 받아야 다음 근무가 열린다.
export const isUnlocked = (profile, lang, index) => index === 0 || chapterStars(profile, lang, CHAPTERS[index - 1].id) > 0;

export function nextChapter(profile, lang) {
  const at = CHAPTERS.findIndex((c) => chapterStars(profile, lang, c.id) === 0);
  return at === -1 ? CHAPTERS.length - 1 : at;
}

export const campaignDone = (profile, lang) => CHAPTERS.every((c) => chapterStars(profile, lang, c.id) > 0);

export function recordRound(profile, result) {
  const traps = { ...profile.traps };
  const bump = (trap, key) => {
    const old = traps[trap] ?? { hit: 0, dodged: 0 };
    traps[trap] = { ...old, [key]: old[key] + 1 };
  };
  result.trapsHit.forEach((t) => bump(t, 'hit'));
  result.trapsDodged.forEach((t) => bump(t, 'dodged'));
  return { ...profile, traps, caught: profile.caught + (result.caught ? 1 : 0) };
}

// 끝 화면의 말과 저장이 같은 잣대를 쓴다. 저장소에서 다시 읽은 기록은 늘 새 객체이므로 값으로 견준다.
export const isNightBest = (profile, lang, session) => session.points > (profile.night[lang]?.points ?? -1);
export const dailyRecord = (profile, lang, date) => profile.daily[`${lang}|${date}`];

// untimed: 직접 넘기기로 했는지. 시간에 쫓기지 않은 기록은 표시를 남기고, 같은 점수면 시간을 지킨 기록이 이긴다.
export function recordSession(profile, lang, session, share, untimed = false) {
  if (session.mode === 'chapter') {
    const id = session.chapterId;
    const old = profile.stars[lang][id] ?? -1;
    const now = mean(session.results);
    if (now < old || (now === old && untimed)) return profile;
    const { [id]: _, ...rest } = profile.untimed[lang];
    return {
      ...profile,
      stars: { ...profile.stars, [lang]: { ...profile.stars[lang], [id]: now } },
      untimed: { ...profile.untimed, [lang]: untimed ? { ...rest, [id]: true } : rest },
    };
  }
  if (session.mode === 'night') {
    const tie = profile.night[lang]?.points === session.points;
    if (!isNightBest(profile, lang, session) && (!tie || untimed)) return profile;
    return { ...profile, night: { ...profile.night, [lang]: { points: session.points, rounds: session.results.length, untimed } } };
  }
  if (dailyRecord(profile, lang, session.date)) return profile; // 오늘의 질의는 첫 기록만 남긴다
  return { ...profile, daily: { ...profile.daily, [`${lang}|${session.date}`]: { mean: mean(session.results), share } } };
}
