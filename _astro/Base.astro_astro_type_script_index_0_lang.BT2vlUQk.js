var e={w:2720,h:1530},t={x:.765,y:.3},n={x0:.61,x1:.935},r=1.22,i=.03;function a(a){let o=a.getBoundingClientRect(),s=o.width,c=o.height,l=a.querySelector(`.hero__copy`)?.getBoundingClientRect();if(s>=900){let a=l?l.right-o.left:s*.45,u=(c-20-108)/(.97*e.h)*r,d=s-a-40;u=Math.min(u,d/((n.x1-n.x0+.12)*e.w));let f=e.w*u,p=Math.max(a+40+(t.x-n.x0+.06)*f,(a+s)/2+s*.03),m=Math.max(p-t.x*f,s+24-f),h=108-i*e.h*u;return{s:u,x:m,y:h,bottom:Math.min(c,h+e.h*u),maxY:c,mobile:!1}}let u=Math.min(c*.4/(.8*e.h),s*.62/(.31*e.w)),d=80-i*e.h*u,f=l?l.top-o.top-14:c;return{s:u,x:s*.5-t.x*e.w*u,y:d,bottom:Math.min(d+.86*e.h*u,f+60),maxY:f,mobile:!0}}function o(t){let n=t.querySelector(`.hero__still`);if(!n)return;let r=a(t);n.style.width=`${e.w*r.s}px`,n.style.left=`${r.x}px`,n.style.top=`${r.y}px`,n.style.setProperty(`--fade-end`,`${r.bottom-r.y}px`),n.classList.add(`is-placed`)}var s=[{id:`VSR_L`,box:[.636,.205,.76,.39],depth:.84},{id:`VSR_R`,box:[.768,.205,.895,.39],depth:.84},{id:`MOUTH`,box:[.715,.47,.822,.548],depth:.76},{id:`EAR_L`,box:[.614,.35,.66,.505],depth:.54},{id:`EAR_R`,box:[.892,.35,.93,.505],depth:.59},{id:`NECK`,box:[.705,.62,.83,.85],depth:.46},{id:`CROWN`,box:[.7,.05,.86,.2],depth:.78}],c={x0:.58,y0:.02,x1:.97,y1:.95},l=.018,u=650,d=6,f=`#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,p=`#version 300 es
precision highp float;
uniform vec2 u_res;        // css px of the hero
uniform float u_dpr;
uniform vec4 u_cover;      // scale, offsetX, offsetY (css px), bottom-fade end (css px)
uniform vec2 u_par;        // parallax, -1..1
uniform float u_time;
uniform float u_dissolve;  // 0 at rest; rises during the intro and on scroll
uniform float u_dim;       // overall brightness (scroll, mobile)
uniform vec3 u_light;      // css px of the light (cursor) + strength
uniform vec4 u_rects[${d}]; // active tracker boxes, css px (x0, y0, x1, y1)
uniform float u_rectOn[${d}];
uniform float u_anyBox;    // 0..1: is any box showing
uniform sampler2D u_photo;
uniform sampler2D u_depth; // r: depth (blurred), g: mask, b: wide-blurred mask (distance to the edge)
out vec4 o;

