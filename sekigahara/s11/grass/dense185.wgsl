// S11. Ground fields and DEM helpers are supplied by createGround(). Same device,
// same 3D wind field and clock as the trees, and the same ViewData as the troops.
@group(0) @binding(12) var<uniform> grass:Params;
@group(0) @binding(13) var<storage,read> tiles:array<u32>;
@group(0) @binding(14) var windNoise:texture_3d<f32>;
@group(0) @binding(15) var windSampler:sampler;
@group(0) @binding(16) var footprints:texture_2d<f32>;
fn hash22(p:vec2f)->vec2f{
 var h=fract(p.xyx*vec3f(.1031,.1030,.0973));
 h+=vec3f(dot(h,h.yzx+33.33));
 return fract((h.xx+h.yz)*h.zy);
}
fn noise(p:vec2f,z:f32)->f32{return textureSampleLevel(windNoise,windSampler,vec3f(p,z),0.).r;}
fn glade(p:vec2f)->f32 {
 var g=textureSampleLevel(clearMap,clampTex,p/s.demInfo.zw+.5,0.).r;
 if(grass.glade[0].w<.5){return g;}
 for(var i=0u;i<3u;i++){
  let a=grass.glade[i];let b=grass.glade[i+1u];if(b.w<.5){break;}
  let e=b.xy-a.xy;let t=clamp(dot(p-a.xy,e)/max(1e-8,dot(e,e)),0.,1.);
  g=max(g,1.-smoothstep(.78,1.08,length(p-a.xy-e*t)/max(1e-6,mix(a.z,b.z,t))));
 }
 return g;
}
fn tramp(p:vec2f)->vec2f{
 let r=grass.tr;if(r.z<=0.){return vec2f(0);}
 let uv=(p-r.xy)/r.z+.5;let e=abs(uv-.5);let f=1.-smoothstep(.40,.5,max(e.x,e.y));
 let n=noise(p/27.,.71)*.62+noise(p/7.3,.23)*.38;
 let t=textureSampleLevel(footprints,clampTex,uv,0.).rg;
 let b=r.w*smoothstep(.37,.55,n);return max(t,vec2f(b*.95,b))*f;
}
override surface120:bool=false;
struct Blade {
 @builtin(position) clip:vec4f,
 @location(0) color:vec4f, @location(1) normal:vec3f,
 @location(2) cur:vec4f, @location(3) prior:vec4f,
}
@vertex fn blade(@location(0) pos:vec3f,@location(1) k:vec2f,@location(2) layer:u32,
                 @builtin(instance_index) ii:u32)->Blade{
 var o:Blade;o.clip=vec4f(0,0,-9,1);o.cur=vec4f(1);o.prior=vec4f(1);
 let grid=grass.layer[layer*3u];let geom=grass.layer[layer*3u+2u];
 let cellSize=grid.x;let n=grid.y;let startD=grid.w;let sc=geom.z;let kind=geom.w;
 let slot=select(layer,layer+2u,frame.screen.z<0.);
 let key=tiles[slot*u32(grass.size.w)+(ii>>4u)];
 let ci=vec2f(vec2u(key&65535u,key>>16u)+vec2u(ii&3u,(ii>>2u)&3u));
 let cam=frame.eye.xyz;
 let cell=floor(cam.xz/cellSize)+ci-n*.5;
 let h=hash22(cell+kind*71.);let h2=hash22(cell+13.7+kind*9.);
 var p=(cell+h)*cellSize;let d=distance(p,cam.xz);let R=cellSize*n*.5;
 if(any(ci>=vec2f(n))||d>R||d<startD||abs(p.x)>s.demInfo.z*.499||p.y< -s.demInfo.w*.499||p.y>s.bounds.w-8.){return o;}
 // Same stable per-cell hand-over on the main and shadow paths.
 var s91=0.;var e91=0.;
 if(grass.clear.z>.5){
  let own=fract(h.x*7.31+h2.x*3.17);
  s91=startD*(1.+.7*own);e91=R*(.52+.34*own);
  if(grass.clear.z>1.5){s91=startD*(1.+.30*own);e91=R*(.72+.12*own);}
  // Dense: early exit only for blades of zero height, before any texture reads.
  if(grass.clear.z>1.5&&(d<s91||d>e91+R*.16)){return o;}
 }
 let uv=surfaceUV(p);let cov=textureSampleLevel(maskMap,clampTex,uv,0.).rgb;
 let fld=smoothstep(.45,.6,cov.r);
 // Existing plume rejection depends only on the coverage already fetched.
 if(surface120&&kind>.5&&fld>.5){return o;}
 let w=water(uv);
 var l=0.;if(!surface120){l=levee(uv);}
 if(w<.7||cov.r<.05){return o;}
 let cut120=works(p);
 if(cut120.y>.30&&h2.y>.10){return o;}
 let road=1.-smoothstep(.26,.40,cov.b);
 if(road>.4&&h2.x>.06){return o;}
 if(surface120){l=levee(uv);}
 var base=textureSampleLevel(colorMap,clampTex,uv,1.).rgb*1.15;
 var hh=1.;let pat=noise(p/95.,.3);let lev=l<1.05;
 var tint=vec3f(1.05,1.1,.72);var wood=cov.g*(1.-smoothstep(.17,.24,cov.r));
 if(wood>.3){
  let gd=glade(p);wood*=1.-gd;base=mix(base,vec3f(.150,.138,.058)*.95,gd);
 }
 var moved120=false;
 if(kind>.5){
  if(fld>.5||wood>.35||smoothstep(.5,.66,pat+(h2.y-.5)*.25)<.1||lev){return o;}
  hh=.75+.65*h2.x;tint=vec3f(1.5,1.3,.8);
 }else if(fld>.5&&!lev){
  if(l<1.3){return o;}
  hh=.36+.22*h2.x;
  let a=cov.g*2.2-1.;let ca=cos(a);let sa=sin(a);
  let r=mat2x2f(ca,-sa,sa,ca);var q=r*p;
  moved120=true;
  q.y=(floor(q.y/.6)+.5)*.6;p=mix(p,transpose(r)*q,.85);
  tint=mix(vec3f(1.9,1.5,.72),vec3f(1.2,1.25,.6),step(.8,h2.y));
 }else if(lev){
  hh=.7+.7*h2.x;base=vec3f(.17,.17,.062);
  tint=mix(vec3f(1.,1.12,.8),vec3f(1.7,1.25,.6),h2.y*.7);
 }else if(wood>.5){
  if(h2.x>.35+.6*pat){return o;}
  hh=.6+.9*h2.y*pat;tint=mix(vec3f(.9,1.2,.55),vec3f(1.5,1.2,.55),step(.8,h2.y));
  base=vec3f(.060,.082,.030);
 }else{
  hh=.55+.95*pat*h2.x+.25;tint=mix(vec3f(1.05,1.12,.66),vec3f(1.75,1.35,.7),h2.y);
 }
 var nearFade=1.;
 if(grass.clear.z>.5){
  if(startD>0.){nearFade=smoothstep(s91,s91*1.25,d);}
  hh*=(1.-smoothstep(e91,e91+R*select(.14,.16,grass.clear.z>1.5),d))*nearFade;
 }else{
 if(startD>0.){nearFade=smoothstep(startD,startD*1.35,d);}
 hh*=(1.-smoothstep(R*.72,R,d))*nearFade;
 }
 let clearing=grass.clear.x;let kusa=grass.clear.y;
 if(clearing>0.){hh*=mix(select(.4,.12,kind>.5),1.,smoothstep(clearing*.55,clearing,d));}
 if(d<kusa*1.2){hh*=smoothstep(kusa*.9,kusa*1.2,length(vec2f(d,cam.y-dem(p))));}
 var tr=vec2f(0);if(d<90.){tr=tramp(p);}
 let pressed=tr.x*(.75+.5*h.x);hh*=1.-min(.84,pressed*.86);
 let t=k.x;let angle=h2.y*6.283+h.x*9.;let ca=cos(angle);let sa=sin(angle);
 var width=select(1.,1.+.9*smoothstep(16.,75.,d),grass.clear.z>.5&&cellSize<.3);
 if(grass.clear.z>1.5&&kind<.5&&cellSize>=.3){
  width+=select(.35,.22,cellSize>1.)*smoothstep(38.,145.,d);
 }
 var vxz=mat2x2f(ca,sa,-sa,ca)*(pos.xz*sc*mix(1.,.7,fld)*width);var vy=pos.y*sc*hh;
 let wind=grass.time.xy;let wd=wind/max(1e-9,length(wind));let tm=grass.time.z;
 let g1=noise((p-wind*tm*3.2)/46.,tm*.03)-.32;
 let g2=sin(tm*3.4+h.x*9.+p.x*.7)*.12;
 let sw=(g1*.95+g2)*t*t*vy*select(.75,.08,fld>.5&&!lev);
 vxz+=wd*sw*(1.-min(1.,pressed));vy-=abs(sw)*.25;
 if(pressed>.05){let q=h.y*6.283;vxz+=vec2f(cos(q),sin(q))*t*min(1.,pressed)*.30*sc;}
 // Only the rice-row snap changes the sample position. Wind and trampling
 // move the blade vertices, not the original height-map lookup.
 var terrain120=vec3f(l,w,cut120.x);
 if(!surface120||moved120){
  let tuv=surfaceUV(p);
  terrain120=vec3f(levee(tuv),water(tuv),works(p).x);
 }
 let relief=.34*(1.-smoothstep(.35,1.25,terrain120.x))-1.15*(1.-smoothstep(-1.2,1.6,terrain120.y))+terrain120.z;
 let world=vec4f(p.x+vxz.x,dem(p)+relief+vy,p.y+vxz.y,1.);
 o.clip=frame.clip*world;
 if(frame.screen.z<0.){return o;}
 if(frame.screen.z==0.){o.clip.z=(o.clip.z+o.clip.w)*.5;}
 // Vary the close blade tilt and transmission with the existing per-cell seed.
 let weight34=1.-smoothstep(18.,66.,d);
 let spread=.4+weight34*(.15+.09*h.y);
 let tip=.5-weight34*.19;
 o.normal=normalize(vec3f(ca*spread+wd.x*sw*.5,1.1,sa*spread+wd.y*sw*.5));
 var gc=base*tint*(.45+.85*t)*(.8+.4*h.y);
 if(k.y>.5){gc=vec3f(.36,.30,.19)*(.75+.4*h.x);}
 gc=mix(gc,vec3f(.105,.078,.046)*(.55+.7*h.y),min(.8,tr.y*.75));
 gc*=1.-.12*grass.time.w*h2.x;
 gc*=1.-(.5-tip)*.65*t;
 o.color=vec4f(gc,.35+tip*t);
 // a3ed50f emits W0 to both matrices. Never substitute the light VP as history.
 o.cur=frame.vp*world;o.prior=frame.prior*world;
 return o;
}
struct GBuffer { @location(0) color:vec4f, @location(1) normal:vec4f, @location(2) velocity:vec4f }
@fragment fn fs(v:Blade)->GBuffer{
 var o:GBuffer;
 o.color=vec4f(sqrt(clamp(v.color.rgb,vec3f(0),vec3f(1))),0.);
 o.normal=vec4f(normalize(v.normal)*.5+.5,.72);
 let vel=clamp((v.cur.xy/v.cur.w-v.prior.xy/v.prior.w)*.5,vec2f(-1),vec2f(1));
 o.velocity=vec4f(vel,v.color.a,0.);
 return o;
}
