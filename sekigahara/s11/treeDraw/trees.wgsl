// S11, a3ed50f tree shaders. Tree buffers shared with compute, geometry shared with bake.
// tLeaf/tGrain are in Three UV orientation; atlas rows increase from elevation 0 to 3.
// The only material split guarding implicit derivatives is flat and primitive-constant.
diagnostic(off, derivative_uniformity);
struct View {
 clip:mat4x4f, vp:mat4x4f, prior:mat4x4f, eye:vec4f, screen:vec4f, grid:vec4f, quality:vec4f,
}
struct Env {
 windTimeLod:vec4f, sunLeaf:vec4f, veil:vec4f, proj:vec4f, viewZ:vec4f, imp:array<vec4f,4>,
}
struct Instance { root:vec4f, style:vec4f }
@group(0) @binding(0) var<uniform> f:View;
@group(0) @binding(1) var<uniform> u:Env;
@group(0) @binding(2) var<storage,read> trees:array<Instance>;
@group(0) @binding(3) var noise:texture_3d<f32>;
@group(0) @binding(4) var repeatTex:sampler;
@group(0) @binding(5) var leaves:texture_2d<f32>;
@group(0) @binding(6) var leafFilter:sampler;
@group(0) @binding(7) var grain:texture_2d<f32>;
@group(0) @binding(8) var atlasA:texture_2d<f32>;
@group(0) @binding(9) var atlasB:texture_2d<f32>;
@group(0) @binding(10) var atlasFilter:sampler;
@group(0) @binding(11) var grainFilter:sampler;
override shadow:bool = false;
fn leanOf(id:f32,k:f32)->vec2f{
 let a=fract(id*.61803)*6.2832;
 let m=fract(id*.38197+.31);
 return vec2f(cos(a),sin(a))*m*m*select(select(.085,.13,k<1.5),.045,k<.5);
}
fn barkOf(k:f32)->vec3f{
 return select(select(vec3f(.104,.094,.080),vec3f(.150,.088,.058),k<1.5),vec3f(.098,.074,.058),k<.5);
}
fn leafCol(c:vec3f,g:f32,tone:f32)->vec3f{
 return c*g*mix(vec3f(1.13,1.01,.80),vec3f(.89,.99,1.12),tone);
}
fn rgb(v:f32)->vec3f{
 let p=u32(v);
 let c=vec3f(vec3u(p,p>>8u,p>>16u)&vec3u(255u))/255.;
 return c*c;
}
fn addXZ(v:vec3f,xz:vec2f)->vec3f{return v+vec3f(xz.x,0.,xz.y);}
fn rotate(v:vec3f,r:vec2f)->vec3f{return vec3f(r.x*v.x-r.y*v.z,v.y,r.y*v.x+r.x*v.z);}
fn gust(a:vec4f)->f32{
 let uv=(a.xz-u.windTimeLod.xy*u.windTimeLod.z*4.)/120.;
 return textureSampleLevel(noise,repeatTex,vec3f(uv,.5),0.).r-.35;
}
fn windDir()->vec2f{
 let x=u.windTimeLod.xy;
 return x*inverseSqrt(max(dot(x,x),1.e-12));
}
fn ign(p:vec4f)->f32{
 let coord=vec2f(p.x,f.screen.y-p.y)+5.588238*(f.screen.w%64.);
 return fract(52.9829189*fract(dot(coord,vec2f(.06711056,.00583715))));
}
fn nearCoverage(root:vec3f)->f32{
 return (u.windTimeLod.w+3.-distance(f.eye.xyz,root))/3.;
}
struct Out { @location(0) col:vec4f, @location(1) norm:vec4f, @location(2) motion:vec4f }
fn gbuf(c:vec3f,n:vec3f,leaf:f32,now:vec4f,prev:vec4f)->Out{
 var o:Out;
 o.col=vec4f(sqrt(clamp(c,vec3f(0),vec3f(1))),0.);
 o.norm=vec4f(n*.5+.5,select(.95,u.sunLeaf.w,leaf>.5));
 // Stock emit(w,w) uses the current displaced vertex with both non-jittered camera matrices.
 o.motion=vec4f(clamp((now.xy/now.w-prev.xy/prev.w)*.5,vec2f(-1),vec2f(1)),leaf*.55,0.);
 return o;
}

