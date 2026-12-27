// Orbit's planet engine: draws one planet from its genes (worlds.js), its shape (forms.js) and what probes found (finds.js).
// The graphics chip works out the whole surface once and keeps it as small maps: height, colour and slope.
// After that every frame only looks things up, so more detail doesn't make it slower.
'use strict';
const PlanetMaker = (() => {
const { dna, hash, luck, oklch, FAMILIES, WORLDS } = Worlds, { off, norm, compass, PLANTS } = Shapes, KINDS = typeof ProbeFinds === 'undefined' ? {} : ProbeFinds.KINDS;

const VIEW = `uniform mat4 uProj;uniform mat3 uRot;uniform vec3 uCam;uniform float uSize;`;
// Soft light: never black. Shade is a lavender tint, and light wraps past the edge like on clay.
const LIGHT = `uniform vec3 uSun,uAir;
vec3 lit(vec3 c,vec3 n,float extra){float w=dot(n,uSun),k=smoothstep(-.62,.80,w)*(1.-.42*extra);vec3 shade=c*vec3(.785,.715,.865)+vec3(.025,.015,.045);c=mix(shade,c,k);return mix(c,vec3(1.,.985,.965),.10*smoothstep(.6,1.,w)*(1.-extra));}`;

const SURFACE_V = `#version 300 es
precision highp float;layout(location=0) in vec3 p;uniform samplerCube uMap;uniform float uHeight;${VIEW}out vec3 d,w;
void main(){d=p;float s=max(textureLod(uMap,p,0.).r*2.-1.,0.);w=uRot*(p*(1.+s*uHeight))*uSize;gl_Position=uProj*vec4(w-uCam,1.);}`;
const SURFACE_F = `#version 300 es
precision highp float;in vec3 d,w;out vec4 o;uniform samplerCube uMap,uNor,uInk;uniform vec3 uRock[3],uDeep,uShallow,uYoung[2];uniform vec4 uGrown;uniform float uAirAmount,uGlow,uShine,uIrid,uMolten,uGas,uTime,uTwin;uniform mat3 uRot,uDrift;uniform vec3 uCam;${LIGHT}
// uGrown: how much of the ground is alive, still molten, still a seed, how much water
void main(){vec4 a=texture(uMap,d),b=texture(uNor,d),k=texture(uInk,d);float s=a.r*2.-1.,px=fwidth(s)*.8+.003;vec3 up=normalize(uRot*d),n=normalize(uRot*(b.rgb*2.-1.)),v=normalize(uCam-w);if(uTwin>.5)k.rgb=mix(k.rgb,k.brg,.80);
 float slope=1.-clamp(dot(n,up),0.,1.),wet=uGas>.5?0.:smoothstep(px,-px,s),hot=0.;vec3 rock=mix(mix(uRock[0],uRock[1],smoothstep(.05,.20,s)),uRock[2],smoothstep(.18,.34,s)),c=mix(rock,k.rgb*mix(vec3(1.),vec3(.96,.94,.98),smoothstep(.12,.55,slope)),uGrown.x),sea=vec3(0.);
 if(wet>0.){sea=mix(uDeep,uShallow,smoothstep(-.32,-.012,s));if(uTwin>.5)sea=mix(sea,sea.brg,.55);sea=mix(sea,k.rgb,.48*smoothstep(-.115,-.006,s)*(1.-uMolten)*uGrown.x);
  // a thin line of foam that breathes along the shore; on lava, slow bright swirls instead
  float foam=smoothstep(.014,.004,abs(s+.030+.010*sin(uTime*.8+dot(d,vec3(9.,7.,11.)))))*.55*(1.-uMolten)*smoothstep(.4,.9,uGrown.w);sea=mix(sea,vec3(1.),foam);if(uMolten>.5)sea=mix(sea,uShallow,.5+.5*sin(dot(d,vec3(7.,11.,5.))+uTime*.25+1.6*sin(dot(d,vec3(5.,-8.,9.))-uTime*.15)));
  c=mix(c,sea,wet);n=normalize(mix(n,up,wet));hot=wet*uMolten;}
 float glow=k.a*(1.-wet)*uGrown.x;
 if(uGrown.y>0.){float q=smoothstep(.17,.08,s);vec3 m=mix(vec3(.965,.65,.58),vec3(.99,.80,.65),smoothstep(.06,.24,s));m=mix(m,vec3(1.,.95,.80),q);c=mix(c,m,uGrown.y);glow=max(glow*(1.-uGrown.y),uGrown.y*(.35+.5*q)*.5);k.rgb=mix(k.rgb,m,uGrown.y);}
 if(uGrown.z>0.){c=mix(c,mix(uYoung[0],uYoung[1],smoothstep(.10,.24,s)),uGrown.z);glow*=1.-uGrown.z;}
 // clouds throw soft shadows on what's below, and hollows are a little darker
 float sh=uAirAmount>0.?texture(uMap,uDrift*normalize(d+transpose(uRot)*uSun*.11)).a*uAirAmount*.62:0.,ao=clamp(b.a*(1.-wet)*.95+smoothstep(.0,.6,slope)*.10,0.,1.);
 vec3 base=c;c=lit(c*mix(vec3(1.),vec3(.84,.81,.93),max(sh,ao*.30)),n,clamp(sh+ao*.50,0.,1.));
 float day=smoothstep(-.7,.6,dot(up,uSun));
 if(wet>0.&&uMolten<.5&&uGrown.w>.3){vec3 r=vec3(sin(dot(d,vec3(41.,23.,17.))+uTime*1.3),sin(dot(d,vec3(-19.,37.,29.))-uTime*1.1),sin(dot(d,vec3(27.,-31.,43.))+uTime*.9));r=reflect(-uSun,normalize(up+.055*r));c=mix(c,vec3(1.,.995,.985),wet*.50*smoothstep(.86,.995,dot(r,v)));}
 float gloss=a.g*uShine*(1.-wet)*(1.-.5*sh);if(gloss>0.){vec3 r=reflect(-uSun,n);float sp=dot(r,v);c=mix(c,vec3(1.),gloss*(.34*smoothstep(.70,.99,sp)+.10*smoothstep(.0,.9,sp)*day));}
 if(uIrid>0.){vec3 h=.80+.20*cos(6.2832*(dot(n,v)*.95+s*.7+vec3(.0,.33,.67)));c=mix(c,mix(c,h,.42),uIrid*(1.-wet)*uGrown.x);}
 c=mix(c,k.rgb*(1.+.10*uGlow),glow);if(hot>0.)c=mix(c,sea*(1.+.04*uGlow),hot*.90);
 float f=pow(1.-clamp(dot(up,v),0.,1.),2.6);c=mix(c,mix(uAir,vec3(1.),.35),f*.72*uAirAmount*(.35+.65*day));o=vec4(c,1.);}`;

// A cloud is a clump of round puffs with flat bottoms, floating above the trees.
const CLOUD_V = `#version 300 es
precision highp float;layout(location=0) in vec3 p;layout(location=1) in vec4 at;layout(location=2) in vec2 k;uniform float uHeight,uAirAmount;uniform vec4 uFocus;uniform mat3 uDrift;${VIEW}out vec3 n,u,w;
void main(){vec3 c=transpose(uDrift)*at.xyz;float g=clamp(uAirAmount*1.7-k.x*.7,0.,1.);g=g*g*(3.-2.*g);g*=1.-uFocus.w*smoothstep(.62,.34,distance(normalize(c),uFocus.xyz));vec3 o=normalize(c),a=normalize(cross(o,vec3(.02,1.,.03))),b=cross(a,o);vec3 q=vec3(p.x,max(p.y,-.34)*.86,p.z);
 u=uRot*o;n=uRot*(a*p.x+o*p.y+b*p.z);w=uRot*(c*(1.12+uHeight*.32)+(a*q.x+o*q.y+b*q.z)*at.w*g)*uSize;gl_Position=uProj*vec4(w-uCam,1.);}`;
const CLOUD_F = `#version 300 es
precision highp float;in vec3 n,u,w;out vec4 o;uniform vec3 uTint;uniform vec3 uCam;${LIGHT}
void main(){vec3 m=normalize(mix(normalize(n),normalize(u),.42));vec3 k=lit(uTint,m,0.);k=mix(k,uTint,.26);float f=pow(1.-clamp(dot(normalize(u),normalize(uCam-w)),0.,1.),2.2);k=mix(k,mix(uAir,vec3(1.),.10),f*.55);o=vec4(mix(k,vec3(1.),.10*uTint.g),1.);}`;

// Plants: one small shape drawn many times. r is its size, when it sprouts and its shade. They sway a little.
const PLANT_V = `#version 300 es
precision highp float;layout(location=0) in vec3 p;layout(location=1) in vec4 nc;layout(location=2) in vec3 at;layout(location=3) in vec3 r;uniform samplerCube uMap;uniform float uHeight,uGrow,uTime,uSway,uTwin,uRoom;uniform vec4 uFocus;uniform vec3 uLeaf[5];${VIEW}out vec3 n,c;
void main(){float s=textureLod(uMap,at,0.).r*2.-1.,k=r.x*smoothstep(r.y*.6,r.y*.6+.4,uGrow);
 if(uFocus.w>0.){vec3 e=uRot*(at-uFocus.xyz);float l=length(e);k*=1.-.80*uFocus.w*max(smoothstep(-.03,.05,e.z*.62-e.y*.78)*smoothstep(.52,.36,l),.85*smoothstep(uRoom+.07,uRoom,l));} // trees in front of what you're looking at duck down
 vec3 u=at,a=normalize(cross(u,vec3(.3,.9,.1))),b=cross(a,u);float g=r.y*43.;vec3 a2=a*cos(g)+b*sin(g),b2=b*cos(g)-a*sin(g),q=p;q.x+=uSway*.050*p.y*p.y*sin(uTime*1.25+at.x*9.+at.z*7.);
 n=uRot*(a2*nc.x+u*nc.y+b2*nc.z);c=uLeaf[int(nc.w+.5)];if(nc.w>.5)c=mix(c*(.955+.075*r.z),uLeaf[2],.22*r.z);if(uTwin>.5)c=mix(c,c.brg,.8);
 vec3 w=uRot*(u*(1.+max(s,0.)*uHeight-.003)+(a2*q.x+u*q.y+b2*q.z)*k*.094)*uSize;gl_Position=k<.003?vec4(2.,2.,2.,1.):uProj*vec4(w-uCam,1.);}`;
const PLANT_F = `#version 300 es
precision highp float;in vec3 n,c;out vec4 o;uniform float uLit;${LIGHT}
void main(){o=vec4(mix(lit(c,normalize(n),0.),c,uLit),1.);}`;

const DOT_V = `#version 300 es
precision highp float;layout(location=0) in vec4 p;layout(location=1) in vec4 k;uniform samplerCube uMap;uniform float uHeight,uPoint,uTime,uMode,uOn;uniform vec3 uSun;${VIEW}out vec4 c;
void main(){vec3 w;float z=1.;if(uMode<.5){float t=uTime*(.5-.32*p.w);vec3 q=vec3(p.x*cos(t)-p.z*sin(t),p.y,p.x*sin(t)+p.z*cos(t));w=q;w.yz=mat2(.90,.44,-.44,.90)*w.yz;w.xy=mat2(.95,.31,-.31,.95)*w.xy;c=vec4(k.rgb,uOn*k.a);z=.5+p.w;}
 else{float s=textureLod(uMap,p.xyz,0.).r*2.-1.;vec3 u=uRot*p.xyz;w=u*(1.+max(s,0.)*uHeight+.012)*uSize;float dark=smoothstep(.02,-.38,dot(u,uSun))*smoothstep(.10,.32,dot(u,normalize(uCam)));c=vec4(k.rgb,(s>.04||uMode>1.5?1.:0.)*dark*uOn*k.a);z=.8+p.w;}
 gl_Position=uProj*vec4(w-uCam,1.);gl_PointSize=uPoint*z/gl_Position.w*5.;}`;
const DOT_F = `#version 300 es
precision highp float;in vec4 c;out vec4 o;uniform float uMode;void main(){float r=length(gl_PointCoord-.5)*2.;float a=uMode<.5?smoothstep(1.,.72,r):(.42*smoothstep(1.,0.,r)*smoothstep(1.,0.,r)+smoothstep(.34,.2,r));a=clamp(a,0.,1.)*c.a;o=vec4(c.rgb*a,a);}`;

const RING_V = `#version 300 es
precision highp float;layout(location=0) in vec2 p;uniform mat3 uTilt;uniform vec2 uSpan;${VIEW}out float t;out vec3 w;void main(){t=p.y;float r=mix(uSpan.x,uSpan.y,p.y);w=uTilt*vec3(cos(p.x)*r,0.,sin(p.x)*r)*uSize;gl_Position=uProj*vec4(w-uCam,1.);}`;
const RING_F = `#version 300 es
precision highp float;precision highp int;in float t;in vec3 w;out vec4 o;uniform vec3 uCol[3];uniform float uOn,uRings,uSize;uniform vec3 uSun;${Forms.NOISE}
void main(){float q=t*uRings,i=floor(q),f=fract(q),e=fwidth(q)*1.2;float a=smoothstep(.06,.06+e+.03,f)*smoothstep(.94,.94-e-.03,f);vec3 c=uCol[int(mod(i,3.))];float g=gn(vec3(t*9.*uRings,3.5,uRings));c=mix(c,vec3(1.),.22+.30*g);a*=.90-.25*abs(g);
 // the planet's own shadow falls across it
 float along=dot(w,uSun);float off=length(w-uSun*along);float s=along<0.?smoothstep(uSize*1.02,uSize*.86,off):0.;c=mix(c,c*vec3(.66,.62,.84),s);a*=uOn;o=vec4(c*a,a);}`;

const MOON_V = `#version 300 es
precision highp float;layout(location=0) in vec3 p;uniform vec4 uAt;${VIEW}out vec3 n;out vec3 l;void main(){n=p;l=p;gl_Position=uProj*vec4(uAt.xyz+p*uAt.w-uCam,1.);}`;
const MOON_F = `#version 300 es
precision highp float;precision highp int;in vec3 n,l;out vec4 o;uniform vec3 uCol[3];uniform float uOn;${Forms.NOISE}${LIGHT}
void main(){vec3 d=normalize(n);Cell k=cells(d*2.1+uCol[0]*9.);float r=k.d1/(.24+.2*k.id1.y);vec3 c=mix(uCol[0],uCol[1],smoothstep(-.3,.4,gn(d*2.)));c=mix(c,c*vec3(.86,.84,.92),smoothstep(1.,.8,r));o=vec4(lit(c,d,0.),1.)*uOn;}`;

// Everything a probe finds. Each corner knows the spot it stands on (at) and how it moves (k and m).
// k: which movement, its rhythm, which find, a reach   m: speed, strength
// 1 bobs, 2 turns like a windmill, 3 leaps like a whale, 4 sweeps like a light, 5 northern lights, 6 floats, 7 orbits the planet, 8 goes round in circles, 9 hops, 10 nods, 12 the probe
const FIND_V = `#version 300 es
precision highp float;layout(location=0) in vec3 p;layout(location=1) in vec3 n0;layout(location=2) in vec4 c0;layout(location=3) in vec4 at;layout(location=4) in vec4 k;layout(location=5) in vec2 m;uniform samplerCube uMap;uniform float uHeight,uTime;uniform vec4 uShow[48];uniform vec4 uAt,uFocus;uniform mat3 uFree;${VIEW}out vec3 n;out vec4 c;
vec2 spin(vec2 v,float a){float s=sin(a),q=cos(a);return vec2(v.x*q-v.y*s,v.x*s+v.y*q);}
void main(){int id=int(k.z+.5),mv=int(k.x+.5);float g=uShow[id>>2][id&3],alt=at.w,s=0.;vec3 u=at.xyz,q=p,j=n0;mat3 R=uRot;c=c0;vec3 a,b;if(g<.004){gl_Position=vec4(2.,2.,2.,1.);n=vec3(0.,1.,0.);return;}
 if(mv==12){u=uAt.xyz;alt=uAt.w;R=uFree;a=normalize(cross(u,vec3(.02,1.,.05)));b=cross(a,u);}
 else if(mv==7){float t=uTime*m.x+k.y;R=uFree;u=normalize(vec3(cos(t),at.x*sin(t+at.y),sin(t)));vec3 to=normalize(vec3(-sin(t),at.x*cos(t+at.y),cos(t)))*sign(m.x);b=normalize(cross(to,u));a=cross(u,b);if(at.z!=0.){q.xz=spin(q.xz,uTime*at.z);j.xz=spin(j.xz,uTime*at.z);}if(m.y>0.)q.y+=m.y*abs(p.z)*sin(uTime*3.+k.y);g*=1.-uFocus.w*smoothstep(-.1,.35,(R*u).z);}
 else{
  a=normalize(cross(u,vec3(.3,.9,.1)));b=cross(a,u);
  if(mv==8){float t=uTime*m.x+k.y,h=t+sign(m.x)*1.5708;u=normalize(u+a*cos(t)*k.w+b*sin(t)*k.w);a=normalize(cross(u,vec3(.3,.9,.1)));b=cross(a,u);q.xz=spin(q.xz,h);j.xz=spin(j.xz,h);if(m.y>0.)q.y+=m.y*abs(p.z)*sin(uTime*7.+k.y*3.);}
  s=max(textureLod(uMap,u,0.).r*2.-1.,0.);
  if(mv==1){alt+=.006*sin(uTime*1.4+k.y);q.xy=spin(q.xy,.07*sin(uTime*1.1+k.y));}
  else if(mv==2){float t=uTime*(m.x==0.?.9:m.x)+k.y;q.xy=spin(q.xy,t);j.xy=spin(j.xy,t);q.y+=k.w;}
  else if(mv==3){float t=mod(uTime*(m.x==0.?.55:m.x)+k.y,6.2832)-3.1416,z=k.w;q.xy=spin(q.xy,-t);j.xy=spin(j.xy,-t);q+=vec3(sin(t)*z,cos(t)*z-z*.62,0.);}
  else if(mv==4)q.xz=spin(q.xz,uTime*.55+k.y);
  else if(mv==5){u=normalize(u+a*.030*sin(uTime*.55+k.y)+b*.030*cos(uTime*.43+k.y*1.3));c.a*=.72+.28*sin(uTime*.7+k.y*2.2);}
  else if(mv==6)alt+=.016*sin(uTime*.8+k.y);
  else if(mv==9){float t=abs(sin(uTime*m.x+k.y));alt+=t*m.y;q.y*=.86+.22*t;}
  else if(mv==10){float t=m.y*sin(uTime*m.x+k.y);q.y-=k.w;q.xy=spin(q.xy,t);j.xy=spin(j.xy,t);q.y+=k.w;}}
 n=R*(a*j.x+u*j.y+b*j.z);vec3 w=R*(u*(1.+s*uHeight+alt*min(g*1.2,1.))+(a*q.x+u*q.y+b*q.z)*g)*uSize;gl_Position=uProj*vec4(w-uCam,1.);}`;
const FIND_F = `#version 300 es
precision highp float;in vec3 n;in vec4 c;out vec4 o;uniform float uSheer;${LIGHT}
void main(){if(uSheer>.5){o=vec4(c.rgb*c.a,c.a);return;}vec3 q=lit(c.rgb,normalize(n),0.);o=vec4(mix(q,c.rgb,c.a),1.);}`;
const SPARK_V = `#version 300 es
precision highp float;layout(location=0) in vec4 p;layout(location=1) in vec4 c0;layout(location=2) in float s0;uniform float uPoint;${VIEW}out vec4 c;out float s;void main(){c=c0;s=s0;gl_Position=uProj*vec4(p.xyz*uSize-uCam,1.);gl_PointSize=max(1.,uPoint*p.w*uSize/gl_Position.w);}`;
const SPARK_F = `#version 300 es
precision highp float;in vec4 c;in float s;out vec4 o;void main(){float r=length(gl_PointCoord-.5)*2.;float a=mix(smoothstep(1.,.86,r),(1.-smoothstep(0.,1.,r)),s)*c.a;o=vec4(c.rgb*a,a);}`;

const GLOW_V = `#version 300 es
precision highp float;const vec2 q[4]=vec2[4](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1));uniform vec2 uShape,uShift;out vec2 v;void main(){v=(q[gl_VertexID]-uShift)*uShape;gl_Position=vec4(q[gl_VertexID],.9999,1.);}`;
const GLOW_F = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform vec3 uAir;uniform float uR,uOn;void main(){float r=length(v)/uR;float a=smoothstep(1.32,1.02,r);a=a*a*uOn;o=vec4(uAir*a,a);}`;
// The bubble around the rare Bubble world: a thin film with a rainbow rim and two highlights.
const FILM_F = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform float uR,uOn,uTime;void main(){vec2 p=v/uR;float r=length(p);if(r>1.02)discard;float z=sqrt(max(0.,1.-r*r)),t=atan(p.y,p.x),edge=smoothstep(1.015,.985,r);vec3 h=.62+.38*cos(6.2832*(r*1.4+.10*sin(t*3.+uTime*.3)+.12*sin(p.x*4.-uTime*.2)+vec3(0.,.33,.67)));
 float a=.07+.62*pow(r,7.)+.10*pow(r,2.);float hi=smoothstep(.10,.0,abs(length(p-vec2(.03,-.02))-.80))*smoothstep(.55,.95,dot(normalize(p),normalize(vec2(-.70,.72)))),lo=smoothstep(.06,.0,abs(length(p)-.86))*smoothstep(.80,.99,dot(normalize(p),normalize(vec2(.72,-.70))));vec3 c=mix(h,vec3(1.),.35);a=max(a,max(hi*.85,lo*.5));c=mix(c,vec3(1.),max(hi,lo));a*=edge*uOn;o=vec4(c*a,a);}`;
// Close up, the picture fades out at its edges.
const EDGE_F = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform float uOn;void main(){float a=smoothstep(1.,.78,abs(v.x))*smoothstep(-1.,-.52,v.y)*smoothstep(1.,.86,v.y);o=vec4(0.,0.,0.,mix(1.,a,uOn));}`;
const FULL_V = `#version 300 es
precision highp float;const vec2 q[4]=vec2[4](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1));out vec2 v;void main(){v=q[gl_VertexID];gl_Position=vec4(v,0.,1.);}`;

// ---------------------------------------------------------------- helpers
const sphere = (n) => { const P = [], I = []; [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, 1, 0], [0, 0, -1], [-1, 0, 0]]].forEach(([a, b, c]) => { const at = P.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = Math.tan((i / n * 2 - 1) * Math.PI / 4), v = Math.tan((j / n * 2 - 1) * Math.PI / 4), q = [0, 1, 2].map((k) => a[k] * u + b[k] * v + c[k]), l = Math.hypot(...q); P.push(q[0] / l, q[1] / l, q[2] / l); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = at + j * (n + 1) + i; I.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); } }); return [new Float32Array(P), new Uint32Array(I)]; };
const mul = (a, b) => { const o = new Float32Array(9); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2]; return o; }, rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, c, s, 0, -s, c]); }, ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 1, 0, s, 0, c]); }, rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, -s, c, 0, 0, 0, 1]); };
const ease = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const FACES = [[0, 0, -1, 0, -1, 0, 1, 0, 0], [0, 0, 1, 0, -1, 0, -1, 0, 0], [1, 0, 0, 0, 0, 1, 0, 1, 0], [1, 0, 0, 0, 0, -1, 0, -1, 0], [1, 0, 0, 0, -1, 0, 0, 0, 1], [-1, 0, 0, 0, -1, 0, 0, 0, -1]], GROUND = 96, SLEEP = 95, PROBE = 191;

// ---------------------------------------------------------------- the planet
const PARTS = { surface: [SURFACE_V, SURFACE_F], slopes: [FULL_V, Forms.SLOPES], cloud: [CLOUD_V, CLOUD_F], plant: [PLANT_V, PLANT_F], dot: [DOT_V, DOT_F], ring: [RING_V, RING_F], moon: [MOON_V, MOON_F], glow: [GLOW_V, GLOW_F], film: [GLOW_V, FILM_F], edge: [GLOW_V, EDGE_F], find: [FIND_V, FIND_F], spark: [SPARK_V, SPARK_F] };
const CANVAS = { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true };
/** Hands a program to the graphics card without waiting for it. */
const begin = (gl, vs, fs) => { const p = gl.createProgram(), parts = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); return h; }); gl.linkProgram(p); return { p, parts }; };
class Planet {
  /** Gets everything ready that a world of this form needs, in the background, and says when it's done. Otherwise the whole page, and the app around it, would wait. */
  static warm(canvas, form, done) {
    const gl = canvas.getContext('webgl2', CANVAS); if (!gl) return done(); const fast = gl.getExtension('KHR_parallel_shader_compile'), begun = canvas.begun ||= {};
    for (const [k, [vs, fs]] of Object.entries(PARTS)) begun[k] ||= begin(gl, vs, fs); begun['form ' + form] ||= begin(gl, FULL_V, Forms.source(form));
    const look = () => { if (gl.isContextLost()) return; if (!fast || Object.values(begun).every((b) => gl.getProgramParameter(b.p, fast.COMPLETION_STATUS_KHR))) done(); else setTimeout(look, 25); }; look();
  }
  constructor(canvas, { detail = 384, mesh = 110, lush = 1 } = {}) {
    const gl = this.gl = canvas.getContext('webgl2', CANVAS); if (!gl) throw new Error('no-webgl');
    this.canvas = canvas; this.detail = detail; this.lush = lush; this.quiet = 0; this.thin = 1; // thin: the share of plants that's drawn, for slow screens
    this.half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.prog = Object.fromEntries(Object.entries(PARTS).map(([k, [vs, fs]]) => [k, this.make(vs, fs, k)]));
    this.forms = {}; this.maps = {}; this.shapes = {}; this.probes = {}; this.fbo = gl.createFramebuffer(); this.fbo2 = gl.createFramebuffer(); this.empty = gl.createVertexArray();
    const [P, I] = sphere(mesh), [p2, i2] = sphere(18); this.ball = this.arrays([[0, 3, P]], I.length, I); this.small = this.arrays([[0, 3, p2]], i2.length, i2); const [p3, i3] = sphere(6); this.puff = { p: this.buffer(p3), i: this.buffer(i3, true), n: i3.length };
    this.finds = []; this.zoom = 1; this.shift = [0, 0]; this.flight = null; this.focus = null; this.findMesh = null; this.flora = []; this.marks = [];
    this.sparkBuffer = gl.createBuffer(); this.sparkVao = gl.createVertexArray(); gl.bindVertexArray(this.sparkVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkBuffer); for (const [loc, size, at] of [[0, 4, 0], [1, 4, 16], [2, 1, 32]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 36, at); } gl.bindVertexArray(null);
    const ring = []; for (let i = 0; i <= 160; i++) ring.push(i / 160 * 6.28319, 0, i / 160 * 6.28319, 1); this.ringMesh = this.arrays([[0, 2, new Float32Array(ring)]], ring.length / 2);
  }
  make(vs, fs, name) { const gl = this.gl, { p, parts } = this.canvas.begun?.[name] ?? begin(gl, vs, fs); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(parts.map((h) => gl.getShaderInfoLog(h)).join('') || gl.getProgramInfoLog(p) || 'no program'); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); } return { p, u }; }
  form(name) { return this.forms[name] ||= this.make(FULL_V, Forms.source(name), 'form ' + name); }
  cube(half, n) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); for (let i = 0; i < 6; i++) half ? gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA16F, n, n, 0, gl.RGBA, gl.HALF_FLOAT, null) : gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_CUBE_MAP, k, v); return t; }
  buffer(data, index) { const gl = this.gl, b = gl.createBuffer(), t = index ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER; if (index) gl.bindVertexArray(null); gl.bindBuffer(t, b); gl.bufferData(t, data, gl.STATIC_DRAW); return b; }
  /** Vertex data for one drawing. Pass a ready buffer instead of numbers to share it. */
  arrays(list, count, index) { const gl = this.gl, vao = gl.createVertexArray(), own = []; const bufs = list.map(([, , data]) => { if (!ArrayBuffer.isView(data)) return data; const b = own.find((o) => o.data === data)?.b; if (b) return b; const made = this.buffer(data); own.push({ data, b: made }); return made; }), ib = index && (ArrayBuffer.isView(index) ? this.buffer(index, true) : index); gl.bindVertexArray(vao); list.forEach(([loc, size, , stride = 0, offset = 0, each = 0], i) => { gl.bindBuffer(gl.ARRAY_BUFFER, bufs[i]); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset); gl.vertexAttribDivisor(loc, each); }); if (ib) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bindVertexArray(null); return { vao, count, own: own.map((o) => o.b) }; }
  drop(m) { if (!m) return; this.gl.deleteVertexArray(m.vao); m.own.forEach((b) => this.gl.deleteBuffer(b)); }
  findArrays(V) { return V.length ? this.arrays([[0, 3, V, 80, 0], [1, 3, V, 80, 12], [2, 4, V, 80, 24], [3, 4, V, 80, 40], [4, 4, V, 80, 56], [5, 2, V, 80, 72]], V.length / 20) : null; }

  /** A new planet, or the same one at another age. `moving` works faster and a little rougher. */
  grow(genes, done, moving = false) {
    const fresh = this.g !== genes; this.g = genes; this.done = done; const g = genes, q = done, gas = g.gas, land = g.form === 'land', f = this.f = {};
    f.size = (gas ? 0.42 + 0.58 * ease(6, 50, q) : 0.45 + 0.55 * ease(6, 34, q)) * (gas ? 1.05 : 1) * (g.film ? 0.62 : g.twin ? 0.86 : 1); f.body = ease(8, 14, q); f.dust = 1 - ease(13, 26, q); f.hot = g.hot ? 1 - ease(21, 30, q) : 0; f.seedy = g.hot ? 0 : 1 - ease(21, 31, q);
    f.water = gas ? ease(24, 56, q) : land ? ease(33, 52, q) : Math.min(1, Math.max(0, (q - 33) / 34)); f.air = ease(48, 60, q); f.life = ease(58, 73, q); f.lights = ease(78, 91, q); f.ring = ease(92, 98, q); f.moon = ease(70, 80, q); f.alive = land ? 0.45 * f.water * (1 - f.life) + f.life : 1; f.awake = ease(36, 44, q); f.lights *= 1 - this.quiet;
    if (fresh) this.scatter();
    this.marks = []; for (const x of this.finds) if (KINDS[x.k]?.land) { const a = KINDS[x.k].size, v = Math.max(0.001, x.g ?? x.n), lo = a[Math.max(0, Math.ceil(v) - 2)], hi = a[Math.ceil(v) - 1], t = v - Math.ceil(v) + 1; this.marks.push([...x.d, v <= 1 ? hi : lo + (hi - lo) * t, KINDS[x.k].land, Math.min(1, v) * f.awake]); }
    const key = [f.water.toFixed(moving ? 1 : 2), gas ? f.life.toFixed(1) : '', g.word, g.type, ...this.marks.map((m) => m[0].toFixed(3) + (m[3] * 50 | 0) + '/' + (m[5] * 25 | 0))].join(); if (key !== this.key || (!moving && this.rough)) { this.key = key; this.rough = moving; this.bake(moving ? this.detail >> 1 : this.detail); }
  }
  bake(n) {
    const set = this.maps[n] ||= { map: this.cube(this.half, n), nor: this.cube(false, n), col: this.cube(false, n) }; this.set = set;
    if (!this.render(set, n, this.f.water, this.f.life, this.marks)) { this.half = false; this.maps = {}; this.bake(n); }
  }
  render(set, n, water, life, marks, read) {
    const gl = this.gl, g = this.g, { p, u } = this.form(g.form); gl.useProgram(p); gl.bindVertexArray(this.empty); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.viewport(0, 0, n, n); gl.bindFramebuffer(gl.FRAMEBUFFER, read ? this.fbo2 : this.fbo);
    const Z = g.zones; gl.uniform1ui(u.uSeed, g.seed); gl.uniform4f(u.uA, g.freq, g.warp, g.ridge, g.terrace); gl.uniform4f(u.uB, g.sea, g.relief, g.plates, g.cells); gl.uniform4f(u.uC, ...g.c); gl.uniform4f(u.uE, g.lat, g.ice, g.shore, g.reef); gl.uniform4f(u.uF, g.rivers, g.dune, g.peak, g.storms); gl.uniform3fv(u.uOff, g.offset); gl.uniform3fv(u.uAxis, g.axis); gl.uniform3fv(u.uPal, g.pal.flat()); gl.uniform3fv(u.uRock, g.rock.flat()); gl.uniform1f(u.uWater, water); gl.uniform1f(u.uLife, life); gl.uniform1f(u.uSpread, g.gas ? -1 : g.spread ? 1 : 0);
    gl.uniform1i(u.uSlots, Z.length); gl.uniform4fv(u.uSA, Z.flatMap((z) => [...z.cols[0], z.at[0]])); gl.uniform4fv(u.uSB, Z.flatMap((z) => [...z.cols[1], z.at[1]])); gl.uniform4fv(u.uSC, Z.flatMap((z) => [...z.cols[2], z.look])); gl.uniform1fv(u.uPull, Z.map((z) => z.pull || 0));
    gl.uniform1i(u.uCount, this.sky.length / 4); if (this.sky.length) gl.uniform4fv(u.uPuff, this.sky); gl.uniform1i(u.uMarks, marks.length); if (marks.length) { gl.uniform4fv(u.uMark, marks.flatMap((m) => m.slice(0, 4))); gl.uniform2fv(u.uMarkK, marks.flatMap((m) => m.slice(4))); }
    gl.drawBuffers(read ? [gl.COLOR_ATTACHMENT0] : [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    for (let i = 0; i < 6; i++) { const face = gl.TEXTURE_CUBE_MAP_POSITIVE_X + i; gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, face, set.map, 0); if (!read) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, face, set.col, 0); if (!i && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); return false; } gl.uniformMatrix3fv(u.uFace, false, FACES[i]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); if (read) gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, read[i]); }
    if (!read) { const { p, u } = this.prog.slopes; gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo2); gl.drawBuffers([gl.COLOR_ATTACHMENT0]); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_CUBE_MAP, set.map); gl.uniform1i(u.uMap, 0); gl.uniform1f(u.uRelief, g.relief * 1.12); gl.uniform1f(u.uStep, (this.half ? 1.5 : 4) * 1.5708 / n); for (let i = 0; i < 6; i++) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, set.nor, 0); gl.uniformMatrix3fv(u.uFace, false, FACES[i]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); return true;
  }
  /** Reads the finished ground back once, so plants and probes know sea from land. Gives the height in any direction, and ground.zone(d) its biome. */
  survey() {
    const n = GROUND, id = this.g.word + '/' + this.g.type; if (this.ground?.id !== id) { this.reader ||= { map: this.cube(false, n) }; const read = FACES.map(() => new Uint8Array(n * n * 4)); this.render(this.reader, n, 1, 1, [], read);
      const at = (d) => { let k = 0, best = -9; for (let i = 0; i < 6; i++) { const F = FACES[i], q = d[0] * F[6] + d[1] * F[7] + d[2] * F[8]; if (q > best) { best = q; k = i; } } const F = FACES[k], go = (o) => Math.min(n - 1, Math.max(0, Math.floor(((d[0] * F[o] + d[1] * F[o + 1] + d[2] * F[o + 2]) / best * 0.5 + 0.5) * n))); return [read[k], (go(3) * n + go(0)) * 4]; };
      const ground = (d) => { const [a, i] = at(d); return a[i] / 127.5 - 1; }; ground.zone = (d) => { const [a, i] = at(d); return Math.min(this.g.zones.length - 1, Math.floor(a[i + 2] / 255 * 8)); }; ground.id = id; this.ground = ground; }
    return this.ground;
  }
  /** Rebuilds the models after a find was added or grew, and clears the trees around them. */
  settle(genes = this.g) { this.drop(this.findMesh?.solid); this.drop(this.findMesh?.sheer); const { solid, sheer } = ProbeFinds.build(this.finds, genes, luck, oklch); this.findMesh = { solid: this.findArrays(solid), sheer: this.findArrays(sheer) }; if (this.g === genes) this.dress(); }
  /** Where a spot on the planet is on the canvas: x and y from 0 to 1, and z above 0 if it faces you. */
  project(d, alt = 0) { const L = this.last; if (!L) return null; const v = [0, 1, 2].map((i) => L.rot[i] * d[0] + L.rot[3 + i] * d[1] + L.rot[6 + i] * d[2]), k = (1 + Math.max(0, this.survey()(d)) * this.g.relief * 1.9 + alt) * L.size, w = L.view - v[2] * k; return { x: 0.5 + 0.5 * (v[0] * k / w * L.px + this.shift[0]), y: 0.5 - 0.5 * (v[1] * k / w * L.py + this.shift[1]), z: v[2], v }; }

  scatter() {
    const g = this.g, r = luck([g.own[1], g.own[0]]);
    // Weather: a few systems, each with clouds strung out along the wind.
    const sky = this.sky = [], puffs = [], late = [], many = Math.min(48, Math.round(g.clouds * 82)), fronts = Array.from({ length: 3 + Math.floor(r() * 5) }, () => [Math.asin(r() * 1.7 - 0.85), r() * 6.28319]);
    for (let i = 0; i < many; i++) { const w = fronts[i % fronts.length], la = Math.max(-1.35, Math.min(1.35, w[0] + (r() - 0.5) * 0.7)), lo = w[1] + (r() - 0.5) * 2.3, big = (0.07 + 0.13 * r() * r() + 0.03 * r()) * (0.8 + g.cloudSize * 0.22), dir = (a, b) => [Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b)], when = r(), n = 8 + Math.floor(r() * 5) + Math.floor(Math.max(0, big - 0.11) * 60), long = 0.85 + 0.55 * r(), lean = (r() - 0.5) * 0.9; sky.push(...dir(la, lo), big * 1.75);
      // big puffs in the middle and a little higher, small ones round the edge
      for (let k = 0; k < n; k++) { const t = Math.max(-1, Math.min(1, (k + 0.5) / n * 2 - 1 + (r() - 0.5) * 0.35)), mid = 1 - t * t, side = (r() - 0.5) * 1.5 * (0.35 + 0.65 * mid) + lean * t, fat = (0.42 + 0.58 * mid) * (0.50 + 0.60 * r()), up = 1 + big * 0.30 * mid * r(), d = dir(la + side * big, lo + t * big * long / Math.max(0.3, Math.cos(la))); puffs.push(...d.map((c) => c * up), Math.min(big * 0.74 * fat, 0.066 + 0.050 * r() * mid)); late.push(when, r()); } }
    this.drop(this.cloudPuffs); this.cloudPuffs = puffs.length ? this.arrays([[0, 3, this.puff.p], [1, 4, new Float32Array(puffs), 0, 0, 1], [2, 2, new Float32Array(late), 0, 0, 1]], this.puff.n, this.puff.i) : null; if (puffs.length) this.cloudPuffs.n = puffs.length / 4;
    const p = [], c = []; for (let i = 0; i < 900; i++) { const t = Math.pow(r(), 0.72), a = (i % 2) * Math.PI + t * 5.2 + (r() - 0.5) * 0.95, q = t * 1.72 + 0.05, k = g.dust[Math.floor(r() * 5)]; p.push(Math.cos(a) * q, (r() - 0.5) * 0.20 * (1.2 - t), Math.sin(a) * q, r() * r()); c.push(...k.map((x) => x * 0.96), 0.55 + 0.45 * r()); } this.drop(this.dustDots); this.dustDots = this.arrays([[0, 4, new Float32Array(p)], [1, 4, new Float32Array(c)]], 900);
    const l = [], m = [], towns = Array.from({ length: 26 }, () => { const y = r() * 1.7 - 0.85, a = r() * 6.28319, s = Math.sqrt(1 - y * y); return [Math.cos(a) * s, y, Math.sin(a) * s]; }); for (let i = 0; i < 620; i++) { const t = towns[Math.floor(r() * 26)], s = 0.04 + 0.20 * r(), v = [t[0] + (r() - 0.5) * s * 2, t[1] + (r() - 0.5) * s * 2, t[2] + (r() - 0.5) * s * 2], q = Math.hypot(...v); l.push(v[0] / q, v[1] / q, v[2] / q, r() * 0.8); m.push(...g.lamp, 0.6 + 0.4 * r()); } this.drop(this.lightDots); this.lightDots = this.arrays([[0, 4, new Float32Array(l)], [1, 4, new Float32Array(m)]], 620);
    this.sow(); this.dress();
  }
  /** Chooses where every plant grows: the right plants for each biome, thicker in some places than others. */
  sow() {
    const g = this.g, r = luck([(g.own[1] ^ 0x5bd1e995) >>> 0, g.own[0]]), groups = this.beds = []; if (!g.zones.some((z) => z.plants.length)) return; const h = this.survey(), land = !g.spread, N = Math.round(3400 * this.lush), waves = g.zones.map(() => Array.from({ length: 3 }, () => [r() * 9 - 4.5, r() * 9 - 4.5, r() * 9 - 4.5, r() * 6.28])), steep = land ? 0.20 : 0.28;
    for (let i = 0; i < N; i++) { const y = Math.max(-1, Math.min(1, 1 - 2 * (i + 0.5) / N + (r() - 0.5) * 0.02)), a = i * 2.39996 + (r() - 0.5) * 0.9, s = Math.sqrt(1 - y * y), d = [Math.cos(a) * s, y, Math.sin(a) * s], L = [r(), r(), r(), r(), r()], here = h(d), zi = h.zone(d), z = g.zones[zi], wet = here < -0.016; if (!z) continue; const list = z.plants.filter((p) => !!p.wet === wet); if (!list.length || (wet ? here < -0.15 : here < (land || g.form === 'atoll' ? 0.056 : 0.03)) || (land && here > 0.60)) continue;
      const clump = waves[zi].reduce((t, w) => t + Math.sin(d[0] * w[0] + d[1] * w[1] + d[2] * w[2] + w[3]), 0) / 3; if (L[0] > z.lush * g.lush * Math.max(0.10, Math.min(1.35, 0.86 + 1.0 * clump))) continue;
      if (!wet) { const e = [h(off(d, 0.022, 0)), h(off(d, 0, 0.022)), h(off(d, -0.022, 0)), h(off(d, 0, -0.022))]; if (Math.max(...e) - Math.min(...e, here) > steep || Math.min(...e) < 0.012) continue; }
      let w = L[1] * list.reduce((t, p) => t + p.weight, 0), p = list[0]; for (const q of list) { p = q; if ((w -= q.weight) <= 0) break; } let b = groups.find((o) => o.plant === p); if (!b) groups.push(b = { plant: p, at: [], rnd: [] }); b.at.push(d); b.rnd.push([p.size * (0.70 + 0.64 * L[2]), L[3], L[4]]); }
  }
  dress() {
    this.flora.forEach((m) => this.drop(m)); this.flora = []; const clear = this.finds.map((x) => [x.d, KINDS[x.k]?.wide?.[x.n - 1]]).filter((c) => c[1]).map(([d, w]) => [...d, (w + 0.035) ** 2]);
    for (const b of this.beds || []) { const keep = b.at.map((d, i) => i).filter((i) => !clear.some((c) => (c[0] - b.at[i][0]) ** 2 + (c[1] - b.at[i][1]) ** 2 + (c[2] - b.at[i][2]) ** 2 < c[3])).sort((i, j) => b.rnd[i][2] - b.rnd[j][2]); if (!keep.length) continue; const s = this.shapes[b.plant.shape] ||= (() => { const o = []; PLANTS[b.plant.shape](o); return { b: this.buffer(new Float32Array(o.flat())), n: o.length }; })(); const m = this.arrays([[0, 3, s.b, 28, 0], [1, 4, s.b, 28, 12], [2, 3, new Float32Array(keep.flatMap((i) => b.at[i])), 0, 0, 1], [3, 3, new Float32Array(keep.flatMap((i) => b.rnd[i])), 0, 0, 1]], s.n); m.n = keep.length; m.plant = b.plant; this.flora.push(m); }
    this.vents = (this.beds || []).filter((b) => b.plant.shape === 'vent').flatMap((b) => b.at).slice(0, 16);
  }

  /** One picture. `time` in seconds, `yaw` and `pitch` from dragging. */
  draw(time, yaw = 0, pitch = 0) {
    const gl = this.gl, g = this.g, f = this.f, W = this.canvas.width, H = this.canvas.height, wide = g.ring ? 1.50 + 0.07 * g.ring : g.twin ? 1.40 : g.moons ? 1.42 : 1.16, D = (4.75 + Math.max(0, wide - 1.0) * 3.3) * this.zoom, t = Math.tan(0.27), near = 0.5, far = 24, proj = new Float32Array([1 / t * Math.min(1, H / W), 0, 0, 0, 0, 1 / t * Math.min(1, W / H), 0, 0, -this.shift[0], -this.shift[1], -(far + near) / (far - near), -1, 0, 0, -2 * far * near / (far - near), 0]);
    this.view = this.view ? this.view + (D - this.view) * 0.14 : D; if (this.snap) this.view = D; const cam = [0, 0, this.view], sun = [-0.55, 0.62, 0.56], rot = mul(rx(pitch), mul(rz(g.tilt), ry(time * g.spin + yaw))), drift = ry(-time * 0.035), size = f.size, H1 = g.relief * 1.9;
    this.last = { rot, size, view: this.view, px: proj[0], py: proj[5] };
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const air = g.gas && g.form === 'gas' ? ease(24, 55, this.done) * 0.8 : f.air, use = (n, body) => { const { p, u } = this.prog[n]; gl.useProgram(p); if (u.uProj) gl.uniformMatrix4fv(u.uProj, false, proj); if (u.uRot) gl.uniformMatrix3fv(u.uRot, false, body?.rot || rot); if (u.uCam) gl.uniform3fv(u.uCam, body?.cam || cam); if (u.uSize) gl.uniform1f(u.uSize, body?.size || size); if (u.uSun) gl.uniform3fv(u.uSun, sun); if (u.uAir) gl.uniform3fv(u.uAir, g.air); if (u.uTime) gl.uniform1f(u.uTime, time); if (u.uTwin) gl.uniform1f(u.uTwin, body ? 1 : 0); if (u.uDrift) gl.uniformMatrix3fv(u.uDrift, false, drift); if (u.uHeight) gl.uniform1f(u.uHeight, H1); if (u.uSeed) gl.uniform1ui(u.uSeed, g.seed); if (u.uAirAmount) gl.uniform1f(u.uAirAmount, air); [['uMap', 'map'], ['uNor', 'nor'], ['uInk', 'col']].forEach(([name, k], i) => { if (u[name]) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.set[k]); gl.uniform1i(u[name], i); } }); return u; };
    const depth = (on) => gl.depthMask(on), R = size / this.view / t * 1.012, S = Math.min(W, H), quad = (u, r) => { gl.bindVertexArray(this.empty); gl.uniform2f(u.uShape, W / S, H / S); gl.uniform2f(u.uShift, ...this.shift); if (u.uR) gl.uniform1f(u.uR, r); };
    depth(false); if (f.body > 0) { const u = use('glow'); quad(u, R * (g.fam === 3 && f.lights ? 1.06 : 1)); if (f.hot > 0.05) gl.uniform3f(u.uAir, 1, 0.74, 0.60); gl.uniform1f(u.uOn, 0.62 * Math.max(Math.min(1, air * 1.25), f.hot * f.body)); gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST); } depth(true);
    const body = (b) => {
      const u = use('surface', b); gl.uniform3fv(u.uRock, g.rock.flat()); gl.uniform3fv(u.uDeep, g.deep); gl.uniform3fv(u.uShallow, g.shallow); gl.uniform3fv(u.uYoung, [...g.zones[0].cols[0], ...g.zones[0].cols[1]]); gl.uniform4f(u.uGrown, f.alive, f.hot, f.seedy, f.water); gl.uniform1f(u.uGlow, f.lights); gl.uniform1f(u.uShine, g.shine || 0.55); gl.uniform1f(u.uIrid, g.irid); gl.uniform1f(u.uMolten, g.molten); gl.uniform1f(u.uGas, g.gas ? 1 : 0);
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); const ball = b ? this.twin ||= (([p, i]) => this.arrays([[0, 3, p]], i.length, i))(sphere(54)) : this.ball; gl.bindVertexArray(ball.vao); gl.drawElements(gl.TRIANGLES, ball.count, gl.UNSIGNED_INT, 0);
      if (this.flora.length && f.life > 0) { const u = use('plant', b), at = !b && this.focus; gl.uniform4f(u.uFocus, ...(at ? at.d : [0, 1, 0]), at ? at.k : 0); gl.uniform1f(u.uRoom, at?.room || 0); gl.uniform1f(u.uGrow, f.life); gl.disable(gl.CULL_FACE); for (const m of this.flora) { gl.uniform3fv(u.uLeaf, m.plant.cols.flat()); gl.uniform1f(u.uLit, m.plant.glow || 0); gl.uniform1f(u.uSway, m.plant.wet || ['rock', 'crystal', 'gem', 'button', 'vent', 'icespike', 'sprinkle', 'conch', 'star', 'drop', 'cherry'].includes(m.plant.shape) ? 0 : 1); gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, Math.ceil(m.n * this.thin * (b ? 0.45 : 1))); } gl.enable(gl.CULL_FACE); }
      if (this.cloudPuffs && f.air > 0) { const u = use('cloud', b), at = this.focus; gl.uniform4f(u.uFocus, ...(at ? at.d : [0, 1, 0]), at ? at.k : 0); gl.uniform3fv(u.uTint, g.cloudTint); gl.enable(gl.CULL_FACE); gl.bindVertexArray(this.cloudPuffs.vao); gl.drawElementsInstanced(gl.TRIANGLES, this.cloudPuffs.count, gl.UNSIGNED_INT, 0, this.cloudPuffs.n); }
    };
    if (f.body > 0.02) { body(); if (g.twin && f.moon > 0 && !(this.focus?.k > 0.5)) { const a = time * 0.15 + 0.55, at = [Math.cos(a) * 1.26, 0.52 + 0.10 * Math.sin(a * 2), Math.sin(a) * 1.15]; body({ rot: mul(rx(pitch), mul(rz(-g.tilt - 0.3), ry(2.4 - time * 0.12))), size: 0.36 * f.moon, cam: cam.map((c, i) => c - at[i]) }); } }
    const clearView = (z) => 1 - (this.focus?.k || 0) * ease(-0.1, 0.5, z), ball = (x, y, z, k, cols) => { const u = use('moon'); gl.uniform4f(u.uAt, x, y, z, k * clearView(z)); gl.uniform3fv(u.uCol, cols.flat()); gl.uniform1f(u.uOn, 1); gl.enable(gl.CULL_FACE); gl.bindVertexArray(this.small.vao); gl.drawElements(gl.TRIANGLES, this.small.count, gl.UNSIGNED_INT, 0); };
    if (g.moons && f.moon > 0) { const r = luck([Math.floor(g.moonSeed * 4e9), 7]); for (let i = 0; i < g.moons; i++) { const d = (g.ring ? 1.78 : 1.42) + i * 0.13 + r() * 0.08, a = r() * 6.28 + time * (0.16 - i * 0.03), k = 0.075 + 0.075 * r(), q = r() - 0.5, x = Math.cos(a) * d, z = Math.sin(a) * d; ball(x, z * (0.28 + q * 0.4) + Math.sin(a + 1) * 0.25, z * 0.9, k * f.moon, [g.ringColours[i % 3], g.ringColours[(i + 1) % 3], g.rock[2]]); } }
    // Little lights and puffs of smoke, all in one go at the end.
    const sparks = [], spot = (v, w, c, a, soft = 1) => { a *= Math.hypot(...v) > 1.28 && !this.flight ? clearView(v[2]) : 1; if (a > 0.01) sparks.push(...v, w, c[0], c[1], c[2], a, soft); }, world = (v) => [0, 1, 2].map((i) => rot[i] * v[0] + rot[3 + i] * v[1] + rot[6 + i] * v[2]), h = this.finds.length || this.flight || this.vents?.length ? this.survey() : null, ground = (d, alt = 0) => world(d.map((c) => c * (1 + Math.max(0, h(d)) * H1 + alt)));
    if (this.vents?.length && f.life > 0.5) this.vents.forEach((d, i) => { for (let k = 0; k < 3; k++) { const q = (time * (0.22 + 0.02 * (i % 5)) + k / 3 + i * 0.37) % 1; spot(ground(off(d, 0.012 * Math.sin(i + q * 5), 0.03 * q), 0.035 + 0.13 * q), 0.028 + 0.055 * q, g.steam ? [1, 1, 1] : [0.95, 0.90, 0.95], (g.steam ? 0.75 : 0.55) * f.life * Math.sin(Math.PI * q), 0.4); } });
    if (g.flash && f.life > 0.5) for (let i = 0; i < 4; i++) { const q = time * 0.55 + i * 0.61, n = Math.floor(q), r = luck([n * 7 + i, g.seed]), y = r() * 1.4 - 0.7, a = r() * 6.28, s = Math.sqrt(1 - y * y), p = q - n, on = p < 0.12 || (p > 0.17 && p < 0.26) ? 1 : 0; if (on && r() < 0.6) { const v = world([Math.cos(a) * s * 1.01, y * 1.01, Math.sin(a) * s * 1.01]); spot(v, 0.50, [1, 0.97, 0.80], 0.55); spot(v, 0.13, [1, 1, 0.95], 0.95, 0.8); } }
    for (const x of this.finds) { const v = x.g ?? x.n, on = Math.min(1, v); if (x.k === 'moon') { const a = time * 0.21 + x.s % 7, d = 1.36, k = (0.055 + 0.032 * v) * on; ball(Math.cos(a) * d, Math.sin(a) * 0.42 + 0.22 * Math.cos(a), Math.sin(a) * d * 0.9, k, [oklch(0.92, 0.07, x.s % 360), oklch(0.86, 0.08, x.s % 360 + 30), oklch(0.96, 0.03, 90)]); } ProbeFinds.sparks(x, v, on, f.awake, { time, spot, ground, world, H1, g, oklch }); }
    const F = this.flight, U = new Float32Array(192); this.finds.forEach((x, i) => { const v = x.g ?? x.n, e = v - Math.ceil(v) + 1, back = 1 + 0.18 * Math.sin(Math.min(1, e) * Math.PI) * (e < 1 ? 1 : 0), k = v <= 0 ? 0 : v <= 1 ? ease(0, 1, e) * back : (0.55 + 0.45 * ease(0, 1, e)) * back; if (KINDS[x.k].sky) U[i] = k; else { U[i] = k * f.awake; U[i + SLEEP] = Math.min(1, v) * (1 - f.awake) * f.body; } }); U[PROBE] = 1;
    const findsPass = (mesh, sheer, at, free) => { if (!mesh) return; const u = use('find'); gl.uniform4fv(u.uShow, U); gl.uniform1f(u.uSheer, sheer ? 1 : 0); gl.uniform4f(u.uAt, ...at); gl.uniform4f(u.uFocus, 0, 1, 0, this.focus?.k || 0); gl.uniformMatrix3fv(u.uFree, false, free); gl.disable(gl.CULL_FACE); gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, mesh.count); }, flat = rx(0.35);
    findsPass(this.findMesh?.solid, false, [0, 1, 0, 0], flat);
    if (F && F.t < 3.5) { const probe = this.probes[F.probe] ||= this.findArrays(ProbeFinds.probe(F.probe, oklch)), hh = Math.max(0, h(F.d)) * H1 * (F.sky ? 0 : 1), [a, b] = compass(F.d), end = F.sky ? 0.30 : 0.004, pos = (t) => { const e = Math.min(1, Math.max(0, t / 2.4)), q = Math.pow(1 - e, 2.1), v = norm(F.d.map((c, i) => c + (a[i] * 0.95 + b[i] * 0.55) * Math.pow(1 - e, 1.5))); return [...v, (hh + end) + 1.75 * q]; }, now = pos(F.t); U[PROBE] = 1.35 * (1 - ease(2.85, 3.4, F.t)); findsPass(probe, false, now, rot);
      for (let i = 34; i > 0; i--) { const t = F.t - i * 0.028; if (t > 0 && t < 2.4) { const v = pos(t); spot(world(v.slice(0, 3).map((c) => c * (1 + v[3] + 0.03))), 0.10 * (1 - i / 36) + 0.02, oklch(0.90, 0.085, 60 + i * 7), 0.42 * (1 - i / 34)); } }
      if (F.t > 1.2 && F.t < 2.5) for (let i = 0; i < 7; i++) { const t = (F.t * 2.2 + i / 7) % 1; spot(world(now.slice(0, 3).map((c) => c * (1 + now[3] - 0.10 * t + 0.02))), 0.06 * (1 - t * 0.5), [1, 0.90, 0.66], 0.6 * (1 - t)); }
      const w = (F.t - 2.32) / 1.15, splash = F.probe === 'diver'; if (w > 0 && w < 1) { for (let i = 0; i < 22; i++) { const t = i / 22 * 6.28319 + 0.3 * Math.sin(i * 5), q = 0.03 + 0.20 * (1 - (1 - w) ** 2.4) * (0.8 + 0.3 * Math.sin(i * 7)), o = off(F.d, Math.cos(t) * q, Math.sin(t) * q); spot(world(o.map((c) => c * (1 + hh + end + 0.03 + (splash ? 0.22 * w * (1 - w) * (1 + Math.sin(i * 3)) : 0.05 * w)))), (splash ? 0.05 : 0.09) + 0.10 * w, splash ? (i % 3 ? [1, 1, 1] : g.shallow) : i % 3 ? [0.985, 0.955, 0.94] : g.zones[0].cols[1], 0.8 * (1 - w) ** 1.3, 0.7); } spot(world(F.d.map((c) => c * (1 + hh + end + 0.05))), 0.9 * (0.4 + w), [1, 0.94, 0.78], 0.62 * (1 - w) ** 2); } }
    depth(false);
    if (f.lights > 0 && !g.gas) { const u = use('dot'); gl.uniform1f(u.uMode, g.spread ? 2 : 1); gl.uniform1f(u.uOn, f.lights); gl.uniform1f(u.uPoint, S * 0.016); gl.bindVertexArray(this.lightDots.vao); gl.drawArrays(gl.POINTS, 0, this.lightDots.count); }
    gl.disable(gl.CULL_FACE);
    if (g.ring && f.ring > 0) { const u = use('ring'); gl.uniformMatrix3fv(u.uTilt, false, mul(rx(pitch + 0.30), rz(g.ringTilt))); gl.uniform2f(u.uSpan, g.ringSize, g.ringSize + 0.16 + 0.13 * g.ring); gl.uniform3fv(u.uCol, g.ringColours.flat()); gl.uniform1f(u.uOn, f.ring); gl.uniform1f(u.uRings, g.ring); gl.bindVertexArray(this.ringMesh.vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, this.ringMesh.count); }
    if (f.dust > 0) { const u = use('dot'); gl.uniform1f(u.uMode, 0); gl.uniform1f(u.uOn, f.dust); gl.uniform1f(u.uPoint, S * 0.011); gl.uniform1f(u.uTime, time + 40); gl.bindVertexArray(this.dustDots.vao); gl.drawArrays(gl.POINTS, 0, this.dustDots.count); }
    findsPass(this.findMesh?.sheer, true, [0, 1, 0, 0], flat);
    if (sparks.length) { const u = use('spark'); gl.uniform1f(u.uSize, 1); gl.uniform1f(u.uPoint, S / t); gl.bindVertexArray(this.sparkVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkBuffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sparks), gl.DYNAMIC_DRAW); gl.drawArrays(gl.POINTS, 0, sparks.length / 9); }
    if (g.film && f.air > 0) { const u = use('film'); quad(u, 1.02 / this.view / t * 1.03); gl.uniform1f(u.uOn, f.air * (1 - (this.focus?.k || 0))); gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST); }
    if (this.focus?.k > 0.01) { const u = use('edge'); gl.uniform2f(u.uShape, 1, 1); gl.uniform2f(u.uShift, 0, 0); gl.uniform1f(u.uOn, Math.min(1, this.focus.k * 1.25)); gl.disable(gl.DEPTH_TEST); gl.blendFunc(gl.ZERO, gl.SRC_ALPHA); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    depth(true); gl.bindVertexArray(null);
  }
}
return { Planet, dna, FAMILIES, WORLDS, luck, hash, oklch, turn: (pitch, tilt, spin) => mul(rx(pitch), mul(rz(tilt), ry(spin))) };
})();
