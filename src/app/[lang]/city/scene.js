/* WebGL2 diorama. All GPU resources and input handlers belong to one canvas.
 * Модели собраны и освещены в Blender (scripts/city3d), сюда приходят готовыми
 * через models.js. Здесь прямое солнце с живыми тенями, море, стекло и движение.
 * Старший байт цвета вершины — материал: 0 матовый, 1 окно, 2 золото, 3 море,
 * 4 светится, 5 струи фонтана, 6 листва (качается), 7 трава, 8 облако,
 * 9 кузов и ткань, цвет приходит в paint, 10 мягкая тень под машиной. */
import { VERTEX, assemble, loadModel, loadProps } from './models';

const PAINTS = [0x2376be, 0xff4434, 0xfefefe, 0xffb716, 0x26c4ba, 0xf1f2f3];
const SAILS = [0xfffff4, 0xff6345, 0x258adb, 0xffba38];
const CABS = [0xe5543f, 0x176e92, 0xffb62f, 0x11a869];
const SHIRTS = [0x217fc4, 0xe5543f, 0xffffe2, 0xffc320];
// Карта света на земле: x, z, ширина, глубина и точек на единицу (bake.py).
const CHART = { x: -17, z: -15, w: 34, h: 30, step: 15 };
const PLOT = [8.4, 7.2];

/**
 * Грузит модели и запускает город. Ошибка сети или старый браузер — отказ
 * промиса: вызывающий оставляет картинку.
 */
