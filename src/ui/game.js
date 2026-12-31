import { h, s, gem, icon, ICONS } from './dom.js';
import { createEye } from './eye.js';
import { play } from './sound.js';
import { createRound, currentQuery, gradesOf, progress, step, summarize, visibleSignals } from '../engine/round.js';
import { intentAt, light } from '../engine/metrics.js';
import { SIGNALS, SIGNAL_IDS, matchRanges } from '../engine/signals.js';
import { MAX_TRUST, PACES, nightLine } from '../engine/session.js';

const GRID = { locked: 32, plain: 44, chips: 52, wrapped: 66, cutoff: 22, gap: 4 };

// 형광펜. 겹치는 구간만 <mark> 로 감싼 조각들을 준다.
function marked(text, terms) {
  const out = [];
  let from = 0;
  for (const [a, b] of matchRanges(terms, text)) {
    out.push(text.slice(from, a), h('mark', null, text.slice(a, b)));
    from = b;
  }
  return [...out, text.slice(from)];
}

// 한 판의 화면. onDone(state, summary, caught) 으로 결과를 넘긴다.
export function mountRound(root, { session, item, t, pace, sound, scoreName, onSound, onDone, onRestart, onQuit }) {
  const { question } = item;
  const speed = PACES[pace];
  let state = createRound(question, {
    ...item.options, lead: item.options.lead * speed, pace: item.options.pace * speed,
    units: session.bank.units, manual: pace === 'manual',
  });
  const grades = gradesOf(question);
  const duo = question.kind === 'duo';
  const liar = item.mod === 'liar';
  let picked = null, paused = false, drag = null, frame = 0, last = 0, ended = false, lastTick = 0, muteClick = false;
  const timers = [];

  // 위쪽: 진행, 신뢰, 멈춤
  const unitsText = h('b', null, '');
  const muteButton = h('button.round', { type: 'button', onclick: () => { sound = !sound; onSound(sound); drawMute(); } });
  const drawMute = () => {
    muteButton.replaceChildren(icon(sound ? ICONS.sound : ICONS.mute));
    muteButton.setAttribute('aria-label', sound ? t.game.soundOn : t.game.soundOff);
  };
  drawMute();
  const place = session.mode === 'chapter' ? t.chapters[session.chapterId].name : t.menu[session.mode];
  const count = session.mode === 'night' ? t.game.queryNight(session.index + 1) : t.game.query(session.index + 1, session.queue.length);
  const bar = h('header.bar', null,
    h('div.where', null, h('strong', null, place), h('span', null, count)),
    session.mode === 'night' ? h('div.trust', { role: 'img', 'aria-label': `${t.game.trust} ${session.trust}/${MAX_TRUST}` },
      Array.from({ length: MAX_TRUST }, (_, i) => h(i < session.trust ? 'i.on' : 'i')), h('span', null, `${session.points}`)) : null,
    muteButton,
    h('button.round', { type: 'button', 'aria-label': t.game.pause, onclick: () => setPaused(true) }, icon(ICONS.pause)));

  // 질의
  const queryText = h('h1.query', null, question.q);
  const oldQuery = h('p.old', { hidden: true }, question.q);
  const notes = [
    liar ? t.game.liar : null, item.mod === 'blackout' ? t.game.blackout : null, duo ? t.game.duo : null,
    session.mode === 'night' ? t.game.line((nightLine(session.index) - (item.mod === 'blackout' ? 0.1 : 0)).toFixed(2)) : null,
  ].filter(Boolean);
  // 좁은 화면에서 목록을 내려 시선이 안 보이면, 돋보기 자리에 작은 눈이 남은 시간과 다음 자리를 보여 준다
  const peekEye = createEye(), peekRank = h('b');
  const ask = h('div.ask', null, h('span.lens', { 'aria-hidden': 'true' }, icon(ICONS.lens), h('span.peek', null, peekEye.node, peekRank)), h('div', null, oldQuery, queryText));
  const eyes = duo ? [createEye(), createEye({ variant: 1 })] : [createEye()];
  const wants = duo ? h('ul.wants', null, question.wants.map((w, r) => h('li', null, h(`i.iris-key.v${r}`), h('span', null, w)))) : null;

  // 만족 막대
  const got = h('i.got'), lost = h('i.lost'), gauge = h('div.gauge', { role: 'img' }, got, lost), gaugeText = h('span.gauge-now');

  const coach = h('p.coach', { role: 'status' });
  const live = h('p.sr', { 'aria-live': 'assertive' });

  // 결과 목록
  const board = h('div.board', {
    role: 'listbox', tabindex: 0, 'aria-label': t.game.list, id: 'board',
  });
  const slots = question.docs.map((_, i) => h('div.slot', { 'aria-hidden': 'true' },
    h('b', null, String(i + 1)), i < state.rule.slots ? h('small', null, `${Math.round(light(i) * 100)}%`) : null));
  const cutoff = h('p.cutoff', { 'aria-hidden': 'true' }, t.game.cutoff);
  const gaze = h(duo ? 'div.gaze.duo' : 'div.gaze', null, eyes.map((e) => e.node));
  const cards = question.docs.map((doc, d) => {
    const title = h('span.title', null, doc.t), chips = h('span.chips'), stamp = h('span.stamp');
    const grip = h('span.grip', { 'aria-hidden': 'true' }, s('svg', { viewBox: '0 0 12 18' },
      [4, 9, 14].flatMap((y) => [3, 9].map((x) => s('circle', { cx: x, cy: y, r: 1.4 })))));
    const node = h('div.card', { role: 'option', id: `doc-${d}`, 'aria-selected': 'false' }, h('div.face', null, title, chips), stamp, grip);
    node.addEventListener('click', () => tap(d));
    node.addEventListener('pointerdown', (e) => grab(e, d, grip));
    return { node, title, chips, stamp };
  });
  board.append(...slots, cutoff, ...cards.map((c) => c.node), gaze);

  // 본문과 조작
  const pageTitle = h('h2'), pageBody = h('p.body'), pageAge = h('span.age');
  const page = h('div.page', null, pageTitle, pageBody, pageAge);
  const act = (type, extra) => (e) => {
    if (picked === null) return;
    dispatch({ type, doc: picked, ...extra });
    if (e.detail > 0) board.focus({ preventScroll: true });
  };
  const hoistButton = h('button.main', { type: 'button', onclick: act('hoist') }, icon(ICONS.hoist), t.game.hoist);
  const upButton = h('button.small', { type: 'button', 'aria-label': t.game.up, onclick: act('nudge', { delta: -1 }) }, icon(ICONS.up));
  const downButton = h('button.small', { type: 'button', 'aria-label': t.game.down, onclick: act('nudge', { delta: 1 }) }, icon(ICONS.down));
  const readButton = h('button.read', {
    type: 'button',
    onclick: (e) => {
      dispatch({ type: 'readNow' });
      if (e.detail > 0) board.focus({ preventScroll: true });
    },
  }, t.game.readNow);
  const moves = h('div.moves', null, hoistButton, upButton, downButton, readButton);
  const signalButtons = item.options.signals.map((id) => h('button.signal', {
    type: 'button', 'data-id': id, title: t.signals[id].what,
    onclick: (e) => {
      dispatch({ type: 'signal', id });
      if (e.detail > 0) board.focus({ preventScroll: true });
    },
  }, icon(ICONS[id]), h('span', null, t.signals[id].name), h('small')));
  const shop = item.options.signals.length ? h('div.shop', null,
    item.options.free ? null : h('span.units', null, t.game.units, ' ', unitsText), signalButtons) : null;
  const dock = h('div.dock', null, page, moves, shop, h('p.keys', { 'aria-hidden': 'true' }, t.game.keys));

  const pauseBox = h('div.veil', { hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-label': t.game.paused },
    h('div.sheet', null, h('h2', null, t.game.paused),
      h('button.main', { type: 'button', onclick: () => setPaused(false) }, t.game.resume),
      session.mode === 'daily' ? null : h('button', { type: 'button', onclick: () => leave(onRestart) }, t.game.restart),
      h('button', { type: 'button', onclick: () => leave(onQuit) }, t.game.quit)));

  const stage = h('main.game', { 'data-kind': question.kind }, bar,
    h('div.head', null, ask, wants, notes.length ? h('p.note', null, notes.join(' ')) : null,
      h('div.meter', null, h('span', null, scoreName), gauge, gaugeText)),
    coach, h('div.desk', null, board, dock), live, pauseBox);
  root.replaceChildren(stage);

  // 자리 배치. 읽힌 자리는 얇게 접혀 남은 자리가 위로 당겨진다.
  let tops = [], heights = [];
  function arrange() {
    const open = (d) => (!state.bought.length ? GRID.plain : cards[d].title.offsetHeight > 26 ? GRID.wrapped : GRID.chips);
    let y = 0;
    tops = [];
    heights = state.order.map((d, i) => (i < state.locked ? GRID.locked : open(d)));
    heights.forEach((height, i) => {
      if (i === state.rule.slots) {
        cutoff.style.transform = `translateY(${y}px)`;
        y += GRID.cutoff;
      }
      tops[i] = y;
      y += height + GRID.gap;
    });
    board.style.height = `${y}px`;
  }

  const gradesAt = (d, i) => (duo ? grades[d] : [grades[d][intentAt(state.rule, i)]]);

  function draw() {
    arrange();
    const query = currentQuery(state);
    const readings = visibleSignals(state);
    const showWords = state.bought.includes('words') && !liar;
    state.order.forEach((d, i) => {
      const { node, title, chips, stamp } = cards[d];
      const locked = i < state.locked, dark = i >= state.rule.slots;
      node.style.setProperty('--y', `${tops[i]}px`);
      node.style.setProperty('--h', `${heights[i]}px`);
      node.style.setProperty('--lit', dark ? 0 : ((light(i) - 0.3) / 0.7).toFixed(3));
      node.classList.toggle('locked', locked);
      node.classList.toggle('dark', dark);
      node.classList.toggle('next', i === state.locked && state.phase === 'play');
      node.classList.toggle('picked', d === picked);
      node.setAttribute('aria-selected', String(d === picked));
      node.setAttribute('aria-posinset', i + 1);
      node.setAttribute('aria-setsize', state.order.length);
      const doc = question.docs[d];
      title.replaceChildren(...(showWords ? marked(doc.t, query.terms) : [doc.t]));
      const texts = SIGNAL_IDS.filter((id) => readings[id]).map((id) => [id, t.signals[id].chip(readings[id][d])]);
      chips.replaceChildren(...(locked ? [] : texts.map(([id, [before, value, after]]) => h(`span.chip.${id}`, null, icon(ICONS[id]), h('i', null, before), value, h('i', null, after)))));
      const said = locked ? gradesAt(d, i).map((g) => t.grades[g]).join(', ') : texts.map(([, parts]) => parts.join('')).join(', ');
      node.setAttribute('aria-label', `${t.game.rank(i + 1)}. ${doc.t}. ${said}`);
      if (locked && !stamp.childElementCount) {
        stamp.replaceChildren(...gradesAt(d, i).map((g) => gem(g)), h('span', null, doc.trap ? t.traps[doc.trap].name : duo ? '' : t.grades[gradesAt(d, i)[0]]));
      }
    });
    slots.forEach((slot, i) => {
      slot.style.transform = `translateY(${tops[i]}px)`;
      slot.style.height = `${heights[i]}px`;
      slot.classList.toggle('gone', i < state.locked);
    });
    if (picked !== null) board.setAttribute('aria-activedescendant', `doc-${picked}`);

    const doc = picked === null ? null : question.docs[picked];
    const movable = picked !== null && state.order.indexOf(picked) >= state.locked && state.phase === 'play';
    page.classList.toggle('empty', !doc);
    pageTitle.textContent = doc ? doc.t : '';
    pageBody.replaceChildren(...(!doc ? [t.game.pick] : state.blackout ? [t.game.hidden] : showWords ? marked(doc.b, query.terms) : [doc.b]));
    pageAge.textContent = doc && !state.blackout ? t.age(doc.age) : '';
    [hoistButton, upButton, downButton].forEach((b) => { b.disabled = !movable; });
    readButton.disabled = state.phase !== 'play';
    if (document.activeElement?.disabled) board.focus({ preventScroll: true }); // 누른 단추가 꺼져도 자판을 이어 쓴다
    unitsText.textContent = state.units;
    signalButtons.forEach((button) => {
      const { id } = button.dataset;
      const bought = state.bought.includes(id);
      button.classList.toggle('bought', bought);
      button.classList.toggle('poor', !bought && state.units < SIGNALS[id].cost);
      button.setAttribute('aria-pressed', String(bought));
      const label = state.free ? t.game.free : bought ? t.game.bought : t.game.cost(SIGNALS[id].cost);
      button.lastChild.textContent = label;
      button.setAttribute('aria-label', `${t.signals[id].name}, ${label}`);
    });
    const { now, max } = progress(state);
    got.style.transform = `scaleX(${now})`;
    lost.style.transform = `scaleX(${Math.max(0, 1 - max)})`;
    gaugeText.textContent = now.toFixed(2);
    gauge.setAttribute('aria-label', t.game.gauge(Math.round(now * 100), Math.round(max * 100)));
    drawCoach();
  }

  function drawCoach() {
    let text = '';
    if (session.chapterId === 'first') {
      if (session.index === 0) text = state.waiting ? t.coach.begin : t.coach.moving;
      if (session.index === 1) text = t.coach.light;
      if (session.index === 2) text = t.coach.ready;
    }
    if (coach.textContent !== text) coach.textContent = text;
    coach.hidden = !text;
  }

  // 시선은 읽은 자리에서 다음 자리로 남은 시간만큼 내려온다.
  const middle = (i) => tops[i] + heights[i] / 2;
  function moveGaze() {
    const done = state.phase === 'done';
    const ratio = state.span > 0 && !state.manual ? Math.max(0, state.timer / state.span) : 1;
    const to = middle(Math.min(state.locked, state.rule.slots - 1));
    const from = state.locked === 0 ? -26 : middle(state.locked - 1);
    const y = done ? to : state.manual ? from + (to - from) * 0.55 : to + (from - to) * ratio;
    gaze.style.transform = `translateY(${y}px)`;
    const target = picked === null ? state.order[state.locked] : picked;
    const at = target === undefined ? y : middle(state.order.indexOf(target));
    eyes.forEach((eye) => {
      eye.remain(done ? 0 : ratio);
      eye.look(130, at - y);
    });
    peekEye.remain(done ? 0 : ratio);
    peekRank.textContent = Math.min(state.locked, state.rule.slots - 1) + 1;
    stage.classList.toggle('away', board.getBoundingClientRect().top + y < ask.getBoundingClientRect().bottom - 8);
    const left = Math.ceil(state.timer);
    if (!state.manual && !state.waiting && left <= 3 && left >= 1 && left !== lastTick) play('tick');
    lastTick = left;
  }

  function react(events) {
    for (const event of events) {
      if (event.type === 'move') {
        play('move');
        live.textContent = t.game.moveSay(question.docs[event.doc].t, state.order.indexOf(event.doc) + 1);
      }
      if (event.type === 'signal') play('signal');
      if (event.type === 'denied') {
        play('denied');
        live.textContent = t.game.denied;
        const button = signalButtons.find((b) => b.dataset.id === event.id);
        button.classList.remove('shake');
        void button.offsetWidth;
        button.classList.add('shake');
      }
      if (event.type === 'lock') {
        const got2 = gradesAt(event.doc, event.index);
        const top = Math.max(...got2);
        play(`grade${top}`);
        eyes.forEach((eye, r) => eye.feel((got2[r] ?? got2[0]) >= 2 ? 'wide' : (got2[r] ?? got2[0]) === 0 ? 'sour' : 'calm'));
        cards[event.doc].node.classList.add(top === 0 ? 'thud' : 'pop');
        live.textContent = t.game.lockSay(event.index + 1, question.docs[event.doc].t, got2.map((g) => t.grades[g]).join(', '));
        if (drag?.doc === event.doc) drop();
      }
      if (event.type === 'shift') {
        play('shift');
        oldQuery.hidden = false;
        queryText.textContent = question.shift.q;
        ask.classList.add('changed');
        live.textContent = t.game.shiftSay(question.shift.q);
      }
      if (event.type === 'done') finish();
    }
  }

  function dispatch(action) {
    if (paused || ended) return;
    const before = state;
    state = step(state, action);
    if (action.type === 'tick' && state.events.length === 0) return;
    if (state === before) return;
    draw();
    react(state.events);
  }

  function pick(d) {
    picked = d;
    draw();
  }

  // 처음 누르면 본문이 열리고, 열린 글을 한 번 더 누르면 다음 자리로 올라간다.
  function tap(d) {
    if (muteClick || paused) return;
    if (picked === d && state.order.indexOf(d) > state.locked) dispatch({ type: 'hoist', doc: d });
    else {
      play('pick');
      pick(d);
    }
  }

  function grab(e, d, grip) {
    muteClick = false;
    const onGrip = grip.contains(e.target);
    if (paused || ended || e.button !== 0 || (e.pointerType !== 'mouse' && !onGrip)) return;
    if (state.order.indexOf(d) < state.locked) return;
    drag = { doc: d, id: e.pointerId, startY: e.clientY, offset: e.clientY - board.getBoundingClientRect().top - tops[state.order.indexOf(d)], live: false };
    cards[d].node.setPointerCapture(e.pointerId);
  }

  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.live && Math.abs(e.clientY - drag.startY) < 6) return;
    const { node } = cards[drag.doc];
    if (!drag.live) {
      drag.live = true;
      node.classList.add('held');
      pick(drag.doc);
    }
    const y = e.clientY - board.getBoundingClientRect().top - drag.offset;
    node.style.setProperty('--drag', `${y}px`);
    const centre = y + heights[state.order.indexOf(drag.doc)] / 2;
    let index = state.locked;
    for (let i = state.locked; i < state.order.length; i++) if (centre > tops[i] - 2) index = i;
    if (index !== state.order.indexOf(drag.doc)) dispatch({ type: 'place', doc: drag.doc, index });
  }

  function drop() {
    if (!drag) return;
    cards[drag.doc].node.classList.remove('held');
    muteClick = drag.live;
    drag = null;
  }

  // 한글 입력 상태에서는 P 자리의 글자가 'ㅔ' 로 들어온다. 로마자가 아니면 자판의 자리로 본다.
  const isPauseKey = (e) => e.key === 'Escape' || (/^[a-z]$/i.test(e.key) ? e.key.toLowerCase() === 'p' : e.code === 'KeyP');

  function onKey(e) {
    if (e.repeat && isPauseKey(e)) return; // 누르고 있으면 멈춤과 이어 하기가 번갈아 걸린다
    if (paused) {
      if (isPauseKey(e)) setPaused(false);
      return;
    }
    if (ended || e.metaKey || e.ctrlKey || e.altKey) return;
    const onButton = document.activeElement?.tagName === 'BUTTON';
    const step1 = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (step1) {
      e.preventDefault();
      if (e.shiftKey && picked !== null) dispatch({ type: 'nudge', doc: picked, delta: step1 });
      else {
        const at = picked === null ? (step1 > 0 ? state.locked - 1 : state.order.length) : state.order.indexOf(picked);
        const to = Math.min(state.order.length - 1, Math.max(0, at + step1));
        play('pick');
        pick(state.order[to]);
        if (document.activeElement !== board) board.focus({ preventScroll: true });
      }
    } else if (e.key === 'Enter' && !onButton && picked !== null) {
      e.preventDefault();
      dispatch({ type: 'hoist', doc: picked });
    } else if (e.key === ' ' && !onButton) {
      e.preventDefault();
      if (!e.repeat) dispatch({ type: 'readNow' });
    } else if (/^[1-4]$/.test(e.key)) {
      const id = item.options.signals[Number(e.key) - 1];
      if (id) dispatch({ type: 'signal', id });
    } else if (isPauseKey(e)) setPaused(true);
  }

  function setPaused(next) {
    if (ended || paused === next) return;
    paused = next;
    pauseBox.hidden = !next;
    for (const part of stage.children) part.inert = next && part !== pauseBox; // 멈춘 동안 초점이 뒤 화면으로 나가지 않게
    stage.classList.toggle('stopped', next);
    drop();
    (next ? pauseBox.querySelector('button') : board).focus({ preventScroll: true });
  }

  function finish() {
    ended = true;
    drop();
    const summary = summarize(state);
    const wait = (ms, fn) => timers.push(setTimeout(fn, ms));
    if (!liar) {
      wait(1200, () => leave(() => onDone(state, summary, null)));
      return;
    }
    wait(800, () => {
      const answer = (id) => {
        const right = id === state.broken;
        const name = t.signals[state.broken].name;
        play(right ? 'win' : 'denied');
        dock.replaceChildren(h('div.accuse', { role: 'status' }, h('p', null, right ? t.result.accuseRight(name) : t.result.accuseWrong(name))));
        board.focus({ preventScroll: true });
        wait(1700, () => leave(() => onDone(state, summary, right)));
      };
      dock.replaceChildren(h('div.accuse', null, h('h2', null, t.result.accuse),
        h('div.suspects', null, SIGNAL_IDS.map((id) => h('button', { type: 'button', onclick: () => answer(id) }, icon(ICONS[id]), t.signals[id].name)))));
      dock.querySelector('button').focus({ preventScroll: true });
      dock.scrollIntoView({ block: 'nearest' });
    });
  }

  const onHide = () => { if (document.hidden && state.phase === 'play' && !state.waiting) setPaused(true); };

  function leave(then) {
    cancelAnimationFrame(frame);
    timers.forEach(clearTimeout);
    [...eyes, peekEye].forEach((e) => e.stop());
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', drop);
    window.removeEventListener('pointercancel', drop);
    document.removeEventListener('visibilitychange', onHide);
    then();
  }

  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    if (!paused && !ended) dispatch({ type: 'tick', dt });
    if (!paused) moveGaze();
    frame = requestAnimationFrame(loop);
  }

  window.addEventListener('keydown', onKey);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', drop);
  window.addEventListener('pointercancel', drop);
  document.addEventListener('visibilitychange', onHide);
  draw();
  board.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  frame = requestAnimationFrame(loop);
}
