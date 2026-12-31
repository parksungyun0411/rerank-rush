// 실제 브라우저로 처음부터 끝까지 플레이해 보는 점검. 화면의 단추, 카드, 자판만 써서 조작한다.
// playwright-core 는 저장소에 넣지 않는다. 임시 폴더에 설치하고 그 경로를 넘긴다.
//   mkdir -p /tmp/pw && cd /tmp/pw && npm i playwright-core && npx playwright-core install chromium
//   PLAYWRIGHT=/tmp/pw node tools/playthrough.mjs [--shots]
// BROWSER=webkit 또는 firefox 를 주면 그 브라우저로 같은 점검을 한다. 복사한 글의 내용 비교만 Chromium 에서 한다.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { serve } from './serve.mjs';
import { pressEach, blocked, full } from './checks.mjs';
import { PACKS, allQuestions } from '../src/content/index.js';
import { bestOrder } from '../src/engine/metrics.js';
import { gradesOf, ruleOf } from '../src/engine/round.js';
import { CHAPTERS } from '../src/engine/session.js';
import { PROFILE_KEY, TRAPS } from '../src/engine/profile.js';
import { TEXT } from '../src/ui/i18n.js';

const kind = process.env.BROWSER ?? 'chromium';
const main = kind === 'chromium';
const playwright = createRequire(join(process.env.PLAYWRIGHT ?? process.cwd(), 'x.js'))('playwright-core');
const DOCS = fileURLToPath(new URL('../docs/', import.meta.url));
const shots = process.argv.includes('--shots');
const PORT = 4397 + ['chromium', 'webkit', 'firefox'].indexOf(kind);
const URL_ = `http://127.0.0.1:${PORT}/rerank-rush/`;
const server = await serve(PORT);
const browser = await playwright[kind].launch();
const problems = [];

