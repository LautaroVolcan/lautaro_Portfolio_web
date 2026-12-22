var e=[{id:`VSR_L`,box:[.636,.205,.76,.39],depth:.84},{id:`VSR_R`,box:[.768,.205,.895,.39],depth:.84},{id:`MOUTH`,box:[.715,.47,.822,.548],depth:.76},{id:`EAR_L`,box:[.614,.35,.66,.505],depth:.54},{id:`EAR_R`,box:[.892,.35,.93,.505],depth:.59},{id:`NECK`,box:[.705,.62,.83,.85],depth:.46},{id:`CROWN`,box:[.7,.05,.86,.2],depth:.78}],t={w:2720,h:1530},n={x:.765,y:.3},r=.018,i=4,a=6,o=`#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,s=`
precision highp float;
uniform vec2 u_res;        // css px of the hero
uniform vec4 u_cover;      // scale, offsetX, offsetY (css px), image bottom-fade start (css px)
uniform vec2 u_par;        // parallax, -1..1
uniform float u_time;
uniform sampler2D u_photo;
uniform sampler2D u_depth; // r: depth (blurred), g: mask, b: wide-blurred mask

vec2 toImg(vec2 sp) { return (sp - u_cover.yz) / (u_cover.x * vec2(${t.w}.0, ${t.h}.0)); }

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
  vec2 q = uv - u_par * ${r} * (d - 0.55);
  d = texture(u_depth, q).r;
  return uv - u_par * ${r} * (d - 0.55);
}
bool inImg(vec2 uv) { return uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0; }
`,c=`#version 300 es
${s}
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
}`,l=`#version 300 es
${s}
uniform sampler2D u_smoke;
uniform float u_dpr;
uniform float u_dissolve;
uniform float u_dim;       // overall brightness (scroll, mobile)
uniform vec3 u_light;      // css px of the light (cursor) + strength
uniform vec4 u_rects[${a}]; // active tracker boxes, css px (x0, y0, x1, y1)
uniform float u_rectOn[${a}];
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
  for (int i = 0; i < ${a}; i++) {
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
}`;function u(s){let u=s.querySelector(`[data-hero-gl]`),d=s.querySelector(`[data-hero-hud]`);if(!u||!d)return;let f=document.documentElement,p=u.getContext(`webgl2`,{antialias:!1,alpha:!1,premultipliedAlpha:!1,powerPreference:`high-performance`}),m=d.getContext(`2d`);if(!p||!m)return;let h=!!p.getExtension(`EXT_color_buffer_float`),g=(e,t)=>{let n=p.createShader(e);if(p.shaderSource(n,t),p.compileShader(n),!p.getShaderParameter(n,p.COMPILE_STATUS))throw Error(p.getShaderInfoLog(n)||`shader`);return n},_=e=>{let t=p.createProgram();if(p.attachShader(t,g(p.VERTEX_SHADER,o)),p.attachShader(t,g(p.FRAGMENT_SHADER,e)),p.linkProgram(t),!p.getProgramParameter(t,p.LINK_STATUS))throw Error(p.getProgramInfoLog(t)||`link`);let n={},r=p.getProgramParameter(t,p.ACTIVE_UNIFORMS);for(let e=0;e<r;e++){let r=p.getActiveUniform(t,e).name.replace(/\[0\]$/,``);n[r]=p.getUniformLocation(t,r)}return{p:t,u:n}},v,y;try{v=_(c),y=_(l)}catch(e){console.warn(`[hero] WebGL2 shaders failed, keeping the still image.`,e);return}let b=p.createVertexArray(),x=(e,t)=>{let n=p.createTexture();return p.bindTexture(p.TEXTURE_2D,n),p.texImage2D(p.TEXTURE_2D,0,p.RGBA,p.RGBA,p.UNSIGNED_BYTE,e),t&&p.generateMipmap(p.TEXTURE_2D),p.texParameteri(p.TEXTURE_2D,p.TEXTURE_MIN_FILTER,t?p.LINEAR_MIPMAP_LINEAR:p.LINEAR),p.texParameteri(p.TEXTURE_2D,p.TEXTURE_MAG_FILTER,p.LINEAR),p.texParameteri(p.TEXTURE_2D,p.TEXTURE_WRAP_S,p.CLAMP_TO_EDGE),p.texParameteri(p.TEXTURE_2D,p.TEXTURE_WRAP_T,p.CLAMP_TO_EDGE),n},S=0,C=0,w=[],T=(e,t)=>{let n=p.createTexture();p.bindTexture(p.TEXTURE_2D,n),h?p.texImage2D(p.TEXTURE_2D,0,p.RGBA16F,e,t,0,p.RGBA,p.HALF_FLOAT,null):p.texImage2D(p.TEXTURE_2D,0,p.RGBA8,e,t,0,p.RGBA,p.UNSIGNED_BYTE,null),p.texParameteri(p.TEXTURE_2D,p.TEXTURE_MIN_FILTER,p.LINEAR),p.texParameteri(p.TEXTURE_2D,p.TEXTURE_MAG_FILTER,p.LINEAR),p.texParameteri(p.TEXTURE_2D,p.TEXTURE_WRAP_S,p.CLAMP_TO_EDGE),p.texParameteri(p.TEXTURE_2D,p.TEXTURE_WRAP_T,p.CLAMP_TO_EDGE);let r=p.createFramebuffer();return p.bindFramebuffer(p.FRAMEBUFFER,r),p.framebufferTexture2D(p.FRAMEBUFFER,p.COLOR_ATTACHMENT0,p.TEXTURE_2D,n,0),p.clearColor(0,0,0,0),p.clear(p.COLOR_BUFFER_BIT),p.bindFramebuffer(p.FRAMEBUFFER,null),{tex:n,fb:r}},E={W:0,H:0,dpr:1,mobile:!1,cover:{s:1,x:0,y:0,bottom:0},ptr:{x:-9999,y:-9999,tx:0,ty:0,inside:!1,touch:!1,last:0,k:0},par:{x:0,y:0},light:{x:0,y:0},scroll:0,visible:!0,running:!1,start:0,last:0,maxY:0},D=()=>{let e=s.getBoundingClientRect();E.W=Math.round(e.width),E.H=Math.round(e.height),E.mobile=E.W<900,E.dpr=Math.min(window.devicePixelRatio||1,1.5),u.width=Math.round(E.W*E.dpr),u.height=Math.round(E.H*E.dpr),d.width=Math.round(E.W*Math.min(window.devicePixelRatio||1,2)),d.height=Math.round(E.H*Math.min(window.devicePixelRatio||1,2));let{W:r,H:i}=E;if(E.mobile){let a=Math.min(i*.4/(.8*t.h),r*.62/(.31*t.w)),o=80-.03*t.h*a,c=s.querySelector(`.hero__copy`)?.getBoundingClientRect();E.maxY=c?c.top-e.top-14:i,E.cover={s:a,x:r*.5-n.x*t.w*a,y:o,bottom:Math.min(o+.86*t.h*a,E.maxY+60)}}else{E.maxY=i;let e=Math.max(r/t.w,i/t.h);E.cover={s:e,x:r-t.w*e,y:(i-t.h*e)*.3,bottom:(i-t.h*e)*.3+t.h*e}}let a=Math.max(2,Math.round(r*.42)),o=Math.max(2,Math.round(i*.42));(a!==S||o!==C)&&(w.forEach(e=>{p.deleteTexture(e.tex),p.deleteFramebuffer(e.fb)}),S=a,C=o,w=[T(S,C),T(S,C)])},O=(e,n,i)=>{let{s:a,x:o,y:s}=E.cover,c=E.par.x*r*(i-.55),l=E.par.y*r*(i-.55);return{x:o+(e+c)*t.w*a,y:s+(n+l)*t.h*a}},k=e=>O(e.box[0],e.box[1],e.depth).y>100&&O(e.box[2],e.box[3],e.depth).y<E.maxY-18,A=(e,t)=>e+Math.random()*(t-e),j=[],M=0,N=()=>{let t=new Set(j.map(e=>e.f.id)),n=e.filter(e=>k(e)&&!t.has(e.id));return n[Math.floor(Math.random()*n.length)]},P=t=>{j=[],[`VSR_L`,`VSR_R`,`MOUTH`,`NECK`,`EAR_L`,`EAR_R`].map(t=>e.find(e=>e.id===t)).filter(k).slice(0,i).forEach((e,n)=>j.push({f:e,born:t+900+n*260,dies:1/0,seed:Math.random()})),M=t+4200},F=e=>{if(j=j.filter(t=>e<t.dies+380),e>M){let t=j.filter(e=>e.dies===1/0);t.length>=i&&(t[Math.floor(Math.random()*t.length)].dies=e);let n=N();n&&j.push({f:n,born:e+420,dies:1/0,seed:Math.random()}),M=e+A(2600,4600)}},I=e=>1-(1-Math.min(1,Math.max(0,e)))**3,L=e=>e.toFixed(4).slice(1),R=`rgba(243, 221, 212,`,z=`#d2473f`,B=(e,t)=>{let r=d.width/E.W;if(m.setTransform(r,0,0,r,0,0),m.clearRect(0,0,E.W,E.H),t<=.01)return[];m.font=`500 ${E.mobile?9:10}px "IBM Plex Mono", ui-monospace, monospace`,m.textBaseline=`alphabetic`;let i=e/1e3,a=[],o=[];for(let n of j){let r=(e-n.born)/1e3;if(r<0)continue;let s=I(r/.45),c=n.dies===1/0?1:1-Math.min(1,(e-n.dies)/380),l=Math.min(1,r/.12)*c*t;if(l<=.01)continue;let[u,d,f,p]=n.f.box;if(!k(n.f))continue;let h=(1-s)*6+.6,g=Math.sin(i*7.3+n.seed*50)*h,_=Math.cos(i*6.1+n.seed*30)*h,v=O(u,d,n.f.depth),y=O(f,p,n.f.depth),b=(1-s)*.45,x=y.x-v.x,S=y.y-v.y,C=v.x-x*b+g,w=v.y-S*b+_,T=y.x+x*b+g,D=y.y+S*b+_;a.push({rect:[C,w,T,D],on:s*c}),o.push({x:(C+T)/2,y:(w+D)/2,on:l}),m.strokeStyle=`${R}${.55*l})`,m.lineWidth=1,m.strokeRect(Math.round(C)+.5,Math.round(w)+.5,Math.round(T-C),Math.round(D-w));let A=Math.min(12,(T-C)*.25,(D-w)*.25);m.strokeStyle=z,m.globalAlpha=l,m.lineWidth=1.5,m.beginPath();for(let[e,t,n,r]of[[C,w,1,1],[T,w,-1,1],[C,D,1,-1],[T,D,-1,-1]])m.moveTo(e,t+r*A),m.lineTo(e,t),m.lineTo(e+n*A,t);m.stroke(),m.globalAlpha=1;let j=(u+f)/2+E.par.x*.001,M=(d+p)/2+E.par.y*.001,N=`${n.f.id}  ${L(j)} ${L(M)}`,P=N.slice(0,Math.ceil(N.length*Math.min(1,r/.6)));m.fillStyle=`${R}${.8*l})`,m.fillText(P,C,w-6),r>.6&&!E.mobile&&(m.fillStyle=`${R}${.42*l})`,m.fillText(`conf ${(.9+.08*Math.sin(i*2+n.seed*9)).toFixed(2)}`,C,D+13))}if(o.length>1){m.lineWidth=1;for(let e=0;e<o.length-1;e++){let t=o[e],n=o[e+1];m.strokeStyle=`${R}${.22*Math.min(t.on,n.on)})`,m.beginPath(),m.moveTo(t.x,t.y),m.lineTo(n.x,n.y),m.stroke()}m.fillStyle=`${R}${.85*t})`;for(let e of o)m.fillRect(e.x-1.5,e.y-1.5,3,3)}let s=O(n.x,0,.8),c=Math.min(E.H,E.maxY),l=c*(.18+.7*(.5+.5*Math.sin(i*.35)));m.strokeStyle=`${R}${.12*t})`,m.setLineDash([2,5]),m.beginPath(),m.moveTo(s.x,0),m.lineTo(s.x,c),m.stroke(),m.setLineDash([]),m.fillStyle=z,m.globalAlpha=.9*t,m.fillRect(s.x-3,l-.5,6,1),m.globalAlpha=1,m.fillStyle=`${R}${.45*t})`,m.fillText(`y ${String(Math.round(l)).padStart(4,`0`)}`,s.x+8,l+3);let u=E.ptr;if(u.inside&&!u.touch&&u.k>.02){let e=u.k*t;m.strokeStyle=z,m.globalAlpha=e,m.lineWidth=1.25,m.beginPath();for(let[e,t]of[[-1,-1],[1,-1],[-1,1],[1,1]]){let n=u.x+e*16,r=u.y+t*16;m.moveTo(n,r-t*6),m.lineTo(n,r),m.lineTo(n-e*6,r)}m.stroke(),m.globalAlpha=1,m.fillStyle=`${R}${.65*e})`,m.fillText(`x ${String(Math.round(u.x)).padStart(4,`0`)}  y ${String(Math.round(u.y)).padStart(4,`0`)}`,u.x+16+6,u.y-16+8)}return a},V=(e,t,n)=>e+(t-e)*n,H=0,U=e=>{if(E.running=!1,!E.visible||document.hidden)return;let t=(e-E.start)/1e3,r=Math.min(4,Math.max(.25,(e-(E.last||e-16.7))/16.7));E.last=e;let{W:i,H:o,ptr:s}=E,c=s.inside&&!s.touch&&e-s.last<4e3;s.x=V(s.x,s.tx,.2),s.y=V(s.y,s.ty,.2),s.k=V(s.k,+!!c,.08);let l=O(n.x,n.y,.8),d=c?Math.max(-1,Math.min(1,(s.tx-l.x)/(i*.45))):Math.sin(t*.32)*.45,m=c?Math.max(-1,Math.min(1,(s.ty-l.y)/(o*.5))):Math.cos(t*.27)*.3;E.par.x=V(E.par.x,d,.045),E.par.y=V(E.par.y,m,.045);let h=c?s.x:l.x+Math.sin(t*.4)*i*.12,g=c?s.y:l.y-o*.15+Math.cos(t*.33)*o*.08;E.light.x=V(E.light.x||h,h,.1),E.light.y=V(E.light.y||g,g,.1);let _=Math.min(1,t/2.2),x=E.scroll,T=Math.max((1-I(_))*.95,x*1.1),D=(E.mobile?.9:1)*(1-x*.6);F(e);let k=B(e,Math.max(0,1-x*2.2)*Math.min(1,t/1.2));p.bindVertexArray(b),p.disable(p.BLEND);let A=w[H],j=w[1-H];p.bindFramebuffer(p.FRAMEBUFFER,j.fb),p.viewport(0,0,S,C),p.useProgram(v.p);let M=v.u;K(M,t),p.activeTexture(p.TEXTURE2),p.bindTexture(p.TEXTURE_2D,A.tex),p.uniform1i(M.u_prev,2),p.uniform2f(M.u_simRes,S,C),p.uniform1f(M.u_dissolve,T),p.uniform1f(M.u_motion,1),p.uniform1f(M.u_dt,r),p.uniform3f(M.u_ptr,s.x,s.y,s.k),p.drawArrays(p.TRIANGLES,0,3),H=1-H,p.bindFramebuffer(p.FRAMEBUFFER,null),p.viewport(0,0,u.width,u.height),p.useProgram(y.p);let N=y.u;K(N,t),p.activeTexture(p.TEXTURE2),p.bindTexture(p.TEXTURE_2D,j.tex),p.uniform1i(N.u_smoke,2),p.uniform1f(N.u_dpr,E.dpr),p.uniform1f(N.u_dissolve,T),p.uniform1f(N.u_dim,D),p.uniform3f(N.u_light,E.light.x,E.light.y,.35+.65*s.k);let P=new Float32Array(24),L=new Float32Array(a);k.slice(0,a).forEach((e,t)=>{P.set(e.rect,t*4),L[t]=e.on*(1-x)}),p.uniform4fv(N.u_rects,P),p.uniform1fv(N.u_rectOn,L),p.drawArrays(p.TRIANGLES,0,3),p.bindVertexArray(null),f.classList.contains(`hero-gl-on`)||f.classList.add(`hero-gl-on`),q()},W,G,K=(e,t)=>{p.uniform2f(e.u_res,E.W,E.H),p.uniform4f(e.u_cover,E.cover.s,E.cover.x,E.cover.y,E.cover.bottom),p.uniform2f(e.u_par,E.par.x,E.par.y),p.uniform1f(e.u_time,t),p.activeTexture(p.TEXTURE0),p.bindTexture(p.TEXTURE_2D,W),p.uniform1i(e.u_photo,0),p.activeTexture(p.TEXTURE1),p.bindTexture(p.TEXTURE_2D,G),p.uniform1i(e.u_depth,1)},q=()=>{!E.running&&W&&(E.running=!0,requestAnimationFrame(U))};window.addEventListener(`pointermove`,e=>{let t=s.getBoundingClientRect(),n=E.ptr;n.touch=e.pointerType===`touch`,n.touch||(n.tx=e.clientX-t.left,n.ty=e.clientY-t.top,n.x<-9e3&&(n.x=n.tx,n.y=n.ty),n.inside=n.tx>=0&&n.ty>=0&&n.tx<=t.width&&n.ty<=t.height&&!e.target?.closest?.(`a, button, .site-header`),n.last=performance.now())},{passive:!0}),document.documentElement.addEventListener(`mouseleave`,()=>{E.ptr.inside=!1});let J=()=>{let e=s.getBoundingClientRect();E.scroll=Math.min(1,Math.max(0,-e.top/(e.height*.85))),f.style.setProperty(`--hero-scroll`,E.scroll.toFixed(3))};window.addEventListener(`scroll`,J,{passive:!0});let Y=0;window.addEventListener(`resize`,()=>{clearTimeout(Y),Y=window.setTimeout(()=>{D(),q()},150)}),new IntersectionObserver(([e])=>{E.visible=e.isIntersecting,q()}).observe(s),document.addEventListener(`visibilitychange`,q);let X=e=>new Promise((t,n)=>{let r=new Image;r.crossOrigin=`anonymous`,r.decoding=`async`,r.onload=()=>t(r),r.onerror=n,r.src=e}),Z=s.querySelector(`.hero__still`),Q=Z?.currentSrc||Z?.src||`/hero/robot-2400.webp`,$=new URL(s.dataset.depth||`/hero/robot-depth.png`,document.baseURI).href;Promise.all([X(Q),X($)]).then(([e,t])=>{p.pixelStorei(p.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),W=x(e,!0),G=x(t,!1),D(),J(),E.start=performance.now(),P(E.start),q()}).catch(e=>console.warn(`[hero] could not load the robot images`,e))}var d=`#%&*+=<>/\\|{}[]?!$@0123456789ABCDEFGHJKLMNPQRSTUVWXYZ`;function f(){let e=Array.from(document.querySelectorAll(`[data-decode]`));if(!e.length||window.matchMedia(`(prefers-reduced-motion: reduce)`).matches||!(`IntersectionObserver`in window))return;let t=e=>{let t=e.textContent??``;if(!t.trim())return;let n=Math.min(1100,260+t.length*32),r=Number(e.dataset.decodeDelay||0),{width:i,height:a}=e.getBoundingClientRect(),o=getComputedStyle(e).display;o===`inline`&&(e.style.display=`inline-block`),e.style.minWidth=`${i}px`,e.style.minHeight=`${a}px`;let s=document.createElement(`span`);s.className=`sr-only`,s.textContent=t;let c=document.createElement(`span`);c.setAttribute(`aria-hidden`,`true`),c.className=`decoding`,e.replaceChildren(s,c);let l=Array.from(t,(e,n)=>n/Math.max(1,t.length-1)*.75+Math.random()*.25),u=0,f=0,p=Array.from(t,()=>d[Math.random()*53|0]),m=i=>{u||=i+r;let a=(i-u)/n;if(i-f>50&&(p=p.map(()=>d[Math.random()*53|0]),f=i),a>=1){e.textContent=t,e.style.minWidth=e.style.minHeight=``,o===`inline`&&(e.style.display=``);return}let s=``;for(let e=0;e<t.length;e++){let n=t[e];n===` `||a>=l[e]?s+=n===`<`?`&lt;`:n===`&`?`&amp;`:n:s+=`<i>${p[e].replace(`<`,`&lt;`).replace(`>`,`&gt;`).replace(`&`,`&amp;`)}</i>`}c.innerHTML=s,requestAnimationFrame(m)};requestAnimationFrame(m)},n=new IntersectionObserver(e=>e.forEach(e=>{e.isIntersecting&&(n.unobserve(e.target),t(e.target))}),{rootMargin:`0px 0px -10% 0px`});e.forEach(e=>n.observe(e))}var p=window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,m=document.querySelector(`[data-header]`),h=()=>m?.classList.toggle(`is-scrolled`,window.scrollY>24);h(),window.addEventListener(`scroll`,h,{passive:!0});var g=document.querySelector(`[data-menu-toggle]`),_=document.getElementById(`site-nav`),v=e=>{_?.classList.toggle(`is-open`,e),g?.setAttribute(`aria-expanded`,String(e)),document.documentElement.classList.toggle(`menu-open`,e)};g?.addEventListener(`click`,()=>v(!_?.classList.contains(`is-open`))),_?.querySelectorAll(`a`).forEach(e=>e.addEventListener(`click`,()=>v(!1))),document.addEventListener(`keydown`,e=>{e.key===`Escape`&&_?.classList.contains(`is-open`)&&(v(!1),g?.focus())}),window.matchMedia(`(min-width: 721px)`).addEventListener(`change`,e=>{e.matches&&v(!1)}),p||document.querySelectorAll(`.blocks > *, .case__row, .next`).forEach(e=>{e.getBoundingClientRect().top>window.innerHeight&&e.setAttribute(`data-reveal`,``)});var y=document.querySelectorAll(`[data-reveal]`);if(`IntersectionObserver`in window&&!p){let e=new IntersectionObserver(t=>t.forEach(t=>{t.isIntersecting&&(t.target.classList.add(`is-in`),e.unobserve(t.target))}),{rootMargin:`0px 0px -8% 0px`});y.forEach(t=>e.observe(t))}else y.forEach(e=>e.classList.add(`is-in`));var b=document.querySelector(`[data-timecode]`);if(b&&!p){let e=performance.now(),t=e=>String(e).padStart(2,`0`),n=``,r=i=>{let a=Math.floor((i-e)/1e3*25),o=a%25,s=Math.floor(a/25)%60,c=Math.floor(a/1500)%60,l=Math.floor(a/9e4),u=`${t(l)}:${t(c)}:${t(s)}:${t(o)}`;u!==n&&(b.textContent=n=u),requestAnimationFrame(r)};requestAnimationFrame(r)}document.querySelectorAll(`[data-copy]`).forEach(e=>{e.addEventListener(`click`,async()=>{try{await navigator.clipboard.writeText(e.dataset.copy??``);let t=e.textContent;e.textContent=e.dataset.copied||`Copied ✓`,setTimeout(()=>e.textContent=t,1800)}catch{window.location.href=`mailto:${e.dataset.copy}`}})}),window.matchMedia(`(hover: hover)`).matches&&document.querySelectorAll(`[data-card]`).forEach(e=>{let t=e.querySelector(`[data-card-loop]`);t&&(e.addEventListener(`mouseenter`,()=>{t.play().then(()=>t.classList.add(`is-playing`)).catch(()=>{})}),e.addEventListener(`mouseleave`,()=>{t.pause(),t.classList.remove(`is-playing`)}))});var x=document.querySelector(`[data-robot-hero]`);if(x&&!p&&!navigator.connection?.saveData){let e=()=>u(x),t=window.requestIdleCallback,n=()=>t?t(e,{timeout:900}):setTimeout(e,150);document.readyState===`complete`?n():window.addEventListener(`load`,n,{once:!0})}f();var S=document.querySelector(`[data-work-tabs]`);if(S){let e=Array.from(S.querySelectorAll(`[data-tab]`)),t=Array.from(document.querySelectorAll(`[data-panel]`)),n=(n,r=!1)=>{e.forEach(e=>{let t=e.dataset.tab===n;e.setAttribute(`aria-selected`,String(t)),e.tabIndex=t?0:-1,t&&r&&e.focus()}),t.forEach(e=>{e.hidden=e.dataset.panel!==n,e.hidden||e.querySelectorAll(`[data-reveal]`).forEach(e=>e.classList.add(`is-in`))})};S.hidden=!1,document.documentElement.classList.add(`has-work-tabs`);let r=location.hash.match(/^#work-(\w+)/)?.[1];n(e.some(e=>e.dataset.tab===r)?r:e[0].dataset.tab),r&&document.getElementById(`work`)?.scrollIntoView(),e.forEach((t,r)=>{t.addEventListener(`click`,()=>{n(t.dataset.tab),history.replaceState(null,``,`#work-${t.dataset.tab}`)}),t.addEventListener(`keydown`,t=>{let i=t.key===`ArrowRight`?1:t.key===`ArrowLeft`?-1:0;if(!i)return;t.preventDefault();let a=e[(r+i+e.length)%e.length];n(a.dataset.tab,!0)})})}document.querySelectorAll(`[data-carousel]`).forEach(e=>{let t=Array.from(e.querySelectorAll(`[data-item]`)),n=e.querySelector(`[data-count]`),r=t.length,i=matchMedia(`(prefers-reduced-motion: reduce)`).matches,a=0,o=()=>{let e=innerWidth<700,i=e?.62:.78;t.forEach((t,n)=>{let o=n-a;o>r/2&&(o-=r),o<-r/2&&(o+=r);let s=Math.abs(o),c=t.offsetWidth||300;t.style.transform=`translateX(${-c/2+o*c*i}px) translateZ(${-s*(e?140:220)}px) rotateY(${-Math.sign(o)*Math.min(s,2)*24}deg)`,t.style.opacity=s>(e?1:2)?`0`:s===0?`1`:String(1-s*.25),t.style.filter=s===0?`none`:`brightness(${1-s*.25})`,t.style.zIndex=String(20-s),t.classList.toggle(`is-current`,s===0),t.setAttribute(`aria-hidden`,String(s!==0))}),n&&(n.textContent=String(a+1).padStart(2,`0`))},s=e=>{a=(e+r)%r,o()};e.querySelector(`[data-next]`)?.addEventListener(`click`,()=>{s(a+1),p()}),e.querySelector(`[data-prev]`)?.addEventListener(`click`,()=>{s(a-1),p()}),t.forEach((e,t)=>e.addEventListener(`click`,()=>{t!==a&&(s(t),p())})),e.tabIndex=0,e.addEventListener(`keydown`,e=>{e.key===`ArrowRight`&&(s(a+1),p()),e.key===`ArrowLeft`&&(s(a-1),p())});let c=null;e.addEventListener(`pointerdown`,e=>{c=e.clientX}),e.addEventListener(`pointerup`,e=>{if(c===null)return;let t=e.clientX-c;c=null,Math.abs(t)>40&&(s(a+(t<0?1:-1)),p())});let l=0,u=!0,d=!1,f=()=>{u&&!d&&!document.hidden&&s(a+1)},p=()=>{clearInterval(l),i||(l=window.setInterval(f,4500))};e.addEventListener(`pointerenter`,()=>{d=!0}),e.addEventListener(`pointerleave`,()=>{d=!1}),new IntersectionObserver(([e])=>{u=e.isIntersecting}).observe(e),t.forEach(e=>e.querySelector(`img`)?.addEventListener(`load`,o)),addEventListener(`resize`,o),o(),p()}),document.querySelectorAll(`[data-lang-switch]`).forEach(e=>{e.addEventListener(`click`,t=>{if(t.metaKey||t.ctrlKey||t.shiftKey)return;t.preventDefault(),e.classList.add(`is-switching`);let n=e.getAttribute(`href`)+(location.hash||``);setTimeout(()=>location.assign(n),matchMedia(`(prefers-reduced-motion: reduce)`).matches?0:220)})});var C=Array.from(document.querySelectorAll(`[data-nav]`)),w=C.map(e=>document.getElementById(e.dataset.nav)).filter(e=>!!e);if(w.length&&`IntersectionObserver`in window){let e=e=>C.forEach(t=>t.classList.toggle(`is-active`,t.dataset.nav===e)),t=new IntersectionObserver(t=>{let n=t.filter(e=>e.isIntersecting).sort((e,t)=>t.intersectionRatio-e.intersectionRatio)[0];n&&e(n.target.id)},{rootMargin:`-45% 0px -50% 0px`});w.forEach(e=>t.observe(e));let n=document.querySelector(`.hero`);n&&new IntersectionObserver(([t])=>t.isIntersecting&&e(null),{rootMargin:`-45% 0px -50% 0px`}).observe(n)}var T=document.querySelector(`[data-progress]`);if(T){let e=!1,t=()=>{let t=document.documentElement.scrollHeight-window.innerHeight;T.style.transform=`scaleX(${t>0?Math.min(1,window.scrollY/t):0})`,e=!1};window.addEventListener(`scroll`,()=>{e||(e=!0,requestAnimationFrame(t))},{passive:!0}),t()}var E=document.querySelector(`[data-lightbox]`),D=Array.from(document.querySelectorAll(`img[data-zoom]`));if(E&&D.length&&typeof E.showModal==`function`){let e=E.querySelector(`[data-lightbox-frame]`),t=E.querySelector(`[data-lightbox-cap]`),n=0,r=e=>(e.getAttribute(`srcset`)||``).split(`,`).map(e=>e.trim().split(/\s+/)).filter(e=>e[0]).map(([e,t])=>({url:e,w:parseInt(t)||0})).sort((e,t)=>t.w-e.w)[0]?.url||e.currentSrc||e.src,i=i=>{n=(i+D.length)%D.length;let a=D[n],o=new Image;o.className=`lightbox__img`,o.alt=a.alt,o.src=r(a),e.replaceChildren(o),t.textContent=`${String(n+1).padStart(2,`0`)} / ${String(D.length).padStart(2,`0`)}${a.alt?` — `+a.alt:``}`};D.forEach((e,t)=>{e.tabIndex=0,e.setAttribute(`role`,`button`),e.addEventListener(`click`,()=>{i(t),E.showModal()}),e.addEventListener(`keydown`,e=>{(e.key===`Enter`||e.key===` `)&&(e.preventDefault(),i(t),E.showModal())})}),E.querySelector(`[data-lightbox-close]`)?.addEventListener(`click`,()=>E.close()),E.querySelector(`[data-lightbox-prev]`)?.addEventListener(`click`,()=>i(n-1)),E.querySelector(`[data-lightbox-next]`)?.addEventListener(`click`,()=>i(n+1)),E.addEventListener(`click`,t=>{(t.target===E||t.target===e)&&E.close()}),E.addEventListener(`keydown`,e=>{e.key===`ArrowRight`&&i(n+1),e.key===`ArrowLeft`&&i(n-1)});let a=null;E.addEventListener(`pointerdown`,e=>{a=e.clientX}),E.addEventListener(`pointerup`,e=>{if(a===null)return;let t=e.clientX-a;a=null,Math.abs(t)>50&&i(n+(t<0?1:-1))})}