import {createArrows16} from './arrows16.js?v=impact177';
import {want as wantRp,quarter as quarterRp,exact as exactRp,makeFogRp} from './fogrp.js?v=2';
import {createMuzzle} from './muzzle.js?v=flash203-live202-pulse185e-smoke182';
import {createSplats} from './field.js?v=live202-pulse185e-dust187b-mob1';
import {createPuffs} from './puffs.js?v=rise217b-live202-pulse185e-smoke182';
// 9512715 / K31. Host owns the encoder, submission, view dimensions, VP, and swapchain.
// Linear HDR is resolved before exposure. No texture staging or readback is used.
// Bootstrapped by the main game before direct.js is imported. Old hosts default to off.
const cloud50=globalThis.__g?.U?.uCSh?.flow50;
const shared = `
struct Env {
 inv:mat4x4f, light:mat4x4f, eye:vec4f, sun:vec4f, sunRGB:vec4f,
 fog:vec4f, film:vec4f, grade:vec4f, opts:vec4f, fill:vec4f, fillAt:vec4f, display:vec4f,
}
@group(0) @binding(0) var<uniform> env:Env;
const pi=3.14159265359;
fn sat(v:f32)->f32{return clamp(v,0.,1.);}
fn hg(mu:f32,g:f32)->f32{return .0796*(1.-g*g)/pow(max(.001,1.+g*g-2.*g*mu),1.5);}
@vertex fn triangle(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
 return vec4f(f32((i<<1u)&2u)*2.-1.,f32(i&2u)*2.-1.,0.,1.);
}
`;
// Same atmosphere constants and 20 x 7 quadrature as SKY_FS; update only when the sky key changes.
const skyCode=shared+`
const ray=vec3f(.0058,.0135,.0331);
fn path(o:vec3f,d:vec3f)->f32{
 let b=dot(o,d);return -b+sqrt(max(0.,b*b-dot(o,o)+6431.*6431.));
}
fn density(p:vec3f)->vec3f{
 let h=length(p)-6371.;return vec3f(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.));
}
fn optical(o:vec3f,d:vec3f)->vec3f{
 let s=path(o,d)/7.;var a=vec3f(0);
 for(var j=0;j<7;j++){a+=density(o+d*(f32(j)+.5)*s)*s;}
 return a;
}
fn trans(a:vec3f)->vec3f{
 return exp(-(ray*a.x+vec3f(.0044)*env.eye.w*a.y+vec3f(.00065,.00188,.000085)*a.z));
}
@fragment fn skyPass(@builtin(position) pixel:vec4f)->@location(0) vec4f {
 let uv=pixel.xy/vec2f(256.,192.);
 let az=(uv.x-.5)*2.*pi;let y=(uv.y-.5)*2.;let e=max(y*abs(y)*pi*.5,-.004);
 let d=vec3f(sin(az)*cos(e),sin(e),cos(az)*cos(e));
 let o=vec3f(0,6371.15,0);let distanceToSpace=path(o,d);
 let sun=env.sun.xyz;let mu=dot(d,sun);let pr=.0597*(1.+mu*mu);let pm=hg(mu,.55);
 var acc=vec3f(0);var sum=vec3f(0);
 for(var j=0;j<20;j++){
  let f=f32(j)/20.;let g=f32(j+1)/20.;
  let p=o+d*((f*f+g*g)*.5*distanceToSpace);let stepD=density(p)*((g*g-f*f)*distanceToSpace);
  acc+=stepD*.5;
  let mie=vec3f(.004)*env.eye.w*stepD.y;
  let ms=(ray*stepD.x+mie)*.055*(.35+.65*sat(sun.y*3.+.25))*vec3f(.9,1.,1.12);
  sum+=trans(acc+optical(p,sun))*(ray*stepD.x*pr+mie*pm)+trans(acc)*ms*trans(optical(p,normalize(sun+vec3f(0,.12,0))));
  acc+=stepD*.5;
 }
 return vec4f(sum*24.,1.);
}
`;
const skyCover=shared+`// Data coordinates are the original world X,Z and the same repeated 3D noise.
struct Air {
  nearMap:vec4f, farMap:vec4f, bank:vec4f, bankD:vec4f, cloud:vec4f,
  sunPatch:vec4f, close:vec4f, flow:vec4f, counts:vec4f, skin:vec4f, skin2:vec4f, viewProj:mat4x4f, fires:array<vec4f,12>,${cloud50?"cast50:vec4f,":""}
}
@group(0) @binding(9) var<uniform> air:Air;
@group(0) @binding(10) var noiseField:texture_3d<f32>;
@group(0) @binding(11) var noiseFilter:sampler;
fn turbulence(p:vec3f)->vec4f{return textureSampleLevel(noiseField,noiseFilter,p,0.);}
fn cloudDens(p:vec3f,fine:bool)->f32{
 let q=p+vec3f(air.flow.x,0.,air.flow.y)*air.cloud.z*14.;
 let h=sat((p.y-1500.)/1300.);
 let shape=smoothstep(0.,.18,h)*(1.-smoothstep(.35,1.,h));
 let big=turbulence(q*vec3f(1.,1.4,1.)/7800.);
 let n=mix(big.r,big.a,air.cloud.w)*(.68-.15*air.cloud.w)+turbulence(q*vec3f(1.,1.2,1.)/2700.+.3).g*(.32+.15*air.cloud.w);
 var d=(n-(1.-air.cloud.x))*shape;
 if(fine&&d>0.){d-=(1.-turbulence(q/620.).b)*.10;}
 return sat(d*3.4);
}
@fragment fn cloudMap(@builtin(position) px:vec4f)->@location(0) f32 {
 let g=${cloud50?(cloud50.blend?'(vec2f(px.x/1024.,fract(px.y/1024.))-.5-air.cast50.xy)':'(px.xy/1024.-.5-air.cast50.xy)'):'(px.xy/1024.-.5)'}*40000.;let ly=max(env.sun.y,.12);let k=env.sun.xz/ly;
 var od=0.;
 for(var i=0;i<16;i++){
   let y=1500.+(f32(i)+.5)*81.25;
   let xz=g+k*(y-120.);od+=cloudDens(vec3f(xz.x,y,xz.y),true);
 }
 od*=.0068*81.25*min(1./ly,2.);
 return max(exp(-od),.18*exp(-.25*od));
}
`;
const aoCode=shared+`
@group(0) @binding(1) var normals:texture_2d<f32>;
@group(0) @binding(2) var depthAO:texture_depth_2d;
@group(0) @binding(3) var<uniform> aoQ:vec4f;
fn ignAO(p:vec2f,t:f32)->f32{return fract(52.9829189*fract(dot(p+5.588238*(t%64.),vec2f(.06711056,.00583715))));}
// Keep projection, offsets and half-resolution nearest-depth ties in original GL pixel space.
fn physicalAO(uv:vec2f,res:vec2f)->vec2i{
 let addr=clamp(vec2i(uv*res),vec2i(0),vec2i(res)-1);
 return vec2i(addr.x,i32(res.y)-1-addr.y);
}
fn unprojectAO(uv:vec2f,z:f32)->vec3f{
 let h=env.inv*vec4f(uv*2.-1.,z,1.);
 return h.xyz/h.w;
}
@fragment fn horizonAO(@builtin(position) pixel:vec4f)->@location(0) f32{
 let res=vec2f(textureDimensions(depthAO));let size=max(floor(res*.5),vec2f(1.));
 let uv=vec2f(pixel.x,size.y-pixel.y)/size;
 let center=vec2i(pixel.xy)*2+vec2i(1,0); // Resolve the depth/normal tie in integer space, same as frameDepth.
 let d=textureLoad(depthAO,center,0);
 if(d<=0.){return 1.;}
 let P=unprojectAO(uv,d);let N=normalize(textureLoad(normals,center,0).xyz*2.-1.);
 let dist=distance(env.eye.xyz,P);let R=max(1.6,dist*.014);
 let px=clamp(R/max(.0001,dist)*aoQ.x,6.,90.);
 let g=vec2f(pixel.x,size.y-pixel.y);
 let phase93=select(env.opts.z,0.,env.sun.w>.5&&dist>160.);
 let rnd=ignAO(g,phase93);let r2=ignAO(g.yx+31.,phase93*1.7);
 var sum=0.;
 for(var s=0;s<i32(aoQ.y);s++){
  let angle=(f32(s)+rnd)*pi/aoQ.y;let dir=vec2f(cos(angle),sin(angle));
  var horizon=vec2f(0.);
  for(var j=0;j<i32(aoQ.z);j++){
   let t=(f32(j)+.3+.7*r2)/aoQ.z;
   let off=dir*(1.5+t*t*px)/res;
   for(var k=0;k<2;k++){
    let sampleUV=uv+select(off,-off,k==1);
    if(any(sampleUV<vec2f(0.))||any(sampleUV>vec2f(1.))){continue;}
    let z=textureLoad(depthAO,physicalAO(sampleUV,res),0);
    if(z<=0.){continue;}
    let D=unprojectAO(sampleUV,z)-P;let l=length(D);
    let h=sat(dot(D,N)/max(l,.0001)-.09)*sat(1.-l/R*.8);
    horizon[k]=max(horizon[k],h);
   }
  }
  sum+=1.-dot(horizon,2.-horizon)*.51;
 }
 return pow(sat(sum/aoQ.y),2.3);
}
`;
const portraitDiffusion=shared+`
@group(0) @binding(1) var skinFrame:texture_2d<f32>;
@group(0) @binding(2) var skinNormal:texture_2d<f32>;
@group(0) @binding(3) var skinDepth:texture_depth_2d;
@group(0) @binding(4) var<uniform> skinInfo:array<vec4f,2>;
@group(0) @binding(5) var speakerMask:texture_2d<f32>;
const kernel=array<vec4f,17>(vec4f(0.13179785738161676,0.36793384384805505,0.4905989872713058,0.0),vec4f(0.13037849005188937,0.20814664204535227,0.20094438708833873,-0.09375),vec4f(0.13037849005188937,0.20814664204535227,0.20094438708833873,0.09375),vec4f(0.12438414909785966,0.08615119857251122,0.04912508155019003,-0.375),vec4f(0.12438414909785966,0.08615119857251122,0.04912508155019003,0.375),vec4f(0.08468585429618164,0.019197533626736197,0.004479720920533929,-0.84375),vec4f(0.08468585429618164,0.019197533626736197,0.004479720920533929,0.84375),vec4f(0.0496929828069907,0.002374057983137616,0.00014976602630845557,-1.5),vec4f(0.0496929828069907,0.002374057983137616,0.00014976602630845557,1.5),vec4f(0.02611641416272715,0.00015815587459423625,1.5507789759504162e-06,-2.34375),vec4f(0.02611641416272715,0.00015815587459423625,1.5507789759504162e-06,2.34375),vec4f(0.01216436696573233,5.489973640951018e-06,0.0,-3.375),vec4f(0.01216436696573233,5.489973640951018e-06,0.0,3.375),vec4f(0.004967142537532528,0.0,0.0,-4.59375),vec4f(0.004967142537532528,0.0,0.0,4.59375),vec4f(0.0017116713902782532,0.0,0.0,-6.0),vec4f(0.0017116713902782532,0.0,0.0,6.0));
fn skinDistance(i:vec2i,size:vec2f)->f32{
 let xy=((vec2f(i)+.5)/size-.5)*vec2f(2.,-2.);
 let v=env.inv*vec4f(xy,textureLoad(skinDepth,i,0),1.);
 return distance(v.xyz/v.w,env.eye.xyz);
}
@fragment fn soften(@builtin(position) frag:vec4f)->@location(0) vec4f{
 let i=vec2i(frag.xy);if(textureLoad(speakerMask,i,0).w!=1.){discard;}let base=textureLoad(skinFrame,i,0);
 let normal=textureLoad(skinNormal,i,0);
 if(i32(.5*normal.w)!=2){return base;}
 let size=textureDimensions(skinNormal);let z=skinDistance(i,vec2f(size));
 let direction=skinInfo[0];let bounds=vec4i(skinInfo[1]);let stepMM=direction.xy/max(.05,z);let radius=length(stepMM);
 // Negative strength identifies the live scripted lead. Keep the
 // physical kernel in internal pixels. The display size controls only its blend.
 let shot61=direction.w<0.;
 if(!shot61&&radius*6.<1.5){return base;}
 let blend61=radius*6.*max(1.,env.display.y/f32(size.y));
 var sum=kernel[0].rgb*base.rgb;var wt=kernel[0].rgb;
 let n=normalize(normal.xyz*2.-1.);
 for(var j=1;j<17;j++){
  let k=kernel[j];let r=abs(k.w);
  let span61=radius*r;
  if(!shot61&&span61<.5){sum+=k.rgb*base.rgb;wt+=k.rgb;continue;}
  var delta61=k.w*stepMM;
  var frac61=1.;
  if(shot61&&span61<1.){
   // Adjacent-sample interpolation below one pixel, not an enlarged radius.
   // The two axes are orthogonal. The nearest valid tap still needs the
   // original actor, class, depth and normal tests (including the sparse RT).
   frac61=span61/max(1.,length(round(delta61/max(.00001,span61))));
   let centre61=k.rgb*(1.-frac61);
   sum+=centre61*base.rgb;wt+=centre61;
   if(frac61<.001){continue;}
   delta61/=span61;
  }
  let tap=clamp(i+vec2i(round(delta61)),vec2i(0),vec2i(size)-1);
  if(any(tap<bounds.xy)||any(tap>=bounds.zw)){continue;}
  let g=textureLoad(skinNormal,tap,0);if(i32(g.w*.5)!=2||textureLoad(speakerMask,tap,0).w!=1.){continue;}
  let dz=(skinDistance(tap,vec2f(size))-z)*direction.z;
  let excess=sqrt(r*r+dz*dz)-r;
  var w=(k.rgb*frac61)*exp(-excess/(3.*vec3f(.444,.0987,.0595)));
  if(r>1.){w*=smoothstep(-.25,.55,dot(n,normalize(g.xyz*2.-1.)));}
  sum+=w*textureLoad(skinFrame,tap,0).rgb;wt+=w;
 }
 let mixK=abs(direction.w)*select(smoothstep(3.,9.,radius*6.),
                                 max(smoothstep(3.,9.,blend61),.08*smoothstep(.8,2.9,blend61)),shot61);
 return vec4f(mix(base.rgb,sum/wt,mixK),base.a);
}
`;
const lightingCode=shared+`
@group(0) @binding(1) var g0:texture_2d<f32>;
@group(0) @binding(2) var g1:texture_2d<f32>;
@group(0) @binding(3) var g2:texture_2d<f32>;
@group(0) @binding(4) var zbuf:texture_depth_2d;
@group(0) @binding(5) var shadowZ:texture_depth_2d;
@group(0) @binding(6) var skyLut:texture_2d<f32>;
@group(0) @binding(7) var linearSky:sampler;
@group(0) @binding(8) var contactAO:texture_2d<f32>;
fn skyCol(d:vec3f)->vec3f{
 let e=asin(clamp(d.y,-1.,1.))/(pi*.5);
 let uv=vec2f(atan2(d.x,d.z+1.e-8)/(2.*pi)+.5,.5+.5*sign(e)*sqrt(abs(e)));
 return textureSampleLevel(skyLut,linearSky,uv,0.).rgb;
}
fn skyAmb(n:vec3f)->vec3f{
 var a=skyCol(normalize(n+vec3f(0,.6,0)))+skyCol(normalize(n+vec3f(.9,.7,.2)));
 a+=skyCol(normalize(n+vec3f(-.6,.7,.7)))+skyCol(normalize(n+vec3f(-.3,.7,-.9)));
 let ground=vec3f(.13,.115,.075)*(env.sunRGB.xyz*max(env.sun.y,.05)*.32+a*.2);
 return mix(ground,a*.25,sat(n.y*.5+.62));
}
// No change to the lobe or horizon transition. Skip only LUT reads
// with exactly zero weight. skyCol uses explicit LOD, not derivatives.
override reflect123:bool=false;
fn envAt(r:vec3f,ro:f32,up:vec3f)->vec3f{
 let gr=(env.sunRGB.xyz*max(env.sun.y,0.)*.24+up*1.1)*vec3f(.150,.128,.062);
 let hz=(up*.55+env.sunRGB.xyz*.02)*vec3f(.30,.31,.24);
 let w=.05+.75*ro;
 let low=mix(hz,gr,1.-smoothstep(-.14-ro*.4,.02,r.y));
 let horizon=smoothstep(.10-w,.10+w,r.y);
 if(reflect123 && horizon==0.){return low;}
 let blur=smoothstep(.15,.75,ro);
 var sharp=vec3f(0.);
 var broad=vec3f(0.);
 if(!reflect123 || blur<1.){sharp=skyCol(normalize(vec3f(r.x,max(r.y,0.)+.02,r.z)));}
 if(!reflect123 || blur>0.){broad=skyAmb(normalize(r+vec3f(0,.15,0)))*1.25;}
 return mix(low,mix(sharp,broad,blur),horizon);
}

struct LightStage { clip:mat4x4f, rest:array<vec4f,11>, info:vec4f }
@group(1) @binding(0) var sunZ1:texture_depth_2d;
@group(1) @binding(1) var sunZ2:texture_depth_2d;
@group(1) @binding(2) var sunZ3:texture_depth_2d;
@group(1) @binding(3) var<uniform> sun0:LightStage;
@group(1) @binding(4) var<uniform> sun1:LightStage;
@group(1) @binding(5) var<uniform> sun2:LightStage;
@group(1) @binding(6) var<uniform> sun3:LightStage;
fn lightSpace(i:i32,p:vec3f)->vec3f{
 var h:vec4f;
 switch i {
  case 0:{h=sun0.clip*vec4f(p,1.);}
  case 1:{h=sun1.clip*vec4f(p,1.);}
  case 2:{h=sun2.clip*vec4f(p,1.);}
  default:{h=sun3.clip*vec4f(p,1.);}
 }
 return vec3f(h.xy*vec2f(.5,-.5)+.5,h.z);
}
fn lightInfo(i:i32)->vec4f{
 switch i {
  case 0:{return sun0.info;}
  case 1:{return sun1.info;}
  case 2:{return sun2.info;}
  default:{return sun3.info;}
 }
}
fn shRaw(i:i32,uv:vec2f)->f32{
 let sz=vec2i(select(textureDimensions(shadowZ),textureDimensions(sunZ3),i==3));
 let q=clamp(vec2i(uv*vec2f(sz)),vec2i(0),sz-vec2i(1));
 switch i {
  case 0:{return textureLoad(shadowZ,q,0);}
  case 1:{return textureLoad(sunZ1,q,0);}
  case 2:{return textureLoad(sunZ2,q,0);}
  default:{return textureLoad(sunZ3,q,0);}
 }
}
fn shStage(p:vec3f,k:f32)->i32{
 for(var i=0;i<4;i++){
  let s=lightSpace(i,p);let a=abs(s.xy-.5);
  if(max(a.x,a.y)<select(k,.485,i==3)&&s.z<1.){return i;}
 }
 return -1;
}
fn fogVis(p:vec3f)->f32{
 let i=shStage(p,.485);
 if(i<0){return 1.;}
 let s=lightSpace(i,p);return step(s.z-.0006,shRaw(i,s.xy));
}
// Return (direct light fraction, distance to mean blocker in metres).
fn pcss(p:vec3f,n:vec3f,L:vec3f,rnd:f32,taps:i32,cloth:bool)->vec2f{
 let i=shStage(p,.485-.06*rnd);
 if(i<0){return vec2f(1.,0.);}
 let cdata=lightInfo(i);let tx=cdata.z;let invR=cdata.x;
 let size=f32(select(textureDimensions(shadowZ).x,textureDimensions(sunZ3).x,i==3));
 let slope=1.-sat(dot(n,L));
 let biasTexel=tx*select(1.,clamp(size/4096.,.5,1.),cloth);
 let s=lightSpace(i,p+n*biasTexel*(.65+2.*slope)+L*biasTexel*.5);
 let bias=biasTexel*.7*invR;let ang=rnd*6.2831853;
 let search=clamp(.8/tx,2.5,14.)/size;
 var sum=0.;var cnt=0.;
 for(var j=0;j<6;j++){
  let r=sqrt((f32(j)+.5)/6.);let a=f32(j)*2.399963+ang;
  let z=shRaw(i,s.xy+vec2f(cos(a),-sin(a))*r*search);
  if(z<s.z-bias){sum+=z;cnt+=1.;}
 }
 if(cnt<.5){return vec2f(1.,0.);}
 let gap=(s.z-sum/cnt)/invR;
 let pen=clamp(gap*.015*(1.+env.film.y*2.4)/tx,1.1,16.)/size;
 var lit=0.;
 for(var j=0;j<taps;j++){
  let r=sqrt((f32(j)+.5)/f32(taps));let a=f32(j)*2.399963+ang;
  lit+=step(s.z-bias*(1.+r*2.),shRaw(i,s.xy+vec2f(cos(a),-sin(a))*r*pen));
 }
 lit/=f32(taps);
 if(i==3){let v=abs(lightSpace(3,p).xy-.5);lit=mix(lit,1.,smoothstep(.462,.482,max(v.x,v.y)));}
 return vec2f(lit,gap);
}
// Data coordinates are the original world X,Z and the same repeated 3D noise.
struct Air {
  nearMap:vec4f, farMap:vec4f, bank:vec4f, bankD:vec4f, cloud:vec4f,
  sunPatch:vec4f, close:vec4f, flow:vec4f, counts:vec4f, skin:vec4f, skin2:vec4f, viewProj:mat4x4f, fires:array<vec4f,12>,${cloud50?"cast50:vec4f,":""}
}
@group(0) @binding(9) var<uniform> air:Air;
@group(0) @binding(10) var noiseField:texture_3d<f32>;
@group(0) @binding(11) var noiseFilter:sampler;
fn turbulence(p:vec3f)->vec4f{return textureSampleLevel(noiseField,noiseFilter,p,0.);}
fn cloudDens(p:vec3f,fine:bool)->f32{
 let q=p+vec3f(air.flow.x,0.,air.flow.y)*air.cloud.z*14.;
 let h=sat((p.y-1500.)/1300.);
 let shape=smoothstep(0.,.18,h)*(1.-smoothstep(.35,1.,h));
 let big=turbulence(q*vec3f(1.,1.4,1.)/7800.);
 let n=mix(big.r,big.a,air.cloud.w)*(.68-.15*air.cloud.w)+turbulence(q*vec3f(1.,1.2,1.)/2700.+.3).g*(.32+.15*air.cloud.w);
 var d=(n-(1.-air.cloud.x))*shape;
 if(fine&&d>0.){d-=(1.-turbulence(q/620.).b)*.10;}
 return sat(d*3.4);
}
@fragment fn cloudMap(@builtin(position) px:vec4f)->@location(0) f32 {
 let g=${cloud50?(cloud50.blend?'(vec2f(px.x/1024.,fract(px.y/1024.))-.5-air.cast50.xy)':'(px.xy/1024.-.5-air.cast50.xy)'):'(px.xy/1024.-.5)'}*40000.;let ly=max(env.sun.y,.12);let k=env.sun.xz/ly;
 var od=0.;
 for(var i=0;i<16;i++){
   let y=1500.+(f32(i)+.5)*81.25;
   let xz=g+k*(y-120.);od+=cloudDens(vec3f(xz.x,y,xz.y),true);
 }
 od*=.0068*81.25*min(1./ly,2.);
 return max(exp(-od),.18*exp(-.25*od));
}
// Full internal resolution, one ray ending at each G-buffer depth. No half-grid lerp.
@group(0) @binding(12) var nearLand:texture_2d<f32>;
@group(0) @binding(13) var farLand:texture_2d<f32>;
@group(0) @binding(14) var clampAir:sampler;
@group(0) @binding(15) var cloudGround:texture_2d<f32>;
@group(0) @binding(16) var smokeField:texture_2d<f32>;
fn localLight(p:vec3f,L:vec3f)->f32{
 if(air.cloud.y<=0.){return 1.;}
 let g=(p.xz+L.xz*((120.-p.y)/max(L.y,.12)))/40000.;
 ${cloud50?.blend?`let uv50=clamp(g+.5+air.cast50.xy,vec2f(.5/1024.),vec2f(1.-.5/1024.));
 let weight50=1.-abs(1.-abs(max(air.cast50.z-uv50.y,-air.cast50.w)));
 let map=mix(textureSampleLevel(cloudGround,clampAir,vec2f(uv50.x,.5*uv50.y),0.).r,textureSampleLevel(cloudGround,clampAir,vec2f(uv50.x,.5*uv50.y+.5),0.).r,weight50);`:`let map=textureSampleLevel(cloudGround,clampAir,g+.5${cloud50?'+air.cast50.xy':''},0.).r;`}
 return mix(1.,mix(map,.75,smoothstep(.46,.5,max(abs(g.x),abs(g.y)))),air.cloud.y);
}
fn sunlit(p:vec3f,L:vec3f)->f32{
 var s=localLight(p,L);
 if(air.sunPatch.w>0.){let k=1.-smoothstep(.75,1.35,length(p.xz-air.sunPatch.xy)/air.sunPatch.z);s=mix(s,mix(.5*s,1.,k),air.sunPatch.w);}
 return 1.-(1.-s)*(1.-air.close.x*(1.-smoothstep(air.close.y,air.close.z,distance(p,env.eye.xyz))));
}
fn fogGround(p:vec3f)->f32{
 let uv=p.xz/air.nearMap.xy+.5;
 if(all(abs(uv-.5)<vec2f(.5))){return textureSampleLevel(nearLand,clampAir,uv,0.).r;}
 return textureSampleLevel(farLand,clampAir,(p.xz-air.farMap.xy)/air.farMap.zw,0.).r;
}
fn integrate(dir:vec3f,dist:f32,sky:bool,rnd:f32,amb:vec3f)->vec4f{
 let mu=dot(dir,env.sun.xyz);
 let hor=skyCol(normalize(vec3f(dir.x,.06,dir.z)));
 let ins=env.sunRGB.rgb*((hg(mu,.62)*.65+hg(mu,-.15)*.35)*3.3);
 let diffuse=mix(hor*.9,amb,.55)*.82;
 let tMax=select(min(dist,15000.),15000.,sky);
 let N=i32(air.counts.x)+select(0,56,air.bank.w>0.);
 let low=clamp(select(100.,64.,air.bank.w>0.)/max(-dir.y,.012),0.,tMax);
 var ts=select(tMax-low,0.,sky||tMax-low<tMax*.3);
 var n1=select(0,i32(f32(N)*.28),ts>0.);
 if(sky&&dir.y>0.){ts=min(clamp(34./max(dir.y,.03),20.,700.),tMax*.2);n1=i32(f32(N)*.34);}
 let drift=vec3f(air.flow.x,0.,air.flow.y)*air.flow.z;
 var trans=1.;var lum=vec3f(0);var t0=0.;
 for(var i=0;i<N;i++){
  var t1=0.;
  if(i<n1){t1=ts*f32(i+1)/f32(n1);}
  else{let f=f32(i+1-n1)/f32(N-n1);t1=ts+(tMax-ts)*select(f*f*.93+f*.07,f,n1>0&&!sky);}
  let ds=t1-t0;let t=t0+ds*rnd;t0=t1;
  let p=env.eye.xyz+dir*t;
  var hz=env.fog.x*exp(-max(p.y-60.,0.)/max(env.fog.w,.001));
  var mist=0.;var bank=0.;
  if(env.fog.y>0.||env.film.w>0.){
   let agl=p.y-fogGround(p);
   if(env.film.w>0.&&agl<260.){
    let q=p+drift*1.5;
    let n=turbulence(q*vec3f(1.,2.4,1.)/330.).r*.65+turbulence(q*vec3f(1.,2.,1.)/88.+.6).g*.35;
    hz+=env.film.w*exp(-max(agl,0.)/(16.+44.*n))*(.25+1.5*smoothstep(.30,.72,n))*smoothstep(4.,26.,t);
   }
   if(env.fog.y>0.){
    let y=agl-4.;
    if(y<env.fog.z*4.){
     let q=p+select(drift,vec3f(air.flow.x,0.,air.flow.y)*air.bankD.z,air.bank.w==0.&&air.bankD.z>=0.)*2.2;
     let n=turbulence(q*vec3f(1.,2.6,1.)/760.).r*.7+turbulence(q*vec3f(1.,2.,1.)/170.+.4).g*.42;
     let top=env.fog.z*(.45+1.15*n);mist=env.fog.y*(1.-smoothstep(top*.25,top,y))*(.35+.95*n);
    }
    if(air.bank.w>0.&&y<air.bank.z*5.){
     let u=dot(p.xz-air.bank.xy,air.bankD.xy);
     let g=sat((u-air.bankD.z)/air.bankD.w);
     if(g>0.){
      let e=vec2f(u,dot(p.xz-air.bank.xy,vec2f(-air.bankD.y,air.bankD.x)))+drift.zx*1.6;
      let b=turbulence(vec3f(e.x/620.,e.y/1700.,.31)).r*.66+turbulence(vec3f(e.x/210.,e.y/520.,.63)).r*.40;
      let w=turbulence(p*vec3f(1.,1.6,1.)/140.+air.flow.z*.004).r;
      let k=smoothstep(.36,.80,b);let pt=turbulence(vec3f(e.x/260.,e.y/330.,.17)).g;let h=air.bank.z*(.55+1.1*k)*(.6+.8*w);
      bank=air.bank.w*g*g*(.22+.85*k)*(.35+1.3*smoothstep(.25,.75,pt))*exp(-max(y+4.,0.)/h);mist+=bank;
     }
    }
   }
  }
  var smoke=0.;var dust=0.;var lit=1.;
  let uv=p.xz/air.nearMap.xy+.5;
  if(air.flow.w>0.&&all(abs(uv-.5)<vec2f(.5))){
   let intensity=textureSampleLevel(smokeField,clampAir,uv,0.);
   if(intensity.r>.002||intensity.a>.002){
    let surface=textureSampleLevel(nearLand,clampAir,uv,0.).g;
    let y=p.y-surface;
    let time=air.flow.z;
    if(intensity.r>.002&&y<90.){
     let width=max(intensity.b/intensity.r,3.);let h=(y-intensity.g/intensity.r)/width;
     let q=p+drift*1.1;
     let n=turbulence(q/120.).r*.62+turbulence(q/37.+vec3f(0,-time*.012,0)).r*.30+turbulence(q/15.+vec3f(0,-time*.03,0)).b*.26;
     let q2=exp(-h*h)*min(intensity.r,2.2);
     let e=turbulence(q/6.5+vec3f(time*.02,-time*.05,0)).r;
     let thr=.80-min(q2*.13,.26);
     smoke=q2*smoothstep(thr,thr+.30,n+(e-.5)*.22)*.021*mix(.30,1.,smoothstep(6.,55.,t));
     if(smoke>1.e-5){
      var od=0.;
      for(var j=1;j<=2;j++){
       let a=f32(j*j)*7.;let q3=p+env.sun.xyz*a;
       let z=textureSampleLevel(smokeField,clampAir,q3.xz/air.nearMap.xy+.5,0.);
       if(z.r>.002){
        let h3=(q3.y-surface-z.g/z.r)/max(z.b/z.r,3.);
        let u=q3+drift*1.1;
        od+=exp(-h3*h3)*min(z.r,2.2)*smoothstep(.34,.72,turbulence(u/37.+vec3f(0,-time*.012,0)).r)*a;
       }
      }
      lit=exp(-od*.085);
     }
    }
    if(intensity.a>.002&&y<14.){
     dust=(1.-exp(-intensity.a*1.15))*mix(.45,1.,smoothstep(4.,40.,t))*exp(-y*y/22.)*.022*turbulence(p/21.+vec3f(time*.02,0,0)).g;
    }
   }
  }
  smoke*=air.flow.w;dust*=air.flow.w;
  let sg=hz+mist+smoke+dust;if(sg<1.e-7){continue;}
  var vis93=1.;
  if(!(env.sun.w>.5&&sky&&smoke+dust<=0.)){vis93=fogVis(p);}
  let sh=vis93*localLight(p,env.sun.xyz);
  let color=(hz*vec3f(.86,.93,1.)+(mist-bank)*vec3f(.97,.985,1.)+bank*vec3f(.70,.67,.60)+smoke*mix(vec3f(.52,.55,.60),vec3f(.76,.74,.70),lit)+dust*vec3f(.78,.62,.42))/sg;
  let beer=mix(1.,.62,sat((smoke+mist)*40.))*mix(1.,.16+.95*lit,smoke/sg);
  let S=color*(ins*sh*beer+diffuse*mix(1.,.62+.38*lit,smoke/sg));
  let atten=exp(-sg*ds);lum+=trans*S*(1.-atten);trans*=atten;
  if(trans<.004){trans=0.;break;}
 }
 if(air.counts.y>0.&&sky&&trans>.01&&dir.y>.012){
  let a=(1500.-env.eye.y)/dir.y;let b=min((2800.-env.eye.y)/dir.y,a+14000.);
  let ds=(b-a)/air.counts.y;var ct=1.;var cl=vec3f(0);
  let ph=hg(mu,.72)*.6+hg(mu,-.2)*.45;
  for(var i=0;i<i32(air.counts.y);i++){
   let p=env.eye.xyz+dir*(a+(f32(i)+rnd)*ds);let de=cloudDens(p,true);if(de<=0.){continue;}
   var od=0.;
   for(var j=0;j<4;j++){let v=f32(j);od+=cloudDens(p+env.sun.xyz*(60.+v*v*85.),false)*(60.+v*85.);}
   let S=env.sunRGB.rgb*ph*2.4*(exp(-od*.011)+.28*exp(-od*.0028))*(1.-.6*exp(-de*7.))+mix(amb,hor,.35)*(.55+.5*sat((p.y-1500.)/1300.));
   let al=exp(-de*ds*.0068);cl+=ct*S*(1.-al);ct*=al;if(ct<.01){break;}
  }
  lum+=trans*mix(hor*(1.-ct),cl,exp(-a/30000.));trans*=ct;
 }
 return vec4f(lum,trans);
}
@group(0) @binding(17) var baseField:texture_2d<f32>;
@group(0) @binding(18) var<uniform> gridFog:vec4u;
fn frameDepth(cell:vec2i)->f32{
 let dim=vec2i(textureDimensions(zbuf));
 let k=clamp(cell,vec2i(0),vec2i(gridFog.xy)-1);
 // WebGL Y=0 is the lower edge. Explicitly select the texel above an even 2x centre.
 let f=(vec2f(k)+.5)/vec2f(gridFog.xy);
 var ix=vec2i(f*vec2f(dim));
 // Resolve the lower-left texel convention at exact depth boundaries.
 // ceil((2*k.y+1)*dim.y/(2*grid.y))-1, no subtraction of nearly equal floats.
 ix.y=i32(((2u*u32(k.y)+1u)*u32(dim.y)-1u)/(2u*gridFog.y));
 if(all(dim==vec2i(gridFog.xy)*2)||gridFog.z==1u){ix=vec2i(k.x*2+1,dim.y-2-(i32(gridFog.y)-1-k.y)*2);}
 return textureLoad(zbuf,clamp(ix,vec2i(0),dim-1),0);
}
@fragment fn coarseField(@builtin(position) frag:vec4f)->@location(0) vec4f{
 let uv=frag.xy/vec2f(gridFog.xy);
 let d=frameDepth(vec2i(frag.xy));let sky=d<=0.;
 let ray=env.inv*vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),d,1.);
 let r=ray.xyz/max(1.e-7,ray.w)-env.eye.xyz;
 let coord=vec2f(frag.x,f32(gridFog.y)-frag.y)+5.588238*(env.opts.z%64.);
 let rnd=fract(52.9829189*fract(dot(coord,vec2f(.06711056,.00583715))));
 return integrate(normalize(r),length(r),sky,select(rnd,.5,env.sun.w>.5),skyAmb(vec3f(0,1,0)));
}
fn reconstruct(base:vec3f,dir:vec3f,dist:f32,sky:bool,rnd:f32,amb:vec3f,uv:vec2f,dc:f32)->vec3f{
 let dim=vec2i(gridFog.xy);
 if(gridFog.z==2u){
  let full=textureLoad(baseField,vec2i(uv*vec2f(dim)),0);
  return base*full.a+full.rgb;
 }
 let p=uv*vec2f(dim)-.5;
 let f=fract(p);let cell=vec2i(floor(p));let z0=max(1.e-7,dc);
 var sum=vec4f(0);var total=0.;var worst=0.;
 for(var i=0;i<4;i++){
  let delta=vec2i(i&1,i>>1);let k=clamp(cell+delta,vec2i(0),dim-1);
  let d=frameDepth(k);let z1=max(1.e-7,d);
  worst=max(worst,select(abs(z1-z0)/max(z1,z0),1.,(d<=0.)!=sky));
  let t=select(1.-f,f,delta==vec2i(1));
  let w=t.x*t.y/(.02+abs(z0/z1-1.))+.00001;
  sum+=textureLoad(baseField,k,0)*w;total+=w;
 }
 var field=sum/total;
 if(gridFog.z==1u&&worst>.045){field=integrate(dir,dist,sky,rnd,amb);}
 return base*field.a+field.rgb;
}


// 33f62b9 contact() in view space, top-left UV, original 0..1 reversed depth.
fn occlusion(p:vec3f,L:vec3f,rnd:f32,dist:f32)->f32{
 let extent=clamp(dist*.028,.25,14.);
 let count=i32(air.counts.z);
 let size=vec2i(textureDimensions(zbuf));
 let rev=env.opts.x>.5;
 for(var i=0;i<count;i++){
  let t=extent*(f32(i)+rnd+.15)/air.counts.z;
  let targetP=p+L*t;let clip=air.viewProj*vec4f(targetP,1.);
  if(clip.w<=0.){break;}
  let ndc=clip.xy/clip.w;
  if(any(abs(ndc)>vec2f(1.))){break;}
  let uv=ndc*vec2f(.5,-.5)+.5;
  let depth=textureLoad(zbuf,clamp(vec2i(uv*vec2f(size)),vec2i(0),size-1),0);
  let src=env.inv*vec4f(ndc,select(depth*2.-1.,depth,rev),1.);
  let z=distance(src.xyz/max(src.w,1.e-7),env.eye.xyz);
  let l=distance(targetP,env.eye.xyz);
  if(l>z+dist*.0006+.01&&l<z+extent*.45){return 1.-sat(1.4-t/extent*.9);}
 }
 return 1.;
}
fn lobe(m:f32,nv:f32,nl:f32,ro:f32)->f32{
 let a=ro*ro;let a2=a*a;let q=m*m*(a2-1.)+1.;let k=a*.5;
 return a2/(pi*q*q+1.e-6)*.25/((nv*(1.-k)+k)*(nl*(1.-k)+k)+1.e-4);
}
@fragment fn lighting(@builtin(position) pixel:vec4f)->@location(0) vec4f{
 let q=vec2i(pixel.xy);let uv=pixel.xy/vec2f(textureDimensions(g0));
 let z=textureLoad(zbuf,q,0);let rev=env.opts.x>.5;
 let sky=select(z>=1.,z<=0.,rev);
 // Main depth is reversed [0,1], with an optional WebGL [-1,1] forward fallback.
 let h=env.inv*vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),select(z*2.-1.,z,rev),1.);
 let P=h.xyz/max(1.e-7,h.w);
 let V=normalize(env.eye.xyz-P);let L=env.sun.xyz;let sun=env.sunRGB.rgb;let mu=dot(-V,L);
 let rangeP=distance(P,env.eye.xyz);
 let phase93=select(env.opts.z,0.,env.sun.w>.5&&rangeP>160.);
 let coord=vec2f(pixel.x,f32(textureDimensions(g0).y)-pixel.y)+5.588238*(phase93%64.);
 let rnd=fract(52.9829189*fract(dot(coord,vec2f(.06711056,.00583715))));
 if(sky){
  let disk=.0016/(1.0006-min(mu,1.)+.004)*.12+smoothstep(.99994,.99997,mu)*60.;
  return vec4f(reconstruct(skyCol(-V)+sun*disk,-V,26000.,true,rnd,skyAmb(vec3f(0,1,0)),uv,z),1.);
 }
 let a=textureLoad(g0,q,0);let b=textureLoad(g1,q,0);let vel=textureLoad(g2,q,0);
 let N=normalize(b.xyz*2.-1.);let H=normalize(V+L);let alb=a.rgb*a.rgb;
 let nl=dot(N,L);let nv=max(dot(N,V),.02);let nh=sat(dot(N,H));let cls=i32(b.w*.5);
 let skin=cls==2;let lacquer=cls==3;let silk=cls==4;
 let coat=select(0.,vel.z,lacquer);let tr=select(sat(vel.z),0.,lacquer);
 // S11: stock leaf class in floating-point G1.a (2 + roughness).
 let s11Leaf=b.w>=2. && b.w<4.;
 let ro=max(.04,b.w-f32(cls)*2.);let water=a.a>.99&&cls==0;
 let me=select(a.a,0.,skin||water);let dif=alb*(1.-me);
 let F0=mix(vec3f(select(.04,mix(.04,.028,air.skin.z),skin)),alb,me);
 let alpha=ro*ro;let a2=alpha*alpha;let term=nh*nh*(a2-1.)+1.;
 let D=a2/(pi*term*term+1.e-6);let k=alpha*.5;
 let G=1./(4.*(nv*(1.-k)+k)*(max(nl,0.)*(1.-k)+k)+1.e-4);
 let F=F0+(1.-F0)*pow(1.-sat(dot(H,V)),5.);
 let wrap=mix(max(nl,0.),sat((nl+.45)/1.45),tr*.7);
 var sh=0.;
 if(nl>0.||tr>0.){
  let psh=pcss(P,N,L,rnd,i32(sun0.info.y),abs(tr-.72)<.001);sh=psh.x;
  if(s11Leaf&&sh<1.){sh=mix(.50*exp(-max(psh.y,0.)*.42),1.,sh);}
  sh*=sunlit(P,L);
 }
 let ao=mix(textureSampleLevel(contactAO,clampAir,uv,0.).x,1.,select(0.,.40,s11Leaf));
 if(sh>.01&&rangeP<900.&&air.counts.z>.5){
  let a=occlusion(P+N*rangeP*.0008,L,rnd,rangeP);
  sh*=select(a,mix(1.,a,.35),s11Leaf);
 }
 var c=(dif/pi*wrap+min(D*G,30.)*F*max(nl,0.)*select(1.,.30,s11Leaf))*sun*sh*(1.-.12*env.film.y);
 var fc=0.;
 let skinGain=sat((air.skin2.z-1.)/.76)*(1.-smoothstep(9.,22.,rangeP));
 if(skin){
  let w3=vec3f(.27,.14,.09)+skinGain*vec3f(.34,.116,.048);let q3=clamp((nl+w3)/(1.+w3),vec3f(0),vec3f(1));
  let s3=mix(vec3f(sh),pow(vec3f(max(sh,.001)),vec3f(.76,.95,1.)-skinGain*vec3f(.31,.105,.04)),.85);
  let shine=(min(lobe(nh,nv,max(nl,0.),min(1.,ro*(1.12-.09*skinGain))),30.)*(.8-.11*skinGain)+min(lobe(nh,nv,max(nl,0.),ro*(.62-.065*skinGain)),30.)*(.2+.11*skinGain))*(1.+.38*skinGain);
  c=(dif/pi*q3*q3*(1.+w3)*s3+shine*F*sh*max(nl,0.))*sun*(1.-.12*env.film.y);
  let thick=a.a*40.;
  if(thick<22.&&nl<.35&&air.skin.y>0.){
   let so=pcss(P+L*(thick*.001*air.skin2.w+sun0.info.z*2.5),L,L,rnd,4,false).x;
   if(so>.01){c+=dif/pi*sun*exp(-vec3f(.272,.732,1.465)*thick*(1.-.31*skinGain))*vec3f(1.,.82,.70)*(1.+.85*skinGain)*so*sunlit(P,L)*sat(.35-nl)/1.35*1.6*smoothstep(-.05,.55,mu)*air.skin.y*(1.-.12*env.film.y);}
  }
 }
 if(coat>0.){
  let a2c=.030*.030;let u=nh*nh*(a2c-1.)+1.;
  let dc=a2c/(pi*u*u+1.e-6);
  let fh=.045+.955*pow(1.-sat(dot(H,V)),5.);
  c+=min(dc*G,90.)*fh*sun*sh*max(nl,0.)*(1.-.12*env.film.y)*coat;
  fc=(.045+.955*pow(sat(1.-nv),5.))*coat;c*=1.-fc;
 }
 if(silk){let sheen=(dif*1.6+.012)*pow(sat(1.-nv),2.6);c+=sheen*sun*sh*sat(nl*.7+.3)*.32;}
 if(s11Leaf){
  c+=dif*tr*sun*sh*(pow(sat(mu),4.)*.62+.20*sat(-nl))*vec3f(1.12,1.06,.62);
 }else{
  c+=dif*tr*sun*sh*(pow(sat(mu),5.)*.55+.12*sat(-nl))*vec3f(1.15,1.05,.55);
 }
 let amb=skyAmb(N)*1.4;
 var aoc=mix(vec3f(ao),1.-(1.-ao)*(1.-alb*.7),.6);
 if(skin){aoc=mix(aoc,pow(vec3f(max(ao,.02)),vec3f(.78,.96,1.04)-skinGain*vec3f(.29,.105,.035)),.7*air.skin.w);aoc*=1.+skinGain*(1.-sat(nl))*vec3f(.17,.044,.014);}
 c+=dif*aoc*mix(amb,mix(vec3f(dot(amb,vec3f(.25,.6,.15))),amb,.60)*1.42,env.film.y);
 let up=skyAmb(vec3f(0,1,0));
 let R=reflect(-V,N);let eb=F0+(max(vec3f(1.-ro),F0)-F0)*pow(max(0.,1.-nv),5.);
 var reflected=vec3f(0.);
 if(water){reflected=skyCol(normalize(vec3f(R.x,abs(R.y)+.01,R.z)))*.6;}
 else{reflected=envAt(R,ro,up);if(fc>0.){c+=envAt(R,.12,up)*fc*mix(ao,1.,.25);}}
 c+=reflected*eb*mix(ao*ao,1.,select(0.,.8,water))*select(1.,.35,s11Leaf)*(1.-ro*.75);
 for(var i=0;i<12;i++){
  let f=air.fires[i];if(f.w<=0.){break;}
  let delta=f.xyz-P;let r2=dot(delta,delta);
  if(r2<900.){c+=dif*vec3f(1.,.42,.12)*f.w*(.3+.7*sat(dot(N,delta*inverseSqrt(max(r2,1.e-9)))))/(1.+r2*.35)*(1.-smoothstep(300.,900.,r2));}
 }
 if(env.fill.w>0.){
  let dir=normalize(env.fillAt.xyz-P);
  let w=sat((dot(N,dir)+.35)/1.35);
  let fl=mix(vec3f(dot(sun,vec3f(.3,.6,.1))),sun,.45)*env.fill.w*(1.-smoothstep(1.8,5.2,distance(P,env.fill.xyz)));
  c+=fl*(F0*.05*pow(sat(dot(N,normalize(dir+V))),24.)*(1.-ro)+dif/pi*w*w*(.45+.55*ao));
 }
 let off=max(abs(P.x)-air.nearMap.x*.5,abs(P.z)-air.nearMap.y*.5);
 if(off>6000.){c=mix(c,skyCol(normalize(vec3f(-V.x,.015,-V.z))),1.-exp(-(off-6000.)/16000.));}
 c=reconstruct(c,-V,rangeP,false,rnd,up,uv,z);
 return vec4f(clamp(c,vec3f(0.),vec3f(60000.)),1.);
}
`;
// Compute field pass only. Keep the PCSS receiver, edge repair, sky, history and smoke paths unchanged.
// Same half float height channels as fieldImage, once at initialization.
function ceiling124(tex,near){
 const a=tex.value.image.data;
 if(!(a instanceof Uint16Array)||!a.length||a.length%4)throw Error('Fog height format');
 let hi=0;
 for(let i=0;i<a.length;i+=4){
  const h=a[i+1],g=near?a[i]:0;
  if((h&31744)===31744||(g&31744)===31744)throw Error('Fog height range');
  if(h<32768&&h>hi)hi=h;
  if(g<32768&&g>hi)hi=g;
 }
 return Math.ceil((1+(hi&1023)/1024)*2**((hi>>10)-15))+120;
}
function field52(code,mode,short113=false,cap115=false,surface116=false,head124=null){
 const edit=(a,b)=>{
  if(!code.includes(a))throw Error('Incompatible field shader');
  code=code.replace(a,()=>b);
 };
 if(surface116){
  // nearLand is RG16F. The ground mist uses R, splats use G from the same UV.
  // Keep the far path and only read G on demand when there was no fog lookup.
  edit(`  if(env.fog.y>0.||env.film.w>0.){
   let agl=p.y-fogGround(p);`,`  let uv=p.xz/air.nearMap.xy+.5;
  let near116=all(abs(uv-.5)<vec2f(.5));
  let ground116=env.fog.y>0.||env.film.w>0.;
  var surface=0.;
  if(ground116){
   var land116=0.;
   if(near116){
    let rg=textureSampleLevel(nearLand,clampAir,uv,0.).rg;
    land116=rg.r;surface=rg.g;
   }else{land116=textureSampleLevel(farLand,clampAir,(p.xz-air.farMap.xy)/air.farMap.zw,0.).r;}
   let agl=p.y-land116;`);
  // Smoke only contributes below 90 m, dust below 14 m above this G surface.
  edit(`  let uv=p.xz/air.nearMap.xy+.5;
  if(air.flow.w>0.&&all(abs(uv-.5)<vec2f(.5))){`,
       '  if(air.flow.w>0.&&near116&&(!ground116||p.y-surface<90.)){');
  edit('    let surface=textureSampleLevel(nearLand,clampAir,uv,0.).g;',
       '    if(!ground116){surface=textureSampleLevel(nearLand,clampAir,uv,0.).g;}');
 }
 if(cap115){
  // Filtered rgba8unorm noise is bounded by 1. Thus top/fog.z <=
  // .45 + 1.15*(.70 + .42) = 1.738. Keep headroom and leave bank independent.
  edit('if(y<env.fog.z*4.){','if(y<env.fog.z*1.75){');
 }
 if(short113){
  // Only short opaque rays. With no bank and tMax < 64 m, low==tMax,
  // ts==n1==0. Preserve the sky, distant split, film mist and all grid sizes.
  // Fractional count keeps the old sample positions continuous at a step
  // transition. Only the last interval shortens to hit the surface exactly.
  edit(' for(var i=0;i<N;i++){\n  var t1=0.;',` let near113=!sky&&air.bank.w<=0.&&env.film.w<=0.&&(N==44||N==28);
 let budget113=select(f32(N),min(f32(N),12.+.5*tMax),near113);
 let steps113=i32(ceil(budget113));
 for(var i=0;i<steps113;i++){
  var t1=0.;`);
  edit('let f=f32(i+1-n1)/f32(N-n1);','let f=min(f32(i+1-n1)/(budget113-f32(n1)),1.);');
 }
 if(head124){
  // High split descending rays, above both surface channels + 120 m.
  // Pair pure haze with the same optical depth and jitter. Evaluate
  // lighting at the extinction centroid. Keep the last 22 intervals.
  edit(' for(var i=0;i<steps113;i++){',` var start124=0;
 if(near113&&N==28&&n1==7&&dir.y< -0.012&&env.eye.y>__NEAR__.&&env.fog.z<=50.&&env.fog.w>=400.&&env.sun.y>.08){
  let h124=ts/7.;
  let dy124=-dir.y*h124;
  let edge124=env.eye.xyz+dir*(h124*6.);
  let inside124=all(max(abs(env.eye.xz),abs(edge124.xz))+2.<air.nearMap.xy*.5);
  let top124=select(__FAR__.,__NEAR__.,inside124);
  let pairs124=i32(clamp((env.eye.y-top124)/(2.*dy124),0.,3.));
  let base124=env.fog.x*exp((60.-env.eye.y)/env.fog.w);
  if(pairs124>0&&base124>=1.e-7){
   let r124=exp(dy124/env.fog.w);
   var mass124=h124*base124*exp(rnd*dy124/env.fog.w)*(1.+r124);
   let center124=rnd+r124/(1.+r124);
   start124=2*pairs124;
   for(var j124=0;j124<start124;j124+=2){
    let pos124=env.eye.xyz+dir*(h124*(f32(j124)+center124));
    let light124=fogVis(pos124)*localLight(pos124,env.sun.xyz);
    let pass124=exp(-mass124);
    clear52+=vec2f(light124,1.)*(trans*(1.-pass124));
    trans*=pass124;
    mass124*=r124*r124;
   }
   t0=ts*f32(start124)/7.;
  }
 }
 for(var i=start124;i<steps113;i++){`.replaceAll('__NEAR__',String(head124.near)).replaceAll('__FAR__',String(head124.far)));
 }
 if(mode==='clip'||mode==='both'){
  // The first covering orthographic cascade already has the exact sample coordinates.
  const stages=['shadowZ','sunZ1','sunZ2','sunZ3'].map((tex,i)=>`
  {
   let h=sun${i}.clip*vec4f(p,1.);
   let s=vec3f(h.xy*vec2f(.5,-.5)+.5,h.z);
   let a=abs(s.xy-.5);
   if(max(a.x,a.y)<.485&&s.z<1.){
    let sz=vec2i(textureDimensions(${tex}));
    let q=clamp(vec2i(s.xy*vec2f(sz)),vec2i(0),sz-vec2i(1));
    return step(s.z-.0006,textureLoad(${tex},q,0));
   }
  }`).join('');
  edit(` let i=shStage(p,.485);
 if(i<0){return 1.;}
 let s=lightSpace(i,p);return step(s.z-.0006,shRaw(i,s.xy));`,stages+'\n return 1.;');
 }
 if(mode==='haze'||mode==='both'){
  // Pure haze has constant albedo and phase. Only its direct visibility varies.
  edit('var lum=vec3f(0);var t0=0.;','var lum=vec3f(0);var t0=0.;var clear52=vec2f(0.);');
  edit('  let color=(hz*',`  let atten=exp(-sg*ds);
  if(mist==0.&&bank==0.&&smoke==0.&&dust==0.){
   clear52+=vec2f(sh,1.)*(trans*(1.-atten));
  }else{
  let color=(hz*`);
  edit('  let atten=exp(-sg*ds);lum+=trans*S*(1.-atten);trans*=atten;',`   lum+=trans*S*(1.-atten);
  }
  trans*=atten;`);
  edit(' if(air.counts.y>0.&&sky',` lum+=vec3f(.86,.93,1.)*(ins*clear52.x+diffuse*clear52.y);
 if(air.counts.y>0.&&sky`);
 }
 return code;
}
// The original 8x8 log luminance meter, fed by a stratified 4x4 box per cell.
// Keeping one scalar in GPU memory avoids a host dependency between views.
const blur21=shared+`
@group(0) @binding(1) var<uniform> blurScale:vec4f;
@group(0) @binding(2) var zMB:texture_depth_2d;
@group(0) @binding(3) var inputMB:texture_2d<f32>;
@group(0) @binding(4) var linearMB:sampler;
@group(0) @binding(5) var velocityMB:texture_2d<f32>;
fn texelMB(uv:vec2f)->vec2i {
 let sz=vec2i(textureDimensions(velocityMB));
 let p=clamp(vec2i(floor(uv*vec2f(sz))),vec2i(0),sz-1);
 return vec2i(p.x,sz.y-1-p.y);
}
@fragment fn motion21(@builtin(position) pixel:vec4f)->@location(0) vec4f{
 let res=vec2f(textureDimensions(inputMB));
 let uv=vec2f(pixel.x,res.y-pixel.y)/res;
 let frag=vec2f(pixel.x,res.y-pixel.y)+5.588238*(env.opts.z%64.);
 let r=fract(52.9829189*fract(dot(frag,vec2f(.06711056,.00583715))));
 let at=texelMB(uv);
 let d0=textureLoad(zMB,at,0);
 var best=textureLoad(velocityMB,at,0).xy;
 var m=dot(best,best);
 for(var i=0;i<8;i++){
  let a=(f32(i)+r)*.7854;
  let q=uv+vec2f(cos(a),sin(a))*res.y*select(.016,.007,(i&1)==0)/res;
  let p=texelMB(q);let v=textureLoad(velocityMB,p,0).xy;let L=dot(v,v);
  if(L>m*1.4 && textureLoad(zMB,p,0)>=d0*.99){m=L;best=v;}
 }
 var v=best*blurScale.x;
 let L=length(v*res);
 v*=min(1.,res.y*.035/max(L,1e-3));
 if(L<.8){return textureLoad(inputMB,vec2i(pixel.xy),0);}
 var col=vec3f(0.);var weight=0.;
 for(var i=0;i<11;i++){
  let t=(f32(i)+r)/11.-.5;let q=uv+v*t;
  let w=1.-.6*abs(t);
  col+=min(textureSampleLevel(inputMB,linearMB,vec2f(q.x,1.-q.y),0.).rgb,vec3f(60.))*w;
  weight+=w;
 }
 return vec4f(col/weight,1.);
}`;
const lensShader=shared+`// Original depth-aware spiral after temporal resolve, top-left WebGPU textures.
struct Lens {camera:vec4f,samples:vec4f}
@group(0) @binding(1) var<uniform> lens:Lens;
@group(0) @binding(2) var zLens:texture_depth_2d;
@group(0) @binding(3) var inputHdr:texture_2d<f32>;
@group(0) @binding(4) var linearLens:sampler;
fn zz(uv:vec2f)->f32{
 let size=vec2i(textureDimensions(zLens));
 let gl=vec2f(uv.x,1.-uv.y);
 let q=clamp(vec2i(floor(gl*vec2f(size))),vec2i(0),size-1);
 let d=textureLoad(zLens,vec2i(q.x,size.y-1-q.y),0);
 if(d<=0.){return 20000.;}
 let v=(uv*2.-1.)*lens.camera.zw;let nf=lens.samples.xy;
 return sqrt(1.+dot(v,v))*nf.x*nf.y/(nf.x+d*(nf.y-nf.x));
}
fn coc(d:f32,h:f32)->f32{return abs(clamp((1.-lens.camera.x/max(d,.1))*lens.camera.y,-1.,1.))*h*.014;}
@fragment fn depthOfField(@builtin(position) pixel:vec4f)->@location(0) vec4f{
 let res=vec2f(textureDimensions(inputHdr));let uv=pixel.xy/res;
 let d0=zz(uv);let r0=coc(d0,res.y);
 let coord=vec2f(pixel.x,res.y-pixel.y)+5.588238*(env.opts.z%64.);
 let rot=fract(52.9829189*fract(dot(coord,vec2f(.06711056,.00583715))))*6.28;
 let R=max(r0,res.y*.014*min(lens.camera.y,1.)*.8);
 var s=textureLoad(inputHdr,vec2i(pixel.xy),0).rgb;var w=1.;
 for(var i=0;i<i32(lens.samples.z);i++){
  let r=sqrt((f32(i)+.5)/lens.samples.z)*R;let a=f32(i)*2.399963+rot;
  let q=uv+vec2f(cos(a),-sin(a))*r/res;let d=zz(q);let k=coc(d,res.y);
  let m=smoothstep(r-.7,r+.7,select(k,min(k,r0*1.5),d>d0));
  if(m>0.){let c=textureSampleLevel(inputHdr,linearLens,q,0.).rgb;let b=m*(1.+min(dot(c,vec3f(.33)),6.)*.12);s+=c*b;w+=b;}
 }
 return vec4f(s/w,1.);
}
`;
const meterCode=shared+`
@group(0) @binding(1) var hdr:texture_2d<f32>;
@group(0) @binding(2) var<storage,read_write> exposure:array<f32>;
@group(0) @binding(3) var readMip:sampler;
var<workgroup> stats:array<vec2f,64>;
@compute @workgroup_size(8,8)
fn meter(@builtin(local_invocation_index) index:u32,@builtin(local_invocation_id) lane:vec3u){
 let uv=(vec2f(lane.xy)+.5)/8.;
 let sum=textureSampleLevel(hdr,readMip,vec2f(uv.x,1.-uv.y),0.).rgb;let mass=1.;
 let k=1.-.6*length(uv-.5);
 stats[index]=vec2f(log(max(dot(sum/mass,vec3f(.21,.72,.07)),1.e-3))*k,k);
 workgroupBarrier();
 if(index==0u){
   var t=vec2f(0);for(var i=0u;i<64u;i++){t+=stats[i];}
   let val=clamp(.165/exp(t.x/t.y),.04,.55)*env.grade.z;
   let old=exposure[0];
   exposure[0]=select(mix(old,val,env.grade.w),val,old<=0.);
 }
}
`;
const tent4_29=`@group(0) @binding(0) var sourceB:texture_2d<f32>;
@group(0) @binding(1) var linearB:sampler;
@group(0) @binding(2) var hiB:texture_2d<f32>;
@fragment fn pyramid(@builtin(position) pixel:vec4f)->@location(0) vec4f{
 let uv=pixel.xy/vec2f(textureDimensions(hiB));
 let size=vec2f(textureDimensions(sourceB));
 let p=uv*size-.5;let j=floor(p);let f=p-j;
 let a=3.-2.*f;let b=1.+2.*f;
 let l=(j+.5-(1.-f)/a)/size;let h=(j+1.5+f/b)/size;
 let sum=(textureSampleLevel(sourceB,linearB,l,0.).rgb*a.x+textureSampleLevel(sourceB,linearB,vec2f(h.x,l.y),0.).rgb*b.x)*a.y+
         (textureSampleLevel(sourceB,linearB,vec2f(l.x,h.y),0.).rgb*a.x+textureSampleLevel(sourceB,linearB,h,0.).rgb*b.x)*b.y;
 return vec4f(textureSampleLevel(hiB,linearB,uv,0.).rgb+sum/16.*.92,1.);
}`;
// G124: only the linear 2:1 reductions. Per axis, the 1.2-texel
// tent at a half-pixel phase gives [.7,1.3,1.3,.7]/4. Pair adjacent
// weights with bilinear samples at +/- .85. Prefilter already clamps to 200.
const tent124=`
 if(all(size>=vec2u(4u)) && all((size&vec2u(1u))==vec2u(0u))){
  let o=texel*.85;
  let l=uv-o;let h=uv+o;
  let a=textureSampleLevel(sourceB,linearB,l,0.).rgb+textureSampleLevel(sourceB,linearB,vec2f(h.x,l.y),0.).rgb;
  let b=textureSampleLevel(sourceB,linearB,vec2f(l.x,h.y),0.).rgb+textureSampleLevel(sourceB,linearB,h,0.).rgb;
  return vec4f(min((a+b)*.25,vec3f(200.)),1.);
 }`;
