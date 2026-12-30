import { TEXT } from './i18n.js';
import { play, setSound } from './sound.js';
import { mountRound } from './game.js';
import { endScreen, introScreen, menuScreen, notesScreen, resultScreen, revealScreen, settingsScreen } from './screens.js';
import { PACKS } from '../content/index.js';
import { advance, currentItem, finishRound, startChapter, startDaily, startNight } from '../engine/session.js';
import { PROFILE_KEY, emptyProfile, parseProfile, recordRound, recordSession } from '../engine/profile.js';
import { localDate, shareText } from '../engine/share.js';

// 화면 흐름: 첫 화면 -> 근무 안내 -> 판 -> 결과 -> ... -> 근무 끝

const root = document.getElementById('app');
const REVEAL_AFTER = 'staleness';

function load() {
  try {
    const saved = localStorage.getItem(PROFILE_KEY);
    if (saved) return parseProfile(saved);
  } catch { /* 저장소를 막아 둔 브라우저에서는 이번 방문 동안만 기억한다 */ }
  return { ...emptyProfile(), lang: navigator.language?.startsWith('ko') === false ? 'en' : 'ko' };
}

let profile = load();

function save(next) {
  profile = next;
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch { /* 위와 같다 */ }
}

const text = () => TEXT[profile.lang];
const pack = () => PACKS[profile.lang];
// 질의가 바뀌는 판과 두 사람 판의 점수는 nDCG 를 바꾼 값이라 nDCG 라고 부르지 않는다.
const scoreName = (kind) => (profile.metNdcg && kind === 'plain' ? text().score.met : text().score.plain);
const newSeed = () => `${Date.now()}`;

function show(node, focus = 'h1') {
  document.documentElement.lang = profile.lang;
  document.title = text().title;
  root.replaceChildren(node);
  window.scrollTo(0, 0);
  const target = node.querySelector(focus);
  if (target) {
    if (!target.matches('button')) target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
}

function home() {
  show(menuScreen({
    t: text(), lang: profile.lang, profile, date: localDate(new Date()),
    on: {
      chapter: (i) => (i === 0 ? begin(startChapter(pack(), 0, newSeed())) : intro(i)),
      daily: () => begin(startDaily(pack(), localDate(new Date()))),
      night: () => begin(startNight(pack(), newSeed())),
      notes, settings,
      lang: () => setLang(profile.lang === 'ko' ? 'en' : 'ko', home),
    },
  }));
}

function setLang(lang, then) {
  save({ ...profile, lang });
  then();
}

function intro(index) {
  show(introScreen({ t: text(), index, on: { home, start: () => begin(startChapter(pack(), index, newSeed())) } }), 'button.main');
}

function restart(session) {
  if (session.mode === 'chapter') begin(startChapter(pack(), session.chapterIndex, newSeed()));
  else if (session.mode === 'night') begin(startNight(pack(), newSeed()));
  else begin(startDaily(pack(), session.date));
}

function begin(session) {
  document.documentElement.lang = profile.lang;
  const item = currentItem(session);
  mountRound(root, {
    session, item, t: text(), pace: profile.pace, sound: profile.sound, scoreName: scoreName(item.question.kind),
    onSound: (sound) => {
      setSound(sound);
      save({ ...profile, sound });
    },
    onQuit: home,
    onRestart: () => restart(session),
    onDone: (state, summary, caught) => {
      const next = finishRound(session, summary, { caught });
      save(recordRound(profile, next.results.at(-1)));
      show(resultScreen({
        t: text(), session: next, item, state, summary, scoreName: scoreName(item.question.kind), metNdcg: profile.metNdcg,
        on: { next: () => begin(advance(next, pack())), finish: () => end(next) },
      }), 'button.main');
    },
  });
}

function end(session) {
  const t = text();
  const chapterName = session.mode === 'chapter' ? t.chapters[session.chapterId].name : '';
  // 이름을 알려 주는 화면을 먼저 보고 나서 공유 글을 보게 되므로, 그 근무의 글부터 nDCG 라고 적는다.
  const reveals = session.chapterId === REVEAL_AFTER && !profile.metNdcg;
  const share = shareText(session, t.share, { pace: profile.pace, chapterName, metNdcg: profile.metNdcg || reveals });
  const before = profile;
  save(recordSession(profile, profile.lang, session, share, profile.pace === 'manual'));
  const best = session.mode === 'night' && profile !== before && profile.night[profile.lang] !== before.night[profile.lang];
  const practice = session.mode === 'daily' && Boolean(before.daily[`${profile.lang}|${session.date}`]);
  const finale = () => {
    play(session.mode === 'night' ? 'over' : 'win');
    show(endScreen({
      t, lang: profile.lang, session, profile, share, best, practice,
      on: { home, again: () => restart(session), next: () => intro(session.chapterIndex + 1) },
    }));
  };
  if (reveals) {
    save({ ...profile, metNdcg: true });
    show(revealScreen({ t, on: { ok: finale } }));
  } else finale();
}

function notes() {
  show(notesScreen({ t: text(), profile, on: { home } }));
}

function settings() {
  show(settingsScreen({
    t: text(), lang: profile.lang, profile,
    on: {
      home, settings,
      sound: (sound) => {
        setSound(sound);
        save({ ...profile, sound });
        if (sound) play('signal');
        settings();
      },
      pace: (pace) => {
        save({ ...profile, pace });
        settings();
      },
      lang: (lang) => setLang(lang, settings),
      reset: () => {
        const { lang } = profile;
        save({ ...emptyProfile(), lang });
        setSound(profile.sound);
        home();
      },
    },
  }));
}

setSound(profile.sound);
home();
