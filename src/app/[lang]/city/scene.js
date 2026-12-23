/* WebGL2 diorama. All GPU resources and input handlers belong to one canvas.
 * Vertex colours use packed RGB plus a high byte for the material:
 * 0 matte, 1 lit window, 2 gold, 3 sea, 4 emissive, 5 fountain water,
 * 6 foliage (sways in the wind), 7 grass, 8 cloud. */
export function createScene(canvas, onSelect, pins, onFailure, onStop, options = {}) {
  // ambient: декоративный город в карточке или на первом экране. Он не ловит
  // указатель и колесо, рисуется реже и держит заданный ракурс view.
  // onHover: район под курсором мыши (или -1).
  const { ambient = false, fps = 48, view = null, onHover = null } = options;
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'default' });
  if (!gl) throw Error('WebGL 2');
  let active = -1,
    construction = null,
    spin = false,
    last = 0,
    frame,
    stopped = false;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Размер холста, а не окна: сцена живёт и на весь экран, и в карточке.
  let width = canvas.clientWidth || innerWidth,
    height = canvas.clientHeight || innerHeight;
  const mob = () => width <= 720;
  const modelCache = new Map();
  const { PI, sin, cos, min, max, abs, round, exp } = Math,
    T = 2 * PI,
    clamp = (v, a = 0, b = 1) => min(b, max(a, v)),
    mix = (a, b, k) => a * (1 - k) + b * k;
  const sub = (a, b) => a.map((x, i) => x - b[i]),
    add = (a, b) => a.map((x, i) => x + b[i]),
    mul = (a, n) => a.map((x) => x * n),
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    unit = (a) => mul(a, 1 / (Math.hypot(...a) || 1)),
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let seed = 3567;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function pick(a) {
    return a[Math.floor(rand() * a.length)];
  }
  let buf = new Float32Array(500000),
    ints = new Uint32Array(buf.buffer),
    ptr = 0;
  function push(p, c) {
    if (ptr + 4 > buf.length) {
      let old = buf;
      buf = new Float32Array(old.length * 2);
      buf.set(old);
      ints = new Uint32Array(buf.buffer);
    }
    buf[ptr++] = p[0];
    buf[ptr++] = p[1];
    buf[ptr++] = p[2];
    ints[ptr++] = c;
  }
  function tri(a, b, c, t) {
    push(a, t);
    push(b, t);
    push(c, t);
  }
  function quad(a, b, c, d, t) {
    tri(a, b, c, t);
    tri(a, c, d, t);
  }
  function box(x, y, z, w, h, d, c, yaw = 0) {
    let u = cos(yaw),
      s = sin(yaw),
      points = [];
    for (let j of [-0.5, 0.5])
      for (let i of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ])
        points.push([x + (u * i[0] * w + s * i[1] * d) * 0.5, y + j * h, z + (-s * i[0] * w + u * i[1] * d) * 0.5]);
    quad(...points.slice(0, 4), c);
    quad(...points.slice(4), c);
    for (let i = 0; i < 4; i++) {
      let j = (i + 1) % 4;
      quad(points[i], points[j], points[j + 4], points[i + 4], c);
    }
  }
  function column(a, b, r, R, col, n) {
    let v = unit(sub(b, a)),
      w = unit(cross(v, abs(v[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1])),
      q = cross(w, v),
      p,
      l;
    for (let i = 0; i <= n; i++) {
      let u = (T * i) / n,
        e = add(mul(w, cos(u)), mul(q, sin(u))),
        k = add(a, mul(e, r)),
        m = add(b, mul(e, R));
      if (i) {
        if (r) {
          tri(p, k, a, col);
          tri(p, k, m, col);
        }
        if (R) {
          tri(l, m, b, col);
          tri(p, m, l, col);
        }
      }
      p = k;
      l = m;
    }
  }
  function cyl(x, y, z, r, R, h, c, n = 20) {
    column([x, y - h / 2, z], [x, y + h / 2, z], r, R, c, n);
  }
  function rod(a, b, r, c, n = 8) {
    column(a, b, r, r, c, n);
  }
  function ball(x, y, z, rx, ry, rz, c, n = 12) {
    let prev,
      N = max(3, round(n * 0.55));
    for (let j = 0; j <= N; j++) {
      let v = (PI * j) / N,
        row = [];
      for (let i = 0; i <= n; i++) {
        let a = (T * (i + (j % 2) * 0.5)) / n;
        row.push([x + rx * sin(v) * cos(a), y + ry * cos(v), z + rz * sin(v) * sin(a)]);
        if (j && i) quad(prev[i - 1], prev[i], row[i], row[i - 1], c);
      }
      prev = row;
    }
  }
  function ring(x, y, z, r, w, c, n = 32) {
    let last;
    for (let i = 0; i <= n; i++) {
      let a = (T * i) / n,
        row = [];
      for (let j = 0; j <= 6; j++) {
        let d = (T * j) / 6,
          R = r + w * cos(d);
        row.push([x + R * cos(a), y + w * sin(d), z + R * sin(a)]);
        if (i && j) quad(last[j - 1], last[j], row[j], row[j - 1], c);
      }
      last = row;
    }
  }
  function mesh(fn) {
    ptr = 0;
    fn();
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, buf.subarray(0, ptr), gl.STATIC_DRAW);
    return { b, n: ptr / 4 };
  }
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
  function target(w, h, onlyDepth = false) {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    let tex = (depth) => {
      let t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        depth ? gl.DEPTH_COMPONENT24 : gl.RGBA8,
        w,
        h,
        0,
        depth ? gl.DEPTH_COMPONENT : gl.RGBA,
        depth ? gl.UNSIGNED_INT : gl.UNSIGNED_BYTE,
        null,
      );
      for (let p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D, p, depth && !onlyDepth ? gl.NEAREST : gl.LINEAR);
      for (let p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
      if (onlyDepth) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        depth ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        t,
        0,
      );
      return t;
    };
    let d = tex(true),
      c = onlyDepth ? null : tex(false);
    if (onlyDepth) {
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
    }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Framebuffer');
    return {
      d,
      c,
      f,
      w,
      h,
      begin() {
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.viewport(0, 0, w, h);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      },
      free() {
        gl.deleteTexture(d);
        if (c) gl.deleteTexture(c);
        gl.deleteFramebuffer(f);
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
layout(location=1) in vec4 color;
uniform vec3 off,sz;
uniform vec2 rot,spin;
uniform float isShade;
out vec3 wc;
flat out vec3 tint;flat out float mat;
void main(){
 vec3 p=vertex*sz;
 p.xy=mat2(spin.x,spin.y,-spin.y,spin.x)*p.xy;
 p.xz=mat2(rot.x,-rot.y,rot.y,rot.x)*p.xz;
 p+=off;mat=round(color.a*255.);
 if(mat==6.)p.xz+=vec2(.05,.03)*max(p.y-.35,0.)*sin(time*1.5+p.x*.8+p.z*.6);
 wc=p;
 vec3 v=p-focus;
 gl_Position=vec4(isShade>.5?lightSpace(p):vec3(dot(v,rightV)/view.x,dot(v,upV)/view.y,-dot(v,eye)/160.),1.);
 tint=color.bgr;
}`;
  const shadow = program(vs, 'void main(){}');
  const paint = program(
    vs,
    common +
      `
in vec3 wc; flat in vec3 tint; flat in float mat;out vec4 pixel;
uniform highp sampler2DShadow shades;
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
// Вечером дороги залиты тёплым светом фонарей.
float roadGlow(vec2 w){
 float a=min(abs(abs(w.x)-5.),abs(abs(w.x)-14.65)),b=min(min(abs(w.y+12.07),abs(w.y+4.29)),min(abs(w.y-4.16),abs(w.y-10.4)));
 float g=exp(-a*a*.62)*(.62+.38*cos(w.y*2.1))+exp(-b*b*.62)*(.62+.38*cos(w.x*2.1));
 return min(g,1.)*step(shore(w),.1);
}
float shadowAt(vec3 s){
 if(max(abs(s.x),abs(s.y))>.993)return 1.;
 vec3 u=s*.5+.5;float a=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)a+=texture(shades,u+vec3(float(i)*.0008,float(j)*.0008,-.00038));
 return a/9.;
}
void main(){
 vec3 p=wc,al=tint;
 vec3 N=normalize(cross(dFdx(p),dFdy(p)));
 if(dot(N,eye)<0.)N=-N;
 float lam=max(dot(N,lightV),0.),lit=shadowAt(lightSpace(p+N*.014));
 if(mat==3.){
 vec2 w=p.xz;
 float edge=shore(w);
 vec2 q=w*vec2(.42,.62)+time*vec2(.07,.05);
 float v=noise2(q+noise2(q*1.6-time*.16)*1.3),b=noise2(.11*w+v*.35);
 // Глубина: песчаная отмель, бирюза, открытое море.
 float near=exp(-max(edge,0.)*.62),mid=exp(-max(edge,0.)*.105);
 vec3 day=mix(vec3(.055,.43,.67),vec3(.13,.71,.79),clamp(mid*1.05+(b-.5)*.42,0.,1.));
 day=mix(day,vec3(.56,.92,.84),near*.72);
 day+=.07*(v-.5);
 // Солнечная сетка на мелководье.
 float net=1.-abs(noise2(w*1.15+vec2(time*.21,-time*.13))+noise2(w*1.4-vec2(time*.17,time*.1))-1.)*2.;
 day+=vec3(.13,.16,.13)*smoothstep(.45,1.,net)*mid*mid*.8;
 vec3 dark=mix(vec3(.03,.105,.235),vec3(.05,.27,.38),clamp(mid+(b-.5)*.35,0.,1.))+.02*(v-.5);
 vec3 c=mix(day,dark,night);
 // Блики: дорожка солнца днём, луны ночью.
 vec2 uv=vec2(dot(p,rightV),dot(p,upV));
 float n=noise2(uv*vec2(1.9,9.)+v*5.+time*.3);
 float path=.3+.9*exp(-pow((uv.x+9.)*.085,2.));
 c+=mix(vec3(.85,.95,.92),vec3(.42,.6,.85),night)*smoothstep(.8,.97,n)*smoothstep(.3,.8,v)*path*mix(.5,.34,night);
 // Огни города дрожат в воде у берега.
 c+=night*vec3(.95,.55,.2)*exp(-max(edge,0.)*.42)*smoothstep(.45,.9,noise2(uv*vec2(2.6,.7)+vec2(0.,time*.5)))*.36;
 // Прибой: кромка пены и две волны, что накатывают на берег.
 float wob=(v-.5)*.6,wave=fract(time*.11+b*.4);
 float foam=1.-smoothstep(.1,.3,edge+wob*.45);
 foam+=.55*smoothstep(.17,.0,abs(edge-2.6*(1.-wave)-wob))*wave*(1.-wave*wave);
 c=mix(c,mix(vec3(1.),vec3(.45,.62,.76),night),clamp(foam,0.,1.)*.82);
 // Луч маяка.
 vec2 m=w-vec2(-5.,-21.5);float turn=atan(m.y,m.x)-time*.42;
 c+=night*vec3(.5,.45,.28)*pow(max(cos(turn),0.),260.)*exp(-length(m)*.045);
 c*=mix(.66,1.,lit)*(1.-.13*cloudShade(w)*(1.-night));
 float dusk=4.*night*(1.-night);
 c=mix(c,c*vec3(1.22,.86,.8)+vec3(.09,.02,.01),dusk*.75);
 pixel=vec4(c,1.);return;
 }
 float hemi=clamp(N.y*.5+.5,0.,1.);
 float lum=dot(al,vec3(.25,.65,.1));
 if(mat==7.){
 // Трава живая: пятна света и полосы стрижки.
 float g=noise2(p.xz*2.6)*.6+noise2(p.xz*9.)*.4;
 al*=.9+.2*g+.035*sign(sin(p.x*5.2));
 }
 if(mat==6.)al*=.86+.2*clamp((p.y-.3)*.75,0.,1.)+.12*noise2(p.xz*3.+p.y*2.);
 if(mat==0.&&N.y>.97&&p.y<.2&&lum>.72){
 // Плитка на тротуарах; вдали шов растворяется, чтобы не рябило.
 vec2 k=p.xz*2.2,f=abs(fract(k)-.5),w=fwidth(k);
 float line=max(smoothstep(.5-.03-w.x,.5,f.x),smoothstep(.5-.03-w.y,.5,f.y));
 al*=1.-.09*line*(1.-smoothstep(.12,.4,max(w.x,w.y)));
 }
 lit*=1.-.42*cloudShade(p.xz-p.y*vec2(-.64,.49));
 vec3 amb=mix(vec3(.45,.41,.45),vec3(.64,.77,.93),hemi);
 vec3 day=al*(amb+vec3(.6,.48,.32)*lam*lit);
 day+=vec3(.036,.027,.033)*hemi;
 // Отсвет моря снизу и мягкий контур против солнца.
 day+=al*vec3(.0,.075,.085)*clamp(-N.y*.5+.5,0.,1.)*exp(-p.y*.3);
 day+=vec3(.12,.1,.07)*pow(1.-max(dot(N,eye),0.),3.)*lit;
 vec3 dark=al*(vec3(.25,.30,.47)+vec3(.19,.27,.40)*lit*lam)+vec3(.018,.03,.075);
 dark+=mix(vec3(dot(al,vec3(.3))),al,.6)*vec3(1.05,.6,.24)*roadGlow(p.xz)*exp(-max(p.y,0.)*1.25)*.5;
 vec3 c=mix(day,dark,night);
 bool glass=al.b>al.r+.12&&al.g>al.r+.08&&al.g<.79&&N.y<.5&&p.y>.36;
 if(glass){
 vec3 R=reflect(-eye,N);
 float sky=smoothstep(.35,.75,noise2(vec2(R.x*3.+p.x*.35+p.z*.35,p.y*.5-R.y*2.)+time*.02));
 float fres=.25+.75*pow(1.-max(dot(N,eye),0.),2.);
 c+=mix(vec3(.13,.2,.23),vec3(.02,.06,.11),night)*(.25+sky)*fres;
 c+=mix(vec3(.9,.8,.6),vec3(.2,.3,.4),night)*pow(max(dot(R,lightV),0.),24.)*lit;
 }
 if(mat==1.){c=mix(c,mix(vec3(1.,.55,.18),vec3(1.,.78,.42),lum),night*.99);c+=.075*(1.-night);}
 if(mat==2.){
 vec3 R=reflect(-eye,N);
 float g=pow(max(0.,dot(R,lightV)),16.);
 c=mix(al*vec3(.87,.69,.52),al*vec3(1.25,1.1,1.06),.55+.45*sin(R.y*6.))+g*vec3(1.,.98,.86)+.14*pow(1.-abs(dot(N,eye)),2.);
 c=mix(c,min(c,1.)*vec3(.9,.62,.3)+vec3(.12,.05,.0),night);
 }
 if(mat==4.)c=mix(al,al*vec3(1.1,.98,.86),night);
 if(mat==8.)c=mix(mix(vec3(.80,.89,.96),vec3(1.,.995,.98),clamp(N.y*.6+.5+.25*lam,0.,1.)),mix(vec3(.10,.16,.29),vec3(.20,.28,.44),hemi),night);
 if(mat==5.)c=mix(c,vec3(.2,.92,1.),.45);
 if(mat==0.&&p.y<.02)c*=.93;
 c=mix(c,vec3(.80,.9,1.),.09*clamp(dot(p,-eye)*.06,.0,1.)*(1.-night));
 float dusk=4.*night*(1.-night);
 c=mix(c,c*vec3(1.24,.9,.8)+vec3(.05,.012,.0)*lit,dusk*.75);
 pixel=vec4(c,1.);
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
 float tilt=smoothstep(.26,.5,abs(uv.y-.47));
 vec2 q=vec2(1.,0.);
 for(int j=0;j<12;j++){
  q=mat2(.866,.5,-.5,.866)*q;
  vec2 o=q*texel*clamp(screen.x/span*.115,2.,10.)*(j%2==0?.54:1.55);
  float dif=(d-texture(depths,uv+o).r)*320.;
  ao+=smoothstep(.09,.45,dif)*(1.-smoothstep(.55,2.2,dif));
  vec3 b=texture(beauty,uv+o*.6).rgb;soft+=b;
  if(night>.02)b=texture(beauty,uv+o*1.45).rgb;
  bloom+=b*smoothstep(mix(.93,.5,night),mix(1.,.91,night),b.r)*mix(.16,1.,night);
 }
 c=mix(c,soft/13.,tilt*blur);
 c*=1.-.04*ao*(1.-tilt);
 c+=bloom*mix(vec3(.1),vec3(.085,.066,.045),night);
 // Плечо кривой бережёт света, тени остаются прозрачными.
 c=min(c,1.);c=mix(c,c*c*(3.-2.*c),.22);
 float lum=dot(c,vec3(.24,.64,.12));c=mix(vec3(lum),c,1.09);
 c=mix(c,mix(vec3(.80,.93,.96),vec3(.10,.17,.32),night),.2*smoothstep(.62,1.05,uv.y));
 vec2 f=uv-.5;c*=1.028-.22*dot(f,f);
 outColor=vec4(c,1.);
}`,
  );
  const sun = unit([-0.64, 1, 0.49]),
    sr = unit(cross([0, 1, 0], sun)),
    su = cross(sun, sr),
    shadeMap = target(2048, 2048, true);
  let frameBuffer,
    angle = 0.39,
    angleTo = 0.39,
    incline = 0.625,
    incTo = 0.625,
    zoom = 1,
    zTo = 1,
    aim = [0, 1.65, 0],
    aimTo = [0, 1.65, 0],
    night = 0,
    nightTo = 0,
    viewRight,
    viewUp,
    eyeVec,
    halfW,
    halfH,
    needShadow = true,
    quality = 1,
    slow = 0;
  function resize() {
    width = canvas.clientWidth || innerWidth;
    height = canvas.clientHeight || innerHeight;
    let ratio = min(devicePixelRatio * 1.35 + 0.15, 2, 2400 / max(width, height)) * quality;
    canvas.width = round(width * ratio);
    canvas.height = round(height * ratio);
    if (frameBuffer) frameBuffer.free();
    frameBuffer = target(canvas.width, canvas.height);
  }
  resize();
  function project(x, y, z) {
    let q = sub([x, y, z], aim);
    return [
      (1 + dot(q, viewRight) / halfW) * width * 0.5,
      (1 - dot(q, viewUp) / halfH) * height * 0.5,
      dot(q, eyeVec),
    ];
  }
  function render(time) {
    let ratio = canvas.width / canvas.height;
    halfW = max(ratio < 0.76 ? 20.85 : 22.2, ratio * (height < 720 ? 17.5 : 16.4)) / zoom;
    halfH = halfW / ratio;
    eyeVec = [sin(angle) * cos(incline), sin(incline), cos(angle) * cos(incline)];
    viewRight = [cos(angle), 0, -sin(angle)];
    viewUp = cross(eyeVec, viewRight);
    gl.enable(gl.DEPTH_TEST);
    for (let sh of needShadow ? [true, false] : [false]) {
      let p = sh ? shadow : paint;
      if (sh) {
        shadeMap.begin();
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1.3, 2.3);
      } else {
        gl.disable(gl.POLYGON_OFFSET_FILL);
        frameBuffer.begin();
      }
      p.use();
      for (let [name, a] of Object.entries({
        rightV: viewRight,
        upV: viewUp,
        eye: eyeVec,
        focus: aim,
        lightV: sun,
        lr: sr,
        lu: su,
        night,
        time,
        view: [halfW, halfH],
        isShade: sh ? 1 : 0,
      }))
        p.set(name, a);
      if (!sh) p.bind('shades', shadeMap.d, 0);
      gl.enableVertexAttribArray(0);
      gl.enableVertexAttribArray(1);
      function draw(g, x = 0, y = 0, z = 0, theta = 0, scaleY = 1, rz = 0, wide = 1) {
        if (!g || scaleY <= 0) return;
        p.set('off', [x, y, z]);
        p.set('sz', [wide, scaleY, wide]);
        p.set('rot', [cos(theta), sin(theta)]);
        p.set('spin', [cos(rz), sin(rz)]);
        gl.bindBuffer(gl.ARRAY_BUFFER, g.b);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
        gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 16, 12);
        gl.drawArrays(gl.TRIANGLES, 0, g.n);
      }
      world(draw, sh, time);
    }
    needShadow = false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disableVertexAttribArray(0);
    gl.disableVertexAttribArray(1);
    final.use();
    final.set('night', night);
    final.set('blur', ambient ? 0.8 : 0.4);
    final.set('span', 2 * halfW);
    final.set('screen', [canvas.width, canvas.height]);
    final.bind('beauty', frameBuffer.c, 0);
    final.bind('depths', frameBuffer.d, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Architecture and landmarks
  function tech(level) {
    const tier = Math.max(1, Math.min(3, level | 0));
    const { cos, sin, PI, abs, sign } = Math;
    const tau = 2 * PI,
      white = 0xfffbed,
      pearl = 0xd5e9e7,
      steel = 0x88a9b7;
    const teal = 0x167c92,
      navy = 0x123852,
      ink = 0x133349,
      bronze = 0xc97935;
    const glow = 0x1000000,
      gold = 0x2ffbb38,
      amber = 0x1ffb239;
    const glass = [0x1a6484, 0x266e87, 0x287d96, 0x3093a2, 0x3ba6b6, 0x49b5bf, 0x64c5cc];
    // Low plinth, arcades and a broad stair to the shared atrium.
    box(0, 0.085, -0.22, 5.93, 0.17, 4.43, steel);
    box(0, 0.188, -0.22, 5.99, 0.065, 4.47, white);
    for (let i = 0; i < 3; i++) box(0.08, 0.035 + i * 0.068, 2.42 - i * 0.16, 1.62 - 0.08 * i, 0.07, 0.35, pearl);
    box(0.07, 0.232, 1.92, 1.38, 0.045, 0.42, bronze);
    box(-0.48, 0.45, -0.65, 3.35, 0.5, 3.43, navy);
    box(-0.48, 0.714, -0.65, 3.5, 0.09, 3.54, white);

    // The curtain wall is a continuous twisted squircle. A sloped roof is
    // formed by changing the heights of the uppermost curtain wall panels.
    const cx = -0.63,
      cz = -0.78,
      base = 0.7,
      levels = 14 + 2 * tier,
      sides = 24;
    const top = base + 0.386 * levels;
    function shell(i, f, delta = 0, offsetY = 0) {
      const t = f / levels,
        angle = (i * tau) / sides,
        a = -0.1 + t * (0.86 + t * 0.48);
      const r = 1.284 - 0.532 * t + 0.125 * sin(t * PI) + delta;
      const u = sign(cos(angle)) * abs(cos(angle)) ** 0.636 * r;
      const v = sign(sin(angle)) * abs(sin(angle)) ** 0.636 * r * 0.964;
      return [
        cx + u * cos(a) - v * sin(a),
        base + t * (top - base) + 0.47 * cos(angle - 0.24) * t ** 7 + offsetY,
        cz + v * cos(a) + u * sin(a),
      ];
    }
    function panel(i, j, f, g, delta, col) {
      quad(shell(i, f, delta), shell(i, g, delta), shell(j, g, delta), shell(j, f, delta), col);
    }
    for (let f = 0; f < levels; f++) {
      for (let i = 0; i < sides; i++) {
        let q = Math.floor(
          2.53 + 1.78 * cos(i * 0.523 + f * 0.065) + (1.25 * f) / levels + 0.67 * sin(i * 3.33 + f * 1.62),
        );
        let c = glass[Math.max(0, Math.min(6, q))];
        if ((i * 17 + f * 29 + f * f) % 13 < 3) c += glow;
        panel(i, i + 1, f, f + 1, 0, c);
        panel(i, i + 0.055, f, f + 1, 0.009, steel);
        panel(i, i + 1, f + 0.836, f + 0.964, 0.016, f === 5 || f === levels - 6 ? 0x1e3a355 : 0x72bfcd);
        if (f % 4 === 3) panel(i, i + 1, f + 0.93, f + 1, 0.024, pearl);
      }
      for (let k = 0; k < 4; k++) {
        const i = 3 + 6 * k;
        rod(shell(i, f, 0.034), shell(i, f + 1, 0.034), 0.085 - (0.023 * f) / levels, white, 7);
        if (tier >= 2) rod(shell(i + 1, f, 0.026), shell(i + 1, f + 1, 0.026), 0.029, pearl, 5);
      }
    }
    for (let i = 0; i < sides; i++) {
      const a = shell(i, levels, 0.075, 0.19),
        b = shell(i + 1, levels, 0.075, 0.19);
      quad(shell(i, levels, 0.05), a, b, shell(i + 1, levels, 0.05), white);
      quad(a, shell(i, levels, -0.072, 0.19), shell(i + 1, levels, -0.072, 0.19), b, pearl);
      tri(a, [cx, top + 0.1, cz], b, ink);
      if (tier >= 2) rod(a, b, 0.025, amber, 5);
    }
    cyl(cx, top + 0.295, cz, 0.356, 0.33, 0.5, teal, 16);
    cyl(cx, top + 0.56, cz, 0.39, 0.35, 0.075, white, 16);
    cyl(cx, top + 0.605, cz, 0.285, 0.262, 0.018, amber, 16);
    cyl(cx, top + 0.95, cz, 0.084, 0.026, 0.787, pearl, 8);
    ball(cx, top + 1.35, cz, 0.067, 0.068, 0.067, 0x1ff6644, 7);
    if (tier === 3) {
      ring(cx, top + 0.815, cz, 0.42, 0.029, gold, 24);
      for (let i = 0; i < 3; i++)
        rod(
          [cx, top + 0.65, cz],
          [cx + 0.4 * cos((i * tau) / 3), top + 0.81, cz + 0.4 * sin((i * tau) / 3)],
          0.016,
          white,
          5,
        );
    }
    // Projecting white floor plates and narrow fritted glass panels give
    // the second, lower research wing a very different silhouette.
    const lx = 2.068,
      lz = -0.925,
      n = 4 + 2 * tier;
    function garden(x, y, z, w, d) {
      box(x, y + 0.036, z, w, 0.072, d, pearl);
      box(x, y + 0.105, z, w * 0.95, 0.11, d * 0.9, 0x69ac56);
      for (let j = -1; j < 2; j++)
        ball(x + j * w * 0.33, y + 0.169, z, w * 0.172, 0.13, d * 0.43, j === 0 ? 0xacce52 : 0x75b946, 6);
    }
    for (let f = 0; f < n; f++) {
      let ax = lx,
        az = lz - 0.071 * f,
        aw = 1.445 - 0.016 * f,
        ad = 2.445 - f * 0.13,
        h = 0.22 + 0.401 * f;
      let color = glass[1 + (f % 4)];
      box(ax, h + 0.198, az, aw, 0.397, ad, color);
      box(ax, h + 0.36, az, aw + 0.076, 0.095, ad + 0.045, navy);
      box(ax, h + 0.413, az, aw + 0.235, 0.088, ad + 0.23, f === n - 1 ? amber : white);
      for (let j = -2; j <= 2; j++) {
        box(
          ax + (j * aw) / 5,
          h + 0.182,
          az + ad * 0.5 + 0.018,
          aw * 0.155,
          0.24,
          0.027,
          (f + 2 * j) % 3 === 0 ? color + glow : navy,
        );
        for (let s of [-1, 1]) {
          let sz = az + (ad * j) / 5;
          box(ax + s * (aw * 0.5 + 0.02), h + 0.192, sz, 0.045, 0.34, 0.026, pearl);
        }
      }
      if (f % 3 === 1) garden(ax, h + 0.45, az + ad * 0.5 + 0.19, 1.32, 0.245);
    }
    const roof = 0.26 + 0.401 * n,
      rz = lz - 0.071 * (n - 1);
    box(lx, roof + 0.085, rz, 1.02, 0.2, 0.79, pearl);
    for (let k = -1; k <= 1; k++) box(lx + k * 0.28, roof + 0.208, rz, 0.19, 0.055, 0.657, 0x24536a);
    // Two smaller connected laboratories, with a glass entrance between them.
    for (let s of [-1, 1]) {
      const ax = s * 1.796,
        az = 1.352,
        aw = 2.196,
        ad = 1.219,
        fl = s < 0 ? 3 : 2;
      box(ax, 0.214 + fl * 0.199, az, aw, fl * 0.398, ad, teal);
      for (let f = 0; f < fl; f++) {
        const h = 0.226 + 0.398 * f;
        box(ax, h + 0.355, az, aw + 0.134, 0.09, ad + 0.147, pearl);
        for (let j = -3; j <= 3; j++) {
          const dx = ax + j * 0.294;
          box(dx, h + 0.16, az + ad * 0.5 + 0.017, 0.253, 0.241, 0.03, (j + f) % 4 === 1 ? 0x136818c : 0x194b69);
          box(dx - 0.143, h + 0.158, az + ad * 0.5 + 0.037, 0.026, 0.29, 0.089, white);
        }
        for (let j = -1; j < 2; j++)
          box(ax + s * (aw * 0.5 + 0.025), h + 0.166, az + j * 0.365, 0.052, 0.31, 0.038, white);
      }
      let h = 0.226 + fl * 0.398;
      box(ax, h + 0.025, az, aw + 0.045, 0.06, ad + 0.027, white);
      garden(ax, h + 0.057, az + 0.387, aw - 0.1, 0.29);
      if (s < 0) {
        for (let j = -2; j <= 2; j++)
          for (let r = 0; r < 2; r++) {
            let x = ax + j * 0.38,
              z = az - 0.418 + 0.321 * r;
            box(x, h + 0.098, z, 0.36, 0.072, 0.29, steel);
            box(x, h + 0.137, z, 0.335, 0.018, 0.27, 0x23618e);
            box(x, h + 0.151, z, 0.015, 0.012, 0.27, 0xa5d0dd);
          }
      } else {
        box(ax, h + 0.107, az - 0.22, 1.66, 0.108, 0.61, 0x84cdce);
        for (let j = -2; j < 3; j++) box(ax + j * 0.37, h + 0.172, az - 0.22, 0.045, 0.031, 0.64, white);
      }
    }
    box(0, 0.632, 1.246, 1.582, 0.82, 0.915, navy);
    for (let j = -2; j <= 2; j++) box(j * 0.269, 0.546, 1.729, 0.243, 0.63, 0.05, 0x137838e);
    box(0, 1.022, 1.58, 1.66, 0.137, 1.18, white);
    box(0, 0.977, 2.17, 1.59, 0.062, 0.027, amber);
    for (let s of [-1, 1]) rod([s * 0.594, 0.223, 1.969], [s * 0.762, 1.001, 1.991], 0.044, pearl);
    // A gold and turquoise folded kite above the entrance.
    const peak = [0, 1.901, 1.57],
      bend = [0, 1.36, 1.94],
      tail = [0, 1.085, 1.67];
    for (let s of [-1, 1]) {
      const end = [s * 0.361, 1.48, 1.694];
      tri(peak, end, bend, s > 0 ? gold : amber);
      tri(end, tail, bend, s > 0 ? bronze : gold);
      tri(peak, tail, end, 0x14aa798);
    }
  }

  function tower(level) {
    const tier = Math.max(1, Math.min(3, level | 0)),
      { cos, sin, PI } = Math,
      tau = 2 * PI;
    const porcelain = 0xfffaf0,
      opal = 0xc2e5e3,
      shadow = 0x17637b;
    const glass = 0x155b1c0,
      brass = 0xe3973f,
      gold = 0x2ffbd32,
      amber = 0x1ffbf52;
    function at(a, r, y) {
      return [sin(a) * r, y, cos(a) * r];
    }
    function band(r, y, t, color, n = 36) {
      cyl(0, y, 0, r, r, t, color, n);
    }
    function hoop(r, y, h, w, color, n = 32) {
      for (let i = 0; i < n; i++) {
        const a = (i * tau) / n,
          b = ((i + 1) * tau) / n;
        quad(at(a, r, y), at(b, r, y), at(b, r, y + h), at(a, r, y + h), color);
        quad(at(a, r, y + h), at(b, r, y + h), at(b, r - w, y + h), at(a, r - w, y + h), color);
      }
    }
    // Three low concentric steps, a recessed circular lobby and a cantilever.
    band(2.125, 0.046, 0.092, opal, 48);
    band(1.991, 0.122, 0.07, porcelain, 48);
    band(1.866, 0.189, 0.075, opal, 48);
    band(1.715, 0.262, 0.08, porcelain, 48);
    band(1.42, 0.314, 0.049, amber);
    band(1.3, 0.525, 0.392, shadow);
    for (let i = 0; i < 24; i++) {
      let t = (i * tau) / 24;
      quad(
        at(t - 0.112, 1.316, 0.35),
        at(t + 0.112, 1.316, 0.35),
        at(t + 0.112, 1.316, 0.707),
        at(t - 0.112, 1.316, 0.707),
        i % 3 === 1 ? 0x2496a6 : glass,
      );
      rod(at(t + 0.127, 1.353, 0.31), at(t + 0.127, 1.47, 0.749), 0.036, porcelain, 5);
    }
    band(1.535, 0.752, 0.091, porcelain);
    band(1.474, 0.807, 0.052, brass);
    cyl(0, 0.919, 0, 1.457, 0.883, 0.195, porcelain, 36);
    band(0.96, 1.029, 0.052, gold);
    for (let dir of [-1, 1]) {
      box(0, 0.489, dir * 1.38, 0.411, 0.396, 0.26, shadow);
      box(0, 0.49, dir * 1.519, 0.288, 0.363, 0.024, 0x14f9ba5);
      box(0, 0.461, dir * 1.536, 0.02, 0.315, 0.021, brass);
      box(0, 0.703, dir * 1.539, 0.622, 0.077, 0.51, porcelain);
      for (let s of [-1, 1]) rod([s * 0.227, 0.31, dir * 1.558], [s * 0.267, 0.686, dir * 1.711], 0.023, brass, 6);
    }
    // Faceted blue lift core inside a white hourglass space frame.
    cyl(0, 2.62, 0, 0.361, 0.293, 3.39, shadow, 16);
    for (let i = 0; i < 12; i++) {
      let a = (i * tau) / 12;
      rod(at(a, 0.363, 1.04), at(a, 0.31, 4.29), i % 2 ? 0.035 : 0.027, i % 2 ? porcelain : glass, 5);
    }
    const stem = [
      [1.006, 1.112],
      [1.43, 0.817],
      [2.012, 0.608],
      [2.684, 0.498],
      [3.393, 0.502],
      [4.025, 0.599],
      [4.542, 0.752],
      [5.005, 0.953],
      [5.386, 1.13],
      [5.75, 1.265],
    ];
    for (let j = 0; j < 12; j++) {
      const a = ((j + 0.5) * tau) / 12;
      for (let i = 0; i < stem.length - 1; i++) {
        let [lo, r] = stem[i],
          [hi, R] = stem[i + 1];
        rod(at(a, r, lo), at(a, R, hi), i < 2 ? 0.068 : 0.049, porcelain, 6);
        rod(
          at(a, r - 0.02, lo),
          at(a + tau / 12, R - 0.02, hi),
          0.021,
          i % 3 === 2 && tier === 3 ? amber : opal,
          4,
        );
        if (i > 4 || i < 2 || tier > 1)
          rod(at(a, r - 0.019, lo), at(a - tau / 12, R - 0.019, hi), 0.018, porcelain, 4);
      }
    }
    for (let j = 1; j < stem.length; j++) {
      const [y, r] = stem[j];
      hoop(r + 0.046, y - 0.027, 0.068, 0.08, j === 5 || j === 8 ? amber : porcelain, 24);
    }
    cyl(0, 4.568, 0, 0.322, 0.617, 0.684, opal, 20);
    cyl(0, 4.986, 0, 0.613, 0.926, 0.282, shadow, 24);
    band(0.881, 5.082, 0.083, amber);
    band(0.95, 5.171, 0.086, porcelain);
    cyl(0, 5.36, 0, 0.794, 0.991, 0.286, glass, 24);
    if (tier >= 2) {
      // Observation gallery below the globe.
      hoop(1.208, 5.191, 0.079, 0.436, porcelain, 36);
      hoop(1.193, 5.306, 0.025, 0.031, brass, 36);
      for (let k = 0; k < 18; k++) {
        const a = (k * tau) / 18;
        rod(at(a, 1.181, 5.246), at(a, 1.181, 5.325), 0.015, porcelain, 4);
      }
    }
    // Gold sun orb cradled in the branching tips. Keep its face visible at
    // city scale by alternating short and tall tapered supports.
    const sy = 6.392,
      sr = 1.189;
    ball(0, sy, 0, sr, sr, sr, gold, 32);
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) * tau) / 12,
        even = i % 2 === 0;
      const joint = at(a, 1.265, 5.75),
        shoulder = at(a, 1.342, 6.334);
      const finial = at(a, even ? 1.43 : 1.371, even ? 7.438 : 6.928);
      rod(joint, shoulder, 0.043, porcelain, 6);
      rod(shoulder, finial, 0.03, porcelain, 6);
      let tip = at(a, even ? 1.44 : 1.378, even ? 7.746 : 7.086);
      rod(finial, tip, 0.017, tier === 3 ? gold : porcelain, 5);
      if (tier >= 2) ball(...tip, 0.042, 0.06, 0.042, amber, 6);
      for (let s of [-1, 1]) {
        const b = a + (s * PI) / 12;
        let branch = at(b, 1.312, 6.051);
        rod(joint, branch, 0.022, opal, 5);
        rod(branch, shoulder, 0.019, porcelain, 5);
        if (tier >= 2) rod(branch, at(b, 1.323, 6.62), 0.018, porcelain, 4);
      }
    }
    if (tier === 3) {
      hoop(1.38, 6.337, 0.032, 0.051, porcelain, 36);
      for (let j = 0; j < 12; j++) {
        let a = ((j + 0.5) * tau) / 12;
        for (let s of [-1, 1]) {
          rod(at(a, 1.364, 6.76), at(a + (s * PI) / 12, 1.317, 6.333), 0.014, porcelain, 4);
        }
      }
      // Lit ribs radiating from the base to the plinth.
      for (let j = 0; j < 18; j++) {
        if (j % 9 === 0) continue;
        const a = (j * tau) / 18;
        rod(at(a, 0.88, 1.016), at(a, 1.412, 0.836), 0.018, amber, 5);
        const p = at(a, 1.777, 0.252);
        cyl(...p, 0.049, 0.042, 0.11, brass, 6);
        ball(p[0], 0.327, p[2], 0.047, 0.045, 0.047, amber, 6);
      }
    }
  }

  // All positions are local to the district. The high color bit marks a lit surface.
  function observatory(level) {
    const { sin, cos, PI } = Math,
      tau = 2 * PI;
    const stone = 0xffefce,
      warm = 0xe4c18d,
      trim = 0xfffaf0,
      iron = 0x253c56,
      steel = 0x46718a,
      copper = 0xd58443,
      brass = 0xffc755,
      glass = 0x1348ca7,
      pale = 0x169c6d7,
      lamp = 0x1ffcb54;
    const X = -0.59,
      Z = -0.51;
    const drum = (y, r, b, h, c, n = 32) => cyl(X, y, Z, r, b, h, c, n);
    const radial = (a, r, y) => [X + r * sin(a), y, Z + r * cos(a)];
    const tile = (a, r, y, w, h, d, c) => box(...radial(a, r, y), w, h, d, c, a);
    // The lobby sits on an annular limestone plinth. A walkway connects the two wings.
    drum(0.073, 2.37, 2.31, 0.146, warm);
    drum(0.179, 2.28, 2.28, 0.084, trim);
    drum(0.275, 2.12, 2.08, 0.12, iron);
    drum(0.36, 2.09, 2.09, 0.062, brass);
    drum(0.995, 1.94, 1.94, 1.23, stone);
    drum(1.48, 1.978, 1.978, 0.129, copper);
    drum(1.62, 2.18, 2.18, 0.19, trim);
    drum(1.729, 2.16, 2.16, 0.04, steel);
    drum(1.96, 1.91, 1.91, 0.44, iron);
    for (let j = 0; j < 28; j++) {
      let a = (j * tau) / 28;
      if (j > 1 && j < 27) {
        tile(a, 1.938, 0.942, 0.347, 0.785, 0.066, iron);
        tile(a, 1.979, 0.949, 0.28, 0.68, 0.033, j % 3 ? glass : pale);
        tile(a, 1.997, 1.085, 0.293, 0.029, 0.021, trim);
        tile(a, 1.964, 0.543, 0.391, 0.069, 0.126, warm);
      }
      tile(a + (0.5 * tau) / 28, 1.919, 0.896, 0.059, 1.05, 0.119, trim);
      tile(a, 1.895, 1.931, 0.358, 0.208, 0.044, j % 2 ? pale : glass);
      const post = radial(a, 2.11, 1.902);
      box(...post, 0.026, 0.316, 0.026, iron);
      rod(radial(a, 2.11, 2.05), radial(((j + 1) * tau) / 28, 2.11, 2.05), 0.022, brass, 5);
    }
    // South entrance, bronze double doors and a short flight of stairs.
    for (let i = 0; i < 5; i++)
      box(X, 0.04 + i * 0.079, Z + 2.285 + (4 - i) * 0.233, 1.34, 0.086, 0.47, i % 2 ? stone : trim);
    box(X, 0.913, Z + 1.961, 1.21, 1.067, 0.139, iron);
    for (let k of [-1, 1]) {
      box(X + k * 0.232, 0.903, Z + 2.036, 0.42, 0.945, 0.033, glass);
      box(X + k * 0.056, 0.882, Z + 2.07, 0.031, 0.236, 0.044, brass);
      box(X + k * 0.608, 0.928, Z + 2.007, 0.14, 1.099, 0.252, trim);
      box(X + k * 0.708, 0.427, Z + 2.595, 0.137, 0.495, 0.139, iron);
      ball(X + k * 0.708, 0.711, Z + 2.595, 0.087, 0.087, 0.087, lamp, 7);
    }
    box(X, 1.431, Z + 2.112, 1.49, 0.104, 0.54, copper);
    box(X, 1.488, Z + 2.115, 1.55, 0.037, 0.544, brass);
    drum(2.167, 2.006, 2.006, 0.118, stone);
    drum(2.252, 1.971, 1.971, 0.055, brass);
    // Sliding two-part dome. Sweep around the horizontal axis to leave an actual slot.
    const yaw = -0.7,
      cy = 2.268,
      R = 1.932,
      slit = 0.443,
      sweep = Math.acos(slit / R);
    function loc(x, y, z) {
      return [X + x * cos(yaw) + z * sin(yaw), cy + y, Z - x * sin(yaw) + z * cos(yaw)];
    }
    const cap = (k, s, t, r = R) => loc(k * r * cos(s), r * sin(s) * sin(t), r * sin(s) * cos(t));
    const blue = [0x167d87, 0x228799, 0x2896a0, 0x127481, 0x26939b];
    for (const k of [-1, 1]) {
      for (let i = 0; i < 16; i++) {
        let a = (PI * i) / 16,
          b = (PI * (i + 1)) / 16;
        for (let j = 0; j < 9; j++) {
          let s = (sweep * j) / 9,
            e = (sweep * (j + 1)) / 9;
          if (j === 0) tri(cap(k, s, a), cap(k, e, a), cap(k, e, b), blue[i % 5]);
          else quad(cap(k, s, a), cap(k, e, a), cap(k, e, b), cap(k, s, b), blue[(i + 2 * j) % 5]);
          if (i % 2 === 0) rod(cap(k, s, a, R + 0.011), cap(k, e, a, R + 0.011), 0.017, 0x7ed5c3, 5);
        }
        const rim = (t) => cap(k, sweep, t, R + 0.015);
        tri(loc(k * slit, 0, 0), rim(a), rim(b), iron);
        rod(rim(a), rim(b), 0.058, brass, 7);
        if (k === 1)
          quad(
            cap(-1, sweep, a, R * 0.8),
            cap(-1, sweep, b, R * 0.8),
            cap(1, sweep, b, R * 0.8),
            cap(1, sweep, a, R * 0.8),
            iron,
          );
      }
    }
    // The objective lens, finder and housing share a single tilted optical axis.
    const elev = 0.72,
      axis = (s, x = 0, y = 0) => loc(x, s * sin(elev) + y * cos(elev), s * cos(elev) - y * sin(elev));
    const barrel = (d, e, r, t, n = 18) => rod(axis(d), axis(e), r, t, n);
    barrel(0.7, 2.35, 0.357, iron);
    barrel(1.91, 2.2, 0.398, copper);
    barrel(2.184, 3.24, 0.343, trim);
    barrel(2.224, 2.301, 0.371, brass);
    barrel(2.72, 2.824, 0.366, iron);
    barrel(3.06, 3.49, 0.42, iron);
    barrel(3.286, 3.509, 0.435, brass);
    barrel(3.506, 3.53, 0.387, 0x102849);
    barrel(3.528, 3.541, 0.302, 0x137697);
    barrel(3.54, 3.553, 0.246, 0x174163);
    rod(axis(3.55, 0.1, 0.107), axis(3.57, 0.1, 0.107), 0.064, 0x1bcf4ff, 7);
    rod(axis(2.3, 0, 0.441), axis(2.982, 0, 0.441), 0.085, iron, 8);
    for (let s of [2.41, 2.88]) rod(axis(s, 0, 0.336), axis(s, 0, 0.495), 0.048, brass, 6);
    // Instrument annex with a roof-mounted PV array.
    box(2.11, 0.103, -0.116, 1.955, 0.206, 4.524, warm);
    box(2.11, 0.606, -0.1, 1.727, 0.872, 4.27, stone);
    for (let k of [-1, 1]) {
      box(2.11 + 0.86 * k, 0.624, -0.1, 0.05, 0.532, 4.08, glass);
      for (let j = 0; j < 11; j++) box(2.11 + k * 0.897, 0.626, -2.12 + j * 0.403, 0.066, 0.62, 0.043, trim);
      box(2.11, 0.604, -0.1 + k * 2.14, 1.42, 0.571, 0.044, glass);
      for (let dx of [-0.67, -0.222, 0.222, 0.67]) box(2.11 + dx, 0.61, -0.1 + k * 2.174, 0.041, 0.6, 0.049, trim);
    }
    box(2.11, 1.022, -0.1, 1.902, 0.136, 4.423, trim);
    box(2.11, 1.103, -0.1, 1.804, 0.044, 4.317, steel);
    for (let j = 0; j < 2; j++) {
      let h = 0.378 - 0.618 * j;
      const pv = (a, b) => [1.334 + 1.55 * a, 1.465 - 0.25 * b, h + 0.546 * b];
      quad(pv(0, 0), pv(1, 0), pv(1, 1), pv(0, 1), 0x284e91);
      for (let i = 0; i <= 7; i++) rod(pv(i / 7, 0), pv(i / 7, 1), 0.011, 0xafd1ef, 4);
      for (let b of [0, 0.5, 1]) rod(pv(0, b), pv(1, b), 0.011, 0xafd1ef, 4);
      for (let a of [0.09, 0.91]) rod(pv(a, 0), [pv(a, 0)[0], 1.105, h], 0.034, iron, 4);
    }
    // A radio dish and a small receiver arm appear at the second milestone.
    if (level >= 2) {
      const az = 1.11,
        el = 0.794;
      cyl(2.152, 1.265, 1.518, 0.331, 0.29, 0.291, trim, 12);
      cyl(2.152, 1.508, 1.518, 0.126, 0.113, 0.392, iron, 8);
      function dish(s, t) {
        const u = s * cos(t),
          v = s * sin(t),
          q = s * s * 0.59;
        return [
          2.152 + u * cos(az) + (q * cos(el) - v * sin(el)) * sin(az),
          1.68 + q * sin(el) + v * cos(el),
          1.518 - u * sin(az) + (q * cos(el) - v * sin(el)) * cos(az),
        ];
      }
      let focus = [2.152 + 0.79 * cos(el) * sin(az), 1.68 + 0.79 * sin(el), 1.518 + 0.79 * cos(el) * cos(az)];
      for (let j = 0; j < 16; j++) {
        let a = (j * tau) / 16,
          b = ((j + 1) * tau) / 16;
        tri(dish(0, 0), dish(0.32, a), dish(0.32, b), trim);
        quad(dish(0.32, a), dish(0.32, b), dish(0.672, b), dish(0.672, a), j % 2 ? stone : trim);
        rod(dish(0.672, a), dish(0.672, b), 0.022, brass, 5);
        if (j % 4 === 0) rod(dish(0.56, a), focus, 0.014, iron, 4);
      }
      ball(...focus, 0.09, 0.09, 0.09, brass, 8);
    } else {
      for (let a of [-1, 1]) box(2.11 + a * 0.35, 1.213, 1.543, 0.54, 0.187, 0.409, trim);
    }
    const mx = 2.048,
      mz = -1.339;
    cyl(mx, 1.353, mz, 0.695, 0.62, 0.465, stone, 16);
    cyl(mx, 1.622, mz, 0.667, 0.667, 0.119, copper, 16);
    if (level >= 3) {
      // A golden armillary, with a clear tilt to each of its three orbital hoops.
      cyl(mx, 2.416, mz, 0.39, 0.21, 1.54, iron, 12);
      for (let j = 0; j < 6; j++) {
        let a = (tau * j) / 6;
        rod(
          [mx + 0.49 * sin(a), 1.65, mz + 0.49 * cos(a)],
          [mx + 0.248 * sin(a), 3.164, mz + 0.248 * cos(a)],
          0.06,
          brass,
          6,
        );
      }
      cyl(mx, 3.157, mz, 0.375, 0.38, 0.142, brass, 16);
      cyl(mx, 3.366, mz, 0.089, 0.089, 0.372, iron, 10);
      let y = 4.387;
      ball(mx, y, mz, 0.485, 0.485, 0.485, lamp, 14);
      for (let j = 0; j < 3; j++) {
        let r = 0.797 + j * 0.079,
          e = [0.35, 1.31, -1.05][j];
        const pt = (t) => [mx + r * sin(t), y + r * cos(t) * sin(e), mz + r * cos(t) * cos(e)];
        for (let i = 0; i < 28; i++)
          rod(pt((tau * i) / 28), pt((tau * (i + 1)) / 28), 0.032, j === 0 ? trim : brass, 5);
        ball(...pt(1 + j * 2.4), 0.134, 0.134, 0.134, j === 1 ? copper : pale, 8);
      }
    } else {
      ball(mx, 1.685, mz, 0.607, 0.566, 0.607, level > 1 ? 0x258e95 : steel, 12);
      cyl(mx, 2.285, mz, 0.09, 0.05, 0.152, brass, 8);
    }
  }

  function academy(level) {
    const { sin, cos, PI } = Math;
    const ivory = 0xffedcd,
      white = 0xfff9e7,
      sand = 0xe4bd85,
      facade = 0xe99c68,
      blue = 0x1a6473,
      patina = 0x248a8e,
      deep = 0x1d4255,
      gold = 0xfdbb4d,
      bronze = 0xc46a3c,
      light = 0x1ffdc80,
      windowBlue = 0x1367493;
    // A clipped hip roof. The visibly steeper lower tier houses the dormers.
    function hip(x, y, z, w, d, w1, d1, h, c) {
      function edges(W, D, H) {
        return [
          [x - W / 2, H, z - D / 2],
          [x - W / 2, H, z + D / 2],
          [x + W / 2, H, z + D / 2],
          [x + W / 2, H, z - D / 2],
        ];
      }
      let lo = edges(w, d, y),
        hi = edges(w1, d1, y + h);
      for (let i = 0; i < 4; i++) {
        let j = (i + 1) % 4;
        quad(lo[i], lo[j], hi[j], hi[i], c);
      }
      quad(...hi, c);
    }
    // Recessed arched windows are rendered as frames in the local plane of each wall.
    function arch(x, y, z, dir, w, h) {
      const c = cos(dir),
        s = sin(dir),
        r = w / 2;
      const q = (a, b, d) => [x + a * c + d * s, y + b, z - a * s + d * c];
      function shape(R, H, depth, col) {
        let o = H - R;
        quad(q(-R, 0, depth), q(R, 0, depth), q(R, o, depth), q(-R, o, depth), col);
        for (let k = 0; k < 6; k++)
          tri(
            q(0, o, depth),
            q(R * cos((k * PI) / 6), o + R * sin((k * PI) / 6), depth),
            q(R * cos(((k + 1) * PI) / 6), o + R * sin(((k + 1) * PI) / 6), depth),
            col,
          );
      }
      shape(r + 0.043, h + 0.043, 0.009, ivory);
      shape(r, h, 0.019, deep);
      shape(r - 0.023, h - 0.024, 0.026, windowBlue);
      box(...q(0, h - r, 0.038), w - 0.025, 0.024, 0.018, ivory, dir);
      box(...q(0, (h - r) / 2, 0.036), 0.017, h - r, 0.028, white, dir);
      box(...q(0, 0, 0.043), w + 0.128, 0.052, 0.112, white, dir);
    }
    function edge(x, y, z, w, d) {
      box(x, y - 0.129, z, w - 0.03, 0.057, d - 0.03, sand);
      box(x, y - 0.041, z, w + 0.071, 0.127, d + 0.071, ivory);
      box(x, y + 0.052, z, w + 0.161, 0.064, d + 0.161, white);
    }
    // Foundation, central lecture hall and the two projecting wings.
    box(0, 0.098, -0.078, 5.915, 0.196, 3.83, sand);
    box(0, 0.246, -0.078, 5.782, 0.13, 3.698, ivory);
    box(0, 1.189, -0.442, 3.29, 1.79, 2.576, facade);
    box(0, 1.199, -0.443, 3.326, 0.103, 2.631, ivory);
    edge(0, 2.102, -0.442, 3.39, 2.754);
    hip(0, 2.178, -0.442, 3.45, 2.835, 3.04, 1.929, 0.477, blue);
    hip(0, 2.653, -0.442, 3.04, 1.929, 2.526, 0.44, 0.215, patina);
    for (let j = -2; j <= 2; j++) for (let y of [0.459, 1.328]) arch(j * 0.544, y, -1.73, PI, 0.285, 0.56);
    for (let j = -1; j <= 1; j++) arch(j * 0.76, 1.342, 0.846, 0, 0.387, 0.525);
    function turret(x, z) {
      box(x, 2.929, z, 0.748, 0.25, 0.745, ivory);
      cyl(x, 3.176, z, 0.323, 0.323, 0.287, deep, 8);
      for (let j = 0; j < 8; j++) {
        let a = ((j + 0.5) * PI) / 4;
        box(x + 0.3 * sin(a), 3.17, z + 0.3 * cos(a), 0.156, 0.21, 0.02, light, a);
      }
      cyl(x, 3.327, z, 0.403, 0.403, 0.064, gold, 8);
      hip(x, 3.356, z, 0.773, 0.773, 0.165, 0.165, 0.441, blue);
      ball(x, 3.845, z, 0.09, 0.089, 0.09, gold, 8);
      rod([x, 3.818, z], [x, 4.155, z], 0.023, gold, 5);
    }
    for (let side of [-1, 1]) {
      let x = side * 2.042;
      box(x, 1.214, -0.083, 1.474, 1.852, 3.246, facade);
      box(x, 0.339, -0.083, 1.528, 0.123, 3.291, sand);
      box(x, 1.199, -0.083, 1.525, 0.098, 3.298, ivory);
      for (let dx of [-0.68, 0.68])
        for (let dz of [-1.586, 1.586]) {
          box(x + dx, 1.225, -0.083 + dz, 0.134, 1.803, 0.16, ivory);
          box(x + dx, 2.018, -0.083 + dz, 0.19, 0.13, 0.217, white);
        }
      for (let y of [0.495, 1.354]) {
        for (let n = -1; n <= 1; n++) {
          arch(x + n * 0.402, y, 1.54, 0, 0.237, 0.529);
          arch(x + n * 0.402, y, -1.706, PI, 0.237, 0.529);
        }
        for (let n = -2; n <= 2; n++) arch(side * 2.779, y, -0.083 + n * 0.564, (side * PI) / 2, 0.286, 0.537);
      }
      edge(x, 2.151, -0.083, 1.571, 3.381);
      hip(x, 2.232, -0.083, 1.701, 3.497, 1.251, 3.04, 0.517, blue);
      box(x, 2.756, -0.083, 1.276, 0.036, 3.077, bronze);
      hip(x, 2.769, -0.083, 1.296, 3.087, 0.448, 2.172, 0.18, patina);
      box(x, 2.958, -0.083, 0.112, 0.064, 2.134, gold);
      for (let j = -1; j <= 1; j++) {
        let z = -0.083 + 1.142 * j;
        box(side * 2.775, 2.444, z, 0.228, 0.384, 0.404, ivory);
        box(side * 2.899, 2.442, z, 0.036, 0.269, 0.279, windowBlue);
        hip(side * 2.782, 2.635, z, 0.354, 0.524, 0.226, 0.092, 0.14, deep);
      }
      if (level >= 3) turret(x, 0.448);
    }
    // Portico on a separate raised podium.
    for (let j = 0; j < 6; j++) box(0, 0.041 + 0.071 * j, 2.743 - 0.147 * j, 2.82 - 0.044 * j, 0.081, 0.328, ivory);
    box(0, 0.224, 1.494, 2.67, 0.41, 1.203, sand);
    box(0, 0.416, 1.442, 2.833, 0.066, 1.293, white);
    box(0, 0.92, 0.872, 1.108, 1.003, 0.153, deep);
    for (let side of [-1, 1]) {
      box(side * 0.245, 0.902, 0.965, 0.448, 0.924, 0.049, bronze);
      box(side * 0.245, 1.065, 0.999, 0.326, 0.452, 0.036, windowBlue);
      box(side * 0.074, 0.839, 1.03, 0.033, 0.185, 0.054, gold);
      box(side * 0.926, 1.267, 0.912, 0.104, 1.626, 0.162, ivory);
    }
    for (let i = 0; i < 6; i++) {
      let x = (i - 2.5) * 0.469,
        z = 1.782;
      box(x, 0.517, z, 0.265, 0.161, 0.27, white);
      cyl(x, 0.626, z, 0.149, 0.129, 0.07, sand, 12);
      cyl(x, 1.285, z, 0.108, 0.083, 1.26, white, 12);
      cyl(x, 1.93, z, 0.103, 0.15, 0.091, gold, 12);
      box(x, 2.013, z, 0.262, 0.091, 0.27, ivory);
    }
    edge(0, 2.183, 1.462, 2.82, 1.178);
    for (let i = 0; i < 19; i++) box((i - 9) * 0.139, 2.11, 2.087, 0.074, 0.099, 0.098, sand);
    // A blue and gold pediment with a crest.
    function frontRoof(a, z, h, col) {
      tri([-a, 2.245, z], [a, 2.245, z], [0, 2.245 + h, z], col);
    }
    frontRoof(1.489, 2.13, 0.533, ivory);
    frontRoof(1.222, 2.136, 0.422, deep);
    frontRoof(0.995, 2.14, 0.348, patina);
    for (let d of [-1, 1]) {
      let e = [d * 1.489, 2.245, 2.132],
        v = [0, 2.778, 2.132];
      quad(e, v, [0, 2.778, 0.059], [d * 1.489, 2.245, 0.059], blue);
      rod(e, v, 0.042, white, 6);
      rod([0, 2.72, 2.154], [d * 1.327, 2.253, 2.154], 0.022, gold, 6);
    }
    rod([0, 2.426, 2.143], [0, 2.426, 2.184], 0.148, gold, 12);
    rod([0, 2.426, 2.18], [0, 2.426, 2.191], 0.099, ivory, 10);
    if (level >= 2) {
      for (let k of [-1, 1]) {
        let x = k * 0.945,
          z = 1.955;
        rod([x - 0.188, 1.946, z], [x + 0.188, 1.946, z], 0.031, gold, 6);
        quad([x - 0.152, 1.939, z], [x + 0.152, 1.939, z], [x + 0.152, 1.066, z], [x - 0.152, 1.066, z], 0x037a92);
        tri([x - 0.152, 1.067, z], [x + 0.152, 1.067, z], [x, 0.911, z], 0x037a92);
        quad(
          [x, 1.799, z + 0.004],
          [x + 0.118, 1.562, z + 0.004],
          [x, 1.327, z + 0.004],
          [x - 0.118, 1.562, z + 0.004],
          gold,
        );
        quad(
          [x, 1.695, z + 0.01],
          [x + 0.065, 1.562, z + 0.01],
          [x, 1.422, z + 0.01],
          [x - 0.065, 1.562, z + 0.01],
          white,
        );
        // Flagpoles flank the landing.
        let u = k * 1.844;
        cyl(u, 0.342, 2.293, 0.17, 0.128, 0.672, ivory, 8);
        cyl(u, 1.432, 2.293, 0.027, 0.016, 1.868, gold, 6);
        ball(u, 2.389, 2.293, 0.052, 0.052, 0.052, gold, 7);
        quad([u, 2.297, 2.29], [u + 0.273, 2.29, 2.372], [u + 0.273, 1.951, 2.372], [u, 1.961, 2.29], 0x0ba5b0);
        quad(
          [u + 0.273, 2.29, 2.372],
          [u + 0.592, 2.366, 2.31],
          [u + 0.592, 2.018, 2.31],
          [u + 0.273, 1.951, 2.372],
          0x0c8eae,
        );
        rod([u + 0.249, 2.125, 2.367], [u + 0.249, 2.125, 2.403], 0.079, gold, 10);
      }
    }
    // Four-sided clock tower, mechanical hands and a gilded finial.
    let ct = level === 1 ? 3.284 : 3.545,
      tz = -0.46;
    box(0, (ct + 2.357) / 2, tz, 1.149, ct - 2.357, 1.149, deep);
    box(0, ct - 0.453, tz, 1.324, 0.096, 1.324, gold);
    box(0, ct, tz, 1.18, 0.852, 1.18, ivory);
    for (let i = 0; i < 4; i++) {
      const a = (PI * i) / 2;
      const pt = (u, v, d) => [sin(a) * d + cos(a) * u, ct + v, tz + cos(a) * d - sin(a) * u];
      box(...pt(0.508, 0, 0.59), 0.117, 0.91, 0.124, white, a);
      rod(pt(0, 0, 0.59), pt(0, 0, 0.639), 0.375, deep, 24);
      rod(pt(0, 0, 0.639), pt(0, 0, 0.664), 0.332, gold, 24);
      rod(pt(0, 0, 0.664), pt(0, 0, 0.674), 0.283, 0x1fff2b8, 24);
      for (let k = 0; k < 4; k++)
        box(...pt(0.244 * sin((PI * k) / 2), 0.244 * cos((PI * k) / 2), 0.682), 0.039, 0.039, 0.019, deep, a);
      rod(pt(0, 0, 0.689), pt(-0.156, 0.103, 0.689), 0.027, deep, 5);
      rod(pt(0, 0, 0.687), pt(0.138, 0.18, 0.687), 0.023, deep, 5);
      if (level >= 2)
        for (let k = -1; k <= 1; k++) box(...pt(k * 0.29, -0.594, 0.579), 0.133, 0.11, 0.026, light, a);
    }
    edge(0, ct + 0.464, tz, 1.27, 1.27);
    hip(0, ct + 0.533, tz, 1.42, 1.42, 0.905, 0.905, 0.325, blue);
    hip(0, ct + 0.857, tz, 0.905, 0.905, 0.218, 0.218, 0.296, patina);
    cyl(0, ct + 1.162, tz, 0.148, 0.099, 0.089, gold, 10);
    if (level === 3) {
      rod([0, ct + 1.181, tz], [0, ct + 1.45, tz], 0.027, bronze, 6);
      ball(0, ct + 1.273, tz, 0.107, 0.102, 0.107, light, 8);
    }
  }

  function stadium(level) {
    const { sin, cos, PI, pow } = Math,
      tau = PI * 2,
      N = 64;
    const ivory = 0xfff4d9,
      bone = 0xf6e8cf,
      shade = 0x9db6c2,
      navy = 0x184367,
      dark = 0x16324d;
    const cyan = 0x155c5cc,
      lamp = 0x1fff6cc,
      gold = 0x1ffb637,
      coral = 0xe7453e;
    // Superellipse-shaped bowl, lower by the main entrance so the field stays visible.
    function pt(a, t, y) {
      const s = sin(a),
        c = cos(a),
        k = pow(c ** 4 + s ** 4, -0.25);
      return [(2.19 + t * 0.83) * k * c, y, (1.46 + t * 0.86) * k * s];
    }
    function crown(a) {
      return 0.89 + (0.59 * (1 - sin(a))) / 2 + 0.134 * cos(2 * a) ** 2;
    }
    const A = (i) => (tau * i) / N;
    for (let i = 0; i < N; i++) {
      const a = A(i),
        b = A(i + 1),
        s = i % 8 === 0,
        h = crown(a),
        j = crown(b);
      const rim = (t, y, T, Y, col) => quad(pt(a, t, y), pt(a, T, Y), pt(b, T, Y), pt(b, t, y), col);
      rim(0.83, 0.017, 0.87, 0.157, shade);
      rim(0.87, 0.157, 0.82, 0.23, ivory);
      quad(
        pt(a, 0.82, 0.23),
        pt(a, 0.99, h * 0.95),
        pt(b, 0.99, j * 0.95),
        pt(b, 0.82, 0.23),
        i % 3 === 1 ? 0x1258399 : 0x1a5e72,
      );
      // Broad entry apertures with an illuminated transom.
      rim(0.823, 0.24, 0.831, 0.291, navy);
      rim(0.831, 0.291, 0.844, 0.318, cyan);
      if (i % 2 === 0) {
        rod(pt(a, 0.86, 0.19), pt(a, 1.01, h * 0.969), 0.035, ivory, 5);
        if (level > 1) rod(pt(a, 0.86, 0.19), pt(A(i + 2), 1.01, crown(A(i + 2)) * 0.96), 0.023, bone, 5);
      }
      // Terraced seats, access aisles, pitch-side hoardings.
      rim(0, 0.158, 0, 0.302, i % 6 < 3 ? navy : cyan);
      const seat = [0xf9584b, 0xff8653, 0xe33e3c, 0xfa6856];
      for (let k = 0; k < 4; k++) {
        const low = 0.293 + (h - 0.325) * k * 0.25,
          high = 0.293 + (h - 0.325) * (k + 1) * 0.25;
        const lowB = 0.293 + (j - 0.325) * k * 0.25,
          highB = 0.293 + (j - 0.325) * (k + 1) * 0.25;
        let r = 0.023 + 0.224 * k;
        quad(pt(a, r, low), pt(b, r, lowB), pt(b, r, highB), pt(a, r, high), s ? shade : 0xb72d43);
        quad(
          pt(a, r, high),
          pt(b, r, highB),
          pt(b, r + 0.224, highB),
          pt(a, r + 0.224, high),
          s ? bone : (i + 11) % 16 < 4 && k === 2 ? ivory : seat[(k + (i >> 3)) % 4],
        );
      }
      const r = level >= 2 ? 0.55 : 0.87,
        gap = level >= 2 ? 0.176 : 0.095;
      const canopy = level === 3 ? 0.135 : 0;
      quad(
        pt(a, 0.93, h - 0.08),
        pt(a, 1.08, h + gap),
        pt(b, 1.08, j + gap),
        pt(b, 0.93, j - 0.08),
        i % 4 === 0 ? shade : ivory,
      );
      quad(
        pt(a, r, h + gap + canopy),
        pt(b, r, j + gap + canopy),
        pt(b, 1.08, j + gap),
        pt(a, 1.08, h + gap),
        i % 2 ? ivory : bone,
      );
      quad(
        pt(a, r, h - 0.02 + canopy),
        pt(b, r, j - 0.02 + canopy),
        pt(b, r, j + gap + canopy),
        pt(a, r, h + gap + canopy),
        navy,
      );
      quad(
        pt(a, r - 0.01, h + 0.012 + canopy),
        pt(b, r - 0.01, j + 0.012 + canopy),
        pt(b, r - 0.01, j + 0.057 + canopy),
        pt(a, r - 0.01, h + 0.057 + canopy),
        level === 3 ? gold : lamp,
      );
      if (level >= 2 && i % 2 === 0)
        rod(pt(a, r - 0.02, h + gap + 0.016 + canopy), pt(a, 1.1, h + gap + 0.013), 0.019, 0xffffff, 5);
      if (level === 3) {
        quad(
          pt(a, 1.089, h + 0.09),
          pt(a, 1.089, h + 0.147),
          pt(b, 1.089, j + 0.147),
          pt(b, 1.089, j + 0.09),
          gold,
        );
        if (i % 4 === 0) rod(pt(a, 0.97, h + 0.23), pt(a, 0.73, h + 0.65), 0.024, ivory, 5);
        quad(
          pt(a, 0.72, h + 0.633),
          pt(b, 0.72, j + 0.633),
          pt(b, 0.7, j + 0.694),
          pt(a, 0.7, h + 0.694),
          0x1ffe696,
        );
      }
      tri([0, 0.165, 0], pt(b, 0, 0.165), pt(a, 0, 0.165), 0x358775);
    }
    const chalk = 0xfaffdb;
    for (let i = 0; i < 12; i++)
      box(-1.956 + i * 0.3556, 0.173, 0, 0.356, 0.016, 2.52, i % 2 ? 0x48ba77 : 0x67d783);
    const line = (x, z, w, d) => box(x, 0.187, z, w, 0.011, d, chalk);
    line(0, 0, 0.027, 2.31);
    cyl(0, 0.196, 0, 0.041, 0.041, 0.012, chalk, 10);
    for (let i = 0; i < 32; i++) {
      const mark = (k, r) => [r * cos((tau * k) / 32), 0.193, r * sin((tau * k) / 32)];
      quad(mark(i, 0.329), mark(i + 1, 0.329), mark(i + 1, 0.357), mark(i, 0.357), chalk);
    }
    for (let d of [-1, 1]) {
      line(0, 1.14 * d, 3.88, 0.029);
      line(d * 1.93, 0, 0.026, 2.3);
      line(d * 1.42, 0, 0.026, 1.18);
      line(d * 1.73, 0, 0.021, 0.61);
      cyl(d * 1.595, 0.196, 0, 0.032, 0.032, 0.012, chalk, 8);
      for (let f of [-1, 1]) {
        line(d * 1.68, f * 0.58, 0.51, 0.023);
        line(d * 1.83, f * 0.301, 0.206, 0.021);
        box(d * 1.93, 0.282, f * 0.236, 0.032, 0.203, 0.031, chalk);
        box(d * 2.08, 0.272, f * 0.236, 0.018, 0.171, 0.018, ivory);
        rod([d * 2.08, 0.359, f * 0.236], [d * 1.93, 0.386, f * 0.236], 0.011, ivory, 4);
        rod([d * 1.97, 0.18, f * 1.16], [d * 1.97, 0.42, f * 1.16], 0.01, chalk, 4);
        tri([d * 1.97, 0.42, f * 1.16], [d * 1.97, 0.34, f * 1.16], [d * 2.08, 0.38, f * 1.16], 0xffdd2c);
      }
      box(d * 1.93, 0.38, 0, 0.03, 0.029, 0.5, chalk);
      box(d * 2.08, 0.36, 0, 0.02, 0.017, 0.5, ivory);
      for (let m = -2; m <= 2; m++) box(d * 2.08, 0.265, 0.078 * m, 0.011, 0.165, 0.01, chalk);
      // Projecting entry hall and championship banners.
      for (let f of [-1, 1]) {
        box(0.46 * f, 0.367, d * 2.32, 0.075, 0.48, 0.106, ivory);
        box(0.55 * f, 0.355, d * 2.38, 0.094, 0.35, 0.061, coral);
      }
      box(0, 0.112, 2.485 * d, 1.57, 0.093, 0.37, bone);
      box(0, 0.051, 2.675 * d, 1.79, 0.094, 0.2, shade);
      box(0, 0.621, 2.392 * d, 1.53, 0.068, 0.422, ivory);
      box(0, 0.597, 2.602 * d, 1.54, 0.066, 0.021, cyan);
      for (let n = -1; n <= 1; n++) box(n * 0.263, 0.36, 2.36 * d, 0.225, 0.388, 0.05, 0x12d6786);
      if (level > 1) {
        for (let f of [-1, 1]) {
          const x = d * 2.48,
            z = f * 1.87,
            t = f === -1 ? 3.03 : 2.44;
          rod([x, 0.12, z], [x, t, z], 0.045, ivory, 7);
          rod([x, 1.25, z], [x - 0.18 * d, t - 0.28, z], 0.029, shade, 6);
          box(x, t, z, 0.83, 0.38, 0.124, dark);
          for (let u = -1; u <= 1; u += 2)
            for (let i = 0; i < 4; i++)
              for (let j = 0; j < 2; j++)
                box(x + i * 0.184 - 0.276, t + 0.085 - j * 0.17, z + u * 0.068, 0.153, 0.121, 0.016, lamp);
          box(x, t + 0.2, z, 0.87, 0.037, 0.16, ivory);
        }
      }
      if (level === 3) {
        for (let j = 0; j < 7; j++) {
          let x = d * [1.78, 1.29, 0.83, 0.77, 0.28, 0.32, 0.17][j],
            z = [0.02, -0.25, -0.71, 0.63, -0.77, 0.82, 0.1][j] * d;
          cyl(x, 0.239, z, 0.045, 0.039, 0.11, d > 0 ? navy : coral, 6);
          cyl(x, 0.316, z, 0.035, 0.035, 0.048, 0xffc291, 6);
        }
      }
    }
    if (level === 3) {
      box(0, 2.37, -1.98, 1.18, 0.63, 0.13, dark);
      box(0, 2.37, -1.901, 1.046, 0.504, 0.035, 0x184563);
      for (let d of [-1, 1]) {
        box(0.28 * d, 2.37, -1.873, 0.08, 0.296, 0.021, lamp);
        box(0.406 * d, 2.037, -1.99, 0.053, 0.42, 0.058, ivory);
        box(0, 2.37 + 0.06 * d, -1.869, 0.054, 0.054, 0.027, lamp);
      }
    }
  }

  function arts(level) {
    const { sin, cos, PI, pow, sqrt } = Math,
      tau = 2 * PI;
    const gold = 0x1ffc56a,
      porcelain = 0xfff7e7,
      navy = 0x183b5f,
      deep = 0x164b6a;
    // Elliptical civic plaza, terraced stone steps and a wraparound glass lobby.
    function podium(rx, rz, z0, lo, hi, walls, top, batter = 1, N = 44) {
      const p = (a, y, r) => [rx * r * cos(a), y, z0 + rz * r * sin(a)];
      for (let i = 0; i < N; i++) {
        const a = (i * tau) / N,
          b = ((i + 1) * tau) / N;
        quad(
          p(a, lo, 1),
          p(a, hi, batter),
          p(b, hi, batter),
          p(b, lo, 1),
          Array.isArray(walls) ? walls[i % walls.length] : walls,
        );
        tri([0, hi, z0], p(b, hi, batter), p(a, hi, batter), top);
      }
    }
    podium(2.97, 2.59, -0.04, 0.008, 0.1, 0x95a8b0, 0xffe1bd);
    podium(2.75, 2.38, -0.08, 0.1, 0.21, 0x9cacb9, porcelain);
    podium(2.51, 2.22, -0.13, 0.21, 0.32, 0xb29d92, 0xf3c694);
    podium(2.29, 1.8, -0.21, 0.32, 1.46, [0x122607c, 0x173f60, 0x1348398, 0x125516b, 0x124566], deep, 1.083);
    for (let j = 0; j < 44; j++) {
      let a = (tau * j) / 44,
        c = cos(a),
        s = sin(a);
      rod(
        [2.306 * c, 0.32, 1.815 * s - 0.21],
        [2.505 * c, 1.48, 1.965 * s - 0.21],
        0.032,
        j % 2 === 0 ? porcelain : 0x82c3c1,
        5,
      );
    }
    podium(2.55, 2, -0.21, 1.405, 1.505, 0xeab777, porcelain, 1.012);
    for (let i = 0; i < 6; i++) {
      box(0, 0.04 + i * 0.053, 2.885 - i * 0.21, 2.28 - 0.1 * i, 0.076, 0.221, 0xf5d8b5);
      box(0, 0.083 + i * 0.053, 2.885 - i * 0.21, 0.82, 0.017, 0.215, 0xe95049);
    }
    for (let d of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        box(d * (0.14 + i * 0.275), 0.672, 1.709, 0.244, 0.723, 0.085, 0x13f8194);
        box(d * (0.27 + i * 0.275), 0.672, 1.727, 0.033, 0.727, 0.11, 0xf5d899);
      }
      box(d * 0.857, 0.732, 1.733, 0.109, 0.847, 0.133, porcelain);
      box(d * 1.21, 0.871, 1.408, 0.392, 0.888, 0.058, d > 0 ? 0xe65253 : 0x14c5b9);
      for (let j = -1; j <= 1; j++)
        box(d * 1.21 + j * 0.077, 0.81, 1.454, 0.037, 0.3 + (j + 1) * 0.1, 0.032, porcelain);
    }
    box(0, 1.12, 1.877, 2.019, 0.083, 0.682, porcelain);
    box(0, 1.081, 2.214, 2.023, 0.071, 0.039, gold);
    // Each fan has a sloping curved fly-tower and a scalloped glazed face.
    function sail(cx, z, wide, depth, peak, yaw, palette) {
      const c = cos(yaw),
        s = sin(yaw),
        n = 16,
        steps = 7;
      function edge(i, t, inset = 0) {
        const u = (2 * i) / n - 1,
          k = pow(1 - u * u, 0.71);
        const x = u * wide * (0.39 + 0.61 * pow(t, 0.68));
        const v = -depth * (1 - t) + k * 0.42 * t + inset;
        const y = 0.68 + 0.81 * sqrt(t) + (peak - 1.49) * k * (t + 0.19 * sin(PI * t));
        return [cx + x * c + v * s, y, z + v * c - x * s];
      }
      function sub(p, amount) {
        return [p[0], p[1] - amount, p[2]];
      }
      function base(i) {
        const p = edge(i, 1, -0.19);
        return [p[0], 1.451, p[2]];
      }
      for (let i = 0; i < n; i++) {
        const a = edge(i, 1),
          b = edge(i + 1, 1);
        for (let j = 0; j < steps; j++) {
          let A = edge(i, j / steps),
            B = edge(i + 1, j / steps),
            C = edge(i + 1, (j + 1) / steps),
            D = edge(i, (j + 1) / steps);
          quad(A, D, C, B, palette[i % palette.length]);
          if (i === 8) rod(A, D, 0.024, porcelain, 4);
          if (i === 0 || i === n - 1) {
            const u = i ? B : A,
              v = i ? C : D;
            quad(u, v, sub(v, 0.16), sub(u, 0.16), deep);
          }
        }
        let p = edge(i, 1, -0.19),
          q = edge(i + 1, 1, -0.19);
        quad(base(i), base(i + 1), q, p, [0x1066684, 0x12859a, 0x1175679, 0x1378c9e][i % 4]);
        rod(base(i), p, 0.025, i % 4 === 0 ? 0xefbd79 : navy, 4);
        quad(a, b, q, p, porcelain);
        quad(a, sub(a, 0.135), sub(b, 0.135), b, 0xeee1be);
        quad(sub(a, 0.135), sub(p, 0.153), sub(q, 0.153), sub(b, 0.135), navy);
        rod(a, b, 0.036, porcelain, 5);
        rod(sub(a, 0.11), sub(b, 0.11), 0.028, gold, 4);
      }
    }
    const pearl = [0xfff9df, 0xfcf0d8, 0xe2efec, 0xfff6e2],
      sea = [0x18a5ae, 0x218d9d, 0x61cacc, 0x4fc5c9];
    sail(0, -0.47, 1.73, 1.74, level === 3 ? 5.34 : level === 2 ? 4.75 : 4.04, 0, pearl);
    for (let d of [-1, 1]) {
      sail(1.38 * d, 0.483, 1.172, 2.177, level > 1 ? 3.835 : 3.066, d * 0.49, level > 1 ? sea : pearl);
    }
    sail(0, 0.601, 1.744, 1.855, level === 3 ? 4.12 : 3.47, 0, pearl);
    sail(0, 1.51, 1.595, 1.713, level === 3 ? 3.04 : 2.72, 0, pearl);
    if (level > 1) {
      // Twin bronze sculptures framing the foyer.
      for (let d of [-1, 1]) {
        const x = 2.035 * d,
          z = 1.93;
        cyl(x, 0.104, z, 0.39, 0.34, 0.195, 0x93acbc, 16);
        cyl(x, 0.229, z, 0.322, 0.334, 0.072, porcelain, 16);
        const curl = (t) => [x + 0.242 * cos(t * PI * 2.5), 0.267 + t * 1.19, z + 0.22 * sin(t * PI * 2.5)];
        for (let i = 0; i < 15; i++) rod(curl(i / 15), curl((i + 1) / 15), 0.052 + i * 0.0027, 0xf7a44b, 7);
        ball(x, 1.45, z, 0.164, 0.164, 0.164, gold, 8);
      }
    }
    if (level === 3) {
      // Perforated ribbons and a constellation of light above the doors.
      for (let d of [-1, 1])
        for (let i = 0; i < 8; i++) {
          const y = 0.96 + 0.4 * sin(i * 0.75),
            x = d * (2.5 + 0.22 * sin(i * 0.49)),
            z = -1.42 + 0.36 * i;
          cyl(x, 0.5 * y + 0.13, z, 0.079, 0.04, y, 0x54a8a9, 7);
          ball(x, y + 0.13, z, 0.097, 0.114, 0.097, gold, 6);
        }
      let path = (t) => [1.222 * cos(t), 1.81 + 0.494 * sin(t), 1.866 + 0.088 * sin(t * 4)];
      for (let i = 0; i < 24; i++) {
        rod(path((i * PI) / 24), path(((i + 1) * PI) / 24), 0.019, 0xf3a440, 5);
        if (i % 3 === 0) ball(...path((i * PI) / 24), 0.072, 0.072, 0.072, gold, 7);
      }
    }
  }

  // Streets, gardens and vehicles
  const white = 0xfff7e1,
    rail = 0x648397,
    gold = 0x2ffb637,
    lamp = 0x1ffdc90,
    wood = 0x995b3c,
    road = 0x47566a,
    lawn = 0x90c961,
    turf = 0x66b967,
    coral = 0xe5543f;
  function slab(x, y, z, w, h, d, r, col, n = 6) {
    let prev;
    for (let i = 0; i <= 4; i++)
      for (let j = 0; j <= n; j++) {
        let a = (((i % 4) + j / n) * PI) / 2,
          sx = cos((((i % 4) + 0.5) * PI) / 2) > 0 ? 1 : -1,
          sz = sin((((i % 4) + 0.5) * PI) / 2) > 0 ? 1 : -1;
        let p = [x + sx * (w / 2 - r) + r * cos(a), y + h / 2, z + sz * (d / 2 - r) + r * sin(a)];
        if (prev) {
          tri([x, y + h / 2, z], prev, p, col);
          quad(prev, p, add(p, [0, -h, 0]), add(prev, [0, -h, 0]), col);
        }
        prev = p;
        if (i === 4) break;
      }
  }
  const LEAF = 0x6000000,
    GRASS = 0x7000000,
    CLOUD = 0x8000000;
  function tree(x, z, s = 1, y = 0, type = 0) {
    let c = LEAF + pick([0x239864, 0x44ac53, 0x6eba40, 0x3ba761, 0x97c33f, 0x258663]),
      q = 0.36 * s;
    cyl(x, y + 0.35 * s, z, s * 0.057, s * 0.032, 0.71 * s, wood, 6);
    if (type === 1) {
      for (let j = 0; j < 3; j++)
        cyl(x, y + (0.59 + 0.31 * j) * s, z, q * (1 - 0.17 * j), 0, s * 0.89, LEAF + [0x15644a, 0x218457, 0x2ba264][j], 8);
    } else if (type === 2) {
      ball(x, y + 0.88 * s, z, q * 0.63, 0.76 * s, q * 0.63, LEAF + 0x31875a, 8);
    } else {
      if (type === 3) c = LEAF + pick([0xed8d98, 0xffab8a, 0xfeaec0, 0xff94b6]);
      for (let i = 0; i < 3; i++)
        ball(
          x + q * 0.42 * cos(2.1 * i),
          y + s * (0.88 - i * 0.084),
          z + q * 0.46 * sin(2.1 * i),
          q * 0.87,
          q * 1.08,
          q * 0.87,
          c,
          7,
        );
    }
  }
  function streetlight(x, z, y = 0) {
    cyl(x, y + 0.46, z, 0.032, 0.018, 0.92, 0x384651, 6);
    cyl(x, y + 0.94, z, 0.091, 0.091, 0.14, lamp, 6);
    cyl(x, y + 1.028, z, 0.117, 0.045, 0.05, 0x324654, 6);
  }
  function bench(x, z, y = 0) {
    for (let i = 0; i < 3; i++) box(x, y + 0.14, z + i * 0.077, 0.59, 0.055, 0.071, 0xca7143);
    for (let a of [-1, 1]) box(x + 0.21 * a, y + 0.065, z + 0.08, 0.044, 0.12, 0.2, rail);
  }
  function crossing(x, z, vertical = 0) {
    for (let j = -3; j <= 3; j++)
      box(
        x + (vertical ? j * 0.165 : 0),
        0.052,
        z + (vertical ? 0 : j * 0.165),
        vertical ? 0.092 : 0.45,
        0.006,
        vertical ? 0.45 : 0.092,
        white,
      );
  }
  function lane(x, z, len, vert = false) {
    let b = (u, d, w, h, c) => box(x + (vert ? 0 : u), h, z + (vert ? u : 0), vert ? w : d, 0.016, vert ? d : w, c);
    b(0, len, 1.82, 0.013, 0xe1d5bd);
    b(0, len, 1.31, 0.026, road);
    for (let j = 0; j < len - 0.3; j += 0.74) b(-len / 2 + j + 0.28, 0.345, 0.034, 0.04, white);
  }
  function yacht(c) {
    box(0, 0.078, 0, 0.52, 0.18, 1.05, white);
    for (let i of [-1, 1]) tri([-0.26, 0.17, 0.524 * i], [0.26, 0.17, 0.524 * i], [0, 0.17, 0.82 * i], white);
    box(0, 0.17, 0, 0.39, 0.035, 0.95, 0xab6744);
    cyl(0, 0.95, 0, 0.021, 0.013, 1.7, rail, 8);
    for (let d of [-1, 1]) {
      let a = [0, 1.72, 0],
        b = [0, 0.32, 0.66 * d],
        k = [0, 0.29, 0.028 * d],
        m = [0.137, 0.75, 0.26 * d];
      tri(a, b, m, d > 0 ? c : white);
      tri(m, b, k, white);
      tri(a, k, m, d < 0 ? c : white);
    }
  }
  function car(c) {
    box(0, 0.136, 0, 0.31, 0.144, 0.67, c);
    box(0, 0.24, -0.016, 0.273, 0.092, 0.38, 0x27384d);
    box(0, 0.3, -0.016, 0.265, 0.04, 0.32, c);
    for (let j of [-1, 1]) {
      box(j * 0.111, 0.146, 0.339, 0.069, 0.048, 0.009, lamp);
      box(j * 0.111, 0.146, -0.339, 0.068, 0.046, 0.009, 0x4ff4c29);
      for (let k of [-1, 1]) rod([0.14 * j, 0.093, k * 0.215], [0.17 * j, 0.093, k * 0.215], 0.064, 0x253442);
    }
  }
  function platform() {
    for (let [z, w, d, r] of [
      [-4.4, 32.9, 19.75, 2.92],
      [10.88, 28.4, 7.15, 2.45],
    ]) {
      slab(0, -0.755, z, w + 0.36, 0.55, d + 0.36, r, 0x587988);
      slab(0, -0.31, z, w, 0.49, d, r, 0xe9bd88);
      slab(0, -0.059, z, w + 0.07, 0.105, d + 0.07, r, white);
      slab(0, -0.011, z, w - 0.65, 0.028, d - 0.65, r - 0.26, 0xeed8b7);
    }
    for (let x of [-14.65, -5, 5, 14.65]) lane(x, -3.95, 16.38, true);
    for (let z of [-12.07, -4.29, 4.16]) lane(0, z, 29.43);
    for (let x of [-5, 5]) {
      lane(x, 7.38, 6.37, true);
      box(x, -0.163, 6.4, 1.76, 0.32, 2.4, 0x9badb1);
      for (let j of [-1, 1]) {
        box(x + j * 0.825, 0.105, 6.4, 0.077, 0.2, 2.31, white);
        box(x + j * 0.825, 0.265, 6.4, 0.074, 0.079, 2.36, lamp);
        for (let z of [5.35, 7.45]) {
          cyl(x + j * 0.8, -0.16, z, 0.14, 0.14, 0.96, white, 8);
          streetlight(x + j * 0.8, z, 0.27);
        }
      }
    }
    lane(0, 10.4, 10.1);
    for (let x of [-5, 5])
      for (let z of [-4.29, 4.16, -12.07]) {
        for (let side of [-1, 1]) {
          crossing(x + 1.15 * side, z);
          if (z > -11 || side > 0) crossing(x, z + 1.12 * side, 1);
        }
      }
    for (let i = 0; i < 7; i++) {
      let { x, z } = sites[i],
        front = i >= 5,
        w = front ? 7.64 : 7.95,
        d = front ? 5.91 : 6.51;
      slab(x, 0.024, z, w, 0.069, d, 0.62, GRASS + turf);
      slab(x, 0.06, z, w - 0.23, 0.037, d - 0.2, 0.53, GRASS + lawn);
      slab(x, 0.086, z, w - 1.51, 0.055, d - 0.59, 0.36, 0xf9e0b2);
      for (let u of [-1, 1])
        for (let j = -2; j <= 2; j++) {
          let v = z + j * (front ? 1.05 : 1.19),
            a = x + (w * 0.5 - 0.41) * u;
          tree(a, v, 0.73 + rand() * 0.58, 0.08, i === 3 || i === 5 ? 3 : pick([0, 0, 2, 1]));
          if (j % 2 === 0) streetlight(a + 0.29 * u, v + 0.27, 0.04);
        }
    }
    for (let j = 0; j < 28; j++) {
      let x = -13.5 + j;
      tree(x, -13.5, 1.12 + rand() * 0.7, 0, pick([0, 1, 2]));
      if (j % 3 === 0) streetlight(x, -12.9);
      if (Math.abs(Math.abs(x) - 5) > 1.1 && Math.abs(x) < 12) {
        if (j % 2 === 0) bench(x, 4.93, 0.03);
        else streetlight(x, 5.13);
      }
    }
    for (let s of [-1, 1])
      for (let j = -11; j < 4; j++) {
        tree(s * 15.84, j, 0.63 + rand() * 0.76, 0, j % 4 === 0 ? 3 : 2);
        if (j % 3 === 0) streetlight(15.42 * s, j + 0.3);
      }
    for (let i = 0; i < 20; i++) {
      let x = -10.97 + 1.15 * i;
      if (i % 2 === 0) streetlight(x, 14.16);
      else bench(x, 13.98);
      if (Math.abs(x) < 4) tree(x, 13.42, 1, 0, i % 2 === 0 ? 2 : 3);
    }
    for (let x of [-3, -1, 1, 3]) {
      slab(x, 0.084, 12.23, 1.76, 0.17, 0.84, 0.25, white);
      slab(x, 0.18, 12.23, 1.67, 0.14, 0.75, 0.22, 0x4c9f40);
      for (let i = 0; i < 7; i++)
        ball(
          x + rand() * 1.36 - 0.7,
          0.307,
          12.23 + rand() * 0.4 - 0.2,
          0.126,
          0.113,
          0.12,
          pick([0xff6847, 0xffeb81, 0xf995bb]),
          6,
        );
    }
    for (let s of [-1, 1]) {
      for (let i = 0; i < 8; i++) box(s * (7.5 + i * 0.57), -0.47, 14.91, 0.555, 0.13, 0.61, 0xb67c52);
      for (let i of [7.5, 9.72, 11.48]) {
        box(s * i, -0.46, 15.62, 0.35, 0.145, 2.8, 0xbb804e);
        for (let z of [14.5, 16.93]) {
          cyl(s * i, -0.51, z, 0.063, 0.063, 0.66, wood, 7);
          cyl(s * i, -0.17, z, 0.073, 0.073, 0.04, white, 7);
        }
      }
    }
    // central square and gardens
    slab(0, 0.02, 0, 8.1, 0.088, 6.58, 0.73, GRASS + 0x86c959);
    for (let j = 0; j < 4; j++) {
      box(0, 0.076, 0, j % 2 ? 1.15 : 8.2, 0.04, j % 2 ? 6.7 : 1.21, 0xf5d8a5);
    }
    for (let [r, y, c] of [
      [3.18, 0.105, white],
      [3.08, 0.127, 0xd8a974],
      [2.96, 0.14, white],
      [2.72, 0.15, 0x29b8cd],
      [2.31, 0.168, white],
    ])
      cyl(0, y, 0, r, r, 0.042, c, 60);
    for (let i = 0; i < 16; i++) {
      let a = (i * PI) / 8,
        x = cos(a) * 2.51,
        z = sin(a) * 2.51;
      cyl(x, 0.27, z, 0.04, 0.028, 0.23, 0x5beeaff, 6);
    }
    for (let x of [-3.61, 3.61])
      for (let z of [-2.81, -1.72, 1.72, 2.81]) {
        tree(x, z, 1.03, 0.08, abs(z) > 2 ? 3 : 2);
        streetlight(x * 0.88, z, 0.08);
      }
    for (let x of [-3.2, 3.2]) {
      for (let z of [8.05, 9.3]) tree(x, z, 0.85, 0, 0);
      for (let j = 0; j < 3; j++) box(x * 0.52, 0.14, 8.03 + j * 0.34, 1.91, 0.25, 0.325, [coral, white, coral][j]);
      box(x * 0.52, 0.165, 8.37, 1.92, 0.23, 1.01, wood);
      for (let i of [-1, 1])
        for (let j of [-1, 1])
          rod(
            [x * 0.52 + i * 0.85, 0.16, 8.37 + j * 0.39],
            [x * 0.52 + i * 0.85, 0.97, 8.37 + j * 0.39],
            0.034,
            white,
            5,
          );
      for (let j = -3; j <= 3; j++) box(x * 0.52 + j * 0.286, 1.01, 8.37, 0.285, 0.1, 1.26, j % 2 ? coral : white);
    }
  }
  // Камень: сплющенный шар с малым числом граней.
  function rock(x, y, z, r) {
    ball(x, y, z, r, r * (0.55 + rand() * 0.35), r * (0.8 + rand() * 0.4), pick([0x8fa3a8, 0xa7b4b2, 0x7c9199]), 5);
  }
  function palm(x, z, y, s) {
    const lean = (rand() - 0.5) * 0.5;
    let a = [x, y, z];
    for (let i = 1; i <= 4; i++) {
      const b = [x + lean * (i / 4) ** 2, y + 0.3 * i * s, z + lean * 0.5 * (i / 4) ** 2];
      column(a, b, 0.06 * s, 0.048 * s, 0xb98456, 6);
      a = b;
    }
    for (let i = 0; i < 7; i++) {
      const u = (T * i) / 7 + lean,
        at = (d, h, w) => [a[0] + d * cos(u) - w * sin(u), a[1] + h, a[2] + d * sin(u) + w * cos(u)];
      const c = LEAF + (i % 2 ? 0x3aa657 : 0x59bd4c);
      quad(at(0, 0, 0), at(0.42 * s, 0.13 * s, 0.13 * s), at(0.86 * s, -0.16 * s, 0), at(0.42 * s, 0.13 * s, -0.13 * s), c);
    }
  }
  /** Два островка за городом: маяк и пляж. Районы и их порядок не затронуты. */
  function islets() {
    const sand = 0xf6dfae;
    // Маяк на скале.
    let [x, z] = [-5, -21.5];
    cyl(x, -0.98, z, 2.95, 2.5, 0.42, sand, 20);
    cyl(x, -0.62, z, 2.35, 1.9, 0.4, GRASS + 0x7cc455, 16);
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7;
      rock(x + 2.5 * cos(a), -0.85, z + 2.5 * sin(a), 0.32 + rand() * 0.34);
    }
    cyl(x, -0.32, z, 0.95, 0.85, 0.3, white, 16);
    for (let i = 0; i < 5; i++) {
      const lo = 0.62 - i * 0.062;
      cyl(x, 0.14 + i * 0.62, z, lo, lo - 0.062, 0.62, i % 2 ? white : coral, 16);
    }
    cyl(x, 2.99, z, 0.52, 0.52, 0.1, white, 16);
    ring(x, 3.24, z, 0.49, 0.02, rail, 16);
    cyl(x, 3.24, z, 0.25, 0.25, 0.42, lamp, 10);
    cyl(x, 3.58, z, 0.4, 0.04, 0.32, coral, 12);
    ball(x, 3.78, z, 0.06, 0.06, 0.06, gold, 6);
    box(x + 1.1, -0.18, z + 0.55, 0.8, 0.5, 0.62, white, 0.4);
    for (const k of [-1, 1])
      box(x + 1.1 + k * 0.075, 0.17, z + 0.55 + k * 0.17, 0.92, 0.06, 0.44, coral, 0.4);
    for (let i = 0; i < 4; i++) tree(x - 1.3 + 0.35 * (i % 2), z - 0.9 + i * 0.55, 0.8 + rand() * 0.35, -0.44, 1);
    // Пляж: пальмы, зонтики и лодка.
    [x, z] = [23.8, 11.2];
    cyl(x, -0.97, z, 2.75, 2.35, 0.44, sand, 22);
    cyl(x + 0.3, -0.7, z - 0.4, 1.7, 1.3, 0.2, GRASS + 0x86cc58, 16);
    for (let i = 0; i < 5; i++) palm(x + 1.1 * cos(i * 1.3), z - 0.4 + 0.95 * sin(i * 1.3), -0.62, 1 + rand() * 0.5);
    for (const [dx, dz, c] of [
      [-1.35, 0.9, coral],
      [-0.4, 1.55, 0xffc23a],
      [0.95, 1.4, 0x18a0b4],
    ]) {
      cyl(x + dx, -0.42, z + dz, 0.02, 0.02, 0.7, white, 5);
      cyl(x + dx, -0.02, z + dz, 0.44, 0.03, 0.2, c, 8);
      box(x + dx + 0.34, -0.7, z + dz + 0.2, 0.2, 0.05, 0.5, white, 0.5);
    }
    for (let i = 0; i < 5; i++) rock(x + 2.35 * cos(3.6 + i * 0.45), -0.9, z + 2.35 * sin(3.6 + i * 0.45), 0.25 + rand() * 0.25);
    // Камни у набережной и буйки в проливе.
    for (const [a, b] of [
      [-16.9, -13.4],
      [-17, 3.9],
      [16.9, -13.2],
      [17, 4.1],
      [-14.6, 8],
      [14.7, 14],
    ])
      for (let i = 0; i < 4; i++) rock(a + rand() * 1.1 - 0.5, -0.98, b + rand() * 1.3 - 0.6, 0.24 + rand() * 0.32);
  }
  function garden(level) {
    for (let i of [-1, 1, 0]) {
      let x = i * 1.82,
        z = i ? -0.37 : 0.36,
        r = i ? 1.02 : 1.56,
        y = 0.54;
      cyl(x, 0.25, z, r * 1.07, r * 1.02, 0.5, white, 24);
      cyl(x, 0.53, z, r, r, 0.16, 0x258372, 24);
      let A = [],
        n = 18;
      for (let j = 0; j <= 6; j++) {
        let a = (j * PI) / 12,
          row = [];
        for (let k = 0; k <= n; k++) {
          let b = (k * T) / n;
          let p = [x + r * cos(a) * cos(b), y + r * sin(a) * 1.34, z + r * cos(a) * sin(b)];
          row.push(p);
          if (k && j) {
            quad(A[k - 1], A[k], p, row[k - 1], (k + j) % 3 === 0 ? 0x52d6bb : 0x3eb5b2);
            rod(A[k], p, 0.021, white, 5);
          }
        }
        if (j < 6) ring(x, row[0][1], z, r * cos(a), 0.025, white, 24);
        A = row;
      }
      cyl(x, y + 1.34 * r, z, 0.18, 0.11, 0.21, gold, 10);
    }
    box(0, 0.43, 1.98, 1.32, 0.73, 0.62, white);
    box(0, 0.41, 2.3, 0.91, 0.7, 0.1, 0x1258183);
    for (let i = 0; i < 3; i++) box(0, 0.32 - 0.08 * i, 2.4 + 0.14 * i, 1.36, 0.11, 0.155, 0xfff9ee);
    for (let i of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        let x = i * (1.38 + j * 0.57);
        box(x, 0.21, 1.75 + j * 0.12, 0.5, 0.28, 1.24, 0xba7657);
        for (let k = 0; k < 4; k++)
          ball(x, 0.43, 1.35 + j * 0.12 + 0.25 * k, 0.195, 0.23, 0.19, k % 2 ? 0xff8b32 : 0xf14d54, 7);
      }
      if (level > 1) tree(2.5 * i, -1.83, 1.9, 0.11, 3);
    }
    if (level > 2) {
      rod([0, 2.72, 0.36], [0, 3.62, 0.36], 0.035, gold);
      ball(0, 3.72, 0.36, 0.19, 0.19, 0.19, lamp);
    }
  }
  function park(level) {
    cyl(0, 0.145, 0, 2.58, 2.58, 0.14, white, 32);
    cyl(0, 0.22, 0, 2.46, 2.46, 0.08, 0xf1b269, 32);
    for (let i of [-1, 1]) {
      let a = [0, 2.81, i * 0.465];
      for (let j of [-1, 1]) {
        rod([1.29 * j, 0.21, i * 0.64], a, 0.129, white);
        box(1.29 * j, 0.26, i * 0.64, 0.69, 0.23, 0.54, rail);
      }
      rod([0, 2.81, 0], a, 0.18, gold, 12);
      for (let j = 0; j < 3; j++) tree(2.63 * i, -1.78 + j * 1.63, 0.83 + rand() * 0.25, 0.12, j === 2 ? 3 : 0);
      if (level > 1) {
        box(i * 1.5, 0.45, 1.82, 0.85, 0.7, 0.79, 0xffcf7e);
        cyl(i * 1.5, 1.05, 1.82, 0.79, 0.06, 0.6, coral, 8);
      }
    }
    if (level > 2)
      for (let x of [-2, 2])
        for (let z of [-1.8, 1.8]) {
          rod([x, 0.12, z], [x, 2, z], 0.037, white);
          box(x + 0.19, 1.87, z, 0.47, 0.23, 0.066, 0xee6442);
        }
  }
  function wheel() {
    for (let i = 0; i < 24; i++) {
      let a = (T * i) / 24,
        b = (T * (i + 1)) / 24,
        at = (a, r, z) => [r * cos(a), r * sin(a), z];
      for (let d of [-1, 1]) {
        for (let r of [1.81, 2.15]) rod(at(a, r, d * 0.18), at(b, r, d * 0.18), 0.041, d > 0 ? lamp : white, 6);
        rod(at(a, 1.81, d * 0.18), at(b, 2.15, d * 0.18), 0.026, coral, 5);
        if (i % 2 === 0) rod(at(a, 0, d * 0.18), at(a, 2.15, d * 0.18), 0.027, white, 5);
      }
      rod(at(a, 2.15, 0.18), at(a, 2.15, -0.18), 0.035, rail, 6);
    }
    rod([0, 0, -0.21], [0, 0, 0.21], 0.38, coral, 16);
  }

  function greenPlot(id) {
    slab(0, 0.09, 0, 6.22, 0.13, 4.93, 0.7, GRASS + 0x8fc957);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++)
        tree(side * (2.28 + rand() * 0.43), -1.76 + i * 1.16, 0.68 + rand() * 0.74, 0.15, (i + id) % 4);
      tree(1.21 * side, -1.64, 1.18, 0.15, (id + 3) % 4);
      bench(1.33 * side, 1.38, 0.15);
      streetlight(side * 1.94, 1.81, 0.15);
      for (let j = 0; j < 10; j++)
        ball(side * (1.13 + 0.09 * j), 0.27, -0.96 + 0.18 * j, 0.13, 0.16, 0.16, j % 2 ? white : 0xffad3e, 6);
    }
    slab(0, 0.163, 1.43, 1.08, 0.05, 2.3, 0.16, 0xffe1ae);
    cyl(0, 0.23, 0, 1.12, 1.12, 0.17, white, 32);
    cyl(0, 0.33, 0, 0.98, 0.98, 0.07, 0x258d92, 32);
    for (let i of [0, 1]) box(0, 0.4, 0, i ? 0.22 : 1.14, 0.06, i ? 1.14 : 0.22, white);
  }
  // Plot order matches src/lib/city.ts.
  const sites = [
    { x: -9.8, z: -0.08, y: 3, fn: academy },
    { x: -9.8, z: -8.27, y: 4, fn: observatory },
    { x: 0, z: -8.27, y: 6.1, fn: tech },
    { x: 9.8, z: -8.27, y: 3.3, fn: arts },
    { x: 9.8, z: -0.08, y: 1.64, fn: stadium },
    { x: 9.37, z: 10.78, y: 2.1, fn: garden },
    { x: -9.37, z: 10.78, y: 3.15, fn: park },
    { x: 0, z: 0, y: 6.1, fn: tower },
  ];

  function update(tiers, animate = -1) {
    for (let [i, site] of sites.entries()) {
      let level = tiers[i],
        id = i + ':' + level;
      if (!modelCache.has(id)) {
        seed = 376 + i;
        modelCache.set(
          id,
          mesh(() => (level > 0 ? site.fn(level) : greenPlot(i))),
        );
      }
      site.model = modelCache.get(id);
      site.tier = level;
    }
    needShadow = true;
    construction = animate >= 0 && !motion.matches ? { id: animate, t: performance.now() * 0.001 } : null;
  }
  seed = 77;
  const ground = mesh(() => {
      platform();
      islets();
    }),
    sea = mesh(() => box(0, -1.11, 0, 300, 0.1, 300, 0x3ffffff)),
    ferris = mesh(wheel);
  const cabs = [coral, 0x176e92, 0xffb62f, 0x11a869].map((c) =>
    mesh(() => {
      box(0, -0.12, 0, 0.394, 0.265, 0.46, c);
      box(0, 0.046, 0, 0.34, 0.17, 0.39, 0x1204860);
      box(0, 0.144, 0, 0.417, 0.074, 0.46, white);
    }),
  );
  const boats = [white, 0xff6345, 0x258adb, 0xffba38].map((c) => mesh(() => yacht(c)));
  const cars = [0x2376be, 0xff4434, 0xfefefe, 0xffb716, 0x26c4ba, 0xf1f2f3].map((c) => mesh(() => car(c)));
  const spark = mesh(() => ball(0, 0, 0, 0.098, 0.108, 0.105, 0x4ffbc25, 6));
  const party = [0xffd34d, 0xff6f8f, 0x6fe3ff, 0xb6ff8a].map((c) => mesh(() => ball(0, 0, 0, 0.13, 0.13, 0.13, 0x4000000 + c, 5)));
  const halo = mesh(() => ring(0, 0, 0, 1, 0.022, 0x4ffd45e, 40));
  // Облако: россыпь шаров с плоским дном.
  const clouds = [0, 1, 2].map((k) =>
    mesh(() => {
      for (let i = 0; i < 6 + k; i++) {
        const a = (i / (5 + k)) * 2 - 1,
          r = (1.05 - 0.55 * a * a) * (0.85 + rand() * 0.3);
        ball(a * (2.1 + 0.3 * k), r * 0.42, (rand() - 0.5) * 0.9, r, r * 0.72, r * 0.85, CLOUD + 0xffffff, 10);
      }
    }),
  );
  const gull = mesh(() => {
    for (const s of [-1, 1]) {
      tri([0, 0, 0.1], [s * 0.24, 0.15, 0.03], [0, 0, -0.08], CLOUD + 0xffffff);
      tri([s * 0.24, 0.15, 0.03], [s * 0.52, 0.05, -0.1], [0, 0, -0.08], CLOUD + 0xe8f1f4);
    }
    tri([0, 0.02, 0.2], [0.045, 0, -0.18], [-0.045, 0, -0.18], CLOUD + 0xffffff);
  });
  const dolphin = mesh(() => {
    ball(0, 0, 0, 0.5, 0.15, 0.13, 0x4f86a3, 10);
    ball(0.03, -0.05, 0, 0.42, 0.11, 0.115, 0xd7e8ee, 9);
    column([0.42, -0.01, 0], [0.66, -0.04, 0], 0.07, 0.03, 0x4f86a3, 6);
    tri([0.06, 0.12, 0], [-0.17, 0.12, 0], [-0.17, 0.33, 0], 0x3f7593);
    for (const s of [-1, 1]) {
      tri([-0.44, 0, 0], [-0.68, 0.02, s * 0.2], [-0.58, 0.01, 0], 0x3f7593);
      tri([0.18, -0.05, s * 0.1], [0.02, -0.07, s * 0.12], [0, -0.17, s * 0.3], 0x3f7593);
    }
  });
  // Фонтан у Байтерека: две группы струй бьют по очереди.
  const jets = [0, 1].map((k) =>
    mesh(() => {
      for (let i = k; i < 16; i += 2) {
        const a = (i * PI) / 8;
        let prev = null;
        for (let j = 0; j <= 5; j++) {
          const u = j / 5,
            d = 2.51 - 0.34 * u,
            p = [cos(a) * d, 3.2 * u * (1 - u), sin(a) * d];
          if (prev) rod(prev, p, 0.03 - 0.012 * abs(u - 0.5), 0x5d8fbff, 5);
          prev = p;
        }
      }
    }),
  );
  const barge = mesh(() => {
    box(0, 0.1, 0, 0.49, 0.19, 1.54, white);
    box(0, 0.24, 0, 0.42, 0.155, 0.94, 0x1377fae);
    box(0, 0.34, 0, 0.45, 0.049, 1.11, coral);
    for (let i of [-1, 1]) rod([0.25 * i, 0.032, -0.78], [i * 0.56, 0.032, -2.16], 0.023, 0x5d7ffff, 5);
  });
  const miniPeople = [0x217fc4, coral, 0xffffe2, 0xffc320].map((c) =>
    mesh(() => {
      cyl(0, 0.068, 0, 0.033, 0.04, 0.125, road, 5);
      cyl(0, 0.17, 0, 0.058, 0.046, 0.115, c, 6);
      ball(0, 0.262, 0, 0.044, 0.049, 0.044, 0xe29462, 6);
    }),
  );
  const balloon = mesh(() => {
    for (let i = 0; i < 12; i++) {
      let a = (T * i) / 12;
      ball(0.49 * cos(a), 0.28, 0.49 * sin(a), 0.53, 1.15, 0.53, i % 2 ? 0xf65f36 : 0xffe9ac, 10);
    }
    cyl(0, -0.69, 0, 0.235, 0.74, 0.57, 0xffab37, 12);
    for (let j of [-1, 1])
      for (let i of [-1, 1]) rod([0.16 * j, -1.51, 0.16 * i], [0.3 * j, -0.69, 0.3 * i], 0.02, wood, 4);
    box(0, -1.5, 0, 0.44, 0.35, 0.44, 0x95572e);
    box(0, -1.36, 0, 0.468, 0.074, 0.47, gold);
  });
  function world(draw, shadow, t) {
    if (!shadow) draw(sea);
    draw(ground);
    for (let i = 0; i < sites.length; i++) {
      let a = sites[i],
        h = 1;
      if (i === construction?.id) {
        let u = clamp((t - construction.t) / 1.15);
        h = 1 + 2.70158 * (u - 1) ** 3 + 1.70158 * (u - 1) ** 2;
        if (!shadow && u < 1)
          for (let k = 0; k < 26; k++)
            draw(
              spark,
              a.x + 3 * sin(k * 7 + u * 2),
              0.5 + sin(u * PI * 0.76) * (3 + (k % 6)),
              a.z + 2.55 * cos(k * 7 + u * 2),
              k,
              1 - u,
            );
        if (!shadow && u < 1) for (const q of [0, 0.16, 0.32]) if (u > q) draw(halo, a.x, 0.24, a.z, 0, 1, 0, 0.6 + (u - q) * 6);
        if (u === 1) construction = null;
      }
      draw(a.model, a.x, i === 7 ? 0.175 : 0.11, a.z, 0, shadow ? 1 : h);
      if (i === 6 && a.tier > 0) {
        let r = t * 0.152;
        draw(ferris, a.x, 2.92, a.z, 0, 1, r);
        for (let j = 0; j < 12; j++) {
          let b = (j * PI) / 6 + r;
          draw(cabs[j % 4], a.x + cos(b) * 2.15, 2.92 + sin(b) * 2.15, a.z);
        }
      }
    }
    if (shadow) return;
    let water = -1.06;
    for (let j = 0; j < 6; j++) {
      let k = j % 3;
      draw(
        boats[j % 4],
        (j < 3 ? -1 : 1) * (6.88 + k * 2.06),
        water + 0.024 * sin(t * 2 + j),
        15.96 + 0.12 * sin(j),
        (j % 2) * 0.21 - 0.11,
        1,
        0.05 * sin(t + j),
      );
    }
    for (let j = 0; j < 2; j++)
      draw(
        boats[j + 1],
        (j === 0 ? -1 : 1) * (18.5 + sin(0.2 * t + j) * 1.4),
        water,
        ((t * 0.49 + 17 * j + 4) % 42) - 21,
        0.06,
        1,
        0.055 * sin(t + j),
      );
    draw(barge, ((t * 1.62 + 21) % 68) - 34, water, 6.37, PI * 0.5);
    draw(balloon, -16.95 + 1.09 * sin(t * 0.114), 6.2 + 0.47 * cos(t * 0.4), -3.2 + 1.7 * sin(t * 0.18), t * 0.08);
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
      draw(cars[j % 6], x, 0.046, z, yaw);
    }
    for (let j = 0; j < 9; j++) {
      let x = 31 - ((t * 2.3 + j * 7.38) % 62);
      if (abs(x) < 14.44) draw(cars[j % 5], x, 0.046, -4.56, -PI / 2);
    }
    for (let k = 0; k < 2; k++) draw(jets[k], 0, 0.17, 0, 0, 0.62 + 0.38 * sin(t * 1.3 + k * PI));
    // Облака обходят город стороной и не закрывают здания.
    for (let j = 0; j < 8; j++) {
      const a = j * 0.79 + t * 0.006 + (j % 2) * 0.2,
        r = 31 + 3.5 * (j % 3);
      draw(clouds[j % 3], r * cos(a), 4.2 + 1.3 * (j % 3) + 0.2 * sin(t * 0.3 + j), r * 0.86 * sin(a), angle, 1, 0, 0.85 + 0.2 * (j % 3));
    }
    for (let j = 0; j < 9; j++) {
      const flock = j < 5 ? 0 : 1,
        a = t * (flock ? 0.17 : -0.13) + j * 0.16,
        r = (flock ? 13 : 17.5) + (j % 3) * 0.7;
      draw(
        gull,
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
      draw(dolphin, side * 21.5 + 3.4 * (u - 0.5), water - 0.25 + 5.2 * u * (1 - u), 4 + ((n * 5.3) % 11) - j * 0.8, 0, 1, 0.95 - 1.9 * u, 1.35);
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
      draw(miniPeople[j % 4], 11.8 * sin(a * 0.13), 0.053, j % 2 ? 4.904 : -5.08 - 0.065 * cos(a));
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
  function viewAll() {
    active = -1;
    aimTo = [0, 1.65, 0];
    angleTo = angle + Math.atan2(sin(0.39 - angle), cos(0.39 - angle));
    incTo = mob() ? 0.83 : 0.625;
    zTo = 1;
  }

  function select(index) {
    spin = false;
    if (index >= 0) align(index);
    else viewAll();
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
        let [x, y] = project(s.x, 0.3 + (s.tier > 0 ? s.y : 0) * h, s.z);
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
  if (!ambient) {
  canvas.onpointerleave = () => hover(-1);
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    begin = pointers.size === 1 ? local(e) : null;
    if (pointers.size === 2) spacing = distance();
    spin = false;
    onStop();
  };
  canvas.onpointermove = (e) => {
    let a = pointers.get(e.pointerId);
    if (!a) {
      if (e.pointerType === 'mouse') hover(siteAt(local(e)));
      return;
    }
    hover(-1);
    pointers.set(e.pointerId, local(e));
    if (pointers.size === 2) {
      let d = distance();
      if (spacing > 2) scale(d / spacing);
      spacing = d;
      return;
    }
    if (begin && Math.hypot(...sub(local(e), begin)) > 4) begin = null;
    const at = local(e);
    angleTo -= (at[0] - a[0]) * 0.0065;
    incTo = clamp(incTo + (at[1] - a[1]) * 0.004, 0.28, 1.32);
  };
  canvas.onpointercancel = (e) => {
    pointers.delete(e.pointerId);
    begin = null;
  };
  canvas.onpointerup = (e) => {
    pointers.delete(e.pointerId);
    if (!begin) return;
    begin = null;

    const at = local(e);
    onSelect(siteAt(at));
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
  window.addEventListener(
    'resize',
    () => {
      try {
        resize();
        if (view) return;
        if (active >= 0) align(active);
        else incTo = mob() ? 0.83 : 0.625;
      } catch {
        onFailure();
      }
    },
    { signal },
  );
  canvas.addEventListener(
    'webglcontextlost',
    () => {
      if (!stopped) onFailure();
    },
    { signal },
  );
  function loop(ms) {
    if (stopped) return;
    frame = requestAnimationFrame(loop);
    let t = ms * 0.001,
      dt = min(0.09, t - last);
    if (document.hidden || dt < 1 / fps) return;
    // Слабая видеокарта: снижаем чёткость, а не плавность.
    slow = clamp(slow + (dt > 0.042 ? 1 : -1.5), 0, 40);
    if (slow === 40 && quality > 0.5) {
      slow = 0;
      quality *= 0.8;
      resize();
    }
    last = t;
    if (spin) angleTo += dt * 0.158;
    let k = motion.matches ? 1 : 1 - exp(-dt * 8);
    angle = mix(angle, angleTo, k);
    incline = mix(incline, incTo, k);
    zoom = mix(zoom, zTo, k);
    night = mix(night, nightTo, k);
    aim = aim.map((x, j) => mix(x, aimTo[j], k));
    try {
      render(motion.matches ? 0 : t);
    } catch {
      cancelAnimationFrame(frame);
      onFailure();
      return;
    }
    for (const [i, site] of sites.entries()) {
      const pin = pins[i];
      if (!pin || pin.hidden) continue;
      const [x, y] = project(site.x, site.tier > 0 ? site.y + 0.7 : 1.23, site.z);
      pin.style.transform = 'translate(' + round(x) + 'px,' + round(y) + 'px) translate(-50%,-100%)';
    }
  }
  /** Ракурс для декоративного города: угол, наклон, масштаб и точка взгляда. */
  function look(next, instant = false) {
    if (next.angle !== undefined) angleTo = next.angle;
    if (next.incline !== undefined) incTo = next.incline;
    if (next.zoom !== undefined) zTo = next.zoom;
    if (next.aim) aimTo = next.aim;
    if (!instant) return;
    angle = angleTo;
    incline = incTo;
    zoom = zTo;
    aim = aimTo;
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
    select,
    scale,
    night(value, instant = false) {
      nightTo = Number(value);
      if (instant) night = nightTo;
    },
    spin(value) {
      spin = value;
    },
    snapshot() {
      render(last);
      canvas.toBlob((blob) => {
        if (!blob || stopped) return;
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.href = url;
        link.download = 'AltynJol.png';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      });
    },
    dispose() {
      stopped = true;
      cancelAnimationFrame(frame);
      events.abort();
      canvas.onpointerdown = canvas.onpointermove = canvas.onpointerup = canvas.onpointercancel = canvas.onpointerleave = null;
      modelCache.clear();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
