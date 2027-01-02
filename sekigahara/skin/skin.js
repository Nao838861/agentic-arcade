// a3ed50f. Infantry and cavalry share one VAT and one instance buffer. No CPU pose copies, no replacement proxy meshes.
// The caller supplies fn skinPose(id:u32,prior:bool)->FootPose and the clip matrices.
(function(){
"use strict";
const wgsl=`
struct FootPose { root:vec4f,p1:vec4f,p2:vec4f }
struct FootJoint { q:vec4f,t:vec4f }
struct FootClock {
 clock:vec4f, factors:vec4f, sizes:array<vec4f,3>, extra:vec4f, priorEyeTime:vec4f, hito:vec4f
}
@group(1) @binding(0) var<storage,read> ftUnit:array<vec4f>;
@group(1) @binding(1) var<storage,read> ftClip:array<FootJoint>;
@group(1) @binding(2) var<storage,read> ftMeta:array<vec4f>;
@group(1) @binding(3) var<uniform> ftEnv:FootClock;
@group(1) @binding(4) var ftCrestTex:texture_2d<f32>;
@group(1) @binding(5) var ftGrainTex:texture_2d<f32>;
@group(1) @binding(6) var ftClothSampler:sampler;
@group(1) @binding(7) var ftMonSampler:sampler;
@group(1) @binding(8) var ftPortrait:texture_2d<f32>;
@group(1) @binding(9) var ftPortraitSampler:sampler;
fn atCrest(q:vec2f,grid:vec2f,index:f32,dx:vec2f,dy:vec2f)->f32{
 if(any(q<=vec2f(.02))||any(q>=vec2f(.98))){return 0.;}
 let row=floor(index/grid.x);
 let t=(vec2f(index-row*grid.x,row)+vec2f(q.x,1.-q.y))/grid;
 return textureSampleGrad(ftCrestTex,ftMonSampler,vec2f(t.x,1.-t.y),dx/grid,dy/grid).r;
}
struct FootIn {
 @location(0) pos:vec3f,@location(1) norm:vec3f,@location(2) col:vec3f,
 @location(3) bn:vec3f,@location(4) a0:vec4f,@location(5) uv:vec2f,
}
struct FootVertex {
 world:vec3f, prev:vec3f, base:vec3f, n:vec3f, ex:f32, rough:f32, metal:f32, valid:bool, trans:f32, crest:vec4f, flagSeed:vec2f,
}
fn ftYaw(p:vec3f,a:f32)->vec3f {
 let c=cos(a);let s=sin(a);return vec3f(c*p.x+s*p.z,p.y,c*p.z-s*p.x);
}
fn ftRotate(q:vec4f,v:vec3f)->vec3f{
 let t=2.*cross(q.xyz,v);return v+q.w*t+cross(q.xyz,t);
}
fn ftHash(n:f32)->f32{return fract(sin(n)*43758.5453);}
fn ftRead(which:u32,b:u32,ph:f32,lod:u32)->FootJoint{
 let c=ftMeta[which];let f=select(clamp(ph,0.,1.),fract(ph),c.w>.5)*c.y;
 let idx=min(u32(f),u32(c.y)-1u);let r=u32(c.x)+idx;let w=f-f32(idx);
 let a=ftClip[r*36u+b];
 if(lod>=3u){return a;}
 let h=ftClip[(r+1u)*36u+b];
 return FootJoint(mix(a.q,h.q,w),mix(a.t,h.t,w));
}
`;
const life=`fn ftMix(h:FootJoint,m:FootJoint,k:f32,b:u32)->FootJoint{
 if(b>=15u&&b<=17u&&abs(h.t.y-m.t.y)>5.){if(k>.5){return m;}return h;}
 return FootJoint(mix(h.q,select(m.q,-m.q,dot(h.q,m.q)<0.),k),mix(h.t,m.t,k));
}

fn ftProd(a:vec4f,b:vec4f)->vec4f{return vec4f(a.w*b.xyz+b.w*a.xyz+cross(a.xyz,b.xyz),a.w*b.w-dot(a.xyz,b.xyz));}
// Two private rows precede the rest offsets. The original IDs still drive FX.
fn ftSeated274(c:f32)->u32{
 if(c==40.25){return u32(ftEnv.factors.z)-2u;}
 if(c==41.25){return u32(ftEnv.factors.z)-1u;}
 return 34u+u32(c+.5);
}
fn ftLiving(p:FootPose,h:FootJoint,b:u32,now:f32,sd:f32)->FootJoint{
 if(b<1u||(b>8u&&b<15u)||b>17u){return h;}
 let s1=p.p1;let s2=p.p2;let w=s2.z;let idx=u32(s2.w);let ride=idx==6u;
 var o=vec3f(0,select(.86,1.7,ride),0);
 if(w>.5){
  let c=ftMeta[ftSeated274(s2.x)];let f=s2.y/c.z;
  let z=u32(select(clamp(f,0.,1.),fract(f),c.w>.5)*c.y);
  o=ftClip[(u32(c.x)+min(z,u32(c.y)-1u))*36u].t.xyz;
 }
 let up=select(smoothstep(.42,.72,o.y),.6,ride);o+=vec3f(0,.10,0);
 let s=sd*61.;let f=.7+.5*fract(sd*7.1);let tired=fract(sd*13.7);
 let fight=select(0.,1.,w>.5||idx>6u);let fine=w>.5&&(idx==1u||idx==2u);
 ${new URLSearchParams(globalThis.location?.search).get("idle211")==="0"?"let br=sin(now*select":"let free211=select(1.,max(smoothstep(.08,.45,s1.z),smoothstep(0.,.22,w)),idx<6u);\n let sway211=.135+.865*free211;\n let br=(.45+.55*free211)*sin(now*select"}(1.7+.8*tired,3.2+1.8*tired,fight>.5)+s);
 let k=up*select(1.,.35,fine);
 let n1=sin(now*f+s)+.5*sin(now*f*2.3+s*1.7);
 let n2=sin(now*f*.83+s*2.1)+.5*sin(now*f*1.9+s*.6);
 let n3=sin(now*f*1.17+s*3.3)+.5*sin(now*f*2.7+s*1.1);
 let st=(tired-.35)*.17*select(1.,.5,ride);
 let ln=fract(s2.w)-.5;
 var e=vec3f((st+br*(.012+.018*fight*tired)+${new URLSearchParams(globalThis.location?.search).get("idle211")==="0"?"n1*.022)*k":"n1*.022*sway211)*k"}+select(ln*.9,0.,ride)*up+br*.012*(1.-up),${new URLSearchParams(globalThis.location?.search).get("idle211")==="0"?"n2*.055*k,n3*(.028+.012*smoothstep(.3,1.5,s1.z))*k":"n2*.055*k*sway211,n3*(.028+.012*smoothstep(.3,1.5,s1.z))*k*sway211"});
 e+=vec3f(sin(now*41.+s),sin(now*37.+s*2.),0.)*.0035*fight*fract(sd*29.)*up;
 let q=normalize(vec4f(e*.5,1.));var hq=h.q;
 if(b==2u){
  let per=1.1+1.9*fract(sd*5.3);let u=now/per+s;let i=floor(u);let g=smoothstep(0.,.16/per+.05,fract(u));
  let a=fract(sin(i*vec2f(12.9,7.7)+s)*vec2f(4375.5,7531.1));
  let prev=fract(sin((i-1.)*vec2f(12.9,7.7)+s)*vec2f(4375.5,7531.1));
  var l=mix(prev,a,g)-.5;${new URLSearchParams(globalThis.location?.search).get("idle211")==="0"?"l.x=sign(l.x)*l.x*l.x*2.2;":"l.x=sign(l.x)*l.x*l.x*2.2;l*=free211;"}
  let amp=select(select(select(1.,.45,s1.z>1.8),.55,w>.5),.12,fine)*up;
  hq=ftProd(normalize(vec4f(vec3f(l.y*.30-st*.6-ln*.5,l.x*1.5,l.x*l.y*.5)*amp*.5,1.)),hq);
 }
 let v=h.t.xyz-o;let a=2.*cross(q.xyz,v);
 return FootJoint(ftProd(q,hq),vec4f(o+(v+q.w*a+cross(q.xyz,a)),1.));
}
`;
const main=`
// ftMeta[27..31] is the original hIdle, hWalk, hTrot, hCant, hRun.
fn ftHorseGait(v:f32)->vec2f {
 if(v<1.){return vec2f(0.,smoothstep(.10,.55,v));}
 if(v<2.6){return vec2f(1.,smoothstep(1.65,2.05,v));}
 if(v<5.2){return vec2f(2.,smoothstep(3.7,4.4,v));}
 return vec2f(3.,smoothstep(6.,6.9,v));
}
fn ftPitch(v:vec3f,c:f32,s:f32)->vec3f{return vec3f(v.x,c*v.y+s*v.z,c*v.z-s*v.y);}
fn ftRoll(v:vec3f,c:f32,s:f32)->vec3f{return vec3f(c*v.x-s*v.y,c*v.y+s*v.x,v.z);}
fn ftBone(p:FootPose,b:u32,now:f32,sd:f32,lod:u32)->FootJoint{
 let speed=p.p1.z;let ph=p.p1.w;let setID=u32(p.p2.w);let first=select(setID*3u,27u,setID==6u);
 let run=smoothstep(1.6,2.35,speed);let walk=smoothstep(.08,.45,speed);
 var k=select(walk,run,run>0.);var a=first+select(0u,1u,run>0.);
 if(setID==6u){let g=ftHorseGait(speed);a=first+u32(g.x);k=g.y;}
 var h:FootJoint;let w=p.p2.z*p.p2.z*(3.-2.*p.p2.z);
 if(w<.999){
   if(k>=.999){h=ftRead(a+1u,b,ph,lod);}else{
     ${new URLSearchParams(globalThis.location?.search).get("idle211")==="0"?"let idle=(now*(.80+.4*sd)+sd*200.)/ftMeta[first].z;":"var idle=(now*(.80+.4*sd)+sd*200.)/ftMeta[first].z;\n     if(a==first&&setID<6u&&ftMeta[first].z==13.5){\n       let lane=floor(fract(sd*17.)*12.)-7.;let v211=fract(sd*47.);\n       let rate=select(select(.39+.17*v211,.84+.38*v211,lane==0.),.30+.38*v211,lane<0.);\n       let cycle=now*(rate/9.)+sd*(200./9.);\n       var f211=fract(cycle);\n       if(lane>=0.){\n         let delay=fract(floor(cycle)*.381966+sd*13.)*.26;\n         f211=clamp((f211-delay)*(1./.74),0.,1.);\n       }\n       idle=select(136.001+27.*lane+25.998*f211,.001+134.998*f211,lane<0.)/270.;\n     }"}
     h=ftRead(a,b,select(idle,ph,a!=first),lod);
     if(k>0.){h=ftMix(h,ftRead(a+1u,b,ph,lod),k,b);}
   }
   // The actual d94da46 rider cue uses negative clip time with zero technique weight.
   // The pelvis and all mount joints stay on the current gait.
   if(setID==6u && w==0. && p.p2.y<0. && ((b>=1u && b<=8u)||b==15u)){
     let age= -p.p2.y;
     let own94=KB94>0.&&p.p2.x>KB94-.5&&p.p2.x<KB94+4.5;
     let rider94=select(RIDER_STAB,34u+u32(p.p2.x+.5),own94);
     let gain=select(.92*smoothstep(0.,.44,age)*(1.-smoothstep(.63,1.26,age)),smoothstep(0.,.3,age)*(1.-smoothstep(1.5,2.3,age)),own94);
     let beat=select(.12+min(.78,age*1.13),age,own94);
     let fa=select(ph,(now*(.80+.4*sd)+sd*200.)/ftMeta[first].z,a==first);
     var pivot=ftRead(a,0u,fa,lod).t.xyz;
     if(k>0.){pivot=mix(pivot,ftRead(a+1u,0u,ph,lod).t.xyz,k);}
     let at=beat/ftMeta[rider94].z;
     let origin=ftRead(rider94,0u,at,lod).t.xyz;
     var targetJoint=ftRead(rider94,b,at,lod);
     targetJoint.t=vec4f(targetJoint.t.xyz+pivot-origin,targetJoint.t.w);
     h=ftMix(h,targetJoint,gain,b);
   }
   if(setID==0u&&p.p1.x>2.01&&speed>.08){
     var high:FootJoint;
     if(run<1.){
       high=ftRead(32u,b,ph,lod);
       if(run>0.){high=ftMix(high,ftRead(33u,b,ph,lod),run,b);}
     }else{high=ftRead(33u,b,ph,lod);}
     h=ftMix(h,high,clamp((p.p1.x-2.)/.9,0.,1.)*select(walk,1.,run>0.),b);
   }
 }
 if(w>0.){
   let id=ftSeated274(p.p2.x);let action=ftRead(id,b,p.p2.y/ftMeta[id].z,lod);
   if(w>=.999){h=action;}else{h=ftMix(h,action,w,b);}
 }
 h.q=normalize(h.q);
 if(lod<2u){h=ftLiving(p,h,b,now,sd);}
 return h;
}
struct FootPN { p:vec3f,n:vec3f }
// Equivalent to the baked mesh YXZ pitch/roll; no extra vertex stream.
fn ftFall62(p:vec3f,n:vec3f,word:f32)->FootPN {
 let bits=u32((word-.5)*524288.);
 let s=(vec2f(f32(bits>>9u),f32(bits&511u))-vec2f(256.))/255.;
 let c=sqrt(max(vec2f(0.),vec2f(1.)-s*s));
 return FootPN(ftPitch(ftRoll(p,c.y,s.y),c.x,s.x),ftPitch(ftRoll(n,c.y,s.y),c.x,s.x));
}
fn ftPlace(t:FootPose,bn:vec3f,v:vec3f,n:vec3f,scale:vec3f,lod:u32,now:f32,sd:f32)->FootPN {
 let b0=u32(bn.x+.5);let b1=u32(bn.y+.5);
 let b=select(b0,b1,bn.z==1.&&lod<2u);
 let restStart=u32(ftEnv.factors.z);
 let j=ftBone(t,b,now,sd,lod);
 var pos=ftRotate(j.q,v-ftMeta[restStart+b].xyz)+j.t.xyz;
 var normal=ftRotate(j.q,n);
 if(lod<2u&&bn.z>.002&&bn.z<1.){
  let j2=ftBone(t,b1,now,sd,lod);
  pos=mix(pos,ftRotate(j2.q,v-ftMeta[restStart+b1].xyz)+j2.t.xyz,bn.z);
  normal=mix(normal,ftRotate(j2.q,n),bn.z);
 }
 if(b0==0u&&(t.p2.x==40.25||t.p2.x==41.25)&&pos.y<.2){pos.y=max(.001,pos.y*smoothstep(.065,.20,pos.y));}
 if(u32(t.p2.w)==6u){
  let slope=(fract(t.p2.w)-.5)*.9;
  // Horse and rider share the world transform. Rider and held equipment
  // counter-rotate around the saddle before applying slope and bank.
  var kk=select(0.,select(.70,.35,b0==0u),b0<9u||(b0>14u&&b0<18u));
  if(lod<2u&&bn.z>.002){kk=mix(kk,select(0.,select(.70,.35,b1==0u),b1<9u||(b1>14u&&b1<18u)),bn.z);}
  if(kk>0.){
   let u= -slope*kk;let cu=cos(u);let su=sin(u);
   let saddle=vec3f(0,1.60,-.05);
   pos=saddle+ftPitch(pos-saddle,cu,su);normal=ftPitch(normal,cu,su);
  }
  let bank=t.p1.x-2.;let cr=cos(bank);let sr=sin(bank);let cp=cos(slope);let sp=sin(slope);
  pos=ftRoll(ftPitch(pos,cp,sp),cr,sr);normal=ftRoll(ftPitch(normal,cp,sp),cr,sr);
 }
 if(t.p1.x<1. && t.p1.x>=.5){
  let f=ftFall62(pos*scale,normal,t.p1.x);
  return FootPN(t.root.xyz+ftYaw(f.p,t.root.w),ftYaw(f.n,t.root.w));
 }
 return FootPN(t.root.xyz+ftYaw(pos*scale,t.root.w),ftYaw(normal,t.root.w));
}
fn ftNobWave(uv:vec2f,tick:f32,gust:f32,speed:f32)->vec3f {
 let w1=sin(tick+uv.x*4.5+uv.y*7.);let w2=sin(tick*1.7+uv.x*8.-uv.y*4.);
 let amp=(.35+.65*(1.-uv.y))*uv.x*gust;
 return vec3f(uv.x*uv.x*.07*1.6*gust,0.,(w1*.20+w2*.07)*amp*1.6-uv.x*min(speed,3.)*.10*1.6);
}
fn priorCloth(a:FootIn,q:FootPose,seed:f32,t0:vec4f,typ:u32)->vec3f {
 let eye=ftEnv.priorEyeTime.xyz;let now=ftEnv.priorEyeTime.w;
 if(typ>=6u){
  let gust=.55+.45*sin(now*.6+t0.x*.1+q.root.x*.02);
  return a.pos+ftNobWave(a.uv,now*3.6+seed*50.,gust,q.p1.z)*select(1.,1.5,typ>=7u);
 }
 let d=distance(eye,q.root.xyz);let r=mix(select(select(.13,.85,typ==5u),.80,typ==4u),select(.72,1.4,typ==4u||typ==5u),smoothstep(90.,340.,d));
 let k=smoothstep(0.,.10,select(r,1.5,ftEnv.factors.x>1.5)-ftHash(seed*151.3));
 let an=vec3f(0,1.35,-.185);var p=an+(a.pos-an)*select(k,1.,k<=0.);
 let bone=u32(a.bn.x+.5);
 if(bone==15u&&a.a0.w>.4){let width=clamp(ftEnv.extra.w*d*.62/.018,1.,5.);p*=vec3f(width,1.,width);}
 if(a.a0.x>.5&&bone<9u){let width=.985+.05*ftHash(seed*37.3);p*=vec3f(width,1.,width);}
 if(u32(a.a0.z+.5)!=3u||a.a0.y<=.5){return p;}
 let gust=.55+.45*sin(now*.6+t0.x*.1+q.root.x*.02);let tick=now*5.6+seed*50.;
 let uv=a.uv;let w1=sin(tick+uv.x*4.5+uv.y*2.6);let w2=sin(tick*1.7+uv.x*8.-uv.y*4.);
 p.z+=(w1*.20+w2*.07)*uv.x*gust*.62-uv.x*min(q.p1.z,3.)*.10*.62;
 p.x+=uv.x*uv.x*.07*.62*gust;return p;
}
fn footVertexPass(a:FootIn,id:u32,eye:vec3f,lod:u32,hero:bool,shadow:bool)->FootVertex{
 var o:FootVertex;
 let t=skinPose(id,false);if(t.p1.x<=0.){return o;}
 let t0=ftUnit[id*2u];let t1=ftUnit[id*2u+1u];let typ=u32(t1.z)%16u;
 let clan=u32(ftEnv.factors.y)+3u*(u32(t1.z)/16u);
 let c0=ftUnit[clan];let c1=ftUnit[clan+1u];let c2=ftUnit[clan+2u];
 let seed=t1.w;let h1=ftHash(seed*91.7);let h2=ftHash(seed*37.3);
 let d=distance(eye,t.root.xyz);let bi=u32(a.bn.x+.5);let kind=u32(a.a0.z+.5);
 var p=a.pos;var n=a.norm;let uv=a.uv;
 var l0=vec4f(0.);var l1=l0;var l2=l0;var l3=l0;var l4=l0;var l5=l0;
 if(typ==7u){
  let origin=u32(ftEnv.factors.w)+7u*u32(-t1.x-.5);
  l0=ftUnit[origin];l1=ftUnit[origin+1u];l2=ftUnit[origin+2u];l3=ftUnit[origin+3u];l4=ftUnit[origin+4u];l5=ftUnit[origin+5u];
  let vr=u32(l2.w+.5);let lf=u32(l1.w+.5);let kit=lod<2u&&ftEnv.sizes[2].z>.5;
  if(kind>=10u&&kind<=21u&&(kit||kind-10u!=vr)){return o;}
  if(kind==26u&&(kit||vr==6u||(lf&2u)!=0u)){return o;}
  if(kind==27u&&(kit||(lf&4u)!=0u)){return o;}
  if(bi==15u&&kind!=28u&&kit&&(lf&1u)==0u){return o;}
 }
 if(typ==4u||typ==7u||hero||shadow){
  if(shadow&&(kind==2u||kind==38u)){return o;}
  if(hero&&((kind==2u&&h2<.30)||(kind==22u&&h2<.55)||(kind==23u&&h2<.85))){return o;}
  if(shadow&&kind==4u&&a.pos.y>.85){p-=a.norm*.042*smoothstep(.85,1.,a.pos.y);}
 }
 if(typ<6u&&(kind==5u||a.a0.y>.5)){
  let density=ftEnv.factors.x;var fr=mix(select(select(.13,.85,typ==5u),.80,typ==4u),select(.72,1.4,typ==4u||typ==5u),smoothstep(90.,340.,d));
  if(density<.5){return o;}if(density>1.5){fr=1.5;}
  let k=smoothstep(0.,.10,fr-ftHash(seed*151.3));if(k<=0.){return o;}
  let an=vec3f(0,1.35,-.185);p=an+(p-an)*k;
 }
 if(bi==15u&&a.a0.w>.4){let k=clamp(ftEnv.clock.w*d*.62/.018,1.,5.);p*=vec3f(k,1,k);}
 if(a.a0.x>.5&&bi<9u&&typ!=7u){let k=.985+.05*h2;p*=vec3f(k,1,k);}
 let now=ftEnv.clock.z;
 if(kind==3u&&a.a0.y>.5){
  let gust=.55+.45*sin(now*.6+t0.x*.1+t.root.x*.02);let tick=now*select(5.6,3.6,typ>=6u)+seed*50.;
  if(typ>=6u){p+=ftNobWave(uv,tick,gust,t.p1.z)*select(1.,1.5,typ>=7u);}else{
  let w1=sin(tick+uv.x*4.5+uv.y*2.6);let w2=sin(tick*1.7+uv.x*8.-uv.y*4.);
  p.z+=(w1*.20+w2*.07)*uv.x*gust*.62-uv.x*min(t.p1.z,3.)*.10*.62;p.x+=uv.x*uv.x*.07*.62*gust;
  }
  n=normalize(n+vec3f(cos(tick+uv.x*4.5+uv.y*3.)*.62*uv.x*gust,-.25*cos(tick+uv.y*5.)*uv.x,0.)*sign(n.z+.0001));
 }else if(kind==3u||kind==32u){p+=a.norm*sin(now*3.+a.pos.y*21.+seed*40.+a.pos.x*17.)*.004*(1.+min(t.p1.z,3.));}
 let unitScale=ftEnv.sizes[typ/4u][typ%4u];
 let bs29=fract(seed*vec2f(331.,757.));
 let scale=select(unitScale*((.95+.10*bs29.y)*select(.965+.07*bs29.x,1.,typ==4u))*vec3f(.93+.15*bs29.x,1.,.93+.15*bs29.x),vec3f(unitScale),typ>=6u);
 let cur=ftPlace(t,a.bn,p,n,scale,lod,ftEnv.clock.x,seed);
 o.world=cur.p;o.n=cur.n;o.prev=cur.p;
 if(lod<2u&&!shadow){
  let q=skinPose(id,true);
  if(q.p1.x>0.&&distance(q.root.xz,t.root.xz)<4.&&abs(q.p2.x-t.p2.x)<.5){
   var pp=p;
   if((typ<6u&&kind==5u)||a.a0.y>.5){pp=priorCloth(a,q,seed,t0,typ);}
   if(typ>=6u&&bi==15u&&a.a0.w>.4){
    let width=clamp(ftEnv.extra.w*distance(ftEnv.priorEyeTime.xyz,q.root.xyz)*.62/.018,1.,5.);
    pp=a.pos*vec3f(width,1.,width);
   }
   let prev=ftPlace(q,a.bn,pp,n,scale,lod,ftEnv.clock.y,seed).p;
   if(distance(prev,cur.p)<=3.){o.prev=prev;}
  }
 }
 let v=1.+.4*(h1-.5);var arm=c0.xyz*v;
 if(c0.w<.5){
  let tint=select(select(vec3f(.045,.036,.028),vec3f(.075,.030,.020),h2<.62),vec3f(.030,.034,.055),h2<.34);
  arm=mix(arm,tint,.62)*v;
 }
 if(typ==5u||typ==4u){arm*=1.25;}if(typ==7u){arm=l1.rgb;}
 var c=a.col;let skinTint=mix(vec3f(.62,.56,.52),vec3f(1.05,1.,.95),h1);
 if(a.a0.x>.5){c*=arm;}
 else if(typ==7u&&kind==27u){c=l4.rgb;}
 else if(typ==7u&&(kind==32u||kind==36u)){c=l2.rgb;}
 else if(typ==7u&&kind==35u){c*=l0.rgb;}
 else if(typ==7u&&kind==37u){c*=l3.rgb;}
 else if(hero&&(kind==22u||kind==23u||kind==2u)){
  c=mix(c,vec3f(.42,.40,.37),smoothstep(.80,1.,h1)*.6*(.5+.5*ftHash(a.pos.x*911.+a.pos.y*377.)));
 }
 else if(kind==6u){c=c1.rgb*.92;}else if(kind==7u){c=c2.rgb;}
 else if(kind==1u){c*=skinTint;}else if(kind==2u&&h2<.45){c=vec3f(.482,.254,.125)*skinTint;}
 else if(kind==3u&&a.a0.y<.5&&a.col.x<.1){
  let dye=select(select(select(vec3f(2.5,2.35,1.75),vec3f(1.35,1.05,.62),h1<.88),vec3f(.95,.92,.80),h1<.70),vec3f(.55,.80,1.45),h1<.46);
  c*=dye*(.65+.7*h2);
 }
 else if(kind==4u&&a.col.x>.03){
  let hc=ftHash(seed*53.1);
  c=select(mix(vec3f(.022,.014,.011),vec3f(.125,.052,.022),smoothstep(.1,.8,hc)),vec3f(.36,.33,.28),hc>.90);
  c*=mix(.35,1.,smoothstep(.2,.55,a.pos.y));
  if(ftHash(seed*17.)>.7&&a.pos.x>0.){
   c=mix(c,vec3f(.34,.31,.26),1.-smoothstep(.27,.40,a.pos.y+.05*sin(a.pos.z*40.+a.pos.x*31.)));
  }
  c*=clamp(a.col.x/.1046,.3,1.2);
  if(hero&&a.a0.w>.105&&ftHash(seed*23.)>.62){
   let mark=1.-smoothstep(.018,.030,abs(a.pos.x)+.006*sin(a.pos.y*90.));
   c=mix(c,vec3f(.60,.56,.49),mark*smoothstep(1.70,1.76,a.pos.y)*smoothstep(0.,.45,a.norm.z));
  }
 }
 let mat=a.a0.w;o.rough=.88;
 ${new URLSearchParams(globalThis.location?.search).get("soil191")!=="0"?`o.crest=vec4f(c1.rgb*(.92+.16*h1),c2.w);o.flagSeed=vec2f(seed,0.);
 if(!shadow&&(typ<3u||typ==5u)&&a.a0.y<.5&&bi!=15u&&(a.a0.x>.5||((kind==0u||kind==3u)&&mat<.05))&&!(mat>.225&&mat<.42)&&mat<.9){
  o.crest.w= -2.-4.*fract(c0.w);
 }`:`o.crest=vec4f(c1.rgb*(.92+.16*h1),c2.w);o.flagSeed=vec2f(seed,0.);`}
 if(a.a0.y>.5){c=c1.rgb*(.92+.16*h1);o.rough=.9;o.trans=.72;o.crest=c2;o.flagSeed=vec2f(seed,1.);}
 else if(mat>.9&&mat<=1.05){o.metal=select(.85,.45,c.x>c.z*2.);o.rough=.3;}
 else if(mat>.08&&mat<.125){o.rough=.57;o.trans=.10;if(typ==4u){o.flagSeed=vec2f(seed,-1.);}}
 else if(mat>.14&&mat<.16){o.rough=.55;o.trans=.2;}
 else if(typ==4u&&mat>.4&&mat<=.9){o.rough=.34;}
 else if(mat>.48&&mat<.64){o.rough=.58;}
 if(typ==7u){
  if(mat>.225&&mat<.42&&a.a0.y<.5){c*=mix(vec3f(1.),l5.rgb,ftEnv.sizes[2].w);}
  
  let laceColor=select(l0.rgb,l3.rgb,kind==33u);
  let laceDensity=select(select(l0.w,0.,kind==34u),.5,kind==33u);
  if(a.a0.y<.5){o.crest=vec4f(laceColor,c2.w);o.flagSeed.y= -clamp(laceDensity,0.,1.);}
  else{c=laceColor;o.crest=vec4f(laceDensity,0.,0.,c2.w);}
  if(hero && !shadow && mat>.225 && mat<=.42 && a.a0.y<.5){
   let slot=u32(ftEnv.factors.w)+7u*u32(-t1.x-.5);
   let hv=mix(vec4f(0.,0.,1.,1.),ftUnit[slot+6u],ftEnv.hito.yzww);
   o.crest=vec4f(hv.x,hv.z,hv.w,l5.w);
   o.flagSeed.y= -hv.y; // Skin61 portrait relief, face only. Positive values remain reserved for flags.
  }
 }
 o.base=c;o.ex=t.p1.y*smoothstep(.55,1.25,distance(eye,o.world));o.valid=true;return o;
}
fn footVertexLOD(a:FootIn,id:u32,eye:vec3f,lod:u32)->FootVertex {
 return footVertexPass(a,id,eye,lod,false,false);
}
fn footVertex(a:FootIn,id:u32,eye:vec3f,blend:bool)->FootVertex {
 return footVertexLOD(a,id,eye,select(2u,1u,blend));
}
`;
const fields=[['position',3],['normal',3],['color',3],['bn',3],['a0',4],['uv',2]];
const layout=[{arrayStride:72,attributes:fields.map(([,n],i)=>({offset:[0,12,24,36,48,64][i],shaderLocation:i,format:'float32x'+n}))}];
// High officer kits use six dense float attributes. Preserve the generic
// reader for normalized, interleaved, tagged and nonstandard geometry.
function kitFloats141(src,N,out){
 const ref=Object.getPrototypeOf(src.position);
 if(!ref||!Object.hasOwn(ref,'getX'))return false;
 for(const [name,size] of fields){
  const a=src[name];
  if(!a||a.count!==N||a.itemSize!==size||a.normalized||a.isInterleavedBufferAttribute||
     !a.isBufferAttribute||!(a.array instanceof Float32Array)||a.array.length!==N*size||
     Object.getPrototypeOf(a)!==ref||a.getX!==ref.getX||a.getY!==ref.getY||
     a.getZ!==ref.getZ||a.getW!==ref.getW)return false;
 }
 const p=src.position.array,n=src.normal.array,c=src.color.array,
       b=src.bn.array,a=src.a0.array,u=src.uv.array;
 for(let i=0,j=0,k=0;i<N;i++,j+=3,k+=18){
  out[k]=p[j];out[k+1]=p[j+1];out[k+2]=p[j+2];
  out[k+3]=n[j];out[k+4]=n[j+1];out[k+5]=n[j+2];
  out[k+6]=c[j];out[k+7]=c[j+1];out[k+8]=c[j+2];
  const x=b[j],y=b[j+1];
  out[k+9]=x;out[k+10]=y;out[k+11]=b[j+2];
  const v=a[i*4];
  out[k+12]=!v&&(x>=9&&x<=14||y>=9&&y<=14) ? .25 : v;
  out[k+13]=a[i*4+1];out[k+14]=a[i*4+2];out[k+15]=a[i*4+3];
  out[k+16]=u[i*2];out[k+17]=u[i*2+1];
 }
 return true;
}
function vertices(geometry,hint,kit141=false){
 const src=geometry.attributes,N=src.position.count,out=new Float32Array(18*N);
 let off=0;
 if(!kit141||!kitFloats141(src,N,out))for(const [key,size] of fields){
  const attr=src[key];
  if(!attr&&key==='uv'){off+=size;continue;}
  if(!attr||attr.itemSize<size||attr.count!==N)throw Error('FootSkin: invalid attribute '+key+' '+[attr?.itemSize,attr?.count,N]);
  for(let i=0,k=off;i<N;i++,k+=18){
   out[k]=attr.getX(i);out[k+1]=attr.getY(i);
   if(size>=3)out[k+2]=attr.getZ(i);
   if(size>=4){
    out[k+3]=attr.getW(i);
    // Existing 0/1 armour channel uses >.5 everywhere. Tag leg cloth below that threshold.
    if(!out[k]&&(out[k-3]>=9&&out[k-3]<=14||out[k-2]>=9&&out[k-2]<=14))out[k]=.25;
   }
  }
  off+=size;
 }
 // Repair only malformed input normals, once at mesh upload. Keep the
 // authored normals of every other vertex as well as the game geometry intact.
 let bad;
 for(let i=0;i<N;i++){
  const k=i*18+3,x=out[k],y=out[k+1],z=out[k+2],n=x*x+y*y+z*z;
  // WEP (15), non-flag, non-armour wood with unused UV. No change to geometry or gloss.
  if(out[k+6]===15&&Math.abs(out[k+3]-.14703)<.0001&&Math.abs(out[k+4]-.06848)<.0001&&out[k+12]===.5&&!out[k+9]&&!out[k+10]&&!out[k+13]&&!out[k+14])out[k+13]=-2;
  if(!(n>1e-12&&Number.isFinite(n)))(bad??=new Set()).add(i);
 }
 if(hint)hint.repaired=!!bad;
 if(bad){
  const idx=geometry.index?.array,count=idx?.length??N;
  for(let t=0;t<count&&bad.size;t+=3){
   const a=idx?idx[t]:t,b=idx?idx[t+1]:t+1,c=idx?idx[t+2]:t+2;
   if(!bad.has(a)&&!bad.has(b)&&!bad.has(c))continue;
   const p=a*18,q=b*18,r=c*18;
   const x=out[q]-out[p],y=out[q+1]-out[p+1],z=out[q+2]-out[p+2];
   const u=out[r]-out[p],v=out[r+1]-out[p+1],w=out[r+2]-out[p+2];
   const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u,n=Math.hypot(nx,ny,nz);
   if(!(n>1e-12&&Number.isFinite(n)))continue;
   for(const i of [a,b,c])if(bad.delete(i))out.set([nx/n,ny/n,nz/n],i*18+3);
  }
  for(const i of bad)out.set([0,1,0],i*18+3); // unreferenced or degenerate only
 }
 return out;
}
function create(device,T,ids=T.qa().clipIds,joint48=false){
 const U=GPUBufferUsage,d=device;
 const bgLayout=d.createBindGroupLayout({label:'951 regular VAT',entries:[
   ...[0,1,2,3].map(binding=>({binding,visibility:GPUShaderStage.VERTEX|(joint48?GPUShaderStage.COMPUTE:0)|(binding===3?GPUShaderStage.FRAGMENT:0),buffer:{type:binding===3?'uniform':'read-only-storage'}})),
   ...[4,5,8].map(binding=>({binding,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:'float'}})),
   ...[6,7,9].map(binding=>({binding,visibility:GPUShaderStage.FRAGMENT,sampler:{type:'filtering'}}))]});
 function buffer(label,arr,usage=U.STORAGE){
  const b=d.createBuffer({label,size:arr.byteLength,usage,mappedAtCreation:true});
  new arr.constructor(b.getMappedRange()).set(arr);b.unmap();return b;
 }
 const C=T.U||T.qa().C,clipTex=C.tClip.value;
 if(clipTex.logicalWidth!==72||C.uRest.value.length!==36||!(clipTex.image.data instanceof Float32Array||packedMobile&&clipTex.image.data instanceof Uint16Array))throw Error('FootSkin: unsupported clip packing '+[clipTex.logicalWidth,C.uRest.value.length]);
 const info=C.uClip.value, lookup=[];
 for(const name of ['yari','teppo','yumi','nimotsu','nob','kata','kata','yc','kc']){
  for(const action of ['Idle','Walk','Run'])lookup.push(ids[name+action]);
 }
 for(const name of ['hIdle','hWalk','hTrot','hCant','hRun','yuWalk','yuRun'])lookup.push(ids[name]);
 if(lookup.some(i=>!info[i]))throw Error('FootSkin: incomplete movement clip table '+lookup);
 // Seat286. Resolve the two private pose aliases by ID at creation, even
 // when more clips follow seat274. Ordinary indices and the 34-row prefix stay fixed.
 const seated=[info[ids.sit274]??info[ids.zSit],info[ids.shot274]??info[ids.zShot]];
 const restAt=lookup.length+info.length+seated.length;
 const table=new Float32Array(4*(restAt+36));
 [...lookup.map(i=>info[i]),...info,...seated,...C.uRest.value].forEach((v,i)=>v.toArray(table,i*4));
 const clips=buffer('951 clip frames',clipTex.image.data),meta=buffer('951 clip + rest lookup',table);
 let priorPx=0;let hasPrev=false;const prev=new Float32Array(4);const clock=new Float32Array(32),uniform=buffer('951 foot clock',clock,U.UNIFORM|U.COPY_DST);
 const sampler=d.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear',addressModeU:'repeat',addressModeV:'repeat'});
 const monSampler=d.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear',maxAnisotropy:8});
 // One submission at initialization per canvas. Single-level views have no subresource overlap.
 function buildMips(image,count){
  if(count<=1)return;
  const mod=d.createShaderModule({label:'S33 cloth mip generator',code:`
   @group(0) @binding(0) var img:texture_2d<f32>;
   @group(0) @binding(1) var bilinear:sampler;
   @vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
    let t=vec2f(f32((i<<1u)&2u),f32(i&2u));
    return vec4f(t*2.-1.,0.,1.);
   }
   @fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f{
    let size=max(vec2u(1u),textureDimensions(img,0)/2u);
    return textureSampleLevel(img,bilinear,p.xy/vec2f(size),0.);
   }`});
  const pipe=d.createRenderPipeline({layout:'auto',vertex:{module:mod,entryPoint:'vs'},
    fragment:{module:mod,entryPoint:'fs',targets:[{format:'rgba8unorm'}]}});
  const enc=d.createCommandEncoder({label:'S33 canvas mipmaps'});
  const at=baseMipLevel=>image.createView({baseMipLevel,mipLevelCount:1});
  let prev=at(0);
  for(let i=1;i<count;i++){
   const view=at(i);
   const group=d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[{binding:0,resource:prev},{binding:1,resource:sampler}]});
   const pass=enc.beginRenderPass({colorAttachments:[{view,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}]});
   pass.setPipeline(pipe);pass.setBindGroup(0,group);pass.draw(3);pass.end();prev=view;
  }
  d.queue.submit([enc.finish()]);
 }

 function uploadCanvas(tex,label){
   const source=tex.image;
   const size=[source.width,source.height,1];
   const mipLevelCount=tex.generateMipmaps===false?1:1+Math.floor(Math.log2(Math.max(...size)));
   const image=d.createTexture({label,size,mipLevelCount,format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT});
   d.queue.copyExternalImageToTexture({source,flipY:!!tex.flipY},{texture:image},size);
   buildMips(image,mipLevelCount);
   return image;
 }
 const crest=uploadCanvas(C.tCrest.value,'951 clan crest');
 const grain=uploadCanvas(C.tGrain.value,'951 flag cloth grain');
 const portrait=uploadCanvas(C.tHada.value,'W16 chief portrait, original orientation');
 const portFilter=d.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear',maxAnisotropy:4});
 const maps=[crest.createView(),grain.createView(),sampler,monSampler,portrait.createView(),portFilter].map((resource,i)=>({binding:i+4,resource}));
 const soilOn191=new URLSearchParams(globalThis.location?.search).get("soil191")!=="0";
 let lastInst,lastClan,units,bindGroup,clanOffset,lastLord=-1,lastSoil191=-1;
 // Borrow only the immutable seed prefix. Wardrobe writes start after the clan table.
 let source134,version134;
 function seeds134(tx){
  return units&&tx===source134&&tx.version===version134&&tx.image.data===lastInst&&
   lastInst instanceof Float32Array&&Number.isSafeInteger(version134)?units:null;
 }
 function sync(t=T,eye=null,reset=false,face61=false){
  const c=t.U||t.qa().C,inst=c.tInst.value.image.data,clan=c.tClan.value.image.data;
  const lord=c.tLord.value,wardrobe=lord.image.data;
  clock[7]=(inst.length+clan.length)/4;
  if(lastInst!==inst||lastClan!==clan){
   clanOffset=inst.length/4;
   const arr=new Float32Array(inst.length+clan.length+wardrobe.length);arr.set(inst);arr.set(clan,inst.length);
   arr.set(wardrobe,inst.length+clan.length);lastLord=lord.version;
   const old=units;
   units=buffer('951 unit seeds + clan colors',arr,U.STORAGE|U.COPY_DST);
   bindGroup=d.createBindGroup({layout:bgLayout,entries:[units,clips,meta,uniform].map((buffer,binding)=>({binding,resource:{buffer}})).concat(maps)});
   old?.destroy();lastInst=inst;lastClan=clan;lastSoil191=c.tClan.value.version;
   source134=c.tInst.value;version134=source134.version;
  }
  if(soilOn191&&lastSoil191!==c.tClan.value.version){
   d.queue.writeBuffer(units,clanOffset*16,clan);lastSoil191=c.tClan.value.version;
  }
  if(lastLord!==lord.version){d.queue.writeBuffer(units,clock[7]*16,wardrobe);lastLord=lord.version;}
  const hito=(t.E?.uHito||c.uHito)?.value;
  if(hito)hito.toArray(clock,28);else clock.set([.42,.85,1,1],28);
  // hito.x mirrors sizes[2].w in stock. Keep the actual tint in sizes[2].w.
  clock[28]=face61?((t.E?.uHada2||c.uHada2)?.value?.x??1):-1;
  clock[18]=c.uKit.value;clock[19]=(t.E?.uHito||c.uHito)?.value?.x??.42;
  clock[0]=c.uAct.value;clock[1]=c.uActP.value;clock[2]=(t.E?.uTime||c.uTime)?.value??clock[0];
  clock[3]=c.uPxW.value;clock[23]=hasPrev&&!reset?priorPx:clock[3];clock[4]=c.uFlag.value;clock[5]=clanOffset;clock[6]=restAt;
  clock.set(c.uScale.value,8);clock[20]=c.uCrestN.value.x;clock[21]=c.uCrestN.value.y;clock[22]=(t.E?.uFilm||c.uFilm)?.value?.z??0;
  if(eye){
   if(hasPrev&&!reset)clock.set(prev,24);else{eye.toArray(clock,24);clock[27]=clock[2]}
   eye.toArray(prev,0);prev[3]=clock[2];
  }
  d.queue.writeBuffer(uniform,0,clock);
 }
 // Startup can precede the first troop update. Defer unit binding until sync in that case.
 if(C.tInst.value?.image?.data&&C.tClan.value?.image?.data)sync();
 return {layout:bgLayout,joint48,seeds134,commit(){hasPrev=true;priorPx=clock[3]},get bind(){return bindGroup},sync,destroy(){for(const b of [units,clips,meta,uniform,crest,grain,portrait])b.destroy()}};
}
const packedMobile=!!globalThis.__mobileMaps;
const source=wgsl+life+main;
const packed=()=>source.replace('ftClip:array<FootJoint>;',`ftClip:array<vec4u>;
fn mobileJoint(i:u32)->FootJoint{
 let v=ftClip[i];
 return FootJoint(vec4f(unpack2x16float(v.x),unpack2x16float(v.y)),vec4f(unpack2x16float(v.z),unpack2x16float(v.w)));
}`).replace(/ftClip\[([^\]]+)\]/g,(all,i)=>i==='i'?all:'mobileJoint('+i+')');
globalThis.FootSkin={wgsl:packedMobile?packed():source,layout,vertices,create};
})();