export async function createScene(canvas, onSelect, pins, onFailure, onStop, options = {}) {
  // ambient: город внутри страницы. Он не ловит указатель и колесо и держит
  // заданный ракурс view. С turn его можно вращать вбок и нажимать на здания, а
  // вертикальный жест остаётся прокруткой страницы. fps: сколько кадров нужно
  // спокойному городу; пока камера движется, рисуются все.
  // onHover: район под курсором мыши (или -1). onMoved: камеру увели от общего
  // вида или вернули обратно. tiers: с чем город появится.
  const { ambient = false, turn = false, fps = 30, view = null, onHover = null, onMoved = null, tiers: first = [0, 0, 0, 0, 0, 0, 0, 1] } = options;
  // Plot order matches src/lib/city.ts.
  const sites = [
    { x: -9.8, z: -0.08, y: 3 },
    { x: -9.8, z: -8.27, y: 4 },
    { x: 0, z: -8.27, y: 6.1 },
    { x: 9.8, z: -8.27, y: 3.3 },
    { x: 9.8, z: -0.08, y: 1.64 },
    { x: 9.37, z: 10.78, y: 2.1 },
    { x: -9.37, z: 10.78, y: 3.15 },
    { x: 0, z: 0, y: 6.1 },
  ];
  // Без видеокарты город рисовал бы процессор, и страница вставала бы: внутри
  // страницы тогда остаётся картинка. У автопроверки видеокарты нет никогда.
  const strict = ambient && !navigator.webdriver;
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    powerPreference: 'default',
    failIfMajorPerformanceCaveat: strict,
  });
  const card = gl?.getExtension('WEBGL_debug_renderer_info');
  if (!gl || (strict && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(card ? card.UNMASKED_RENDERER_WEBGL : gl.RENDERER))))
    throw Error('WebGL 2');
  const [props, land] = await Promise.all([loadProps(), loadModel('ground'), ...first.map((level, i) => loadModel(`s${i}${level}`))]);
  let active = -1,
    spin = false,
    last = 0,
    frame,
    stopped = false;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Размер холста, а не окна: сцена живёт и на весь экран, и в карточке.
  let width = canvas.clientWidth || innerWidth,
    height = canvas.clientHeight || innerHeight;
  const mob = () => width <= 720;
  const { PI, sin, cos, min, max, abs, round, exp } = Math,
    clamp = (v, a = 0, b = 1) => min(b, max(a, v)),
    mix = (a, b, k) => a * (1 - k) + b * k;
  const sub = (a, b) => a.map((x, i) => x - b[i]),
    add = (a, b) => a.map((x, i) => x + b[i]),
    mul = (a, n) => a.map((x) => x * n),
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    unit = (a) => mul(a, 1 / (Math.hypot(...a) || 1)),
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const rgb = (code) => [(code >> 16) & 255, (code >> 8) & 255, code & 255].map((v) => v / 255);

  // Отправляет собранную модель в видеопамять.
  function upload({ data, index, mid, span, top = 0, map = null }) {
    const vao = gl.createVertexArray(),
      b = gl.createBuffer(),
      e = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    for (const [at, size, type, start] of [
      [0, 3, gl.SHORT, 0],
      [1, 2, gl.UNSIGNED_BYTE, 6],
      [2, 4, gl.UNSIGNED_BYTE, 8],
      [3, 4, gl.BYTE, 12],
    ]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, type, true, VERTEX, start);
    }
    gl.bindVertexArray(null);
    return { vao, n: index.length, mid, span, top, map };
  }
  /** Простые тела, которым расчёт света не нужен: искры, кольцо, тень, море. */
  function shape(fn) {
    const v = [];
    fn((p, n, code) => v.push([p, n, code]));
    const span = max(...v.map(([p]) => max(...p.map(abs)))),
      data = new ArrayBuffer(v.length * VERTEX),
      s = new Int16Array(data),
      c = new Int8Array(data),
      u = new Uint8Array(data),
      w = new Uint32Array(data);
    v.forEach(([p, n, code], i) => {
      for (let k = 0; k < 3; k++) {
        s[i * 8 + k] = round((p[k] / span) * 32767);
        c[i * 16 + 12 + k] = round(n[k] * 127);
      }
      u[i * 16 + 6] = 255;
      w[i * 4 + 2] = code;
    });
    return upload({ data, index: Uint32Array.from(v.keys()), mid: [0, 0, 0], span });
  }
  const ballShape = (r, code) =>
    shape((put) => {
      const at = (i, j) => [sin((j * PI) / 5) * cos((i * PI) / 4), cos((j * PI) / 5), sin((j * PI) / 5) * sin((i * PI) / 4)];
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 5; j++)
          for (const p of [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1)]) put(mul(p, r), p, code);
    });
  const plate = (size, y, code, n = null) =>
    shape((put) => {
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) put([x * size[0], y, z * size[1]], n ?? [x, 0, z], code);
    });
  function program(vert, frag) {
    let m = gl.createProgram(),
      cache = {};
    for (let [type, src] of [
      [gl.VERTEX_SHADER, vert],
      [gl.FRAGMENT_SHADER, frag],
    ]) {
      let sh = gl.createShader(type);
      gl.shaderSource(sh, '#version 300 es\nprecision highp float;\n' + src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(m, sh);
    }
    gl.linkProgram(m);
    if (!gl.getProgramParameter(m, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(m));
    function loc(n) {
      return (cache[n] ??= gl.getUniformLocation(m, n));
    }
    return {
      use() {
        gl.useProgram(m);
      },
      set(n, a) {
        if (typeof a === 'number') gl.uniform1f(loc(n), a);
        else gl['uniform' + a.length + 'fv'](loc(n), a);
      },
      bind(n, tex, i) {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(loc(n), i);
      },
    };
  }
  /** Кадр со сглаживанием: рисуем в 4 пробы и сводим в текстуры для обработки. */
  function target(w, h, samples) {
    const sized = (format, attach) => {
      const r = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attach, gl.RENDERBUFFER, r);
      return r;
    };
    const image = (depth, compare) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      if (depth) gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const filter = depth && !compare ? gl.NEAREST : gl.LINEAR;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (compare) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, depth ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return t;
    };
    const whole = () => {
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Framebuffer');
    };
    const flat = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, flat);
    const shadeOnly = samples === 0,
      d = image(true, shadeOnly),
      c = shadeOnly ? null : image(false, false);
    if (shadeOnly) {
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
    }
    whole();
    let f = flat,
      buffers = [];
    if (samples > 1) {
      f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      buffers = [sized(gl.RGBA8, gl.COLOR_ATTACHMENT0), sized(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT)];
      whole();
    }
    return {
      d,
      c,
      begin() {
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.viewport(0, 0, w, h);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      },
      end() {
        if (f === flat) return;
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat);
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      },
      free() {
        gl.deleteTexture(d);
        if (c) gl.deleteTexture(c);
        for (const b of buffers) gl.deleteRenderbuffer(b);
        gl.deleteFramebuffer(flat);
        if (f !== flat) gl.deleteFramebuffer(f);
      },
    };
  }
  const common = `
uniform vec3 rightV,upV,eye,focus,lightV,lr,lu;
uniform float night,time,span;
uniform vec2 view,screen;
vec3 lightSpace(vec3 p){return vec3(dot(p,lr)/24.,dot(p,lu)/24.,-dot(p,lightV)/42.);}
`;
  const vs =
    common +
    `
layout(location=0) in vec3 vertex;
layout(location=1) in vec2 baked;
layout(location=2) in vec4 color;
layout(location=3) in vec4 normal;
uniform vec3 off,sz,mid,paint;
uniform vec2 rot,spin;
uniform float size,isShade;
out vec3 wc,nw,light;out float tall;
flat out vec3 tint;flat out float mat;
void main(){
 // Высота точки у здания в полный рост: пока оно растёт, крыши не земля.
 tall=vertex.y*size+mid.y+off.y;
 vec3 p=(vertex*size+mid)*sz,n=normal.xyz/max(sz,.05);
 mat2 roll=mat2(spin.x,spin.y,-spin.y,spin.x),yaw=mat2(rot.x,-rot.y,rot.y,rot.x);
 p.xy=roll*p.xy;n.xy=roll*n.xy;
 p.xz=yaw*p.xz;n.xz=yaw*n.xz;
 p+=off;mat=round(color.a*255.);
 if(mat==6.)p.xz+=vec2(.05,.03)*max(p.y-.35,0.)*sin(time*1.5+p.x*.8+p.z*.6);
 wc=p;nw=n;light=vec3(baked.x,max(normal.w,0.),baked.y);
 vec3 v=p-focus;
 gl_Position=vec4(isShade>.5?lightSpace(p):vec3(dot(v,rightV)/view.x,dot(v,upV)/view.y,-dot(v,eye)/160.),1.);
 vec3 c=mat==9.?paint:color.bgr;
 // Синеватые поверхности — стекло.
 if(mat==0.&&c.b>c.r+.12&&c.g>c.r+.08&&c.g<.79)mat=11.;
 tint=pow(c,vec3(2.2));
}`;
  const shadow = program(vs, 'void main(){}');
  // Свет считается в линейном пространстве теми же числами, что в Cycles
  // (look.py), поэтому живой город совпадает с картинками под ним.
  const paint = program(
    vs,
    common +
      `
in vec3 wc,nw,light;in float tall;flat in vec3 tint;flat in float mat;out vec4 pixel;
uniform highp sampler2DShadow shades;
uniform sampler2D chart;
float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
// Расстояние до берега: две плиты города и два островка.
float slabD(vec2 w,vec2 h,float r){vec2 q=abs(w)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float shore(vec2 w){
 float d=min(slabD(w-vec2(0.,-4.4),vec2(16.63,10.06),2.92),slabD(w-vec2(0.,10.88),vec2(14.38,3.76),2.45));
 return min(d,min(length(w-vec2(-5.,-21.5))-2.9,length(w-vec2(23.8,11.2))-2.7));
}
// Тень облаков медленно плывёт и по морю, и по крышам.
float cloudShade(vec2 w){return smoothstep(.5,.78,noise2(w*.055+vec2(time*.016,time*.009)));}
float shadowAt(vec3 s){
 if(max(abs(s.x),abs(s.y))>.993)return 1.;
 vec3 u=s*.5+.5;float a=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)a+=texture(shades,u+vec3(float(i)*.00055,float(j)*.00055,-.0003));
 return a/9.;
}
// Небо с облаками, которое видно в стекле, золоте и лаке машин.
vec3 skyAt(vec3 r){
 float up=max(r.y,0.);
 vec3 day=mix(vec3(.72,.87,.97),vec3(.2,.47,.88),min(up/.55,1.));
 // Облака на конечной высоте: отражение плывёт по скату, а не красит его целиком.
 vec2 q=r.xz/(up+.35)*1.9+wc.xz*.34+time*.012;
 day=mix(day,vec3(1.,.99,.97),.8*smoothstep(.5,.76,noise2(q)*.62+noise2(q*2.3+4.)*.38));
 day=mix(day*1.3,vec3(.16,.34,.4),smoothstep(.02,-.22,r.y));
 vec3 dark=mix(vec3(.12,.22,.61),vec3(.05,.12,.41),min(up/.6,1.));
 return mix(day,mix(dark,vec3(.05,.07,.13),smoothstep(.02,-.22,r.y)),night);
}
// Сетка света на мелководье: границы ячеек Вороного.
float web(vec2 p){
 vec2 i=floor(p),f=fract(p);float a=9.,b=9.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
  vec2 g=vec2(float(x),float(y)),k=i+g;
  float h=hash(k),e=hash(k+19.7);
  vec2 o=g+.5+.4*vec2(sin(time*.5+h*6.28),cos(time*.45+e*6.28))-f;
  float d=dot(o,o);
  if(d<a){b=a;a=d;}else if(d<b)b=d;
 }
 return 1.-smoothstep(.0,.16,sqrt(b)-sqrt(a));
}
// Тон как «Khronos PBR Neutral» в Blender: яркое не выгорает и не сереет.
vec3 tone(vec3 c){
 float x=min(c.r,min(c.g,c.b)),o=x<.08?x-6.25*x*x:.04;c-=o;
 float p=max(c.r,max(c.g,c.b));
 if(p>.76){float n=1.-.0576/(p-.52);c*=n/p;c=mix(vec3(n),c,1./(.15*(p-n)+1.));}
 return pow(clamp(c,0.,1.),vec3(1./2.2));
}
void main(){
 vec3 p=wc,al=tint;
 if(mat==10.){float a=1.-smoothstep(.45,1.,length(nw.xz));pixel=vec4(.02,.05,.12,a*mix(.42,.3,night));return;}
 vec3 G=normalize(cross(dFdx(p),dFdy(p)));
 if(dot(G,eye)<0.)G=-G;
 vec3 N=normalize(nw+G*1e-4);
 if(dot(N,G)<0.)N=-N;
 float lam=max(dot(N,lightV),0.),lit=shadowAt(lightSpace(p+G*.03));
 vec3 sunC=vec3(1.241,1.166,1.042),moonC=vec3(.083,.118,.197);
 float dusk=4.*night*(1.-night);
 if(mat==3.){
 vec2 w=p.xz;
 float edge=shore(w);
 vec2 q=w*vec2(.42,.62)+time*vec2(.07,.05);
 float v=noise2(q+noise2(q*1.6-time*.16)*1.3),b=noise2(.32*w+v*.35),lace=noise2(w*3.4+time*.15)*.6+noise2(w*7.1-time*.1)*.4;
 float d=max(edge+(b-.5)*2.4,0.),mid=exp(-d*.12),near=exp(-max(edge,0.)*.75);
 vec3 c=mix(mix(vec3(.002,.072,.25),vec3(.003,.02,.07),night),mix(vec3(.006,.36,.47),vec3(.008,.11,.2),night),min(mid*1.18,1.));
 c=mix(c,mix(vec3(.2,.74,.62),vec3(.05,.24,.3),night),near*.8);
 c*=.9+.24*v;
 float cells=web(w*.85+vec2(b,v)*.8);
 c=mix(c,vec3(.62,.98,.9),cells*mid*mid*mix(.34,.05,night));
 // Пена у кромки и волна, что накатывает на берег.
 float foam=1.-smoothstep(.12,.4,edge+(lace-.5)*1.1);
 float wave=fract(time*.09+b*.35);
 foam=max(foam,(1.-smoothstep(.0,.13,abs(edge-2.4*(1.-wave)+(b-.5)*.8)+(lace-.42)*.4))*wave*(1.-wave)*2.6);
 c=mix(c,mix(vec3(.92,.98,1.),vec3(.2,.3,.42),night),min(foam,1.)*.86);
 float shade=lit*(1.-.32*cloudShade(w)*(1.-night));
 vec3 day=c*(vec3(.5,.7,1.)+sunC*.78*shade);
 vec3 dark=c*(vec3(.085,.17,.51)+moonC*.78*lit);
 // Рябь: наклон волны отражает то светлый горизонт, то синий зенит.
 vec2 uv=vec2(dot(p,rightV),dot(p,upV));
 float n=noise2(uv*vec2(1.9,9.)+v*5.+time*.3);
 float path=.25+.9*exp(-pow((uv.x+9.)*.085,2.));
 float glint=smoothstep(.8,.97,n)*smoothstep(.3,.8,v)*path;
 day+=vec3(.008,.02,.034)*(.4+1.2*v)+vec3(.7,.82,.8)*glint*shade*.55;
 dark+=vec3(.004,.008,.024)*(.4+1.2*v)+vec3(.06,.12,.26)*glint;
 // Огни города дрожат в воде у берега, над морем ходит луч маяка.
 dark+=vec3(.34,.29,.11)*exp(-max(edge,0.)*.36)*smoothstep(.45,.9,noise2(uv*vec2(2.6,.7)+vec2(0.,time*.5)))*.2;
 vec2 m=w-vec2(-5.,-21.5);float turn=atan(m.y,m.x)-time*.42;
 dark+=vec3(.26,.22,.12)*pow(max(cos(turn),0.),260.)*exp(-length(m)*.045);
 c=mix(day*1.087,dark*1.32,night);
 c=mix(c,c*vec3(1.35,.8,.72)+vec3(.05,.012,.005),dusk*.75);
 pixel=vec4(tone(c),1.);return;
 }
 // Мягкий свет: для земли из карты, для всего остального из вершин.
 vec2 at=(p.xz+vec2(17.,15.))/vec2(34.,30.);
 bool inside=all(greaterThan(at,vec2(0.)))&&all(lessThan(at,vec2(1.)));
 vec3 map=inside?texture(chart,at).rgb:vec3(1.,0.,0.),B=light;
 bool plain=inside&&N.y>.9&&max(p.y,tall)<.42&&p.y>-.06;
 if(plain)B=map;
 // Свет фонарей собран в круги: степень чуть больше настоящей.
 float glow=pow(B.z,2.5)*3.1;
 if(!plain)glow=max(glow,pow(map.z,2.5)*2.*exp(-max(p.y,0.)*1.1));
 float chance=B.y;
 if(mat==1.)B.y=0.;
 // В складках облаков рассеянный свет: провалы не должны чернеть.
 if(mat==8.){B.x=mix(.6,1.,B.x);B.y*=.3;glow*=.2;}
 if(mat==7.){
 float g=noise2(p.xz*1.3),s=noise2(p.xz*28.);
 al*=mix(vec3(.72,.82,.62),vec3(1.16,1.1,.86),smoothstep(.3,.72,g))*(.82+.34*s);
 }
 if(mat==6.){
 // Кроны мятые, как из листьев: шум по поверхности и сбитая нормаль.
 float s=noise2(p.xz*9.+p.y*7.),l=noise2(vec2(p.x*23.+p.y*17.,p.z*23.-p.y*19.));
 al=pow(al,vec3(1.14))*(.8+.55*s)*(.62+.72*l);
 N=normalize(N+.55*(vec3(l,noise2(p.zy*21.+3.),noise2(p.yx*22.+9.))-.5));
 lam=max(dot(N,lightV)*.8+.2,0.);
 }
 if(mat==0.&&N.y>.97&&p.y<.2&&dot(al,vec3(.3))>.42){
 // Плитка на тротуарах; вдали шов растворяется, чтобы не рябило.
 vec2 k=p.xz*2.2,f=abs(fract(k)-.5),w=fwidth(k);
 float line=max(smoothstep(.5-.03-w.x,.5,f.x),smoothstep(.5-.03-w.y,.5,f.y));
 al*=1.-.14*line*(1.-smoothstep(.12,.4,max(w.x,w.y)));
 }
 lit*=1.-.32*cloudShade(p.xz-p.y*vec2(-.64,.49))*(1.-night);
 float up=N.y*.5+.5,NV=max(dot(N,eye),0.);
 vec3 dayE=B.x*mix(vec3(.6,.72,.88),vec3(.43,.6,.86),up)+B.y*vec3(1.,.9,.76)+sunC*lam*lit;
 vec3 darkE=B.x*mix(vec3(.12,.22,.56),vec3(.085,.17,.5),up)+moonC*lam*lit+glow*vec3(1.,.58,.2);
 vec3 E=mix(dayE*1.03,darkE*1.32,night);
 vec3 c=al*E;
 vec3 R=reflect(-eye,N);
 float fres=pow(1.-NV,5.),spec=max(dot(R,lightV),0.);
 vec3 sunS=mix(vec3(1.,.95,.85),vec3(.1,.14,.22),night)*lit;
 if(mat==0.||mat==7.)c+=skyAt(R)*fres*.16*B.x;
 if(mat==11.){
 // Фасады: панели чуть повёрнуты, поэтому облака в них ломаются.
 vec3 J=normalize(N+.05*(vec3(noise2(p.xy*2.6),noise2(p.yz*2.6),noise2(p.xz*2.6+7.))-.5));
 R=reflect(-eye,J);
 float k=.13+.87*pow(1.-max(dot(J,eye),0.),5.);
 c=c*vec3(.66,.8,.86)+skyAt(R)*k*mix(.35,1.,B.x)+sunS*(pow(max(dot(R,lightV),0.),180.)*3.);
 c+=night*vec3(.006,.022,.032);
 }
 if(mat==1.){
 c=mix(c*.9+skyAt(R)*(.05+.6*fres),c*.3+vec3(1.,.58,.085)*1.25*(.65+.7*chance),night);
 }
 if(mat==2.){
 vec3 f=vec3(1.,.47,.045);
 c=f*(E*.42+skyAt(R)*.62*mix(.4,1.,B.x))+sunS*pow(spec,60.)*vec3(1.6,1.2,.7)+fres*.2;
 c+=vec3(1.,.43,.02)*mix(.16,.75,night);
 }
 if(mat==4.)c+=al*mix(.5,4.,night);
 if(mat==5.)c=c*.6+al*mix(.35,.75,night);
 if(mat==8.)c=mix(vec3(.93,.95,.98)*(dayE+sunC*.1)*.92+vec3(.2,.22,.24),vec3(.24,.29,.4)*darkE*1.32+vec3(.016,.024,.042),night);
 if(mat==9.)c+=skyAt(R)*(.045+.9*fres)*B.x+sunS*pow(spec,220.)*3.;
 c=mix(c,c*vec3(1.35,.82,.72)+vec3(.05,.012,.004)*lit,dusk*.75);
 pixel=vec4(tone(c),1.);
}`,
  );
  const final = program(
    `out vec2 uv;void main(){uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);gl_Position=vec4(uv*2.-1.,0.,1.);}`,
    common +
      `
in vec2 uv;out vec4 outColor;uniform float blur;
uniform sampler2D beauty;
uniform highp sampler2D depths;
void main(){
 vec2 texel=1./screen;
 float d=texture(depths,uv).r;
 vec3 c=texture(beauty,uv).rgb;
 float ao=0.;vec3 bloom=vec3(0.),soft=c;
 // Мягкий фокус сверху и снизу: город выглядит макетом на ладони.
 float tilt=smoothstep(.28,.5,abs(uv.y-.47));
 vec2 q=vec2(1.,0.);
 for(int j=0;j<12;j++){
  q=mat2(.866,.5,-.5,.866)*q;
  vec2 o=q*texel*clamp(screen.x/span*.115,2.,10.)*(j%2==0?.54:1.55);
  float dif=(d-texture(depths,uv+o).r)*320.;
  ao+=smoothstep(.09,.45,dif)*(1.-smoothstep(.55,2.2,dif));
  vec3 b=texture(beauty,uv+o*.6).rgb;soft+=b;
  if(night>.02)b=texture(beauty,uv+o*1.45).rgb;
  bloom+=b*smoothstep(mix(.95,.6,night),mix(1.,.95,night),b.r)*mix(.12,1.,night);
 }
 c=mix(c,soft/13.,tilt*blur);
 c*=1.-.016*ao*(1.-tilt);
 c+=(1.-c)*bloom*mix(vec3(.07),vec3(.05,.036,.02),night);
 c=mix(c,mix(vec3(.80,.93,.96),vec3(.10,.17,.32),night),.08*smoothstep(.62,1.05,uv.y));
 vec2 f=uv-.5;c*=1.02-.16*dot(f,f);
 outColor=vec4(c,1.);
}`,
  );

  // Модели в видеопамяти
  const thing = Object.fromEntries(Object.entries(props).map(([name, m]) => [name, upload(assemble(m, props))]));
  const ground = upload(assemble(land, props)),
    sea = plate([150, 150], -1.06, 0x3ffffff, [0, 1, 0]),
    blot = plate([1, 1], 0, 0xa000000),
    spark = ballShape(0.1, 0x4ffbc25),
    party = [0xffd34d, 0xff6f8f, 0x6fe3ff, 0xb6ff8a].map((c) => ballShape(0.13, 0x4000000 + c));
  const halo = shape((put) => {
    for (let i = 0; i < 48; i++) {
      const [a, b] = [i, i + 1].map((k) => (k * PI) / 24);
      for (const [q, r] of [[a, 0.97], [b, 0.97], [b, 1.03], [a, 0.97], [b, 1.03], [a, 1.03]]) put([cos(q) * r, 0, sin(q) * r], [0, 1, 0], 0x4ffd45e);
    }
  });
  // Фонтан у Байтерека: две группы струй бьют по очереди.
  const jets = [0, 1].map((k) =>
    shape((put) => {
      for (let i = k; i < 16; i += 2) {
        const a = (i * PI) / 8,
          ring = (j) => {
            const u = j / 9,
              d = 2.51 - 0.34 * u,
              r = 0.018 + 0.016 * u;
            return [0, 1, 2, 3, 4].map((m) => {
              const b = (m * 2 * PI) / 5,
                n = [cos(b) * -sin(a), sin(b), cos(b) * cos(a)];
              return [add([cos(a) * d, 3.2 * u * (1 - u), sin(a) * d], mul(n, r)), n];
            });
          };
        for (let j = 0; j < 9; j++) {
          const p = ring(j),
            q = ring(j + 1);
          for (let m = 0; m < 5; m++) for (const [v, n] of [p[m], p[(m + 1) % 5], q[(m + 1) % 5], p[m], q[(m + 1) % 5], q[m]]) put(v, n, 0x5d8fbff);
        }
      }
    }),
  );

  // Карта света на земле: общая плюс плитка каждого участка.
  const chartW = CHART.w * CHART.step,
    chartH = CHART.h * CHART.step,
    chart = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, chart);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  function drawChart() {
    const all = ground.map.data.slice();
    for (const site of sites) {
      const tile = site.model?.map;
      if (!tile) continue;
      const i0 = round((site.x - PLOT[0] / 2 - CHART.x) * CHART.step),
        j0 = round((site.z - PLOT[1] / 2 - CHART.z) * CHART.step);
      for (let j = 0; j < tile.h; j++)
        for (let i = 0; i < tile.w; i++) {
          const x = i0 + i,
            y = j0 + j;
          if (x < 0 || y < 0 || x >= chartW || y >= chartH) continue;
          // Край плитки сходит на нет, чтобы шва не было видно.
          const k = min(1, (min(i, j, tile.w - 1 - i, tile.h - 1 - j) + 1) / 7),
            a = (y * chartW + x) * 4,
            b = (j * tile.w + i) * 4;
          for (let c = 0; c < 3; c++) all[a + c] = mix(all[a + c], tile.data[b + c], k);
        }
    }
    gl.bindTexture(gl.TEXTURE_2D, chart);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, chartW, chartH, 0, gl.RGBA, gl.UNSIGNED_BYTE, all);
  }

  const sun = unit([-0.64, 1, 0.49]),
    sr = unit(cross([0, 1, 0], sun)),
    su = cross(sun, sr),
    small = mob() || ambient,
    shadeSize = small ? 2048 : 3072,
    shadeMap = target(shadeSize, shadeSize, 0);
  let frameBuffer,
    angle = 0.39,
    angleTo = 0.39,
    incline = 0.625,
    incTo = 0.625,
    zoom = 1,
    zTo = 1,
    aim = [0, 1.65, 0],
    aimTo = [0, 1.65, 0],
    // В какой точке холста стоит aim (доли ширины и высоты) и что в итоге в середине.
    place = [0.5, 0.5],
    placeTo = [0.5, 0.5],
    focus = aim,
    // Город сам чуть поворачивается туда и обратно: размах в радианах и когда его трогали.
    swing = 0,
    touched = 0,
    // Масштаб в пикселях на единицу города: не зависит от размера холста. null — задан zoom.
    grain = null,
    night = 0,
    nightTo = 0,
    viewRight,
    viewUp,
    eyeVec,
    halfW,
    halfH,
    needShadow = true,
    quality = 1,
    slow = 0,
    crawl = 0,
    pinTop = 0;
  function resize() {
    width = canvas.clientWidth || innerWidth;
    height = canvas.clientHeight || innerHeight;
    let ratio = min(devicePixelRatio * 1.1 + 0.15, 2, 2400 / max(width, height)) * quality;
    canvas.width = max(1, round(width * ratio));
    canvas.height = max(1, round(height * ratio));
    if (frameBuffer) frameBuffer.free();
    // На слабой видеокарте сначала уходит сглаживание, потом чёткость.
    frameBuffer = target(canvas.width, canvas.height, quality < 0.7 ? 1 : min(4, gl.getParameter(gl.MAX_SAMPLES)));
  }
  resize();
  function project(x, y, z) {
    let q = sub([x, y, z], focus);
    return [
      (1 + dot(q, viewRight) / halfW) * width * 0.5,
      (1 - dot(q, viewUp) / halfH) * height * 0.5,
      dot(q, eyeVec),
    ];
  }
  /** Сколько единиц города помещается в половину ширины холста при zoom 1. */
  function reach() {
    const ratio = width / height;
    return max(ratio < 0.76 ? 20.85 : 22.2, ratio * (height < 720 ? 17.5 : 16.4));
  }
  function render(time) {
    let ratio = canvas.width / canvas.height;
    halfW = reach() / zoom;
    halfH = halfW / ratio;
    eyeVec = [sin(angle) * cos(incline), sin(incline), cos(angle) * cos(incline)];
    viewRight = [cos(angle), 0, -sin(angle)];
    viewUp = cross(eyeVec, viewRight);
    focus = add(aim, add(mul(viewRight, (1 - 2 * place[0]) * halfW), mul(viewUp, (2 * place[1] - 1) * halfH)));
    gl.enable(gl.DEPTH_TEST);
    for (let sh of needShadow ? [true, false] : [false]) {
      let p = sh ? shadow : paint;
      if (sh) {
        shadeMap.begin();
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1.3, 2.3);
        gl.disable(gl.BLEND);
      } else {
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        frameBuffer.begin();
      }
      p.use();
      for (let [name, a] of Object.entries({
        rightV: viewRight,
        upV: viewUp,
        eye: eyeVec,
        focus,
        lightV: sun,
        lr: sr,
        lu: su,
        night,
        time,
        view: [halfW, halfH],
        isShade: sh ? 1 : 0,
      }))
        p.set(name, a);
      if (!sh) {
        p.bind('shades', shadeMap.d, 0);
        p.bind('chart', chart, 1);
      }
      function draw(g, x = 0, y = 0, z = 0, theta = 0, scaleY = 1, rz = 0, wide = 1, colour = 0) {
        if (!g || scaleY <= 0) return;
        p.set('off', [x, y, z]);
        p.set('sz', [wide[0] ?? wide, scaleY, wide[1] ?? wide]);
        p.set('rot', [cos(theta), sin(theta)]);
        p.set('spin', [cos(rz), sin(rz)]);
        p.set('mid', g.mid);
        p.set('size', g.span);
        p.set('paint', rgb(colour));
        gl.bindVertexArray(g.vao);
        gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0);
      }
      world(draw, sh, time);
    }
    gl.bindVertexArray(null);
    needShadow = false;
    frameBuffer.end();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    final.use();
    final.set('night', night);
    final.set('blur', ambient ? 0.4 : 0.25);
    final.set('span', 2 * halfW);
    final.set('screen', [canvas.width, canvas.height]);
    final.bind('beauty', frameBuffer.c, 0);
    final.bind('depths', frameBuffer.d, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Районы. Новый уровень докачивается и встаёт на место, когда готов.
  const models = new Map();
  let wanted = first;
  /** Ракурс, в котором камера держит в окне целое здание. */
  let framed = null;
  function settle(i, level) {
    sites[i].model = models.get(i + ':' + level);
    sites[i].tier = level;
    needShadow = true;
    // На пустом участке выросло высокое здание: камера отходит, чтобы оно поместилось.
    if (framed?.site === i) look(framed);
  }
  /** Высота того, что построено на участке. Колесо обозрения крутится отдельной моделью. */
  const roof = (i) => (i === 6 && sites[i].tier > 0 ? 5.1 : sites[i].model.top);
  /**
   * Здания в движении: участок → когда начал и как. Растёт с земли, а перед этим
   * уходит в неё (sink), или только подпрыгивает (hop), если не растёт уже сейчас.
   */
  const rising = new Map();
  function raise(id, { hop = false, sink = 0, after = sink } = {}) {
    if (motion.matches || (hop && rising.has(id))) return;
    rising.set(id, { hop, sink, t: performance.now() * 0.001 + after });
  }
  async function deliver(i, level, order) {
    const id = i + ':' + level;
    if (!models.has(id)) {
      const model = await loadModel(`s${i}${level}`);
      if (stopped) return;
      if (!models.has(id)) models.set(id, upload(assemble(model, props)));
    }
    // Очереди участок ждёт таким, каким был: сплющенное здание на нём выглядело чёрной ямой.
    if (order > 0 && !motion.matches) await new Promise((next) => setTimeout(next, order * 140));
    // Пока файл шёл, ползунок времени мог уехать дальше.
    if (stopped || wanted[i] !== level) return;
    settle(i, level);
    if (order >= 0) raise(i);
  }
  /** animate — участок или несколько участков, которые вырастут на глазах по очереди. */
  function update(tiers, animate = -1) {
    wanted = tiers;
    rising.clear();
    const grown = [animate].flat();
    const changed = tiers.map((level, i) => (sites[i].tier === level ? null : deliver(i, level, grown.indexOf(i))));
    for (const i of grown) if (i >= 0 && !changed[i]) raise(i);
    // Сеть пропала — район остаётся прежним, город продолжает жить.
    void Promise.allSettled(changed).then(() => !stopped && drawChart());
  }
  for (const [i, level] of first.entries()) {
    models.set(i + ':' + level, upload(assemble(await loadModel(`s${i}${level}`), props)));
    settle(i, level);
  }
  drawChart();

  function world(draw, shadow, t) {
    if (!shadow) draw(sea);
    draw(ground);
    for (let i = 0; i < sites.length; i++) {
      const a = sites[i],
        move = rising.get(i);
      let h = 1;
      if (move) {
        const u = clamp((t - move.t) / 1.15);
        // Не ноль: газон района в той же модели, без неё в первый кадр зияла яма.
        h = move.hop ? 1 + 0.2 * sin(u * PI * 3) * (1 - u) ** 2 : max(0.02, 1 + 2.70158 * (u - 1) ** 3 + 1.70158 * (u - 1) ** 2);
        if (move.sink && t < move.t) h = max(0.02, clamp((move.t - t) / move.sink) ** 1.6);
        if (!shadow && !move.hop && u > 0 && u < 1)
          for (let k = 0; k < 26; k++)
            draw(
              spark,
              a.x + 3 * sin(k * 7 + u * 2),
              0.5 + sin(u * PI * 0.76) * (3 + (k % 6)),
              a.z + 2.55 * cos(k * 7 + u * 2),
              k,
              1 - u,
            );
        if (!shadow && !move.hop && u < 1) for (const q of [0, 0.16, 0.32]) if (u > q) draw(halo, a.x, 0.24, a.z, 0, 1, 0, 0.6 + (u - q) * 6);
        if (u === 1) rising.delete(i);
      }
      draw(a.model, a.x, i === 7 ? 0.175 : 0.11, a.z, 0, shadow ? 1 : h);
      if (i === 6 && a.tier > 0) {
        let r = t * 0.152;
        draw(thing.wheel, a.x, 2.92, a.z, 0, 1, r);
        for (let j = 0; j < 12; j++) {
          let b = (j * PI) / 6 + r;
          draw(thing.cabin, a.x + cos(b) * 2.15, 2.92 + sin(b) * 2.15, a.z, 0, 1, 0, 1, CABS[j % 4]);
        }
      }
    }
    if (shadow) return;
    const water = -1.06;
    for (let j = 0; j < 6; j++) {
      let k = j % 3;
      draw(
        thing.yacht,
        (j < 3 ? -1 : 1) * (6.88 + k * 2.06),
        water + 0.024 * sin(t * 2 + j),
        15.96 + 0.12 * sin(j),
        (j % 2) * 0.21 - 0.11,
        1,
        0.05 * sin(t + j),
        1,
        SAILS[j % 4],
      );
    }
    for (let j = 0; j < 2; j++)
      draw(
        thing.yacht,
        (j === 0 ? -1 : 1) * (18.5 + sin(0.2 * t + j) * 1.4),
        water,
        ((t * 0.49 + 17 * j + 4) % 42) - 21,
        0.06,
        1,
        0.055 * sin(t + j),
        1,
        SAILS[j + 1],
      );
    draw(thing.barge, ((t * 1.62 + 21) % 68) - 34, water, 6.37, PI * 0.5);
    draw(thing.balloon, -16.95 + 1.09 * sin(t * 0.114), 6.2 + 0.47 * cos(t * 0.4), -3.2 + 1.7 * sin(t * 0.18), t * 0.08);
    for (let j = 0; j < 16; j++) {
      let a = (t * (1.45 + 0.1 * (j % 3)) + j * 5.837) % 91.06,
        x,
        z,
        yaw;
      if (a < 29.3) {
        x = a - 14.65;
        z = -11.775;
        yaw = PI / 2;
      } else if (a < 45.53) {
        x = 14.35;
        z = a - 41.37;
        yaw = 0;
      } else if (a < 74.83) {
        x = 14.65 - (a - 45.53);
        z = 3.865;
        yaw = -PI / 2;
      } else {
        x = -14.35;
        z = 4.16 - (a - 74.83);
        yaw = PI;
      }
      drive(j % 8 === 5 ? thing.bus : thing.car, x, z, yaw, PAINTS[j % 6], j % 8 === 5 ? 0.8 : 0.48);
    }
    for (let j = 0; j < 9; j++) {
      let x = 31 - ((t * 2.3 + j * 7.38) % 62);
      if (abs(x) < 14.44) drive(thing.car, x, -4.56, -PI / 2, PAINTS[j % 5], 0.48);
    }
    function drive(model, x, z, yaw, colour, long) {
      // Мягкая тень привязывает машину к дороге: живых теней у едущих нет.
      draw(blot, x, 0.05, z, yaw, 1, 0, [0.29, long]);
      draw(model, x, 0.046, z, yaw, 1, 0, 1, colour);
    }
    for (let k = 0; k < 2; k++) draw(jets[k], 0, 0.17, 0, 0, 0.62 + 0.38 * sin(t * 1.3 + k * PI));
    // Облака обходят город стороной и не закрывают здания.
    for (let j = 0; j < 8; j++) {
      const a = j * 0.79 + t * 0.006 + (j % 2) * 0.2,
        r = 31 + 3.5 * (j % 3);
      draw(thing['cloud' + (j % 3)], r * cos(a), 4.2 + 1.3 * (j % 3) + 0.2 * sin(t * 0.3 + j), r * 0.86 * sin(a), angle, 1, 0, 0.85 + 0.2 * (j % 3));
    }
    for (let j = 0; j < 9; j++) {
      const flock = j < 5 ? 0 : 1,
        a = t * (flock ? 0.17 : -0.13) + j * 0.16,
        r = (flock ? 13 : 17.5) + (j % 3) * 0.7;
      draw(
        thing.gull,
        r * cos(a) + (flock ? 4 : -2),
        6.6 + flock * 1.6 + 0.35 * sin(t * 0.7 + j),
        r * 0.8 * sin(a),
        flock ? -a : PI - a,
        0.35 + 1.5 * abs(sin(t * (4.2 + (j % 3) * 0.5) + j)) * (0.4 + 0.6 * max(0, sin(t * 0.5 + j))),
      );
    }
    // Дельфины выпрыгивают парой раз в несколько секунд.
    for (let j = 0; j < 2; j++) {
      const lap = t * 0.105 + j * 0.05,
        u = (lap % 1) * 5.2,
        n = Math.floor(lap);
      if (u > 1) continue;
      const side = n % 2 ? 1 : -1;
      draw(thing.dolphin, side * 21.5 + 3.4 * (u - 0.5), water - 0.25 + 5.2 * u * (1 - u), 4 + ((n * 5.3) % 11) - j * 0.8, 0, 1, 0.95 - 1.9 * u, 1.35);
    }
    // Ночью над городом, где построено три района и больше, идёт салют.
    if (night > 0.6 && sites.filter((s, i) => i < 7 && s.tier > 0).length >= 3)
      for (let k = 0; k < 2; k++) {
        const lap = t * 0.24 + k * 0.5,
          n = Math.floor(lap) * 2 + k,
          u = lap % 1,
          x = 17 * sin(n * 2.4),
          z = -13 - 4 * abs(cos(n * 1.7)),
          top = 8.2 + 1.6 * sin(n * 3.1);
        if (u < 0.22) draw(party[n % 4], x, mix(0, top, u / 0.22), z, 0, 1.6);
        else if (u < 0.72) {
          const q = (u - 0.22) / 0.5,
            out = 3 * (1 - (1 - q) ** 3);
          for (let i = 0; i < 30; i++) {
            const h = 1 - (2 * (i + 0.5)) / 30,
              w = Math.sqrt(1 - h * h),
              a = i * 2.4;
            draw(party[(n + (i % 2)) % 4], x + out * w * cos(a), top + out * h - 1.5 * q * q, z + out * w * sin(a), 0, 1.15 * (1 - q), 0, 1.15 * (1 - q));
          }
        }
      }
    for (let j = 0; j < 34; j++) {
      let a = j * 6.24 + t * 0.32;
      draw(thing.person, 11.8 * sin(a * 0.13), 0.053, j % 2 ? 4.904 : -5.08 - 0.065 * cos(a), j * 2.1, 1, 0, 1, SHIRTS[j % 4]);
    }
  }

  // Camera and hit testing
  function align(i) {
    active = i;
    let s = sites[i];
    angleTo = angle + Math.atan2(sin(0.31 - angle), cos(0.31 - angle));
    incTo = 0.53;
    zTo = mob() ? 3.18 : 2.54;
    let size = max(22.2, (width / height) * 14.7) / zTo,
      offset = mob() ? 0 : min(0.43, 420 / width) * size;
    aimTo = [s.x + offset * cos(0.31), s.tier <= 0 ? 0.7 : s.y * 0.73, s.z - offset * sin(0.31)];
    if (mob())
      aimTo = add(
        aimTo,
        mul(
          [-sin(0.31) * sin(0.53), cos(0.53), -cos(0.31) * sin(0.53)],
          ((-size * height) / width) * 0.39,
        ),
      );
  }
  // Шторка или колонка со списком закрывает часть экрана: город встаёт
  // в середину того, что осталось.
  let covered = false;
  function viewAll() {
    active = -1;
    angleTo = angle + Math.atan2(sin(0.39 - angle), cos(0.39 - angle));
    incTo = mob() ? 0.83 : 0.625;
    zTo = 1;
    aimTo = [0, 1.65, 0];
    if (!covered) return;
    if (mob()) {
      const down = (max(20.85, (width / height) * 16.4) * height * 0.46) / width;
      aimTo = add(aimTo, mul([-sin(0.39) * sin(incTo), cos(incTo), -cos(0.39) * sin(incTo)], -down));
    } else {
      zTo = 0.92;
      const aside = (max(22.2, (width / height) * 16.4) / zTo) * 2 * min(0.18, 203 / width);
      aimTo = add(aimTo, [aside * cos(0.39), 0, -aside * sin(0.39)]);
    }
  }

  function select(index, beside = false) {
    spin = false;
    covered = beside;
    if (index >= 0) align(index);
    else viewAll();
  }
  let moved = false;
  function watchView() {
    const next =
      active < 0 && !covered && (abs(sin((angleTo - 0.39) / 2)) > 0.03 || abs(incTo - (mob() ? 0.83 : 0.625)) > 0.05 || abs(zTo - 1) > 0.05);
    if (next === moved) return;
    moved = next;
    onMoved?.(moved);
  }
  const scale = (f) => (zTo = clamp(zTo * f, 0.65, 4.6));
  const pointers = new Map();
  const local = (e) => {
    const box = canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  let begin = null,
    spacing = 0;
  const distance = () => Math.hypot(...sub(...pointers.values()));
  function siteAt(at, limit = 1.01) {
    let best = limit,
      idx = -1;
    const r = width / (2 * halfW);
    for (let [i, s] of sites.entries())
      for (let h of [0, 0.4, 0.85]) {
        let [x, y] = project(s.x, 0.3 + (s.tier > 0 ? roof(i) : 0) * h, s.z);
        let score = Math.hypot((x - at[0]) / (r * (i === 7 ? 2.35 : 3.75)), (y - at[1]) / (r * 2.92));
        if (score < best) {
          best = score;
          idx = i;
        }
      }
    return idx;
  }
  let hovered = -1;
  function hover(index) {
    if (index === hovered) return;
    hovered = index;
    canvas.style.cursor = index >= 0 ? 'pointer' : '';
    onHover?.(index);
  }
  // Скорость пальца, пикселей в миллисекунду: отпустили на ходу — город докрутится сам.
  let speed = 0,
    dragged = 0;
  if (!ambient || turn) {
    canvas.onpointerleave = () => hover(-1);
    canvas.onpointerdown = (e) => {
      // На странице хватает одного пальца, правая кнопка мыши — это меню браузера.
      if (e.button > 0 || (turn && !e.isPrimary)) return;
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, local(e));
      begin = pointers.size === 1 ? local(e) : null;
      if (pointers.size === 2) spacing = distance();
      spin = false;
      speed = 0;
      // Взялись за город — он останавливается под пальцем там, где стоял.
      angleTo = angle;
      onStop();
    };
    canvas.onpointermove = (e) => {
      const a = pointers.get(e.pointerId),
        at = local(e);
      if (!a) {
        if (e.pointerType === 'mouse') hover(siteAt(at));
        return;
      }
      hover(-1);
      pointers.set(e.pointerId, at);
      if (pointers.size === 2) {
        const d = distance();
        if (spacing > 2) scale(d / spacing);
        spacing = d;
        speed = 0;
        return;
      }
      if (begin && Math.hypot(...sub(at, begin)) > 4) begin = null;
      const across = at[0] - a[0];
      speed = mix(speed, across / max(1, e.timeStamp - dragged), 0.5);
      dragged = e.timeStamp;
      angleTo -= across * 0.0065;
      if (!turn) incTo = clamp(incTo + (at[1] - a[1]) * 0.004, 0.28, 1.32);
    };
    canvas.onpointercancel = (e) => {
      pointers.delete(e.pointerId);
      begin = null;
      touched = last;
    };
    canvas.onpointerup = (e) => {
      if (!pointers.delete(e.pointerId)) return;
      touched = last;
      if (begin) {
        begin = null;
        onSelect(siteAt(local(e)));
      } else if (!pointers.size && e.timeStamp - dragged < 90 && !motion.matches) angleTo -= clamp(speed * 1.5, -1.5, 1.5);
    };
  }

  const events = new AbortController();
  const { signal } = events;
  if (!ambient) canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      scale(exp(-e.deltaY * 0.001));
    },
    { passive: false, signal },
  );
  // Следим за самим холстом: в Safari окно меняет высоту при каждой прокрутке,
  // а пересобирать кадр нужно, только когда изменился город.
  const fitted = () => canvas.clientWidth + 'x' + canvas.clientHeight + '@' + devicePixelRatio;
  let fit = fitted();
  function refit() {
    if (stopped || !canvas.clientWidth || fit === fitted()) return;
    fit = fitted();
    try {
      resize();
      if (view) return;
      if (active >= 0) align(active);
      else if (covered) viewAll();
      else incTo = mob() ? 0.83 : 0.625;
    } catch {
      onFailure();
    }
  }
  const frameWatch = new ResizeObserver(refit);
  frameWatch.observe(canvas);
  window.addEventListener('resize', refit, { signal });
  canvas.addEventListener(
    'webglcontextlost',
    () => {
      if (!stopped) onFailure();
    },
    { signal },
  );
  /** Камера едет, здание растёт или город крутят: нужен каждый кадр экрана. */
  const busy = (turnTo) =>
    spin ||
    pointers.size > 0 ||
    rising.size > 0 ||
    abs(turnTo - angle) > 0.02 ||
    abs(incTo - incline) + abs(zTo - zoom) + abs(nightTo - night) > 0.01 ||
    Math.hypot(...sub(aimTo, aim)) > 0.02 ||
    Math.hypot(...sub(placeTo, place)) > 0.002;
  function loop(ms) {
    if (stopped) return;
    frame = requestAnimationFrame(loop);
    const t = ms * 0.001;
    if (grain) zTo = (grain * 2 * reach()) / width;
    const turnTo = angleTo + (pointers.size || motion.matches ? 0 : swing * sin((t - touched) * 0.38));
    // «Уменьшить движение»: город стоит, хватает редких кадров на случай новой модели.
    const pace = busy(turnTo) ? 60 : motion.matches ? 4 : fps;
    if (document.hidden || t - last < 1 / pace - 0.005) return;
    const gap = t - last,
      dt = min(0.09, gap);
    last = t;
    // Слабая видеокарта: снижаем чёткость, а не плавность. Чем дольше кадр, тем скорее.
    if (pace > 4) slow = clamp(slow + (gap > 0.042 ? min(14, gap * 24) : -1.5), 0, 40);
    if (slow === 40 && quality > 0.5) {
      slow = 0;
      quality *= gap > 0.2 ? 0.5 : 0.8;
      resize();
    }
    // Не помогло, кадры всё ещё тянутся: город внутри страницы уступает место картинке.
    crawl = gap > 0.12 && quality <= 0.5 ? crawl + 1 : 0;
    if (crawl > 5 && strict) {
      cancelAnimationFrame(frame);
      return onFailure('slow');
    }
    if (spin) angleTo += dt * 0.158;
    if (!ambient) watchView();
    const k = motion.matches ? 1 : 1 - exp(-dt * 8);
    angle = mix(angle, turnTo, k);
    incline = mix(incline, incTo, k);
    zoom = mix(zoom, zTo, k);
    night = mix(night, nightTo, k);
    aim = aim.map((x, j) => mix(x, aimTo[j], k));
    place = place.map((x, j) => mix(x, placeTo[j], k));
    try {
      render(motion.matches ? 0 : t);
    } catch {
      cancelAnimationFrame(frame);
      onFailure();
      return;
    }
    placePins(k);
  }
  // Названия зданий. На узком экране соседние подписи налезали бы друг на
  // друга: дальняя поднимается ровно настолько, чтобы обе читались.
  const lifts = sites.map(() => 0);
  function placePins(k) {
    const shown = [];
    for (const [i, site] of sites.entries()) {
      const pin = pins[i];
      if (!pin || pin.hidden) {
        lifts[i] = 0;
        continue;
      }
      // На телефоне и планшете подпись стоит у верхних этажей башни: над крышей она легла бы на заголовок.
      const [x, y] = project(site.x, site.tier > 0 ? min(roof(i), width < 1024 ? 4.4 : 99) + 0.6 : 1.23, site.z);
      const w = pin.offsetWidth / 2;
      shown.push({ i, pin, x: clamp(x, w + 8, max(w + 8, width - w - 8)), y, w, h: pin.offsetHeight, up: 0 });
    }
    shown.sort((a, b) => b.y - a.y);
    for (const [n, a] of shown.entries())
      for (const b of shown.slice(0, n)) {
        if (abs(a.x - b.x) >= a.w + b.w + 4) continue;
        const gap = b.y - b.up - (a.y - a.up);
        if (gap < a.h + 3) a.up += a.h + 3 - gap;
      }
    for (const { i, pin, x, y, up } of shown) {
      lifts[i] = mix(lifts[i], up, k);
      pin.style.transform = 'translate(' + round(x) + 'px,' + round(max(y - lifts[i], pinTop + pin.offsetHeight)) + 'px) translate(-50%,-100%)';
    }
  }
  /** Сколько единиц города занимают на экране здание и его газон, и где середина этого места. */
  function lot(id) {
    const c = cos(incTo),
      deep = (PLOT[0] * abs(sin(angleTo)) + PLOT[1] * abs(cos(angleTo))) * sin(incTo) * 0.5,
      high = max(deep, roof(id) * c);
    return { w: PLOT[0] * abs(cos(angleTo)) + PLOT[1] * abs(sin(angleTo)), h: high + deep, y: (high - deep) / 2 / c };
  }
  /**
   * Ракурс города внутри страницы. aim — точка, на которую смотрит камера, site
   * вместо неё — середина здания, fit — окно в пикселях, в которое здание с
   * газоном помещается целиком. place — где на холсте эта точка стоит, доли
   * ширины и высоты. unit вместо zoom — сколько пикселей в единице города.
   * swing — насколько город покачивается сам, радианы. pinTop — выше этой
   * линии холста, в пикселях, подписи не поднимаются.
   */
  function look(next, instant = false) {
    if (next.angle !== undefined) angleTo = instant ? next.angle : angle + Math.atan2(sin(next.angle - angle), cos(next.angle - angle));
    if (next.incline !== undefined) incTo = next.incline;
    const box = next.site === undefined ? null : lot(next.site);
    if (next.site !== undefined || next.aim) framed = box && next.fit ? next : null;
    if (box && next.fit) grain = min(next.fit[0] / box.w, next.fit[1] / box.h);
    else if (next.zoom !== undefined || next.unit !== undefined) grain = next.unit ?? null;
    if (grain) zTo = (grain * 2 * reach()) / width;
    else if (next.zoom !== undefined) zTo = next.zoom;
    if (next.swing !== undefined) swing = next.swing;
    if (next.place) placeTo = next.place;
    pinTop = next.pinTop ?? 0;
    if (box) aimTo = [sites[next.site].x, box.y, sites[next.site].z];
    else if (next.aim) aimTo = next.aim;
    touched = last;
    if (!instant) return;
    angle = angleTo;
    incline = incTo;
    zoom = zTo;
    aim = aimTo;
    place = placeTo;
  }
  if (view) look(view, true);
  else if (mob()) incline = incTo = 0.83;
  frame = requestAnimationFrame(loop);
  return {
    look,
    /** Пауза, когда карточка с городом ушла за край экрана. */
    run(on) {
      cancelAnimationFrame(frame);
      if (on && !stopped) frame = requestAnimationFrame(loop);
    },
    update,
    raise,
    select,
    scale,
    night(value, instant = false) {
      nightTo = Number(value);
      if (instant) night = nightTo;
    },
    spin(value) {
      spin = value;
    },
    /** Снимок того, что сейчас на экране; null — браузер не смог. */
    snapshot() {
      render(last);
      return new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.94));
    },
    dispose() {
      stopped = true;
      cancelAnimationFrame(frame);
      events.abort();
      frameWatch.disconnect();
      canvas.onpointerdown = canvas.onpointermove = canvas.onpointerup = canvas.onpointercancel = canvas.onpointerleave = null;
      models.clear();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
