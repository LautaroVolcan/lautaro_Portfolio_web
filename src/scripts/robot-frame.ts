// Where the robot photo sits in the hero. Shared by the WebGL hero and the still <img>, so both frame it the same way.
//
// Desktop: the whole head fits under the header with some air, the bust is centred in the space to the right of the
// copy (never under it), and the shoulders fade out just above the bottom of the hero.
// Phones: the head on top, centred, fading out at the neck; the copy goes below it.

export const IMG = { w: 2720, h: 1530 };
export const HEAD = { x: 0.765, y: 0.3 }; // head centre in the photo
const HEAD_SPAN = { x0: 0.61, x1: 0.935 }; // ear to ear in the photo
const SCALE = 1.22; // how much larger than the 'whole bust fits' size
const HEAD_TOP = 0.03; // top of the head in the photo
const HEADER_H = 72;

export type Cover = { s: number; x: number; y: number; bottom: number; maxY: number; mobile: boolean };

export function computeCover(section: HTMLElement): Cover {
  const r = section.getBoundingClientRect();
  const W = r.width, H = r.height;
  const copy = section.querySelector('.hero__copy')?.getBoundingClientRect();

  if (W >= 900) {
    const copyRight = copy ? copy.right - r.left : W * 0.45;
    const top = HEADER_H + 36;                                // top of the head, with air under the header
    // base fit (whole bust in the hero), then a bit larger so the shoulders run out of the frame
    // and it reads as a figure, not a bust on a plinth
    let s = ((H - 20 - top) / ((1 - HEAD_TOP) * IMG.h)) * SCALE;
    const free = W - copyRight - 40;
    s = Math.min(s, free / ((HEAD_SPAN.x1 - HEAD_SPAN.x0 + 0.12) * IMG.w)); // the head (plus some air) never under the copy
    const iw = IMG.w * s;
    const cx = Math.max(copyRight + 40 + (HEAD.x - HEAD_SPAN.x0 + 0.06) * iw, (copyRight + W) / 2 + W * 0.03);
    // the right shoulder runs off the photo's edge: keep that edge off-screen so it never shows as a cut
    const x = Math.max(cx - HEAD.x * iw, W + 24 - iw);
    const y = top - HEAD_TOP * IMG.h * s;
    // fade out at the bottom of the hero, or at the bottom of the photo if the hero is taller than it
    return { s, x, y, bottom: Math.min(H, y + IMG.h * s), maxY: H, mobile: false };
  }

  // phones: head and shoulders fill the band above the copy, centred; they fade out behind the greeting
  const copyTop = copy ? copy.top - r.top : H * 0.55;
  const headTop = HEADER_H + 10;
  let s = (copyTop + 30 - headTop) / (0.87 * IMG.h);
  s = Math.min(s, (W * 0.84) / ((HEAD_SPAN.x1 - HEAD_SPAN.x0) * IMG.w));
  const y = headTop - HEAD_TOP * IMG.h * s;
  return {
    s, x: W * 0.5 - HEAD.x * IMG.w * s, y,
    bottom: Math.min(y + IMG.h * s, copyTop + 40), maxY: copyTop - 8, mobile: true,
  };
}

/** Put the still <img> exactly where the WebGL hero draws the robot. */
export function placeStill(section: HTMLElement) {
  const img = section.querySelector<HTMLImageElement>('.hero__still');
  if (!img) return;
  const c = computeCover(section);
  img.style.width = `${IMG.w * c.s}px`;
  img.style.left = `${c.x}px`;
  img.style.top = `${c.y}px`;
  // fade the bottom like the canvas does (160 px ending at c.bottom)
  img.style.setProperty('--fade-end', `${c.bottom - c.y}px`);
  img.classList.add('is-placed');
}