async function open(options, init) {
  const context = await browser.newContext({ locale: 'ko-KR', ...(main && { permissions: ['clipboard-read', 'clipboard-write'] }), ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  if (init) await page.addInitScript(init);
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('requestfailed', (r) => problems.push(`요청 실패 ${r.url()}`));
  page.on('request', (r) => { if (!r.url().startsWith(URL_)) problems.push(`바깥 요청 ${r.url()}`); });
  await page.goto(URL_);
  return page;
}

async function shot(page, name) {
  if (shots) await page.screenshot({ path: join(DOCS, `${name}.png`) });
}

async function noOverflow(page, where) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(extra <= 0, `${where}: 가로로 ${extra}px 넘침`);
  const cut = await page.locator('button, .chips, .where, .stamp').evaluateAll((nodes) => nodes.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
  assert.deepEqual(cut, [], `${where}: 잘린 글자`);
  const clamped = await page.locator('.card:not(.locked) .title').evaluateAll((nodes) => nodes.filter((e) => e.scrollHeight > e.clientHeight + 2).map((e) => e.textContent));
  assert.deepEqual(clamped, [], `${where}: 잘린 제목`);
}

async function question(page, pack) {
  const q = await page.textContent('.query');
  return allQuestions(pack).find((x) => x.q === q);
}

// 정답 순서를 화면 조작으로 만든다. how: 'touch' 는 눌러서 고르고 단추로 올리기, 'keys' 는 자판만
async function playRound(page, pack, how, { lazy = false, onStart } = {}) {
  await page.waitForSelector('.board');
  const q = await question(page, pack);
  const slots = await page.locator('.slot small').count();
  const target = bestOrder(ruleOf(q, slots), gradesOf(q)).order;
  if (onStart) await onStart(q);
  for (const doc of lazy ? target.map(() => null) : target) {
    if (how === 'keys') {
      if (doc !== null) {
        const at = async (sel) => Number(await page.getAttribute(sel, 'aria-posinset'));
        const goal = await at(`#doc-${doc}`);
        for (let guard = 0; guard < 12; guard++) {
          const now = (await page.locator('.card.picked').count()) ? await at('.card.picked') : 0;
          if (now === goal) break;
          await page.keyboard.press(now < goal ? 'ArrowDown' : 'ArrowUp');
        }
        await page.keyboard.press('Enter');
      }
      await page.keyboard.press('Space');
    } else {
      if (doc !== null) {
        await page.tap(`#doc-${doc} .face`);
        if (await page.locator('.moves .main').isEnabled()) await page.tap('.moves .main');
      }
      await page.tap('.moves .read');
    }
  }
  await page.waitForSelector('.accuse button, .result', { timeout: 5000 });
  if (await page.locator('.accuse button').count()) await page.locator('.accuse button').first().click();
  await page.waitForSelector('.result');
  return Number(await page.textContent('.score b'));
}

async function playSession(page, pack, how, options = {}) {
  const scores = [];
  for (;;) {
    scores.push(await playRound(page, pack, how, { ...options, onStart: scores.length === 0 ? options.onStart : undefined }));
    if (options.each) await options.each(page, scores.length);
    await page.locator('.go button').click();
    await page.waitForSelector('.board, .reveal, .end');
    if (await page.locator('.reveal').count()) {
      if (options.onReveal) await options.onReveal(page);
      await page.locator('.reveal button.main').click();
      await page.waitForSelector('.end');
    }
    if (await page.locator('.end').count()) return scores;
  }
}

async function campaign(page, pack, how) {
  const t = TEXT[pack.lang];
  let rounds = 0;
  await page.locator('.entry').first().click();
  for (const [i, c] of CHAPTERS.entries()) {
    if (i > 0) {
      await page.waitForSelector('.intro');
      await noOverflow(page, `${c.id} 안내`);
      await page.locator('.intro button.main').click();
    }
    const scores = await playSession(page, pack, how, {
      onStart: async () => {
        await noOverflow(page, `${c.id} 판`);
        if (!shots || how !== 'touch') return;
        if (c.id === 'first') await shot(page, 'play-first');
        if (c.id === 'homonyms') {
          await page.locator('.signal').nth(2).click();
          await page.locator('.board .card').nth(1).click();
          await page.waitForTimeout(9000);
          await shot(page, 'play-signals');
        }
        if (c.id === 'duos') {
          await page.waitForTimeout(5000);
          await shot(page, 'play-duo');
        }
      },
      each: async (p, n) => {
        await noOverflow(p, `${c.id} 결과`);
        if (how === 'touch' && c.id === 'stuffing' && n === 1) await shot(p, 'result');
      },
      onReveal: async (p) => { await noOverflow(p, '이름 공개'); if (how === 'touch') await shot(p, 'reveal'); },
    });
    rounds += scores.length;
    assert.ok(scores.every((x) => x === 1), `${c.id} ${scores}`);
    assert.equal(await page.locator('.end .stars i.on').count(), 3, c.id);
    assert.equal(await page.locator('.facts dd').last().textContent(), t.end.none, `${c.id} 만점인데 걸린 함정`);
    // 이름은 세 번째 근무 끝에 알려 준다. 그 전의 복사 글에는 나오지 않아야 한다
    if (i < 3) assert.equal((await page.locator('textarea').inputValue()).includes('nDCG'), i === 2, `${c.id} 복사 글`);
    if (i < CHAPTERS.length - 1) await page.locator('.end button.main').click();
  }
  assert.ok((await page.textContent('.end')).includes(t.end.allDone));
  return rounds;
}

async function notesFull(page, lang) {
  assert.ok((await page.locator('.entry').nth(3).textContent()).includes(TEXT[lang].menu.notesSub(TRAPS.length, TRAPS.length)), `${lang} 도감`);
}

const log = (name, detail = '') => console.log(`통과  ${name}${detail ? `  ${detail}` : ''}`);
try {
  // 1. 320px 터치 화면, 한국어, 처음부터 마지막 근무까지
  const phone = await open({ viewport: { width: 320, height: 568 }, hasTouch: true, ...(kind !== 'firefox' && { isMobile: true }), deviceScaleFactor: 2 });
  await noOverflow(phone, '첫 화면');
  log(`${kind} ${browser.version()}, 320px 터치로 한국어 전체 근무`, `${await campaign(phone, PACKS.ko, 'touch')}판 모두 1.00`);

  await others(phone);
  await focusAndTabs();
  await pressAll();
  await storages();
  await verdicts();
  await heldKeys();
  assert.deepEqual(problems, []);
  log('콘솔 오류와 경고 0, 바깥 요청 0');
} catch (error) {
  console.error('실패', error.message, problems);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}

async function others(phone) {
  // 2. 저장이 남아 있는지, 오늘의 질의, 결과 복사
  await phone.reload();
  assert.equal(await phone.locator('.shifts .stars i.on').count(), CHAPTERS.length * 3);
  await notesFull(phone, 'ko');
  await phone.locator('.entry').nth(1).click();
  await playSession(phone, PACKS.ko, 'touch');
  await phone.locator('.choices button', { hasText: TEXT.ko.copy }).click();
  await phone.waitForFunction((done) => document.querySelector('.copy-note').textContent === done || !document.querySelector('textarea').hidden, TEXT.ko.copied);
  const copied = main ? await phone.evaluate(() => navigator.clipboard.readText()) : await phone.locator('textarea').inputValue();
  assert.match(copied, /오늘의 질의 \d{4}-\d\d-\d\d[\s\S]*\n평균 점수 1\.00[\s\S]*rerank-rush\/$/);
  log('새로 고침 뒤 기록 유지, 오늘의 질의, 결과 복사');

  // 3. 야간 근무: 잘하다가 세 번 놓치면 끝난다
  await phone.locator('.back').click();
  await phone.locator('.entry').nth(2).click();
  for (let i = 0; i < 6; i++) {
    await playRound(phone, PACKS.ko, 'touch');
    await phone.locator('.go button').click();
  }
  const lost = await playSession(phone, PACKS.ko, 'touch', { lazy: true });
  assert.ok(lost.length >= 3);
  log('야간 근무', `${6 + lost.length}질의, ${await phone.textContent('.big b')}점`);

  // 4. 도감과 설정
  await phone.locator('.back').click();
  await phone.locator('.entry').nth(3).click();
  await noOverflow(phone, '도감');
  await phone.locator('.bench-slots button').first().click();
  await phone.locator('.bench button', { hasText: TEXT.ko.notes.labSort }).click();
  assert.match(await phone.textContent('.bench .formula'), /= 1\.00/);
  await phone.locator('.back').click();
  await phone.locator('.entry').nth(4).click();
  await noOverflow(phone, '설정');
  await phone.locator('button', { hasText: TEXT.ko.settings.paces.manual }).click();
  await phone.locator('.back').click();
  await phone.locator('.shifts button').first().click();
  await phone.waitForTimeout(1500);
  await phone.tap('.moves .read');
  assert.equal(await phone.locator('.card.locked').count(), 1);
  await phone.waitForTimeout(9500);
  assert.equal(await phone.locator('.card.locked').count(), 1, '직접 넘기기인데 시간이 흘렀다');
  log('도감 실험대, 설정, 직접 넘기기');

  // 320px 에서 기록을 심어 모든 근무를 열고, 살 수 있는 신호를 다 켠 채로 잘림을 본다
  const seeded = (page, lang) => page.evaluate(([key, l, ids]) => localStorage.setItem(key, JSON.stringify({ lang: l, stars: { [l]: Object.fromEntries(ids.map((id) => [id, 1])) }, metNdcg: true })), [PROFILE_KEY, lang, CHAPTERS.map((c) => c.id)]);
  for (const lang of ['ko', 'en']) {
    await seeded(phone, lang);
    for (const [i, c] of CHAPTERS.entries()) {
      await phone.reload();
      await phone.locator('.shifts button').nth(i).click();
      if (i > 0) {
        await noOverflow(phone, `${lang} ${c.id} 안내`);
        await phone.locator('.intro button.main').click();
      }
      for (const button of await phone.locator('.signal').all()) await button.click();
      await noOverflow(phone, `${lang} ${c.id} 판`);
    }
  }
  log('320px 에서 신호를 켠 채로 잘린 글자 없음, 한국어와 영어');

  // 작은 휴대전화에서 목록을 내려도 남은 시간과 다음 자리가 보이는지
  const small = await open({ viewport: { width: 360, height: 640 }, hasTouch: true });
  await seeded(small, 'ko');
  await small.reload();
  await small.locator('.shifts button').nth(3).click();
  await small.locator('.intro button.main').click();
  await small.waitForTimeout(300);
  const dockTop = (await small.locator('.dock').boundingBox()).y;
  const boxes = await Promise.all((await small.locator('.board .card').all()).map((c) => c.boundingBox()));
  const seen = boxes.filter((b) => b.y + b.height <= dockTop + 1).length;
  assert.ok(seen >= 6, `카드 ${seen}장만 보인다`);
  assert.ok(!(await small.locator('.peek').isVisible()));
  for (const button of await small.locator('.signal').all()) await button.click();
  await small.waitForFunction(() => { // 신호를 켜면 카드가 늘어나는 동안 끝 위치가 바뀌므로 볼 때마다 끝까지 내린다
    window.scrollTo(0, document.body.scrollHeight);
    return getComputedStyle(document.querySelector('.peek')).display !== 'none';
  });
  assert.equal(await small.textContent('.peek b'), '1');
  log('360x640 에서 보이는 카드', `${seen}/${boxes.length}장, 목록을 내리면 작은 눈`);

  // 5. 데스크톱, 영어, 자판만으로 전체 근무
  const desk = await open({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
  assert.equal(await desk.textContent('h1'), TEXT.en.title);
  await shot(desk, 'menu-en');
  log('데스크톱 자판으로 영어 전체 근무', `${await campaign(desk, PACKS.en, 'keys')}판 모두 1.00`);
  await desk.reload();
  await notesFull(desk, 'en');
  log('근무만 마쳐도 도감 6/6, 한국어와 영어');

  // 6. 시간에 맡기기: 시선이 제때 읽고, 끌어 옮기기와 멈춤이 되는지
  const mouse = await open({ viewport: { width: 1100, height: 760 }, reducedMotion: 'reduce' });
  await mouse.locator('.entry').first().click();
  await mouse.waitForTimeout(1200);
  assert.equal(await mouse.locator('.card.locked').count(), 0);
  const [from, to] = [mouse.locator('.card[aria-posinset="4"]'), mouse.locator('.card[aria-posinset="1"]')];
  const id = await from.getAttribute('id');
  const [a, b] = [await from.boundingBox(), await to.boundingBox()];
  await mouse.mouse.move(a.x + 60, a.y + 20);
  await mouse.mouse.down();
  await mouse.mouse.move(b.x + 60, b.y + 10, { steps: 12 });
  await mouse.mouse.up();
  assert.equal(await mouse.getAttribute(`#${id}`, 'aria-posinset'), '1');
  await mouse.keyboard.press('p');
  await mouse.waitForTimeout(1500);
  assert.ok(await mouse.locator('.veil').isVisible());
  // 멈춘 동안 Tab 이 뒤 화면으로 빠지지 않는지. 사파리는 기본 설정에서 Option 을 눌러야 단추로 간다
  const tab = kind === 'webkit' ? 'Alt+Tab' : 'Tab';
  const reached = new Set();
  for (const key of [...Array(8).fill(tab), ...Array(8).fill(`Shift+${tab}`)]) {
    await mouse.keyboard.press(key);
    reached.add(await mouse.evaluate(() => (document.activeElement.closest('.veil') ? document.activeElement.textContent : document.activeElement === document.body ? '' : `뒤 화면 ${document.activeElement.className}`)));
  }
  assert.deepEqual([...reached].filter((x) => x.startsWith('뒤 화면')), []);
  for (const name of ['resume', 'restart', 'quit']) assert.ok(reached.has(TEXT.ko.game[name]), `멈춤 창의 ${name} 단추에 닿지 못함`);
  await mouse.keyboard.press('p');
  assert.equal(await mouse.evaluate(() => document.activeElement.id), 'board');
  const began = Date.now();
  await mouse.waitForSelector('.result', { timeout: 60000 });
  const seconds = (Date.now() - began) / 1000;
  assert.ok(seconds > 33 && seconds < 42, `${seconds}초`);
  log('끌어 옮기기, 멈춤과 그때의 초점, 시간에 맡긴 첫 판', `${seconds.toFixed(1)}초`);
}

// 7. 한글 입력 상태의 P, 설정을 바꾼 뒤의 초점, 탭 두 개를 번갈아 쓰기
async function focusAndTabs() {
  const page = await open({ viewport: { width: 1100, height: 760 }, reducedMotion: 'reduce' });
  const focused = () => page.evaluate(() => document.activeElement.textContent);
  const { settings } = TEXT.ko;
  const press = async (target, name) => {
    await target.locator('.settings button', { hasText: name }).focus();
    await target.keyboard.press('Enter');
  };
  await page.locator('.entry').nth(4).click();
  for (const name of [settings.off, settings.on, settings.paces.manual, settings.paces.normal, 'English', '한국어']) {
    await press(page, name);
    assert.equal(await focused(), name, '설정을 바꾼 뒤 초점을 잃음');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-pressed')), 'true');
  }
  await page.locator('.back').click();
  for (const name of ['English', '한국어']) {
    await page.locator('.menu button', { hasText: name }).focus();
    await page.keyboard.press('Enter');
    assert.ok(['English', '한국어'].includes(await focused()), '첫 화면에서 언어를 바꾼 뒤 초점을 잃음');
  }
  // 입력기를 켤 수는 없으니, 한글 입력 상태에서 브라우저가 넘기는 것과 같은 이벤트를 만들어 보낸다
  await page.locator('.entry').first().click();
  await page.waitForSelector('.board');
  const korean = () => page.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ㅔ', code: 'KeyP', bubbles: true, cancelable: true })));
  await korean();
  assert.ok(await page.locator('.veil').isVisible(), '한글 입력 상태에서 P 로 멈추지 않음');
  await korean();
  assert.ok(!(await page.locator('.veil').isVisible()), '한글 입력 상태에서 P 로 이어지지 않음');
  log('한글 입력 상태의 P, 설정과 언어를 바꾼 뒤의 초점');

  // 근무 도중에 다른 탭에서 설정을 바꿔도 그 근무는 하던 대로 끝나고, 두 탭의 기록과 설정이 모두 남는다
  await page.reload();
  const other = await page.context().newPage();
  await other.goto(URL_);
  const stored = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), PROFILE_KEY);
  await page.locator('.entry').first().click();
  await playSession(page, PACKS.ko, 'keys', {
    async onStart() {
      await other.locator('.entry').nth(4).click();
      for (const name of [settings.off, settings.paces.manual, 'English']) await press(other, name);
      await other.locator('.back').click();
    },
  });
  const [first] = CHAPTERS;
  assert.ok((await page.textContent('.end')).includes(TEXT.ko.chapters[first.id].name), '근무 도중에 말이 바뀜');
  const { lang, sound, pace, stars, untimed } = await stored();
  assert.deepEqual({ lang, sound, pace, ko: Object.keys(stars.ko), en: Object.keys(stars.en), untimed: untimed.ko }, { lang: 'en', sound: false, pace: 'manual', ko: [first.id], en: [], untimed: {} });
  await page.locator('.back').click();
  assert.equal(await page.textContent('h1'), TEXT.en.title);
  await page.locator('.menu button', { hasText: '한국어' }).click();
  await other.waitForFunction((title) => document.querySelector('h1').textContent === title, TEXT.ko.title);
  assert.ok(await other.locator('.shifts button').nth(1).isEnabled(), '다른 탭에서 연 근무가 잠겨 있음');
  // 한 탭에서 지운 기록을 다른 탭이 되살리지 않는다
  await other.locator('.entry').nth(4).click();
  await other.locator('button', { hasText: settings.reset }).click();
  await other.locator('button', { hasText: settings.resetYes }).click();
  await page.locator('.entry').nth(4).click();
  await press(page, settings.off);
  assert.deepEqual((await stored()).stars, { ko: {}, en: {} });
  log('탭 두 개의 기록과 설정');
}

function seed(page, saved) {
  return page.evaluate(([key, text]) => { window.full = false; localStorage.setItem(key, text); }, [PROFILE_KEY, typeof saved === 'string' ? saved : JSON.stringify(saved)]);
}

// 8. 누를 수 있는 것을 모두 자판으로 눌러 보고, 그때마다 초점이 남는지
async function pressAll() {
  const page = await open({ viewport: { width: 1100, height: 760 }, reducedMotion: 'reduce' });
  const settle = () => page.waitForTimeout(60);
  const { settings } = TEXT.ko;
  const saves = { stars: { ko: Object.fromEntries(CHAPTERS.map((c) => [c.id, 1])) }, traps: Object.fromEntries(TRAPS.map((id) => [id, { hit: 1, dodged: 1 }])), metNdcg: true };
  const screen = (then = async () => {}, saved = saves) => async () => {
    await seed(page, { lang: 'ko', sound: false, pace: 'manual', ...saved });
    await page.reload();
    await page.waitForSelector('.menu');
    await then();
  };
  const entry = (i) => page.locator('.entry').nth(i).click();
  const chapter = (id) => async () => {
    const i = CHAPTERS.findIndex((c) => c.id === id);
    await page.locator('.shifts button').nth(i).click();
    if (i > 0) await page.locator('.intro button.main').click();
    await page.waitForSelector('.board');
  };
  const read = async (left) => { // 읽을 자리를 left 개만 남긴다
    for (let n = await page.locator('.slot small').count(); n > left; n--) await page.keyboard.press('Space');
  };
  const picked = async () => {
    await chapter('homonyms')();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
  };
  const nearEnd = async () => {
    await picked();
    await read(1);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
  };
  const result = async () => {
    await chapter('first')();
    await read(0);
    await page.waitForSelector('.result');
  };
  const done = (id) => async () => {
    await chapter(id)();
    for (;;) {
      await read(0);
      await page.locator('.go button').click();
      await page.waitForSelector('.board, .reveal, .end');
      if (!(await page.locator('.board').count())) return;
    }
  };
  const screens = {
    '처음 온 첫 화면': screen(undefined, {}),
    '다 연 첫 화면': screen(),
    설정: screen(() => entry(4)),
    '기록을 지울지 묻는 설정': screen(async () => {
      await entry(4);
      await page.locator('button', { hasText: settings.reset }).click();
    }),
    도감: screen(() => entry(3)),
    '근무 안내': screen(() => page.locator('.shifts button').nth(3).click()),
    '판의 처음': screen(chapter('homonyms')),
    '글을 고른 판': screen(picked),
    '한 자리 남은 판': screen(nearEnd),
    '멈춘 판': screen(async () => {
      await picked();
      await page.keyboard.press('p');
    }),
    '고장 난 신호를 고르는 판': screen(async () => {
      await chapter('liars')();
      await read(0);
      await page.waitForSelector('.suspects');
    }),
    '판 결과': screen(result),
    '이름 공개': screen(done('staleness'), { ...saves, metNdcg: false }),
    '근무 끝': screen(done('first')),
  };
  let tried = 0;
  const lost = [];
  for (const [name, ready] of Object.entries(screens)) {
    for (const key of /글을 고른|한 자리/.test(name) ? ['Enter', 'Space', 'ArrowDown', '1', 'p'] : ['Enter']) {
      const found = await pressEach(page, ready, settle, key);
      assert.ok(found.tried > 0, `${name}: 누를 것이 없다`);
      tried += found.tried;
      if (found.lost.length) lost.push(`${name}: ${found.lost.join(', ')}`);
    }
  }
  assert.deepEqual(lost, [], '누른 뒤 초점을 잃음');
  log(`화면 ${Object.keys(screens).length}가지에서 누를 수 있는 것을 자판으로 누른 뒤의 초점`, `${tried}번`);
}

// 9. 저장소가 막히거나 꽉 차거나 망가져도 이번 방문의 기록과 설정은 남는지
async function storages() {
  const { settings } = TEXT.ko;
  const size = { viewport: { width: 1100, height: 760 }, reducedMotion: 'reduce' };
  const [first, second] = CHAPTERS;
  const stored = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), PROFILE_KEY);
  const starred = async (page) => page.locator('.shifts .stars[aria-label]').evaluateAll((all) => all.filter((n) => n.querySelector('i.on')).length);
  const home = async (page) => { await page.locator('.back').click(); await page.waitForSelector('.menu'); };
  const setting = async (page, ...names) => {
    await page.locator('.entry').nth(4).click();
    for (const name of names) await page.locator('.settings button', { hasText: name }).first().click();
    if (await page.locator('.settings').count()) await home(page);
  };
  const erase = (page) => setting(page, settings.reset, settings.resetYes);
  const pressed = async (page) => {
    await page.locator('.entry').nth(4).click();
    const names = await page.locator('.settings [aria-pressed=true]').allTextContents();
    await home(page);
    return names;
  };
  const work = async (page, i) => {
    await page.locator('.shifts button').nth(i).click();
    if (i > 0) await page.locator('.intro button.main').click();
    await playSession(page, PACKS.ko, 'keys');
  };
  const told = async (page) => (await page.locator('#unsaved').allTextContents()).join('') !== '';
  const old = { lang: 'ko', sound: true, pace: 'normal', stars: { ko: { [first.id]: 0.75 }, en: {} } };
  const chosen = [settings.off, settings.paces.manual, '한국어'];

  // 소리를 끄고 직접 넘기기로 바꾼 뒤 두 근무를 잇달아 마치고, 모두 그대로인지
  async function visit(page) {
    await setting(page, settings.off, settings.paces.manual);
    assert.deepEqual(await pressed(page), chosen, '고른 설정이 되돌아감');
    await work(page, 0);
    assert.equal(await page.locator('.end .stars i.on').count(), 3);
    await page.locator('.end button.main', { hasText: TEXT.ko.end.next }).click();
    await page.locator('.intro button.main').click();
    await playSession(page, PACKS.ko, 'keys');
    await home(page);
    assert.equal(await starred(page), 2, '받은 별이 사라짐');
    assert.ok(await page.locator('.shifts button').nth(2).isEnabled(), '다음 근무가 열리지 않음');
    assert.deepEqual(await pressed(page), chosen, '근무 뒤에 설정이 되돌아감');
  }
  const rows = {
    async '저장소가 막힘'() {
      const page = await open(size, blocked);
      await visit(page);
      assert.ok(await told(page), '저장하지 못한다는 안내가 없음');
      await erase(page);
      assert.equal(await starred(page), 0);
    },
    async '처음 왔는데 꽉 참'() {
      const page = await open(size, full);
      await visit(page);
      assert.ok(await told(page), '저장하지 못한다는 안내가 없음');
    },
    async '예전 기록이 있고 꽉 참, 뒤에 공간이 남'() {
      const page = await open(size, full);
      await seed(page, old);
      await page.reload();
      await visit(page);
      assert.ok(await told(page), '저장하지 못한다는 안내가 없음');
      assert.deepEqual(await stored(page), old);
      await page.evaluate(() => { window.full = false; });
      await setting(page, settings.paces.hasty);
      assert.ok(!(await told(page)), '저장됐는데 안내가 남음');
      const { sound, pace, stars } = await stored(page);
      assert.deepEqual({ sound, pace, stars: stars.ko }, { sound: false, pace: 'hasty', stars: { [first.id]: 1, [second.id]: 1 } });
    },
    async '예전 기록이 있고 꽉 찼을 때 기록 지우기'() {
      const page = await open(size, full);
      await seed(page, old);
      await page.reload();
      await erase(page);
      assert.equal(await starred(page), 0);
      assert.ok(await told(page), '저장하지 못한다는 안내가 없음');
      await setting(page, settings.off);
      assert.equal(await starred(page), 0, '지운 기록이 되살아남');
      await page.evaluate(() => { window.full = false; });
      await setting(page, settings.paces.manual);
      const { sound, stars } = await stored(page);
      assert.deepEqual({ sound, stars: stars.ko }, { sound: false, stars: {} });
    },
    async '망가진 값'() {
      const page = await open(size);
      const odd = '{"lang":"fr","sound":"x","pace":1,"stars":[1],"untimed":3,"night":"x","daily":[],"traps":7,"caught":"x"}';
      for (const text of [odd, '', '{', '[]', 'null', '"글"']) {
        await seed(page, text);
        await page.reload();
        assert.equal(await starred(page), 0, text);
        await setting(page, settings.off);
        assert.equal((await stored(page)).sound, false, text);
        // 쓰는 도중에 읽을 수 없게 되어도 이번 방문에 바꾼 것은 남는다
        await seed(page, text === odd ? '' : text);
        await setting(page, settings.paces.manual);
        const { sound, pace } = await stored(page);
        assert.deepEqual({ sound, pace }, { sound: false, pace: 'manual' }, `쓰는 도중 ${text}`);
      }
      assert.ok(!(await told(page)));
    },
    async '첫 배포 때의 형식'() {
      const page = await open(size);
      await seed(page, { ...old, traps: { bait: { hit: 4, dodged: 1 } }, daily: {} });
      await page.reload();
      assert.equal(await starred(page), 1);
      await setting(page, settings.paces.manual);
      await work(page, 1);
      const { stars, traps } = await stored(page);
      assert.deepEqual([stars.ko, traps.bait.hit], [{ [first.id]: 0.75, [second.id]: 1 }, 4]);
    },
    async '탭 두 개, 한쪽만 꽉 참, 기록 지우기'() {
      const page = await open(size, full);
      const other = await page.context().newPage();
      await other.goto(URL_);
      await setting(page, settings.paces.manual);
      await work(page, 0);
      await home(page);
      await setting(other, settings.off);
      await page.waitForTimeout(200);
      assert.deepEqual([await starred(page), await pressed(page)], [1, chosen], '다른 탭이 저장하자 이 탭의 기록이 사라짐');
      await page.evaluate(() => { window.full = false; });
      await setting(page, settings.off);
      await other.waitForFunction(() => document.querySelectorAll('.shifts .stars i.on').length === 3);
      assert.deepEqual((({ sound, pace }) => ({ sound, pace }))(await stored(page)), { sound: false, pace: 'manual' });
      // 한 탭에서 지운 기록은 꽉 찬 다른 탭이 다시 저장해도 되살아나지 않는다
      await page.evaluate(() => { window.full = true; });
      await setting(page, settings.on);
      await erase(other);
      await page.waitForFunction(() => document.querySelectorAll('.shifts .stars i.on').length === 0);
      await page.evaluate(() => { window.full = false; });
      await setting(page, settings.paces.normal);
      assert.deepEqual((await stored(page)).stars, { ko: {}, en: {} });
    },
  };
  for (const [name, run] of Object.entries(rows)) {
    await run();
    log(`저장: ${name}`);
  }
}

