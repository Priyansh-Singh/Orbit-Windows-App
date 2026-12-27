// The shape of every kind of world. Each one is a small program for the graphics chip that says, for any spot on the ball:
// S how high it is (below 0 is under water), COL its colour, GLOW if it shines by itself, GLOSS how shiny it is, ID which biome.
'use strict';
const Forms = (() => {
const NOISE = `
uniform uint uSeed;
// Whole-number luck, so a phone and a PC get exactly the same planet.
uvec3 pcg(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 h3(ivec3 p){return vec3(pcg(uvec3(p+ivec3(65536))+uvec3(uSeed,uSeed>>9u,uSeed>>19u)))*(1./4294967295.);}
float g3(ivec3 i,vec3 f){float t=.5-dot(f,f);if(t<0.)return 0.;t*=t;return t*t*dot(normalize(h3(i)*2.-1.),f);}
float gn(vec3 p){ivec3 i=ivec3(floor(p+dot(p,vec3(1./3.))));vec3 a=p-vec3(i)+dot(vec3(i),vec3(1./6.)),g=step(a.yzx,a.xyz),l=1.-g,i1=min(g.xyz,l.zxy),i2=max(g.xyz,l.zxy);
 return 80.*(g3(i,a)+g3(i+ivec3(i1),a-i1+1./6.)+g3(i+ivec3(i2),a-i2+1./3.)+g3(i+ivec3(1),a-.5));}
const mat3 TURN=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
float fbm(vec3 p,int n){float s=0.,a=1.;p*=.72;for(int k=0;k<n;k++){s+=a*gn(p);a*=.42;p=TURN*p*2.03+vec3(5.3,1.7,9.1);}return s*.62;}
// nearest two cells: distance to each, and who they are
struct Cell{float d1,d2;vec3 id1,id2,c1,c2;};
Cell cells(vec3 p){ivec3 b=ivec3(floor(p));Cell r;r.d1=9.;r.d2=9.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ivec3 i=b+ivec3(x,y,z);vec3 h=h3(i),c=vec3(i)+.15+.7*h;float d=distance(p,c);
 if(d<r.d1){r.d2=r.d1;r.id2=r.id1;r.c2=r.c1;r.d1=d;r.id1=h;r.c1=c;}else if(d<r.d2){r.d2=d;r.id2=h;r.c2=c;}}return r;}
`;
const HEAD = `#version 300 es
precision highp float;precision highp int;in vec2 v;layout(location=0) out vec4 o;layout(location=1) out vec4 o1;
uniform mat3 uFace;uniform vec4 uA,uB,uC,uE,uF;uniform vec3 uOff,uAxis,uPal[8],uRock[3];uniform float uWater,uLife,uSpread;
uniform int uSlots;uniform vec4 uSA[6],uSB[6],uSC[6];uniform float uPull[6];
uniform vec4 uPuff[48];uniform int uCount;uniform vec4 uMark[8];uniform vec2 uMarkK[8];uniform int uMarks;
// uA: size, bend, ridges, steps   uB: sea level, height, plates, cell size   uC: four numbers of the form's own
// uE: how much heat follows latitude, ice, shore, reef   uF: rivers, dunes, snowy peaks, storms
${NOISE}
const float PI=3.14159265,TAU=6.2831853;
float S=0.,GLOW=0.,GLOSS=0.,ID=0.,ZF=1.,HEAT=.5;vec3 COL=vec3(1.),ZA=vec3(1.),ZB=vec3(1.),ZC=vec3(1.);int ZL=0;
float sat(float x){return clamp(x,0.,1.);}
vec2 plates(vec3 p){ivec3 b=ivec3(floor(p));float t=0.,land=0.,m=0.,m2=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ivec3 i=b+ivec3(x,y,z);vec3 h=h3(i),c=p-vec3(i)-.15-.7*h;float w=exp(-11.*dot(c,c));t+=w;land+=w*(h.x>.52?1.:-1.);m+=w*h.y;m2+=w*h.y*h.y;}land/=t;m/=t;return vec2(land,max(0.,m2/t-m*m)*10.);}
float steps(float s,float n){if(n<1.)return s;float t=s*n*1.35;return (floor(t)+smoothstep(.45,.98,fract(t)))/(n*1.35);}
vec3 bend(vec3 q){return vec3(fbm(q+3.1,2),fbm(q+17.7,2),fbm(q+41.3,2));}
// Seats spread evenly over the ball, like the seeds in a sunflower: for honeycombs, scales and flowers.
vec3 seat(float i,float n){float y=1.-(2.*i+1.)/n,s=sqrt(max(0.,1.-y*y)),a=TAU*fract(i*.61803398875);return vec3(cos(a)*s,y,sin(a)*s);}
// Which biome is this? Heat and rain decide, like on a real planet, and the closest recipe wins.
void zones(vec3 d,float s){
 float T=mix(.5+1.30*fbm(d*1.3+uOff.yzx,2),1.04-1.10*pow(abs(d.y),1.25)+.55*fbm(d*1.7+uOff.yzx,3),uE.x),M=.5+1.50*fbm(d*1.2+uOff.zxy+7.,3),wob=gn(d*10.+uOff);
 T-=.30*smoothstep(.28,.6,s)*uE.x;if(uE.z>0.)M=mix(.14+.6*fbm(d*2.+uOff,2),.70,smoothstep(.15,.03,s));T+=.035*wob;M-=.035*wob;HEAT=T;
 float D[6],lo=9.;for(int i=0;i<uSlots;i++){vec2 e=vec2(T-uSA[i].w,(M-uSB[i].w)*.9);D[i]=dot(e,e)-uPull[i]*.14;lo=min(lo,D[i]);}
 float t=0.,b1=0.,b2=0.;vec3 a=vec3(0.),b=vec3(0.),c=vec3(0.);for(int i=0;i<uSlots;i++){float w=exp(-(D[i]-lo)*90.);t+=w;a+=w*uSA[i].rgb;b+=w*uSB[i].rgb;c+=w*uSC[i].rgb;if(w>b1){b2=b1;b1=w;ID=float(i);ZL=int(uSC[i].w+.5);}else b2=max(b2,w);}
 ZA=a/t;ZB=b/t;ZC=c/t;ZF=smoothstep(.10,.75,1.-b2);}
void biome(int i){ID=float(i);ZA=uSA[i].rgb;ZB=uSB[i].rgb;ZC=uSC[i].rgb;ZL=0;ZF=1.;}
// The sea floor, with coral gardens in the shallows.
void seabed(vec3 d,float s){COL=uPal[2];if(uE.w>0.&&s>-.20){Cell k=cells(d*24.+uOff);float on=smoothstep(.40,.24,k.d1)*step(k.id1.x,uE.w*.8)*smoothstep(-.20,-.10,s);vec3 c=k.id1.y<.34?uPal[6]:k.id1.y<.67?uPal[7]:mix(uPal[6],vec3(1.,.95,.70),.65);COL=mix(COL,c,on*.9);}}
float angle(vec3 d,vec3 a){vec3 u=normalize(cross(a,abs(a.y)>.9?vec3(1.,.02,.1):vec3(.1,1.,.02)));return atan(dot(d,cross(a,u)),dot(d,u));}
`;
const F = {};
// ---------------------------------------------------------------- land and sea, with a different ground for every biome
F.land = `
void look(vec3 d,vec3 q,float vary,inout float s){
 float f=ZF*smoothstep(.015,.09,s);vec3 c=mix(ZA,ZB,smoothstep(.34,.66,vary));
 if(ZL==0){float n=fbm(d*6.3+uOff,2);c=mix(c,ZC,.55*smoothstep(.10,.24,n));s+=.016*n*f;}
 else if(ZL==1){float k=pow(.5+.5*sin((d.y*17.+q.x*2.6+fbm(q*1.6,2)*2.4)*1.9),1.4),big=pow(1.-abs(sin(q.y*2.1+fbm(q*.9,2)*3.)),1.6);c=mix(ZB,ZA,k*.8);c=mix(c,ZC,.30*(1.-big));s+=(.020*k+.11*big*uF.y)*f;}
 else if(ZL==2){float n=uA.w<1.?5.:uA.w;s=mix(s,steps(s,n),.92*f);float y=s*9.+(vary-.5)*.9,i=floor(y),u=smoothstep(.36,.64,y-i);int a=int(mod(i,5.)),b=int(mod(i+1.,5.));vec3 st[5]=vec3[5](ZA,ZB,ZC,mix(ZB,vec3(1.),.45),mix(ZC,vec3(.91,.85,.98),.55));c=mix(st[a],st[b],u);}
 else if(ZL==3){Cell k=cells(d*4.4+uOff.yxz);vec3 cd=normalize(k.c1-uOff.yxz),ax=normalize(cross(cd,normalize(k.id1-.5)));float e=k.d2-k.d1,row=.5+.5*sin(dot(d,ax)*112.+k.id1.x*9.),in_=smoothstep(.02,.07,e);vec3 crop=k.id1.y<.44?ZA:k.id1.y<.80?ZC:mix(ZB,ZA,.35);c=mix(ZB,mix(ZB,crop,smoothstep(.22,.55,row)),in_);s+=.017*row*in_*f;}
 else if(ZL==4){Cell k=cells(d*8.5+uOff.yxz);float e=k.d2-k.d1,rim=smoothstep(.0,.05,e)*smoothstep(.16,.07,e);c=mix(ZB,mix(ZA,vec3(1.),.3*k.id1.x),smoothstep(.02,.12,e));c=mix(c,vec3(1.),rim*.75);s+=(.020*rim-.006)*f;GLOSS=.25*f;}
 else if(ZL==5){Cell k=cells(d*7.2+uOff.yxz+.2*vary);float r=k.d1/(.20+.24*k.id1.y),p=smoothstep(1.,.70,r)*step(.30,k.id1.z)*f;c=mix(c,ZC,.6*smoothstep(1.5,1.,r));s=mix(s,-.05,p);}
 else if(ZL==6){float n=(uA.w<1.?6.:uA.w)*1.35,t=s*n,i=floor(t),r=t-i;s=mix(s,(i+smoothstep(.80,1.,r))/n+.016*smoothstep(.60,.70,r)*(1.-smoothstep(.76,.84,r)),f);Cell k=cells(d*5.+uOff.yxz+i*3.7);float wetf=step(.42,k.id1.x)*smoothstep(.02,.05,k.d2-k.d1);vec3 rice=mix(ZA,ZB,.5+.5*sin(dot(d,normalize(k.id1-.5))*150.));c=mix(rice,ZC,wetf);GLOSS=wetf*f*step(r,.6);c=mix(c,ZB,smoothstep(.58,.66,r));}
 else if(ZL==7){float n=fbm(q*2.2,3);c=mix(ZA,ZB,smoothstep(.02,.34,n));c=mix(c,ZC,.6*smoothstep(-.05,-.35,n));s+=(.030*n+.010*sin(d.y*60.+q.x*9.))*f;}
 else if(ZL==8){Cell k=cells(d*25.+uOff.yxz);float on=smoothstep(.42,.26,k.d1)*step(k.id1.x,.66);vec3 m=k.id1.y<.45?ZC:k.id1.y<.75?ZB:mix(ZC,vec3(1.),.55);c=mix(c,m,on*.9);s+=(.012*fbm(d*7.+uOff,2)+.006*on)*f;}
 else if(ZL==9){float v=abs(fbm(q*2.2+5.,2)),cr=smoothstep(.050,.012,v)*f;c=mix(c,ZC,cr);GLOW=cr;s+=(.05*smoothstep(.0,.2,v)-.02)*f;}
 else if(ZL==10){Cell k=cells(d*15.+uOff.yxz);float b=sqrt(max(0.,1.-k.d1*k.d1*1.5));c=mix(ZA,ZB,sat(b*.75-.25+.5*k.id1.x));c=mix(c,ZC,.6*step(.80,k.id1.y)*b);s+=.034*b*f;}
 else{Cell k=cells(d*6.4+uOff.yxz);float e=k.d2-k.d1;s+=(.12*k.id1.x+.22*dot(d*6.4+uOff.yxz-k.c1,normalize(k.id1-.5))-.02)*f*smoothstep(.0,.12,e);c=mix(ZA,ZB,k.id1.y);c=mix(c,ZC,.75*step(.72,k.id1.z));c=mix(c,vec3(1.),.5*smoothstep(.05,.0,e));GLOSS=.8*f;}
 COL=c;}
void form(vec3 d){
 vec3 q=d*uA.x+uOff,w=bend(q);q+=w*uA.y;float vary=fbm(d*3.1+uOff.zxy,3)*.5+.5;
 float soft=fbm(q,4)*1.15,rid=(1.-abs(fbm(q*1.25+9.,3))*2.4)-.42,s=mix(soft,max(soft,rid*.75+soft*.4),uA.z*.7);
 if(uB.z>0.){vec2 k=plates(d*1.55+uOff.yzx+w*.35);s=s*.62+uB.z*(.17*k.x+.50*smoothstep(.25,1.1,k.y)*(.5+.7*vary));}
 s-=mix(-.95,uB.x,uWater);zones(d,s);
 if(s>0.){float calm=ZL==3||ZL==4||ZL==6||ZL==5?.22:ZL==1?.25:ZL==2?.4:ZL==7?.6:1.;if(uA.w>0.&&ZL!=2&&ZL!=6)s=mix(s,steps(s,uA.w),.75*(calm>.5?1.:0.));
  float w1=1.-abs(fbm(q*3.1+13.,3))*2.2,hill=fbm(q*4.3+31.,2);s+=smoothstep(.02,.16,s)*(.040*(w1-.55)+.040*hill)*calm;s=max(s,.012);look(d,q,vary,s);
  if(uF.x>0.&&uWater>.6){float r=abs(fbm(q*1.1+60.,3)),b=smoothstep(.075,.03,r)*smoothstep(.02,.07,s)*smoothstep(.60,.30,s)*uF.x;s=mix(s,-.04,b);}
  float beach=smoothstep(.066,.034,s)*(ZL==7?.0:ZL==5?.35:ZL==9?.0:1.)*step(-1.,uB.x);COL=mix(COL,uPal[2],beach);
  float pk=smoothstep(.42,.54,s+(vary-.5)*.14)*uF.z;COL=mix(COL,uPal[5],pk);}
 else seabed(d,s);
 if(s<.0)seabed(d,s);
 // Pack ice where the sea is cold.
 if(uE.y>0.&&s<.03){float cold=smoothstep(.20,.06,HEAT)*uE.y;if(cold>0.){Cell k=cells(d*7.5+uOff);float pl=smoothstep(.04,.13,k.d2-k.d1)*step(.25,cold+k.id1.x*.6);s=mix(s,.045+.03*k.id1.y,pl);COL=mix(COL,mix(vec3(.985,.992,1.),vec3(.90,.95,1.),.5*k.id1.z),pl);}}
 S=s;}`;
// ---------------------------------------------------------------- islands in rings
F.atoll = `
void form(vec3 d){
 vec3 q=d*2.+uOff,w=vec3(gn(q),gn(q+17.),gn(q+41.)),p=d*uB.w+uOff+w*.24;Cell k=cells(p);float R=.32+.18*k.id1.y,r=k.d1/R,n=fbm(d*6.+uOff.zxy,3);
 float s=-.30+.12*n;s=mix(s,-.050+.03*n,smoothstep(1.65,1.05,r+.2*n));
 s+=exp(-pow((r-.80+.18*n)/.24,2.))*smoothstep(-.42,.02,gn(d*4.2+uOff.yxz)+.3*n)*(.17+.12*k.id1.z);
 if(k.id1.z>.45)s+=.34*smoothstep(.46,.0,r)*(.85+.7*n);
 zones(d,s);if(s>0.){s+=.03*fbm(d*14.+uOff,2)*smoothstep(.03,.12,s);COL=mix(ZA,ZB,smoothstep(-.12,.16,n));COL=mix(COL,ZC,.6*smoothstep(.20,.36,s));COL=mix(COL,uPal[2],smoothstep(.078,.040,s));}else seabed(d,s);S=s;}`;
// ---------------------------------------------------------------- broken sheets of ice
F.floes = `
void form(vec3 d){
 vec3 q=d*uA.x+uOff,w=bend(q);q+=w*uA.y;vec3 p=d*uB.w+uOff+w*.25;Cell k=cells(p);float e=k.d2-k.d1;zones(normalize(k.c1-uOff),.2);
 float h=.13+.18*k.id1.x+.10*fbm(q*2.4,3)+.045*(1.-abs(fbm(q*4.6+5.,2))*2.6)*(.4+uA.z);Cell j=cells(d*uB.w*3.1+uOff);float cr=smoothstep(.035,.0,j.d2-j.d1)*step(.55,k.id1.z);h-=.05*cr;
 S=mix(-.16,h,smoothstep(.035,.185,e));COL=mix(ZA,ZB,smoothstep(.25,.75,k.id1.y+.5*fbm(q*2.,2)));COL=mix(COL,ZC,.75*smoothstep(.15,.03,S));COL=mix(COL,ZC,.6*cr);COL=mix(COL,vec3(1.),.6*smoothstep(.24,.36,S));GLOSS=.4;}`;
// ---------------------------------------------------------------- long drifts of snow or ash
F.drift = `
void form(vec3 d){
 vec3 q=d*uA.x+uOff;q+=bend(q)*uA.y*.5;float t=dot(d,uAxis)*uC.x+fbm(q*.8,3)*uC.y*1.6,f=fract(t),i=floor(t),amp=clamp(.75+1.1*fbm(q*.9+i*3.7,2),.25,1.25);
 float up=smoothstep(0.,.72,f),lee=smoothstep(.72,.97,f),crest=up*(1.-lee),rip=.5+.5*sin(t*TAU*6.+fbm(q*4.,2)*5.);
 S=.07+.34*crest*amp+.05*fbm(q*3.,3)+.012*rip*up*(1.-lee);zones(d,S);
 COL=mix(ZC,ZA,up);COL=mix(COL,ZB,smoothstep(.66,.80,f)*(1.-smoothstep(.93,1.,f)));COL=mix(COL,mix(ZA,vec3(1.),.6),.7*smoothstep(.60,.70,f)*smoothstep(.76,.70,f));
 if(uC.z>.5){float v=abs(fbm(q*2.3+5.,2)),cr=smoothstep(.045,.010,v)*smoothstep(.55,.25,crest);COL=mix(mix(ZB,ZA,up*.6+.4*rip),ZC,cr);GLOW=cr;}}`;
// ---------------------------------------------------------------- rivers of ice between snowy hills
F.glacier = `
void form(vec3 d){
 vec3 g=d*uA.x+uOff;g+=bend(g)*.30;float a=fbm(g,2),b=fbm(g*1.15+33.,2),hill=fbm(g*1.9+9.,3),r=abs(a),ice=smoothstep(.235,.125,r+.06*hill),line=.5+.5*sin(a*58.+hill*2.);zones(d,.2);
 float slit=smoothstep(.80,.97,sin(b*64.+hill*3.))*smoothstep(-.12,.10,gn(g*2.6+7.))*ice*smoothstep(.215,.12,r),peak=smoothstep(.30,.95,1.-abs(fbm(g*1.5+21.,3))*2.5)*smoothstep(.18,.42,r);
 float snow=.24+.20*hill+.34*peak+.012*sin(hill*46.+a*9.);S=mix(snow,.115+.022*line,ice)-.085*slit;
 vec3 field=mix(ZA,ZB,smoothstep(.10,-.22,hill));field=mix(field,vec3(1.),.75*smoothstep(.35,.9,peak));vec3 flow=mix(mix(ZB,uPal[6],.30),mix(ZA,ZC,.65),line);COL=mix(field,flow,ice);COL=mix(COL,uPal[6],slit*.95);COL=mix(COL,uPal[6],.40*smoothstep(.10,.0,abs(ice-.5))*(1.-slit));GLOSS=.35+.50*ice;}`;
// ---------------------------------------------------------------- polished stone with veins
F.marble = `
void form(vec3 d){
 vec3 q=d*uA.x+uOff,w=bend(q);q+=w*uA.y;float n1=fbm(q+w*1.4,4),a=abs(n1),b=abs(fbm(q*1.7+w*2.+12.,3)),c=abs(fbm(q*3.1+w*1.2+31.,2));
 float vein=max(smoothstep(.060,.010,a),max(.75*smoothstep(.036,.004,b),.45*smoothstep(.022,.002,c))),band=.5+.5*sin(n1*15.+w.x*6.);zones(d,.2);
 COL=mix(ZA,ZB,smoothstep(.15,.85,band));COL=mix(COL,ZC,.55*smoothstep(.12,.0,a)*(1.-vein));COL=mix(COL,uPal[6],vein*uC.z);
 S=max(.02,.17+.035*band+.12*w.y+uC.y*vein);GLOSS=.9;GLOW=vein*uC.w;}`;
// ---------------------------------------------------------------- cut crystals
F.facet = `
void form(vec3 d){
 vec3 q=d*uA.x+uOff,p=d*uB.w+uOff;Cell k=cells(p),j=cells(d*uB.w*2.6+uOff.zxy);float e=k.d2-k.d1,ej=j.d2-j.d1,rough=mix(.35,1.,uA.z);zones(normalize(k.c1-uOff),.2);
 S=.15+.05*j.id1.x*smoothstep(.0,.10,ej)+.32*k.id1.x*rough+.26*dot(p-k.c1,normalize(k.id1-.5))*rough;S=mix(.13+.05*rough,S,smoothstep(.0,.13,e));S=max(S,.03);
 COL=mix(ZA,ZB,sat(k.id1.y*1.1-.05+.25*(j.id1.y-.5)));COL=mix(COL,ZC,.8*step(.76,k.id1.z));float edge=smoothstep(.055,.0,e);COL=mix(COL,uPal[5],edge*.75+.22*smoothstep(.035,.0,ej));GLOSS=1.;GLOW=uC.w*max(edge*.85,.25*smoothstep(.03,.0,ej));}`;
// ---------------------------------------------------------------- deep canyons with painted walls
F.canyon = `
void form(vec3 d){
 vec3 q=d*uA.x+uOff;q+=bend(q)*uA.y;float r=abs(fbm(q*.95,3)),r2=abs(fbm(q*1.9+30.,2)),n=max(4.,uA.w),vary=fbm(d*3.1+uOff.zxy,3)*.5+.5,cut=min(r/.30,.22+r2/.16),k=sat(cut)*n;
 k=(floor(k)+smoothstep(.55,.98,fract(k)))/n;S=mix(-.06,.46,k)+.05*fbm(q*2.3,3)*smoothstep(.4,1.,k);zones(d,.2);
 float y=S*15.+(vary-.5)*1.1,i=floor(y),u=smoothstep(.34,.66,y-i);int a=int(mod(i,5.)),b=int(mod(i+1.,5.));vec3 st[5]=vec3[5](ZA,ZB,ZC,mix(ZB,vec3(1.),.45),mix(ZC,vec3(.93,.84,.95),.5));COL=mix(st[a],st[b],u);
 vec3 top=mix(ZA,ZB,smoothstep(.35,.65,vary));COL=mix(COL,top,smoothstep(.93,1.,k)*.85);COL=mix(COL,uPal[2],smoothstep(.055,.03,S));if(S<0.)seabed(d,S);}`;
// ---------------------------------------------------------------- baked clay tiles, some mended with gold
F.tiles = `
void form(vec3 d){
 vec3 q=d*1.6+uOff,w=.14*vec3(gn(q),gn(q+17.),gn(q+41.)),p=d*uB.w+uOff+w;Cell k=cells(p);float e=k.d2-k.d1;vec3 cd=normalize(k.c1-uOff);zones(cd,.2);
 float top=.19+.13*k.id1.x+.17*dot(p-k.c1,normalize(k.id1-.5))+.012*fbm(d*14.+uOff,2);S=mix(.05,top,smoothstep(.02,.11,e));
 COL=mix(ZA,ZB,smoothstep(.2,.8,k.id1.y+.4*fbm(d*5.+uOff,2)));COL=mix(COL,ZC,.85*step(.78,k.id1.z));
 vec3 ax=normalize(cross(cd,normalize(k.id1.zxy-.5))),bx=cross(ax,cd);vec2 g=vec2(dot(d-cd,ax),dot(d-cd,bx))*uB.w;float r=length(g),th=atan(g.y,g.x);
 if(k.id1.x>.62){float petal=smoothstep(.02,-.02,r-.24*(.55+.45*abs(cos(th*3.))));COL=mix(COL,mix(ZB,vec3(1.),.55),petal*.85);COL=mix(COL,ZC,smoothstep(.07,.05,r));}
 else if(k.id1.x<.24){float ring=smoothstep(.022,.008,abs(r-.20))+smoothstep(.022,.008,abs(r-.11));COL=mix(COL,mix(ZB,vec3(1.),.55),sat(ring)*.85);}
 float gap=1.-smoothstep(.02,.055,e),gold=step(.52,fract(k.id1.y*7.+k.id2.y*7.));COL=mix(COL,mix(ZA*vec3(.80,.74,.84),uPal[6],gold),gap);GLOW=gap*gold*.55;GLOSS=.30+.5*gap*gold;S+=.05*gap*gold;}`;
// ---------------------------------------------------------------- craters, or hot springs with rings of colour
F.crater = `
void form(vec3 d){
 vec3 q=d*uA.x+uOff;float vary=fbm(d*3.1+uOff.zxy,3)*.5+.5,s=.25+.12*fbm(q*1.1,3)+.03*(1.-abs(fbm(q*3.,2))*2.4);zones(d,s);vec3 c=mix(ZA,ZB,smoothstep(.36,.64,vary));float jag=fbm(d*9.+uOff,2);
 vec3 a1=normalize(cross(d,vec3(.3,.9,.1))),b1=cross(a1,d);
 for(int i=0;i<3;i++){float fq=i==0?1.5:i==1?3.0:6.6;vec3 p=d*fq+uOff.zyx+float(i)*7.;Cell k=cells(p);if(k.id1.x<(i==0?.15:.28))continue;float R=.24+.22*k.id1.y,r=k.d1/R*(1.+.16*jag);if(r>2.2)continue;
  float deep=i==0?.36:i==1?.18:.075,bowl=smoothstep(1.02,.48,r),rim=exp(-pow((r-1.06)/.17,2.)),th=atan(dot(p-k.c1,b1),dot(p-k.c1,a1));
  if(uC.z<.5){s+=-deep*bowl+deep*.36*rim+(i==0?.17*smoothstep(.22,.0,r):0.);c=mix(c,mix(ZC,ZC*ZC,.35),.85*bowl);c=mix(c,mix(ZB,vec3(1.),.6),.8*rim);float ray=smoothstep(.55,1.,sin(th*7.+k.id1.z*9.))*smoothstep(2.1,1.1,r)*step(1.1,r);c=mix(c,mix(ZB,vec3(1.),.6),.55*ray);}
  else{float ray=.5+.5*sin(th*9.+k.id1.z*9.+2.*jag);s=mix(s,.13,smoothstep(1.7,1.15,r));s-=.20*smoothstep(.66,.44,r);s+=.02*rim;vec3 ring=mix(vec3(.60,.86,.80),vec3(.99,.92,.62),smoothstep(.60,.78,r));ring=mix(ring,vec3(.99,.76,.58),smoothstep(.80,.98,r));ring=mix(ring,vec3(.94,.66,.60),smoothstep(1.02,1.35,r)*.7);c=mix(c,ring,smoothstep(1.30+.45*ray,.98,r));}}
 S=s;COL=c;if(S<0.&&uC.z<.5)COL=mix(ZC,uPal[2],.4);if(S<0.&&uC.z>.5)COL=vec3(.62,.88,.84);}`;
// ---------------------------------------------------------------- rivers of lava
F.lava = `
void form(vec3 d){
 vec3 q=d*uA.x+uOff;q+=bend(q)*uA.y;float vary=fbm(d*3.1+uOff.zxy,3)*.5+.5,c=abs(fbm(q*.95,3)),c2=abs(fbm(q*1.7+20.,2)),flow=max(smoothstep(.12,.035,c),.8*smoothstep(.055,.012,c2)*smoothstep(.45,.60,vary));
 S=.16+.32*smoothstep(.02,.5,c)+.13*fbm(q*2.6,3)+.05*(1.-abs(fbm(q*4.2+3.,2))*2.4)-.10*flow;if(uA.w>0.)S=mix(S,steps(S,uA.w),.8);S=max(S,.03);zones(d,.2);
 vec3 k=mix(ZA,ZB,smoothstep(.20,.42,S));k=mix(k,ZC,smoothstep(.42,.58,S));COL=mix(k,mix(uPal[1],uPal[0],smoothstep(.055,.0,c)),flow);GLOW=flow*.95;}`;
// ---------------------------------------------------------------- stone columns with lava between
F.columns = `
void form(vec3 d){
 vec3 p=d*uB.w+uOff;Cell k=cells(p);float e=k.d2-k.d1;vec3 cd=normalize(k.c1-uOff);float t=sat(fbm(cd*1.7+uOff.yxz,3)*1.25+.50+(k.id1.x-.5)*.16),h=floor(t*9.)/9.;zones(cd,.2);
 S=mix(-.14,-.09+.66*h,smoothstep(.02,.09,e));COL=mix(ZA,ZB,k.id1.y);COL=mix(COL,ZC,.7*step(.80,k.id1.z));COL=mix(COL,mix(COL,vec3(1.),.45),smoothstep(.20,.10,e)*smoothstep(.05,.09,e));Cell j=cells(d*22.+uOff);COL=mix(COL,ZB,.35*smoothstep(.4,.2,j.d1));S+=.010*smoothstep(.4,.1,j.d1);GLOSS=.2;}`;
// ---------------------------------------------------------------- gas giants: bands, stripes and spirals
F.gas = `
void form(vec3 d){
 float y=dot(d,uAxis);vec3 z=(d+uAxis*y*1.1)*1.5+uOff,c1=vec3(fbm(z*1.7+7.,3),fbm(z*1.7+23.,3)*.5,fbm(z*1.7+51.,3));
 float t=(y*.5+.5)*uC.x+fbm(z+c1*.8,4)*uC.y*mix(.25,1.,uWater);if(uC.z>.5)t+=angle(d,uAxis)/TAU*6.*floor(uC.z*.5+.6)+y*uC.w;
 float fine=fbm(d*3.+uAxis*y*14.+uOff+c1,3);t+=.16*fine;float eye=0.,mid=0.,calm=0.;
 for(int n=0;n<int(uF.w);n++){float a=float(n)*2.2+uOff.y,la=(n==0?.34:n==1?-.42:n==2?.05:n==3?.72:-.75)*sign(uOff.x);vec3 e=normalize(vec3(sin(a+.6)*cos(la),sin(la),cos(a+.6)*cos(la)));float z0=n==0?.40:.22;vec3 g=(d-e)*vec3(1.,1.8,1.)/z0;float r=length(g);
  if(dot(d,e)>0.&&r<1.1){float w=atan(g.y,dot(g,normalize(cross(vec3(0,1,0),e))));mid=max(mid,step(r,.95));eye=max(eye,smoothstep(1.08,.80,r)*(.55+.45*sin(w*2.+r*10.))*uLife);}}
 float wide=uC.z<-.5?.07:.28,i=floor(t),u=smoothstep(.5-wide,.5+wide,t-i);COL=mix(uPal[int(mod(i,6.))],uPal[int(mod(i+1.,6.))],u);COL=mix(COL,mix(COL,vec3(1.),.35),smoothstep(.05,.30,fine)*.6);COL=mix(COL,uPal[6],eye*.8);
 if(uC.z>.5){float r=acos(clamp(abs(y),0.,1.))+.10*fine,wall=exp(-pow((r-.33)/.060,2.));calm=smoothstep(.33,.22,r);mid=step(r,.36);COL=mix(COL,mix(uPal[0],uPal[1],smoothstep(.0,.24,r)),calm);COL=mix(COL,uPal[6],wall*.80);eye=1.1*wall-1.5*calm;}
 COL=mix(uPal[3],COL,uWater);
 S=(.50+.20*sin(t*TAU)*(1.-calm)+.05*fine+.16*eye)*uWater;GLOSS=.55;ID=uC.z>.5||uF.w>4.5?(mid>.5?2.:floor(mod(i,2.))):floor(mod(i,3.));}`;
// ---------------------------------------------------------------- soft round puffs
F.puff = `
void form(vec3 d){
 vec3 p=d*uB.w+uOff;p+=.35*vec3(gn(p*.6),gn(p*.6+9.),gn(p*.6+21.));Cell k=cells(p),j=cells(p*2.15+5.),m=cells(p*4.4+11.);float b=sqrt(max(0.,1.-k.d1*k.d1*1.25)),b2=sqrt(max(0.,1.-j.d1*j.d1*1.3)),b3=sqrt(max(0.,1.-m.d1*m.d1*1.3));
 S=max(.02,.50*b*(.62+.60*k.id1.x)+.17*b2+.07*b3-.16);zones(d,.2);float t=smoothstep(.40,.96,b*.62+b2*.28+b3*.14);COL=mix(ZB,ZA,t);COL=mix(COL,ZC,.6*step(.70,k.id1.z)*t);}`;
// ---------------------------------------------------------------- a broken planet with a glowing heart
F.shatter = `
void form(vec3 d){
 vec3 q=d*uA.x+uOff,w=vec3(gn(q),gn(q+17.),gn(q+41.)),p=d*uB.w+uOff+w*.16;Cell k=cells(p);float e=k.d2-k.d1,n=fbm(q*2.,3);zones(normalize(k.c1-uOff),.2);
 float top=.32+.46*k.id1.x+.09*fbm(q*2.2,3)+.30*dot(p-k.c1,normalize(k.id1-.5)),lip=smoothstep(.055,.13,e);S=max(.02,mix(.02,top,lip));
 vec3 g=mix(ZA,ZB,smoothstep(-.12,.16,n));float y=S*16.+n*2.;vec3 wall=mix(ZC,mix(ZC,vec3(1.),.45),smoothstep(-.3,.3,sin(y*2.)));COL=mix(wall,g,smoothstep(.125,.165,e));
 float core=1.-smoothstep(.04,.095,e);COL=mix(COL,mix(uPal[0],uPal[1],smoothstep(.05,.0,e)),core);GLOW=core;}`;
// ---------------------------------------------------------------- giant spotted caps
F.caps = `
void form(vec3 d){
 vec3 q=d*uA.x+uOff;float vary=fbm(d*3.1+uOff.zxy,3)*.5+.5,s=.08+.06*fbm(q*1.4,3);zones(d,s);Cell j=cells(d*15.+uOff);float mb=sqrt(max(0.,1.-j.d1*j.d1*1.5));s+=.026*mb;COL=mix(ZA,ZB,sat(mb*.6-.1+.6*vary));COL=mix(COL,ZC,.6*step(.82,j.id1.y)*mb);
 vec3 p=d*uB.w+uOff.zxy;Cell k=cells(p);float b=min(1.-k.d1/(.38+.22*k.id1.y),(k.d2-k.d1)*2.);
 if(b>0.){float dome=sqrt(sat(b*1.5)),up=smoothstep(.0,.09,b);vec3 cap=uPal[int(k.id1.z*3.99)];Cell t=cells(d*8.6+uOff.yxz);float spot=smoothstep(.44,.36,t.d1/(.75+.5*t.id1.y))*step(.24,t.id1.x)*smoothstep(.10,.20,b);
  s=mix(s,.20+.50*dome,up)+.020*spot;vec3 c=mix(mix(cap,vec3(1.),.10*dome),uPal[4],spot);c=mix(c,uPal[4],.75*smoothstep(.085,.045,b));COL=mix(COL,c,smoothstep(.0,.03,b));GLOSS=.45*up;}S=s;}`;
// ---------------------------------------------------------------- winding coral
F.maze = `
void form(vec3 d){
 vec3 q=d*uA.x+uOff;float m=sin(fbm(q*1.30,2)*20.+2.*gn(q*2.)),up=smoothstep(-.30,.42,m);zones(d,.2);Cell k=cells(d*32.+uOff);float dt=smoothstep(.40,.22,k.d1);
 S=.07+.32*up+.05*fbm(q*2.,2)+.014*dt*up;COL=mix(ZA,ZB,smoothstep(-.14,.12,m));COL=mix(COL,ZC,.80*dt*smoothstep(.1,.6,m));COL=mix(COL,mix(ZA,ZB,.35),.6*dt*(1.-up)*step(.6,k.id1.x));}`;
// ---------------------------------------------------------------- honeycomb with real honey
F.hex = `
void form(vec3 d){
 float n=uC.x,sp=sqrt(4.*PI/n),a=9.,b=9.,ia=0.,mid=(1.-d.y)*n*.5-.5,hw=sp*1.35*n*.5+1.;for(int j=0;j<100;j++){float i=floor(mid-hw)+float(j);if(i>mid+hw)break;if(i<0.||i>=n)continue;float r=distance(seat(i,n),d);if(r<a){b=a;a=r;ia=i;}else b=min(b,r);}
 float e=(b-a)/sp;vec3 id=h3(ivec3(int(ia),5,9)),c=seat(ia,n);zones(c,.2);float wall=1.-smoothstep(.11,.20,e),dome=sqrt(max(0.,1.-pow(a/sp*1.7,2.))),tex=fbm(d*16.+uOff,2);
 if(id.x<.50){S=-.12;COL=uPal[2];}else if(id.x<.80){S=.15+.09*dome+.010*tex;COL=mix(ZA,ZC,.5*dome+.8*max(tex,0.));GLOSS=.35;}else{S=.045;COL=ZB*vec3(.95,.90,.90);}
 S=mix(S,.25+.05*id.y,wall);COL=mix(COL,mix(ZC,ZA,.35),smoothstep(.0,.6,wall));}`;
// ---------------------------------------------------------------- a quilt with stitches
F.quilt = `
void form(vec3 d){
 vec3 q=d*1.6+uOff,w=.10*vec3(gn(q),gn(q+17.),gn(q+41.)),p=d*uB.w+uOff+w;Cell k=cells(p);float e=k.d2-k.d1;vec3 cd=normalize(k.c1-uOff);zones(cd,.2);
 vec3 ax=normalize(cross(cd,normalize(k.id1-.5))),bx=cross(ax,cd);float u=dot(d,ax),t=dot(d,bx),pat=0.,kind=fract(k.id1.z*5.3+k.id1.x);vec3 base=uPal[int(k.id1.x*5.99)],alt=mix(base,vec3(1.),.64);
 if(kind<.24)pat=smoothstep(-.15,.15,sin(u*82.));
 else if(kind<.46){vec2 g=vec2(u,t)*10.;g.x+=.5*mod(floor(g.y),2.);g=fract(g)-.5;pat=smoothstep(.27,.21,length(g));}
 else if(kind<.66)pat=.5*smoothstep(-.2,.2,sin(u*56.))+.5*smoothstep(-.2,.2,sin(t*56.));
 else if(kind<.84){vec2 g=vec2(u,t)*6.5;g.x+=.5*mod(floor(g.y),2.);g=fract(g)-.5;float th=atan(g.y,g.x);pat=smoothstep(.03,-.02,length(g)-.34*(.55+.45*abs(cos(th*2.5))));}
 COL=mix(base,alt,pat);if(kind>=.66&&kind<.84){vec2 g=vec2(u,t)*6.5;g.x+=.5*mod(floor(g.y),2.);g=fract(g)-.5;COL=mix(COL,uPal[int(mod(k.id1.x*5.99+2.,6.))],smoothstep(.11,.07,length(g)));}
 S=.07+.27*pow(smoothstep(.0,.46,e),.6)*(.8+.4*k.id1.y);COL=mix(COL,uPal[6],.85*(1.-smoothstep(.015,.05,e)));
 vec3 tn=normalize(cross(d,k.c2-k.c1));float st=smoothstep(.026,.012,abs(e-.13))*smoothstep(-.15,.2,sin(dot(p-k.c1,tn)*46.));COL=mix(COL,uPal[7],st);S+=.022*st-.012*smoothstep(.03,.012,abs(e-.13))*(1.-st);}`;
// ---------------------------------------------------------------- a ball of yarn
F.yarn = `
void form(vec3 d){
 float top=-1.;zones(d,.2);
 for(int i=0;i<9;i++){vec3 h=h3(ivec3(i,31,7)),g=h3(ivec3(i,47,3)),a=normalize(h-.5);float t=dot(d,a)-(i==0?0.:(g.x-.5)*.7),wd=i==0?2.:.17+.22*g.y,ed=smoothstep(wd,wd-.035,abs(t));if(ed<=0.)continue;
  float x=t*uC.x,f=fract(x)-.5,row=floor(x),round_=sqrt(max(0.,1.-f*f*4.)),ph=angle(d,a),fib=.5+.5*sin(ph*52.+f*6.+row*2.1),hh=(.07+.040*float(i)+.13*round_+.016*fib*round_)*ed;
  if(hh>top){top=hh;S=hh;vec3 c=uPal[int(mod(float(i)+floor(g.z*6.),6.))];COL=mix(c*vec3(.90,.86,.94),mix(c,vec3(1.),.32),sat(round_*.75+.30*fib*round_));}}S=max(S,.02);}`;
// ---------------------------------------------------------------- a layer cake with dripping icing
F.cake = `
void form(vec3 d){
 float y=dot(d,uAxis),ph=angle(d,uAxis),x=(ph/TAU+.5)*17.,i=mod(floor(x),17.),f=fract(x)-.5;vec3 h=h3(ivec3(int(i),3,8));
 float len=.08+.50*h.x*h.x+.10*h.y,lip=.36-len*pow(smoothstep(.50,.14,abs(f)),.55)-.03*gn(d*3.+uOff),over=y-lip;
 if(over>0.){biome(0);float rose=sin(length(d-uAxis)*34.+angle(d,uAxis)*3.);S=.16+.17*smoothstep(.0,.09,over)+.035*smoothstep(.72,.90,y)*rose+.02*fbm(d*3.+uOff,2);COL=mix(ZA,ZB,smoothstep(-.4,.8,fbm(d*3.+uOff,2)*2.)+.3*smoothstep(.0,.05,over));COL=mix(COL,ZC,.45*smoothstep(.72,.90,y)*smoothstep(.0,.8,rose));GLOSS=1.;}
 else{float t=(y+1.06)*3.3+.05*gn(d*5.+uOff),k=fract(t),cr=smoothstep(.60,.67,k)*smoothstep(1.,.93,k);Cell c=cells(d*18.+uOff);float hole=smoothstep(.34,.16,c.d1)*step(.42,c.id1.x)*(1.-cr);if(cr>.5)biome(2);else biome(1);
  vec3 sp=mix(uSA[1].rgb,uSB[1].rgb,.8*hole+.35*c.id1.y);S=.13-.035*hole+.085*cr+.02*cr*sin(ph*40.)-.05*smoothstep(-.05,.0,over)*0.;COL=mix(sp,uSA[2].rgb,cr);if(mod(floor(t),2.)>.5)COL=mix(COL,mix(uSA[0].rgb,vec3(1.),.25),cr*.85);GLOSS=.35*cr;}}`;
// ---------------------------------------------------------------- dragon scales
F.scales = `
void form(vec3 d){
 float n=uC.x,sp=sqrt(4.*PI/n),mid=(1.-d.y)*n*.5-.5,hw=sp*1.05*n*.5+1.,best=-9.,ib=0.,rb=0.,tb=0.;for(int j=0;j<100;j++){float i=floor(mid-hw)+float(j);if(i>mid+hw)break;if(i<0.||i>=n)continue;vec3 c=seat(i,n);float r=distance(c,d)/sp;if(r<.90&&c.y>best){best=c.y;ib=i;rb=r;tb=(c.y-d.y)/sp;}}
 vec3 id=h3(ivec3(int(ib),5,9)),c=seat(ib,n),e=normalize(cross(vec3(0.,1.,.001),c));zones(c,.2);float x=dot(d-c,e)/sp,t=sat(tb*.6+.5);
 S=.09+.20*t+.05*id.x+.035*smoothstep(.22,.0,abs(x))*t;COL=mix(ZA,ZB,sat(t*.9+.25*(id.y-.5)));COL=mix(COL,ZC,.85*smoothstep(.74,.86,rb));COL=mix(COL,ZC,.45*smoothstep(.05,.02,abs(x))*smoothstep(.2,.6,t));COL=mix(COL,mix(ZB,vec3(1.),.35),.7*step(.88,id.z));GLOSS=.8;}`;
// ---------------------------------------------------------------- giant flowers
F.flowers = `
void form(vec3 d){
 float n=uC.x,sp=sqrt(4.*PI/n),mid=(1.-d.y)*n*.5-.5,hw=sp*.75*n*.5+1.;vec3 q=d*uA.x+uOff;zones(d,.1);Cell m=cells(d*15.+uOff);float mb=sqrt(max(0.,1.-m.d1*m.d1*1.5));S=.05+.035*mb+.05*fbm(q*1.5,2);COL=mix(ZA,ZB,sat(mb*.8-.1+.3*m.id1.x));COL=mix(COL,ZC,.5*step(.7,m.id1.y));
 for(int j=0;j<80;j++){float i=floor(mid-hw)+float(j);if(i>mid+hw)break;if(i<0.||i>=n)continue;vec3 c=seat(i,n),e=d-c;float r=length(e)/sp;if(r>.56)continue;vec3 id=h3(ivec3(int(i),5,9)),a=normalize(cross(c,vec3(.02,1.,.01))),b=cross(c,a);
  float th=atan(dot(e,b),dot(e,a))+id.x*6.28,pn=5.+floor(id.y*3.99),lobe=abs(cos(th*pn*.5)),R=.54*(.42+.58*pow(lobe,.50))*(.70+.45*id.z),k=r/R;if(k<1.){vec3 p=uPal[int(id.x*4.99)];float back=smoothstep(.0,1.,k);
   S=.13+.24*pow(back,.8)*(.55+.45*lobe)+.05*id.y;COL=mix(mix(p,vec3(1.),.62),p,smoothstep(.12,.75,k));COL=mix(COL,mix(p,vec3(1.),.35),.7*smoothstep(.24,.05,abs(lobe-1.)));float eye=smoothstep(.155,.135,r);COL=mix(COL,uPal[5],eye);S=mix(S,.30+.05*sqrt(max(0.,1.-pow(r/.155,2.))),eye);COL*=mix(vec3(.93,.90,.95),vec3(1.),smoothstep(1.,.90,k));}}}`;
// ---------------------------------------------------------------- shiny bubbles
F.bubbles = `
void form(vec3 d){
 vec3 q=d*uA.x+uOff,w=bend(q)*.2;float n=fbm(d*5.+uOff,3);S=.07+.06*fbm(q*1.6,3);zones(d,.1);COL=mix(ZA,mix(ZA,ZB,.4),smoothstep(-.1,.2,n));
 for(int i=0;i<2;i++){Cell k=cells(d*uB.w*(i==0?2.7:1.)+uOff+w+float(i)*5.);float b=min(1.-k.d1/((i==0?.26:.34)+.24*k.id1.z),(k.d2-k.d1)*2.2);if(b>0.&&k.id1.x>(i==0?.35:.12)){float up=smoothstep(.0,.13,b),dome=sqrt(sat(b*1.5));S=mix(S,(i==0?.09:.13)+(i==0?.22:.48)*dome,up);vec3 c=k.id1.y<.50?ZB:k.id1.y<.74?ZC:mix(ZB,uSB[int(k.id1.z*float(uSlots)*.99)].rgb,.8);COL=mix(COL,mix(c,mix(c,vec3(1.),.62),smoothstep(.30,1.,dome)),smoothstep(.0,.05,b));}}GLOSS=1.;}`;
// ---------------------------------------------------------------- seashell ribs
F.ribs = `
void form(vec3 d){
 float y=dot(d,uAxis),ph=angle(d,uAxis),r=sqrt(max(0.,1.-y*y)),c=.5+.5*cos(ph*uC.x+uC.y*y*5.),rib=pow(c,.62),fade=smoothstep(.04,.42,r);zones(d,.2);float n=fbm(d*3.+uOff,2);
 S=.08+.34*rib*fade+.016*sin(y*95.+rib*3.)*fade+.10*smoothstep(.30,.0,r);float bd=fract(y*uC.z*.5+.20*rib*fade+.10*n),on=smoothstep(.26,.34,bd)*smoothstep(.74,.66,bd);
 COL=mix(ZA,ZB,on);COL=mix(COL,ZC,.60*smoothstep(.70,1.,c)*fade);COL=mix(COL,ZB,.6*smoothstep(.25,.0,c)*fade);COL=mix(COL,ZC,smoothstep(.22,.12,r));GLOSS=.6;}`;
// ---------------------------------------------------------------- mother of pearl
F.pearl = `
void form(vec3 d){
 vec3 q=d*uA.x*.6+uOff;q+=bend(q)*1.3;float f=fbm(q,3),t=f*4.+d.y*1.5;zones(d,.2);COL=mix(uPal[0],uPal[1],smoothstep(-.2,.9,sin(t*2.1)));COL=mix(COL,uPal[2],.75*smoothstep(.1,.95,sin(t*2.1+2.1)));COL=mix(COL,uPal[3],.75*smoothstep(.1,.95,sin(t*2.1+4.2)));
 float ridge=.5+.5*sin(t*13.);S=.15+.030*ridge+.09*f;COL=mix(COL,vec3(1.),.25*ridge);Cell k=cells(d*4.6+uOff);float b=1.-k.d1/(.16+.16*k.id1.y);if(b>0.&&k.id1.x>.55){S=mix(S,.20+.34*sqrt(sat(b*1.4)),smoothstep(.0,.12,b));COL=mix(COL,mix(vec3(.995,.985,.98),uPal[int(k.id1.z*3.99)],.35),smoothstep(.0,.08,b));}GLOSS=1.;}`;
// ---------------------------------------------------------------- a whole galaxy
F.galaxy = `
void form(vec3 d){
 vec3 ax=normalize(vec3(.35,.80,.48)),q=d*2.2+uOff;float y=dot(d,ax),rr=acos(clamp(abs(y),-1.,1.)),ph=angle(d,ax),n=fbm(q+bend(q)*.8,4),n2=fbm(q*1.9+30.,3),arm=.5+.5*cos(ph*uC.x-sign(y)*rr*uC.y*1.5+n*4.);zones(d,.2);
 float cl=smoothstep(.30,.95,arm*(.75+1.1*n+.25));COL=mix(uPal[0],uPal[1],cl);COL=mix(COL,uPal[2],.85*smoothstep(.35,.95,cl*(.75+1.6*n2)));COL=mix(COL,uPal[3],.70*smoothstep(.22,.42,n2)*(.35+.65*cl));float core=smoothstep(.62,.0,rr);COL=mix(COL,uPal[4],core*.9);GLOW=max(.55*cl,core);
 Cell k=cells(d*24.+uOff),j=cells(d*9.+uOff);float st=smoothstep(.09+.16*k.id1.y*k.id1.y,.02,k.d1)*step(.30,k.id1.z),big=smoothstep(.10,.03,j.d1)*step(.45,j.id1.x);st=max(st,big);COL=mix(COL,mix(vec3(1.),uPal[4],k.id1.x*.5),st);GLOW=max(GLOW,st);S=.12+.14*cl+.08*n2+.03*core;}`;
// ---------------------------------------------------------------- a rough stone, split open on crystals
F.geode = `
void form(vec3 d){
 float m=9.,n=fbm(d*3.+uOff,3);float turn=atan(uAxis.z,uAxis.x);for(int i=0;i<4;i++){vec3 h=h3(ivec3(i,9,4));float g=turn+float(i)*2.0944+(h.x-.5)*.7;vec3 a=i==3?normalize(vec3(h.x-.5,h.y>.5?1.4:-1.4,h.z-.5)):normalize(vec3(cos(g),(h.y-.5)*1.1,sin(g)));m=min(m,acos(clamp(dot(d,a),-1.,1.))/(i==0?.74:i==1?.58:i==2?.66:.50)+.18*n);}
 Cell j=cells(d*9.+uOff);float bump=sqrt(max(0.,1.-j.d1*j.d1*1.4));
 if(m>1.){biome(0);S=.50+.07*bump+.12*fbm(d*2.+uOff,3);COL=mix(ZA,ZB,sat(bump*.8-.1+.3*j.id1.x));COL=mix(COL,ZC,.6*step(.75,j.id1.y));COL=mix(COL,uPal[0],smoothstep(1.06,1.,m));}
 else if(m>.62){biome(1);float t=(m-.62)/.38;S=mix(.17,.48,t*t);float b=t*6.;int i=int(b);COL=mix(uPal[i%6],uPal[(i+1)%6],smoothstep(.70,.95,fract(b)));S+=.012*sin(b*TAU);GLOSS=1.;}
 else{biome(1);vec3 p=d*uB.w+uOff;Cell k=cells(p);float e=k.d2-k.d1;S=max(.03,.07+.16*k.id1.x+.22*dot(p-k.c1,normalize(k.id1-.5)))*smoothstep(-.02,.10,e)+.04;COL=mix(ZA,ZB,k.id1.y);COL=mix(COL,ZC,.8*step(.72,k.id1.z));COL=mix(COL,uPal[6],.7*smoothstep(.05,.0,e));GLOSS=1.;GLOW=.18;}}`;

const TAIL = `
vec3 rockAt(float s){return mix(mix(uRock[0],uRock[1],smoothstep(.05,.20,s)),uRock[2],smoothstep(.18,.34,s));}
float shade(vec3 d){float a=0.;for(int i=0;i<uCount;i++){float r=distance(d,uPuff[i].xyz)/uPuff[i].w;a=max(a,smoothstep(1.15,.45,r));}return a;}
void main(){vec3 d=normalize(uFace*vec3(v,1.));form(d);
 // Worlds without land and sea spread over the bare rock in patches.
 if(uSpread>.5&&uWater<1.){float on=smoothstep(-.12,.02,uWater*1.15-.52-fbm(d*1.6+uOff,3)*.8);S=mix(.10+.06*fbm(d*3.+uOff,3),S,on);GLOW*=on;GLOSS*=on;COL=mix(rockAt(S),COL,on);}
 // Young planets are round and full of craters.
 if(uSpread>-.5&&uWater<1.){Cell k=cells(d*2.3+uOff.zyx);float r=k.d1/(.20+.22*k.id1.y),bowl=r<1.35?(-.075*smoothstep(1.,.45,r)+.045*smoothstep(.30,.0,abs(r-1.05))):0.;S+=bowl*(1.-uWater);if(uWater<.02)S=.16+.10*fbm(d*2.+uOff,3)+bowl;if(uSpread>.5&&uWater<.02)COL=rockAt(S);}
 // What probes changed: a volcano, an island or a lake.
 for(int i=0;i<uMarks;i++){vec3 g=d-uMark[i].xyz;float r=length(g)/uMark[i].w,k=uMarkK[i].y;if(r>1.5)continue;float w=r+.16*fbm(d*9.+uOff,2),t=atan(dot(g,vec3(.8,.1,.6)),dot(g,vec3(-.6,.2,.8)));
  if(uMarkK[i].x<1.5){float cone=.10+1.02*pow(clamp(1.-r,0.,1.),1.12)+.03*sin(t*7.)*smoothstep(0.,.3,r);cone-=.42*smoothstep(.27,.12,r);float on=smoothstep(1.05,.80,r)*k;S=mix(S,max(cone,S*smoothstep(.5,1.,r)),on);
   COL=mix(COL,mix(vec3(.84,.76,.84),vec3(.95,.87,.90),smoothstep(.8,.2,r)),smoothstep(.92,.55,r)*k*.9);float run=smoothstep(.55,.95,sin(t*3.+r*5.+float(i)))*smoothstep(.72,.30,r),hot=max(smoothstep(.24,.15,r),run*.85)*k;COL=mix(COL,mix(vec3(1.,.70,.58),vec3(1.,.93,.70),smoothstep(.22,.05,r)+run*.35),hot);GLOW=mix(GLOW*(1.-smoothstep(1.,.7,r)*k),1.,hot);GLOSS*=1.-on;}
  else if(uMarkK[i].x<2.5){float h=mix(-.30,.17,smoothstep(1.05,.34,w))+.10*smoothstep(.5,.0,w),n=mix(-.45,h,k);if(n>S){S=n;COL=mix(uPal[2],uSA[0].rgb,smoothstep(.05,.11,S));GLOW=0.;GLOSS=0.;}}
  else{float on=smoothstep(1.12,.86,w)*k;S=mix(S,mix(min(S,.09),-.17,smoothstep(.92,.55,w)),on);COL=mix(COL,uPal[2],on*.8);GLOW*=1.-on;}}
 o=vec4(clamp(S*.5+.5,0.,1.),GLOSS,(ID+.5)/8.,shade(d));o1=vec4(COL,GLOW);}`;
// The second step reads the heights back and works out which way every spot faces, and how sheltered it is.
const SLOPES = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform samplerCube uMap;uniform mat3 uFace;uniform float uRelief,uStep;
float h(vec3 d){return max(textureLod(uMap,d,0.).r*2.-1.,0.);}
void main(){vec3 d=normalize(uFace*vec3(v,1.)),a=normalize(abs(d.y)<.9?cross(d,vec3(0,1,0)):cross(d,vec3(1,0,0))),b=cross(d,a);float e=uStep;
 vec3 n=normalize(d-(a*(h(d+a*e)-h(d-a*e))+b*(h(d+b*e)-h(d-b*e)))/(2.*e)*uRelief);float c=h(d),s=0.;for(int i=0;i<8;i++){float t=float(i)*.7854;vec3 g=a*cos(t)+b*sin(t);s+=max(0.,h(d+g*.030)-c)+.6*max(0.,h(d+g*.075)-c);}
 o=vec4(n*.5+.5,clamp(s*uRelief*1.35,0.,1.));}`;
return { NOISE, source: (form) => HEAD + F[form] + TAIL, SLOPES, list: Object.keys(F) };
})();
