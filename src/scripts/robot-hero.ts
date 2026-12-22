// Hero: the chrome robot, front-facing, drawn with WebGL2.
//
//  1. Depth parallax: the photo is re-sampled through its depth map, so the head turns a few degrees with the mouse.
//     A soft specular highlight from the depth normals follows the cursor across the chrome.
//  2. Smoke: a low-resolution feedback buffer. Every frame it is advected along a curl-noise flow and fades a little;
//     the robot's edges (and, on scroll, its whole body) feed it with the photo's own colours, so the bust frays into
//     filaments that drift up and away (after "Anima", Santiago Sares).
//  3. Tracking HUD (2D canvas on top): thin boxes lock onto the visors, mouth, ears, neck and crown, with coordinates,
//     IDs and lines joining them. Inside an active box the photo stays sharp and bright; outside it dims slightly.
//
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
const PARALLAX = 0.018; // photo-UV shift per unit of depth at full mouse deflection
const MAX_TRACKERS = 4;
const MAX_RECTS = 6;

const VS = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// Shared helpers: cover mapping screen px -> photo UV, value noise, depth-parallax lookup.
const COMMON = `
precision highp float;
uniform vec2 u_res;        // css px of the hero
uniform vec4 u_cover;      // scale, offsetX, offsetY (css px), image bottom-fade start (css px)
uniform vec2 u_par;        // parallax, -1..1
uniform float u_time;
uniform sampler2D u_photo;
uniform sampler2D u_depth; // r: depth (blurred), g: mask, b: wide-blurred mask

vec2 toImg(vec2 sp) { return (sp - u_cover.yz) / (u_cover.x * vec2(${IMG.w}.0, ${IMG.h}.0)); }

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { return vnoise(p) * 0.6 + vnoise(p * 2.03 + 7.1) * 0.3 + vnoise(p * 4.1 + 3.3) * 0.1; }
float fbm2(vec2 p) { return vnoise(p) * 0.67 + vnoise(p * 2.03 + 7.1) * 0.33; }

// Photo UV after depth parallax (two fixed-point steps: enough for a few degrees of turn).
vec2 parallaxUV(vec2 uv) {
  float d = texture(u_depth, uv).r;
  vec2 q = uv - u_par * ${PARALLAX} * (d - 0.55);
  d = texture(u_depth, q).r;
  return uv - u_par * ${PARALLAX} * (d - 0.55);
}
bool inImg(vec2 uv) { return uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0; }
`;

