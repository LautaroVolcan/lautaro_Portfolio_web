// Interactive page background (fixed, behind everything), in the spirit of croscat studio's dot grid.
// One WebGL2 shader with four looks; the site uses BG_DEFAULT. For reviewing them, add ?bg=<mode> to the URL,
// or ?bgdemo to show a small switcher.
//
//   glyphs   — a sparse grid of mono glyphs, like the visor read-outs; around the cursor they light up and scramble.
//   contours — thin topographic lines that drift slowly; the cursor pushes them apart like a lens and turns them red.
//   signal   — fine horizontal scanlines; the cursor sends a ripple through them, like touching a CRT.
//   grid     — a measuring grid with crosshairs; it pinches toward the cursor and the crosshairs near it light up.

export const BG_MODES = ['glyphs', 'contours', 'signal', 'grid'] as const;
export type BgMode = (typeof BG_MODES)[number];
export const BG_DEFAULT: BgMode = 'glyphs';

const GLYPHS = '+=<>/\\|*#%&@$?!0123456789ABCDEFXYZ:;~^';

const VS = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
uniform vec2 u_res;      // css px
uniform float u_dpr;
uniform vec3 u_mouse;    // css px + strength (fades out when the mouse stops)
uniform float u_time;
uniform float u_scroll;  // css px
uniform int u_mode;
uniform sampler2D u_atlas;
uniform float u_nGlyphs;
uniform float u_gain;    // 1 on the home page, lower on reading pages
out vec4 o;

const vec3 WINE = vec3(0.36, 0.13, 0.16);
const vec3 CREAM = vec3(0.953, 0.867, 0.831);
const vec3 RED = vec3(0.82, 0.28, 0.25);

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { return vnoise(p) * 0.55 + vnoise(p * 2.1 + 3.1) * 0.3 + vnoise(p * 4.3 + 7.7) * 0.15; }