vec2 toImg(vec2 sp) { return (sp - u_cover.yz) / (u_cover.x * vec2(${e.w}.0, ${e.h}.0)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { return vnoise(p) * 0.6 + vnoise(p * 2.03 + 7.1) * 0.3 + vnoise(p * 4.1 + 3.3) * 0.1; }
vec2 parallaxUV(vec2 uv) {
  float d = texture(u_depth, uv).r;
  vec2 q = uv - u_par * ${l} * (d - 0.55);
  d = texture(u_depth, q).r;
  return uv - u_par * ${l} * (d - 0.55);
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
  for (int i = 0; i < ${d}; i++) {
    vec4 r = u_rects[i];
    float a = step(r.x, sp.x) * step(sp.x, r.z) * step(r.y, sp.y) * step(sp.y, r.w);
    inBox = max(inBox, a * u_rectOn[i]);
  }
  ph *= mix(1.0 - 0.16 * u_anyBox, 1.1, inBox);

  // frayed edges: the wide-blurred mask works as distance-to-edge; noise eats the outer band
  float nz = fbm(sp / 26.0 + vec2(u_time * 0.12, -u_time * 0.18));
  float thr = mix(0.5, 1.05, u_dissolve);
  float alpha = dm.g * smoothstep(thr, thr + 0.1, dm.b + (nz - 0.5) * 0.45);
  alpha *= 1.0 - smoothstep(u_cover.w - 220.0, u_cover.w, sp.y);   // fade into the bottom of the hero
  alpha *= smoothstep(1.0, 0.97, iu.x);                             // and at the photo's right edge, just in case
  o = vec4(ph * u_dim * alpha, alpha);                              // premultiplied
}`;function m(n){let r=n.querySelector(`[data-hero-gl]`),i=n.querySelector(`[data-hero-hud]`);if(!r||!i)return;let o=document.documentElement,m=r.getContext(`webgl2`,{antialias:!1,alpha:!0,premultipliedAlpha:!0,powerPreference:`high-performance`}),h=i.getContext(`2d`);if(!m||!h)return;let g=(e,t)=>{let n=m.createShader(e);if(m.shaderSource(n,t),m.compileShader(n),!m.getShaderParameter(n,m.COMPILE_STATUS))throw Error(m.getShaderInfoLog(n)||`shader`);return n},_,v={};try{if(_=m.createProgram(),m.attachShader(_,g(m.VERTEX_SHADER,f)),m.attachShader(_,g(m.FRAGMENT_SHADER,p)),m.linkProgram(_),!m.getProgramParameter(_,m.LINK_STATUS))throw Error(m.getProgramInfoLog(_)||`link`);let e=m.getProgramParameter(_,m.ACTIVE_UNIFORMS);for(let t=0;t<e;t++){let e=m.getActiveUniform(_,t).name.replace(/\[0\]$/,``);v[e]=m.getUniformLocation(_,e)}}catch(e){console.warn(`[hero] WebGL2 shaders failed, keeping the still image.`,e);return}let y=m.createVertexArray(),b=(e,t)=>{let n=m.createTexture();return m.bindTexture(m.TEXTURE_2D,n),m.texImage2D(m.TEXTURE_2D,0,m.RGBA,m.RGBA,m.UNSIGNED_BYTE,e),t&&m.generateMipmap(m.TEXTURE_2D),m.texParameteri(m.TEXTURE_2D,m.TEXTURE_MIN_FILTER,t?m.LINEAR_MIPMAP_LINEAR:m.LINEAR),m.texParameteri(m.TEXTURE_2D,m.TEXTURE_MAG_FILTER,m.LINEAR),m.texParameteri(m.TEXTURE_2D,m.TEXTURE_WRAP_S,m.CLAMP_TO_EDGE),m.texParameteri(m.TEXTURE_2D,m.TEXTURE_WRAP_T,m.CLAMP_TO_EDGE),n},x={W:0,H:0,dpr:1,mobile:!1,maxY:0,cover:{s:1,x:0,y:0,bottom:0},ptr:{x:-9999,y:-9999,tx:0,ty:0,inside:!1,touch:!1,last:0,k:0,tapUntil:0},par:{x:0,y:0},light:{x:0,y:0},anyBox:0,scroll:0,visible:!0,running:!1,start:0},S=()=>{let e=n.getBoundingClientRect();x.W=Math.round(e.width),x.H=Math.round(e.height),x.mobile=x.W<900,x.dpr=Math.min(window.devicePixelRatio||1,1.5),r.width=Math.round(x.W*x.dpr),r.height=Math.round(x.H*x.dpr);let t=Math.min(window.devicePixelRatio||1,2);i.width=Math.round(x.W*t),i.height=Math.round(x.H*t);let o=a(n);x.mobile=o.mobile,x.maxY=o.maxY,x.cover={s:o.s,x:o.x,y:o.y,bottom:o.bottom}},C=(t,n,r)=>{let{s:i,x:a,y:o}=x.cover,s=x.par.x*l*(r-.55),c=x.par.y*l*(r-.55);return{x:a+(t+s)*e.w*i,y:o+(n+c)*e.h*i}},w=e=>{let t=C(e.box[0],e.box[1],e.depth),n=C(e.box[2],e.box[3],e.depth);return{x0:t.x,y0:t.y,x1:n.x,y1:n.y}},T=e=>{let t=w(e);return t.y0>100&&t.y1<x.maxY-18},E=new Map,D=e=>{let t=x.ptr,n=t.inside&&!t.touch||e<t.tapUntil,r=t.tx,i=t.ty;for(let t of s){if(!T(t)){E.delete(t.id);continue}let a=w(t),o=n&&r>a.x0-10&&r<a.x1+10&&i>a.y0-10&&i<a.y1+10,s=E.get(t.id);o?s?s.leftAt!==1/0&&(e-s.leftAt>u&&(s.born=e,s.seed=Math.random()),s.leftAt=1/0):E.set(t.id,{f:t,born:e,leftAt:1/0,seed:Math.random()}):s&&s.leftAt===1/0&&(s.leftAt=e),s&&s.leftAt!==1/0&&e-s.leftAt>1e3&&E.delete(t.id)}},O=e=>1-(1-Math.min(1,Math.max(0,e)))**3,k=e=>e.toFixed(4).slice(1),A=`rgba(243, 221, 212,`,j=`#d2473f`,M=(e,t)=>{let n=i.width/x.W;h.setTransform(n,0,0,n,0,0),h.clearRect(0,0,x.W,x.H);let r=[];if(t<=.01)return r;h.font=`500 ${x.mobile?9:10}px "IBM Plex Mono", ui-monospace, monospace`;let a=e/1e3,o=[];for(let n of E.values()){let i=(e-n.born)/1e3,s=O(i/.35),c=n.leftAt===1/0?1:1-Math.min(1,Math.max(0,e-n.leftAt-u)/350),l=Math.min(1,i/.1)*c*t;if(l<=.01)continue;let d=w(n.f),f=(1-s)*5+.5,p=Math.sin(a*7.3+n.seed*50)*f,m=Math.cos(a*6.1+n.seed*30)*f,g=(1-s)*.4,_=d.x1-d.x0,v=d.y1-d.y0,y=d.x0-_*g+p,b=d.y0-v*g+m,S=d.x1+_*g+p,C=d.y1+v*g+m;r.push({rect:[y,b,S,C],on:s*c}),o.push({x:(y+S)/2,y:(b+C)/2,on:l}),h.strokeStyle=`${A}${.55*l})`,h.lineWidth=1,h.strokeRect(Math.round(y)+.5,Math.round(b)+.5,Math.round(S-y),Math.round(C-b));let T=Math.min(12,(S-y)*.25,(C-b)*.25);h.strokeStyle=j,h.globalAlpha=l,h.lineWidth=1.5,h.beginPath();for(let[e,t,n,r]of[[y,b,1,1],[S,b,-1,1],[y,C,1,-1],[S,C,-1,-1]])h.moveTo(e,t+r*T),h.lineTo(e,t),h.lineTo(e+n*T,t);h.stroke(),h.globalAlpha=1;let[E,D,M,N]=n.f.box,P=`${n.f.id}  ${k((E+M)/2+x.par.x*.001)} ${k((D+N)/2+x.par.y*.001)}`;h.fillStyle=`${A}${.8*l})`,h.fillText(P.slice(0,Math.ceil(P.length*Math.min(1,i/.45))),y,b-6),i>.45&&!x.mobile&&(h.fillStyle=`${A}${.42*l})`,h.fillText(`conf ${(.9+.08*Math.sin(a*2+n.seed*9)).toFixed(2)}`,y,C+13))}if(o.length>1){h.lineWidth=1;for(let e=0;e<o.length-1;e++){let t=o[e],n=o[e+1];h.strokeStyle=`${A}${.25*Math.min(t.on,n.on)})`,h.beginPath(),h.moveTo(t.x,t.y),h.lineTo(n.x,n.y),h.stroke()}}for(let e of o)h.fillStyle=`${A}${.85*e.on})`,h.fillRect(e.x-1.5,e.y-1.5,3,3);let s=x.ptr;if(s.k>.02){let e=s.k*t;h.strokeStyle=j,h.globalAlpha=e,h.lineWidth=1.25,h.beginPath();for(let[e,t]of[[-1,-1],[1,-1],[-1,1],[1,1]]){let n=s.x+e*14,r=s.y+t*14;h.moveTo(n,r-t*5),h.lineTo(n,r),h.lineTo(n-e*5,r)}h.stroke(),h.globalAlpha=1,h.fillStyle=`${A}${.6*e})`,h.fillText(`x ${String(Math.round(s.x)).padStart(4,`0`)}  y ${String(Math.round(s.y)).padStart(4,`0`)}`,s.x+14+6,s.y-14+8)}return r},N=(e,t,n)=>e+(t-e)*n,P,F,I=e=>{if(x.running=!1,!x.visible||document.hidden)return;let n=(e-x.start)/1e3,{W:i,H:a,ptr:s}=x,l=s.inside&&!s.touch&&e-s.last<4e3;s.x=N(s.x,s.tx,.25),s.y=N(s.y,s.ty,.25);let u=C(c.x0,c.y0,.7),f=C(c.x1,c.y1,.7),p=l&&s.tx>u.x&&s.tx<f.x&&s.ty>u.y&&s.ty<Math.min(f.y,x.maxY);s.k=N(s.k,+!!p,.12);let h=C(t.x,t.y,.8),g=l?Math.max(-1,Math.min(1,(s.tx-h.x)/(i*.45))):Math.sin(n*.32)*.45,b=l?Math.max(-1,Math.min(1,(s.ty-h.y)/(a*.5))):Math.cos(n*.27)*.3;x.par.x=N(x.par.x,g,.045),x.par.y=N(x.par.y,b,.045);let S=l?s.x:h.x+Math.sin(n*.4)*i*.12,w=l?s.y:h.y-a*.15+Math.cos(n*.33)*a*.08;x.light.x=N(x.light.x||S,S,.1),x.light.y=N(x.light.y||w,w,.1);let T=Math.min(1,n/2.2),E=x.scroll,k=Math.max((1-O(T))*.95,E*1.1),A=(x.mobile?.9:1)*(1-E*.6);D(e);let j=M(e,Math.max(0,1-E*2.2)*Math.min(1,n/1.2));x.anyBox=N(x.anyBox,j.length?Math.max(...j.map(e=>e.on)):0,.15),m.bindVertexArray(y),m.viewport(0,0,r.width,r.height),m.clearColor(0,0,0,0),m.clear(m.COLOR_BUFFER_BIT),m.useProgram(_),m.uniform2f(v.u_res,i,a),m.uniform1f(v.u_dpr,x.dpr),m.uniform4f(v.u_cover,x.cover.s,x.cover.x,x.cover.y,x.cover.bottom),m.uniform2f(v.u_par,x.par.x,x.par.y),m.uniform1f(v.u_time,n),m.uniform1f(v.u_dissolve,k),m.uniform1f(v.u_dim,A),m.uniform3f(v.u_light,x.light.x,x.light.y,.35+.65*!!l);let I=new Float32Array(24),R=new Float32Array(d);j.slice(0,d).forEach((e,t)=>{I.set(e.rect,t*4),R[t]=e.on*(1-E)}),m.uniform4fv(v.u_rects,I),m.uniform1fv(v.u_rectOn,R),m.uniform1f(v.u_anyBox,x.anyBox*(1-E)),m.activeTexture(m.TEXTURE0),m.bindTexture(m.TEXTURE_2D,P),m.uniform1i(v.u_photo,0),m.activeTexture(m.TEXTURE1),m.bindTexture(m.TEXTURE_2D,F),m.uniform1i(v.u_depth,1),m.drawArrays(m.TRIANGLES,0,3),m.bindVertexArray(null),o.classList.contains(`hero-gl-on`)||o.classList.add(`hero-gl-on`),L()},L=()=>{!x.running&&P&&(x.running=!0,requestAnimationFrame(I))},R=e=>{let t=n.getBoundingClientRect(),r=x.ptr;return r.tx=e.clientX-t.left,r.ty=e.clientY-t.top,r.x<-9e3&&(r.x=r.tx,r.y=r.ty),t};window.addEventListener(`pointermove`,e=>{let t=x.ptr;if(t.touch=e.pointerType===`touch`,t.touch)return;let n=R(e);t.inside=t.tx>=0&&t.ty>=0&&t.tx<=n.width&&t.ty<=n.height&&!e.target?.closest?.(`a, button, .site-header`),t.last=performance.now()},{passive:!0}),n.addEventListener(`pointerdown`,e=>{e.pointerType!==`touch`||e.target?.closest?.(`a, button`)||(x.ptr.touch=!0,R(e),x.ptr.tapUntil=performance.now()+1200)},{passive:!0}),document.documentElement.addEventListener(`mouseleave`,()=>{x.ptr.inside=!1});let z=()=>{let e=n.getBoundingClientRect();x.scroll=Math.min(1,Math.max(0,-e.top/(e.height*.85)))};window.addEventListener(`scroll`,z,{passive:!0});let B=0;window.addEventListener(`resize`,()=>{clearTimeout(B),B=window.setTimeout(()=>{S(),L()},150)}),new IntersectionObserver(([e])=>{x.visible=e.isIntersecting,L()}).observe(n),document.addEventListener(`visibilitychange`,L);let V=e=>new Promise((t,n)=>{let r=new Image;r.crossOrigin=`anonymous`,r.decoding=`async`,r.onload=()=>t(r),r.onerror=n,r.src=e}),H=n.querySelector(`.hero__still`),U=H?.currentSrc||H?.src||`/hero/robot-2400.webp`,W=new URL(n.dataset.depth||`/hero/robot-depth.png`,document.baseURI).href;Promise.all([V(U),V(W)]).then(([e,t])=>{m.pixelStorei(m.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),P=b(e,!0),F=b(t,!1),S(),z(),x.start=performance.now(),L()}).catch(e=>console.warn(`[hero] could not load the robot images`,e))}var h=`#%&*+=<>/\\|{}[]?!$@0123456789ABCDEFGHJKLMNPQRSTUVWXYZ`;function g(){let e=Array.from(document.querySelectorAll(`[data-decode]`));if(!e.length||window.matchMedia(`(prefers-reduced-motion: reduce)`).matches||!(`IntersectionObserver`in window))return;let t=e=>{let t=e.textContent??``;if(!t.trim())return;let n=Math.min(1100,260+t.length*32),r=Number(e.dataset.decodeDelay||0),{width:i,height:a}=e.getBoundingClientRect(),o=getComputedStyle(e).display;o===`inline`&&(e.style.display=`inline-block`),e.style.minWidth=`${i}px`,e.style.minHeight=`${a}px`;let s=document.createElement(`span`);s.className=`sr-only`,s.textContent=t;let c=document.createElement(`span`);c.setAttribute(`aria-hidden`,`true`),c.className=`decoding`,e.replaceChildren(s,c);let l=Array.from(t,(e,n)=>n/Math.max(1,t.length-1)*.75+Math.random()*.25),u=0,d=0,f=Array.from(t,()=>h[Math.random()*53|0]),p=i=>{u||=i+r;let a=(i-u)/n;if(i-d>50&&(f=f.map(()=>h[Math.random()*53|0]),d=i),a>=1){e.textContent=t,e.style.minWidth=e.style.minHeight=``,o===`inline`&&(e.style.display=``);return}let s=``;for(let e=0;e<t.length;e++){let n=t[e];n===` `||a>=l[e]?s+=n===`<`?`&lt;`:n===`&`?`&amp;`:n:s+=`<i>${f[e].replace(`<`,`&lt;`).replace(`>`,`&gt;`).replace(`&`,`&amp;`)}</i>`}c.innerHTML=s,requestAnimationFrame(p)};requestAnimationFrame(p)},n=new IntersectionObserver(e=>e.forEach(e=>{e.isIntersecting&&(n.unobserve(e.target),t(e.target))}),{rootMargin:`0px 0px -10% 0px`});e.forEach(e=>n.observe(e))}var _=[`glyphs`,`contours`,`signal`,`grid`],v=`glyphs`,y=`+=<>/\\|*#%&@$?!0123456789ABCDEFXYZ:;~^`,b=`#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,x=`#version 300 es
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
}`;function S(e){let t=new URLSearchParams(location.search),n=t.get(`bg`),r=n&&_.includes(n)?n:v,i=e.getContext(`webgl2`,{antialias:!1,alpha:!0,premultipliedAlpha:!0});if(!i)return;let a=window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,o=document.querySelector(`[data-robot-hero]`)?1:.5,s=(e,t)=>{let n=i.createShader(e);if(i.shaderSource(n,t),i.compileShader(n),!i.getShaderParameter(n,i.COMPILE_STATUS))throw Error(i.getShaderInfoLog(n)||`shader`);return n},c=i.createProgram();try{if(i.attachShader(c,s(i.VERTEX_SHADER,b)),i.attachShader(c,s(i.FRAGMENT_SHADER,x)),i.linkProgram(c),!i.getProgramParameter(c,i.LINK_STATUS))throw Error(i.getProgramInfoLog(c)||`link`)}catch(e){console.warn(`[bg] WebGL2 failed`,e);return}let l=e=>i.getUniformLocation(c,e),u={res:l(`u_res`),dpr:l(`u_dpr`),mouse:l(`u_mouse`),time:l(`u_time`),scroll:l(`u_scroll`),mode:l(`u_mode`),atlas:l(`u_atlas`),n:l(`u_nGlyphs`),gain:l(`u_gain`)},d=i.createVertexArray(),f=i.createTexture(),p=()=>{let e=document.createElement(`canvas`);e.width=1824,e.height=48;let t=e.getContext(`2d`);t.fillStyle=`#000`,t.fillRect(0,0,e.width,e.height),t.fillStyle=`#fff`,t.font=`500 ${48*.62}px "IBM Plex Mono", ui-monospace, monospace`,t.textAlign=`center`,t.textBaseline=`middle`,[...y].forEach((e,n)=>t.fillText(e,n*48+24,25)),i.bindTexture(i.TEXTURE_2D,f),i.texImage2D(i.TEXTURE_2D,0,i.RGBA,i.RGBA,i.UNSIGNED_BYTE,e),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MAG_FILTER,i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE)};p(),document.fonts?.load(`500 30px "IBM Plex Mono"`).then(()=>{p(),S()}).catch(()=>{});let m={W:0,H:0,dpr:1,mx:-9999,my:-9999,tx:-9999,ty:-9999,k:0,last:0,running:!1,start:performance.now(),lastDraw:0},h=()=>{m.W=window.innerWidth,m.H=window.innerHeight,m.dpr=Math.min(window.devicePixelRatio||1,1.5),e.width=Math.round(m.W*m.dpr),e.height=Math.round(m.H*m.dpr)};h();let g=t=>{if(m.running=!1,document.hidden)return;let n=t-m.last<2500;!n&&t-m.lastDraw<32?S():(m.lastDraw=t,m.mx+=(m.tx-m.mx)*.2,m.my+=(m.ty-m.my)*.2,m.k+=(+!!n-m.k)*(n?.15:.03),i.viewport(0,0,e.width,e.height),i.clearColor(0,0,0,0),i.clear(i.COLOR_BUFFER_BIT),i.useProgram(c),i.bindVertexArray(d),i.uniform2f(u.res,m.W,m.H),i.uniform1f(u.dpr,m.dpr),i.uniform3f(u.mouse,m.mx,m.my,m.k),i.uniform1f(u.time,a?0:(t-m.start)/1e3),i.uniform1f(u.scroll,window.scrollY),i.uniform1i(u.mode,_.indexOf(r)),i.activeTexture(i.TEXTURE0),i.bindTexture(i.TEXTURE_2D,f),i.uniform1i(u.atlas,0),i.uniform1f(u.n,38),i.uniform1f(u.gain,o),i.drawArrays(i.TRIANGLES,0,3),(!a||Math.abs(m.k)>.01)&&S())},S=()=>{m.running||(m.running=!0,requestAnimationFrame(g))};if(window.addEventListener(`pointermove`,e=>{e.pointerType!==`touch`&&(m.tx=e.clientX,m.ty=e.clientY,m.mx<-9e3&&(m.mx=m.tx,m.my=m.ty),m.last=performance.now(),S())},{passive:!0}),window.addEventListener(`pointerdown`,e=>{e.pointerType===`touch`&&(m.tx=m.mx=e.clientX,m.ty=m.my=e.clientY,m.last=performance.now(),S())},{passive:!0}),window.addEventListener(`scroll`,S,{passive:!0}),window.addEventListener(`resize`,()=>{h(),S()}),document.addEventListener(`visibilitychange`,S),document.documentElement.classList.add(`has-bg-field`),S(),t.has(`bgdemo`)){let e=document.createElement(`div`);e.className=`bg-demo mono`,_.forEach(t=>{let n=document.createElement(`button`);n.type=`button`,n.textContent=t,n.setAttribute(`aria-pressed`,String(t===r)),n.addEventListener(`click`,()=>{r=t,e.querySelectorAll(`button`).forEach(e=>e.setAttribute(`aria-pressed`,String(e===n))),S()}),e.append(n)}),document.body.append(e)}}var C=window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,w=document.querySelector(`[data-header]`),T=()=>w?.classList.toggle(`is-scrolled`,window.scrollY>24);T(),window.addEventListener(`scroll`,T,{passive:!0});var E=document.querySelector(`[data-menu-toggle]`),D=document.getElementById(`site-nav`),O=e=>{D?.classList.toggle(`is-open`,e),E?.setAttribute(`aria-expanded`,String(e)),document.documentElement.classList.toggle(`menu-open`,e)};E?.addEventListener(`click`,()=>O(!D?.classList.contains(`is-open`))),D?.querySelectorAll(`a`).forEach(e=>e.addEventListener(`click`,()=>O(!1))),document.addEventListener(`keydown`,e=>{e.key===`Escape`&&D?.classList.contains(`is-open`)&&(O(!1),E?.focus())}),window.matchMedia(`(min-width: 721px)`).addEventListener(`change`,e=>{e.matches&&O(!1)}),C||document.querySelectorAll(`.blocks > *, .case__row, .next`).forEach(e=>{e.getBoundingClientRect().top>window.innerHeight&&e.setAttribute(`data-reveal`,``)});var k=document.querySelectorAll(`[data-reveal]`);if(`IntersectionObserver`in window&&!C){let e=new IntersectionObserver(t=>t.forEach(t=>{t.isIntersecting&&(t.target.classList.add(`is-in`),e.unobserve(t.target))}),{rootMargin:`0px 0px -8% 0px`});k.forEach(t=>e.observe(t))}else k.forEach(e=>e.classList.add(`is-in`));var A=document.querySelector(`[data-timecode]`);if(A&&!C){let e=performance.now(),t=e=>String(e).padStart(2,`0`),n=``,r=i=>{let a=Math.floor((i-e)/1e3*25),o=a%25,s=Math.floor(a/25)%60,c=Math.floor(a/1500)%60,l=Math.floor(a/9e4),u=`${t(l)}:${t(c)}:${t(s)}:${t(o)}`;u!==n&&(A.textContent=n=u),requestAnimationFrame(r)};requestAnimationFrame(r)}document.querySelectorAll(`[data-copy]`).forEach(e=>{e.addEventListener(`click`,async()=>{try{await navigator.clipboard.writeText(e.dataset.copy??``);let t=e.textContent;e.textContent=e.dataset.copied||`Copied ✓`,setTimeout(()=>e.textContent=t,1800)}catch{window.location.href=`mailto:${e.dataset.copy}`}})}),window.matchMedia(`(hover: hover)`).matches&&document.querySelectorAll(`[data-card]`).forEach(e=>{let t=e.querySelector(`[data-card-loop]`);t&&(e.addEventListener(`mouseenter`,()=>{t.play().then(()=>t.classList.add(`is-playing`)).catch(()=>{})}),e.addEventListener(`mouseleave`,()=>{t.pause(),t.classList.remove(`is-playing`)}))});var j=document.querySelector(`[data-robot-hero]`);if(j){o(j);let e=0;window.addEventListener(`resize`,()=>{clearTimeout(e),e=window.setTimeout(()=>o(j),120)}),document.fonts?.ready.then(()=>o(j))}if(j&&!C&&!navigator.connection?.saveData){let e=()=>m(j),t=window.requestIdleCallback,n=()=>t?t(e,{timeout:900}):setTimeout(e,150);document.readyState===`complete`?n():window.addEventListener(`load`,n,{once:!0})}g();var M=document.querySelector(`[data-bg-field]`);if(M&&!navigator.connection?.saveData){let e=()=>S(M);document.readyState===`complete`?setTimeout(e,50):window.addEventListener(`load`,()=>setTimeout(e,50),{once:!0})}var N=document.querySelector(`[data-work-tabs]`);if(N){let e=Array.from(N.querySelectorAll(`[data-tab]`)),t=Array.from(document.querySelectorAll(`[data-panel]`)),n=(n,r=!1)=>{e.forEach(e=>{let t=e.dataset.tab===n;e.setAttribute(`aria-selected`,String(t)),e.tabIndex=t?0:-1,t&&r&&e.focus()}),t.forEach(e=>{e.hidden=e.dataset.panel!==n,e.hidden||e.querySelectorAll(`[data-reveal]`).forEach(e=>e.classList.add(`is-in`))})};N.hidden=!1,document.documentElement.classList.add(`has-work-tabs`);let r=location.hash.match(/^#work-(\w+)/)?.[1];n(e.some(e=>e.dataset.tab===r)?r:e[0].dataset.tab),r&&document.getElementById(`work`)?.scrollIntoView(),e.forEach((t,r)=>{t.addEventListener(`click`,()=>{n(t.dataset.tab),history.replaceState(null,``,`#work-${t.dataset.tab}`)}),t.addEventListener(`keydown`,t=>{let i=t.key===`ArrowRight`?1:t.key===`ArrowLeft`?-1:0;if(!i)return;t.preventDefault();let a=e[(r+i+e.length)%e.length];n(a.dataset.tab,!0)})})}document.querySelectorAll(`[data-carousel]`).forEach(e=>{let t=Array.from(e.querySelectorAll(`[data-item]`)),n=e.querySelector(`[data-count]`),r=t.length,i=matchMedia(`(prefers-reduced-motion: reduce)`).matches,a=0,o=()=>{let e=innerWidth<700,i=e?.62:.78;t.forEach((t,n)=>{let o=n-a;o>r/2&&(o-=r),o<-r/2&&(o+=r);let s=Math.abs(o),c=t.offsetWidth||300;t.style.transform=`translateX(${-c/2+o*c*i}px) translateZ(${-s*(e?140:220)}px) rotateY(${-Math.sign(o)*Math.min(s,2)*24}deg)`,t.style.opacity=s>(e?1:2)?`0`:s===0?`1`:String(1-s*.25),t.style.filter=s===0?`none`:`brightness(${1-s*.25})`,t.style.zIndex=String(20-s),t.classList.toggle(`is-current`,s===0),t.setAttribute(`aria-hidden`,String(s!==0))}),n&&(n.textContent=String(a+1).padStart(2,`0`))},s=e=>{a=(e+r)%r,o()};e.querySelector(`[data-next]`)?.addEventListener(`click`,()=>{s(a+1),p()}),e.querySelector(`[data-prev]`)?.addEventListener(`click`,()=>{s(a-1),p()}),t.forEach((e,t)=>e.addEventListener(`click`,()=>{t!==a&&(s(t),p())})),e.tabIndex=0,e.addEventListener(`keydown`,e=>{e.key===`ArrowRight`&&(s(a+1),p()),e.key===`ArrowLeft`&&(s(a-1),p())});let c=null;e.addEventListener(`pointerdown`,e=>{c=e.clientX}),e.addEventListener(`pointerup`,e=>{if(c===null)return;let t=e.clientX-c;c=null,Math.abs(t)>40&&(s(a+(t<0?1:-1)),p())});let l=0,u=!0,d=!1,f=()=>{u&&!d&&!document.hidden&&s(a+1)},p=()=>{clearInterval(l),i||(l=window.setInterval(f,4500))};e.addEventListener(`pointerenter`,()=>{d=!0}),e.addEventListener(`pointerleave`,()=>{d=!1}),new IntersectionObserver(([e])=>{u=e.isIntersecting}).observe(e),t.forEach(e=>e.querySelector(`img`)?.addEventListener(`load`,o)),addEventListener(`resize`,o),o(),p()}),document.querySelectorAll(`[data-lang-switch]`).forEach(e=>{e.addEventListener(`click`,t=>{if(t.metaKey||t.ctrlKey||t.shiftKey)return;t.preventDefault(),e.classList.add(`is-switching`);let n=e.getAttribute(`href`)+(location.hash||``);setTimeout(()=>location.assign(n),matchMedia(`(prefers-reduced-motion: reduce)`).matches?0:220)})});var P=Array.from(document.querySelectorAll(`[data-nav]`)),F=P.map(e=>document.getElementById(e.dataset.nav)).filter(e=>!!e);if(F.length&&`IntersectionObserver`in window){let e=e=>P.forEach(t=>t.classList.toggle(`is-active`,t.dataset.nav===e)),t=new IntersectionObserver(t=>{let n=t.filter(e=>e.isIntersecting).sort((e,t)=>t.intersectionRatio-e.intersectionRatio)[0];n&&e(n.target.id)},{rootMargin:`-45% 0px -50% 0px`});F.forEach(e=>t.observe(e));let n=document.querySelector(`.hero`);n&&new IntersectionObserver(([t])=>t.isIntersecting&&e(null),{rootMargin:`-45% 0px -50% 0px`}).observe(n)}var I=document.querySelector(`[data-progress]`);if(I){let e=!1,t=()=>{let t=document.documentElement.scrollHeight-window.innerHeight;I.style.transform=`scaleX(${t>0?Math.min(1,window.scrollY/t):0})`,e=!1};window.addEventListener(`scroll`,()=>{e||(e=!0,requestAnimationFrame(t))},{passive:!0}),t()}var L=document.querySelector(`[data-lightbox]`),R=Array.from(document.querySelectorAll(`img[data-zoom]`));if(L&&R.length&&typeof L.showModal==`function`){let e=L.querySelector(`[data-lightbox-frame]`),t=L.querySelector(`[data-lightbox-cap]`),n=0,r=e=>(e.getAttribute(`srcset`)||``).split(`,`).map(e=>e.trim().split(/\s+/)).filter(e=>e[0]).map(([e,t])=>({url:e,w:parseInt(t)||0})).sort((e,t)=>t.w-e.w)[0]?.url||e.currentSrc||e.src,i=i=>{n=(i+R.length)%R.length;let a=R[n],o=new Image;o.className=`lightbox__img`,o.alt=a.alt,o.src=r(a),e.replaceChildren(o),t.textContent=`${String(n+1).padStart(2,`0`)} / ${String(R.length).padStart(2,`0`)}${a.alt?` — `+a.alt:``}`};R.forEach((e,t)=>{e.tabIndex=0,e.setAttribute(`role`,`button`),e.addEventListener(`click`,()=>{i(t),L.showModal()}),e.addEventListener(`keydown`,e=>{(e.key===`Enter`||e.key===` `)&&(e.preventDefault(),i(t),L.showModal())})}),L.querySelector(`[data-lightbox-close]`)?.addEventListener(`click`,()=>L.close()),L.querySelector(`[data-lightbox-prev]`)?.addEventListener(`click`,()=>i(n-1)),L.querySelector(`[data-lightbox-next]`)?.addEventListener(`click`,()=>i(n+1)),L.addEventListener(`click`,t=>{(t.target===L||t.target===e)&&L.close()}),L.addEventListener(`keydown`,e=>{e.key===`ArrowRight`&&i(n+1),e.key===`ArrowLeft`&&i(n-1)});let a=null;L.addEventListener(`pointerdown`,e=>{a=e.clientX}),L.addEventListener(`pointerup`,e=>{if(a===null)return;let t=e.clientX-a;a=null,Math.abs(t)>50&&i(n+(t<0?1:-1))})}