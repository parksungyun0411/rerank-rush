import { h, gem, icon, ICONS } from './dom.js';
import { createEye } from './eye.js';
import { areaChart } from './chart.js';
import { dcg, idcg, light, ndcg } from '../engine/metrics.js';
import { CHAPTERS, MAX_TRUST, MAX_UNITS, PACES, SECONDS_PER_UNIT, STAR_LINES, isOver, mean, reaches, starsFor } from '../engine/session.js';
import { SIGNALS, SIGNAL_IDS } from '../engine/signals.js';
import { TRAPS, campaignDone, chapterStars, dailyRecord, isUnlocked, nextChapter } from '../engine/profile.js';

export const DAILY_AFTER = 'first';
export const NIGHT_AFTER = 'duos';

const two = (x) => x.toFixed(2);
const starRow = (n, t) => h('span.stars', { role: 'img', 'aria-label': t.menu.stars(n) },
  STAR_LINES.map((_, i) => h(i < n ? 'i.on' : 'i')));
const back = (t, go) => h('button.back', { type: 'button', onclick: go }, icon('M14 5l-7 7 7 7'), t.back);

// 첫 화면. 차림표 자체가 검색 결과처럼 위에서 아래로 어두워지고, 시선이 고른 줄로 따라간다.
export function menuScreen({ t, lang, profile, date, on }) {
  const at = nextChapter(profile, lang);
  const fresh = Object.keys(profile.stars[lang]).length === 0;
  const daily = dailyRecord(profile, lang, date);
  const night = profile.night[lang];
  const met = TRAPS.filter((id) => profile.traps[id]).length;
  const cleared = (id) => chapterStars(profile, lang, id) > 0;
  const rows = [
    { title: fresh ? t.menu.play : t.menu.resume, sub: fresh ? t.menu.playSub : t.menu.resumeSub(t.chapters[CHAPTERS[at].id].name), go: () => on.chapter(at) },
    { title: t.menu.daily, sub: !cleared(DAILY_AFTER) ? t.menu.lockedUntil(t.chapters[DAILY_AFTER].name) : daily ? t.menu.dailyDone(two(daily.mean)) : t.menu.dailySub, go: on.daily, off: !cleared(DAILY_AFTER) },
    { title: t.menu.night, sub: !cleared(NIGHT_AFTER) ? t.menu.lockedUntil(t.chapters[NIGHT_AFTER].name) : night ? t.menu.nightBest(night.points, night.rounds) + (night.untimed ? ` (${t.settings.paces.manual})` : '') : t.menu.nightSub, go: on.night, off: !cleared(NIGHT_AFTER) },
    { title: t.menu.notes, sub: t.menu.notesSub(met, TRAPS.length), go: on.notes },
    { title: t.menu.settings, sub: t.menu.settingsSub, go: on.settings },
  ];
  const eye = createEye();
  const gaze = h('div.gaze', null, eye.node);
  const buttons = rows.map((row, i) => h('button.card.entry', {
    type: 'button', disabled: row.off, onclick: row.go, style: { '--lit': ((light(i) - 0.3) / 0.7).toFixed(3) },
    onpointerenter: () => follow(i), onfocus: () => follow(i),
  }, h('strong', null, row.title), h('span', null, row.sub)));
  function follow(i) {
    const b = buttons[i];
    gaze.style.transform = `translateY(${b.offsetTop + b.offsetHeight / 2}px)`;
  }
  eye.remain(1);
  eye.look(130, 0);
  requestAnimationFrame(() => follow(0));
  return h('main.menu', null,
    h('header.title', null, h('h1', null, t.title), h('p', null, t.tagline)),
    h('nav.entries', { 'aria-label': t.title }, gaze, buttons),
    h('section.shifts', null, h('h2', null, t.menu.chapters),
      h('ol', null, CHAPTERS.map((c, i) => {
        const open = isUnlocked(profile, lang, i);
        return h('li', null, h('button', { type: 'button', disabled: !open, onclick: () => on.chapter(i) },
          h('span', null, t.chapters[c.id].name, profile.untimed[lang][c.id] ? h('small', null, t.settings.paces.manual) : null), open ? starRow(chapterStars(profile, lang, c.id), t) : h('small', null, t.menu.locked)));
      })),
      campaignDone(profile, lang) ? h('p.done', null, t.end.allDone) : null),
    h('button.lang', { type: 'button', lang: lang === 'ko' ? 'en' : 'ko', onclick: on.lang }, lang === 'ko' ? 'English' : '한국어'));
}

