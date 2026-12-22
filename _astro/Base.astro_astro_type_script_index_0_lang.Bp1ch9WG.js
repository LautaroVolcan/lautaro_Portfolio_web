var e=[{id:`VSR_L`,box:[.636,.205,.76,.39],depth:.84},{id:`VSR_R`,box:[.768,.205,.895,.39],depth:.84},{id:`MOUTH`,box:[.715,.47,.822,.548],depth:.76},{id:`EAR_L`,box:[.614,.35,.66,.505],depth:.54},{id:`EAR_R`,box:[.892,.35,.93,.505],depth:.59},{id:`NECK`,box:[.705,.62,.83,.85],depth:.46},{id:`CROWN`,box:[.7,.05,.86,.2],depth:.78}],t={w:2720,h:1530},n={x:.765,y:.3},r={x0:.58,y0:.02,x1:.97,y1:.95},i=.018,a=650,o=6,s=`#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,c=`#version 300 es
precision highp float;
uniform vec2 u_res;        // css px of the hero
uniform float u_dpr;
uniform vec4 u_cover;      // scale, offsetX, offsetY (css px), bottom-fade end (css px)
uniform vec2 u_par;        // parallax, -1..1
uniform float u_time;
uniform float u_dissolve;  // 0 at rest; rises during the intro and on scroll
uniform float u_dim;       // overall brightness (scroll, mobile)
uniform vec3 u_light;      // css px of the light (cursor) + strength
uniform vec4 u_rects[${o}]; // active tracker boxes, css px (x0, y0, x1, y1)
uniform float u_rectOn[${o}];
uniform float u_anyBox;    // 0..1: is any box showing
uniform sampler2D u_photo;
uniform sampler2D u_depth; // r: depth (blurred), g: mask, b: wide-blurred mask (distance to the edge)
out vec4 o;