struct NearOut {
 @builtin(position) p:vec4f, @location(0) now:vec4f, @location(1) prior:vec4f,
 @location(2) n:vec3f, @location(3) color:vec3f, @location(4) local:vec3f, @location(5) world:vec3f,
 @location(6) uvAo:vec3f, @location(7) @interpolate(flat) kindFade:vec2f,
}
@vertex fn nearVS(@location(0) pos:vec3f,@location(1) normal:vec3f,@location(2) uv:vec2f,
                  @location(3) ak:vec4f,@location(4) iid:u32)->NearOut{
 return treeVertex(pos,normal,uv,ak,iid);
}
@vertex fn packed121(@location(0) pos:vec3f,@location(1) nl:vec4f,@location(2) uv:vec2f,
                     @location(3) extra:vec3f,@location(4) iid:u32)->NearOut{
 return treeVertex(pos,nl.xyz,uv,vec4f(nl.w,extra),iid);
}
fn treeVertex(pos:vec3f,normal:vec3f,uv:vec2f,ak:vec4f,iid:u32)->NearOut{
 let a=trees[iid].root; let b=trees[iid].style; let id=f32(iid);
 let cs=vec2f(cos(b.x),sin(b.x));
 var p=pos;
 if(ak.w>0.){
  let h=fract(ak.w*37.7+id*.75488);
  let scale=select(.88+.26*h,.80+.42*h,b.w<.5);
  p=vec3f(pos.x*scale,pos.y+select((h-.5)*.35,0.,b.w<.5),pos.z*scale);
 }
 var v=rotate(p*vec3f(a.w,a.w*b.y,a.w),cs);
 v=addXZ(v,leanOf(id,b.w)*max(v.y,0.));
 let ph=a.x*.7+pos.y;let t=u.windTimeLod.z;
 let sway=gust(a)*1.4+sin(t*1.7+ph)*.22+sin(t*5.1+ph*3.+pos.x*4.)*.05*step(.5,ak.x);
 v=addXZ(v,windDir()*sway*ak.y*a.w*1.5);
 var c=rgb(b.z);
 if(ak.x<.5){
  c=barkOf(b.w);
  if(b.w>.5&&b.w<1.5){c*=mix(vec3f(.62,.72,.80),vec3f(1.15,1.,.9),smoothstep(1.,5.,pos.y));}
 }
 let w=vec4f(a.xyz+v,1.);
 var o:NearOut;
 o.p=f.clip*w;
 if(!shadow){
  o.now=f.vp*w;o.prior=f.prior*w;
  o.n=rotate(normal,cs);o.color=c;o.local=pos;o.world=w.xyz;
 }
 o.uvAo=vec3f(uv,ak.z);o.kindFade=vec2f(ak.x,nearCoverage(a.xyz));
 if(u.veil.w>.5){
  let s=f.eye.xz-u.veil.xz;let e=a.xz-u.veil.xz;
  let k=clamp(dot(e,s)/max(dot(s,s),.01),0.,1.);
  if(length(e)<5.6||length(e-s*k)<2.6){o.p=vec4f(9.,9.,9.,1.);}
 }
 return o;
}
@fragment fn nearZ(i:NearOut){
 if(i.kindFade.x>.5 && textureSample(leaves,leafFilter,i.uvAo.xy).a<.40){discard;}
}
@fragment fn nearFS(i:NearOut)->Out{
 let uv=i.uvAo.xy;let ao=i.uvAo.z;
 let e=i.world-f.eye.xyz;let s=u.veil.xyz-f.eye.xyz;
 let k=clamp(dot(e,s)/max(dot(s,s),1.e-10),0.,1.);
 let n=normalize(i.n);let fade=i.kindFade.y;
 if(i.kindFade.x<.5){
  let b=textureSample(grain,grainFilter,uv*vec2f(3.,.22)).g;
  let ft=textureSample(grain,grainFilter,uv*vec2f(5.,.9)+b*.05).r;
  let m=textureSample(grain,grainFilter,i.local.xz*.4+i.local.y*.23).b;
  let dx=dpdx(i.world);let dy=dpdy(i.world);let r1=cross(dy,n);let r2=cross(n,dx);
  let h=(b*.7+ft*.3)*.05;let det=dot(dx,r1);
  let gr=sign(det)*(dpdx(h)*r1+dpdy(h)*r2);
  let nr=abs(det)*n-gr*(1.-smoothstep(12.,45.,length(e)));
  let corrected=select(n,normalize(nr),dot(nr,nr)>1.e-30);
  var c=i.color*(.25+1.15*b+.45*ft)*ao;
  c=mix(c,vec3f(.060,.072,.034)*(.6+.8*ft),smoothstep(.50,.72,m+.22*(1.-smoothstep(.1,1.6,i.local.y)))*.6);
  if(u.veil.w>.5&&k<.92&&length(e-s*k)<mix(2.2,1.,k)){discard;}
  if(fade<1.&&ign(i.p)>=fade){discard;}
  return gbuf(c,corrected,0.,i.now,i.prior);
 }
 let t=textureSample(leaves,leafFilter,uv);
 let lod=max(length(dpdx(uv)),length(dpdy(uv)))*1024.;
 if(u.veil.w>.5&&length(e-s*k)<mix(2.6,1.25,k)+.5*textureSample(grain,grainFilter,i.local.xy*.3).b){discard;}
 if(fade<1.&&ign(i.p)>=fade){discard;}
 if(t.a<mix(.42,.27,clamp(log2(max(lod,1.))*.28,0.,1.))){discard;}
 let q=t.rgb/max(t.a,.2);
 let c=leafCol(i.color,(.30+1.10*q.r)*ao,q.g);
 let normal=normalize(n+vec3f(q.g-.5,(q.g+q.b-1.)*.35,q.b-.5)*1.25);
 return gbuf(c,normal,1.,i.now,i.prior);
}

