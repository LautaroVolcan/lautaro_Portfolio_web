// Text that decodes: when an element with [data-decode] comes into view, its letters start as
// random glyphs and settle into the real text from left to right, like the read-outs on the robot's visors.
// Screen readers get the real text from the start (the scrambled copy is aria-hidden).

const GLYPHS = '#%&*+=<>/\\|{}[]?!$@0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function initDecode() {
  const els = Array.from(document.querySelectorAll<HTMLElement>('[data-decode]'));
  if (!els.length) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;

  const run = (el: HTMLElement) => {
    const text = el.textContent ?? '';
    if (!text.trim()) return;
    const duration = Math.min(1100, 260 + text.length * 32);
    const delay = Number(el.dataset.decodeDelay || 0);
    // lock the box so the scramble can't reflow the layout
    const { width, height } = el.getBoundingClientRect();
    const display = getComputedStyle(el).display;
    if (display === 'inline') el.style.display = 'inline-block';
    el.style.minWidth = `${width}px`;
    el.style.minHeight = `${height}px`;

    const real = document.createElement('span');
    real.className = 'sr-only';
    real.textContent = text;
    const fake = document.createElement('span');
    fake.setAttribute('aria-hidden', 'true');
    fake.className = 'decoding';
    el.replaceChildren(real, fake);

    const order = Array.from(text, (_, i) => i / Math.max(1, text.length - 1) * 0.75 + Math.random() * 0.25);
    let start = 0;
    let lastSwap = 0;
    let scramble = Array.from(text, () => GLYPHS[(Math.random() * GLYPHS.length) | 0]);
    const tick = (now: number) => {
      if (!start) start = now + delay;
      const p = (now - start) / duration;
      if (now - lastSwap > 50) {
        scramble = scramble.map(() => GLYPHS[(Math.random() * GLYPHS.length) | 0]);
        lastSwap = now;
      }
      if (p >= 1) {
        el.textContent = text;
        el.style.minWidth = el.style.minHeight = '';
        if (display === 'inline') el.style.display = '';
        return;
      }
      let html = '';
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === ' ' || p >= order[i]) html += ch === '<' ? '&lt;' : ch === '&' ? '&amp;' : ch;
        else html += `<i>${scramble[i].replace('<', '&lt;').replace('>', '&gt;').replace('&', '&amp;')}</i>`;
      }
      fake.innerHTML = html;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      run(e.target as HTMLElement);
    }),
    { rootMargin: '0px 0px -10% 0px' },
  );
  els.forEach((el) => io.observe(el));
}