const SMOKE_FS = `#version 300 es
${COMMON}
uniform sampler2D u_prev;
uniform vec2 u_simRes;
uniform float u_dissolve;  // 0 at rest, rises with the intro and on scroll
uniform float u_motion;
uniform float u_dt;        // frames elapsed at 60 fps (so the smoke moves the same on 60 and 120 Hz)
uniform vec3 u_ptr;        // css px, strength
out vec4 o;

vec2 curl(vec2 p) {
  float e = 0.08;
  float n1 = fbm2(p + vec2(0, e)), n2 = fbm2(p - vec2(0, e));
  float n3 = fbm2(p + vec2(e, 0)), n4 = fbm2(p - vec2(e, 0));
  return vec2(n1 - n2, -(n3 - n4)) / (2.0 * e);
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_simRes;               // 0..1, y up
  vec2 sp = vec2(uv.x, 1.0 - uv.y) * u_res;           // css px, y down
  float t = u_time;

  // Flow: curl noise + a drift up and to the left (away from the bust), in css px per frame
  vec2 c = curl(sp / 260.0 + vec2(t * 0.035, -t * 0.05));
  vec2 vel = c * 2.4 + vec2(-0.7, -1.05);
  // the cursor stirs the smoke
  vec2 dp = sp - u_ptr.xy;
  float near = exp(-dot(dp, dp) / (2.0 * 90.0 * 90.0)) * u_ptr.z;
  vel += vec2(-dp.y, dp.x) / 90.0 * near * 2.2;

  vec2 back = sp - vel * u_motion * u_dt;
  vec2 bu = vec2(back.x / u_res.x, 1.0 - back.y / u_res.y);
  vec4 prev = texture(u_prev, bu);
  // fade: multiplicative, plus a small subtraction so 8-bit buffers never get stuck
  prev = max(prev * pow(0.986, u_dt) - 0.0018 * u_dt, 0.0);

  // Emission: robot pixels whose neighbour downstream is outside the robot (edges facing the flow)
  vec2 iu = toImg(sp);
  vec4 em = vec4(0.0);
  if (inImg(iu) && texture(u_depth, iu).b > 0.01) {
    vec2 pu = parallaxUV(iu);
    vec3 dm = texture(u_depth, pu).rgb;
    vec2 ahead = toImg(sp + normalize(vel + 1e-4) * 14.0);
    float mAhead = texture(u_depth, parallaxUV(ahead)).g;
    float edge = dm.g * (1.0 - mAhead);
    float gate = smoothstep(0.6, 0.74, fbm(sp / 13.0 + vec2(t * 0.9, t * 0.35)));
    float inside = u_dissolve > 0.01 ? dm.g * smoothstep(0.35, 0.95, u_dissolve + (fbm2(sp / 22.0 - t * 0.3) - 0.5) * 0.9) * u_dissolve : 0.0;
    float bottomFade = 1.0 - smoothstep(u_cover.w - 140.0, u_cover.w, sp.y);
    float e = (edge * gate * 1.1 + inside * 0.6) * bottomFade;
    vec3 ph = texture(u_photo, pu).rgb;
    float l = dot(ph, vec3(0.299, 0.587, 0.114));
    // silky smoke: cream where the chrome is bright, wine where it's dark, a bit of the photo's own colour
    vec3 col = mix(vec3(0.3, 0.13, 0.14), vec3(0.93, 0.87, 0.84), smoothstep(0.05, 0.55, l));
    col = mix(col, ph, 0.3);
    em = vec4(col * e, e);
  }
  o = clamp(max(prev, em) + em * 0.25, 0.0, 1.0);
}`;

const COMPOSITE_FS = `#version 300 es
${COMMON}
uniform sampler2D u_smoke;
uniform float u_dpr;
uniform float u_dissolve;
uniform float u_dim;       // overall brightness (scroll, mobile)
uniform vec3 u_light;      // css px of the light (cursor) + strength
uniform vec4 u_rects[${MAX_RECTS}]; // active tracker boxes, css px (x0, y0, x1, y1)
uniform float u_rectOn[${MAX_RECTS}];
out vec4 o;

void main() {
  vec2 sp = vec2(gl_FragCoord.x, u_res.y * u_dpr - gl_FragCoord.y) / u_dpr;
  vec3 bg = vec3(0.043, 0.027, 0.031);
  vec2 iu = toImg(sp);
  // smoke sits behind the bust: it shows around it and through the frayed edges
  vec4 s = texture(u_smoke, vec2(sp.x / u_res.x, 1.0 - sp.y / u_res.y));
  vec3 back = bg + s.rgb * 0.95 * u_dim;
  vec3 col = back;

  // focus boxes: sharper/brighter inside, the rest of the bust slightly dimmed
  float inBox = 0.0;
  for (int i = 0; i < ${MAX_RECTS}; i++) {
    vec4 r = u_rects[i];
    float a = step(r.x, sp.x) * step(sp.x, r.z) * step(r.y, sp.y) * step(sp.y, r.w);
    inBox = max(inBox, a * u_rectOn[i]);
  }

  if (inImg(iu) && texture(u_depth, iu).b > 0.005) {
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

    ph *= mix(0.86, 1.1, inBox);

    // frayed edges: the wide-blurred mask works as distance-to-edge; noise eats the outer band
    float nz = fbm(sp / 26.0 + vec2(u_time * 0.12, -u_time * 0.18));
    float thr = mix(0.5, 1.05, u_dissolve);
    float alpha = dm.g * smoothstep(thr, thr + 0.1, dm.b + (nz - 0.5) * 0.45);
    alpha = max(alpha, dm.g * inBox * (1.0 - u_dissolve));
    // the bust is cut at the bottom of the photo: fade it out
    alpha *= 1.0 - smoothstep(u_cover.w - 160.0, u_cover.w, sp.y);
    col = mix(back, ph * u_dim, alpha);
  }

  o = vec4(col, 1.0);
}`;