struct BoardOut {
 @builtin(position) p:vec4f, @location(0) now:vec4f, @location(1) prior:vec4f,
 @location(2) uvz:vec3f, @location(3) @interpolate(flat) bin:vec4f,
 @location(4) @interpolate(flat) color:vec3f, @location(5) @interpolate(flat) rotR:vec3f,
}
fn projZ(z:f32)->f32{
 let p=u.proj;
 return (p.x*z+p.y)/(p.z*z+p.w);
}
@vertex fn boardVS(@location(0) pos:vec3f,@location(4) iid:u32)->BoardOut{
 let a=trees[iid].root;let b=trees[iid].style;let id=f32(iid);let box=u.imp[u32(b.w)];
 let cs=vec2f(cos(b.x),sin(b.x));let cy=box.z*a.w*b.y;
 let ctr=a.xyz+vec3f(0.,cy,0.);
 let d=normalize(select(f.eye.xyz-ctr,u.sunLeaf.xyz,shadow));
 let local=rotate(d,vec2f(cs.x,-cs.y));
 let h1=fract(sin(id*12.9898)*43758.5453);let h2=fract(h1*57.31);
 let az=atan2(local.x,local.z)/6.283185*16.;
 let angle=floor(az+h1*.7+.15);let ai=angle-16.*floor(angle/16.);
 let el=asin(clamp(local.y,-1.,1.));let ef=(el-.04)/.47;
 let ei=clamp(floor(ef+h2*.8+.1),0.,3.);
 let elev=.04+.47*ei;let y=ai/16.*6.283185;
 let D=vec3f(sin(y)*cos(elev),sin(elev),cos(y)*cos(elev));
 let right=vec3f(cos(y),0.,-sin(y));let up=cross(D,right);
 let p=pos.xy;
 var v=right*p.x*box.x+up*p.y*box.y;
 v=rotate(v*vec3f(a.w,a.w*b.y,a.w),cs);
 v=addXZ(v,leanOf(id,b.w)*max(v.y+cy,0.));
 v=addXZ(v,windDir()*(gust(a)*1.4+sin(u.windTimeLod.z*1.7+a.x*.7)*.22)*.10*a.w*(p.y+1.));
 let w=vec4f(ctr+v,1.);let viewZ=dot(u.viewZ,w);
 var o:BoardOut;
 o.p=f.clip*w;o.uvz=vec3f(p*.5+.5,viewZ);
 o.bin=vec4f(ai,b.w*4.+ei,b.w,nearCoverage(a.xyz));
 if(!shadow){
  o.now=f.vp*w;o.prior=f.prior*w;o.color=rgb(b.z);
  o.rotR=vec3f(cs,box.w*a.w);
  let front=viewZ+o.rotR.z;
  if(u.proj.z*front+u.proj.w>.01){o.p.z=min(1.,projZ(front))*o.p.w;}
 }
 return o;
}
struct BoardTap { a:vec4f, uv:vec2f, lod:f32, cut:f32 }
fn sampleBoard(uv:vec2f,tile:vec2f)->BoardTap{
 let size=vec2f(144.,208.);
 let dx=dpdx(uv)*size;let dy=dpdy(uv)*size;
 let lod=clamp(.5*log2(max(1.e-12,max(dot(dx,dx),dot(dy,dy)))),0.,4.5);
 let level=max(0.,lod-.5);
 let pad=.6*exp2(level)/size;
 let uv2=(tile+clamp(uv,pad,1.-pad))/16.;
 var t:BoardTap;
 t.a=textureSampleLevel(atlasA,atlasFilter,uv2,level);
 t.uv=uv2;t.lod=level;t.cut=mix(.44,.22,clamp(lod*.35,0.,1.));
 return t;
}
@fragment fn boardZ(i:BoardOut){
 let tap=sampleBoard(i.uvz.xy,i.bin.xy);
 if(tap.a.a<tap.cut){discard;}
}
struct BoardPixel {
 @location(0) col:vec4f,@location(1) norm:vec4f,@location(2) motion:vec4f,@builtin(frag_depth) depth:f32,
}
@fragment fn boardFS(i:BoardOut)->BoardPixel{
 let tap=sampleBoard(i.uvz.xy,i.bin.xy);
 if(i.bin.w>0.&&ign(i.p)<i.bin.w){discard;}
 if(tap.a.a<tap.cut){discard;}
 let k=1./max(tap.a.a,.05);
 let q=textureSampleLevel(atlasB,atlasFilter,tap.uv,tap.lod)*k;
 let n=normalize(rotate(q.rgb*2.-1.,i.rotR.xy)+vec3f(0.,.04,0.));
 let g=tap.a.r*k/.6;let leaf=step(.5,tap.a.g*k);
 let c=mix(barkOf(i.bin.z)*g,leafCol(i.color,g,tap.a.b*k),leaf);
 let shade=gbuf(c,n,leaf,i.now,i.prior);
 var o:BoardPixel;
 o.col=shade.col;o.norm=shade.norm;o.motion=shade.motion;
 o.depth=clamp(projZ(i.uvz.z+(q.a*2.-1.)*i.rotR.z),0.,1.);
 return o;
}