vec2 toImg(vec2 sp) { return (sp - u_cover.yz) / (u_cover.x * vec2(${t.w}.0, ${t.h}.0)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { return vnoise(p) * 0.6 + vnoise(p * 2.03 + 7.1) * 0.3 + vnoise(p * 4.1 + 3.3) * 0.1; }
vec2 parallaxUV(vec2 uv) {
  float d = texture(u_depth, uv).r;
  vec2 q = uv - u_par * ${i} * (d - 0.55);
  d = texture(u_depth, q).r;
  return uv - u_par * ${i} * (d - 0.55);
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
  for (int i = 0; i < ${o}; i++) {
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
}`;function l(l){let u=l.querySelector(`[data-hero-gl]`),d=l.querySelector(`[data-hero-hud]`);if(!u||!d)return;let f=document.documentElement,p=u.getContext(`webgl2`,{antialias:!1,alpha:!0,premultipliedAlpha:!0,powerPreference:`high-performance`}),m=d.getContext(`2d`);if(!p||!m)return;let h=(e,t)=>{let n=p.createShader(e);if(p.shaderSource(n,t),p.compileShader(n),!p.getShaderParameter(n,p.COMPILE_STATUS))throw Error(p.getShaderInfoLog(n)||`shader`);return n},g,_={};try{if(g=p.createProgram(),p.attachShader(g,h(p.VERTEX_SHADER,s)),p.attachShader(g,h(p.FRAGMENT_SHADER,c)),p.linkProgram(g),!p.getProgramParameter(g,p.LINK_STATUS))throw Error(p.getProgramInfoLog(g)||`link`);let e=p.getProgramParameter(g,p.ACTIVE_UNIFORMS);for(let t=0;t<e;t++){let e=p.getActiveUniform(g,t).name.replace(/\[0\]$/,``);_[e]=p.getUniformLocation(g,e)}}catch(e){console.warn(`[hero] WebGL2 shaders failed, keeping the still image.`,e);return}let v=p.createVertexArray(),y=(e,t)=>{let n=p.createTexture();return p.bindTexture(p.TEXTURE_2D,n),p.texImage2D(p.TEXTURE_2D,0,p.RGBA,p.RGBA,p.UNSIGNED_BYTE,e),t&&p.generateMipmap(p.TEXTURE_2D),p.texParameteri(p.TEXTURE_2D,p.TEXTURE_MIN_FILTER,t?p.LINEAR_MIPMAP_LINEAR:p.LINEAR),p.texParameteri(p.TEXTURE_2D,p.TEXTURE_MAG_FILTER,p.LINEAR),p.texParameteri(p.TEXTURE_2D,p.TEXTURE_WRAP_S,p.CLAMP_TO_EDGE),p.texParameteri(p.TEXTURE_2D,p.TEXTURE_WRAP_T,p.CLAMP_TO_EDGE),n},b={W:0,H:0,dpr:1,mobile:!1,maxY:0,cover:{s:1,x:0,y:0,bottom:0},ptr:{x:-9999,y:-9999,tx:0,ty:0,inside:!1,touch:!1,last:0,k:0,tapUntil:0},par:{x:0,y:0},light:{x:0,y:0},anyBox:0,scroll:0,visible:!0,running:!1,start:0},x=()=>{let e=l.getBoundingClientRect();b.W=Math.round(e.width),b.H=Math.round(e.height),b.mobile=b.W<900,b.dpr=Math.min(window.devicePixelRatio||1,1.5),u.width=Math.round(b.W*b.dpr),u.height=Math.round(b.H*b.dpr);let r=Math.min(window.devicePixelRatio||1,2);d.width=Math.round(b.W*r),d.height=Math.round(b.H*r);let{W:i,H:a}=b;if(b.mobile){let r=Math.min(a*.4/(.8*t.h),i*.62/(.31*t.w)),o=80-.03*t.h*r,s=l.querySelector(`.hero__copy`)?.getBoundingClientRect();b.maxY=s?s.top-e.top-14:a,b.cover={s:r,x:i*.5-n.x*t.w*r,y:o,bottom:Math.min(o+.86*t.h*r,b.maxY+60)}}else{b.maxY=a;let e=Math.max(i/t.w,a/t.h),n=(a-t.h*e)*.3;b.cover={s:e,x:i-t.w*e,y:n,bottom:n+t.h*e}}},S=(e,n,r)=>{let{s:a,x:o,y:s}=b.cover,c=b.par.x*i*(r-.55),l=b.par.y*i*(r-.55);return{x:o+(e+c)*t.w*a,y:s+(n+l)*t.h*a}},C=e=>{let t=S(e.box[0],e.box[1],e.depth),n=S(e.box[2],e.box[3],e.depth);return{x0:t.x,y0:t.y,x1:n.x,y1:n.y}},w=e=>{let t=C(e);return t.y0>100&&t.y1<b.maxY-18},T=new Map,E=t=>{let n=b.ptr,r=n.inside&&!n.touch||t<n.tapUntil,i=n.tx,o=n.ty;for(let n of e){if(!w(n)){T.delete(n.id);continue}let e=C(n),s=r&&i>e.x0-10&&i<e.x1+10&&o>e.y0-10&&o<e.y1+10,c=T.get(n.id);s?c?c.leftAt!==1/0&&(t-c.leftAt>a&&(c.born=t,c.seed=Math.random()),c.leftAt=1/0):T.set(n.id,{f:n,born:t,leftAt:1/0,seed:Math.random()}):c&&c.leftAt===1/0&&(c.leftAt=t),c&&c.leftAt!==1/0&&t-c.leftAt>1e3&&T.delete(n.id)}},D=e=>1-(1-Math.min(1,Math.max(0,e)))**3,O=e=>e.toFixed(4).slice(1),k=`rgba(243, 221, 212,`,A=`#d2473f`,j=(e,t)=>{let n=d.width/b.W;m.setTransform(n,0,0,n,0,0),m.clearRect(0,0,b.W,b.H);let r=[];if(t<=.01)return r;m.font=`500 ${b.mobile?9:10}px "IBM Plex Mono", ui-monospace, monospace`;let i=e/1e3,o=[];for(let n of T.values()){let s=(e-n.born)/1e3,c=D(s/.35),l=n.leftAt===1/0?1:1-Math.min(1,Math.max(0,e-n.leftAt-a)/350),u=Math.min(1,s/.1)*l*t;if(u<=.01)continue;let d=C(n.f),f=(1-c)*5+.5,p=Math.sin(i*7.3+n.seed*50)*f,h=Math.cos(i*6.1+n.seed*30)*f,g=(1-c)*.4,_=d.x1-d.x0,v=d.y1-d.y0,y=d.x0-_*g+p,x=d.y0-v*g+h,S=d.x1+_*g+p,w=d.y1+v*g+h;r.push({rect:[y,x,S,w],on:c*l}),o.push({x:(y+S)/2,y:(x+w)/2,on:u}),m.strokeStyle=`${k}${.55*u})`,m.lineWidth=1,m.strokeRect(Math.round(y)+.5,Math.round(x)+.5,Math.round(S-y),Math.round(w-x));let T=Math.min(12,(S-y)*.25,(w-x)*.25);m.strokeStyle=A,m.globalAlpha=u,m.lineWidth=1.5,m.beginPath();for(let[e,t,n,r]of[[y,x,1,1],[S,x,-1,1],[y,w,1,-1],[S,w,-1,-1]])m.moveTo(e,t+r*T),m.lineTo(e,t),m.lineTo(e+n*T,t);m.stroke(),m.globalAlpha=1;let[E,j,M,N]=n.f.box,P=`${n.f.id}  ${O((E+M)/2+b.par.x*.001)} ${O((j+N)/2+b.par.y*.001)}`;m.fillStyle=`${k}${.8*u})`,m.fillText(P.slice(0,Math.ceil(P.length*Math.min(1,s/.45))),y,x-6),s>.45&&!b.mobile&&(m.fillStyle=`${k}${.42*u})`,m.fillText(`conf ${(.9+.08*Math.sin(i*2+n.seed*9)).toFixed(2)}`,y,w+13))}if(o.length>1){m.lineWidth=1;for(let e=0;e<o.length-1;e++){let t=o[e],n=o[e+1];m.strokeStyle=`${k}${.25*Math.min(t.on,n.on)})`,m.beginPath(),m.moveTo(t.x,t.y),m.lineTo(n.x,n.y),m.stroke()}}for(let e of o)m.fillStyle=`${k}${.85*e.on})`,m.fillRect(e.x-1.5,e.y-1.5,3,3);let s=b.ptr;if(s.k>.02){let e=s.k*t;m.strokeStyle=A,m.globalAlpha=e,m.lineWidth=1.25,m.beginPath();for(let[e,t]of[[-1,-1],[1,-1],[-1,1],[1,1]]){let n=s.x+e*14,r=s.y+t*14;m.moveTo(n,r-t*5),m.lineTo(n,r),m.lineTo(n-e*5,r)}m.stroke(),m.globalAlpha=1,m.fillStyle=`${k}${.6*e})`,m.fillText(`x ${String(Math.round(s.x)).padStart(4,`0`)}  y ${String(Math.round(s.y)).padStart(4,`0`)}`,s.x+14+6,s.y-14+8)}return r},M=(e,t,n)=>e+(t-e)*n,N,P,F=e=>{if(b.running=!1,!b.visible||document.hidden)return;let t=(e-b.start)/1e3,{W:i,H:a,ptr:s}=b,c=s.inside&&!s.touch&&e-s.last<4e3;s.x=M(s.x,s.tx,.25),s.y=M(s.y,s.ty,.25);let l=S(r.x0,r.y0,.7),d=S(r.x1,r.y1,.7),m=c&&s.tx>l.x&&s.tx<d.x&&s.ty>l.y&&s.ty<Math.min(d.y,b.maxY);s.k=M(s.k,+!!m,.12);let h=S(n.x,n.y,.8),y=c?Math.max(-1,Math.min(1,(s.tx-h.x)/(i*.45))):Math.sin(t*.32)*.45,x=c?Math.max(-1,Math.min(1,(s.ty-h.y)/(a*.5))):Math.cos(t*.27)*.3;b.par.x=M(b.par.x,y,.045),b.par.y=M(b.par.y,x,.045);let C=c?s.x:h.x+Math.sin(t*.4)*i*.12,w=c?s.y:h.y-a*.15+Math.cos(t*.33)*a*.08;b.light.x=M(b.light.x||C,C,.1),b.light.y=M(b.light.y||w,w,.1);let T=Math.min(1,t/2.2),O=b.scroll,k=Math.max((1-D(T))*.95,O*1.1),A=(b.mobile?.9:1)*(1-O*.6);E(e);let F=j(e,Math.max(0,1-O*2.2)*Math.min(1,t/1.2));b.anyBox=M(b.anyBox,F.length?Math.max(...F.map(e=>e.on)):0,.15),p.bindVertexArray(v),p.viewport(0,0,u.width,u.height),p.clearColor(0,0,0,0),p.clear(p.COLOR_BUFFER_BIT),p.useProgram(g),p.uniform2f(_.u_res,i,a),p.uniform1f(_.u_dpr,b.dpr),p.uniform4f(_.u_cover,b.cover.s,b.cover.x,b.cover.y,b.cover.bottom),p.uniform2f(_.u_par,b.par.x,b.par.y),p.uniform1f(_.u_time,t),p.uniform1f(_.u_dissolve,k),p.uniform1f(_.u_dim,A),p.uniform3f(_.u_light,b.light.x,b.light.y,.35+.65*!!c);let L=new Float32Array(24),R=new Float32Array(o);F.slice(0,o).forEach((e,t)=>{L.set(e.rect,t*4),R[t]=e.on*(1-O)}),p.uniform4fv(_.u_rects,L),p.uniform1fv(_.u_rectOn,R),p.uniform1f(_.u_anyBox,b.anyBox*(1-O)),p.activeTexture(p.TEXTURE0),p.bindTexture(p.TEXTURE_2D,N),p.uniform1i(_.u_photo,0),p.activeTexture(p.TEXTURE1),p.bindTexture(p.TEXTURE_2D,P),p.uniform1i(_.u_depth,1),p.drawArrays(p.TRIANGLES,0,3),p.bindVertexArray(null),f.classList.contains(`hero-gl-on`)||f.classList.add(`hero-gl-on`),I()},I=()=>{!b.running&&N&&(b.running=!0,requestAnimationFrame(F))},L=e=>{let t=l.getBoundingClientRect(),n=b.ptr;return n.tx=e.clientX-t.left,n.ty=e.clientY-t.top,n.x<-9e3&&(n.x=n.tx,n.y=n.ty),t};window.addEventListener(`pointermove`,e=>{let t=b.ptr;if(t.touch=e.pointerType===`touch`,t.touch)return;let n=L(e);t.inside=t.tx>=0&&t.ty>=0&&t.tx<=n.width&&t.ty<=n.height&&!e.target?.closest?.(`a, button, .site-header`),t.last=performance.now()},{passive:!0}),l.addEventListener(`pointerdown`,e=>{e.pointerType!==`touch`||e.target?.closest?.(`a, button`)||(b.ptr.touch=!0,L(e),b.ptr.tapUntil=performance.now()+1200)},{passive:!0}),document.documentElement.addEventListener(`mouseleave`,()=>{b.ptr.inside=!1});let R=()=>{let e=l.getBoundingClientRect();b.scroll=Math.min(1,Math.max(0,-e.top/(e.height*.85)))};window.addEventListener(`scroll`,R,{passive:!0});let z=0;window.addEventListener(`resize`,()=>{clearTimeout(z),z=window.setTimeout(()=>{x(),I()},150)}),new IntersectionObserver(([e])=>{b.visible=e.isIntersecting,I()}).observe(l),document.addEventListener(`visibilitychange`,I);let B=e=>new Promise((t,n)=>{let r=new Image;r.crossOrigin=`anonymous`,r.decoding=`async`,r.onload=()=>t(r),r.onerror=n,r.src=e}),V=l.querySelector(`.hero__still`),H=V?.currentSrc||V?.src||`/hero/robot-2400.webp`,U=new URL(l.dataset.depth||`/hero/robot-depth.png`,document.baseURI).href;Promise.all([B(H),B(U)]).then(([e,t])=>{p.pixelStorei(p.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),N=y(e,!0),P=y(t,!1),x(),R(),b.start=performance.now(),I()}).catch(e=>console.warn(`[hero] could not load the robot images`,e))}var u=`#%&*+=<>/\\|{}[]?!$@0123456789ABCDEFGHJKLMNPQRSTUVWXYZ`;function d(){let e=Array.from(document.querySelectorAll(`[data-decode]`));if(!e.length||window.matchMedia(`(prefers-reduced-motion: reduce)`).matches||!(`IntersectionObserver`in window))return;let t=e=>{let t=e.textContent??``;if(!t.trim())return;let n=Math.min(1100,260+t.length*32),r=Number(e.dataset.decodeDelay||0),{width:i,height:a}=e.getBoundingClientRect(),o=getComputedStyle(e).display;o===`inline`&&(e.style.display=`inline-block`),e.style.minWidth=`${i}px`,e.style.minHeight=`${a}px`;let s=document.createElement(`span`);s.className=`sr-only`,s.textContent=t;let c=document.createElement(`span`);c.setAttribute(`aria-hidden`,`true`),c.className=`decoding`,e.replaceChildren(s,c);let l=Array.from(t,(e,n)=>n/Math.max(1,t.length-1)*.75+Math.random()*.25),d=0,f=0,p=Array.from(t,()=>u[Math.random()*53|0]),m=i=>{d||=i+r;let a=(i-d)/n;if(i-f>50&&(p=p.map(()=>u[Math.random()*53|0]),f=i),a>=1){e.textContent=t,e.style.minWidth=e.style.minHeight=``,o===`inline`&&(e.style.display=``);return}let s=``;for(let e=0;e<t.length;e++){let n=t[e];n===` `||a>=l[e]?s+=n===`<`?`&lt;`:n===`&`?`&amp;`:n:s+=`<i>${p[e].replace(`<`,`&lt;`).replace(`>`,`&gt;`).replace(`&`,`&amp;`)}</i>`}c.innerHTML=s,requestAnimationFrame(m)};requestAnimationFrame(m)},n=new IntersectionObserver(e=>e.forEach(e=>{e.isIntersecting&&(n.unobserve(e.target),t(e.target))}),{rootMargin:`0px 0px -10% 0px`});e.forEach(e=>n.observe(e))}var f=[`glyphs`,`contours`,`signal`,`grid`],p=`glyphs`,m=`+=<>/\\|*#%&@$?!0123456789ABCDEFXYZ:;~^`,h=`#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,g=`#version 300 es
precision highp float;
uniform vec2 u_res;      // css px
uniform float u_dpr;
uniform vec3 u_mouse;    // css px + strength (fades out when the mouse stops)
uniform float u_time;
uniform float u_scroll;  // css px
uniform int u_mode;
uniform sampler2D u_atlas;
uniform float u_nGlyphs;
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
  float near = exp(-dist * dist / (2.0 * 160.0 * 160.0)) * u_mouse.z;
  float t = u_time;
  vec3 col = vec3(0.0);
  float a = 0.0;

  if (u_mode == 0) {
    // glyphs
    float cell = 22.0;
    vec2 id = floor(pp / cell);
    vec2 lc = fract(pp / cell);
    float seed = hash(id);
    float shown = step(seed, 0.22 + 0.7 * near);
    float rate = mix(0.12, 14.0, near);
    float g = floor(hash(id + floor(t * rate + seed * 10.0)) * u_nGlyphs);
    vec2 guv = (lc - 0.5) * 1.15 + 0.5;
    float ink = 0.0;
    if (guv.x > 0.0 && guv.x < 1.0 && guv.y > 0.0 && guv.y < 1.0) ink = texture(u_atlas, vec2((g + guv.x) / u_nGlyphs, guv.y)).r;
    float far = 0.07 + 0.05 * step(0.97, hash(id + floor(t * 0.5)));   // the odd glyph flickers on its own
    a = ink * shown * mix(far, 0.85, near);
    col = mix(CREAM, RED, smoothstep(0.25, 0.8, near) * step(0.45, hash(id * 1.3 + floor(t * rate))));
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
  o = vec4(col * a, a);
}`;function _(e){let t=new URLSearchParams(location.search),n=t.get(`bg`),r=n&&f.includes(n)?n:p,i=e.getContext(`webgl2`,{antialias:!1,alpha:!0,premultipliedAlpha:!0});if(!i)return;let a=window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,o=(e,t)=>{let n=i.createShader(e);if(i.shaderSource(n,t),i.compileShader(n),!i.getShaderParameter(n,i.COMPILE_STATUS))throw Error(i.getShaderInfoLog(n)||`shader`);return n},s=i.createProgram();try{if(i.attachShader(s,o(i.VERTEX_SHADER,h)),i.attachShader(s,o(i.FRAGMENT_SHADER,g)),i.linkProgram(s),!i.getProgramParameter(s,i.LINK_STATUS))throw Error(i.getProgramInfoLog(s)||`link`)}catch(e){console.warn(`[bg] WebGL2 failed`,e);return}let c=e=>i.getUniformLocation(s,e),l={res:c(`u_res`),dpr:c(`u_dpr`),mouse:c(`u_mouse`),time:c(`u_time`),scroll:c(`u_scroll`),mode:c(`u_mode`),atlas:c(`u_atlas`),n:c(`u_nGlyphs`)},u=i.createVertexArray(),d=i.createTexture(),_=()=>{let e=document.createElement(`canvas`);e.width=1824,e.height=48;let t=e.getContext(`2d`);t.fillStyle=`#000`,t.fillRect(0,0,e.width,e.height),t.fillStyle=`#fff`,t.font=`500 ${48*.62}px "IBM Plex Mono", ui-monospace, monospace`,t.textAlign=`center`,t.textBaseline=`middle`,[...m].forEach((e,n)=>t.fillText(e,n*48+24,25)),i.bindTexture(i.TEXTURE_2D,d),i.texImage2D(i.TEXTURE_2D,0,i.RGBA,i.RGBA,i.UNSIGNED_BYTE,e),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MAG_FILTER,i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE)};_(),document.fonts?.load(`500 30px "IBM Plex Mono"`).then(()=>{_(),x()}).catch(()=>{});let v={W:0,H:0,dpr:1,mx:-9999,my:-9999,tx:-9999,ty:-9999,k:0,last:0,running:!1,start:performance.now(),lastDraw:0},y=()=>{v.W=window.innerWidth,v.H=window.innerHeight,v.dpr=Math.min(window.devicePixelRatio||1,1.5),e.width=Math.round(v.W*v.dpr),e.height=Math.round(v.H*v.dpr)};y();let b=t=>{if(v.running=!1,document.hidden)return;let n=t-v.last<2500;!n&&t-v.lastDraw<32?x():(v.lastDraw=t,v.mx+=(v.tx-v.mx)*.2,v.my+=(v.ty-v.my)*.2,v.k+=(+!!n-v.k)*(n?.15:.03),i.viewport(0,0,e.width,e.height),i.clearColor(0,0,0,0),i.clear(i.COLOR_BUFFER_BIT),i.useProgram(s),i.bindVertexArray(u),i.uniform2f(l.res,v.W,v.H),i.uniform1f(l.dpr,v.dpr),i.uniform3f(l.mouse,v.mx,v.my,v.k),i.uniform1f(l.time,a?0:(t-v.start)/1e3),i.uniform1f(l.scroll,window.scrollY),i.uniform1i(l.mode,f.indexOf(r)),i.activeTexture(i.TEXTURE0),i.bindTexture(i.TEXTURE_2D,d),i.uniform1i(l.atlas,0),i.uniform1f(l.n,38),i.drawArrays(i.TRIANGLES,0,3),(!a||Math.abs(v.k)>.01)&&x())},x=()=>{v.running||(v.running=!0,requestAnimationFrame(b))};if(window.addEventListener(`pointermove`,e=>{e.pointerType!==`touch`&&(v.tx=e.clientX,v.ty=e.clientY,v.mx<-9e3&&(v.mx=v.tx,v.my=v.ty),v.last=performance.now(),x())},{passive:!0}),window.addEventListener(`pointerdown`,e=>{e.pointerType===`touch`&&(v.tx=v.mx=e.clientX,v.ty=v.my=e.clientY,v.last=performance.now(),x())},{passive:!0}),window.addEventListener(`scroll`,x,{passive:!0}),window.addEventListener(`resize`,()=>{y(),x()}),document.addEventListener(`visibilitychange`,x),document.documentElement.classList.add(`has-bg-field`),x(),t.has(`bgdemo`)){let e=document.createElement(`div`);e.className=`bg-demo mono`,f.forEach(t=>{let n=document.createElement(`button`);n.type=`button`,n.textContent=t,n.setAttribute(`aria-pressed`,String(t===r)),n.addEventListener(`click`,()=>{r=t,e.querySelectorAll(`button`).forEach(e=>e.setAttribute(`aria-pressed`,String(e===n))),x()}),e.append(n)}),document.body.append(e)}}var v=window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,y=document.querySelector(`[data-header]`),b=()=>y?.classList.toggle(`is-scrolled`,window.scrollY>24);b(),window.addEventListener(`scroll`,b,{passive:!0});var x=document.querySelector(`[data-menu-toggle]`),S=document.getElementById(`site-nav`),C=e=>{S?.classList.toggle(`is-open`,e),x?.setAttribute(`aria-expanded`,String(e)),document.documentElement.classList.toggle(`menu-open`,e)};x?.addEventListener(`click`,()=>C(!S?.classList.contains(`is-open`))),S?.querySelectorAll(`a`).forEach(e=>e.addEventListener(`click`,()=>C(!1))),document.addEventListener(`keydown`,e=>{e.key===`Escape`&&S?.classList.contains(`is-open`)&&(C(!1),x?.focus())}),window.matchMedia(`(min-width: 721px)`).addEventListener(`change`,e=>{e.matches&&C(!1)}),v||document.querySelectorAll(`.blocks > *, .case__row, .next`).forEach(e=>{e.getBoundingClientRect().top>window.innerHeight&&e.setAttribute(`data-reveal`,``)});var w=document.querySelectorAll(`[data-reveal]`);if(`IntersectionObserver`in window&&!v){let e=new IntersectionObserver(t=>t.forEach(t=>{t.isIntersecting&&(t.target.classList.add(`is-in`),e.unobserve(t.target))}),{rootMargin:`0px 0px -8% 0px`});w.forEach(t=>e.observe(t))}else w.forEach(e=>e.classList.add(`is-in`));var T=document.querySelector(`[data-timecode]`);if(T&&!v){let e=performance.now(),t=e=>String(e).padStart(2,`0`),n=``,r=i=>{let a=Math.floor((i-e)/1e3*25),o=a%25,s=Math.floor(a/25)%60,c=Math.floor(a/1500)%60,l=Math.floor(a/9e4),u=`${t(l)}:${t(c)}:${t(s)}:${t(o)}`;u!==n&&(T.textContent=n=u),requestAnimationFrame(r)};requestAnimationFrame(r)}document.querySelectorAll(`[data-copy]`).forEach(e=>{e.addEventListener(`click`,async()=>{try{await navigator.clipboard.writeText(e.dataset.copy??``);let t=e.textContent;e.textContent=e.dataset.copied||`Copied ✓`,setTimeout(()=>e.textContent=t,1800)}catch{window.location.href=`mailto:${e.dataset.copy}`}})}),window.matchMedia(`(hover: hover)`).matches&&document.querySelectorAll(`[data-card]`).forEach(e=>{let t=e.querySelector(`[data-card-loop]`);t&&(e.addEventListener(`mouseenter`,()=>{t.play().then(()=>t.classList.add(`is-playing`)).catch(()=>{})}),e.addEventListener(`mouseleave`,()=>{t.pause(),t.classList.remove(`is-playing`)}))});var E=document.querySelector(`[data-robot-hero]`);if(E&&!v&&!navigator.connection?.saveData){let e=()=>l(E),t=window.requestIdleCallback,n=()=>t?t(e,{timeout:900}):setTimeout(e,150);document.readyState===`complete`?n():window.addEventListener(`load`,n,{once:!0})}d();var D=document.querySelector(`[data-bg-field]`);if(D&&!navigator.connection?.saveData){let e=()=>_(D);document.readyState===`complete`?setTimeout(e,50):window.addEventListener(`load`,()=>setTimeout(e,50),{once:!0})}var O=document.querySelector(`[data-work-tabs]`);if(O){let e=Array.from(O.querySelectorAll(`[data-tab]`)),t=Array.from(document.querySelectorAll(`[data-panel]`)),n=(n,r=!1)=>{e.forEach(e=>{let t=e.dataset.tab===n;e.setAttribute(`aria-selected`,String(t)),e.tabIndex=t?0:-1,t&&r&&e.focus()}),t.forEach(e=>{e.hidden=e.dataset.panel!==n,e.hidden||e.querySelectorAll(`[data-reveal]`).forEach(e=>e.classList.add(`is-in`))})};O.hidden=!1,document.documentElement.classList.add(`has-work-tabs`);let r=location.hash.match(/^#work-(\w+)/)?.[1];n(e.some(e=>e.dataset.tab===r)?r:e[0].dataset.tab),r&&document.getElementById(`work`)?.scrollIntoView(),e.forEach((t,r)=>{t.addEventListener(`click`,()=>{n(t.dataset.tab),history.replaceState(null,``,`#work-${t.dataset.tab}`)}),t.addEventListener(`keydown`,t=>{let i=t.key===`ArrowRight`?1:t.key===`ArrowLeft`?-1:0;if(!i)return;t.preventDefault();let a=e[(r+i+e.length)%e.length];n(a.dataset.tab,!0)})})}document.querySelectorAll(`[data-carousel]`).forEach(e=>{let t=Array.from(e.querySelectorAll(`[data-item]`)),n=e.querySelector(`[data-count]`),r=t.length,i=matchMedia(`(prefers-reduced-motion: reduce)`).matches,a=0,o=()=>{let e=innerWidth<700,i=e?.62:.78;t.forEach((t,n)=>{let o=n-a;o>r/2&&(o-=r),o<-r/2&&(o+=r);let s=Math.abs(o),c=t.offsetWidth||300;t.style.transform=`translateX(${-c/2+o*c*i}px) translateZ(${-s*(e?140:220)}px) rotateY(${-Math.sign(o)*Math.min(s,2)*24}deg)`,t.style.opacity=s>(e?1:2)?`0`:s===0?`1`:String(1-s*.25),t.style.filter=s===0?`none`:`brightness(${1-s*.25})`,t.style.zIndex=String(20-s),t.classList.toggle(`is-current`,s===0),t.setAttribute(`aria-hidden`,String(s!==0))}),n&&(n.textContent=String(a+1).padStart(2,`0`))},s=e=>{a=(e+r)%r,o()};e.querySelector(`[data-next]`)?.addEventListener(`click`,()=>{s(a+1),p()}),e.querySelector(`[data-prev]`)?.addEventListener(`click`,()=>{s(a-1),p()}),t.forEach((e,t)=>e.addEventListener(`click`,()=>{t!==a&&(s(t),p())})),e.tabIndex=0,e.addEventListener(`keydown`,e=>{e.key===`ArrowRight`&&(s(a+1),p()),e.key===`ArrowLeft`&&(s(a-1),p())});let c=null;e.addEventListener(`pointerdown`,e=>{c=e.clientX}),e.addEventListener(`pointerup`,e=>{if(c===null)return;let t=e.clientX-c;c=null,Math.abs(t)>40&&(s(a+(t<0?1:-1)),p())});let l=0,u=!0,d=!1,f=()=>{u&&!d&&!document.hidden&&s(a+1)},p=()=>{clearInterval(l),i||(l=window.setInterval(f,4500))};e.addEventListener(`pointerenter`,()=>{d=!0}),e.addEventListener(`pointerleave`,()=>{d=!1}),new IntersectionObserver(([e])=>{u=e.isIntersecting}).observe(e),t.forEach(e=>e.querySelector(`img`)?.addEventListener(`load`,o)),addEventListener(`resize`,o),o(),p()}),document.querySelectorAll(`[data-lang-switch]`).forEach(e=>{e.addEventListener(`click`,t=>{if(t.metaKey||t.ctrlKey||t.shiftKey)return;t.preventDefault(),e.classList.add(`is-switching`);let n=e.getAttribute(`href`)+(location.hash||``);setTimeout(()=>location.assign(n),matchMedia(`(prefers-reduced-motion: reduce)`).matches?0:220)})});var k=Array.from(document.querySelectorAll(`[data-nav]`)),A=k.map(e=>document.getElementById(e.dataset.nav)).filter(e=>!!e);if(A.length&&`IntersectionObserver`in window){let e=e=>k.forEach(t=>t.classList.toggle(`is-active`,t.dataset.nav===e)),t=new IntersectionObserver(t=>{let n=t.filter(e=>e.isIntersecting).sort((e,t)=>t.intersectionRatio-e.intersectionRatio)[0];n&&e(n.target.id)},{rootMargin:`-45% 0px -50% 0px`});A.forEach(e=>t.observe(e));let n=document.querySelector(`.hero`);n&&new IntersectionObserver(([t])=>t.isIntersecting&&e(null),{rootMargin:`-45% 0px -50% 0px`}).observe(n)}var j=document.querySelector(`[data-progress]`);if(j){let e=!1,t=()=>{let t=document.documentElement.scrollHeight-window.innerHeight;j.style.transform=`scaleX(${t>0?Math.min(1,window.scrollY/t):0})`,e=!1};window.addEventListener(`scroll`,()=>{e||(e=!0,requestAnimationFrame(t))},{passive:!0}),t()}var M=document.querySelector(`[data-lightbox]`),N=Array.from(document.querySelectorAll(`img[data-zoom]`));if(M&&N.length&&typeof M.showModal==`function`){let e=M.querySelector(`[data-lightbox-frame]`),t=M.querySelector(`[data-lightbox-cap]`),n=0,r=e=>(e.getAttribute(`srcset`)||``).split(`,`).map(e=>e.trim().split(/\s+/)).filter(e=>e[0]).map(([e,t])=>({url:e,w:parseInt(t)||0})).sort((e,t)=>t.w-e.w)[0]?.url||e.currentSrc||e.src,i=i=>{n=(i+N.length)%N.length;let a=N[n],o=new Image;o.className=`lightbox__img`,o.alt=a.alt,o.src=r(a),e.replaceChildren(o),t.textContent=`${String(n+1).padStart(2,`0`)} / ${String(N.length).padStart(2,`0`)}${a.alt?` — `+a.alt:``}`};N.forEach((e,t)=>{e.tabIndex=0,e.setAttribute(`role`,`button`),e.addEventListener(`click`,()=>{i(t),M.showModal()}),e.addEventListener(`keydown`,e=>{(e.key===`Enter`||e.key===` `)&&(e.preventDefault(),i(t),M.showModal())})}),M.querySelector(`[data-lightbox-close]`)?.addEventListener(`click`,()=>M.close()),M.querySelector(`[data-lightbox-prev]`)?.addEventListener(`click`,()=>i(n-1)),M.querySelector(`[data-lightbox-next]`)?.addEventListener(`click`,()=>i(n+1)),M.addEventListener(`click`,t=>{(t.target===M||t.target===e)&&M.close()}),M.addEventListener(`keydown`,e=>{e.key===`ArrowRight`&&i(n+1),e.key===`ArrowLeft`&&i(n-1)});let a=null;M.addEventListener(`pointerdown`,e=>{a=e.clientX}),M.addEventListener(`pointerup`,e=>{if(a===null)return;let t=e.clientX-a;a=null,Math.abs(t)>50&&i(n+(t<0?1:-1))})}