const bloomShader=(mode,pair124=false)=>mode===2&&(new URLSearchParams(location.search).get("glow29")??"4")==="4"?
 shared.slice(shared.indexOf("@vertex"))+tent4_29:shared.slice(shared.indexOf("@vertex"))+`
@group(0) @binding(0) var sourceB:texture_2d<f32>;
@group(0) @binding(1) var linearB:sampler;
${mode===0?"@group(0) @binding(2) var<uniform> bloomSize:vec4u;":""}\n${mode===2?"@group(0) @binding(2) var hiB:texture_2d<f32>;":""}\n@fragment fn pyramid(@builtin(position) p:vec4f)->@location(0) vec4f{
 let size=textureDimensions(sourceB);
 let texel=1./vec2f(size);
 let uv=p.xy/vec2f(${mode===2?'textureDimensions(hiB)':mode===0?'bloomSize.xy':'max(size/2u,vec2u(2u))'});
 ${mode===1&&pair124?tent124:''}
 var sum=vec3f(0);var mass=0.;
 for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
  var c=textureSampleLevel(sourceB,linearB,uv+vec2f(f32(x),f32(y))*texel*${mode===2?'1.':'1.2'},0.).rgb;
  var k=select(1.,2.,x==0)*select(1.,2.,y==0);
  ${mode<2?'c=min(c,vec3f(200.));':''}
  ${mode===0?'k/=1.+max(c.r,max(c.g,c.b));':''}
  sum+=c*k;mass+=k;
 }}
 return vec4f(${mode<2?'sum/mass':'textureSampleLevel(hiB,linearB,uv,0.).rgb+sum/16.*.92'},1.);
}`;
const outputCode=shared+`
@group(0) @binding(1) var hdr:texture_2d<f32>;
@group(0) @binding(2) var<storage,read> exposure:array<f32>;
@group(0) @binding(3) var glow:texture_2d<f32>;
@group(0) @binding(4) var glowSample:sampler;
fn grainHash16(q:vec2f)->f32{
 var h=fract(q.xyx*.1031);h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);
}
fn aces(x:vec3f)->vec3f{
 let a=mat3x3f(vec3f(.59719,.07600,.02840),vec3f(.35458,.90834,.13383),vec3f(.04823,.01566,.83777));
 let b=mat3x3f(vec3f(1.60475,-.10208,-.00327),vec3f(-.53108,1.10813,-.07276),vec3f(-.07367,-.00605,1.07602));
 let v=a*x;
 return clamp(b*((v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081)),vec3f(0),vec3f(1));
}
@fragment fn finish(@builtin(position) p:vec4f)->@location(0) vec4f{
 let sz=vec2i(textureDimensions(hdr));
 let uv=p.xy/env.display.xy;let q=uv-.5;
 let texStep=1./vec2f(sz);
 let src=textureSampleLevel(hdr,glowSample,uv,0.).rgb;
 let n=textureSampleLevel(hdr,glowSample,uv-vec2f(0.,texStep.y),0.).rgb;
 let s=textureSampleLevel(hdr,glowSample,uv+vec2f(0.,texStep.y),0.).rgb;
 let e=textureSampleLevel(hdr,glowSample,uv+vec2f(texStep.x,0.),0.).rgb;
 let w=textureSampleLevel(hdr,glowSample,uv-vec2f(texStep.x,0.),0.).rgb;
 let lo=min(src,min(min(n,s),min(e,w)));let hi=max(src,max(max(n,s),max(e,w)));
  var c:vec3f;
  if(env.sunRGB.w>.5){
   // Same mixed second difference as the GL final pass, emitted only for UHD Auto.
   let i=vec2i(p.xy);let m=sz-1;
   let d=textureLoad(hdr,clamp(i+vec2i(-1,-1),vec2i(0),m),0).rgb
        +textureLoad(hdr,clamp(i+vec2i( 1,-1),vec2i(0),m),0).rgb
        +textureLoad(hdr,clamp(i+vec2i(-1, 1),vec2i(0),m),0).rgb
        +textureLoad(hdr,clamp(i+vec2i( 1, 1),vec2i(0),m),0).rgb;
   c=clamp(src*(.75+.5*env.grade.x)+(n+s+e+w)*.125-d*(.0625+.125*env.grade.x),lo*.85,hi*1.12);
  }else{
   c=clamp(src+(src*4.-n-s-e-w)*env.grade.x*.25,lo*.85,hi*1.12);
  }
 let diffuse=textureSampleLevel(glow,glowSample,uv,0.).rgb/6.;
 c=mix(c,diffuse,.075);
 c*=exposure[0]*1.75*(1.-dot(q,q)*.42);
 let film=env.film.x;
 if(film>0.){
  let l=dot(c,vec3f(.24,.68,.08));var f=c+vec3f(.16,-.07,-.05)*max(0.,c.g-max(c.r,c.b)*.94);
  f=max(mix(vec3f(l),f,1.1),vec3f(0));
  f*=mix(vec3f(.90,.98,1.10),vec3f(1.05,1.,.94),smoothstep(.03,.50,l));
  f*=pow(max(l,.001)/.20,.09)*(1.+.55*exp(-l*16.));
  f+=max(diffuse*exposure[0]*1.75-.6,vec3f(0))*vec3f(.10,.050,.020);
  c=mix(c,f,film);
 }
 c=mix(vec3f(dot(c,vec3f(.21,.72,.07))),c,1.1);
 c=.18*pow(max(c,vec3f(0))/.18,vec3f(mix(1.13,1.09,film)));
 c*=mix(vec3f(1),vec3f(1.045,1.,.94),env.grade.y);
 let valueSDR=aces(c);
 let ySDR=dot(valueSDR,vec3f(.2126,.7152,.0722));
 let kSDR=1.-.735*(.09+.22*smoothstep(.015,.16,ySDR)+.69*smoothstep(.10,.455,ySDR));
 let outSDR=valueSDR/(valueSDR+kSDR*(1.-valueSDR));
 c=pow(outSDR,vec3f(1./2.2));
 let loc=vec2f(p.x,env.display.y-p.y)+5.588238*(select(env.opts.z,0.,env.sun.w>.5)%64.);
 let noise=fract(52.9829189*fract(dot(loc,vec2f(.06711056,.00583715))));
 c+=(noise-.5)/255.*2.5;
 if(film>0.){
  let g=floor(vec2f(p.x,env.display.y-p.y)*1080./f32(sz.y));
  let t=env.opts.z%61.;
  let l=dot(c,vec3f(.3,.6,.1));
  c+=(grainHash16(g+t*17.13)+grainHash16(g*1.7+t*31.7+9.)-1.)*.022*film*(.35+.65*smoothstep(.0,.25,l)*(1.-smoothstep(.55,1.,l)));
 }
 return vec4f(c,1.);
}
`;
// updateSky() solar transmittance is independent of WebGL state.
function solar(y,haze){
 const h0=6371.15,b=h0*y,L=-b+Math.sqrt(b*b-h0*h0+6431*6431),s=L/24;
 let ray=0,mie=0,ozone=0;
 for(let j=0;j<24;j++){
   const t=(j+.5)*s,h=Math.hypot(h0+y*t,Math.sqrt(Math.max(0,1-y*y))*t)-6371;
   ray+=Math.exp(-h/8)*s;mie+=Math.exp(-h/1.2)*s;ozone+=Math.max(0,1-Math.abs(h-25)/15)*s;
 }
 const f=(r,o)=>24*Math.exp(-(r*ray+.0044*haze*mie+o*ozone));
 return [f(.0058,.00065),f(.0135,.00188),f(.0331,.000085)];
}
import {makePowder} from './powder.js?v=flash203-smoke182';
export async function createLight(d,E,U,ctx,mid=null,s33Current,s33Troop,optic45=null,desktop113=false){
 const temporalCode=await fetch(new URL('./temporal.wgsl',import.meta.url)).then(r=>{
  if(!r.ok)throw Error('Missing temporal.wgsl '+r.status);
  return r.text();
 });
 // G122. All pixels in the lighting pass use the same upward sky
 // irradiance. Share three flat vertex evaluations, also in crowd59.
 const opts122=new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search);
 const use122=desktop113&&!opts122.has('mobileCompute')&&opts122.get('compute')==='1'&&
   (opts122.get('lightSky122')??'1')==='1'&&opts122.getAll('lightSky122').length<=1;
 const status122={};
 const reflect123=desktop113&&!opts122.has('mobileCompute')&&opts122.get('compute')==='1'&&
   (opts122.get('reflect123')??'1')==='1'&&opts122.getAll('reflect123').length<=1;
 async function pipe(label,code,entryPoint,format){
  if(entryPoint==='lighting'&&use122){
   const variant=ambient129(code,true);
   if(variant!==code)try{
    const pipeline=await build122(label,variant,entryPoint,format);
    status122[label]=true;return pipeline;
   }catch(e){console.warn('lightSky122 unavailable',e)}
   status122[label]=false;
  }
  return build122(label,code,entryPoint,format);
 }
 async function build122(label,code,entryPoint,format){
  if(!s33Troop.directShots.bias)code=code.replace('i32(sun0.info.y),abs(tr-.72)<.001)','i32(sun0.info.y),false)');
  const module=d.createShaderModule({label,code});
  const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error');
  if(errors.length)throw Error(label+' '+errors.map(m=>m.lineNum+':'+m.linePos+' '+m.message).join('\n'));
  return format?d.createRenderPipelineAsync({label,layout:'auto',vertex:{module,entryPoint:'triangle'},fragment:{module,entryPoint,targets:[{format}],...(entryPoint==='lighting'&&reflect123?{constants:{reflect123:true}}:{})}})
   :d.createComputePipelineAsync({label,layout:'auto',compute:{module,entryPoint}});
 }
 // Distant contact at high camera altitudes. Same taps, step and noise up to 820m.
 // The cheaper option fades the later hits by 900m before truncating the ray.
 const query70=new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search);
 const pick70=query70.getAll('contact70');
 const mode70=query70.get('compute')!=='1'?'stock':
  !pick70.length?'preset':
  pick70.length===1&&['blend','budget','all'].includes(pick70[0])?pick70[0]:'stock';
 let lighting70=lightingCode;
 if(mode70==='preset'){
  // q.contact is a live uniform. High/Ultra use 8/12, Light/Extreme 0/20.
  // Respect the preset after a menu change, without recompiling the shader.
  const oldGate='sh>.01&&rangeP<900.&&air.counts.z>.5';
  if(!lighting70.includes(oldGate))throw Error('contact70 preset gate');
  lighting70=lighting70.replace(oldGate,'sh>.01&&(rangeP<900.||air.counts.z==8.||air.counts.z==12.)&&air.counts.z>.5');
 }else if(mode70==='all'){
  // Same contact() and tap count everywhere. Keep the original lighting and quality gates.
  lighting70=lightingCode.replace('sh>.01&&rangeP<900.&&air.counts.z>.5','sh>.01&&air.counts.z>.5');
  if(lighting70===lightingCode)throw Error('contact70 all gate');
 }else if(mode70!=='stock'){
  const replace70=(needle,value)=>{
   if(lighting70.split(needle).length!==2)throw Error('contact70 hook '+needle);
   lighting70=lighting70.replace(needle,value);
  };
  replace70(' if(sh>.01&&rangeP<900.&&air.counts.z>.5){',`
 let high70=smoothstep(90.,250.,env.eye.y-env.fillAt.w);
 let vis70=mix(select(0.,1.,rangeP<900.),1.-smoothstep(840.,1560.,rangeP),high70);
 if(sh>.01&&vis70>0.&&air.counts.z>.5){`);
  replace70('  sh*=select(a,mix(1.,a,.35),s11Leaf);','  sh*=mix(1.,select(a,mix(1.,a,.35),s11Leaf),vis70);');
  if(mode70==='budget'){
   replace70(' let count=i32(air.counts.z);',` let count=i32(air.counts.z);
 let n70=(count+2)/3;
 let tail70=1.-smoothstep(90.,250.,env.eye.y-env.fillAt.w)*smoothstep(820.,900.,dist);
 let rays70=select(count,n70,tail70<=0.);`);
   replace70(' for(var i=0;i<count;i++){\n  let t=extent*',' for(var i=0;i<rays70;i++){\n  let t=extent*');
   replace70('return 1.-sat(1.4-t/extent*.9);','return 1.-sat(1.4-t/extent*.9)*select(tail70,1.,i<n70);');
  }
 }
 const [sky,lighting,temporal,meter,finish,cloudPipeline,lensPipe,blurPipe]=await Promise.all([
  pipe('951 sky',skyCode,'skyPass','rgba16float'),pipe('951 lighting',optic45?optic45.shade(lighting70):lighting70,'lighting','rgba16float'),
  pipe('951 temporal',temporalCode,'resolve'),pipe('951 exposure',meterCode,'meter'),pipe('951 display',outputCode,'finish','rgba8unorm'),pipe('field cloud shade',skyCover,'cloudMap','r16float'),pipe('lens',lensShader,'depthOfField','rgba16float'),pipe('motion21',blur21,'motion21','rgba16float')
 ]);
 // Use shared tiles for early upscaling. Explicit off and duplicate keys keep stock.
 const kernelValues=new URLSearchParams(location.search).getAll('aaKernel');
 const request29=!kernelValues.length?'tile':kernelValues.length===1?kernelValues[0]:'off';
 let alt29=null;
 if(request29==='exact'||request29==='tile'){
  try{
   const res=await fetch(new URL('./temporal29.wgsl',import.meta.url));
   if(!res.ok)throw Error('temporal29.wgsl '+res.status);
   const code=await res.text(),flag='const SHARE29 = false;';
   if(!code.includes(flag))throw Error('incompatible temporal29.wgsl');
   // Tile includes the exact shortcuts. Compile only the selected variant.
   const selected=request29==='tile'?code.replace(flag,'const SHARE29 = true;'):code;
   alt29=await pipe('early '+request29,selected,'resolve');
  }catch(e){console.warn('aaKernel fallback to stock',e);}
 }
 // Use the same pipeline layout for bind groups and dispatch at each DRS tier.
 const pick29=(early,up,w,h,W,H)=>alt29&&early&&up&&W>=w&&H>=h?alt29:temporal;
 const pair124=desktop113&&!opts122.has('mobileCompute')&&opts122.get('compute')==='1'&&
   (opts122.get('tent124')??'1')==='1'&&opts122.getAll('tent124').length<=1;
 const bloomPipes=await Promise.all([0,1,2].map(i=>pipe('bloom '+i,bloomShader(i,pair124),'pyramid','rgba16float')));
 const aoPipe=await pipe('CSM ambient horizon',optic45?.sparse?optic45.ao(aoCode):aoCode,'horizonAO','r16float');
 const skinPipe=await pipe('Speaker skin 17',optic45?optic45.speaker(portraitDiffusion):portraitDiffusion,'soften','rgba16float');
 const keys52=new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search),request52=keys52.get('fogRay52')??'both';
 const ask52=keys52.get('compute')==='1'&&keys52.getAll('fogRay52').length<=1&&['clip','haze','both'].includes(request52);
 let skyOn129=false;
 const keys129=keys52.getAll('fogSky129');
 const want129=E.Q.vol===14&&E.Q.name==='軽量'&&ask52&&!keys52.has('fieldFog')&&desktop113&&!keys52.has('mobileCompute')&&(!keys129.length||keys129.length===1&&keys129[0]==='1');
 // Move the direction-independent upward ambient (four explicit LOD 0 reads)
 // to the three field vertices. Reuse this frame's LUT and bindings.
 function ambient129(src,main122=false){
  const vs='@vertex fn triangle(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {';
  const fs='@fragment fn coarseField(@builtin(position) frag:vec4f)';
  const expr='skyAmb(vec3f(0,1,0)));\n}\nfn reconstruct';
  if(main122){
   const frag='@fragment fn lighting(@builtin(position) pixel:vec4f)';
   const sky='true,rnd,skyAmb(vec3f(0,1,0)),uv,z)';
   const up='let up=skyAmb(vec3f(0,1,0));';
   if(![vs,frag,sky,up].every(x=>src.split(x).length===2))return src;
   src=src.replace(frag,'@fragment fn lighting(@builtin(position) pixel:vec4f,@location(0) @interpolate(flat) up122:vec3f)')
          .replace(sky,'true,rnd,up122,uv,z)').replace(up,'let up=up122;');
  }else if(!src.includes(vs)||!src.includes(fs)||!src.includes(expr))return src;
  const built=src.replace(vs,`struct FieldVertex129 {
 @builtin(position) position:vec4f,
 @location(0) @interpolate(flat) amb129:vec3f,
}
@vertex fn triangle(@builtin(vertex_index) i:u32)->FieldVertex129 {
 return FieldVertex129(fieldPosition129(i),skyAmb(vec3f(0,1,0)));
}
fn fieldPosition129(i:u32)->vec4f {`);
  return main122?built:built.replace(fs,
   '@fragment fn coarseField(@builtin(position) frag:vec4f,@location(0) @interpolate(flat) amb129:vec3f)')
   .replace(expr,'amb129);\n}\nfn reconstruct');
 }
 let sourceRp=null;
 const make52=async src=>{
  const build=code=>pipe('Field atmosphere',code,'coarseField','rgba16float');
  if(want129){
   const variant=ambient129(src);
   if(variant!==src)try{const p=await build(variant);skyOn129=true;return p;}
   catch(e){console.warn('fogSky129 unavailable',e);}
  }
  const built=await build(src);sourceRp=src;return built;
 };
 let fieldPipe,mode52='off',short113=false;
 const want113=keys52.getAll('fogShort113');
 const want115=keys52.getAll('fogCap115');
 let cap115=false,surface116=false,head124=null;
 const want124=keys52.getAll('fogHead124');
 const want127=keys52.getAll('fogZero127');
 let zero127=false,pair133=false;
 // Keep every second quadratic boundary fixed. Collapse the shortest
 // complete pairs first, with a continuous boundary for the last partial pair.
 function join133(src){
  const a=' let steps113=i32(ceil(budget113));';
  const b='let f=min(f32(i+1-n1)/(budget113-f32(n1)),1.);';
  if(!src.includes(a)||!src.includes(b))return src;
  return src.replace(a,a+`
 // Pair k length = tMax * ((7.44*k+3.72)/B^2 + .14/B).
 // 1.10 m maximum merged span. Keep at least two final steps.
 let max133=max(0.,(budget113-2.)*.5);
 // Keep original sampling for rays close to the flat-ground solar reflection.
 let reflect133=dot(dir,env.sun.xyz*vec3f(1.,-1.,1.));
 let guard133=1.-smoothstep(.9702957,.9781476,reflect133);
 let count133=guard133*select(0.,clamp((1.10*budget113*budget113/max(.01,tMax)-3.72-.14*budget113)/7.44,0.,max133),near113&&n1==0&&N==28);
 let full133=2*i32(count133);
 let edge133=fract(count133);`).replace(b,`if(i<full133){i++;}
   let offset133=select(0.,edge133,i==full133);
   let f=min((f32(i+1-n1)+offset133)/(budget113-f32(n1)),1.);`);
 }
 const want116=keys52.getAll('fogSurface116');
 // Light preset only. Keep its original sample count, fixed phase, sky and grid.
 let fogSurface118On=false,fogCap119On=false;
 if(ask52&&!fieldPipe&&E.Q.vol===14&&E.Q.name==='軽量'&&!keys52.has('fieldFog')){
  const fogSurface118=keys52.getAll('fogSurface118').length<=1&&(keys52.get('fogSurface118')??'1')==='1'&&!keys52.has('fogSurface116');
  const fogCap119=keys52.getAll('fogCap119').length<=1&&(keys52.get('fogCap119')??'1')==='1'&&!keys52.has('fogCap115');
  const keep113=desktop113&&(!want113.length||(want113.length===1&&want113[0]==='1'));
  // Reuse the bounded mist variant. On failure retain the original 118 path.
  if(fogCap119){
   try{fieldPipe=await make52(field52(lightingCode,request52,keep113,true,fogSurface118));mode52=request52;short113=keep113;fogSurface118On=fogSurface118;fogCap119On=true;}
   catch(e){console.warn('fogCap119 unavailable',e);}
  }
  if(!fieldPipe&&fogSurface118){
   try{fieldPipe=await make52(field52(lightingCode,request52,keep113,false,fogSurface118));mode52=request52;short113=keep113;fogSurface118On=fogSurface118;}
   catch(e){console.warn('light fog unavailable',e);}
  }
 }
 if(ask52&&!fieldPipe&&desktop113&&!keys52.has('fieldFog')&&(!want113.length||(want113.length===1&&want113[0]==='1'))){
  if((!want115.length||(want115.length===1&&want115[0]==='1'))&&(E.Q.vol===44||E.Q.vol===28)){
   if(!want116.length||(want116.length===1&&want116[0]==='1')){
    if(E.Q.vol===28&&E.Q.name==='高'&&request52==='both'&&(!want124.length||(want124.length===1&&want124[0]==='1'))){
     try{
      const near=ceiling124(U.uTerr,true),far=Math.max(near,ceiling124(U.uTerrF,false));
      const field124=field52(lightingCode,request52,true,true,true,{near,far});
      // Only the ordinary integrator. fogVis is zero or one and localLight
      // is a pure, explicit-LOD cloud lookup. Preserve extinction and diffuse.
      if(!want127.length||(want127.length===1&&want127[0]==='1')){
       const src127=field124.replace('  let sh=vis93*localLight(p,env.sun.xyz);','  var sh=0.;if(vis93>0.){sh=vis93*localLight(p,env.sun.xyz);}');
       const keys133=keys52.getAll('fogPair133');
       if(!keys52.has('mobileCompute')&&(!keys133.length||keys133.length===1&&keys133[0]==='1')&&src127!==field124){
        const src133=join133(src127);
        if(src133!==src127)try{fieldPipe=await make52(src133);zero127=pair133=true;}
        catch(e){console.warn('fogPair133 unavailable',e);}
       }
       if(!fieldPipe&&src127!==field124)try{fieldPipe=await make52(src127);zero127=true;}
       catch(e){console.warn('fogZero127 unavailable',e);}
      }
      fieldPipe??=await make52(field124);
      mode52=request52;short113=cap115=surface116=true;head124={near,far};
     }catch(e){console.warn('fogHead124 unavailable',e);}
    }
    if(!fieldPipe)try{fieldPipe=await make52(field52(lightingCode,request52,true,true,true));mode52=request52;short113=cap115=surface116=true;}
    catch(e){console.warn('fogSurface116 unavailable',e);}
   }
   if(!fieldPipe)try{fieldPipe=await make52(field52(lightingCode,request52,true,true));mode52=request52;short113=cap115=true;}
   catch(e){console.warn('fogCap115 unavailable',e);}
  }
  if(!fieldPipe)try{fieldPipe=await make52(field52(lightingCode,request52,true));mode52=request52;short113=true;}
  catch(e){console.warn('fogShort113 unavailable',e);}
 }
 if(ask52&&!fieldPipe){
  try{fieldPipe=await make52(field52(lightingCode,request52));mode52=request52;}
  catch(e){mode52='fallback';console.warn('fogRay52 unavailable',e);}
 }
 fieldPipe??=await make52(lightingCode);
 // Optional GL-compatible crowd layer. Keep the stock ground pipeline and CSM cadence.
 const cfg59=new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search),mode59=cfg59.get('crowd59')??'quarter';
 const cs59=cfg59.get('compute')==='1'&&optic45?.sparse&&['all','half','quarter','eighth','sixteenth'].includes(mode59)?
  await (await import('./crowd59.js?v=87-mob1')).make59(d,s33Troop,s33Current,optic45.shade(lighting70),pipe,mode59,cfg59.has('crowd59')?null:E):null;
 const pairs59=cs59?new WeakMap():null;
 let far59=null;
 let fieldShadows,s1Group,shadowBinding,shadowBinding3;
 function rebindCSM(view){
  if(shadowBinding===view&&shadowBinding3===mid.extra[2].depth.view&&s1Group)return;
  fieldShadows=d.createBindGroup({layout:fieldPipe.getBindGroupLayout(1),entries:[
  ...mid.extra.map((v,binding)=>({binding,resource:v.depth.view})),{binding:3,resource:{buffer:mid.nearUniform}},
  ...mid.extra.map((v,i)=>({binding:i+4,resource:{buffer:v.view}}))]});
  s1Group=d.createBindGroup({layout:lighting.getBindGroupLayout(1),entries:[
  ...mid.extra.map((v,binding)=>({binding,resource:v.depth.view})),
  {binding:3,resource:{buffer:mid.nearUniform}},
  ...mid.extra.map((v,i)=>({binding:i+4,resource:{buffer:v.view}}))]});
  if(cs59)far59=d.createBindGroup({layout:cs59.shade.getBindGroupLayout(1),entries:[
   ...mid.extra.map((v,binding)=>({binding,resource:v.depth.view})),{binding:3,resource:{buffer:mid.nearUniform}},
   ...mid.extra.map((v,i)=>({binding:i+4,resource:{buffer:v.view}}))]});
  shadowBinding=view;shadowBinding3=mid.extra[2].depth.view;
 }
 const X=GPUTextureUsage,B=GPUBufferUsage;
 const tex2D=(label,w,h,usage)=>d.createTexture({label,size:[w,h],format:'rgba16float',usage:usage|X.TEXTURE_BINDING});
 const uniform=(label,n)=>d.createBuffer({label,size:n*4,usage:B.UNIFORM|B.COPY_DST});
 const solarMap=tex2D('951 sky LUT',256,192,X.RENDER_ATTACHMENT),skyView=solarMap.createView();
 const bloomSize=uniform('bloom grid',4);let bloomTextures=[];
 let firstB,downB,upB;
 const gridFog=uniform('Volume size and quality',4);
 const request=new URLSearchParams(location.search).get('fieldFog');
 const reuseVolume29=(new URLSearchParams(location.search).get('post29')??'1')==='1';
 let volume,fieldBG,fieldView,entriesRp;
 const envBuffer=uniform('951 light constants',72),taaBuffer=uniform('951 temporal constants',44);
 const exposure=d.createBuffer({label:'951 adapted exposure',size:4,usage:B.STORAGE});
 const linear=d.createSampler({magFilter:'linear',minFilter:'linear'});
 const skySampler=d.createSampler({magFilter:'linear',minFilter:'linear',addressModeU:'repeat'});
 const aoParams=uniform('AO quality',4),aoArray=new Float32Array(4);
 let aoTex,aoView,aoBG;
 // Auto layouts omit lighting #3 (motion) and skin #5 (speaker mask).
 const entries46=(p,list)=>{
  const entries=list.map((resource,binding)=>({resource,binding}));
  if(optic45?.sparse&&p===lighting)entries.splice(3,1);
  if(optic45?.sparse&&p===skinPipe)entries.pop();
  return entries;
 };
 const bind=(p,list)=>{
  const entries=entries46(p,list),bg=d.createBindGroup({layout:p.getBindGroupLayout(0),entries});
  if(cs59&&p===lighting)pairs59.set(bg,d.createBindGroup({layout:cs59.shade.getBindGroupLayout(0),entries}));
  return bg;
 };
 const uni={buffer:envBuffer},exp={buffer:exposure},taaUni={buffer:taaBuffer};
 // fogRp: temporal reprojection of the field volume. The stock pipeline stays
 // untouched. Two extra pipelines are built in the background after start-up and
 // run only while drs.js reports that the frame misses its budget.
 const modeRp=desktop113&&sourceRp?wantRp(keys52,E.Q.name):null;
 let readyRp=null,startedRp=false;
 async function startRp(){
  startedRp=true;
  try{
   const [low,fix,pass]=await Promise.all([
    pipe('fogRp quarter',quarterRp(sourceRp),'coarseField','rgba16float'),
    pipe('fogRp exact',exactRp(sourceRp),'fixField','rgba16float'),
    makeFogRp(d,shared,modeRp,uni,taaUni,gridFog)]);
   readyRp={low,fix,pass,csm:null,s1:null,s2:null,groups:new WeakMap()};info.fogRp='ready';
  }catch(e){info.fogRp='fallback';console.warn('fogRp unavailable',e);}
 }
 const csmRp=p=>d.createBindGroup({layout:p.getBindGroupLayout(1),entries:[
  ...mid.extra.map((v,binding)=>({binding,resource:v.depth.view})),{binding:3,resource:{buffer:mid.nearUniform}},
  ...mid.extra.map((v,i)=>({binding:i+4,resource:{buffer:v.view}}))]});
 function fieldRp(enc,fresh,depthTex){
  if(!startedRp&&(modeRp!=='auto'||info.frames>240))startRp();
  const q=readyRp,to=q?.pass.turn(fresh,...info.field.base);
  if(!to)return false;
  if(q.csm!==fieldShadows){q.csm=fieldShadows;q.s1=csmRp(q.low);q.s2=csmRp(q.fix);}
  let g=q.groups.get(fieldBG);
  if(!g){g=[q.low,q.fix].map(p=>d.createBindGroup({layout:p.getBindGroupLayout(0),entries:entriesRp}));q.groups.set(fieldBG,g);}
  if(q.pass.full)render(enc,'field volume',fieldPipe,fieldBG,to);
  else{const pass=enc.beginRenderPass({label:'field volume',colorAttachments:[{view:to,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}]});
   pass.setPipeline(q.low);pass.setBindGroup(0,g[0]);pass.setBindGroup(1,q.s1);pass.draw(3);pass.end();}
  q.pass.encode(enc,depthTex,fieldView,{pipe:q.fix,group:g[1],shadows:q.s2});return true;
 }
 const skyBG=bind(sky,[uni]),block=new Float32Array(72),tBlock=new Float32Array(44);
 const info={frames:0,resets:0,skyUpdates:0,uploadBytes:624,readbackBytes:0};
 if(pair124||opts122.has('tent124'))info.tent124=pair124;
 if(use122||opts122.has('lightSky122'))info.lightSky122=status122;
 if(reflect123||opts122.has('reflect123'))info.reflect123=reflect123;
 if(ask52||keys52.has('fogRay52'))info.fogRay52=mode52;
 info.fogShort113=short113;
 if(want129||keys129.length)info.fogSky129=skyOn129;
 if(pair133||keys52.has('fogPair133'))info.fogPair133=pair133;
 info.fogCap115=cap115;
 info.fogSurface116=surface116;
 if(head124||want124.length)info.fogHead124=head124;
 if(head124||want127.length)info.fogZero127=zero127;
 if(fogSurface118On||keys52.has('fogSurface118'))info.fogSurface118=fogSurface118On;
 if(fogCap119On||keys52.has('fogCap119'))info.fogCap119=fogCap119On;
 // Original field data. All uploads are immutable except the 176 B frame block.
 const airSize=cloud50?112:108,airUniform=uniform('field data',airSize),airBlock=new Float32Array(airSize);
 const lensParams=uniform('lens',8),lensArray=new Float32Array(8);
 const blurParams=uniform('shutter factor',4),blurArray=new Float32Array(4);
 let blurBG,blurTemp=null,blurView=null,blurLensBG=null;
 const fieldGarbage=[airUniform,lensParams,aoParams,blurParams];
 let lensBG;
 let inputsBytes=0,noise3d;
 function fieldImage(name,three){
  const im=three.value.image,{width,height,depth=1,data}=im;
  const noise=depth>1;
  if(noise?!(data instanceof Uint8Array&&data.length===width*height*depth*4):!(data instanceof Uint16Array&&data.length===width*height*4))throw Error(name+' source layout');
  const size=[width,height,depth],format=noise?'rgba8unorm':name==='field near'?'rg16float':'r16float';
  const dual=format==='rg16float',pixels=noise?data:new Uint16Array(width*height*(dual?2:1));
  if(!noise)for(let i=0;i<width*height;i++){
   if(dual){pixels[i*2]=data[4*i+1];pixels[i*2+1]=data[4*i];}else pixels[i]=data[4*i+1];
  }
  const resource=d.createTexture({label:name,dimension:noise?'3d':'2d',size,format,usage:X.TEXTURE_BINDING|X.COPY_DST});
  d.queue.writeTexture({texture:resource},pixels,{bytesPerRow:width*(noise||dual?4:2),rowsPerImage:height},size);
  if(noise)noise3d=resource;fieldGarbage.push(resource);inputsBytes+=pixels.byteLength;
  return resource.createView();
 }
 const weatherInputs=[{buffer:airUniform},fieldImage('field noise',U.uNoise),
  d.createSampler({magFilter:'linear',minFilter:'linear',addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat'}),
  fieldImage('field near',U.uTerr),fieldImage('field far',U.uTerrF),linear];
 const cloudPlane=d.createTexture({size:[1024,cloud50?.blend?2048:1024],format:'r16float',usage:X.TEXTURE_BINDING|X.RENDER_ATTACHMENT,label:'field cloud shade'});
 fieldGarbage.push(cloudPlane);const cloudView=cloudPlane.createView();const splats=await createSplats(d,E,U);
 weatherInputs.push(cloudView,splats.view);
 const muzzle=await createMuzzle(d,E,weatherInputs[1],weatherInputs[2]);
 const join49=muzzle.canJoin49===true&&(cfg59.get('lateJoin49')??'1')==='1';
 const arrowFX=await createArrows16(d,E,s33Troop,s33Current,linear);
 const shotFX=await makePowder(d,E,U,noise3d,s33Current,s33Troop);
 const closeFX=await createPuffs(d,E,U,noise3d,splats);
 const cbg=d.createBindGroup({layout:cloudPipeline.getBindGroupLayout(0),entries:[uni,...weatherInputs.slice(0,3)].map((resource,i)=>({binding:i===0?0:i+8,resource}))});
 let cloudPrev;const cast50={};
 function setAtmosphere(enc,fresh,w,h){
  const q=E.Q;
  [U.uTerrInfo,U.uTerrFI,U.uBank,U.uBankD,U.uCloud,U.uPatch,U.uCNear].forEach((v,i)=>v.value.toArray(airBlock,i*4));
  if(airBlock[11]===0)airBlock[14]=U.uMist194?.value??-1; // ED217: reuse only the inactive fog bank slot
    U.uWind.value.toArray(airBlock,28);airBlock[30]=U.uTime.value;airBlock[31]=U.uThin.value;
  airBlock.set([q.vol,q.clouds,q.contact,U.uHadaL.value],32);
  U.uHada.value.toArray(airBlock,36);U.uHada2.value.toArray(airBlock,40);
  // WebGL refreshes uHada2.w from troop scale in its CPU lod pass.
  // Compute skips that pass, so sample this frame's live scale here.
  airBlock[43]=s33Troop.U.uScale?.value?.[0]??U.uHada2.value.w;
  let fireCount=0;
  for(const f of U.uFire?.value??[]){if(!(f.w>0)||fireCount>=12)break;f.toArray(airBlock,60+fireCount*4);fireCount++}
  if(fireCount<12)airBlock[63+fireCount*4]=0;
  info.contacts={mode70:mode70==='preset'?(q.contact===8||q.contact===12?'all':'stock'):mode70,taps:q.contact,fires:fireCount,increaseBytes:256};
  if(cloud50){
   const s=cloud50.update(cast50,U.uCloud.value,U.uSunDir.value,U.uWind.value);
   airBlock[108]=s.u;airBlock[109]=s.v;airBlock[110]=s.phase;airBlock[111]=s.valid;
  }
  d.queue.writeBuffer(airUniform,0,airBlock);
  const cl=U.uCloud.value,sun=U.uSunDir.value,pr=cloudPrev;
  const full=cloud50?cast50.full:fresh||!pr||Math.abs(cl.z-pr[0])>1||Math.abs(cl.x-pr[1])>.004||Math.abs(sun.x-pr[2])+Math.abs(sun.y-pr[3])>.02;
  const line=pr?.[4]||0;
  if(cloud50?cast50.rows>0:(cl.y>0||full)){
   const pp=enc.beginRenderPass({label:'field cloud shade',colorAttachments:[{view:cloudView,loadOp:full?'clear':'load',storeOp:'store',clearValue:[1,0,0,1]}]});
   if(cloud50)pp.setScissorRect(0,cast50.first,1024,cast50.rows);
   else if(!full)pp.setScissorRect(0,line*128,1024,128);
   pp.setPipeline(cloudPipeline);pp.setBindGroup(0,cbg);pp.draw(3);pp.end();
   if(!cloud50)cloudPrev=[cl.z,cl.x,sun.x,sun.y,(line+1)%8];
  }
  info.atmosphere={rays:info.field.base,full,inputsBytes,mist:U.uFogP.value.y,bank:airBlock[11],samples:q.vol+(airBlock[11]>0?56:0),clouds:q.clouds,shadowSlice:cloud50?cast50.rows/128:full?8:1};
  if(cloud50)info.atmosphere.cast50={mode:cloud50.mode,first:cast50.first,rows:cast50.rows,phase:cast50.phase,u:cast50.u,v:cast50.v};
 }

 let lowTemp=null,lowView=null,lowBlur=null,lowLens=null,lowLensFromTemp=null,taaLow=null;
 const skinDirection=[uniform('speaker horizontal',8),uniform('speaker vertical',8)];
 let skinBG,skinScratch=null;
 // Only the destination of this frame's resolve is free. Never alias the previous history.
 let borrowed=null,baseNormal=null,otherAO=null,otherShade=null;
 let lastFocus,lastAper;
 let histories=[],hdr,hdrView,hist=[],key='',skyKey='',index=0,valid=false;
 let lastBuffers=[],shadeBG,taaBG,meterBG,finishBG,inv;
 // Cache internal targets and their bindings only. History, index, valid,
 // exposure, time, focus and aperture belong to the view, not a scale.
 let active=null;
 // No feedback across frames. The field is cleared before lighting and its last
 // consumers (muzzle, arrows, optional bloom) finish before the next clear.
 const pool84=desktop113&&cfg59.get('compute')==='1'&&(cfg59.get('drsField84')??'1')==='1'?
  (info.drsField84={savedBytes:0}):null;
 let shared84=null;
 function exchange(slot,keep,volW,volH,mode,w,h){
   if(!keep){release();active=slot;return false}
   active.saved={volume,fieldView,fieldBG,entriesRp,aoTex,aoView,aoBG,hdr,hdrView,
    lowTemp,lowView,lowBlur,lowLens,lowLensFromTemp,taaLow,
    lastBuffers,shadeBG,taaBG,skinBG,baseNormal,blurBG,lensBG,meterBG,finishBG,
    bloomTextures,firstB,downB,upB,details:{field:info.field,aoSize:info.aoSize,
     aoBytes:info.aoBytes,bloom:info.bloom,resolution:info.resolution,colorBytes:info.colorBytes}};
   active=slot;
   const old=slot.saved;
   if(!old){
    lastBuffers=[];lowTemp=null;bloomTextures=[];
    return false;
   }
   ({volume,fieldView,fieldBG,entriesRp,aoTex,aoView,aoBG,hdr,hdrView,
    lowTemp,lowView,lowBlur,lowLens,lowLensFromTemp,taaLow,
    lastBuffers,shadeBG,taaBG,skinBG,baseNormal,blurBG,lensBG,meterBG,finishBG,
    bloomTextures,firstB,downB,upB}=old);
   Object.assign(info,old.details);
   d.queue.writeBuffer(gridFog,0,slot.grid);
   d.queue.writeBuffer(bloomSize,0,slot.bloom);
   slot.saved=null;
   return true;
 }
 function release(){
   if(active){
    for(const item of active.family){
     const c=item.saved;
     if(!c)continue;
     c.hdr.destroy();if(c.volume!==shared84)c.volume.destroy();c.aoTex.destroy();c.lowTemp?.destroy();
     for(const t of c.bloomTextures)t.destroy();item.saved=null;
    }
    active=null;
   }
   for(const t of bloomTextures)t.destroy();bloomTextures.length=0;
   lowTemp?.destroy();lowTemp=lowView=lowBlur=lowLens=lowLensFromTemp=taaLow=null;
   lastFocus=lastAper=undefined;
   blurTemp?.destroy();blurTemp=blurLensBG=blurBG=blurView=null;
   skinScratch?.destroy();skinScratch=skinBG=null;
   if(volume!==shared84)volume?.destroy();
   shared84?.destroy();shared84=volume=fieldView=fieldBG=null;
   if(pool84)pool84.savedBytes=0;
   aoTex?.destroy();aoTex=aoView=aoBG=null;hdr?.destroy();for(const t of histories)if(t!==borrowed)t.destroy();
   borrowed=baseNormal=otherAO=otherShade=null;
   histories=[];hdr=hdrView=taaBG=meterBG=finishBG=shadeBG=null;hist=[];lastBuffers=[];valid=false;index=0;
 }
 function render(enc,label,p,bg,view,hold=false){
  const pass=enc.beginRenderPass({label,colorAttachments:[{view,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}]});
  pass.setPipeline(p);pass.setBindGroup(0,bg);if(p===lighting)pass.setBindGroup(1,s1Group);if(p===fieldPipe)pass.setBindGroup(1,fieldShadows);pass.draw(3);if(hold)return pass;pass.end();
 }
 function compute(enc,label,p,bg,w,h,timestampWrites){
  const pass=enc.beginComputePass(timestampWrites?{label,timestampWrites}:{label});pass.setPipeline(p);pass.setBindGroup(0,bg);pass.dispatchWorkgroups(w,h);pass.end();
 }
 function prepare({slot,width:w,height:h,outputW:displayW=w,outputH:displayH=h,tex,depthTex,shadowTex,lightVP,params},reuse=false){
  // Native TAA may still be presented at 4K.
  const tied=!!slot||(w===E.b.w&&h===E.b.h);
  const W=tied?E.b.W:w,H=tied?E.b.H:h;
  const early=!!(tied&&E.b.early&&E.b.up);
  const up=w!==W||h!==H,rev=!!params[54],hasShadow=!!(shadowTex&&lightVP);
  const trial=E.Q.vol===44&&E.Q.volDiv===2&&s33Troop.directShots.fog;
  const mode=trial&&request==='edge'?1:trial&&request==='pixel'?2:0;
  // Keep the high-quality field fog at half presentation size across DRS tiers.
  const fullFog=E.b.aaTune&&E.Q.vol>=44&&!mode;
  const volW=mode===2?w:mode===1?Math.ceil(w/2):fullFog?Math.ceil(displayW/2):E.b.vol.width;
  const volH=mode===2?h:mode===1?Math.ceil(h/2):fullFog?Math.ceil(displayH/2):E.b.vol.height;
  const same=reuse&&!up&&!early;
  const shareLow=reuse&&early&&W>=w&&H>=h;
  const next=[w,h,W,H,displayW,displayH,rev,volW,volH,mode,early,reuse].join('/');
  if(key!==next||active!==slot||(borrowed&&borrowed!==tex[1])){
   const keep=!!(slot&&early&&up&&slot.family===active?.family&&W===histories[0]?.width&&H===histories[0]?.height);
   const cached=exchange(slot,keep,volW,volH,mode,w,h);
   muzzle.switchInput(slot,keep);
   key=next;
   if(!cached){
   const fixed84=pool84&&mode===0&&early&&up&&slot?.family.length>1;
   if(fixed84&&shared84?.width===volW&&shared84.height===volH){
    volume=shared84;pool84.savedBytes+=8*volW*volH;
   }else{
    volume=tex2D('field volume',volW,volH,X.RENDER_ATTACHMENT);
    if(fixed84&&!shared84)shared84=volume;
   }
   fieldView=volume.createView();
   const grid=new Uint32Array([volW,volH,mode,0]);
   if(slot)slot.grid=grid;
   d.queue.writeBuffer(gridFog,0,grid);
   info.field={mode:['original','edge','pixel'][mode],base:[volW,volH],extraRays:mode===1?'depth discontinuity > 0.045':0,bytes:8*volW*volH};
   const sz=[Math.max(1,w>>1),Math.max(1,h>>1)];
   aoTex=d.createTexture({label:'ambient occlusion',size:sz,format:'r16float',usage:X.TEXTURE_BINDING|X.RENDER_ATTACHMENT});
   aoView=aoTex.createView();info.aoSize=sz;info.aoBytes=2*sz[0]*sz[1];
   hdr=tex2D('951 shaded HDR',w,h,X.RENDER_ATTACHMENT|X.COPY_SRC);hdrView=hdr.createView();
   borrowed=same?tex[1]:null; // owned and destroyed by direct.resize()
   if(!keep){
   histories=[0,1].map(i=>i===1&&borrowed?borrowed:tex2D('951 history '+i,W,H,X.STORAGE_BINDING|X.COPY_SRC|X.RENDER_ATTACHMENT));
   hist=histories.map(t=>t.createView());
   }
   let bw=w,bh=h;
   const downs=[],ups=[];
   for(let i=0;i<6;i++){
    bw=Math.max(2,bw>>1);bh=Math.max(2,bh>>1);
    if(i===0){
     const bloom=new Uint32Array([bw,bh,0,0]);
     if(slot)slot.bloom=bloom;
     d.queue.writeBuffer(bloomSize,0,bloom);
    }
    const make=()=>{const t=tex2D('pyramid '+i,bw,bh,X.RENDER_ATTACHMENT);bloomTextures.push(t);return t.createView()};
    downs.push(make());
    // The last reads (lighting, muzzle and arrows) precede the full bloom overwrite.
    // Keep a slot-local view. The field texture is released with its family.
    if(i<5)ups.push(i===0&&reuseVolume29&&bw===volW&&bh===volH?fieldView:make());
   }
   firstB=hist.map(v=>[bloomPipes[0],bind(bloomPipes[0],[v,linear,{buffer:bloomSize}]),downs[0]]);
   downB=downs.slice(1).map((v,i)=>[bloomPipes[1],bind(bloomPipes[1],[downs[i],linear]),v]);
   upB=ups.map((v,i)=>[bloomPipes[2],bind(bloomPipes[2],[ups[i+1]??downs[5],linear,downs[i]]),v]).reverse();
   meterBG=bind(meter,[uni,downs[4],exp,linear]);
   finishBG=hist.map(v=>bind(finish,[uni,v,exp,ups[0],linear]));
   info.bloom={passes:11,usesField:ups[0]===fieldView,bytes:bloomTextures.reduce((n,t)=>n+t.width*t.height*8,0),sizes:bloomTextures.map(t=>[t.width,t.height])};
   info.resolution=[w,h,W,H];info.historySize=[W,H];info.displaySize=[displayW,displayH];info.early=early;info.upscale=up;info.colorBytes=(same?0:8*w*h)+16*W*H+8*256*192;
   }
  }
  rebindCSM(mid.extra[0].depth.view);
  const inputs=[tex[0],tex[1],tex[2],depthTex,hasShadow?shadowTex:depthTex];
  // Cache the fourth texture with the DRS slot. It is a color view, never a depth view.
  if(optic45&&!optic45.sparse)inputs.push(tex[3]);
  if(inputs.some((t,i)=>t!==lastBuffers[i])){
   const [albedo,normal,g2,depth,shadow,optical]=inputs.map((t,i)=>t.createView(i===3||i===4?{aspect:'depth-only'}:{}));
   aoBG=bind(aoPipe,[uni,normal,depth,{buffer:aoParams}]);
   const names=[uni,albedo,normal,optical??g2,depth,shadow,skyView,skySampler,aoView,...weatherInputs,fieldView,{buffer:gridFog}];
   shadeBG=bind(lighting,names);skinBG=null;baseNormal=normal;
   if(borrowed){
    otherAO=bind(aoPipe,[uni,hist[0],depth,{buffer:aoParams}]);
    const alt=names.slice();alt[2]=hist[0];otherShade=bind(lighting,alt);
   }
   entriesRp=[0,4,5,6,7,9,10,11,12,13,14,15,16,18].map(binding=>({binding,resource:names[binding]}));
   fieldBG=d.createBindGroup({layout:fieldPipe.getBindGroupLayout(0),entries:entriesRp});
   taaBG=hist.map((v,i)=>bind(pick29(early,up,w,h,W,H),[taaUni,hdrView,depth,g2,v,linear,hist[1-i]]));
   blurBG=hist.map(v=>bind(blurPipe,[uni,{buffer:blurParams},depth,v,linear,g2]));
   blurLensBG=null;
   if(early){
    if(shareLow)lowView=normal;
    else{
     lowTemp??=tex2D('early lens scratch',w,h,X.RENDER_ATTACHMENT);
     lowView=lowTemp.createView();
    }
    lowBlur=bind(blurPipe,[uni,{buffer:blurParams},depth,hdrView,linear,g2]);
    lowLens=bind(lensPipe,[uni,{buffer:lensParams},depth,hdrView,linear]);
    lowLensFromTemp=bind(lensPipe,[uni,{buffer:lensParams},depth,lowView,linear]);
    taaLow=hist.map((v,i)=>bind(pick29(early,up,w,h,W,H),[taaUni,lowView,depth,g2,v,linear,hist[1-i]]));
   }
   lensBG=hist.map(v=>bind(lensPipe,[uni,{buffer:lensParams},depth,v,linear]));lastBuffers=inputs;
  }
  const other=!!borrowed&&index===1;
  return {W,H,early,up,rev,hasShadow,shareLow,other,normalView:other?hist[0]:baseNormal};
 }
 function encode(enc,args,prepared){
  const {width:w,height:h,outputW:displayW=w,outputH:displayH=h,tex,depthTex,shadowTex,lightVP,params,frame,reset,cam,jitter,still=false,dt=1/60,groundY}=args;
  const {W,H,early,up,rev,hasShadow,shareLow,other}=prepared||prepare(args);
  const fresh=!!reset||!valid;
  // Rebuild in f64 to avoid cancellation after projecting world-scale map coordinates to f32.
  inv??=cam.projectionMatrix.clone();
  inv.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
  // Compute jitter from original f64 camera matrices. A rounded f32 VP can flip nearest
  // center selection on exact +/-0.25 ties in the 2x reconstruction filter.
  let k=0;if(Math.abs(params[23])>Math.abs(params[19]))k=4;if(Math.abs(params[27])>Math.abs(params[19+k]))k=8;
  const vp=U.uVP?.value?.elements,clip=inv.elements;
  const div=vp?vp[3+k]:params[19+k];
  const jx=jitter?.x??jitter?.[0]??((vp?vp[k]-clip[k]:params[16+k]-params[k])*w/(2*div));
  const jy=jitter?.y??jitter?.[1]??((vp?vp[1+k]-clip[1+k]:params[17+k]-params[1+k])*h/(2*div));
  airBlock.set(params.subarray(16,32),44);inv.invert().toArray(block,0);
  if(hasShadow)block.set(lightVP.elements??lightVP,16);
  block.set(params.subarray(48,51),32);
  const L=U.uSunDir.value,haze=E.haze??1;
  block[35]=haze;L.toArray(block,36);
  block[39]=+(E.Q.name==="軽量"); // sun.w: light preset flag, refreshed after quality changes
  const sunKey=[L.x.toFixed(3),L.y.toFixed(3),L.z.toFixed(3),haze.toFixed(2)].join('/');
  if(sunKey!==skyKey){block.set(solar(L.y,haze),40);skyKey=sunKey;info.skyUpdates++;render(enc,'951 sky LUT',sky,skyBG,skyView);}
  U.uFogP.value.toArray(block,44);U.uFilm.value.toArray(block,48);
  // Unused padding after solar RGB. No extra uniform or bind group.
  block[43]=+(!!E.b.aaTune?.notch241&&early&&W===3840&&H===2160&&displayW===W&&displayH===H);
  block[52]=E.p?.final?.u.uSharp.value??.55;block[53]=E.p?.final?.u.uWarm.value??.5;
  block[54]=(E.expBias??1)*(1+.1*block[48]);block[55]=fresh?1:1-Math.exp(-Math.max(0,dt)*1.6);
  block[56]=+rev;block[57]=+hasShadow;block[58]=frame??params[55];block[59]=Math.hypot(block[18],block[22],block[26]);
  U.uFill?.value.toArray(block,60);U.uFillAt?.value.toArray(block,64);
  block[67]=groundY??Math.min(135,block[33]-1.65);
  tBlock.set(block.subarray(0,16),0);tBlock.set(params.subarray(32,48),16);
  tBlock[32]=up?jx:0;tBlock[33]=up?jy:0;tBlock[34]=cam.near;tBlock[35]=cam.far;
  const focus=E.focus,aperture=E.dofK;
  info.lens={focus,aperture,taps:0};info.uploadBytes=896;
  const lensOn=aperture>.01&&E.Q.dof>0&&Number.isFinite(focus);
  const moving=!!E.Q.contact&&E.blur!==false&&dt>0;
  block.set([displayW,displayH,W,H],68);
  const f=lensOn?aperture:0;
  const lensReset=early&&(Math.abs(f-(lastAper??f))>.035||(f>0&&Math.abs(focus-(lastFocus??focus))*f>.085*Math.max(.1,focus)));
  lastAper=f;lastFocus=focus;
  tBlock[36]=+(fresh||lensReset);tBlock[37]=still?.045:.085;tBlock[38]=+up;tBlock[39]=+rev;tBlock[40]=1/W;tBlock[41]=1/H;
  d.queue.writeBuffer(envBuffer,0,block);d.queue.writeBuffer(taaBuffer,0,tBlock);setAtmosphere(enc,fresh,w,h);airBlock.set(params.subarray(0,16),44);splats.encode(enc);info.splats=splats.stats;
  aoArray.set([h/(2*Math.tan(cam.fov*Math.PI/360)),E.Q.ao,E.Q.aoSteps,0]);
  info.pcssTaps=E.Q.taps;info.aoSlices=E.Q.ao;info.aoSteps=E.Q.aoSteps;
  d.queue.writeBuffer(aoParams,0,aoArray);
  render(enc,'ambient occlusion',aoPipe,other?otherAO:aoBG,aoView);
  info.fogRpOn=!!modeRp&&fieldRp(enc,fresh,depthTex);
  if(!info.fogRpOn)render(enc,'field volume',fieldPipe,fieldBG,fieldView);
  if(cs59)info.crowd59=cs59.stats;
  if(cs59?.encode(enc,cam,groundY,L,mid.extra[0].block[62])){
   const pass=enc.beginRenderPass({label:'951 lighting',colorAttachments:[{view:hdrView,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}]});
   pass.setPipeline(cs59.shade);pass.setBindGroup(0,pairs59.get(other?otherShade:shadeBG));
   pass.setBindGroup(1,far59);pass.setBindGroup(2,cs59.sample);pass.draw(3);pass.end();
   info.uploadBytes+=32;
  }else render(enc,'951 lighting',lighting,other?otherShade:shadeBG,hdrView);
  const lead=s33Troop.agents?.stage?args.stage58:s33Troop.agents?.actor?.l,scale=s33Troop.U.uScale?.value?.[0]??U.uHada2.value.w;
  const stepMM=.001*scale*h/(2*Math.tan(cam.fov*Math.PI/360))*U.uHada2.value.z;
  const faceZ=lead?Math.max(.4,Math.hypot(lead.x-cam.position.x,lead.z-cam.position.z)-.5):Infinity;
  info.speakerSkin=info.skinRectPixels=0;
  const cut61=!!args.stage58;
  info.stageSkin61=cut61;info.displayMM61=cut61?stepMM*6./faceZ*displayH/h:0;
  // Mask from vsSpeaking only. Both diffusion passes still read this frame's normal.
  // Never touch hist[index], which is still sampled as the previous frame.
  if(lead&&(args.stage58||s33Troop.U.uLineFace?.value.x===lead.i)&&E.Q.hada>=17&&U.uHada.value.x>0&&(cut61||stepMM*6/faceZ/Math.max(1,U.uHada2.value.z)>3)&&(early||(W>=w&&H>=h))){
   // Project a conservative sphere around the live dialogue light. The material mask
   // remains authoritative. A missing or changing light falls back to mask only.
   let ax=0,ay=0,bx=w,by=h;
   const lit=U.uFill?.value;
   if(lit?.w>0&&Math.abs(lit.x-lead.x)+Math.abs(lit.z-lead.z)<.01){
    const x=lead.x,y=lit.y+.35*scale,z=lead.z;
    const R=1.05*scale,dist=params[3]*x+params[7]*y+params[11]*z+params[15];
    if(dist>R+.05){
     const u=(params[0]*x+params[4]*y+params[8]*z+params[12])/dist;
     const v=(params[1]*x+params[5]*y+params[9]*z+params[13])/dist;
     const cx=(.5+.5*u)*w,cy=(.5-.5*v)*h;
     const rx=4+.5*w*R*(Math.abs(cam.projectionMatrix.elements[0])+Math.abs(u))/(dist-R);
     const ry=4+.5*h*R*(Math.abs(cam.projectionMatrix.elements[5])+Math.abs(v))/(dist-R);
     if(cx+rx>0&&cx-rx<w&&cy+ry>0&&cy-ry<h){
      ax=Math.max(0,Math.floor(cx-rx));ay=Math.max(0,Math.floor(cy-ry));
      bx=Math.min(w,Math.ceil(cx+rx));by=Math.min(h,Math.ceil(cy+ry));
     }
    }
   }
   info.skinRectPixels=(bx-ax)*(by-ay);
   if(!skinBG){
    const mask=optic45?.sparse?null:tex[optic45?3:2].createView(),depth=depthTex.createView({aspect:'depth-only'});
    if(borrowed)skinScratch??=tex2D('G1 speaker scratch',w,h,X.RENDER_ATTACHMENT);
    const extra=skinScratch?.createView();
    skinBG=hist.map(v=>{
     // In early TAAU the larger destination is free and the kernel uses integer loads.
     const ng=borrowed?v:baseNormal,work=extra??(early&&!shareLow?lowView:v);
     return [hdrView,work].map((input,i)=>[bind(skinPipe,[uni,input,ng,depth,{buffer:skinDirection[i]},mask]),i?hdrView:work]);
    });
   }
   for(let k=0;k<2;k++){
    const a=((frame%8)/8+k)*Math.PI*.5;
    d.queue.writeBuffer(skinDirection[k],0,new Float32Array([stepMM*Math.cos(a),stepMM*Math.sin(a),1000/(scale*U.uHada2.value.z),(cut61?-1:1)*U.uHada.value.x*(.72+.22*Math.max(0,U.uHada2.value.z-1)),ax,ay,bx,by]));
    const [group,view]=skinBG[1-index][k];
    const p=enc.beginRenderPass({label:'speaker diffusion',colorAttachments:[{view,loadOp:'load',storeOp:'store'}]});
    p.setScissorRect(ax,ay,bx-ax,by-ay);p.setPipeline(skinPipe);p.setBindGroup(0,group);p.draw(3);p.end();
   }
   info.speakerSkin=17;
  }
  if(!info.speakerSkin&&skinScratch){skinScratch.destroy();skinScratch=skinBG=null;}
  if(prepared)info.g1Reuse={mode:borrowed?'resolve':shareLow?'early':'separate',normalSlot:borrowed?1-index:null,
    savedBytes:(borrowed&&!skinScratch||shareLow)?8*w*h:0,speakerBytes:skinScratch?8*w*h:0};
  muzzle.prepare(enc,cam,depthTex,hdrView,w,h,W,H,block,airBlock,fieldView,linear);info.muzzle=muzzle.stats;
  shotFX.encode(enc,cam,depthTex,hdrView,block.subarray(40,43));info.powder=shotFX.stats;
  closeFX.encode(enc,{cam,depthTex,hdrView,w,h,sunColor:block.subarray(40,43)});info.puffs=closeFX.stats;
  if(moving){
   blurArray[0]=Math.min(1.1,.0105/Math.max(dt,.004));
   d.queue.writeBuffer(blurParams,0,blurArray);info.uploadBytes+=16;
  }
  if(lensOn){
   const slope=Math.tan(cam.fov*Math.PI/360)/(cam.zoom||1);
   info.lens.taps=Math.max(8,E.Q.dof);
   lensArray.set([focus,aperture,slope*cam.aspect,slope,cam.near,cam.far,info.lens.taps,0]);
   d.queue.writeBuffer(lensParams,0,lensArray);info.uploadBytes+=32;
  }
  // Early TAAU alternates HDR and one internal-sized scratch surface.
  if(early&&moving)render(enc,'S33 early motion',blurPipe,lowBlur,lowView);
  if(early&&lensOn)render(enc,'S33 early DOF',lensPipe,moving?lowLensFromTemp:lowLens,moving?hdrView:lowView);
  const resolveBG=early&&(moving!==lensOn)?taaLow:taaBG;
  const selected29=pick29(early,up,w,h,W,H);
  if(kernelValues.length||args.aaMeter){
   info.aaKernel=selected29===temporal?'off':request29;
   info.resolve29=selected29===temporal?'stock':request29;
  }
  compute(enc,'951 temporal',selected29,resolveBG[index],Math.ceil(W/8),Math.ceil(H/8),args.aaStamp);
  index=1-index;
  // Keep only the final post pass open. It writes the spare texture, never the new history.
  let present=index,post49;
  if(!early&&moving){
   if(lensOn){
    // At native output the HDR input is dead after the temporal resolve.
    // When upscaling, both histories must remain output-sized. Allocate on demand.
    if(!blurView){
     if(up)blurTemp=tex2D('motion before DOF',W,H,X.RENDER_ATTACHMENT);
     blurView=up?blurTemp.createView():hdrView;
    }
    if(!blurLensBG)blurLensBG=bind(lensPipe,[uni,{buffer:lensParams},depthTex.createView({aspect:'depth-only'}),blurView,linear]);
    render(enc,'S33 motion',blurPipe,blurBG[index],blurView);
   }else{
    present=1-index;
    post49=render(enc,'S33 motion',blurPipe,blurBG[index],hist[present],join49);
   }
  }
  if(!early&&lensOn){
   // Reuse the previous texture after resolve. Preserve new history for the next frame.
   present=1-index;post49=render(enc,'S33 DOF',lensPipe,moving?blurLensBG:lensBG[index],hist[present],join49);
  }
  info.motion={active:moving,taps:moving?11:0,scale:moving?blurArray[0]:0,extraBytes:lowTemp?8*w*h:blurTemp?8*W*H:0,lensReset,postSize:early?[w,h]:[W,H]};
  arrowFX.prepare(cam,depthTex,fieldView,W,H,block);info.arrows=arrowFX.stats;info.uploadBytes+=arrowFX.stats.bytes;
  present=muzzle.late(enc,hist,present,index,arrowFX,post49);info.uploadBytes+=muzzle.stats.bytes;
  if(post49)post49.end();
  info.lateJoin49=!!(post49&&(arrowFX.stats.instances||muzzle.stats.late));
  render(enc,'bloom prefilter',...firstB[present]);
  for(const a of downB)render(enc,'bloom reduce',...a);
  compute(enc,'951 exposure',meter,meterBG,1,1);
  for(const a of upB)render(enc,'bloom scatter',...a);
  render(enc,'951 output',finish,finishBG[present],ctx.getCurrentTexture().createView());
  valid=true;info.frames++;if(fresh)info.resets++;
  info.jitter=[tBlock[32],tBlock[33]];info.history=index;info.shadow=hasShadow;info.fresh=fresh;
  return info;
 }
 return {noise3d,prepare,encode,info,invalidate(){valid=false;},inspect(){return {hdr,history:histories[index],block,tBlock}},destroy(){cs59?.destroy();release();readyRp?.pass.destroy();gridFog.destroy();bloomSize.destroy();arrowFX.destroy();muzzle.destroy();shotFX.destroy();closeFX.destroy();splats.destroy();for(const res of fieldGarbage)res.destroy();solarMap.destroy();envBuffer.destroy();taaBuffer.destroy();exposure.destroy();}};
}