// 10. 끝 화면의 말이 첫 판, 전보다 높은 점수, 같은 점수, 낮은 점수에서 모두 맞는지. 시각을 묶어 두면 같은 질의가 나와 같은 점수가 된다
async function verdicts() {
  const page = await open({ viewport: { width: 1100, height: 760 }, reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date(2027, 0, 4, 12));
  const { end } = TEXT.ko;
  const all = Object.fromEntries(CHAPTERS.map((c) => [c.id, 1]));
  const finish = async (saved, start, lazy = true) => {
    await seed(page, { lang: 'ko', sound: false, pace: 'manual', metNdcg: true, stars: { ko: all }, ...saved });
    await page.reload();
    await start();
    await playSession(page, PACKS.ko, 'keys', { lazy });
    const said = (await page.locator('.end p, .end button').allTextContents()).join('\n');
    return ['nightBest', 'dailyAgain', 'failed', 'allDone', 'next'].filter((key) => new RegExp(key === 'next' ? `^${end.next}$` : end[key].replace(/[()]/g, '.'), 'm').test(said));
  };
  const big = async () => Number(await page.textContent('.end .big b'));
  const entry = (i) => () => page.locator('.entry').nth(i).click();

  const night = (points) => finish(points === undefined ? {} : { night: { ko: { points, rounds: 5, untimed: true } } }, entry(2));
  assert.deepEqual(await night(), ['nightBest'], '야간 근무 첫 판');
  const points = await big();
  for (const [name, old, said] of [['높은', points - 1, ['nightBest']], ['같은', points, []], ['낮은', points + 1, []]]) {
    assert.deepEqual(await night(old), said, `야간 근무 ${name} 점수`);
    assert.equal(await big(), points);
  }

  const daily = (mean) => finish(mean === undefined ? {} : { daily: { 'ko|2027-01-04': { mean, share: '첫 결과' } } }, entry(1));
  const copy = () => page.locator('.end textarea').inputValue();
  assert.deepEqual(await daily(), [], '오늘의 질의 첫 판');
  assert.match(await copy(), /2027-01-04/);
  for (const mean of [0, await big(), 1]) {
    assert.deepEqual(await daily(mean), ['dailyAgain'], `오늘의 질의 다시, 첫 기록 ${mean}`);
    assert.equal(await copy(), '첫 결과', '연습 결과가 첫 기록처럼 복사됨');
  }

  const [first] = CHAPTERS;
  const { [first.id]: _, ...rest } = all;
  const { [CHAPTERS.at(-1).id]: __, ...before } = all;
  const shift = (i) => async () => {
    await page.locator('.shifts button').nth(i).click();
    if (i > 0) await page.locator('.intro button.main').click();
  };
  for (const [name, i, stars, lazy, said] of [
    ['첫 판에 별 없음', 0, {}, true, ['failed']],
    ['첫 판에 만점', 0, {}, false, ['next']],
    ['전보다 높음', 0, { ...rest, [first.id]: 0.75 }, false, ['next']],
    ['전과 같음', 0, all, false, ['next']],
    ['전보다 낮음', 0, all, true, ['next']],
    ['마지막 근무 첫 판에 별 없음', CHAPTERS.length - 1, before, true, []],
    ['마지막 근무 첫 판에 만점', CHAPTERS.length - 1, before, false, ['allDone']],
    ['마지막 근무에서 전보다 낮음', CHAPTERS.length - 1, all, true, []],
  ]) assert.deepEqual((await finish({ stars: { ko: stars } }, shift(i), lazy)), said, name);
  log('끝 화면의 말: 첫 판, 높은 점수, 같은 점수, 낮은 점수');
}

// 11. 키를 누르고 있어 같은 입력이 되풀이돼도 한 번만 먹는지
async function heldKeys() {
  const page = await open({ viewport: { width: 1100, height: 760 }, reducedMotion: 'reduce' });
  await seed(page, { lang: 'ko', sound: false, pace: 'manual', stars: { ko: { [CHAPTERS[0].id]: 1 } } });
  await page.reload();
  const hold = async (key) => {
    for (let n = 0; n < 6; n++) {
      await page.keyboard.down(key);
      await page.waitForTimeout(40);
    }
    await page.keyboard.up(key);
  };
  await page.locator('.shifts button').first().click();
  await page.waitForSelector('.board');
  await page.locator('.moves .read').focus();
  await hold('Enter');
  assert.equal(await page.locator('.card.locked').count(), 1, '"지금 읽기"에서 Enter 를 누르고 있으면 여러 자리가 읽힘');
  await page.locator('.board').focus();
  await hold('Space');
  assert.equal(await page.locator('.card.locked').count(), 2, 'Space 를 누르고 있으면 여러 자리가 읽힘');
  for (const key of ['p', 'Escape']) {
    await hold(key);
    assert.ok(await page.locator('.veil').isVisible(), `${key} 를 누르고 있으면 멈춤이 풀림`);
    await page.keyboard.press(key);
  }
  await page.keyboard.press('Space');
  await page.waitForSelector('.result');
  await page.locator('.go button').focus();
  await hold('Enter');
  await page.waitForSelector('.board');
  assert.equal(await page.locator('.card.locked').count(), 0, '결과 화면에서 누르고 있던 Enter 가 다음 판까지 넘어감');
  await playSession(page, PACKS.ko, 'keys');
  await page.locator('.end button.main').focus();
  await hold('Enter');
  assert.ok(await page.locator('.intro').isVisible(), '끝 화면에서 누르고 있던 Enter 가 근무 안내를 지나침');
  log('Enter, Space, P, Esc 를 누르고 있어도 한 번만 먹음');
}