// 근무를 시작하기 전 한 문단. 새로 열린 신호가 있으면 함께 알려 준다.
export function introScreen({ t, index, on }) {
  const chapter = CHAPTERS[index];
  const old = index > 0 ? CHAPTERS[index - 1].signals : [];
  const added = chapter.signals.filter((id) => !old.includes(id));
  const copy = t.chapters[chapter.id];
  return h('main.panel.intro', null, back(t, on.home), h('h1', null, copy.name), h('p.lead', null, copy.intro),
    added.map((id) => h('p.fresh', null, icon(ICONS[id]), h('span', null, h('strong', null, t.newSignal(t.signals[id].name)),
      `${t.signals[id].what} (${t.game.cost(SIGNALS[id].cost)})`))),
    added.length && !old.length ? h('p.how', null, t.unitsHow(SECONDS_PER_UNIT, MAX_UNITS)) : null,
    h('button.main', { type: 'button', onclick: on.start }, t.start));
}

const verdict = (score) => (reaches(score, 1) ? 4 : starsFor(score));

// 한 질의가 끝난 뒤. 넓이 그림이 점수 식을 그대로 보여 준다.
export function resultScreen({ t, session, item, state, summary, scoreName, metNdcg, on }) {
  const { question } = item;
  const result = session.results.at(-1);
  const { slots, after, kind } = state.rule;
  const splitAt = kind === 'shift' ? after : null;
  // 이 근무에서 더 쓸 곳이 없는 연산은 알리지 않는다
  const spendable = !isOver(session) && (session.mode === 'night' || (item.options.signals.length > 0 && !item.options.free));
  const column = (rows, r) => rows.map((row) => ({ grade: row.grades[r] }));
  const spoken = (rows, r) => rows.map((row) => t.grades[row.grades[r]]).join(', ');
  const charts = kind === 'duo'
    ? [0, 1].map((r) => h('figure', null, h('figcaption', null, h('strong', null, t.game.reader[r]), h('span', null, two(summary.readers[r]))),
      areaChart(column(summary.mine, r), { slots, tone: 'mine', showLight: r === 1, label: t.result.chartLabel(t.game.reader[r], spoken(summary.mine, r)) })))
    : [['mine', summary.mine, summary.raw], ['best', summary.best, summary.bestRaw]].map(([tone, rows, raw]) => h('figure', null,
      h('figcaption', null, h('strong', null, t.result[tone]), h('span', null, t.result.area(raw.toFixed(1)))),
      areaChart(column(rows, 0), { slots, tone, splitAt, showLight: tone === 'best', label: t.result.chartLabel(t.result[tone], spoken(rows, 0)) })));
  const formula = kind === 'duo'
    ? t.result.formulaDuo(two(summary.raw), two(summary.bestRaw), two(summary.score))
    : t.result.formula(summary.raw.toFixed(1), summary.bestRaw.toFixed(1), two(summary.score));
  const wanted = kind === 'duo' ? question.wants.map((w, r) => [t.result.wantedDuo(t.game.reader[r]), w])
    : kind === 'shift' ? [[t.result.wanted, question.want], [t.result.wantedNext, question.shift.want]] : [[t.result.wanted, question.want]];
  const line = (doc, grades) => {
    const d = question.docs[doc];
    return h('li', null, h('span.got-grade', null, grades.map((g) => gem(g, t.grades[g]))),
      h('div', null, h('strong', null, d.t), h('span', null, d.b), d.trap ? h('em', null, `${t.traps[d.trap].name}. ${t.traps[d.trap].look}`) : null));
  };
  const unread = state.order.slice(slots).map((doc) => line(doc, kind === 'plain' ? [question.docs[doc].g] : kind === 'shift' ? [question.docs[doc].g[1]] : question.docs[doc].g));
  const over = isOver(session);
  const nextButton = h('button.main', { type: 'button', onclick: over ? on.finish : on.next }, over ? t.result.finish : t.result.next);
  return h('main.panel.result', null,
    h('header.score', null, h('p', null, scoreName), h('b', null, two(summary.score)),
      h('div', null, h('h1', null, t.result.words[verdict(summary.score)]), h('p', null, t.result.baseline(two(summary.baseline))))),
    session.mode === 'night' ? h(result.kept ? 'p.verdict' : 'p.verdict.bad', null,
      `${result.kept ? t.result.kept(two(result.line)) : t.result.lost(two(result.line))}. ${t.result.gained(result.points)}. ${t.game.trust} ${session.trust}/${MAX_TRUST}`) : null,
    result.earned > 0 && spendable ? h('p.verdict', null, t.game.earned(result.earned)) : null,
    h('div.go', null, nextButton),
    h('section.areas', null, charts, h('p.formula', null, formula), h('p.how', null, kind === 'duo' ? t.result.howDuo : kind === 'shift' ? t.result.howShift : t.result.how),
      metNdcg && kind !== 'plain' ? h('p.how', null, t.result.variant[kind]) : null),
    h('dl.wanted', null, wanted.map(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
    h('section', null, h('h2', null, t.result.ranking), h('ol.read-list', null, summary.mine.map((row) => line(row.doc, row.grades)))),
    unread.length ? h('section', null, h('h2', null, t.result.unread), h('ul.read-list.faint', null, unread)) : null);
}

export function revealScreen({ t, on }) {
  return h('main.panel.reveal', null, h('p.lead', null, t.reveal.title), h('h1', null, t.reveal.name), h('p', null, t.reveal.body),
    h('dl', null, t.reveal.parts.map(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
    h('button.main', { type: 'button', onclick: on.ok }, t.reveal.ok));
}

function shareBox(t, share) {
  const note = h('p.copy-note', { role: 'status' });
  const text = h('textarea', { readonly: true, rows: share.split('\n').length, 'aria-label': t.copy, hidden: true }, share);
  const button = h('button', {
    type: 'button',
    onclick: async () => {
      try {
        await navigator.clipboard.writeText(share);
        note.textContent = t.copied;
      } catch {
        note.textContent = t.copyFail;
        text.hidden = false;
        text.select();
      }
    },
  }, t.copy);
  return [button, note, text];
}

export function endScreen({ t, lang, session, profile, share, best, practice, on }) {
  const score = mean(session.results);
  const stars = starsFor(score);
  const tally = (key) => {
    const all = session.results.flatMap((r) => r[key]);
    const names = [...new Set(all)].map((id) => `${t.traps[id].name} ${all.filter((x) => x === id).length}`);
    return names.length ? names.join(', ') : t.end.none;
  };
  const chapter = session.mode === 'chapter';
  const last = chapter && session.chapterIndex === CHAPTERS.length - 1;
  const canGo = chapter && !last && isUnlocked(profile, lang, session.chapterIndex + 1);
  const head = chapter ? t.chapters[session.chapterId].name : session.mode === 'night' ? t.end.night : t.end.daily;
  return h('main.panel.end', null, back(t, on.home),
    h('p.lead', null, chapter ? t.end.chapter : session.mode === 'daily' ? session.date : t.end.rounds(session.results.length)),
    h('h1', null, head),
    session.mode === 'night'
      ? h('p.big', null, h('b', null, String(session.points)), best ? h('span', null, t.end.nightBest) : null)
      : h('p.big', null, h('b', null, two(score)), starRow(stars, t)),
    chapter && stars < 3 ? h('p', null, stars === 0 && !last && !canGo ? t.end.failed : t.end.nextStar(two(STAR_LINES[stars]))) : null,
    practice ? h('p', null, t.end.dailyAgain) : null,
    last && stars > 0 && campaignDone(profile, lang) ? h('p', null, t.end.allDone) : null,
    h('dl.facts', null,
      session.mode === 'night' ? [h('dt', null, t.end.mean), h('dd', null, two(score))] : null,
      h('dt', null, t.end.untouched), h('dd', null, two(mean(session.results, 'baseline'))),
      h('dt', null, t.end.dodged), h('dd', null, tally('trapsDodged')),
      h('dt', null, t.end.hit), h('dd', null, tally('trapsHit'))),
    h('div.choices', null,
      canGo ? h('button.main', { type: 'button', onclick: on.next }, t.end.next) : null,
      h(canGo ? 'button' : 'button.main', { type: 'button', onclick: on.again }, t.end.again),
      shareBox(t, share)));
}

function bench(t) {
  let grades = [2, 0, 3, 1, 2];
  const wrap = h('div.bench');
  const draw = (focus) => {
    const score = ndcg(grades, grades, 5);
    const slot = (g, i) => h('button', {
      type: 'button', 'aria-label': t.notes.labSlot(i + 1, t.grades[g]),
      onclick: () => {
        grades = grades.map((x, j) => (j === i ? (x + 1) % 4 : x));
        draw(i);
      },
    }, h('span', null, String(i + 1)), gem(g), h('small', null, t.grades[g]));
    const set = (next, at) => () => {
      grades = next;
      draw(at);
    };
    const sorted = [...grades].sort((a, b) => b - a);
    const chart = (order, tone, name, showLight) => h('figure', null, h('figcaption', null, h('strong', null, name), h('span', null, t.result.area(dcg(order).toFixed(1)))),
      areaChart(order.map((grade) => ({ grade })), { slots: 5, tone, showLight, label: t.result.chartLabel(name, order.map((g) => t.grades[g]).join(', ')) }));
    wrap.replaceChildren(h('div.bench-slots', null, grades.map(slot)),
      chart(grades, 'mine', t.result.mine, false), chart(sorted, 'best', t.result.best, true),
      h('p.formula', { role: 'status' }, `nDCG ${t.result.formula(dcg(grades).toFixed(1), idcg(grades, 5).toFixed(1), two(score))}`),
      h('div.choices', null, h('button', { type: 'button', onclick: set(sorted, 5) }, t.notes.labSort), h('button', { type: 'button', onclick: set([...sorted].reverse(), 6) }, t.notes.labFlip)));
    if (focus !== undefined) wrap.querySelectorAll('button')[focus].focus(); // 누른 단추를 새로 그렸으니 초점을 돌려준다
  };
  draw();
  return wrap;
}

export function notesScreen({ t, profile, on }) {
  const seen = TRAPS.filter((id) => profile.traps[id]);
  return h('main.panel.notes', null, back(t, on.home), h('h1', null, t.notes.title), h('p.how', null, t.notes.countHow),
    h('ul.traps', null, TRAPS.map((id) => {
      const mine = profile.traps[id];
      const copy = t.traps[id];
      return mine
        ? h('li', null, h('h2', null, copy.name), h('p', null, copy.look), h('p', null, t.notes.fools(SIGNAL_IDS.filter((s) => SIGNALS[s].fooledBy.includes(id)).map((s) => t.signals[s].name))), h('p.term', null, copy.term), h('small', null, t.notes.count(mine.dodged, mine.hit)))
        : h('li.unseen', null, t.notes.unseen);
    })),
    seen.length ? h('section', null, h('h2', null, t.notes.signals), h('p.how', null, t.notes.fooledMeans),
      h('div.scroll', { tabindex: 0, role: 'region', 'aria-label': t.notes.signals }, h('table', null,
        h('thead', null, h('tr', null, h('td'), SIGNAL_IDS.map((id) => h('th', { scope: 'col' }, t.signals[id].name)))),
        h('tbody', null, seen.map((trap) => h('tr', null, h('th', { scope: 'row' }, t.traps[trap].name),
          SIGNAL_IDS.map((id) => (SIGNALS[id].fooledBy.includes(trap) ? h('td.fooled', null, t.notes.fooledCol) : h('td', null, t.notes.fine))))))))) : null,
    profile.caught ? h('p', null, t.notes.caught(profile.caught)) : null,
    profile.metNdcg ? h('section', null, h('h2', null, t.notes.lab), h('p', null, t.notes.labHow), bench(t), h('p', null, t.notes.labInsight)) : null,
    h('p.how', null, t.notes.fake));
}

export function settingsScreen({ t, lang, profile, on }) {
  const choice = (name, value, options) => h('fieldset', null, h('legend', null, name),
    options.map(([key, label, pick]) => h('button', { type: 'button', 'aria-pressed': String(key === value), onclick: pick }, label)));
  const note = h('p', { role: 'status' });
  const ask = h('div.choices', null, h('button', {
    type: 'button',
    onclick: () => {
      note.textContent = t.settings.resetAsk;
      ask.replaceChildren(h('button', { type: 'button', onclick: on.settings }, t.settings.resetNo), h('button.danger', { type: 'button', onclick: on.reset }, t.settings.resetYes));
      ask.firstChild.focus();
    },
  }, t.settings.reset));
  return h('main.panel.settings', null, back(t, on.home), h('h1', null, t.settings.title),
    choice(t.settings.sound, profile.sound, [[true, t.settings.on, () => on.sound(true)], [false, t.settings.off, () => on.sound(false)]]),
    choice(t.settings.pace, profile.pace, Object.keys(PACES).map((key) => [key, t.settings.paces[key], () => on.pace(key)])),
    h('p.how', null, t.settings.paceHow),
    choice(t.settings.lang, lang, [['ko', '한국어', () => on.lang('ko')], ['en', 'English', () => on.lang('en')]]),
    ask, note, h('p.how', null, t.settings.about));
}
