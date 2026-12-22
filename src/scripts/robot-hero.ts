// Hero: the chrome robot, front-facing, drawn with WebGL2.
//
//  1. Depth parallax: the photo is re-sampled through its depth map, so the head turns a few degrees with the mouse.
//     A soft specular highlight from the depth normals follows the cursor across the chrome.
//  2. Tracking boxes (2D canvas on top), only on hover: point at the visors, mouth, ears or neck and a box locks
//     onto that part with its ID and coordinates; it lets go a moment after the cursor leaves. Inside an active box
//     the photo stays bright and the rest of the bust dims a little. On touch screens, a tap does the same.
//  3. The bust's edges fray with noise: it condenses on load and comes apart (and dims) as you scroll.
//
// The canvas is transparent around the bust, so the page background (bg-field.ts) shows through.
// Without WebGL2, with "reduce motion" or with data saver, the static <img> in the markup stays and nothing runs.

type Feature = { id: string; box: [number, number, number, number]; depth: number };

// Boxes in the source photo, normalised 0–1 (photo is 2720×1530; the bust sits in the right third).
// depth = depth-map value at the box centre (0–1); used to move each box with the parallax.
const FEATURES: Feature[] = [
  { id: 'VSR_L', box: [0.636, 0.205, 0.76, 0.39], depth: 0.84 },
  { id: 'VSR_R', box: [0.768, 0.205, 0.895, 0.39], depth: 0.84 },
  { id: 'MOUTH', box: [0.715, 0.47, 0.822, 0.548], depth: 0.76 },
  { id: 'EAR_L', box: [0.614, 0.35, 0.66, 0.505], depth: 0.54 },
  { id: 'EAR_R', box: [0.892, 0.35, 0.93, 0.505], depth: 0.59 },
  { id: 'NECK', box: [0.705, 0.62, 0.83, 0.85], depth: 0.46 },
  { id: 'CROWN', box: [0.7, 0.05, 0.86, 0.2], depth: 0.78 },
];

const IMG = { w: 2720, h: 1530 };
const HEAD = { x: 0.765, y: 0.3 }; // head centre in the photo
const BUST = { x0: 0.58, y0: 0.02, x1: 0.97, y1: 0.95 }; // rough bounds of the bust, for the cursor tracker
const PARALLAX = 0.018; // photo-UV shift per unit of depth at full mouse deflection
const LINGER = 650; // ms a box stays after the cursor leaves its part
const MAX_RECTS = 6;

const VS = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
uniform vec2 u_res;        // css px of the hero
uniform float u_dpr;
uniform vec4 u_cover;      // scale, offsetX, offsetY (css px), bottom-fade end (css px)
uniform vec2 u_par;        // parallax, -1..1
uniform float u_time;
uniform float u_dissolve;  // 0 at rest; rises during the intro and on scroll
uniform float u_dim;       // overall brightness (scroll, mobile)
uniform vec3 u_light;      // css px of the light (cursor) + strength
uniform vec4 u_rects[${MAX_RECTS}]; // active tracker boxes, css px (x0, y0, x1, y1)
uniform float u_rectOn[${MAX_RECTS}];
uniform float u_anyBox;    // 0..1: is any box showing
uniform sampler2D u_photo;
uniform sampler2D u_depth; // r: depth (blurred), g: mask, b: wide-blurred mask (distance to the edge)
out vec4 o;

