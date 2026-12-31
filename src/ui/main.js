import { TEXT } from './i18n.js';
import { play, setSound } from './sound.js';
import { mountRound } from './game.js';
import { endScreen, introScreen, menuScreen, notesScreen, resultScreen, revealScreen, settingsScreen } from './screens.js';
import { PACKS } from '../content/index.js';
import { advance, currentItem, finishRound, startChapter, startDaily, startNight } from '../engine/session.js';
import { PROFILE_KEY, dailyRecord, emptyProfile, isNightBest, parseProfile, recordRound, recordSession } from '../engine/profile.js';
import { localDate, shareText } from '../engine/share.js';
import { openStore } from '../engine/store.js';

// 화면 흐름: 첫 화면 -> 근무 안내 -> 판 -> 결과 -> ... -> 근무 끝

const root = document.getElementById('app');
const REVEAL_AFTER = 'staleness';

let storage = null;
try {
  storage = window.localStorage;
} catch { /* 저장소를 막아 둔 브라우저에서는 이번 방문 동안만 기억한다 */ }
const store = openStore(storage, PROFILE_KEY, parseProfile, { ...emptyProfile(), lang: navigator.language?.startsWith('ko') === false ? 'en' : 'ko' });
let profile = store.value;

function refresh() {
  store.refresh();
  profile = store.value;
}

function save(change) {
  store.save(change);
  profile = store.value;
  showUnsaved();
}

// 저장하지 못한 것이 있는 동안 화면 맨 위에 알린다.
function showUnsaved() {
  const note = document.getElementById('unsaved');
  const said = store.failed ? text().unsaved : '';
  if (note.textContent !== said) note.textContent = said;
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
  showUnsaved();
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
  refresh();
  const best = session.mode === 'night' && isNightBest(profile, lang, session);
  const first = session.mode === 'daily' ? dailyRecord(profile, lang, session.date) : undefined;
  save((latest) => recordSession(latest, lang, session, share, pace === 'manual'));
  const finale = () => {
    play(session.mode === 'night' ? 'over' : 'win');
    show(endScreen({
      t, lang, session, profile, share: first?.share || share, best, practice: Boolean(first),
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

// Enter 를 누르고 있으면 브라우저가 단추를 잇달아 누른다. "지금 읽기"는 되돌릴 수 없으니 누른 만큼만 먹게 한다.
window.addEventListener('keydown', (e) => {
  if (e.repeat && e.key === 'Enter') e.preventDefault();
});

home();
