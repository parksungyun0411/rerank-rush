// 완주 스크립트가 쓰는 두 가지 점검 도구. 자판으로 누른 뒤에 초점이 남는지, 저장소가 말을 듣지 않아도 되는지 볼 때 쓴다.

/** ready 로 만든 화면에서 누를 수 있는 것을 하나씩 key 로 눌러 보고, 그 뒤 초점을 잃은 것을 모은다. */
export async function pressEach(page, ready, settle, key = 'Enter') {
  const lost = [];
  let tried = 0;
  for (; ; tried += 1) {
    await ready();
    const name = await page.evaluate((at) => {
      const node = [...document.querySelectorAll('a[href^="#"], button:not(:disabled), summary, textarea, [tabindex="0"]')].filter((n) => n.checkVisibility() && !n.closest('[inert]'))[at];
      node?.focus();
      return node && (node.getAttribute('aria-label') ?? node.textContent).trim().slice(0, 30);
    }, tried);
    if (name === undefined) return { tried, lost };
    await page.keyboard.press(key);
    await settle();
    const gone = await page.evaluate(() => {
      const node = document.activeElement;
      return !node || node === document.body || node.disabled || !node.checkVisibility();
    });
    if (gone) lost.push(`${name} (${key})`);
  }
}

/** 저장소에 손대면 바로 예외가 나는 브라우저. */
export function blocked() {
  Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('막힘', 'SecurityError'); } });
}

/** 읽기는 되고 쓰기만 실패하는, 공간이 꽉 찬 저장소. window.full 을 끄면 다시 써진다. */
export function full() {
  window.full = true;
  const { setItem } = Storage.prototype;
  Storage.prototype.setItem = function (...args) {
    if (window.full) throw new DOMException('꽉 참', 'QuotaExceededError');
    setItem.apply(this, args);
  };
}