vec2 toImg(vec2 sp) { return (sp - u_cover.yz) / (u_cover.x * vec2(${IMG.w}.0, ${IMG.h}.0)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { return vnoise(p) * 0.6 + vnoise(p * 2.03 + 7.1) * 0.3 + vnoise(p * 4.1 + 3.3) * 0.1; }
vec2 parallaxUV(vec2 uv) {
  float d = texture(u_depth, uv).r;
  vec2 q = uv - u_par * ${PARALLAX} * (d - 0.55);
  d = texture(u_depth, q).r;
  return uv - u_par * ${PARALLAX} * (d - 0.55);
}

void main() {
  vec2 sp = vec2(gl_FragCoord.x, u_res.y * u_dpr - gl_FragCoord.y) / u_dpr;
  vec2 iu = toImg(sp);
  if (iu.x <= 0.0 || iu.x >= 1.0 || iu.y <= 0.0 || iu.y >= 1.0 || texture(u_depth, iu).b < 0.005) { o = vec4(0.0); return; }

  vec2 pu = parallaxUV(iu);
  vec3 dm = texture(u_depth, pu).rgb;
  vec3 ph = texture(u_photo, pu).rgb;

  // normals from the depth map, for a highlight that follows the light
  vec2 tx = 1.0 / vec2(textureSize(u_depth, 0));
  float dx = texture(u_depth, pu + vec2(tx.x * 2.0, 0)).r - texture(u_depth, pu - vec2(tx.x * 2.0, 0)).r;
  float dy = texture(u_depth, pu + vec2(0, tx.y * 2.0)).r - texture(u_depth, pu - vec2(0, tx.y * 2.0)).r;
  vec3 n = normalize(vec3(-dx * 9.0, -dy * 9.0, 1.0));
  vec3 l = normalize(vec3((u_light.xy - sp) / max(u_res.x, u_res.y) * 2.2, 0.55));
  float spec = pow(max(dot(reflect(-l, n), vec3(0, 0, 1)), 0.0), 18.0);
  float lum = dot(ph, vec3(0.299, 0.587, 0.114));
  ph += vec3(1.0, 0.92, 0.88) * spec * (0.12 + 0.5 * lum) * u_light.z * dm.g;

  // focus: brighter inside a box, the rest of the bust a little dimmer (only while a box is showing)
  float inBox = 0.0;
  for (int i = 0; i < ${MAX_RECTS}; i++) {
    vec4 r = u_rects[i];
    float a = step(r.x, sp.x) * step(sp.x, r.z) * step(r.y, sp.y) * step(sp.y, r.w);
    inBox = max(inBox, a * u_rectOn[i]);
  }
  ph *= mix(1.0 - 0.16 * u_anyBox, 1.1, inBox);

  // frayed edges: the wide-blurred mask works as distance-to-edge; noise eats the outer band
  float nz = fbm(sp / 26.0 + vec2(u_time * 0.12, -u_time * 0.18));
  float thr = mix(0.5, 1.05, u_dissolve);
  float alpha = dm.g * smoothstep(thr, thr + 0.1, dm.b + (nz - 0.5) * 0.45);
  alpha *= 1.0 - smoothstep(u_cover.w - 160.0, u_cover.w, sp.y);   // the bust is cut at the bottom: fade it
  o = vec4(ph * u_dim * alpha, alpha);                              // premultiplied
}`;

export function initRobotHero(section: HTMLElement) {
  const canvas = section.querySelector<HTMLCanvasElement>('[data-hero-gl]');
  const hud = section.querySelector<HTMLCanvasElement>('[data-hero-hud]');
  if (!canvas || !hud) return;
  const root = document.documentElement;

  const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  const ctx = hud.getContext('2d');
  if (!gl || !ctx) return;

  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  };
  let prog: WebGLProgram;
  const u: Record<string, WebGLUniformLocation | null> = {};
  try {
    prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(prog, i)!.name.replace(/\[0\]$/, '');
      u[name] = gl.getUniformLocation(prog, name);
    }
  } catch (err) {
    console.warn('[hero] WebGL2 shaders failed, keeping the still image.', err);
    return;
  }
  const vao = gl.createVertexArray();

  const texFrom = (img: HTMLImageElement, mip: boolean) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };

  // ---------------------------------------------------------------------------------------------
  const state = {
    W: 0, H: 0, dpr: 1, mobile: false, maxY: 0,
    cover: { s: 1, x: 0, y: 0, bottom: 0 },
    ptr: { x: -9999, y: -9999, tx: 0, ty: 0, inside: false, touch: false, last: 0, k: 0, tapUntil: 0 },
    par: { x: 0, y: 0 },
    light: { x: 0, y: 0 },
    anyBox: 0,
    scroll: 0, visible: true, running: false, start: 0,
  };
  const headerH = 72;

  const layout = () => {
    const r = section.getBoundingClientRect();
    state.W = Math.round(r.width);
    state.H = Math.round(r.height);
    state.mobile = state.W < 900;
    state.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(state.W * state.dpr);
    canvas.height = Math.round(state.H * state.dpr);
    const hd = Math.min(window.devicePixelRatio || 1, 2);
    hud.width = Math.round(state.W * hd);
    hud.height = Math.round(state.H * hd);

    const { W, H } = state;
    if (!state.mobile) {
      // like object-fit: cover; object-position: right 30%
      state.maxY = H;
      const s = Math.max(W / IMG.w, H / IMG.h);
      const y = (H - IMG.h * s) * 0.3;
      state.cover = { s, x: W - IMG.w * s, y, bottom: y + IMG.h * s };
    } else {
      // phones: the head on top, centred, fading out at the neck; the copy goes below it.
      // (the still image in global.css uses the same numbers)
      const s = Math.min((H * 0.4) / (0.8 * IMG.h), (W * 0.62) / (0.31 * IMG.w));
      const y = 80 - 0.03 * IMG.h * s;
      const copy = section.querySelector('.hero__copy')?.getBoundingClientRect();
      state.maxY = copy ? copy.top - r.top - 14 : H;
      state.cover = { s, x: W * 0.5 - HEAD.x * IMG.w * s, y, bottom: Math.min(y + 0.86 * IMG.h * s, state.maxY + 60) };
    }
  };

  // photo-normalised point -> css px on screen, including the parallax for its depth
  const project = (u0: number, v0: number, depth: number) => {
    const { s, x, y } = state.cover;
    const du = state.par.x * PARALLAX * (depth - 0.55);
    const dv = state.par.y * PARALLAX * (depth - 0.55);
    return { x: x + (u0 + du) * IMG.w * s, y: y + (v0 + dv) * IMG.h * s };
  };
  const screenBox = (f: Feature) => {
    const a = project(f.box[0], f.box[1], f.depth), b = project(f.box[2], f.box[3], f.depth);
    return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
  };
  const fits = (f: Feature) => {
    const b = screenBox(f);
    return b.y0 > headerH + 28 && b.y1 < state.maxY - 18;
  };

  // ---------------------------------------------------------------------------------------------
  // Trackers: one per part under the cursor; it locks on when hovered and lets go a moment after.

  type Tracker = { f: Feature; born: number; leftAt: number; seed: number };
  const trackers = new Map<string, Tracker>();

  const updateTrackers = (now: number) => {
    const p = state.ptr;
    const pointing = (p.inside && !p.touch) || now < p.tapUntil;
    const px = p.tx, py = p.ty;
    for (const f of FEATURES) {
      if (!fits(f)) { trackers.delete(f.id); continue; }
      const b = screenBox(f);
      const pad = 10;
      const over = pointing && px > b.x0 - pad && px < b.x1 + pad && py > b.y0 - pad && py < b.y1 + pad;
      const tr = trackers.get(f.id);
      if (over) {
        if (!tr) trackers.set(f.id, { f, born: now, leftAt: Infinity, seed: Math.random() });
        else if (tr.leftAt !== Infinity) {
          // came back before it faded: keep it locked
          if (now - tr.leftAt > LINGER) { tr.born = now; tr.seed = Math.random(); }
          tr.leftAt = Infinity;
        }
      } else if (tr && tr.leftAt === Infinity) {
        tr.leftAt = now;
      }
      if (tr && tr.leftAt !== Infinity && now - tr.leftAt > LINGER + 350) trackers.delete(f.id);
    }
  };

  const easeOut = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  const fmt = (n: number) => n.toFixed(4).slice(1);
  const hudColor = 'rgba(243, 221, 212,';
  const red = '#d2473f';

  const drawHud = (now: number, fade: number) => {
    const k = hud.width / state.W;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, state.W, state.H);
    const rects: { rect: [number, number, number, number]; on: number }[] = [];
    if (fade <= 0.01) return rects;
    ctx.font = `500 ${state.mobile ? 9 : 10}px "IBM Plex Mono", ui-monospace, monospace`;
    const t = now / 1000;
    const centers: { x: number; y: number; on: number }[] = [];

    for (const tr of trackers.values()) {
      const life = (now - tr.born) / 1000;
      const lock = easeOut(life / 0.35); // the box shrinks onto the part
      const out = tr.leftAt === Infinity ? 1 : 1 - Math.min(1, Math.max(0, now - tr.leftAt - LINGER) / 350);
      const on = Math.min(1, life / 0.1) * out * fade;
      if (on <= 0.01) continue;

      const b = screenBox(tr.f);
      const j = (1 - lock) * 5 + 0.5; // a little tracking jitter
      const jx = Math.sin(t * 7.3 + tr.seed * 50) * j, jy = Math.cos(t * 6.1 + tr.seed * 30) * j;
      const grow = (1 - lock) * 0.4;
      const w = b.x1 - b.x0, h = b.y1 - b.y0;
      const x0 = b.x0 - w * grow + jx, y0 = b.y0 - h * grow + jy;
      const x1 = b.x1 + w * grow + jx, y1 = b.y1 + h * grow + jy;
      rects.push({ rect: [x0, y0, x1, y1], on: lock * out });
      centers.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, on });

      ctx.strokeStyle = `${hudColor}${0.55 * on})`;
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(x0) + 0.5, Math.round(y0) + 0.5, Math.round(x1 - x0), Math.round(y1 - y0));
      const c = Math.min(12, (x1 - x0) * 0.25, (y1 - y0) * 0.25);
      ctx.strokeStyle = red;
      ctx.globalAlpha = on;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]] as const) {
        ctx.moveTo(cx, cy + sy * c); ctx.lineTo(cx, cy); ctx.lineTo(cx + sx * c, cy);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;

      const [u0, v0, u1, v1] = tr.f.box;
      const label = `${tr.f.id}  ${fmt((u0 + u1) / 2 + state.par.x * 0.001)} ${fmt((v0 + v1) / 2 + state.par.y * 0.001)}`;
      ctx.fillStyle = `${hudColor}${0.8 * on})`;
      ctx.fillText(label.slice(0, Math.ceil(label.length * Math.min(1, life / 0.45))), x0, y0 - 6);
      if (life > 0.45 && !state.mobile) {
        ctx.fillStyle = `${hudColor}${0.42 * on})`;
        ctx.fillText(`conf ${(0.9 + 0.08 * Math.sin(t * 2 + tr.seed * 9)).toFixed(2)}`, x0, y1 + 13);
      }
    }

    // when more than one box is showing, a thin line joins them
    if (centers.length > 1) {
      ctx.lineWidth = 1;
      for (let i = 0; i < centers.length - 1; i++) {
        const p = centers[i], q = centers[i + 1];
        ctx.strokeStyle = `${hudColor}${0.25 * Math.min(p.on, q.on)})`;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
      }
    }
    for (const p of centers) { ctx.fillStyle = `${hudColor}${0.85 * p.on})`; ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); }

    // the cursor gets its own small tracker while it's over the bust
    const p = state.ptr;
    if (p.k > 0.02) {
      const s = 14, a = p.k * fade;
      ctx.strokeStyle = red;
      ctx.globalAlpha = a;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        const cx = p.x + sx * s, cy = p.y + sy * s;
        ctx.moveTo(cx, cy - sy * 5); ctx.lineTo(cx, cy); ctx.lineTo(cx - sx * 5, cy);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = `${hudColor}${0.6 * a})`;
      ctx.fillText(`x ${String(Math.round(p.x)).padStart(4, '0')}  y ${String(Math.round(p.y)).padStart(4, '0')}`, p.x + s + 6, p.y - s + 8);
    }
    return rects;
  };

  // ---------------------------------------------------------------------------------------------

  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  let photoTex: WebGLTexture, depthTex: WebGLTexture;

  const frame = (now: number) => {
    state.running = false;
    if (!state.visible || document.hidden) return;
    const t = (now - state.start) / 1000;
    const { W, H, ptr } = state;

    const active = ptr.inside && !ptr.touch && now - ptr.last < 4000;
    ptr.x = lerp(ptr.x, ptr.tx, 0.25);
    ptr.y = lerp(ptr.y, ptr.ty, 0.25);
    const a = project(BUST.x0, BUST.y0, 0.7), b = project(BUST.x1, BUST.y1, 0.7);
    const overBust = active && ptr.tx > a.x && ptr.tx < b.x && ptr.ty > a.y && ptr.ty < Math.min(b.y, state.maxY);
    ptr.k = lerp(ptr.k, overBust ? 1 : 0, 0.12);

    const headPx = project(HEAD.x, HEAD.y, 0.8);
    const tx = active ? Math.max(-1, Math.min(1, (ptr.tx - headPx.x) / (W * 0.45))) : Math.sin(t * 0.32) * 0.45;
    const ty = active ? Math.max(-1, Math.min(1, (ptr.ty - headPx.y) / (H * 0.5))) : Math.cos(t * 0.27) * 0.3;
    state.par.x = lerp(state.par.x, tx, 0.045);
    state.par.y = lerp(state.par.y, ty, 0.045);
    const lx = active ? ptr.x : headPx.x + Math.sin(t * 0.4) * W * 0.12;
    const ly = active ? ptr.y : headPx.y - H * 0.15 + Math.cos(t * 0.33) * H * 0.08;
    state.light.x = lerp(state.light.x || lx, lx, 0.1);
    state.light.y = lerp(state.light.y || ly, ly, 0.1);

    // intro: the bust condenses from its frayed edge; scroll: it comes apart again and dims
    const intro = Math.min(1, t / 2.2);
    const s = state.scroll;
    const dissolve = Math.max((1 - easeOut(intro)) * 0.95, s * 1.1);
    const dim = (state.mobile ? 0.9 : 1) * (1 - s * 0.6);

    updateTrackers(now);
    const rects = drawHud(now, Math.max(0, 1 - s * 2.2) * Math.min(1, t / 1.2));
    state.anyBox = lerp(state.anyBox, rects.length ? Math.max(...rects.map((r) => r.on)) : 0, 0.15);

    gl.bindVertexArray(vao);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);
    gl.uniform2f(u.u_res, W, H);
    gl.uniform1f(u.u_dpr, state.dpr);
    gl.uniform4f(u.u_cover, state.cover.s, state.cover.x, state.cover.y, state.cover.bottom);
    gl.uniform2f(u.u_par, state.par.x, state.par.y);
    gl.uniform1f(u.u_time, t);
    gl.uniform1f(u.u_dissolve, dissolve);
    gl.uniform1f(u.u_dim, dim);
    gl.uniform3f(u.u_light, state.light.x, state.light.y, 0.35 + 0.65 * (active ? 1 : 0));
    const rv = new Float32Array(MAX_RECTS * 4), ro = new Float32Array(MAX_RECTS);
    rects.slice(0, MAX_RECTS).forEach((r, i) => { rv.set(r.rect, i * 4); ro[i] = r.on * (1 - s); });
    gl.uniform4fv(u.u_rects, rv);
    gl.uniform1fv(u.u_rectOn, ro);
    gl.uniform1f(u.u_anyBox, state.anyBox * (1 - s));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, photoTex);
    gl.uniform1i(u.u_photo, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, depthTex);
    gl.uniform1i(u.u_depth, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);

    if (!root.classList.contains('hero-gl-on')) root.classList.add('hero-gl-on');
    kick();
  };

  const kick = () => {
    if (state.running || !photoTex) return;
    state.running = true;
    requestAnimationFrame(frame);
  };

  // --- input ----------------------------------------------------------------------------------
  const setPointer = (e: PointerEvent) => {
    const r = section.getBoundingClientRect();
    const p = state.ptr;
    p.tx = e.clientX - r.left;
    p.ty = e.clientY - r.top;
    if (p.x < -9000) { p.x = p.tx; p.y = p.ty; }
    return r;
  };
  window.addEventListener('pointermove', (e) => {
    const p = state.ptr;
    p.touch = e.pointerType === 'touch';
    if (p.touch) return;
    const r = setPointer(e);
    p.inside = p.tx >= 0 && p.ty >= 0 && p.tx <= r.width && p.ty <= r.height &&
      !(e.target as Element)?.closest?.('a, button, .site-header');
    p.last = performance.now();
  }, { passive: true });
  // touch: a tap on a part shows its box for a moment
  section.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || (e.target as Element)?.closest?.('a, button')) return;
    state.ptr.touch = true;
    setPointer(e);
    state.ptr.tapUntil = performance.now() + 1200;
  }, { passive: true });
  document.documentElement.addEventListener('mouseleave', () => { state.ptr.inside = false; });

  const onScroll = () => {
    const r = section.getBoundingClientRect();
    state.scroll = Math.min(1, Math.max(0, -r.top / (r.height * 0.85)));
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  let rt = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = window.setTimeout(() => { layout(); kick(); }, 150); });
  new IntersectionObserver(([e]) => { state.visible = e.isIntersecting; kick(); }).observe(section);
  document.addEventListener('visibilitychange', kick);

  // --- start ----------------------------------------------------------------------------------
  const load = (src: string) => new Promise<HTMLImageElement>((res, rej) => {
    const im = new Image();
    im.crossOrigin = 'anonymous'; // same-origin on the live site; lets previews served from a CDN still be used as textures
    im.decoding = 'async';
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
  // the URLs come from the markup (the still <img> and data-depth), so they follow whatever base path the site has
  const still = section.querySelector<HTMLImageElement>('.hero__still');
  const photoUrl = still?.currentSrc || still?.src || '/hero/robot-2400.webp';
  const depthUrl = new URL(section.dataset.depth || '/hero/robot-depth.png', document.baseURI).href;
  Promise.all([load(photoUrl), load(depthUrl)])
    .then(([photo, depth]) => {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      photoTex = texFrom(photo, true);
      depthTex = texFrom(depth, false);
      layout();
      onScroll();
      state.start = performance.now();
      kick();
    })
    .catch((err) => console.warn('[hero] could not load the robot images', err));
}
