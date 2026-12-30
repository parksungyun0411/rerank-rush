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

let profile = { ...emptyProfile(), lang: navigator.language?.startsWith('ko') === false ? 'en' : 'ko' };

function refresh() {
  try {
    const saved = localStorage.getItem(PROFILE_KEY);
    if (saved) profile = parseProfile(saved);
  } catch { /* 저장소를 막아 둔 브라우저에서는 이번 방문 동안만 기억한다 */ }
}

// 다른 탭이 그사이 저장했을 수 있으므로, 저장된 값을 다시 읽고 거기에 바뀐 것만 더한다.
function save(change) {
  refresh();
  profile = change(profile);
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch { /* 위와 같다 */ }
}

// 지금 화면이 쓰는 설정. 근무 도중에 다른 탭에서 말이나 속도를 바꿔도 그 근무는 하던 대로 끝난다.
let setup;
function useSettings() {
  const { lang, pace, sound } = profile;
  setup = { lang, pace, sound };
  setSound(sound);
}

const text = () => TEXT[setup.lang];
const pack = () => PACKS[setup.lang];
// 질의가 바뀌는 판과 두 사람 판의 점수는 nDCG 를 바꾼 값이라 nDCG 라고 부르지 않는다.
const scoreName = (kind) => (profile.metNdcg && kind === 'plain' ? text().score.met : text().score.plain);
const newSeed = () => `${Date.now()}`;

function show(node, focus = 'h1') {
  // 설정을 바꿔 같은 화면을 다시 그릴 때는 보던 자리와 누른 단추를 지킨다.
  const old = root.firstElementChild;
  const same = old?.className === node.className;
  const at = same ? [...old.querySelectorAll('button')].indexOf(document.activeElement) : -1;
  const top = same ? window.scrollY : 0;
  document.documentElement.lang = setup.lang;
  document.title = text().title;
  root.replaceChildren(node);
  window.scrollTo(0, top);
  const target = node.querySelectorAll('button')[at] ?? node.querySelector(focus);
  if (target) {
    if (!target.matches('button')) target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
}

function home() {
  useSettings();
  show(menuScreen({
    t: text(), lang: setup.lang, profile, date: localDate(new Date()),
    on: {
      chapter: (i) => (i === 0 ? begin(startChapter(pack(), 0, newSeed())) : intro(i)),
      daily: () => begin(startDaily(pack(), localDate(new Date()))),
      night: () => begin(startNight(pack(), newSeed())),
      notes, settings,
      lang: () => setLang(setup.lang === 'ko' ? 'en' : 'ko', home),
    },
  }));
}

function setLang(lang, then) {
  save((latest) => ({ ...latest, lang }));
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
  document.documentElement.lang = setup.lang;
  const item = currentItem(session);
  mountRound(root, {
    session, item, t: text(), pace: setup.pace, sound: setup.sound, scoreName: scoreName(item.question.kind),
    onSound: (sound) => {
      setup.sound = sound;
      setSound(sound);
      save((latest) => ({ ...latest, sound }));
    },
    onQuit: home,
    onRestart: () => restart(session),
    onDone: (state, summary, caught) => {
      const next = finishRound(session, summary, { caught });
      save((latest) => recordRound(latest, next.results.at(-1)));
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
  const share = shareText(session, t.share, { pace: setup.pace, chapterName, metNdcg: profile.metNdcg || reveals });
  const { lang, pace } = setup;
  let before;
  save((latest) => {
    before = latest;
    return recordSession(latest, lang, session, share, pace === 'manual');
  });
  const best = session.mode === 'night' && profile.night[lang] !== before.night[lang];
  const practice = session.mode === 'daily' && Boolean(before.daily[`${lang}|${session.date}`]);
  const finale = () => {
    play(session.mode === 'night' ? 'over' : 'win');
    show(endScreen({
      t, lang, session, profile, share, best, practice,
      on: { home, again: () => restart(session), next: () => intro(session.chapterIndex + 1) },
    }));
  };
  if (reveals) {
    save((latest) => ({ ...latest, metNdcg: true }));
    show(revealScreen({ t, on: { ok: finale } }));
  } else finale();
}

function notes() {
  show(notesScreen({ t: text(), profile, on: { home } }));
}

function settings() {
  useSettings();
  show(settingsScreen({
    t: text(), lang: setup.lang, profile,
    on: {
      home, settings,
      sound: (sound) => {
        setSound(sound);
        save((latest) => ({ ...latest, sound }));
        if (sound) play('signal');
        settings();
      },
      pace: (pace) => {
        save((latest) => ({ ...latest, pace }));
        settings();
      },
      lang: (lang) => setLang(lang, settings),
      reset: () => {
        save(({ lang }) => ({ ...emptyProfile(), lang }));
        home();
      },
    },
  }));
}

// 첫 화면과 설정 화면은 다른 탭에서 바뀐 기록과 설정을 바로 보여 준다. 근무 중이면 끝나고 돌아올 때 받아들인다.
window.addEventListener('storage', (e) => {
  if (e.key !== PROFILE_KEY) return;
  refresh();
  if (root.querySelector('.menu')) home();
  else if (root.querySelector('.settings')) settings();
});

refresh();
home();