export function initRobotHero(section: HTMLElement) {
  const canvas = section.querySelector<HTMLCanvasElement>('[data-hero-gl]');
  const hud = section.querySelector<HTMLCanvasElement>('[data-hero-hud]');
  if (!canvas || !hud) return;
  const root = document.documentElement;

  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
  const ctx = hud.getContext('2d');
  if (!gl || !ctx) return;

  // half-float render targets when available, 8-bit otherwise
  const floatOK = !!gl.getExtension('EXT_color_buffer_float');

  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  };
  const program = (fs: string) => {
    const p = gl.createProgram()!;
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
    const u: Record<string, WebGLUniformLocation | null> = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i)!.name.replace(/\[0\]$/, '');
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  };

  let smokeProg: ReturnType<typeof program>, compProg: ReturnType<typeof program>;
  try {
    smokeProg = program(SMOKE_FS);
    compProg = program(COMPOSITE_FS);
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

  type Target = { tex: WebGLTexture; fb: WebGLFramebuffer };
  let simW = 0, simH = 0;
  let smoke: Target[] = [];
  const makeTarget = (w: number, h: number): Target => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (floatOK) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fb };
  };

  // ---------------------------------------------------------------------------------------------
  const state = {
    W: 0, H: 0, dpr: 1, mobile: false,
    cover: { s: 1, x: 0, y: 0, bottom: 0 },
    ptr: { x: -9999, y: -9999, tx: 0, ty: 0, inside: false, touch: false, last: 0, k: 0 },
    par: { x: 0, y: 0 },
    light: { x: 0, y: 0 },
    scroll: 0, visible: true, running: false, start: 0, last: 0, maxY: 0,
  };

  const layout = () => {
    const r = section.getBoundingClientRect();
    state.W = Math.round(r.width);
    state.H = Math.round(r.height);
    state.mobile = state.W < 900;
    state.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(state.W * state.dpr);
    canvas.height = Math.round(state.H * state.dpr);
    hud.width = Math.round(state.W * Math.min(window.devicePixelRatio || 1, 2));
    hud.height = Math.round(state.H * Math.min(window.devicePixelRatio || 1, 2));

    const { W, H } = state;
    if (!state.mobile) {
      // like object-fit: cover; object-position: right 30%
      state.maxY = H;
      const s = Math.max(W / IMG.w, H / IMG.h);
      state.cover = { s, x: W - IMG.w * s, y: (H - IMG.h * s) * 0.3, bottom: (H - IMG.h * s) * 0.3 + IMG.h * s };
    } else {
      // phones: the head on top, centred, fading out at the neck; the copy goes below it.
      // (the still image in global.css uses the same numbers)
      const s = Math.min((H * 0.4) / (0.8 * IMG.h), (W * 0.62) / (0.31 * IMG.w));
      const y = 80 - 0.03 * IMG.h * s;
      const copy = section.querySelector('.hero__copy')?.getBoundingClientRect();
      state.maxY = copy ? copy.top - r.top - 14 : H;
      state.cover = { s, x: W * 0.5 - HEAD.x * IMG.w * s, y, bottom: Math.min(y + 0.86 * IMG.h * s, state.maxY + 60) };
    }
    const nw = Math.max(2, Math.round(W * 0.42)), nh = Math.max(2, Math.round(H * 0.42));
    if (nw !== simW || nh !== simH) {
      smoke.forEach((t) => { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); });
      simW = nw; simH = nh;
      smoke = [makeTarget(simW, simH), makeTarget(simW, simH)];
    }
  };

  // photo-normalised point -> css px on screen, including the parallax for its depth
  const project = (u: number, v: number, depth: number) => {
    const { s, x, y } = state.cover;
    const du = state.par.x * PARALLAX * (depth - 0.55);
    const dv = state.par.y * PARALLAX * (depth - 0.55);
    return { x: x + (u + du) * IMG.w * s, y: y + (v + dv) * IMG.h * s };
  };

  // ---------------------------------------------------------------------------------------------
  // Trackers: up to four at once; one drops and another locks on every few seconds.

  const headerH = 72;
  type Tracker = { f: Feature; born: number; dies: number; seed: number };
  const fits = (f: Feature) =>
    project(f.box[0], f.box[1], f.depth).y > headerH + 28 && project(f.box[2], f.box[3], f.depth).y < state.maxY - 18;
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  let trackers: Tracker[] = [];
  let nextSwap = 0;
  const pickFree = () => {
    const used = new Set(trackers.map((t) => t.f.id));
    const free = FEATURES.filter((f) => fits(f) && !used.has(f.id));
    return free[Math.floor(Math.random() * free.length)];
  };
  const seedTrackers = (now: number) => {
    trackers = [];
    ['VSR_L', 'VSR_R', 'MOUTH', 'NECK', 'EAR_L', 'EAR_R']
      .map((id) => FEATURES.find((f) => f.id === id)!)
      .filter(fits)
      .slice(0, MAX_TRACKERS)
      .forEach((f, i) => trackers.push({ f, born: now + 900 + i * 260, dies: Infinity, seed: Math.random() }));
    nextSwap = now + 4200;
  };
  const updateTrackers = (now: number) => {
    trackers = trackers.filter((t) => now < t.dies + 380);
    if (now > nextSwap) {
      const alive = trackers.filter((t) => t.dies === Infinity);
      if (alive.length >= MAX_TRACKERS) alive[Math.floor(Math.random() * alive.length)].dies = now;
      const f = pickFree();
      if (f) trackers.push({ f, born: now + 420, dies: Infinity, seed: Math.random() });
      nextSwap = now + rnd(2600, 4600);
    }
  };

  const easeOut = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  const fmt = (n: number) => n.toFixed(4).slice(1);

  // ---------------------------------------------------------------------------------------------

  const hudColor = 'rgba(243, 221, 212,';
  const red = '#d2473f';

  const drawHud = (now: number, fade: number) => {
    const k = hud.width / state.W;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, state.W, state.H);
    if (fade <= 0.01) return [] as { rect: [number, number, number, number]; on: number }[];
    ctx.font = `500 ${state.mobile ? 9 : 10}px "IBM Plex Mono", ui-monospace, monospace`;
    ctx.textBaseline = 'alphabetic';
    const t = now / 1000;
    const rects: { rect: [number, number, number, number]; on: number }[] = [];
    const centers: { x: number; y: number; on: number }[] = [];

    for (const tr of trackers) {
      const life = (now - tr.born) / 1000;
      if (life < 0) continue;
      const lock = easeOut(life / 0.45);                       // box shrinks onto the feature
      const out = tr.dies === Infinity ? 1 : 1 - Math.min(1, (now - tr.dies) / 380);
      const on = Math.min(1, life / 0.12) * out * fade;
      if (on <= 0.01) continue;

      const [u0, v0, u1, v1] = tr.f.box;
      if (!fits(tr.f)) continue; // never under the header or over the copy
      // a little tracking jitter, as if the box were being re-estimated each frame
      const j = (1 - lock) * 6 + 0.6;
      const jx = Math.sin(t * 7.3 + tr.seed * 50) * j, jy = Math.cos(t * 6.1 + tr.seed * 30) * j;
      const a = project(u0, v0, tr.f.depth), b = project(u1, v1, tr.f.depth);
      const grow = (1 - lock) * 0.45;
      const w = b.x - a.x, h = b.y - a.y;
      const x0 = a.x - w * grow + jx, y0 = a.y - h * grow + jy;
      const x1 = b.x + w * grow + jx, y1 = b.y + h * grow + jy;
      rects.push({ rect: [x0, y0, x1, y1], on: lock * out });
      centers.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, on });

      // frame
      ctx.strokeStyle = `${hudColor}${0.55 * on})`;
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(x0) + 0.5, Math.round(y0) + 0.5, Math.round(x1 - x0), Math.round(y1 - y0));
      // red corner brackets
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

      // label: ID + coordinates (typed in as the box locks)
      const cxN = (u0 + u1) / 2 + state.par.x * 0.001, cyN = (v0 + v1) / 2 + state.par.y * 0.001;
      const label = `${tr.f.id}  ${fmt(cxN)} ${fmt(cyN)}`;
      const shown = label.slice(0, Math.ceil(label.length * Math.min(1, life / 0.6)));
      ctx.fillStyle = `${hudColor}${0.8 * on})`;
      ctx.fillText(shown, x0, y0 - 6);
      if (life > 0.6 && !state.mobile) {
        ctx.fillStyle = `${hudColor}${0.42 * on})`;
        ctx.fillText(`conf ${(0.9 + 0.08 * Math.sin(t * 2 + tr.seed * 9)).toFixed(2)}`, x0, y1 + 13);
      }
    }

    // lines joining the boxes, with small crosshair points (the "constellation")
    if (centers.length > 1) {
      ctx.lineWidth = 1;
      for (let i = 0; i < centers.length - 1; i++) {
        const p = centers[i], q = centers[i + 1];
        ctx.strokeStyle = `${hudColor}${0.22 * Math.min(p.on, q.on)})`;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
      }
      ctx.fillStyle = `${hudColor}${0.85 * fade})`;
      for (const p of centers) ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }

    // a long vertical guide through the head, with a moving read-out
    const g = project(HEAD.x, 0, 0.8);
    const gBottom = Math.min(state.H, state.maxY);
    const gy = gBottom * (0.18 + 0.7 * (0.5 + 0.5 * Math.sin(t * 0.35)));
    ctx.strokeStyle = `${hudColor}${0.12 * fade})`;
    ctx.setLineDash([2, 5]);
    ctx.beginPath(); ctx.moveTo(g.x, 0); ctx.lineTo(g.x, gBottom); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = red;
    ctx.globalAlpha = 0.9 * fade;
    ctx.fillRect(g.x - 3, gy - 0.5, 6, 1);
    ctx.globalAlpha = 1;
    ctx.fillStyle = `${hudColor}${0.45 * fade})`;
    ctx.fillText(`y ${String(Math.round(gy)).padStart(4, '0')}`, g.x + 8, gy + 3);

    // the cursor gets its own small tracker
    const p = state.ptr;
    if (p.inside && !p.touch && p.k > 0.02) {
      const s = 16, a = p.k * fade;
      ctx.strokeStyle = red;
      ctx.globalAlpha = a;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        const cx = p.x + sx * s, cy = p.y + sy * s;
        ctx.moveTo(cx, cy - sy * 6); ctx.lineTo(cx, cy); ctx.lineTo(cx - sx * 6, cy);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = `${hudColor}${0.65 * a})`;
      ctx.fillText(`x ${String(Math.round(p.x)).padStart(4, '0')}  y ${String(Math.round(p.y)).padStart(4, '0')}`, p.x + s + 6, p.y - s + 8);
    }
    return rects;
  };

  // ---------------------------------------------------------------------------------------------

  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  let ping = 0;

  const frame = (now: number) => {
    state.running = false;
    if (!state.visible || document.hidden) return;
    const t = (now - state.start) / 1000;
    const dt = Math.min(4, Math.max(0.25, (now - (state.last || now - 16.7)) / 16.7));
    state.last = now;
    const { W, H, ptr } = state;

    // pointer: parallax target, light position, cursor tracker strength
    const active = ptr.inside && !ptr.touch && now - ptr.last < 4000;
    ptr.x = lerp(ptr.x, ptr.tx, 0.2);
    ptr.y = lerp(ptr.y, ptr.ty, 0.2);
    ptr.k = lerp(ptr.k, active ? 1 : 0, 0.08);
    const headPx = project(HEAD.x, HEAD.y, 0.8);
    const tx = active ? Math.max(-1, Math.min(1, (ptr.tx - headPx.x) / (W * 0.45))) : Math.sin(t * 0.32) * 0.45;
    const ty = active ? Math.max(-1, Math.min(1, (ptr.ty - headPx.y) / (H * 0.5))) : Math.cos(t * 0.27) * 0.3;
    state.par.x = lerp(state.par.x, tx, 0.045);
    state.par.y = lerp(state.par.y, ty, 0.045);
    const lx = active ? ptr.x : headPx.x + Math.sin(t * 0.4) * W * 0.12;
    const ly = active ? ptr.y : headPx.y - H * 0.15 + Math.cos(t * 0.33) * H * 0.08;
    state.light.x = lerp(state.light.x || lx, lx, 0.1);
    state.light.y = lerp(state.light.y || ly, ly, 0.1);

    // intro: the bust condenses out of smoke; scroll: it comes apart again and dims
    const intro = Math.min(1, t / 2.2);
    const s = state.scroll;
    const dissolve = Math.max((1 - easeOut(intro)) * 0.95, s * 1.1);
    const dim = (state.mobile ? 0.9 : 1) * (1 - s * 0.6);

    updateTrackers(now);
    const rects = drawHud(now, Math.max(0, 1 - s * 2.2) * Math.min(1, t / 1.2));

    gl.bindVertexArray(vao);
    gl.disable(gl.BLEND);

    // --- smoke step
    const src = smoke[ping], dst = smoke[1 - ping];
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
    gl.viewport(0, 0, simW, simH);
    gl.useProgram(smokeProg.p);
    const su = smokeProg.u;
    bindCommon(su, t);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, src.tex);
    gl.uniform1i(su.u_prev, 2);
    gl.uniform2f(su.u_simRes, simW, simH);
    gl.uniform1f(su.u_dissolve, dissolve);
    gl.uniform1f(su.u_motion, 1);
    gl.uniform1f(su.u_dt, dt);
    gl.uniform3f(su.u_ptr, ptr.x, ptr.y, ptr.k);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    ping = 1 - ping;

    // --- composite
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(compProg.p);
    const cu = compProg.u;
    bindCommon(cu, t);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, dst.tex);
    gl.uniform1i(cu.u_smoke, 2);
    gl.uniform1f(cu.u_dpr, state.dpr);
    gl.uniform1f(cu.u_dissolve, dissolve);
    gl.uniform1f(cu.u_dim, dim);
    gl.uniform3f(cu.u_light, state.light.x, state.light.y, 0.35 + 0.65 * ptr.k);
    const rv = new Float32Array(MAX_RECTS * 4), ro = new Float32Array(MAX_RECTS);
    rects.slice(0, MAX_RECTS).forEach((r, i) => { rv.set(r.rect, i * 4); ro[i] = r.on * (1 - s); });
    gl.uniform4fv(cu.u_rects, rv);
    gl.uniform1fv(cu.u_rectOn, ro);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);

    if (!root.classList.contains('hero-gl-on')) root.classList.add('hero-gl-on');
    kick();
  };

  let photoTex: WebGLTexture, depthTex: WebGLTexture;
  const bindCommon = (u: Record<string, WebGLUniformLocation | null>, t: number) => {
    gl.uniform2f(u.u_res, state.W, state.H);
    gl.uniform4f(u.u_cover, state.cover.s, state.cover.x, state.cover.y, state.cover.bottom);
    gl.uniform2f(u.u_par, state.par.x, state.par.y);
    gl.uniform1f(u.u_time, t);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, photoTex);
    gl.uniform1i(u.u_photo, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, depthTex);
    gl.uniform1i(u.u_depth, 1);
  };

  const kick = () => {
    if (state.running || !photoTex) return;
    state.running = true;
    requestAnimationFrame(frame);
  };

  // --- input ----------------------------------------------------------------------------------
  window.addEventListener('pointermove', (e) => {
    const r = section.getBoundingClientRect();
    const p = state.ptr;
    p.touch = e.pointerType === 'touch';
    if (p.touch) return;
    p.tx = e.clientX - r.left;
    p.ty = e.clientY - r.top;
    if (p.x < -9000) { p.x = p.tx; p.y = p.ty; }
    p.inside = p.tx >= 0 && p.ty >= 0 && p.tx <= r.width && p.ty <= r.height &&
      !(e.target as Element)?.closest?.('a, button, .site-header');
    p.last = performance.now();
  }, { passive: true });
  document.documentElement.addEventListener('mouseleave', () => { state.ptr.inside = false; });

  const onScroll = () => {
    const r = section.getBoundingClientRect();
    state.scroll = Math.min(1, Math.max(0, -r.top / (r.height * 0.85)));
    root.style.setProperty('--hero-scroll', state.scroll.toFixed(3));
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
      seedTrackers(state.start);
      kick();
    })
    .catch((err) => console.warn('[hero] could not load the robot images', err));
}