void main() {
  vec2 sp = vec2(gl_FragCoord.x, u_res.y * u_dpr - gl_FragCoord.y) / u_dpr;
  vec2 pp = sp + vec2(0.0, u_scroll * 0.35);          // the pattern scrolls a little slower than the page
  vec2 dm = sp - u_mouse.xy;
  float dist = length(dm);
  float near = exp(-dist * dist / (2.0 * 140.0 * 140.0)) * u_mouse.z;
  float t = u_time;
  vec3 col = vec3(0.0);
  float a = 0.0;

  if (u_mode == 0) {
    // glyphs
    float cell = 22.0;
    vec2 id = floor(pp / cell);
    vec2 lc = fract(pp / cell);
    float seed = hash(id);
    float shown = step(seed, 0.16 + 0.4 * near);
    float rate = mix(0.12, 14.0, near);
    float g = floor(hash(id + floor(t * rate + seed * 10.0)) * u_nGlyphs);
    vec2 guv = (lc - 0.5) * 1.15 + 0.5;
    float ink = 0.0;
    if (guv.x > 0.0 && guv.x < 1.0 && guv.y > 0.0 && guv.y < 1.0) ink = texture(u_atlas, vec2((g + guv.x) / u_nGlyphs, guv.y)).r;
    float far = 0.035 + 0.04 * step(0.975, hash(id + floor(t * 0.5)));  // the odd glyph flickers on its own
    a = ink * shown * mix(far, 0.32, near);
    col = mix(CREAM, RED, smoothstep(0.3, 0.85, near) * step(0.6, hash(id * 1.3 + floor(t * rate))));
  } else if (u_mode == 1) {
    // contours
    vec2 q = pp + (dist > 0.0 ? dm / dist : vec2(0.0)) * near * 46.0;
    float f = fbm(q / 430.0 + vec2(t * 0.012, -t * 0.008));
    float v = f * 16.0;
    float w = fwidth(v);
    float dl = 0.5 - abs(fract(v) - 0.5);                // distance to the nearest contour, in contour units
    float line = 1.0 - smoothstep(0.0, w * 1.2, dl);
    float major = step(0.5, fract(floor(v) / 5.0 + 0.1));
    a = line * mix(0.16 + 0.12 * (1.0 - major), 0.8, near);
    col = mix(mix(WINE * 2.2, CREAM, 0.15), RED, near);
  } else if (u_mode == 2) {
    // signal
    float gap = 7.0;
    float k = floor(pp.y / gap);
    float wave = sin(sp.x * 0.011 + t * 0.9 + k * 0.37) * 0.9;
    float ripple = sin(dist * 0.055 - t * 7.0) * exp(-dist / 210.0) * u_mouse.z * 7.0;
    float y = pp.y + wave + ripple;
    float d = abs(fract(y / gap) - 0.5) * gap;
    float line = 1.0 - smoothstep(0.0, 0.9, abs(d - gap * 0.5));
    float seg = smoothstep(0.42, 0.62, fbm(vec2(sp.x / 140.0 - t * 0.25, k * 0.71)));  // the signal comes and goes
    a = line * mix(0.05 + 0.13 * seg, 0.75, near);
    col = mix(CREAM, RED, near);
  } else {
    // grid
    float pinch = near * 34.0;
    vec2 q = pp - (dist > 0.0 ? dm / dist : vec2(0.0)) * pinch;
    float big = 64.0;
    vec2 gq = abs(fract(q / big) - 0.5) * big;          // distance to the cell centre lines
    vec2 e = big * 0.5 - gq;                              // distance to the grid lines
    float lines = 1.0 - smoothstep(0.0, 1.0, min(e.x, e.y));
    float small = 16.0;
    vec2 es = small * 0.5 - abs(fract(q / small) - 0.5) * small;
    float fine = 1.0 - smoothstep(0.0, 0.8, min(es.x, es.y));
    // crosshairs at the intersections
    float cross = (1.0 - smoothstep(0.0, 1.0, e.x)) * step(e.y, 5.0) + (1.0 - smoothstep(0.0, 1.0, e.y)) * step(e.x, 5.0);
    a = max(lines * mix(0.07, 0.35, near), fine * mix(0.025, 0.14, near));
    a = max(a, clamp(cross, 0.0, 1.0) * mix(0.22, 0.95, near));
    col = mix(mix(WINE * 2.2, CREAM, 0.3), RED, near * step(0.5, cross + near * 0.6));
  }
  a *= u_gain;
  o = vec4(col * a, a);
}`;

export function initBgField(canvas: HTMLCanvasElement) {
  const params = new URLSearchParams(location.search);
  const fromUrl = params.get('bg') as BgMode | null;
  let mode: BgMode = fromUrl && (BG_MODES as readonly string[]).includes(fromUrl) ? fromUrl : BG_DEFAULT;

  const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true });
  if (!gl) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // full strength behind the hero; quieter on pages that are mostly reading (projects)
  // phones: quieter still, since there is no cursor and the text sits right on top
  const small = window.matchMedia('(max-width: 899px)').matches;
  const gain = (document.querySelector('[data-robot-hero]') ? 1 : 0.5) * (small ? 0.5 : 1);

  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  };
  const prog = gl.createProgram()!;
  try {
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
  } catch (err) {
    console.warn('[bg] WebGL2 failed', err);
    return;
  }
  const U = (n: string) => gl.getUniformLocation(prog, n);
  const u = {
    res: U('u_res'), dpr: U('u_dpr'), mouse: U('u_mouse'), time: U('u_time'), scroll: U('u_scroll'),
    mode: U('u_mode'), atlas: U('u_atlas'), n: U('u_nGlyphs'), gain: U('u_gain'),
  };
  const vao = gl.createVertexArray();

  // glyph atlas: one row of white glyphs on black
  const atlas = gl.createTexture()!;
  const buildAtlas = () => {
    const S = 48;
    const c = document.createElement('canvas');
    c.width = S * GLYPHS.length;
    c.height = S;
    const x = c.getContext('2d')!;
    x.fillStyle = '#000';
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#fff';
    x.font = `500 ${S * 0.62}px "IBM Plex Mono", ui-monospace, monospace`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    [...GLYPHS].forEach((g, i) => x.fillText(g, i * S + S / 2, S / 2 + 1));
    gl.bindTexture(gl.TEXTURE_2D, atlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  buildAtlas();
  document.fonts?.load('500 30px "IBM Plex Mono"').then(() => { buildAtlas(); kick(); }).catch(() => {});

  const st = { W: 0, H: 0, dpr: 1, mx: -9999, my: -9999, tx: -9999, ty: -9999, k: 0, last: 0, running: false, start: performance.now(), lastDraw: 0 };
  const resize = () => {
    st.W = window.innerWidth;
    st.H = window.innerHeight;
    st.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(st.W * st.dpr);
    canvas.height = Math.round(st.H * st.dpr);
  };
  resize();

  const frame = (now: number) => {
    st.running = false;
    if (document.hidden) return;
    const busy = now - st.last < 2500;
    // idle: 30 fps is plenty for the slow drift
    if (!busy && now - st.lastDraw < 32) { kick(); return; }
    st.lastDraw = now;
    st.mx += (st.tx - st.mx) * 0.2;
    st.my += (st.ty - st.my) * 0.2;
    st.k += ((busy ? 1 : 0) - st.k) * (busy ? 0.15 : 0.03);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);
    gl.bindVertexArray(vao);
    gl.uniform2f(u.res, st.W, st.H);
    gl.uniform1f(u.dpr, st.dpr);
    gl.uniform3f(u.mouse, st.mx, st.my, st.k);
    gl.uniform1f(u.time, reduce ? 0 : (now - st.start) / 1000);
    gl.uniform1f(u.scroll, window.scrollY);
    gl.uniform1i(u.mode, BG_MODES.indexOf(mode));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, atlas);
    gl.uniform1i(u.atlas, 0);
    gl.uniform1f(u.n, GLYPHS.length);
    gl.uniform1f(u.gain, gain);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!reduce || Math.abs(st.k) > 0.01) kick();
  };
  const kick = () => {
    if (st.running) return;
    st.running = true;
    requestAnimationFrame(frame);
  };

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    st.tx = e.clientX;
    st.ty = e.clientY;
    if (st.mx < -9000) { st.mx = st.tx; st.my = st.ty; }
    st.last = performance.now();
    kick();
  }, { passive: true });
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    st.tx = st.mx = e.clientX;
    st.ty = st.my = e.clientY;
    st.last = performance.now();
    kick();
  }, { passive: true });
  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', () => { resize(); kick(); });
  document.addEventListener('visibilitychange', kick);
  document.documentElement.classList.add('has-bg-field');
  kick();

  // review switcher (?bgdemo)
  if (params.has('bgdemo')) {
    const bar = document.createElement('div');
    bar.className = 'bg-demo mono';
    BG_MODES.forEach((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = m;
      b.setAttribute('aria-pressed', String(m === mode));
      b.addEventListener('click', () => {
        mode = m;
        bar.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        kick();
      });
      bar.append(b);
    });
    document.body.append(bar);
  }
}
