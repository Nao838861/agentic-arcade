// Geometry, atlases and fields from the running 9512715 YP/ZP world.
// This is a separate G-buffer pass implementation. It does not call WebGL.
// G100. Match the 60 cm stalk centres in s11/grass/draw.wgsl. No extra atlas or samples.
const stubble100=new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search).get('stubble100')!=='0';
const defaultTerrain55 = /* wgsl */ `
struct ViewData {
 clip:mat4x4f, vp:mat4x4f, prior:mat4x4f, eye:vec4f, screen:vec4f, grid:vec4f, quality:vec4f,
}
struct Surface {
 demInfo:vec4f, bounds:vec4f, distant:vec4f, weather:vec4f,
 hole:vec4f, grid1:vec4f, grid2:vec4f, mz:vec4f, mw:vec4f,
}
@group(0) @binding(0) var<uniform> frame:ViewData;
@group(0) @binding(1) var<uniform> s:Surface;
@group(0) @binding(2) var<storage,read> heights:array<f32>;
@group(0) @binding(3) var clampTex:sampler;
@group(0) @binding(4) var repeatTex:sampler;
@group(0) @binding(5) var colorMap:texture_2d<f32>;
@group(0) @binding(6) var maskMap:texture_2d<f32>;
@group(0) @binding(7) var leveeMap:texture_2d<f32>;
@group(0) @binding(8) var waterMap:texture_2d<f32>;
@group(0) @binding(9) var grainMap:texture_2d<f32>;
@group(0) @binding(10) var farMap:texture_2d<f32>;
@group(0) @binding(11) var clearMap:texture_2d<f32>;
fn surfaceUV(p:vec2f)->vec2f { return (p/s.demInfo.zw+.5)*vec2f(1.,s.weather.x); }
fn dem(p:vec2f)->f32 {
 let g=clamp((p/s.demInfo.zw+.5)*(s.demInfo.xy-1.),vec2f(0.),vec2f(s.demInfo.x,s.weather.y)-1.001);
 let stride=u32(s.demInfo.x);
 let n=u32(g.y)*stride+u32(g.x);let f=fract(g);
 return mix(mix(heights[n],heights[n+1u],f.x),mix(heights[n+stride],heights[n+stride+1u],f.x),f.y);
}
fn bend91(q:vec2f)->vec2f{
 let A=abs(q.x);let v=vec2f(A-63.8434,q.y-(-70.9223));let t=atan2(v.x,v.y);
 if(A>63.8434&&t>0.4547){return vec2f(select(1.,-1.,q.x<0.)*(88.+55.0000*(t-0.4547)),length(v)-55.0000);}
 return vec2f(q.x,q.y+q.x*q.x/360.);
}
fn works(p:vec2f)->vec2f {
 let e=p-s.mz.xy;if(s.mw.w<.5 || dot(e,e)>24025.0000){return vec2f(0);}
 let bd=bend91(vec2f(dot(e,vec2f(-s.mz.w,s.mz.z)),dot(e,s.mz.zw)));let a=bd.x;var k=bd.y;
 let wf=1.-smoothstep(84.,150.,abs(a));
 if(abs(a)>150.5000 || k< -4. || k>10.){return vec2f(0);}
 let g=(a-5.4)/s.mw.z;
 let m=smoothstep(2.6,4.4,abs(g-clamp(floor(g+.5),-3.,2.))*s.mw.z)*(1.-smoothstep(146.5000,150.5000,abs(a)));
 let c=select(2.*a/s.mw.y,0.,abs(a)>88.);k=k/sqrt(1.+c*c)+.16*sin(a*.83)+.10*sin(a*2.1+1.);
 let q=(k-vec3f(.1,3.5,6.1))/vec3f(1.7,1.75,1.2);
 let u=max(vec3f(0),1.-q*q);
 return m*vec2f(mix(.4,1.,wf)*.62*u.x*u.x+wf*(.22*u.z*u.z-1.10*u.y*sqrt(u.y)),mix(.5*(1.-smoothstep(1.2,2.4,k)),1.,wf)*smoothstep(-1.9,-.6,k)*(1.-smoothstep(5.8,7.2,k)));
}
// The shared pose source follows WebGL flipY. Color and material maps are north-first.
fn reliefUV(uv:vec2f)->vec2f {return select(uv,vec2f(uv.x,1.-uv.y),s.weather.w>.5);}
fn levee(uv:vec2f)->f32 {
 let v=abs(textureSampleLevel(leveeMap,clampTex,reliefUV(uv),0.).rgb*16.-8.);
 return min(v.r,min(v.g,v.b));
}
fn water(uv:vec2f)->f32 {return textureSampleLevel(waterMap,clampTex,reliefUV(uv),0.).r*24.-12.;}
override clipHole57:bool=false;
struct Pixel {
 @builtin(position) pos:vec4f,@location(0) world:vec3f,@location(1) n:vec3f,
 @location(2) now:vec4f,@location(3) prev:vec4f,@location(4) @interpolate(flat) part:u32,
}
@vertex fn vert(@location(0) pos:vec3f,@location(1) normal:vec3f,@builtin(instance_index) part:u32)->Pixel{
 var v:Pixel;v.part=select(part,part&3u,clipHole57);v.world=pos;v.n=normal;
 if(v.part>0u){
  let grid=select(s.grid1,s.grid2,v.part==2u);
  let p=pos.xz*grid.z+grid.xy;let uv=surfaceUV(p);
  let radius=max(abs(pos.x),abs(pos.z))*grid.z;
  let relief=.34*(1.-smoothstep(.35,1.25,levee(uv)))-1.15*(1.-smoothstep(-1.2,1.6,water(uv)))+works(p).x;
  v.world=vec3f(p.x,dem(p)+relief*(1.-smoothstep(grid.w*.80,grid.w*.96,radius)),p.y);
  let ds=vec2f(s.demInfo.z/(s.demInfo.x-1.),0.);
  v.n=normalize(vec3f(dem(p-ds)-dem(p+ds),2.*ds.x,dem(p-ds.yx)-dem(p+ds.yx)));
 }
 let w=vec4f(v.world,1.);v.pos=frame.clip*w;
 if(frame.screen.z==0.){v.pos.z=(v.pos.z+v.pos.w)*.5;}
 // Tag bit 2 is private to validated main-pass grids. A one-cell inset
 // plus slack guarantees every incident triangle is discarded, even at a seam.
 if(clipHole57 && (part==4u || part==5u)){
  let p=v.world.xz;
  let d=abs(p-s.hole.xy);
  let pad=select(17.,abs(s.grid1.z)+1.,part==5u);
  let hide=max(d.x,d.y)+pad < select(s.hole.z,s.hole.w,part==5u);
  let inside=all(p>s.bounds.xy+pad)&&all(p<s.bounds.zw-pad);
  if(hide && (part==5u || inside)){v.pos.z=-1.;}
 }
 v.now=frame.vp*w;v.prev=frame.prior*w;
 return v;
}
fn hash12(p:vec2f)->f32 {
 var h=fract(p.xyx*.1031);h+=vec3f(dot(h,h.yzx+33.33));return fract((h.x+h.y)*h.z);
}
fn tn(p:vec2f)->f32 {
 let i=floor(p);let f=fract(p);let u=f*f*(3.-2.*f);
 return mix(mix(hash12(i),hash12(i+vec2f(1,0)),u.x),mix(hash12(i+vec2f(0,1)),hash12(i+1.),u.x),u.y);
}
fn fbm(p:vec2f)->f32{return tn(p)*.5+tn(p*2.03+17.)*.3+tn(p*4.01+31.)*.2;}
struct GB { @location(0) g0:vec4f, @location(1) g1:vec4f, @location(2) g2:vec4f }
@fragment fn frag(v:Pixel)->GB {
 let p=v.world.xz;let uv=surfaceUV(p);
 let outside=any(p<s.bounds.xy)||any(p>s.bounds.zw);
 let rel=abs(p-s.hole.xy);let d=max(rel.x,rel.y);
 let skip=select(outside||(v.part==1u&&d<s.hole.w),!outside&&d<s.hole.z,v.part==0u);
 let dx=dpdx(v.world);let dy=dpdy(v.world);
 let fp=max(max(length(dx.xz),length(dy.xz)),.001);
 let dist=length(v.world-frame.eye.xyz);let eye=normalize(frame.eye.xyz-v.world);
 let nearness=1.-smoothstep(260.,700.,dist);
 var n=normalize(v.n);
 let faruv=(p-s.distant.xy)/s.distant.zw;
 let far=textureSample(farMap,clampTex,clamp(faruv,vec2f(.002),vec2f(.998)));
 var base=textureSample(colorMap,clampTex,uv).rgb;
 var mask=textureSample(maskMap,clampTex,uv).rgb;
 if(outside){
  let edge=smoothstep(.46,.495,max(abs(faruv.x-.5),abs(faruv.y-.5)));
  let wd=smoothstep(.05,.13,1.-n.y+(tn(p/900.)-.5)*.03);
  base=mix(far.rgb,mix(vec3f(.22,.19,.09),vec3f(.030,.044,.020),wd),edge);
  mask=vec3f(.15,mix(clamp(far.a*2.-1.,0.,1.),wd,edge),1.);
 }
 let grow=smoothstep(.17,.24,mask.r);let land=smoothstep(.03,.12,mask.r);
 let clear=textureSampleLevel(clearMap,clampTex,p/s.demInfo.zw+.5,0.).rg;
 let gd=clear.x*mask.g*(1.-grow)*land;
 let wood=mask.g*(1.-grow)*land-gd;let meadow=(1.-mask.g)*(1.-grow)*land+gd;
 // G100. At gd==0 both clearing noise colours have zero weight. Use the existing branch.
 ${new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search).get('glade100')==='0'?`
 base=mix(base,vec3f(.150,.138,.058)*(.78+.5*fbm(p/23.))*mix(vec3f(1),vec3f(.62,.78,.62),smoothstep(.45,.7,fbm(p/61.+9.))),gd);
 if(gd>0.){base=mix(base,vec3f(.235,.185,.115)*(.8+.4*fbm(p/6.)),.85*clear.y);}`:`
 if(gd>0.){
  base=mix(base,vec3f(.150,.138,.058)*(.78+.5*fbm(p/23.))*mix(vec3f(1),vec3f(.62,.78,.62),smoothstep(.45,.7,fbm(p/61.+9.))),gd);
  base=mix(base,vec3f(.235,.185,.115)*(.8+.4*fbm(p/6.)),.85*clear.y);}`}
 let bend=vec2f(sin(p.y*.19+sin(p.x*.09)),cos(p.x*.23+p.y*.07));
 let broad=textureSample(grainMap,repeatTex,mat2x2f(.8,.6,-.6,.8)*p/17.).rgb;
 let fine=textureSample(grainMap,repeatTex,(p+bend*.23)/2.1).rgb;
 let micro=textureSample(grainMap,repeatTex,p*mat2x2f(.6,-.8,.8,.6)/.63).rgb;
 let tuft=textureSample(grainMap,repeatTex,p/1.3).r;
 let pebble=textureSample(grainMap,repeatTex,p/.9).g;
 let fld=smoothstep(.30,.79,mask.r+(fine.g-.5)*.18);
 let lv=abs(textureSample(leveeMap,clampTex,reliefUV(uv)).rgb*16.-8.);
 let ld=select(min(lv.x,min(lv.y,lv.z)),9.,outside);
 let ws=select(textureSample(waterMap,clampTex,reliefUV(uv)).r*24.-12.,12.,outside);
 let m1=fbm(p/70.);let m2=tn(p/260.+7.);
 var nat=base*(1.+(m1-.5)*.34+(m2-.5)*.30);
 if(wood>.004){
  let grove=fbm(p/19.+3.);
  let tint=mix(vec3f(.66,.74,.66),vec3f(1.22,1.16,.95),smoothstep(.3,.7,grove))*mix(vec3f(1),vec3f(1.45,.98,.62),smoothstep(.52,.72,fbm(p/140.+41.))*.55);
  let nearWood=mix(vec3f(.075,.052,.030),vec3f(.045,.058,.022),smoothstep(.42,.62,fbm(p/7.)))*(.5+1.1*fine.b);
  let farWood=mix(nat*vec3f(.62,.66,.52)*tint,vec3f(.036,.042,.019)*(.6+.8*m1)*tint,.78);
  nat=mix(nat,mix(nearWood,farWood,smoothstep(60.,260.,dist)),wood);
 }
 let sus=smoothstep(.56,.66,fbm(p/11.+5.)+(m1-.5)*.3);
 let meadowColor=mix(nat*(1.+(fine.r-.5)*.8*nearness),nat*vec3f(1.5,1.36,1.02)*(.9+.25*fine.g),sus*.55);
 var alb=mix(base,mix(nat,meadowColor,meadow),1.-grow);
 let a=mask.g*2.2-1.;let ca=cos(a);let sa=sin(a);
 // Measure the footprint across the rows. Long pixels along a furrow need not erase it.
 ${stubble100?`
 let pitch100=ca*p.y-sa*p.x;
 let rows100=1.-smoothstep(.12,.30,max(.45*fp,fwidth(pitch100)));
 let row= -cos(pitch100*10.4719755)*rows100;
 let cover100=smoothstep(12.,29.,dist)*nearness;`:`
 let plot=mat2x2f(ca,-sa,sa,ca)*p+bend*.11;
 let row=cos(plot.y*10.47)*(1.-smoothstep(.10,.34,max(fp*2.,fwidth(plot.y))));`}
 let along=abs(dot(normalize(eye.xz+.0001),vec2f(ca,-sa)));
 alb*=mix(1.,mix(.8,1.2,along*along),fld*smoothstep(.2,.6,length(eye.xz)));
 var paddy=fld*(1.-smoothstep(.030,.055,abs(mask.r-.5325)))*smoothstep(1.2,2.2,ld);
 let sf=mix(mix(mix(fine.g,fine.b,.35),fine.b,wood),fine.r,fld);
 var hgt=fld*(row*.018+(broad.r-.5)*.05)+((sf-.5)*.055+(broad.g-.5)*.05+(micro.g-.5)*.016)*nearness;
 alb*=mix(1.,max(.22,1.+(sf-.5)*1.5+(broad.b-.5)*.7+(micro.r-.5)*.55+row*.12*fld),nearness);
 alb+=vec3f(.05,.034,.012)*fld*nearness*smoothstep(.5,.75,micro.r);
 ${stubble100?`
 // Reuse two filtered grain channels for broken straw tips and the darker soil between them.
 let stems100=fld*(.42+.32*row+(tuft-.5)*.65);
 let blades100=meadow*(.33+(broad.g-.5)*.7+(tuft-.5)*.52);
 alb*=1.+cover100*(stems100*vec3f(.28,.14,-.19)+blades100*vec3f(.14,.12,-.17));`:''}
 let dirt=1.-smoothstep(-.65,.65,mask.b*14.-4.+(fine.g-.5)*.95);
 alb=mix(alb,vec3f(.25,.175,.105)*max(.3,1.+(fine.g-.5)*1.2+(micro.g-.5)*.6),dirt*land);
 hgt-=dirt*.05*smoothstep(.42,.6,broad.g)*nearness;
 let low=1.-smoothstep(.34,.56,broad.g*.55+fine.g*.25+tn(p/6.)*.35);
 var pud=smoothstep(.36,.60,low*(fld*.95+dirt*.9)*s.weather.z)*(1.-smoothstep(120.,420.,dist));
 paddy*=smoothstep(.40,.56,.62+(tn(p/9.)-.5)*.5+(fine.g-.5)*.4);
 var wet=s.weather.z*(.35+.5*fld+.4*dirt)*(1.-wood*.6);
 let fw=clamp(length(vec2f(dpdx(ld),dpdy(ld)))*1.1,.001,fp);
 let cot=length(eye.xz)/max(eye.y,.03);let fa=max(fw/fp,.02);
 let wr=1.+.30*min(cot,14.)*min(fa*cot*.5+.15,1.)*smoothstep(120.,500.,dist);let wb=max(wr,fw);
 let body=(1.-smoothstep(wb-fw*.5,wb+fw*.5,ld))*wr/wb;
 alb=mix(alb,vec3f(.155,.146,.058)*(1.+(tuft-.5)*1.1*nearness),body*.92);
 pud*=1.-min(1.,body*1.6);paddy*=1.-min(1.,body*1.6);wet*=1.-body*.5;
 let uvStep=1.2/s.demInfo.zw*vec2f(1.,s.weather.x);
 let gl=vec2f(levee(uv+vec2f(uvStep.x,0))-levee(uv-vec2f(uvStep.x,0)),levee(uv+vec2f(0,uvStep.y))-levee(uv-vec2f(0,uvStep.y)));
 n=normalize(n+vec3f(gl.x,0,gl.y)*mix(.36,.7,smoothstep(200.,900.,dist))*smoothstep(.3,.6,ld)*(1.-smoothstep(1.,1.35,ld))*(1.-smoothstep(.7,2.6,fw)));
 let wetR=1.-smoothstep(-fp*.5,fp*.5,ws+.15);let gw=max(1.5,fp);
 let grav=(1.-smoothstep(gw-fp*.5,gw+fp*.5,ws))*1.5/gw;
 alb=mix(alb,vec3f(.30,.27,.22)*(.5+pebble),grav*.9);hgt+=grav*(pebble-.5)*.12*nearness;
 wet=max(wet,1.-smoothstep(.2,2.4,ws));
 let r1=cross(dy,n);let r2=cross(n,dx);let det=dot(dx,r1);
 let grad=sign(det)*(dpdx(hgt)*r1+dpdy(hgt)*r2);
 if(skip){discard;}
 if(abs(det)>.0000001){n=normalize(abs(det)*n-grad*mix(1.,.6,smoothstep(200.,900.,dist))*(1.-smoothstep(1800.,3000.,dist)));}
 let trench=works(p);if(trench.y>0.){alb=mix(alb,mix(vec3f(.150,.104,.062),vec3f(.062,.045,.031),1.-smoothstep(-.70,.10,trench.x)),trench.y*.95);pud*=1.-trench.y;paddy*=1.-trench.y;}
 pud=max(pud,paddy*.9);
 alb*=1.-wet*.38;var rough=mix(.92,.55,wet*.8);alb=mix(alb,alb*.55,pud);
 rough=mix(rough,.09,pud);n=normalize(mix(n,vec3f(0,1,0),pud*.93));
 if(wetR>.01){
  let dep=clamp(-ws/2.6,0.,1.);
  alb=mix(alb,mix(vec3f(.075,.072,.045),vec3f(.016,.034,.036),dep),wetR);
  let wave=1.-.93*smoothstep(.06,.8,fp);
  n=normalize(mix(n,normalize(vec3f((fine.r-.5)*.2*wave,1.,(fine.g-.5)*.2*wave)),wetR));
  rough=mix(rough,.07+.12*(1.-wave),wetR);
 }
 let motion=(v.now.xy/v.now.w-v.prev.xy/v.prev.w)*.5;
 var o:GB;
 o.g0=vec4f(sqrt(clamp(alb*1.18,vec3f(0),vec3f(1))),select(0.,1.,wetR>.5));
 o.g1=vec4f(n*.5+.5,rough);
 o.g2=vec4f(select(vec2f(0),clamp(motion,vec2f(-1),vec2f(1)),abs(v.prev.w)>.0001),wood*.15+meadow*.12,0.);
 return o;
}
`;
const mipShader = /* wgsl */ `
@group(0) @binding(0) var src:texture_2d<f32>;
@group(0) @binding(1) var linearTex:sampler;
struct P { @builtin(position) pos:vec4f,@location(0) uv:vec2f }
@vertex fn vs(@builtin(vertex_index) k:u32)->P {
 let uv=vec2f(f32((k<<1u)&2u),f32(k&2u));
 var o:P;o.pos=vec4f(uv*vec2f(2,-2)+vec2f(-1,1),0,1);o.uv=uv;return o;
}
@fragment fn fs(i:P)->@location(0) vec4f {return textureSampleLevel(src,linearTex,i.uv,0.);}
`;
const decode=async url=>{const im=new Image();im.src=url;await im.decode();return im};
export async function createGround(d,{E,T,U,T3,game,view,vl,groundData,optic45,fieldPose,s3Tiles}){
 const world=game.world,tu=world.TU,terrain=world.terrain,base=terrain.material.uniforms;
 const stage=E.scene||terrain.parent;
 const list=stage.children.filter(m=>m.material===terrain.material||m.material?.uniforms?.uHole===base.uHole);
 const near=[1,2].map(i=>list.find(m=>m.material.uniforms.uPart.value===i));
 if(!list.includes(terrain)||!near[0]||!near[1])throw Error('951 terrain registration missing');
 const q=d.queue,X=GPUTextureUsage,B=GPUBufferUsage,dem=tu.uDem.value.image;
 const stats={deviceBytes:0,geometry:[],images:[],perFrame:144,calls:0,triangles:0};
 const resources=[];
 const hold=r=>{resources.push(r);return r};
 const upload=(label,data,usage,band)=>{
  const size=(data.byteLength+3)&~3;
  const b=hold(d.createBuffer({label,size,usage,mappedAtCreation:true}));
  const mapped=new data.constructor(b.getMappedRange(),0,data.length);
  if(band){
   // Same ordered triples, grouped into vertical strips at first upload only.
   const {n,w}=band;
   for(let x=0;x<n;x+=w)for(let z=0;z<n;z++){
    const i=6*(z*n+x);
    mapped.set(data.subarray(i,i+6*w),6*(x*n+z*w));
   }
  }else mapped.set(data);
  b.unmap();stats.deviceBytes+=size;return b;
 };
 const texture=(label,w,h,format,mips=true)=>{
  const mipLevelCount=mips?1+Math.floor(Math.log2(Math.max(w,h))):1;
  const t=hold(d.createTexture({label,size:[w,h],format,mipLevelCount,usage:X.COPY_DST|X.TEXTURE_BINDING|X.RENDER_ATTACHMENT}));
  let bytes=0;
  for(let j=0;j<mipLevelCount;j++)bytes+=Math.max(1,w>>j)*Math.max(1,h>>j)*(format==='r8unorm'?1:format==='rg8unorm'?2:4);
  stats.deviceBytes+=bytes;stats.images.push([label,w,h,format,bytes]);return t;
 };
 const sampler=d.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'});
 const detail=tu.tGrain.value;
 const maxAnisotropy=Math.max(1,Math.min(16,detail.anisotropy|0));
 const flipDetail=!!detail.flipY;stats.grain={maxAnisotropy,flipDetail};
 const repeat=d.createSampler({maxAnisotropy,minFilter:'linear',magFilter:'linear',mipmapFilter:'linear',addressModeU:'repeat',addressModeV:'repeat'});
 const pipelines=new Map();
 const mipCode=d.createShaderModule({label:'951 land mip',code:mipShader});
 const mip=t=>{
  if(t.mipLevelCount<2)return;
  if(!pipelines.has(t.format))pipelines.set(t.format,d.createRenderPipeline({layout:'auto',
   vertex:{module:mipCode,entryPoint:'vs'},fragment:{module:mipCode,entryPoint:'fs',targets:[{format:t.format}]}}));
  const pipe=pipelines.get(t.format);
  const enc=d.createCommandEncoder();
  let last=t.createView({baseMipLevel:0,mipLevelCount:1});
  for(let j=1;j<t.mipLevelCount;j++){
   const dst=t.createView({baseMipLevel:j,mipLevelCount:1});
   const bg=d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[{binding:0,resource:last},{binding:1,resource:sampler}]});
   const pass=enc.beginRenderPass({colorAttachments:[{view:dst,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}]});
   pass.setPipeline(pipe);pass.setBindGroup(0,bg);pass.draw(3);pass.end();last=dst;
  }
  q.submit([enc.finish()]);
 };
 // Data images are copied from their source, not from the GL renderer. North is texture row zero.
 async function atlas(label,top,bottom,format='rgba8unorm',flipY=false){
  const a=typeof top==='string'?await decode(top):top;
  const b=typeof bottom==='string'?await decode(bottom):bottom;
  const w=a.naturalWidth||a.width,h=a.naturalHeight||a.height;
  if(!w||!h||(b&&(b.naturalWidth||b.width)!==w))throw Error('951 atlas dimensions '+label);
  const t=texture(label,w,h+(b?.naturalHeight||b?.height||0),format);
  q.copyExternalImageToTexture({source:a,flipY},{texture:t},[w,h]);
  if(b)q.copyExternalImageToTexture({source:b},{texture:t,origin:[0,h]},[w,b.naturalHeight||b.height]);
  mip(t);return t;
 }
 // G55: skip the four explicit-level levee gradient reads only where
 // their multiplier is zero. Keep all derivatives in uniform control flow.
 const query55=new URLSearchParams(globalThis.location?.search||''),opts55=query55.getAll('landRim55');
 const requested55=opts55.length===0||(opts55.length===1&&opts55[0]==='1');
 const shader=requested55?defaultTerrain55.replace(/ let gl=vec2f\(levee\(([^;]+);/,(all,tail)=>
  ' var gl=vec2f(0.);if(ld>.299&&ld<1.351&&fw<2.601){gl=vec2f(levee('+tail+';}'):defaultTerrain55;
 if(requested55)stats.landRim55=shader!==defaultTerrain55;
 // Leave the separate field, near relief and depth-only modules unchanged.
 // If the host is older, it will not expose a packer. Bind ordinary float32x3.
 const input118='@location(1) normal:vec3f,@builtin(instance_index) part:u32';
 const packed118=!!(game.mobileProbe&&world.packLand118&&shader.includes(input118)&&
  shader.includes('v.world=pos;v.n=normal;')&&
  list.every(m=>m.material.uniforms.uPart.value!==0||m.material===terrain.material)&&world.packLand118());
 const vert118=packed118?shader.replace(input118,'@location(1) pn118:vec2f,@builtin(instance_index) part:u32')
  .replace('v.world=pos;v.n=normal;','v.world=pos;let s118=dot(pn118,pn118);v.n=vec3f(2.*pn118.x,1.-s118,2.*pn118.y)/(1.+s118);'):shader;
 const code=d.createShaderModule({label:'951 DEM & near relief',code:optic45?optic45.ground(vert118):vert118});

 const q57=new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search),h57=q57.getAll('landHole57');
 const on57=q57.get('compute')==='1'&&(!h57.length||(h57.length===1&&h57[0]==='1'));
 const desc119={label:'951 terrain MRT',layout:'auto',
  vertex:{module:code,entryPoint:'vert',constants:{clipHole57:on57},buffers:[0,1].map(shaderLocation=>shaderLocation===1&&packed118?{arrayStride:4,attributes:[{shaderLocation,offset:0,format:'snorm16x2'}]}:{arrayStride:12,attributes:[{shaderLocation,offset:0,format:'float32x3'}]})},
  fragment:{module:code,entryPoint:'frag',targets:(optic45?.formats??['rgba8unorm','rgba16float','rgba16float']).map(format=>({format}))},
  primitive:{cullMode:'back',frontFace:'ccw'},depthStencil:{format:'depth32float',depthCompare:'greater-equal',depthWriteEnabled:true}};
 const pipe=await d.createRenderPipelineAsync(desc119);
 // G119. Keep the native pipeline immediately available on every DRS step.
 // Only the static outer terrain uses this variant. Field MRT stays unchanged.
 const mode119=q57.getAll('landMotion119');
 const allow119=q57.get('compute')==='1'&&!game.mobileProbe&&!globalThis.__mobileMaps&&
  !packed118&&q57.get('mobileCompute')!=='1'&&(!mode119.length||mode119.length===1&&mode119[0]==='1');
 const log119=allow119?(stats.landMotion119={state:'cold',active:false}):null;
 let entries119,low119,bind119,dead119=false;
 function eligible119(w,h,dw,dh,a,eye){
  // w/h are the chosen input this frame, including the active dynamic slot.
  if(!(a?.up&&a.early&&w>0&&h>0&&w<a.W&&h<a.H&&dw>=a.W&&dh>=a.H&&
       Math.max(w,h)<=1280&&Math.min(w,h)<=720&&Math.max(dw,dh)<=2560&&Math.min(dw,dh)<=1440))return false;
  // A complete 48 m inset, also within map bounds, excludes any nearby
  // position from both direct grids. Without the dedicated field use stock.
  const x=eye.x,z=eye.z;
  return !!stats.fieldGrid?.active&&data[18]>=data[19]&&data[19]>=48+Math.max(Math.abs(x-data[16]),Math.abs(z-data[17]))&&
   x>data[4]+48&&x<data[6]-48&&z>data[5]+48&&z<data[7]-48;
 }
 function fail119(e){
  low119=bind119=null;log119.state='failed';log119.error=String(e);
 }
 async function warm119(){
  if(dead119)return;
  // Apply the existing material and optics layout first, leaving G0..2 intact.
  const raw=optic45?optic45.ground(vert118):vert118;
  const text=raw.replace('@location(2) now:vec4f,@location(3) prev:vec4f,@location(4)','@location(2)')
   .replace('v.now=frame.vp*w;v.prev=frame.prior*w;','')
   .replace('let motion=(v.now.xy/v.now.w-v.prev.xy/v.prev.w)*.5;',
    'let w119=vec4f(v.world,1.);let now119=frame.vp*w119;let prev119=frame.prior*w119;let motion=(now119.xy/now119.w-prev119.xy/prev119.w)*.5;')
   .replace('abs(v.prev.w)','abs(prev119.w)');
  if(text.includes('v.now')||text.includes('v.prev')||text.includes('now:vec4f')||
     !text.includes('let w119=')||!text.includes('abs(prev119.w)'))throw Error('terrain layout');
  const t=performance.now();
  let task,error;
  d.pushErrorScope('validation');
  try{
   const module=d.createShaderModule({label:'Land119',code:text});
   task=d.createRenderPipelineAsync({...desc119,label:'Land119',vertex:{...desc119.vertex,module},
    fragment:{...desc119.fragment,module}});
  }finally{error=d.popErrorScope()}
  const [p,bad]=await Promise.all([task,error]);
  if(bad||!p)throw Error(bad?.message||'Land119 unavailable');
  if(dead119)return;
  low119=p;log119.asyncMs=performance.now()-t;log119.state='ready';
 }
 function select119(w,h,dw,dh,a,eye){
  log119.active=false;
  if(!eligible119(w,h,dw,dh,a,eye))return;
  if(low119){
   // Auto layouts belong to their own pipelines. Rebind the latest clearing.
   bind119??=d.createBindGroup({layout:low119.getBindGroupLayout(0),entries:entries119});
   log119.active=true;
  }else if(log119.state==='cold'&&document.getElementById('start')?.hidden){
   log119.state='queued';
   const run=()=>warm119().catch(fail119);
   if(globalThis.requestIdleCallback)globalThis.requestIdleCallback(run,{timeout:1500});
   else setTimeout(run,32);
  }
 }
 const outer=window.OUTER,mobile=globalThis.__mobileMaps;
 const shared=stats.sharedPoseMaps=!!(groundData?.levee&&groundData?.water&&groundData?.demBuf);
 const images=[
  await atlas('951 map',mobile?.[0]??window.GROUND_JPG,mobile?.[1]??outer.jpg,'rgba8unorm-srgb'),
  await atlas('951 mask',mobile?.[2]??window.GROUND_MASK,mobile?.[3]??outer.mask),
  shared?groundData.levee:await atlas('951 levees',window.GROUND_LEVEE,outer.levee),
  shared?groundData.water:await atlas('951 rivers',window.GROUND_WATER,outer.water,'r8unorm'),
  await atlas('951 surface',detail.image,null,'rgba8unorm',flipDetail),
  await atlas('951 distant',tu.tFar.value.image,null,'rgba8unorm-srgb')
 ];
 const map=tu.uDemInfo.value;
 if(!(dem.data instanceof Float32Array)||dem.width!==map.x||dem.height!==map.y+outer.demRows)throw Error('951 DEM changed');
 const demData=shared?groundData.demBuf:upload('951 DEM',dem.data,B.STORAGE);
 const data=new Float32Array(36);
 const constants=hold(d.createBuffer({label:'951 land frame',size:data.byteLength,usage:B.UNIFORM|B.COPY_DST}));
 map.toArray(data,0);
 data.set([-map.z/2,-map.w/2,map.z/2,map.w/2+outer.demRows*map.w/(map.y-1)],4);
 data.set(outer.farBox,8);data[12]=+(world.DEMGLSL?.match(/MAP_S\s*=\s*([0-9.]+)/)?.[1]||2571/(2571+outer.rows));data[13]=dem.height;
 let bg,cleared,clearTex,greenMaps,field=null;
 function setClear(){
  const im=tu.tClear.value.image;
  if(im===cleared)return;
  if(im.data.length!==2*im.width*im.height)throw Error('951 clearing format');
  if(clearTex)clearTex.destroy();
  cleared=im;clearTex=texture('951 cleared',im.width,im.height,'rg8unorm',false);
  q.writeTexture({texture:clearTex},im.data,{bytesPerRow:im.width*2},[im.width,im.height]);
  const bindings=[{buffer:view},{buffer:constants},{buffer:demData},sampler,repeat,...images.map(t=>t.createView?t.createView():t),clearTex.createView()];
  greenMaps={sampler,repeat,color:bindings[5],mask:bindings[6],grain:bindings[9],
              far:bindings[10],clear:bindings[11],constants};
  field?.refresh(bindings);
  const entries=bindings.map((resource,binding)=>({binding,resource}));
  bg=d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries});
  if(log119){entries119=entries;bind119=null;}
 }
 // Static DEM shadow caster only. Positions are uploaded verbatim and the
 // depth-only vertex program multiplies them by a single orthographic matrix.
 // Keep one contiguous index range per draw without touching the WebGL mesh.
 const landQuery29=new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search);
 const trim29=landQuery29.get('compute')==='1'&&(landQuery29.get('landSpan')??'1')==='1';
 // Main view only. Intersect the original, ordered terrain indices with
 // the jittered camera. Precomputed boxes are shared with landSpan for S0..2.
 const eye38=landQuery29.get('compute')==='1'&&(landQuery29.get('landView')??'1')==='1';
 const main38=eye38?(stats.landView={bytes:0,meshes:0,original:0,submitted:0,skipped:0}):null;
 const plane38=eye38?new Float64Array(40):null;
 let count38=0,grid38=-1;
 function setup38(){
  // Eliminate height from the left/right/top/bottom half-spaces. Any
  // nonnegative combination remains necessary for every visible point.
  const planes=frustum.planes;
  count38=0;
  for(let i=0;i<4;i++)for(let j=i+1;j<4;j++){
   const u=planes[i],v=planes[j],a=u.normal,b=v.normal;
   if(a.y*b.y>0||a.y===0&&b.y===0)continue;
   const t=Math.abs(b.y),r=Math.abs(a.y),x=t*a.x+r*b.x,z=t*a.z+r*b.z;
   // A two-metre pad, relative to the original normalized clip planes.
   const d=t*u.constant+r*v.constant+2*(t+r);
   if(!Number.isFinite(d+x+z))continue;
   plane38[count38++]=x;plane38[count38++]=z;plane38[count38++]=d;
  }
 }
 function off38(a,n){
  const k=grid38,scale=data[k+2];
  if(!(scale>0))return false;
  const x=data[k]+a[n]*scale,z=data[k+1]+a[n+2]*scale;
  const X=data[k]+a[n+3]*scale,Z=data[k+1]+a[n+5]*scale;
  for(let j=0;j<count38;j+=3){
   const u=plane38[j],v=plane38[j+1];
   if(u*(u<0?x:X)+v*(v<0?z:Z)+plane38[j+2]<0)return true;
  }
  return false;
 }
 const spans29=trim29?(stats.landSpan={bytes:0,meshes:0,passes:0,submitted:0,removed:0,skippedDraws:0}):null;
 // Two more separating directions: remove X or Z from the light-space
 // rectangle equations. A node spanning a long terrain strip can then be
 // rejected without visiting every DEM row. Only orthographic matrices.
 const axes29=trim29?new Float64Array(10):null;
 function axis29(m,k,i){
  const a=m[k+1],b=-m[k];
  axes29[i]=a*m[0]+b*m[1];axes29[i+1]=a*m[4]+b*m[5];axes29[i+2]=a*m[8]+b*m[9];
  axes29[i+3]=a*m[12]+b*m[13];axes29[i+4]=(Math.abs(a)+Math.abs(b))*1.00001;
 }
 function misses29(a,n,i){
  const x=axes29[i],y=axes29[i+1],z=axes29[i+2],d=axes29[i+3];
  const r=axes29[i+4]+Math.abs(x)+3*Math.abs(y)+Math.abs(z);
  return x*a[n+(x<0?3:0)]+y*a[n+(y<0?4:1)]+z*a[n+(z<0?5:2)]+d>r||
         x*a[n+(x<0?0:3)]+y*a[n+(y<0?1:4)]+z*a[n+(z<0?2:5)]+d< -r;
 }
 function buildSpan29(geo,part){
  const p=geo.attributes.position,idx=geo.index;
  if(!p||p.itemSize!==3||p.normalized||!(p.array instanceof Float32Array)||
     p.array.length!==3*p.count||idx.count<768||idx.count%3||idx.array.length!==idx.count)return null;
  const v=p.array,a=idx.array,cols=dem.width-1;
  // Keep blocks on one DEM row; a block spanning a row wrap covers the whole field.
  const grid=cols>=8&&p.count%(cols+1)===0&&a.length===6*cols*(p.count/(cols+1)-1);
  const leaves=grid?a.length/(6*cols)*8:Math.ceil(a.length/384),base=2**Math.ceil(Math.log2(leaves));
  function at(k){return grid?6*Math.floor(k*cols/8):Math.min(a.length,k*384)}
  const boxes=new Float32Array(base*12),box=new T3.Box3();
  for(let i=0;i<leaves;i++){
   let ax=Infinity,ay=Infinity,az=Infinity,bx=-Infinity,by=-Infinity,bz=-Infinity;
   const end=at(i+1);
   for(let k=at(i);k<end;k++){
    const off=3*a[k],x=v[off],y=v[off+1],z=v[off+2];
    ax=Math.min(ax,x);ay=Math.min(ay,y);az=Math.min(az,z);
    bx=Math.max(bx,x);by=Math.max(by,y);bz=Math.max(bz,z);
   }
   if(!Number.isFinite(ax+ay+az+bx+by+bz))return null;
   const n=(base+i)*6;
   boxes[n]=ax;boxes[n+1]=ay;boxes[n+2]=az;
   boxes[n+3]=bx;boxes[n+4]=by;boxes[n+5]=bz;
  }
  for(let i=leaves;i<base;i++){
   const n=(base+i)*6;
   boxes.fill(Infinity,n,n+3);boxes.fill(-Infinity,n+3,n+6);
  }
  for(let n=(base-1)*6;n>0;n-=6){
   for(let j=n;j<n+3;j++)boxes[j]=Math.min(boxes[j+n],boxes[j+n+6]);
   for(let j=n+3;j<n+6;j++)boxes[j]=Math.max(boxes[j+n],boxes[j+n+6]);
  }
  if(!part&&trim29){spans29.bytes+=boxes.byteLength;spans29.meshes++}
  if(eye38){main38.meshes++;if(part||!trim29)main38.bytes+=boxes.byteLength}
  function find(i,last){
   const n=i*6;
   if(boxes[n]===Infinity)return -1;
   if(grid38>=20){
    if(off38(boxes,n))return -1;
   }else{
   if(grid38<0&&(misses29(boxes,n,0)||misses29(boxes,n,5)))return -1;
   // One metre of outward slack covers FP32 light-space round-off on this DEM.
   box.min.set(boxes[n]-1,boxes[n+1]-3,boxes[n+2]-1);
   box.max.set(boxes[n+3]+1,boxes[n+4]+1,boxes[n+5]+1);
   if(!frustum.intersectsBox(box))return -1;
   }
   if(i>=base)return i-base;
   const first=find(2*i+last,last);
   return first<0?find(2*i+1-last,last):first;
  }
  return {range(){
   const lo=find(1,0);
   if(lo<0)return 0;
   const hi=find(1,1);
   if(hi<lo){this.first=0;return a.length}
   this.first=at(lo);
   return at(hi+1)-this.first;
  },first:0,min101:boxes[7],max101:boxes[10]};
 }
 // Optional near-grid bands. Span lookup always uses the original Three indices.
 // Preserve explicit standalone band tests. Field mode needs the four-band grid.
 const bandsArg=landQuery29.get('nearBands');
 const fieldArg=landQuery29.get('fieldGrid')??(bandsArg===null?'mid':'');
 const requestField=['','guard','wide','rough','mid'].indexOf(fieldArg);
 const lanes=eye38?Number(bandsArg??(requestField>0?4:0)):0;
 const bandStats=[2,4,8].includes(lanes)?(stats.nearBands={lanes,meshes:0,before:0,after:0,calls:0}):null;
 function makeBand(g,part){
  const n=part===1?360:part===2?400:0,p=g.attributes.position.array,a=g.index.array;
  if(!n||a.length!==6*n*n||p.length!==3*(n+1)*(n+1))return null;
  // Require the regular XZ plane and six indices local to each row-major cell.
  for(let z=0;z<=n;z++)for(let x=0;x<=n;x++){
   const v=z*(n+1)+x;
   if(p[3*v]!==x-n/2||p[3*v+2]!==z-n/2)return null;
   if(x===n||z===n)continue;
   const i=6*(z*n+x);
   if(a[i]!==v||a[i+1]!==v+n+1||a[i+2]!==v+1||
      a[i+3]!==v+n+1||a[i+4]!==v+n+2||a[i+5]!==v+1)return null;
  }
  bandStats.meshes++;
  return {n,w:n/lanes,runs:new Uint32Array(2*lanes),used:0};
 }
 // Number of cells in strip [x,x+w) preceding original row-major cell k.
 function bandRank(k,n,x,w){
  return Math.floor(k/n)*w+Math.max(0,Math.min(w,k%n-x));
 }
 function clipBands(g){
  const b=g.band,{n,w,runs}=b,k=grid38,s=data[k+2],X=data[k]-s*n/2,Z=data[k+1]-s*n/2;
  const first=g.first38/6,last=first+g.amount38/6;
  b.used=0;
  if(!g.amount38)return;
  if(!Number.isInteger(first)||!Number.isInteger(last)||!(s>0)||!Number.isFinite(X+Z+s)){
   runs[0]=0;runs[1]=g.amount38=g.count;b.used=2;return;
  }
  g.amount38=0;
  for(let x=0;x<n;x+=w){
   let lo=0,hi=n;
   for(let j=0;j<count38;j+=3){
    const u=plane38[j],v=plane38[j+1],a=v*s;
    // Largest possible X contribution, for all heights. Include both edge
    // vertices and one extra row beyond the two-metre pad from setup38().
    const c=u*(X+s*(u<0?x:x+w))+v*Z+plane38[j+2];
    if(a>0)lo=Math.max(lo,Math.floor(-c/a)-1);
    else if(a<0)hi=Math.min(hi,Math.floor(-c/a)+2);
    else if(c<0){hi=0;break}
   }
   const start=6*(x*n+Math.max(lo*w,bandRank(first,n,x,w)));
   const end=6*(x*n+Math.min(hi*w,bandRank(last,n,x,w)));
   if(end<=start)continue;
   const t=b.used;
   if(t&&runs[t-2]+runs[t-1]===start)runs[t-1]+=end-start;
   else {runs[t]=start;runs[t+1]=end-start;b.used+=2}
   g.amount38+=end-start;
  }
 }
 // PC only. The southern extension usually repeats a prefix of the main
 // immutable grid. Match every index, never share vertices or draw ranges.
 const share133=(landQuery29.get('landPrefix133')??'1')==='1'&&landQuery29.getAll('landPrefix133').length<=1&&landQuery29.get('compute')==='1'&&
  !game.mobileProbe&&!globalThis.__mobileMaps&&landQuery29.get('mobileCompute')!=='1'&&
  !navigator.userAgentData?.mobile&&!navigator.maxTouchPoints&&!/Android|Mobile|iPhone|iPod|iPad/i.test(navigator.userAgent);
 let main133=null;
 function matches133(a,b){
  if(!(a instanceof Uint32Array&&b instanceof Uint32Array&&a.length>0&&a.length<=b.length))return false;
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;
  return true;
 }
 const geometries=list.map(m=>{
  const part=m.material.uniforms.uPart.value,g=m.geometry;
  const xyz=upload('951 land positions',g.attributes.position.array,B.VERTEX);
  const normals=part===0?upload('951 land normals',g.attributes.normal.array,B.VERTEX):xyz;
  const span=(trim29&&!part)||eye38?buildSpan29(g,part):null;
  const band=bandStats&&span&&part?makeBand(g,part):null;
  const same133=share133&&main133&&part===0&&!band&&m.userData?.ext&&
   matches133(g.index.array,terrain.geometry.index.array);
  const indices=same133?main133:upload('951 land indices',g.index.array,B.INDEX,band);
  if(share133&&m===terrain&&part===0&&!band)main133=indices;
  if(same133)stats.sharedIndexBytes133=(stats.sharedIndexBytes133||0)+g.index.array.byteLength;
  const fmt=g.index.array instanceof Uint16Array?'uint16':'uint32';
  stats.geometry.push([part,g.attributes.position.count,g.index.count/3]);
  if(!part&&!g.boundingSphere)g.computeBoundingSphere();
  return {m,part,main57:part,xyz,normals,indices,fmt,count:g.index.count,visible:true,span,band,first38:0,amount38:g.index.count};
 });
// Stitch each edge to the full-resolution grid. No skirts or T-junctions.
function paddyPattern(step){
 const tri=[];
 for(let y=0;y<8;y+=step)for(let x=0;x<8;x+=step){
  const a=y*9+x,b=a+9*step,c=b+step,e=a+step;
  tri.push([a,b,e],[b,c,e]);
 }
 for(let j=1;j<8;j++)if(j%step)for(const [p,s] of [[j,1],[72+j,1],[9*j,9],[9*j+8,9]]){
  const a=p-s,e=p+(step-j%step)*s;
  const k=tri.findIndex(t=>t.includes(a)&&t.includes(e)),t=tri[k];
  if(k<0)throw Error('terrain stitch');
  const m=t.findIndex((q,i)=>q===a&&t[(i+1)%3]===e||q===e&&t[(i+1)%3]===a),r=t[(m+2)%3];
  tri.splice(k,1,[t[m],p,r],[p,t[(m+1)%3],r]);
 }
 return tri.flat();
}
 async function setupField(mode){
  const fieldCode=shader.replace('@vertex fn vert(@location(0) pos:vec3f,@location(1) normal:vec3f,@builtin(instance_index) part:u32)->Pixel{',`@vertex fn fieldVert(@location(0) key:u32,@builtin(vertex_index) vertex:u32)->Pixel{
 let base=vec2i(i32(key&65535u),i32(key>>16u))-8;
 let grid=clamp(base+vec2i(i32(vertex%9u),i32(vertex/9u)),vec2i(0),vec2i(400))-200;
 let p=vec3f(f32(grid.x),0.,f32(grid.y));
 return fieldVertex(p,p,2u);
}
fn fieldVertex(pos:vec3f,normal:vec3f,part:u32)->Pixel{`);
  const render=d.createShaderModule({label:'Field vertex',code:optic45?optic45.ground(fieldCode):fieldCode});
  const kernel=d.createShaderModule({label:'Field selection',code:shader.slice(0,shader.indexOf('struct Pixel'))+`
// World-aligned 8x8 cells, sampled once per newly visible patch. Shared edge
// vertices always survive. Only local instance IDs reach the render pass.
struct FieldRows { lo:vec4f,hi:vec4f,base:vec4i }
struct LandPose { root:vec4f,p1:vec4f,p2:vec4f }
@group(0) @binding(12) var<uniform> rows:FieldRows;
@group(0) @binding(13) var<storage,read_write> foot:array<atomic<u32>>;
@group(0) @binding(14) var<storage,read_write> historyField:array<vec4i>;
@group(0) @binding(15) var<storage,read_write> argsField:array<atomic<u32>>;
@group(0) @binding(16) var<storage,read_write> tileField:array<u32>;
@group(0) @binding(17) var<storage,read> roots:array<LandPose>;
fn hashField(k:vec2i)->u32{
 let f=vec2u(k)&vec2u(63u);
 return f.y*64u+f.x;
}
@compute @workgroup_size(64) fn markField(@builtin(global_invocation_id) id:vec3u){
 if(id.x>=arrayLength(&roots)){return;}
 let p=roots[id.x].root.xz;
 if(any(abs(p-s.grid2.xy)>vec2f(s.grid2.w+2.))){return;}
 let a=roots[id.x].p1;
 if(a.x<=0.||a.y<.3){return;}
 let size=s.grid2.z*8.;
 let l=vec2i(floor((p-1.85)/size));let h=vec2i(floor((p+1.85)/size));
 for(var z=l.y;z<=h.y;z++){for(var x=l.x;x<=h.x;x++){
  atomicStore(&foot[hashField(vec2i(x,z))],1u);
 }}
}
// Bits 0..1 guard, 2 wide, 3 fort, 4 fading rim, 5..6 flat extension.
// Cache classification in world coordinates; no camera-relative fade baked in.
fn inspectField(k:vec2i)->i32{
 let slot=hashField(k);
 let saved=historyField[slot];
 if(saved.w==1&&all(saved.xy==k)){return saved.z;}
 let step=s.grid2.z;
 let base=vec2f(k*8)*step;
 let fort=length(base+step*4.-s.mz.xy)<158.;
 let span=8.*step;
 let h00=dem(base);let delta=vec2f(dem(base+vec2f(span,0.)),dem(base+vec2f(0.,span)))-h00;
 var road=false;var fit=0.;var closest=100.;var grass=true;
 var keep=fort||length(delta)>span*.33;
 for(var j=0;j<81&&!keep;j++){
  let ij=vec2f(f32(j%9),f32(j/9));let p=base+ij*step;let uv=surfaceUV(p);
  let l=levee(uv);let w=water(uv);let cov=textureSampleLevel(maskMap,clampTex,uv,0.).rgb;
  if(l<.70||w<2.){keep=true;break;}
  road=road||cov.b<.40||cov.r<.05;
  grass=grass&&cov.r>=.17&&cov.b>.41;
  closest=min(closest,l);
  let y=dem(p)+.34*(1.-smoothstep(.35,1.25,l));
  let plane=h00+dot(ij*.125,delta);
  fit=max(fit,abs(y-plane));
  if(fit>.14){keep=true;break;}
 }
 var code=select(0,8,fort);
 if(!keep&&!road){
  if(fit<=select(.035,.14,grass)){code=4;}
  if(closest>=1.35&&length(delta)<=span*.22&&fit<=select(.007,.025,grass)){
   code+=select(1,2,fit<=select(.004,.018,grass));
  }
  if(closest<1.35){code+=16;}
 }
 // Only smooth DEM with no relief can extend across the old overlap margin.
 if(!keep&&closest>=1.35&&fit<=.120){code+=select(32,64,fit<=.080);}
 historyField[slot]=vec4i(k,code,1);
 return code;
}
@compute @workgroup_size(64) fn chooseField(@builtin(global_invocation_id) tid:vec3u){
 if(tid.x>=2601u){return;}
 let t=vec2i(i32(tid.x%51u),i32(tid.x/51u));
 let start=rows.base.xy;
 let k=(start>>vec2u(3u))+t;
 let cell=k*8-start;
 if(any(cell>=vec2i(400))){return;}
 let a=clamp(cell,vec2i(0),vec2i(400));let b=clamp(cell+8,vec2i(0),vec2i(400));
 let i=a.x/100;let j=(b.x-1)/100;
 let lo=f32(a.y);let hi=f32(b.y);
 let first=rows.hi[i]>rows.lo[i]&&lo<rows.hi[i]&&hi>rows.lo[i];
 let last=rows.hi[j]>rows.lo[j]&&lo<rows.hi[j]&&hi>rows.lo[j];
 if(!(first||last)){return;}
 let mid=vec2f(k*8+4)*s.grid2.z;
 let extent=s.grid2.z*4.;
 let gap=max(abs(mid-frame.eye.xz)-extent,vec2f(0.));
 let dist=length(gap);
 let delta=abs(mid-s.hole.xy);let r=max(delta.x,delta.y);
 let seam=r-extent<64.&&r+extent>60.;
 var level=0;
 if(all(a==cell)&&all(b==cell+8)&&dist>=5.){
  let mode=rows.base.z;
  if(mode==3){level=2;}
  else if((!seam||mode==4)&&dist>=select(14.,8.,mode==2||mode==4)&&atomicLoad(&foot[hashField(k)])==0u){
   let code=inspectField(k);
   if(mode==2||mode==4){
    if(mode==4){level=(code>>5u)&3;}
    if(!seam&&(code&4)!=0&&((code&16)==0||r+extent<=s.grid2.w*.80)){level=2;}
   }else{level=code&3;}
  }
 }
 let index=atomicAdd(&argsField[5*level+1],1u);
 tileField[2601*level+i32(index)]=u32(cell.x+8)|(u32(cell.y+8)<<16u);
}
`});
  const make=entryPoint=>d.createComputePipelineAsync({layout:'auto',compute:{module:kernel,entryPoint}});
  const [pipeline,protect,choose]=await Promise.all([
   d.createRenderPipelineAsync({label:'Field MRT',layout:'auto',
    vertex:{module:render,entryPoint:'fieldVert',buffers:[{arrayStride:4,stepMode:'instance',attributes:[{shaderLocation:0,offset:0,format:'uint32'}]}]},
    fragment:{module:render,entryPoint:'frag',targets:(optic45?.formats??['rgba8unorm','rgba16float','rgba16float']).map(format=>({format}))},
    primitive:{cullMode:'back',frontFace:'ccw'},depthStencil:{format:'depth32float',depthCompare:'greater-equal',depthWriteEnabled:true}}),
   make('markField'),make('chooseField')]);
  const startBytes=stats.deviceBytes;
  const alloc=(size,usage=B.STORAGE)=>{
   stats.deviceBytes+=size;
   return hold(d.createBuffer({size,usage}));
  };
  const rows=alloc(48,B.UNIFORM|B.COPY_DST),foot=alloc(4096*4,B.STORAGE|B.COPY_DST);
  const history=alloc(4096*16),args=alloc(60,B.STORAGE|B.COPY_DST|B.INDIRECT),tiles=alloc(3*2601*4,B.STORAGE|B.VERTEX);
  const reset=new Uint32Array(15),order=[];
  for(const [i,n] of [1,2,4].entries()){
   const pattern=paddyPattern(n);
   reset[i*5]=pattern.length;reset[i*5+2]=order.length;
   order.push(...pattern);
  }
  const idx=upload('Field grid patterns',new Uint16Array(order),B.INDEX);
  const cmd=new Float32Array(12),baseCell=new Int32Array(cmd.buffer,32,4);
  baseCell[2]=mode;
  const nearFine=geometries.find(g=>g.part===2);
  const entries=[{buffer:view},{buffer:constants},{buffer:demData},sampler,null,null,
    images[1].createView(),images[2].createView?images[2].createView():images[2],images[3].createView?images[3].createView():images[3],
    null,null,null,...[rows,foot,history,args,tiles,fieldPose].map(buffer=>({buffer}))];
  const bind=(pipe,ids)=>d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:entries[binding]}))});
  const rootGroup=bind(protect,[1,13,17]),group=bind(choose,[0,1,2,3,6,7,8,12,13,14,15,16]);
  const meta=stats.fieldGrid={mode,deviceBytes:stats.deviceBytes-startBytes,perFrame:108,draws:3,facePattern:[128,48,32],active:false};
  const roots=Math.ceil(fieldPose.size/(48*64));
  let groupRender=null;
  return {
   refresh(bindings){
    groupRender=d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:bindings.map((resource,binding)=>({binding,resource}))});
   },
   prepare(enc){
    const g=nearFine;
    meta.active=!!(g.visible&&g.amount38&&g.band&&g.band.used&&data[26]>0&&Number.isFinite(data[24]+data[25]+data[26]));
    if(!meta.active)return;
    const {runs,used,n,w}=g.band;
    cmd.fill(0,0,8);
    for(let i=0;i<4;i++){
     const base=i*w*n;let first=n,last=0;
     for(let j=0;j<used;j+=2){
      const a=runs[j]/6-base,b=a+runs[j+1]/6;
      if(a>=n*w||b<=0)continue;
      first=Math.min(first,Math.max(0,Math.floor(a/w)));
      last=Math.max(last,Math.min(n,Math.ceil(b/w)));
     }
     if(first<last){cmd[i]=first;cmd[4+i]=last;}
    }
    baseCell[0]=Math.round(data[24]/data[26])-200;baseCell[1]=Math.round(data[25]/data[26])-200;
    q.writeBuffer(rows,0,cmd);q.writeBuffer(args,0,reset);
    enc.clearBuffer(foot);
    const p=enc.beginComputePass({label:'Field terrain selection'});
    if(mode!==3){p.setPipeline(protect);p.setBindGroup(0,rootGroup);p.dispatchWorkgroups(roots);}
    p.setPipeline(choose);p.setBindGroup(0,group);p.dispatchWorkgroups(41);p.end();
    meta.before=g.amount38/3;
   },
   draw(pass){
    pass.setPipeline(pipeline);pass.setBindGroup(0,groupRender);pass.setIndexBuffer(idx,'uint16');
    for(let i=0;i<3;i++){
     pass.setVertexBuffer(0,tiles,i*2601*4,2601*4);
     pass.drawIndexedIndirect(args,i*20);
    }
   }
  };
 }
 if(requestField>0&&fieldPose&&lanes===4&&bandStats?.meshes===2){
  try{field=await setupField(requestField);}
  catch(error){stats.fieldFallback=String(error);console.warn('fieldGrid',error);}
 }
 function prepareField(enc){field?.prepare(enc);}
 const matrix=new T3.Matrix4(),frustum=new T3.Frustum();
 function update(cam){
  matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
  frustum.setFromProjectionMatrix(matrix,cam.coordinateSystem,cam.reversedDepth);
  for(const g of geometries)g.visible=g.part?g.m.visible:frustum.intersectsSphere(g.m.geometry.boundingSphere);
  data[14]=U.uWet.value;data[15]=+shared;
  base.uHole.value.toArray(data,16);
  near[0].material.uniforms.uGrid.value.toArray(data,20);
  near[1].material.uniforms.uGrid.value.toArray(data,24);
  tu.uMz.value.toArray(data,28);tu.uMw.value.toArray(data,32);
  if(eye38){
   setup38();main38.original=main38.submitted=main38.skipped=0;
   if(bandStats)bandStats.before=bandStats.after=bandStats.calls=0;
   // Capture before shadow() changes the frustum or overwrites span.first.
   for(const g of geometries){
    if(!g.visible)continue;
    main38.original+=g.count;
    if(g.span){
     grid38=g.part===2?24:g.part===1?20:0;
     g.amount38=g.span.range();g.first38=g.span.first;
     if(g.band){
      bandStats.before+=g.amount38/3;
      clipBands(g);
      bandStats.after+=g.amount38/3;bandStats.calls+=g.band.used/2;
     }
    }
    main38.submitted+=g.amount38;
    if(!g.amount38)main38.skipped++;
   }
   grid38=-1;
  }
  setClear();q.writeBuffer(constants,0,data);
 }
 function draw(pass,w,h,dw,dh,a,eye){
  if(log119)select119(w,h,dw,dh,a,eye);
  pass.setPipeline(log119?.active?low119:pipe);pass.setBindGroup(0,log119?.active?bind119:bg);
  stats.calls=stats.triangles=0;
  for(const g of geometries){
   if(!g.visible||!g.amount38||field&&stats.fieldGrid.active&&g.part===2)continue;
   pass.setVertexBuffer(0,g.xyz);pass.setVertexBuffer(1,g.normals);pass.setIndexBuffer(g.indices,g.fmt);
   if(g.band){
    const {runs,used}=g.band;
    for(let i=0;i<used;i+=2)pass.drawIndexed(runs[i+1],1,runs[i],0,g.main57);
    stats.calls+=used/2;
   }else {pass.drawIndexed(g.amount38,1,g.first38,0,g.main57);stats.calls++}
   stats.triangles+=g.amount38/3;
  }
  // Direct triangles exclude the GPU-generated fine-grid commands.
  if(field&&stats.fieldGrid.active){field.draw(pass);stats.calls+=3;}
 }
 const landModule=d.createShaderModule({label:'CSM DEM',code:'@group(0) @binding(0) var<uniform> sunVP:mat4x4f; @vertex fn landShadow(@location(0) p:vec3f)->@builtin(position) vec4f{return sunVP*vec4f(p.x,p.y-1.7*(1.-smoothstep(165.,250.,length(p.xz-vec2f(-3317.,159.)))),p.z,1.);}'});
 const landDepth=await d.createRenderPipelineAsync({label:'CSM ground',layout:'auto',
  vertex:{module:landModule,entryPoint:'landShadow',buffers:[{arrayStride:12,attributes:[{offset:0,shaderLocation:0,format:'float32x3'}]}]},
  depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'less'}});
 // Opt-in S0..2 depth-only clipping. LandSpan already limits DEM rows.
 // The first sun axis has no Y component. Over a fixed row interval the two
 // horizontal clip planes therefore bound a conservative interval of columns.
 const rect60=trim29&&(landQuery29.get('landRect60')??'1')==='1'?makeRect60():null;
 if(on57){
  // makeRect60 verified XZ separability, monotonicity and all indexed
  // neighbours. Only check the 1D steps. makeBand verified unit XZ cells.
  const dem57=rect60?.g,mid57=geometries.find(g=>g.m===near[0]&&g.part===1&&g.band);
  if(dem57?.m===terrain){
   const p=terrain.geometry.attributes.position.array,w=dem.width;
   let ok=true;
   for(let j=3;j<3*w;j+=3)ok=ok&&p[j]-p[j-3]<=16;
   for(let j=3*w+2;j<p.length;j+=3*w)ok=ok&&p[j]-p[j-3*w]<=16;
   if(ok)dem57.main57=4;
  }
  if(mid57)mid57.main57=5;
  stats.landHole57={dem:dem57?.main57===4,mid:!!mid57};
 }
 function makeRect60(){
  const w=dem.width,c=w-1,page=96;
  if(w<258||w*(page+1)>65536)return null;
  const g=geometries.find(t=>!t.part&&t.span&&t.m.geometry.attributes.position.count%w===0);
  if(!g)return null;
  const p=g.m.geometry.attributes.position.array,a=g.m.geometry.index.array,n=p.length/(3*w)-1;
  if(!(n>=1&&a.length===c*n*6))return null;
  // Validate the actual static shadow vertices, including row wrap and winding.
  for(let z=0;z<=n;z++)for(let x=0;x<w;x++){
   const v=z*w+x,k=v*3;
   if(p[k]!==p[3*x]||p[k+2]!==p[3*z*w+2]||(x&&p[k]<=p[k-3])||(z&&p[k+2]<=p[k+2-3*w])||
      !Number.isFinite(p[k]+p[k+1]+p[k+2]))return null;
   if(x===c||z===n)continue;
   const i=(z*c+x)*6,b=v+w;
   if(a[i]!==v||a[i+1]!==b||a[i+2]!==v+1||a[i+3]!==b||a[i+4]!==b+1||a[i+5]!==v+1)return null;
  }
  // One immutable uint16 index buffer, shared by the three near stages.
  const widths=[8,16,32,48,64,96,128,160,192,256];
  const table=new Uint16Array(6*page*widths.reduce((a,b)=>a+b));
  let k=0;
  for(const width of widths)for(let z=0;z<page;z++)for(let x=0;x<width;x++){
   const v=z*w+x,b=v+w;
   table[k++]=v;table[k++]=b;table[k++]=v+1;table[k++]=b;table[k++]=b+1;table[k++]=v+1;
  }
  const ib=upload('S0..2 DEM column windows',table,B.INDEX);
  const logs=stats.landRect60={bytes:table.byteLength,stages:Array.from({length:3},()=>({passes:0,used:0,before:0,after:0,calls:0}))};
  function lower(v,strict){
   let i=0,j=w;
   while(i<j){const m=(i+j)>>1,t=p[3*m];if(t<v||(strict&&t===v))i=m+1;else j=m}
   return i;
  }
  const pageData=new Int32Array(9);
  function draw(pass,m,first,count){
   const s=logs.stages[m[63]];
   if(!s)return false;
   s.passes++;s.before+=count/3;s.after+=count/3;s.calls++;
   const u=m[0],v=m[8],d=m[12],lo=first/6,hi=(first+count)/6;
   const row=Math.floor(lo/c),end=Math.ceil(hi/c);
   if(m[4]!==0||!(Math.abs(u)>1e-8)||!Number.isFinite(u+v+d)||first%6||count%6||end-row>page*3)return false;
   const pad=1.00002+Math.abs(u)+Math.abs(v);
   let issued=0,total=0;
   for(let z=row;z<end;z+=page){
    const h=Math.min(page,end-z);
    const b=v*p[3*z*w+2]+d,B=v*p[3*(z+h)*w+2]+d;
    const x=(-pad-Math.max(b,B))/u,X=(pad-Math.min(b,B))/u;
    const left=Math.max(0,lower(Math.min(x,X),false)-1),right=Math.min(c,lower(Math.max(x,X),true));
    if(right<=left)continue;
    let t=0,start=0;
    if(right-left>256)return false;
    while(widths[t]<right-left)start+=6*page*widths[t++];
    // Clip first and last partial LandSpan rows to the original ordered triples.
    const width=widths[t],col=Math.min(left,c-width);
    const i=z===row?Math.min(width,Math.max(0,lo-z*c-col)):0;
    const j=z+h===end?(h-1)*width+Math.min(width,Math.max(0,hi-(end-1)*c-col)):h*width;
    if(j>i){
     total+=6*(j-i);pageData[issued++]=6*(j-i);pageData[issued++]=start+6*i;pageData[issued++]=z*w+col;
    }
   }
   if(2*total>count)return false;
   s.used++;s.after+=(total-count)/3;s.calls+=issued/3-1;
   if(issued){
    if(m[63]===2&&floor63?.pages(pass,m,pageData,issued,total,widths))return true;
    pass.setVertexBuffer(0,g.xyz);pass.setIndexBuffer(ib,'uint16');
    for(let i=0;i<issued;i+=3)pass.drawIndexed(pageData[i],1,pageData[i+1],pageData[i+2]);
   }
   return true;
  }
  const min101=g.span.min101,max101=g.span.max101;
  // S1 only, after the regular rectangular fast path declined. Remove
  // entire cells inside Inner97; reuse LandRect60's immutable indices.
  const plan101=!game.mobileProbe&&!globalThis.__mobileMaps&&!landQuery29.has('mobileCompute')&&
   landQuery29.getAll('landInner101').length<=1&&(landQuery29.get('landInner101')??'1')==='1'&&w===670&&n===427&&
   g.m===terrain?new Int32Array(60):null;
  const met101=plan101?(stats.landInner101={checks:0,used:0,before:0,after:0,calls:0}):null;
  function inner(pass,m,first,count){
   if(!plan101||m[63]!==1||m[23]!==-97||!(m[16]<m[18]&&m[17]<m[19])||
      first%6||count%6||count<600000||!(m[51]>0))return false;
   met101.checks++;
   const from=Math.ceil(first/(6*c)),end=Math.floor((first+count)/(6*c));
   let total=count,used=0,last=first;
   for(let row=from;row<end;row+=page){
    const h=Math.min(page,end-row),z0=p[3*row*w+2],z1=p[3*(row+h)*w+2];
    let lo=-Infinity,hi=Infinity;
    for(let j=0;j<2;j++){
     const a=m[j],b=m[j+4],e=m[j+8];
     if(!(Math.abs(a)>1e-9))return false;
     const d=m[j+12]+b*(min101+max101)*.5+e*(z0+z1)*.5;
     const pad=(Math.abs(b)*(max101-min101)+Math.abs(e)*(z1-z0))*.5+8*m[51];
     const l=m[16+j]+pad-d,r=m[18+j]-pad-d;
     if(!(l<r)){hi=-Infinity;break}
     lo=Math.max(lo,Math.min(l/a,r/a));hi=Math.min(hi,Math.max(l/a,r/a));
    }
    if(!(lo<hi))continue;
    const left=lower(lo,true),right=c-(lower(hi,false)-1);
    if(left+right>c-128)continue;
    const start=used;
    let kept=0;
    for(let side=0;side<2;side++){
     let remain=side?right:left,edge=side?c:0;
     while(remain>0){
      let t=0,offset=0;
      while(t+1<widths.length&&widths[t]<remain)offset+=6*page*widths[t++];
      const width=widths[t];
      if(used+3>plan101.length)return false;
      plan101[used++]=6*h*width;plan101[used++]=offset;
      plan101[used++]=row*w+(side?edge-width:edge);
      edge+=side?-width:width;kept+=width;remain-=width;
     }
    }
    if(kept>c-128){used=start;continue}
    // Original row spans can be emitted out of order in a depth-only min pass.
    if(last<row*c*6){
     if(used+3>plan101.length)return false;
     plan101[used++]=row*c*6-last;plan101[used++]=last;plan101[used++]=-1;
    }
    total-=6*h*(c-kept);last=(row+h)*c*6;
   }
   if(last<first+count){
    if(used+3>plan101.length)return false;
    plan101[used++]=first+count-last;plan101[used++]=last;plan101[used++]=-1;
   }
   if(3*total>2*count||used>30)return false;
   met101.used++;met101.calls+=used/3;met101.before+=count/3;met101.after+=total/3;
   pass.setVertexBuffer(0,g.xyz);
   for(let kind=0;kind<2;kind++){
    let bound=false;
    for(let j=0;j<used;j+=3){
     const base=plan101[j+2];if((base<0)!==(kind===1))continue;
     if(!bound){pass.setIndexBuffer(kind?g.indices:ib,kind?g.fmt:'uint16');bound=true}
     pass.drawIndexed(plan101[j],1,plan101[j+1],Math.max(0,base));
    }
   }
   return true;
  }
  return {g,draw,inner};
 }
 // S2 only. Keep the entire moving relief grids and an extra contact margin.
 // The dry mask is bound to this release's DEM, water, levees and earthworks.
 // One encoder records one S2 draw sequence before submit. No data readback.
 const mode63=landQuery29.get('landFloor61')??'safe';
 let floor63=null;
 if(rect60&&(mode63==='safe'||mode63==='1')){
  const met=stats.landFloor61={mode:'safe',enabled:false,reason:'not ready',passes:0,used:0,before:0,after:0};
  try{floor63=buildSafe63(rect60.g,met)}catch(e){met.reason=String(e)}
 }
 function buildSafe63(g,met){
  const p=g.m.geometry.attributes.position.array;
  if(dem.width!==670||p.length!==670*428*3||g.count!==6*669*427)throw Error('S2 ground topology');
  const words=new Uint32Array(p.buffer,p.byteOffset,p.length);
  let hash=0x811c9dc5;
  for(let k=0;k<words.length;k++)hash=Math.imul(hash^words[k],16777619);
  if((hash>>>0)!==3966300071)throw Error('S2 ground positions');
  const bits=decode63();
  const x0=p[0],z0=p[2],sx=669/(p[3*669]-x0),sz=427/(p[3*670*427+2]-z0);
  let keepX=NaN,keepZ=NaN,held=0;
  function guard63(b){
   const x=b[48],z=b[50];
   if(!(Math.abs(x)<1e6&&Math.abs(z)<1e6))return false;
   for(let j=20;j<=24;j+=4){
    // Actual grid uniforms were captured by ground.update before shadows.
    const reach=Math.max(Math.abs(data[j]-x),Math.abs(data[j+1]-z))+data[j+3];
    if(!(data[j+3]>0&&reach<=366))return false;
   }
   return true;
  }
  const capacity=3*96*256*6,staging=new Uint16Array(capacity);
  const key=new Int32Array(9),runs=new Int32Array(9);
  const ib=hold(d.createBuffer({label:'S2 compact Rect windows',size:staging.byteLength,usage:B.INDEX|B.COPY_DST}));
  stats.deviceBytes+=staging.byteLength;
  let prev=0,n=0,jobs=0,synced=0;
  Object.assign(met,{enabled:true,reason:'',joined:true,cpuBytes:bits.byteLength+staging.byteLength+key.byteLength+runs.byteLength,gpuBytes:staging.byteLength,
   hits:0,misses:0,uploads:0,bytes:0,untrimmed:0,extraMs:0,noRect:0,lowOrWide:0,unsafeGrid:0,held:0,windowMoves:0,draws:0});
  function pages(pass,b,a,len,total,widths){
   met.passes++;met.before+=total/3;met.after+=total/3;
   if(!allow63(met,b)){met.lowOrWide++;return false}
   if(!guard63(b)){met.unsafeGrid++;return false}
   // Limit anchor drift to 1.5 cells. The nearest unprotected row or
   // column then starts at least 26 cells (>405 m) from the camera.
   const cx=(b[48]-x0)*sx,cz=(b[50]-z0)*sz;
   const ix=Math.abs(cx-keepX-.5)<=1.5?keepX:Math.floor(cx);
   const iz=Math.abs(cz-keepZ-.5)<=1.5?keepZ:Math.floor(cz);
   const moved=ix!==keepX||iz!==keepZ;
   let hit=!moved&&prev===len;
   for(let i=0;hit&&i<len;i++)if(key[i]!==a[i])hit=false;
   if(hit)met.hits++;
   else{
    const t0=performance.now();
    if(moved&&prev)met.windowMoves++;
    keepX=ix;keepZ=iz;met.anchorX=ix;met.anchorZ=iz;
    met.misses++;n=0;jobs=0;held=0;
    let lo=capacity,hi=0;
    // Match each source index window to the original row-major DEM cells.
    // Index positions use local uint16 values. Only the mask lookup is global.
    for(let j=0;j<len;j+=3){
     const count=a[j]/6,base=a[j+2],top=n;
     let first=a[j+1]/6,k=0;
     while(first>=96*widths[k])first-=96*widths[k++];
     const w=widths[k],end=first+count;
     const rz=Math.floor(base/670),rx=base-rz*670;
     let row=Math.floor(first/w),cell=base-rz+row*669;
     for(let off=first;off<end;row++,cell+=669){
      const x0=off-row*w,x1=Math.min(w,end-row*w);
      const nearRow=Math.abs(rz+row-iz)<=27;
      for(let x=x0;x<x1;x++){
       const c=cell+x;
       if(bits[c>>>3]&(1<<(c&7))){
        if(!nearRow||Math.abs(rx+x-ix)>27)continue;
        held+=2;
       }
       const v=row*670+x,u=v+670;
       // The first vertex identifies the entire six-index quad. Equal local
       // quads need no second transfer, even after changing baseVertex.
       if(n<synced&&staging[n]===v){n+=6;continue}
       if(n<lo)lo=n;hi=n+6;
       staging[n++]=v;staging[n++]=u;staging[n++]=v+1;
       staging[n++]=u;staging[n++]=u+1;staging[n++]=v+1;
      }
      off+=x1-x0;
     }
     if(n!==top){runs[jobs++]=n-top;runs[jobs++]=top;runs[jobs++]=base}
    }
    if(n!==total){
     met.untrimmed+=n*2;
     if(hi>lo){
      q.writeBuffer(ib,2*lo,staging,lo,hi-lo);
      met.bytes+=(hi-lo)*2;met.uploads++;
     }
     synced=n;
    }else synced=0;
    key.set(a);prev=len;met.extraMs+=performance.now()-t0;
   }
   met.held+=held;
   if(n===total)return false;
   met.used++;met.after-=(total-n)/3;met.draws+=jobs/3;
   if(n){
    pass.setVertexBuffer(0,g.xyz);pass.setIndexBuffer(ib,'uint16');
    for(let i=0;i<jobs;i+=3)pass.drawIndexed(runs[i],1,runs[i+1],runs[i+2]);
   }
   return true;
  }
  return {g,pages,fallback(b,amount){allow63(met,b);met.noRect++;met.passes++;met.before+=amount/3;met.after+=amount/3;return false}};
 }
 function allow63(met,b){
  const sy=-b[6]/b[60];
  if(sy>=.438)met.sun=true;
  if(!(sy>=.43))met.sun=false;
  if(b[62]<=.45)met.fit=true;
  if(!(b[62]>0&&b[62]<=.46))met.fit=false;
  return met.sun&&met.fit;
 }
 function decode63(){
  const raw=atob('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAPQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8O/fT/7vD85QBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMP35dNd3xf33PjflAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMDp/r93t9ff/T3dfP3d/+H/3D7w+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4LWGv+P3/vK2fXH/svftfv887/99ACsPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAH/55dz3db773r6tvd777Y3/69m737v8F8K0CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4jr/26cX9xnn3d+/36Lef5bf9/drt+s8A381AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/wv33dvT70Ldflf9vfut/439/773v1x84dw0EAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPPv4d8/R98+/P235/9L9/m9s29d82N35QKIqwIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8Hdy3NVf7O07X/9u3//zf3ypq9u3r3UfAAChqgEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMP8bX/U3fr6O+3t7j9+/H7/68v7vPn8xAGDoHgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfr/G97un+76i/PX5/N77z69//X/+yzUDADgXAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/7/j/b4f73lw+/fX95370fuX1//38eYAAK8VAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABg939Yvv917nSs//v+1el+9P/Z99dbeTwA8HoFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAID4fT/k71+le1f49zt9L78//V837+3PRQcAcFUGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGBev59360/63Tf6X1u/23eHf92j++951AAA3scDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALi//+Pv/6f19o38tfYq7t/j/znr/3e7dQCA+18AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOv/ufn27/9t7+Pvz++bz/P8P/P+/sV5HgDgtwUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4PnrW5xv+3/3vfRbq7/G8zz9az+r/3KeAkC8ewAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAtv89Pvnx/P/tO9+9u/tQOs//87f+L55nAMAvLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgCgS3+Ph79b1++ax93u/yXx7+N77d//mdsTAPzbBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAQDet//38Ptn1f/V8f3uf3n3edzOb9f/4/8DwP6fAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPx9/f2v//ZR9Vd3eV777+d9H/b32/x+8n8A9P8sAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEwDbf3/fzu9dR+9VX53rP+9rLr/e/fj4ffx8AV/8DAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAnGAA8NnvX7v97m3U6+v0vNP87ur2s9er593nfAWgtf0BAAAAoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAATHg0A/nz/t6f961+4+jLr8227tO75eb3Kc39s3wDs8j0AAAAABgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAQxQP0b9u6/8z/+qWof6W+dpnd15/cV6t++jv/bcC7WwMAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwYFj4+6reK+0ff2/Q3yl739/3vc3+176e/+c3p/iv/gAAAIAPGQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA5GK7//ufP595V/xv8f6bW9/29L+7/r+/33d3ZaL+qHwAAANA7BQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPArl/PuP+/97D/d/jr6ddFt93678Vf/+tp2P0+LXb9eAQCAAMBoAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP760/h76tsc99G3/59eL9Tf+98eXre7/rTf77z0/60XAABYGCAuAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4G//FT6+vp+CP/en/633Ctf1/bfJ1furbu//WWv/X7kjAIBFBbgDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA07L+Fc7P+845+f35f+tf0X7X31fh3+/r8/4//n5N2SoCALD0k88AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQg7kt/hff3/xc4/zf4b/NWke3959z+8Wu+1ZvP9/fBvmIAAKC/8x8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAb/tpf/85rf34Xz/5/+27Oe3N57s+/V7n5Prf5z3z+7PR8AAPieawMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABMB/vq2pud2/3XD73av+/uWn/f2d4uO/7/fX/228+/PMUwUAAObzfgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAA+Bv5976Wv/+b9B/9+P/f11pP3+u+bjvf/nzfx6/H3Q3VgAAGP+pBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABwAAAAbf+r1m//Fdq3f+H/O17Rt19/Pv78XX+7nuP7AdThBwCA959eAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAAAAwPfrvXf/539td5zfji/se7eTT9t9/5fv1fAfQCX2AQCYf30VAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOABAAAA2PfWe/v/+X17H/2/7ROz/1n9s+37//f7HfcB/KM3AMDw7+8CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AAAAA5O+9v/5vTN/2x/3+boXr/5d7bPY/37384/6Bf78RABD8OrMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAMAAAAAfnf63/8O+Pf7073teOj9/+E3ev/Pb+//5J32X/0AAH+r3hkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAAAADA/4tX/f0B/v1+rO+PPl77P/2lfv/5s94/9+f7Zz0A4N8trwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABg63Pc338Af6s+/n/xjfb6M3/pq3++qNfH/a//8ScA9t62egAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACADwt93+3Q/0uKvP+8v3A9+/b3/o6psvzXfZf69+/AHwd79vDQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAABoedff/8H/u8ynP77/w/3r/Zdc//P/8m3u/bIdPwDtv3/1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2j63f9+H++vHd8b+/wdtu7QVX3/ar/Ve9fs0n/3H3298rAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAACBgAAADd6+w9f+y/bnyec/9LVHXvfMr/r33Xv5Pr3fzJe/u/vfsCAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcAAMC1fN7+nvv+Pp66/rJaVH+5vfD3x37la7r9zX90H65t23YAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AAIAHB9lq7/5m53v+VvPvSntn/GN/1/tff0n3t9dR67p9r/ZxUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH4ADAJi3ZW/fHN/f1+7nHW/svO/xxe83/z3393ve14//vW971gIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAINACAGf/8fsb9Wdn5drid0YOv/+8/c6L/97/9Mdv/eM9d/r3LwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPgAwPjf8P4Y9fPat735d6PW2yx/bf9if+cv///3fU5/86r/DgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHwAOPb/8TtJu752/396O/j1bstLr7+6u/nL73/+F9azr+q9AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8APvV38CHdX389+5u+23T9/vHXprf/b/7Rvm//I/1fq74vAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAuAj/29UeS99fvH+4XvNX693X1o98NfX3f8f3v/+bvXet8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+ALgx3/vDfp/9nd73en7jt9rdy9q+9zX9Z/q99pffu+1fO0AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA5gBw+N/7g++v/fnSf/q+u73304r2PdvN26/ur/6v/f779g4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAHQCYf/d+4G/rbx/dn7/n7r++7Sj/z/Wb7nHf7+9jf+vvfwMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACDgBQDgv/8/6P+799f/47956+u/17v80736e/1e93+9v/5ydwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOTUAAD4/++P9t182/m1/D/3/vtT6ft/fT/c//3u/1r3rX9dDwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwAD0pAAB8/Xew9Pe9d3s7941+2/af7myX35/+/ffpbp/r/3/8AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIgcwDMOAAD/+hOs68zf3atf7zm/nrvs6Z+7/WPv/z+7+2/7/183AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIMTADIHAODX/4aoe/vv4/p3f66uu+cf++7O/33/vqP//vb6+04DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8AcAgI8DAPz9/zCz97z/yjbXmWv/+/mz7ndV/b9+e/i/77N/76MAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AEA4MYBAP//HrD7be8v/P+dt4D7G3/dt1X1f/22B9v/7/3//xIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAPzgAvfMB4L9+A+o5t9/HdvfVLqCfiW93//m7dX17Zv7/////vwEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4gA64r3kA/O+9ABfPfeXj9XX1B/j/89p6/b86+7dbnP/ff//fawAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKADoML/v26Af+2aHND3d/NRP/f/AN3dzH22/+9b+7s15f79X/3vCgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwAeCb/rx3g3Zs/C3z/v7/xqf8fwHeXVV97936Vvxvz8/3929/7AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGAxIr9ygLsn+Gfwf7vv//cW/8CkPbl3pf1u1e1/1L5Xf//7NYfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEACg+8W/doD/mflVgP/9Zzvz/moAvH/5+9m7e1ebN7b91u9/9vUHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABg1tAuD+Dd/F+50/t/+ne6rx8AvTv+ttz+v399J872/feP/fsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIDc7bS7AOiPze/+uP+//7H1/wPA3ufeL/33fxz/wef9/v9r9R8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKD9PtxvAFrn9e8ezv33/dT3fQCwdvb1j/7bxuUDXOXf939XvwEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFb/T/0NQN0p/+/Hb3/13a1/PwCwLW//p741AHoAbu31//97WgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwPR/m/8BkHx7e/cR/n/Jbe72DwD4w2/96X8L4A/gXn59+/+9BgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACL3/1F8ArJ+/9/Pk9z9er/59A4C/V9vt9B8BegD8j9+1/38/AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAARv9X9A8A29e7vR1+/4/t6v/XAKDd+N43+0vAAcDvz93/+t8fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg+N9H/gNA3SMAwAeg3cv7/PcvANivf/eLPgoYAPz/x7/r/ecHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4/rds/gDw9wEAAABwv3Bv//8KAO7aN3/z3ACD3/3/uat+/9cAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACL/9twNQBwLwAAAAD4b7x/t30DgNf+nfYcD4D8V/t/vO797g8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAODi7810DwDAAAAAAAD/v+qnX7cBwO1/cZvbA6yd//5f7N59twMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALz0f0u4AwAAAAAAAED/7XrrvXoAzPrd3at/wG+7e/897X3fagAAAAAAAAAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAF/93yt8AAAAAAAAAPDd/9z3rh6Anuy8//0P2Lvd3/9fztfuCgAAAAAAAAAAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAuM+79YoDAAAAEAAAALT/r157vwewLr6za/8A/du27/+rdr2+AQAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf9N//U8FAAAABwAAAGvvvzXV6wH+0s+70hXA32/r//fS3eoeAAAAAAAAAABQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAABA/3xd3/YDAADACfAAwPr33169f4B//eH7nAfY9/V+f//Et30DAAAAAAAAAAA+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB8P/d3rf0PAEC4738AcH9v7d/7D6hf/rKa+wDtX37//zWN//cAAAAAAAAAAMAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAIDe1fv/X/8fwHW81y0A/t7//q++A++PP6onH8Detf/2732WrR8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAALjPtd1bBwDgf9cLAA4Av33/Xa89wOfzj/74B7Sn62/5q/dc+gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/v/P17AADgNwYAwADQ/3+7W18PIP/8c3/2AP3v29/+b6+3PQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQHc+37cBAADgOQAAcAD4/7bfVvUBALD/+5cd8G//fm3/815vDwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAsHLvdTcAAACyAQAAAACs/7/bXhcAAKC/95MC/nyt3//f5/f8AQAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA5rpqdwMAAAAAAAAAAADAv+f37wUAAPA/v2hAd9tz37d/z+83AAAAAAAAAAAAgAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/7p2PwAAAAAAAAAAAAAA7t9f+wAAAHz7LgK47T71/833/m4HAAAAAAAAAAAAAAAAAAAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADo13XfAgAAAAAAAAAAAAAAf//aOwAAALR7qwCv+1t/v/7v9bsAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/b9UOAOAHAAAAFgAAAAAA39sAAAAAAAC0GmBr92v/a35+zw8AAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD7+3cAAN8AAADwAwAAAAAAHwAAAA8AAID7AFzbvfPz9vf8XgMAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP7fvgAA+BcAAACtAYAAAAAAAAAAAAcAAOB8QNV2v3299+3vdQAAAAAAAAAAAACAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgNW+AwAA/xEAAHC2i7UHAAAAAAAAAAcAAHgOGL/9u76b31/PCwAAAAAAAAAAAAAQwAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAePcPAAD8Nw8AIN/44u0AAAAAAAAAgAMAAPoBs7+7q+7d53e/AAAAAEAAAAAAAAAg8AEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmW8BAIB/HwAA8Bx/eB4AAAAAAAAAQAEAwDOg/fvr+973/+8/AAAAAAAAAAAAAAAAfQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADw/BQAAODvAwAAx4OftQMYAAAAAAAAwAAA+AdY//9+f59//9cHAAAAAAAAAAAAAABADwBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB4bwAAIPT/ABhwPODDf8APAACAawAAAHgA+oD9/9639/n/f68AAAAAAAAAAAAAAAAEAAAUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAED+BwDAKF/XA3sWBnD8D/xHAH63PgAAABiAH8Drqu71u+37/wsAAAAAAAAAAAAAAAAAAPIDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJg/AADdhv4X825lAAb9gfWo/d9vKwAAAALAAvDz29a96v3+fwMAAAAAAAAAAABAAAAAwfoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPcAAFj/6B8k5y7cAMA3YN/g6v++HwAAAAB4AO9fvfft+79/XwAAAAAAAAAAAAAAAAAgOz8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAA4AEAwJ8RHgDm7ccTFPgF+hn5f/9+DwAAAAAa0N/Xu999/vf/DwAAAAAABAAABgACIABw9w4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGgAAuDeAAeDcXrzBAXiAngNe16+XDQAAAIABti/f/e97+/v3AQAAAAAAAADAAYAABAD0uwMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQDgAACATwYAgMy94xNcAADIecS21T7NDwAAAACgu559/f65//4+AAAAAAAAwAdoAGCAgEDg7wQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AADqpwEAyrgXfuEfAACZd/NvvRv3XwAAAACo/U9ff9/ev78DAAAAAAAA+AENAEAAAATaOQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgEACANBzfQDgnTvhR30HAIB+ttDfu9zfdwAAAADa//d9t9f9/78AAAAAAAAAP4ADAAAAAID1BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOBgAgP/+BwCVOYdybOcCAHBnO/S/y/V9DQAAAPD//fWW78/++w0AAAAAAADwB3AACAAADPDvBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAFkAQA3jZ/A0AZc7iP/EYfAHa2R/yt3Pf/4AEAAKxff23/v97/+QIAAAAAAADyAA8AAwAAAP8bBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOBj/wB4d/L/A7Bzx/9Iz/kB8F87Plf9V6+b2AMAAL7fv/r1n///fwAAAAAAAAAdoAEgAAAA43cDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJx2H8C/v/v32jNv+C9xjRcA9J33OFXXe+uo9h4AgP/9rd//9f5fDAAAAAAAAOAHIAAEAABA+BYcgAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOv3A/i/js/7PPPk7xa3fgDAxT5/3Xnn/jWvrgAA4H9fA+Dfez8CAAAAAAAAAPiAAAAAAAAAmwn6OAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA2KEvAP9b0+dud156j/FyBwB21vG7vX/7W937CgAA6Pc/APDO1gcAAAAAAAQAgB8gAAAAAGCg+4IXBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8q8CkP/V9vv95qX3Dy1nAECkx/9r+7fsrX/UAQAA/v0BAPxzzRAMAAAAgAAAcAMMAAAAAAQ4ngYXBwAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAACAvGgArs+1/1/vXjzP4OYGABIrvt2T1h+/6hsdAACAXx8AAP7xBv8BAAAAEAAAmAABAAAAAAaj8/HBAwAAgAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAfwZgH7jd+Z/cx+//fu4AwIr5/71xf9Vu/fQCQADg9wAAAH+44z0AAAAQAAYAHkAAAAAAwEn8Pjx8AAAAGAAAAAAIAAAAAAAAAAAAAAAAAAAAAACgdwB4wXrdf459vObPS24Avvn7+zm3H21X9V8AKgDwDQAA8F8c3wcAAAAkAACAAwAAAAAAOQG+v8dHBAAACQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAoB4AdvF90n/vD+7f95APgvfo/+/PvGX/fbwWgDgBYAAAA/B96vAAAAEAMAADIAAAAAABwbqD/53AzBADwBQAAAHAAAAAAAAAAAAAAAAAAAAAAAABKAPCD9zf3uD/+P5+8fgPej+/Zue7zWX3/OwDUAgAAAAAA/4vPCwAAAMDAAIAcAAAAAABOHRr/AdwMAID/AADA/08AAAAAAAAAAAAAAAAAAADAAIAGgDv8/VnfueO311f9J4B5v+jv83vPUfvfAEB9AAAAAAGA3+f7AwAAAAwYAMADAAAAAIDDJzI1gLcGAPg/AAD8vxMAAAAAAAAAAAAAAAAAAAB4APAA0MP/frY8Wv57n9T3AqjnL9Y+/7Z/vOovANw/AAAA3ADgd+NXAAAA4A4BAPgAAAAAAHDiER8A8OwMAL8DAAD/3wAAAAAAAAAAAAAAAAAAAAAeAAAAfPz/z/vr5vtmb+g7ADP+R+/zNu+X+tYAAL8PAADAHgD6e/kPAAAA/AUAAD8AAAAAAAYwJAwEIJ0AoP0BAOCfPwIAAAAAAAAAAAAAAAAAAIILAADAw/u/PncP3j82P/gBEOP9uD//vX8lXx0AuP8CAADmD4D/W74BAACAfQEA4B4AAAAACAE+GMRweKYAfn8AAAj4gAEAAAAAAAAAAAAAAAAA8MMDAIAAyOX+8vfG/cv5TzcAct6P//N9u/2D9wGAtn8BAKD9AeDdrD8AAABQ+wAAgAcAAACAMwCMj/sd7HmA9x8AAAAeMAAAAAAAAAAAAAAAAABAv/kAABCAePp9Z2v89xz99hmAc/3xH9/z/t9jXwBg7f8AAP1/APh/8wcAAADsbwAA4AAAAACwDADg/T0McA7YvwcAAAAAAgAAAAAAAAAAAAAAAADGfz8AAAMA918/ssP9z1tPvwCc3Q/6q17b6z/4DQDv+/2G6/sHAO7ffAAAAMDWFwAAIAAAAACAAwC0V+8f7tG/+gEAAAAgAAAAAAAAAAAAAAAAALz8/wcA8EfFT9eHOlz/uMb1B8Dl982+ava3/jXVANj7V73n+/sHgPs3HwAAAOjtBQAAGAQAAABgAEA/dbuPe9wuvwAAAAAQAAAAAAAAAAAAAAAAQO7Y/wEAWB/j9366D/efe3N7AGx9n/GvP//vTR0JAPf/Tf/0//8BsL//AgAAAP5rAQAAggAAAAAC8INPSLdnje/+dwMAAAABAgAAAAAAAAAAAACAvJ9JfgAA/Lf8r/Ltwffy3fMC39P/Ofzf3/8/gBkAoNf38n3X/j0A/u9rAAAAoPt+AABAAAAAADAAf+5v0Nnd4W+/PwEAAAAAAAAAAAAAAAAAAIBB/7cHBwCAf2j1L90evH4ANCf8Vbq7hf//1/8BgAYA0z+p21+/vwuA3v8GAAAAyHcJAAAAAAAAAADAp/sf9C5j3Pv+/AAAAAAAAAAAAAAAAAAAAED8/X8jAADg407+2u0B4w8A9ULexf7h2P3/9x8AAADwsN6evfv+7wOg/W8BAACAllcBAAAAAwAAAECg2/oHnwMQl6//fwCAAAAAAAAAAAAAAAAAADxf7v8BAABA7uOuXG8QXwBAZ/TZ9X83399r9wEAAAC/4H5u//7/ewDo/zoAAACQLTcAAABoAAAAAAB+rn/S40HH6+/9OwAAAAAAAAAAAAAAAACAX+8/+z0AAADg/uyL1xfj6gDwDIcd++PFfq8aAAAAAFDcfX37v73/HgDp1gcAAACs+wMAAAAGAAAABEG3/JfP/NDxvP7/AgAAAAAAAAAAAAAAAADgjvt9fAcAAIA7//P4dwG+AgBc+JC7vnT8v+oCAAAAAAd+f7X/2t7fB0CefQAAAMD7BgAAAMAAAACAAvCt/bWYfnLI6T4/AgAAAAAAAAAAAAAAAAD84/8NXwAAAHj2X5zeA/AHEACBD5j3WZ3/ry4AAAAAUOR/33v//f3XAcDpHwAAAFh7BwAAADgAAAAAAL5q/wOn/Rz28uGfAQAAAAAAAAAAAAAAAAB+/f/GBwAAjR99jrw3AH8ADBD0AeBPefPXqwIAAAAAxv++7rtfXd8bAJI/AAAAAP/eAQAAAA8AAAAAgIv9evD4twesbeyXAAAGAAAAAAAAAAAAAKj/e3dhAAD4vKGn5jsBwAcACgBvAPSUXXj1KgAAtPsF7Pwvv/5V3/4PgDgAAAAA4PP9AAAA4AAAAAADgPB7Hxf/3cHbz/85APABAAAAAAAAAAAAwOPfNV0AAAHvTzjifAMAMABABfgYAD90Tdy3AgAA7Z/CX3/9Pnu95b4DAAAAAAAA3L4bAAAAPgAAAEAAGL4/z8f/P3jN0/0HAJwAAAAAAAAAIEAA4PxfbwcAMMDr34Cp/wAAAgBwgwcHwEucH/h9AOB+9i3+f165vd99+t0AAAAAAAAA5+sHAACADwAAAAgg7/+74Oj7L/7ncT8BAAYGAAAAAAAAAALQOP+eBwAAA/R8OOBmHwAAAAA8MZAB+MfvR/YHgPNfj6Gec1f92u2v3hcAAAAAAAAQ99QAAADoAwAAAAMM/P4fMLbNh/982PsBAPDxAAAAAAAAQIA9Hv/wAABgAMuDDfnZBAAAAKAhB0wHPt4urL0APP3dDru/vdq7//7r3wcAAAAAAAAwLwcDAABuAAAAIADA7V4DRP/44m8e/8sAAHkYAAEAAAAABkjHww8MAAAG8A5AYDcNAAAAABT0cJ7A4ed8qx/A17t9592prqat79729wEAAAAAAAC8x3ABAIAfAAAABAB739cAc87+gPPHvTYAwB4CMAAAAAAQAOP1IgMAADDAfQAAPIAHAAgAgKE79ywoeo//owN8uet9/z86q/v6rb3/PwAAAAAAAOD2HD8AAOADAABAAGDzfR0Arik//vyw/w8AwEcAKgAAAAAG4Dz8YAAAgAE8BwAAA2AQAAAAGLvjX+/j+ey/KYDHvb/164Ozzbtdzm3vFwBAAwAAAM45uw4AAHgAAAAAAET//wPAz6dPfX74XwEAwBFABQAADMABPI5/CQAAGgDTAABAAGAAAACAB2P+9T06jutfDnj6+xb///Bov/4u97f2X/dXAAAA4MeGqwAAAA4AAAAAwOy/bwDgd/zDxx/29wAAcAY4AQDoBvz4i8d/AABYA/gdAAIAAAAAAACQaR7f26eP/PrOAJH/e+H3Py62vb5a/X/9df4NAAAAXD1wHgAAgAEAAAAACO77BwB4Hv7w+4f91wAAzwHrAAAZB5d7+dQXAMA9gNsAYAAAAAAAAEAxwOe3c/qLva8MMPi2PU/dhyv/PV/Z+/+//f8BAACA12ZeAwAAQAAAAAAAAYH/AAD3x778/sK+MQDAI4A5AGDP4XufPX0DAOwP4AcABgCAAAAAAJwFGNSeJw5/zqYDjvfZ+29V+MvfX79s///b9h4AAADw9YRXAAAAAAAAAAAwQOAfAED8sR+/f7AfDACwADCfALQDsJ1D5xMA4DuH/wFwAAAAAAAAgAMAwa/9AkDuLRkA+r9+z9oL3DG//t63///26wcAAAB+xvMAAAAAAAAAAAAAAHgBANR71IfPP7YTAQAYAM4PwPkAAMjXGwDA2+8wHwAdAAAAAAAAAAAA+PoXAGCf+APo6uX3+q9AVtnr//X9f////gAAAADm8DUBAAAAAAAAAAAAABQAAPwe/Pnel/vNAQAEQHgHXA8AAHAfAAA8tw/AA+AAAAAAAAAAAAAAsn8BAPKbbwD8bjbb/2mAVf397b//Xz+7HwAAAAA+XmwAAAAAAAAAAAAAAAwAkL+Pfz72Y9+3AAAAgA8AAAAAAEgAAMByawBgAB4AAAAAAAAAAAAAuLPwgP35DuC/qm/+mw74nnpf/+n/9v3+AwAAAPDglQkAAAAAAAAAABwAgAEAFu5bz86+/P8vAAAA8AMAAAAAAAAAALC/BsAGwAIAAAAAAAAgAAAA/jIf8K/1AGzt7/D21Rv2t713//7f+3t/AAAAAAFIZQAAAAAAAAAAwAAAAABAwPHpc/GH+/8LAAAAWgAAAAAAAAAAAPI7APwIWAAAAAAAAAACgACAL/MB/NMJwF96x+51/YN9a237a//13/8PAAAAAABcDQAAAAAAAAAAEAAAAABkeX7+/rThf70AAACsHgAAAAAAAAAAmP0BwDcAAAAAAAAAAAAACAAQKB9A39wB+IdW/vbxN+D72tfP+9//fn8BAAAAAIA3BQAAAAAAAAAAAAAAAAA+/p+7PX2cdysCAAAMAQAAAAAAAACAwx8AvF0AAAAAAAAAAAAAAQAA4gewTx6Av2dlz/r/AZim/v+f/v17/zcAAABAANBCAAAAAAAAAAAAAAQAAADP/+P8S57d/6oAAEBxAAAAAAAAAAAM8QfgzwdAAAAAAAAAAAAAAAAAPgjykgPA37n7tf4PE5Rzf/9r/779/wcAAAAIAKY7AAAAAAAAAAAA8AQAAMBl+jz06cP9r38BAAAAAAAgngAAAGBs/gC7fwAAAAAAAAAAAAAAAADglwDPfADXHf1eq//62c29/+/3u97/eQAAAAABAOoCAAAAAAAAAAAA+AEAQLDPnUd/atz8dn8DAAAAYADg+AEATgPcA6DPBwAAAAAAAAAAAAAAAAB+cQC4DsC1zfuZ/6Wa7u/v/697+/3XGwAAACAAQFwAAAAAAAAAAAAAMAAAODrb79EfrMt/d48AAAAAnfMXvQC4dgA4APg+AAAAAAAAAAAAAAAAAMA3C4C+Ae7t+g/OW/W5/+r/N+r33nndAgAAAAQABAUAAAAAAAAAAAAABADAH//e+ORHpf752w4AAADw+b1GK8D7DAABIPcBAAAAAAAAAAAAAAAAAIDQALAZ4I67/br3N9/+7Xp/9Xa/n9dtAAAAAAAAEAAAAAAAAAAAAAAAAMDv5903D17zwb/+vncAAAAHeu+xB7iOAQAAzhsAAAAAAAAAAAAAAAAAAEBugJ8AtOjen7//3e2/9nBr/+v9ydUOAAAAAAAAAAAAAAAAAAAAAAAgAOb/cNvJt3/80u+/3R8AAGC49h3egK8lAATA7QAAAAAAAAAAAAAAAAAAAAB0+HlALe7f2X93VX/ZK/5v/+rn/X8BAAAAAAAAAAAAAAAAAAAAAAAEAPAvd+9p7Tv37Hf/9QMAAEKb/xIP8D8DAADABgAAAAAAAAAAAAAAAAAAAGAHHw+Qc/8+ZV/f9XfOOH73tho//z0AAAAAAAAAAAAAAAAAAAAAGAAAAPyOzXme87tm/5H/LQAAILz3j8MA8gMAAABgAAAAAAAAAAAAAAAAAAAAAGT48wHr+ftV+9eP+xPyxu//++Cf9wcAAAAAAAAAAAAAAAAAAAAAAAAAgP7yvtzP/+fE/shvHYD8QL/d+AHA7AAAAgAAAAAAAAAAAAAAAAAAAAAAAI4nHeDYuV211//sH7b6pnfn/uiv6wAAAAAAAAAAAAAAAAAAAACAAAAAwKtMX/Xz826oq8b/BNgb/tPXdwCIGwAAAAAAAAAAAAAAAAAAAAAQAAAAwPiiA1TW6+vf399foZl9er2ff/j9DgAAAAAAAAAAAAAAAAAAAAAAAAAA+Cn6VX86/j36a6X/R6vtv/bfDwBoAAAAAAAAAAAAAAAAAAAAAAAAAAAAgGcWgJKVn2v+//THbmez918tv15nAwAAAAAAAAAAAAAAAAAAAAAAAACA/4R/35/z346/d8l/8MP+s9z/AFAaAAAAAAAAAAAAAAAAAAAAAAAAAAAAfEwA2NHfqvv652Xt+btn39a5r70/AAAAAAAAAAAAAAAAAAAABAAAAAAw+3HP6fP27bL/38LHe/N/5/0HAKsDAAAAAAAAAAAAAAAAAAAAAAAAAADAwwEAPq0+2+e/fft7vvbzP3/q630PAAAAAAAAAAAAAAAAAABAAAAAAIDTPf53fDz7//Tf++H8/b337P8AcNhBAAAAAAAAAAAAAAAAAAAAAAAAAAAIDADgpf+a/b/u//rbaqvq+j/72/0AAAAAAAAAAAAAAAAAAABEAAAAAHDXm/kznR/dN13X8/C+3f+1/hsAyx4AAAAAAAAAAAAAAAAAAAAAAAAAAADIAADscTfR/vv/3euHO+3m35fetTwAAAAAAAAAAAIAAAAAAAAEAAAAAK/lYz9L85f+jbf1fezf1d//7gPw4AEAAAAAAAAAAAAAAAAAAAAAAAAAAEAcAEDvfjP239//vz6+c77T/Z1+6wUAAAAAAAAAAAAAAAAAAMAAAAAA4Hq7+d3x/GH/4X2+fvcf7H3/fgAPDgAAAAAAAAAAAAAAAAAAAAAAAAAAAJQDAJivv4q/+1/b/aMf9+xn522f5wEAAAAAAAAAAAAAAAAAAAAAAAAA+O56bm66ebHvYR8v/+/xefX2CvABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AAP+yc+b/+8T9H/p4faf/334/LwAAAAAAAAAAAAAAAAAAAAAAAAAA9+9Pz4+rv+ivcOdfv29///evAQMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAAAALed7/j9Kb778s/H3fuXX/9/BwAAAAAAAAAAAAAAAAAAAAAAAABo3c+T9+N4H/678PFXe7/7K//LPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAch7qnt07qP+7/35s73v9//f3AAAAAAAAAAAAAAAAAAAAAAAAAADT3fyA/zi3D7m/cN63va/b8v93AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAg44vvcfu46f/tvuO7+7j//vsPAAAAAAAAAAAAAAAAAAAAAAAAALh8ZR/AP9zt4f09nj997de2r/+LAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgIAAwPvAf3cf7P//9bt7+19n/7foCAAAAAAAAAAAAAAAAAAAAAAAAgKdftQPgz93r0V8v91dX6//72jcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcCEDGBH3cdz7/3321/PW39e7X+3QAAAAAAAAAAAAAAAAAAAAAAAAAPrhXLwD4svv+sJ/H/dXf+L+9/w1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAGB+wMHX8/vfd3fqHm1b797tdwcAAAAAAAAAAAAAAAAAAAAAAABwhyt3BwA8/m3//M+j66X39N+//wMMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgOYcQPe9u6/tdb/u8Nd1dx/fpwEAAAAAAAAAAAAAAAAAAAAAAIB/uON9AQDH951/fuft+sr9+d8fPYABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYOoFdF3t//p3++0Pz+b231UtKwAAAAAAAAAAAAAAAAAAPAAAAPgLF/txAADff+S3/2u5/uz7/uxvAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcDsAVN9ua1/73n9erj//F9+7BgAAAAAAAAAAAAAAAADABwAAAP54zN08AODnH36v99hOV/779/8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8wog/nf/f//RX+9X9n7/9e+vAAAAAAAAAAAAAAAAAAD4AAAAgJ8HX/ofAHC7q//y/qRX3f1+7/4CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwvwfM4Jt/t5rs1f+xm/93/7sPAAAAAAAAAAAAAAAAAIAPAAAAwP/xv70HAPz2w7+3P/HV1f/eny8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADj+IAe6t5f6e93v7+h1369/+oBAAAAAAAAEAAAAAAAAJAHAAAAOH/+y/MBAHY5/7+uP/pv57r98QMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHAOH+AZe91Ov76Vy39R/fP9/lYAAAAAAAAAAgAAAAAAAMAAAAAAw4H/mf4AAN/v+o/rm7/rs/6fMQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOboAxCHXf7y/2/H/9a13n3v7wkAAAAAAABAAAAAAAAAgBEAAAAgGDB/Yj8AwGy32uf6gf+//X8bAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8/AOpTx6//nv/1/ryq33v/vwEAAAAAAAAAAAAAAAAAAAAAAABEAOsf7w8AUP+//3O+qf/+/r4DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8PklAD/dffr/bX/7P6wD9tT2HQAAAAAAAAAAAAAAAAAAAAAAAACIvPvXvg8A3M6/uze/+O//f+8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAnH4O1GPW7/Xfu23/j10A9a3vBwAAAAAAAAAAAAAAAAAAAAAAAIDgq26X/wMA5T+f9b+7/P/+2w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADA7fDB/D783vPX3/f/Zw8Aa+vvAAAAAAAAAAAAAAAAAAAAAAAAAMD8usfj/wEA/Nfd8/9a//7/dwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABwDz/wPC7e/j9d3//+6QDgm24fAAAAAAAAAAAAAAAAAAAAAAAAACC//Pm5UwAA+vOv6++V+/+/BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD++AMP3zltf5/v/N/eOQDwrd8CAAAAAAAAAAAAAAAAAAAAAAAAAOYnczx/OAAAPv79/nzN/+8+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAHH+DFzR7zu++2//7fBgDw2n8AAAAAAAAAAAAAAAAAAAAAAAAAgPc8ne+bCQAAgN9Xf383//4BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHgBAGT3+LP32s79//a5AAC4fw0AAAAAAAAAAAAAAAAAAAAAAAAA8Flz5/v7AwAA2O13v//6/w4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABQQAHgvP763d43/X8+uAADu3QEAAAAAAAAAAAAAAAAAAAAAAAAA/p33eP5/AAAA/P7f+7f+rQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4EwAAYPL4//Y1+v+/78rAABrNwAAAAAAAAAAAAAABAAAAAAAAADA3aE/jv81AAAA/qb192ffHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHmMcACAg8x8um/7//+4fAADaBgAAAAAAAAAAAAAAAAAAAAAAAADwfPLP83++AACAdV/7+/ttAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQYAAL4/NTP+fbff1sFAABvAAAAAAAAAAAAAAAAAAAAAAAAAACsD//zycMNAABg9d//93seAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADQACMOtGW9fdf99YBAMALAAAAAAAAAAAAAAAAAAAAAAAAAADy531c/l7zAAAA//1/+3UHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAEACA+6xJ9fv9tV8BAPACAAAAAAAAOAIAAAAAAAAAAAAAAAD+vJ/W78N/AQCAe+/e17UAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAABwzq201vt3/74AAFoAAAAAAABAwwEAAAAAAAAAAAAAAIBfek93//uxAAAA9bd3ZxsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAIDmTy5rfv/L5dsAwAsAAAAAABK5BwIAAAAAAAAAAAAAAPCF//XD71b/AACAf/ve1wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgAAAHj6ep71d+/m3zcA8AAAAAAAwDDCIwYAAAAAAAAAAAwAAPr0Wv/6u1cfAACg///mHQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAEbe9s9/9+5v3c0AGgAAAAAAXHjwjwUAAAAAAAAA4AAAgDf//ud83fcAAADo/z/WBgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAwM2W9/Nvv7zd7zmABwAAAADgDw/3gwoAAAAAAAAAoAAAYO+//7rfvz8AAABW/c/XAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAkL/lb37fz++uawzwAAAAACAG4ID/wQEAAAAAAAAAHwAA8PD/r/f37w8OAIDV/ugdAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAA8cz35/d/6K/5XQEeAAAA8AEAIPB/KQEAAAAAAACAAwAATLv/0/X8u6MgANDvn14DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAATKRtrt/P/p/9F8ADAACADQAAAIA/eAUAAAAAAABwAAAAw94/fV+/A4MqAADYm14AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACgdGtve/vh+/n+BHgAAAD8AAAAAAACfAAAAAAAAAEAAACAd/97ztV/PPcGAAC8jQcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD85Nr2vv/unf8/AQ4AAAAAAAAAAADAAwAAAAAAsAAAAgDg31d2/qzXe+8AAAB7uAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKG+qz/t9vly4/0PwAEAAAAAAAAAAAAAAAAAAAAAAACAAADo9XX3b+utvw4AAABHLwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAkO+r/n+3Az5//PoDOAAAAAAAAAAAAAAAAAAAAAAAAAAgAAD7f3331/rfvgIAAMAPAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+N9en3et0J9L6/4ABgAAAAAAAAAAAEAAAAAAAAAAAAAcAMD7p3v77NX3bQAAAKZjAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/V3VP/bj89Wo/i/AAAAAAAAAAAAAAAAAAAAAAAAAAOABAPB9637fV/39BwAAgHkNAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwfnf3Qb96TpS7/AMYAAAAAAAAAADgBAQAAAAAAAAAALABAN7fb7eV6v/bAwAAoE8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+X/sRaDv+ufLo/gACAAAAAAAAAAAA8AEAAAAAAAAAAHAAAL3dtt7p17ttAAAAeN8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMA/9D+Br4/bLrr4P0AAAAAAAAAAAAAAIQAAAAAAAAAAgB8AQL/ue1z///cbAAAA3xsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIjg2x/w+uNtu43zBwAAAAAAAAAAAAAQAACAAQAAAAAA/gMAaPu+q8///+4HAAAA/wIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOCHZY/t/7ja1/L9AAAAAAAAAAAAAAAAAABwAACAHADgfwAAvP33/vP/5+4BAABweAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAANyt+XH5v7/d7dk/AAAAAAAAAAAAAAAAAAAPAADABwAAAADA3f/dX//vvX4AAABOBgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPd+Pp7+329/O/4FAAAAAAAAAAAAAAAAAPoBAADwAQAAAAAAd7v9nv9f7x0AAADBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmvCbw87+vb/Xj34BAAAAAAAAAAAAAAAA4D4AIAA8AAAAAADg/qv/8//19x8AAAADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgLfPd6Mf/f/91sx8AAAAAAAAAAAAAAAAA4AYAAIATAAAcAAD+/er9/P/e/3AAAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA84PkPvvK/X3e7vR0AAAAAAAAAAAAAAACA8QAAAMADAAAGAIB3v25X/8v/Cw8AAB4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACXNziLvZ99/gd/x0AAAAAAAAAAAAAAABwEAAAwHEAAOABAJD7c7/lv/z34AEAwAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAFnfIn/v/qn9F/Q8AAAAAAAAAAAAAAAAuAAAAAAAAAAAAAPDdfn/6q++HNgAAOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4wQn29v+7Tt/R7wEAAAAAAAAAAAAAAIBDAAAAIgAAAAwAAPv9jve45/94BQAAHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/ctal+V+nfTf+PwAAAAAAAAAAAAAAACAAAAAAAAAAAAcAoJ734x9ev4/1AQBABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOCXBMac+5e7c8vfBwAAAAAAAAAAAAAAAAAAAAAAAAAAwAIARPH//o3X/1g3AADcAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOwLQPz1v8/utff/AAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAN//9f+L9j+YNAIEdAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHoG/m/93+3b6/8fAAAAAAAAAAAAAIAAAADAAQAAAAAAaADg2/v/3wD/PL8CIIATAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmKin/z7/3b6s//8DAAAAAAAAAAAAAAAAAIAAAAAAAACgHgBwf//3p+AP0/8ABEgGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAe/Af2r/6O9a/38AAAAAAAAAAAAAAAAAAAAAAAAAAB74AQD/19vzE/wcxR+AAE8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgQ+Y7sC//+3W/w8AAAAAAAAAAAAAAAAAAAAAAAAAYIM/AgDw/7f/DHB6cQMQ8EwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABA+MHJF/DPu7r1/wEAAAAAAAAAAAAOAQAAAAAAAAAAYvAPAACg+70XA5B//gAAngkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHThtAvC5rm//PwAAAAAAAAAAAAAAAAAAAAAAAAAAMPsRAAD+9PsxAPD/HwAAOAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADYhlM7AGv73/v/BwAAAAAAAAAAAAAAAAAYAAAAAAAAHh8E4P1f70scDv23AwAAcwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIC6EVYH4M5+N+//AAAAAAAAAAAAAAAAAAAAAAAAAADA/wIA/vnvnyzhyn8tAAA4AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOA+YHMB2O+/+f8fAAAAAAABAAAAAAAAAAAAAAAAACDevwbgnsf6DVfc9l8HAAB8IAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJkDtTYA9+/d6/8DAAAAAAAAAAAAAABAAAAAAAAAAACAfQBoTdz+z59t+1UAAICDBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4NJhvwfAe/e//38AAAAAAAAAAAAAAAAAAAAAAAAAAABgQ4DQBP2+k4/tPwUAAECQAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAftf0twHQf//f/w8AAAAAAAAAAAAAAAAAAgAAAAAAAAAMADAGgP978NLr5wEAAMAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg1wdvPwD2f3///wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKAE4D8/Hjv5CwAAAAgEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8o2F+H4D/3//9PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgJ0D1feXh7OfAIAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIA/Oqj7A+D/19b/BQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYHUwve8BgPcHABAAYAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPC7g/qfAKD/+P/fAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABym//4AwOwCAAIADAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP67YP4zAKh/r/8dAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAER77w8AAAgAgBygBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwPkLuP8AAPrP+/8DAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABh/jQcAAAAA4APMAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACNyA6n8AwO37/38AAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAHR+8gMAAAAA+IE8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgENg+ycAwPj+/w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAANPPcQAAAAAAPMgHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/Ueg8A2Pz//wEAAAAAAAAAAAAEBAACAAAAAAAAAAAAAAAAAHh2AAAHHwCAB9gDAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8INy/AUAJfv/NwAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAOgFAEDgAwDgAH8AIAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAXiAXvwMg6/v/BwAAAAAAAAAAAAAwAAQAAAAAAAAAAAAAMgAAAGwAAAB+AAAYwAcA4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAF/L72wDQ2t//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEHQAAwAMAAAAPAAAAcAAABwEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADMAd++PwD0//8fAAAAAAAAAAAAAMAAAAAAAAAAAAAAAADUAwAAAAAAAAAAAAAAOAAgIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAG4D1/BwAA/v8DAAAAAAAAAAAAAAwAAAAAAAAAAAAAAEDeMAAAAAAAAAAAAAAABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYw7v6AQDA/38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAGDgAAAAAAAAAAAADAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJB44a9+AADw/w4AAAAAAAAAAAAAAAAAAAAACAAAAAAAAGwBAAAAAAAAAAAAAAAQIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACg/uPMfAAD//wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgB0AAAAGAA8AAAAAAAAABDgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgGKPr98HAED/PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAAAAWAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAuPeR/98AAFC/BwAAAAAAAAAAAAAAMQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAh2Hwr/Z+APv/AAAAAAABAAAAAABgAAAAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfih+b7U94H8fAAAAACAAAAAAAAAAAABwAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAO+x98+4G+PcDAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABw4v6fd+4Afz8AAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPPpd9w/A/Q8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEACIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAk8/+rwPgfwEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgxO//bgD8NwAAAAYwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHgAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB6w/elGwC/BwAAoMkHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AYAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAC89FPbAsD9AAAA3PIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAfwAAAAAADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMDP7V1/AOAfAACAJf8wKAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABwAAAADwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOj3/vcPAPwBAADA9w+CBwAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABwAAAAAAEcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwO9df/8BAHcAAABsuyf8AAAAAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAAAMOABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA2Hv2Lz8AQA8AAADfDAQfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAABC4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/tu70wcA8AEAAPADjn4BAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAwBsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA//du5wAAPAAAAADAwQ8AAACAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIQAAAQOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADIv+93cgAABwAAAHgQcAcAAAA4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAACQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABT+/0+HQDAAAAAQH8AXAAAAIADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGAAAADwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD07/92BwAAAACAvFOBBAAAADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB8AACAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPz9f2/zAQAAAABA80UQAwAAgAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AsAAIIBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgH/3v+5+AAAAAAA8TwECAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAuAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwOnt3+cfAAAAAMDn1AAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAGgAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlHrynf0HAAAAAPjXHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACQBwAwmAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAA5Of36f8BAAAAAPf9BgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD0AABDEQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgAACA33jNmn8AAAAAwPv7AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAICLACBFAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAADwPVT2ch8AAAAAPv03AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOgBAOLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAB+Bah9/gMAAADAzv4HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADEAOGkYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIA9UfBRtwEAAADI8f4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwISANwcBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIArx9zQeQAAAABwrm8AAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAArhhI3uYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAXfH3sHgAAAAD9uw4AAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAACgDwfC8xgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGCHxz2+DwAAAIB//gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+YYDsDnYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADJq6cf9PgAAgOGXLwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAMAvAICaTQwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIF4XavbtBwAAMFA/AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPA4AGg3wAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAotvA42//AAAALPSvAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAoAiLsnfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+/I/A+v8fAAAAvNQLAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABABAAAgAAA5AIeAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADDe+eym3+8DAACAO98BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAIAfQKUBnAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAObegG/b/3sAAADo5m8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAA8gFecOBIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQOyM5JPW7w8AAACP9QoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAPIA9Hy0GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmN/5+8v3/wEAAOBD/gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgA5DD74MAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAowHu3+7/PwAAAITk/QAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AHD4+xkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAC4CTDbu/P/BwAAAGDnVwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWgMY/fwkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAC7c8K5fv//AAAAAHz49QAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAD4PjjjwEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGAZnNG/874fAAAAAJ4+GgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAAPHj8IQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIDBkvzr/r8DAAAAAKKeAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAiAP4cbAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABiIgv/69n8AAAAAAOgtAAAAAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAD4YwIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIE80P///w8AAAAAALgDQAAAkAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAAAAD/LQCEAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIPAF/963/wEAAAAAANgBMAAAAAcAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAEA+BAAbAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAv7gefP9NwAAAAAAADCgDwAAwAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMADIKAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAwB/c1/f9BwAAAAAAAAawBgCA5gEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAHAAAuAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEnIH99e3/AAAAAAAAAADtAAAgOQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAARAADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMCARYB19W8fAAAAAAAAAODPAQB8BgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAACAQA4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAzgAcTffPsCAAAAAAAAAHxgDAAfDwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAEAg4AkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAGYQqh33X8AAAAAAAAAAATAA8CDIQAAAAAAAAAAAAAAAAAAAAAAAAAA4BgAAEAAAAAE4DMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAODASEPJX/w8AAAAAAAAAAACwAABcBgAAAAAAAAAAAAAAAAAAAAAABAAAGAAAAAgAAIAHOAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQ4NjHmf/wEAAAAAAAAAAAACAICdAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACMAQPAABgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwPPDet6OPwAAAAAAAAAAAAAAAEAHAABAAAAAAAAAAAAAAAAAAAABAAAAAAAAQAYAkBpwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+Htg873eBwAAAAAAAAAAAAAAAMAAAEAAAAAAAAAAAAAAAAAAACAAAAAAAAAAcAACLiYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA3weW93rtAAAAAAAAAAAAAAAAAAgAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEDAxy8AgAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAABwf0Hh7/cXAAAAAAAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAJI8I8A4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAD6VwCr+/4DAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAgwjAAAAAAAAACAICgAPw8ABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOB/BejP638AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHjcAwAAAAAAAAAggwCAHwBQCQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPjXgddf/w8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAByeAAAAAAAAAAAgQADsBwAXAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8tcNx2/wEAAAAAAAAAAAAAABAAAAAAAgAAAAAAAAAAAAAA0Mc7AAAAAAAAAAAEBQB/APAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgH4Pju9/PwAAAAAAAAAAAAAAAAAAAABAAgAAAAAAAAAAAAAA8GkjAAAAAAAAAMAABOAHAHsgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAqHuDxf6/BwAAAAAAAAAAAAAAAAAAAABYAAAAAAAAAAAAAAAAHAEAAAAAAAAAAAwAhhkAcKcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/l/w8P2/AAAAAAAAAAAAAAAAAAAAAAAOAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAzgCQAAzywAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/Q+M//8PAAAAAAAAAAAAAAAAAAAAAMABAAAAAAAAAAAAAAAAAAAAAAAAAAAAoALAEAAwHG8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABg+4H63/8DAAAAAAAAAAAAAAAAAAAAADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAoAAgBADDywkkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4D+Dv338AAAAAAAAAAAAAAAAAAAAAAAYAAAAAAAAAAAAAAAAAAAAAAAAAABgAAADoARC8O/MPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB+A/7/3w8AAAAAAAAAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAA8ACB7TMgDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAfoPr/9wEAAAAAAAAAAAAAAAAIAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAwABgAOADCPoeZaQCAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD7Pj/PwAAAAAAAAAAAAAAAAAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAbgAIAzwAqJ/HH/gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAr/7/BwAAAAAAAAAAAAAAAPAFCAAAAAAAAAAAAAAAAAAAAAAAAAAAAABQHwCMAALQ9vnzpjcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABA4/f/AAAAAAAAAAAAAAAAAHyAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwAYArwAA3H/2oYRcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACQ/v0fAAAAAAAAAAAAAAAAAA0AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwAOCcDuD3YZ9oxnMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADs//8DAAAAAAAAAAAAAAAAgAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYAPg1Ajgd/c87TT4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPz+/38AAAAgAAAAAAAAAACAESAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAPBugNWb//PvzB8AAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAwP/3/Q8AAAAAAAAAAAAAAAAwAgAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAFaD5m/vxK+gMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8D7//wEAAAAAAAAAAAAAAABCAAAgAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAFAAp4sA+avEfAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/4v/PwAAAAAAAAAAAAAAAEABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAACA/AQA7255xgIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAv/j/BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABkmwaAe3vuuQQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACcT//fAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEDfyQBg/trOYQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIB9+f8XAAAAAAAAAAAAAAAAAAAAAAAAgAEAAAAAAAAGAAAAAAAAAAAAAAAAAAAAALCbegLov/oaHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMCf+/8DAAAAAAAAAAAAAAAAAAAAAACABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/jxgDytv7wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHD5/38AAAAAAAAAAAAAAAAAAAAAAABgDAAAAAAAAAAAAAAAAAAAAAAAAAAAgAIAcDv0KYB//AUPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/7/w8AAAAAAAAAAAAAAAAAAAAAAICHAAAAAAAAAAAAAAAAAAAAAAAAAAAAsAKA2wo/HvjNf/YAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4Hr9/wEAAAAAAAAAAAAAAAAAAAAAALAIAAAAAAAAAAAAAAAAAAAAAMACAAAAtgDg9mhuC//dapr7AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmHf+PwAAAAAAAAAAAAAAABAAAAAAAIwAAAAAAAAAAAAAAAAAAAAAAFwAAAAAewDwF9v5S58vrrIqAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8I+vBwAAAAAAAAAAAAAAAAIAAAAAQAMAAAAAAAAAAAAAAAAAAAAAwA8AAABAHwA85HG/3rvjKK8EAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA7/7rAAAAAAAAAAAAAAAAQAAAAAAAYAAAAAAAAAAAAAAAAAAAAAAA+AAAAABwBkAj58z7PvfM5tMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgv9seAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAC6ACBaubttV/V8nw0QAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADo/lUDAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMB/ALBd9Wv796n/9wUCAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACvr3UAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALgHAI8d/7pqOrD/1j0AAAAAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD+8w0AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPoD4O/Wvq7eD2u3bQ4AAACAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAPR/+wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPcA+Gr1q8v3gnrv2wMAAABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/dJwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAf97963HtQvf/+AEAAAAXAAAAAAAAAAAAAAAAAAAAAAAAAAAAYH9WAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgAAAAAAAAAAAAAAAAAAAAAABA8+6tf1792L/n/QAAAPiBAAAAAAAAAAAAAAAAAAAAAAAAAAAA2u/9AAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAABAOAAAAAAAAAAAAAAAAAAAAAABA79v6rdcN3/5XNwIAABAeAAAAAAAAAAAAAAAAAAAAAAAAAACAnfoWAAAAAAAAAAAAAAAAAgAAAAAAAAAAAAAAAIIBAAAAAAAAAAAAAAAAAAAAAADw33/66vzw7f/npQAAAPABAAAAAAAAAAAAAAAAAAAAAAAAAAD4334DAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAGAAAAAAAAAAAAAAAAAAAAAAAAD/37+qOi/+/u9+MgAAAD8AAAAAAAAAAAAAAAAAAAAAAAAAAAD/aVUAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAABgAAAAAAAAAAAAAAAAAAAAAAMD9975iljvsO32HBQAA4AMAAAAAAAAAAAAAAAAAAAAAAAAAAODfVw8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAAAAAAAAAAAAAAAAAADAAND977/z4Rf+z/1pAAAIHAAAAAAAAAAAAAAAAAAAAAAAAAAAAOzxPwEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAYAPT7/u+36kW720dDwAABGwAAAAAAAAAAAAAAAAAAAAAAAAAAAD7/PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAHANvXf3fveqvten+1fjjQCAAAAAAAAAAAAAAAAAAAAAAAAAAA4Hf1AwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAAwO9d9/0zj3JfVv/nVwOuAAAAAAAAAAAAAAAAAAAAAAAAAAAAfP77AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHgAOKfrff7SD993/Tv7WuEWAQAAAAAAAAAAAAAAAAAAAAAAAAAAb/8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB8Au6v+6vvto3fO/tu/tnwnAAAAAAAAAAAAAAAAAAAAAAAAAADAvPoDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwANgr3+t9v714vax/+7fmb8AAAAAAAAAAAAAAAAAAAAAAAAAAADI/18AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAfAA4e/9++Xut+F/6n7fZ+hcAAAAAAAAAAAAAAAAAAAAAAAAAAADw9Q0AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAR4CZX327/fu6/Pvc57stfwMCAAAAAAAAAAAAAAAAAAAAAAAAAADsXwEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAFOD1/rtL7686vn/eu6/TbUAAAAAAAAAAAAAAAAAAAAAAAAAAAIB/HQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgAXr9+/b3W28j/7xy3DpyHh8AuAAAAAAAAAAAAAAAAAAAAAAAAKxfBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABsgL33OX371LrO/7zddzBs7wPwKwMAAAAAAAAAAAAAAAAAAAAAAOv/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIANYPvtWbZnr+7m7t5WD8OOGeDtzggAAAAAAAAAAAAAAAAAAAAAYP4aAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGAA/m/3tu2fri//9nn1iwR5AG6vulwAAAAAAAAAAAAAAAAAAAAYjq8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4Av+/Zbf+vr/f+3l32gsAB4O3qxiwAAAAAAAAAAAAAAAAAAJBARmoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAHA/Olke/eqfjO/97Y/AAAAX6++avoAAAAAAAAAAAAAAAAAADfL4A8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgABsf25bvf/sr9k7u88BAABY1TsvAD8AAAAAAAAAAAAAAAAAYNXH3wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEIB1v/1+/3d9y/2t9RWcAEBfnzwAAAAAAAAAAAAAAAAAAAAAdP/9PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOD5b7fq/6/ebN9bb+U8AHa3DQAAAAAAAAAAAAAAAAAAAAAA3j3/BQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADz+k9X/f+te3ma/fg8KsF8fAAAAAAAAAAAAAAAAAAAAAAAg/d//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgN79rd//17tmNvfv6gvA3x8AAAAAAAAAAAAAAAAAAAAAAAD8//0LAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYPs/q/9//ryye3/3ugf+XwAAAAAAAAAAAAAAAAAAAAAAAMD/X/8CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA2O7f//yP1z7f+X3+N6crAAAAAAAAAAAAABgAAAAAAAAAAEC/938AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPr/v/3/+93Xm3v/ZWekAAAAAAAAAgAFA4AcAAAAAAAAAAOHt/wcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf3/X/n+3+Xnrfn/3dwAAAABAyQYAAAF8vwcAAAAAAAAAQHD3/wEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4P93/3u7/L7+91//HgAAAODa7AsA4DrfPwUAAAAAAAAAhHx3DwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKrfv79e/+75v7f/AAAA4LbvpwIA8I/vUwIAAAAAAACAYvIFBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAID/+Ky1devnT/0PAABAu/9/2wEA2PmeigAAAAAAAAB4BHzLAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMC/7t/r9e/f138AAAC6/39V7QAAXO7oEwAAAAAAAAAPwP8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPjr9vfe2f373AEAgPuu9189LwAA3hvXAgAAAAAAAPCL+94DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPw+623Nbv7rBwAAvnX//3XbFwAAmZXOAAAAAAAAAPzhf3sAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgPm7fddv9/0CAAC4f1W1a9d0DwBA2esHAAAAAAAAADyz3w0AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADADwAA4P/bet22+xcAAKD+x1WrWpW/AgAQ/+UAAAAAAAAACKvp3wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwCwAA8L+pvT7gfQEAAOz/VLXqVfl7AAD4VVIAAAAAAAAAg/j/LQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AEA+P3S6wVgBwAAIL/f/fleRf91AQDurxAAAAAAAADg4vz/BwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAXgAA+PvdNwAAAAAA+u0tW78e9t+3AAD/CwcAAAAAAAA48L//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgwQAAvF3VAAAAAAC/f8E/sKvq9n4bAMDX9wAAAAAAAIAz/r0HAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmOAAA398LAAAAAPz5DfABgIq+v/8fAOD/NwAAAAAAAAD4/20DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGAIDwDAv+8AAAAAcEtvAAgAYfn9/ncHAPj3GwAAAAAAAADv334AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwBwDw6wMAAADAlf0BAAxQ0N71t/cDAP7/BgAAAAAAAOD+7QsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACACwAAAABK9wcAAAAAt/397v8AgO+9AQAAAAAAALDf+gEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQPi3/T8AwNd/AQAAAAAAAPytHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJB/AAAAAAAAsH/rBQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA/6/WAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/E4dAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=');
  const bits=new Uint8Array(raw.length);
  for(let i=0;i<bits.length;i++)bits[i]=raw.charCodeAt(i);
  if(bits.length!==35708)throw Error('S2 dry mask');
  return bits;
 }
 const landSets=new Map();
 function shadow(pass,buffer,block){
  if(!landSets.has(buffer))landSets.set(buffer,d.createBindGroup({layout:landDepth.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer}}]}));
  pass.setPipeline(landDepth);pass.setBindGroup(0,landSets.get(buffer));
  frustum.setFromProjectionMatrix(matrix.fromArray(block),T3.WebGPUCoordinateSystem??2001,false);
  const trim=trim29&&block[63]<3&&block[3]===0&&block[7]===0&&block[11]===0&&block[15]===1;
  if(trim){axis29(block,0,0);axis29(block,8,5)}
  for(const g of geometries){
   if(g.part||!frustum.intersectsSphere(g.m.geometry.boundingSphere))continue;
   let count=g.count,first=0;
   if(trim&&g.span){
    count=g.span.range();first=g.span.first;
    spans29.passes++;spans29.submitted+=count/3;spans29.removed+=(g.count-count)/3;
    if(!count){spans29.skippedDraws++;continue}
   }
   if(trim&&g===rect60?.g&&rect60.draw(pass,block,first,count))continue;
   if(trim&&block[63]===1&&block[23]===-97&&g===rect60?.g&&rect60.inner(pass,block,first,count))continue;
   if(trim&&block[63]===2&&g===floor63?.g)floor63.fallback(block,count);
   pass.setVertexBuffer(0,g.xyz);pass.setIndexBuffer(g.indices,g.fmt);pass.drawIndexed(count,1,first);
  }
 }
 // The far cascade writes depth only. Keep the original positions, triangle
 // winding and light shader. A small shared column-major index pattern lets
 // all regular bands use baseVertex. Outer rings use stable spatial bins.
 const s3cache=landQuery29.get('compute')==='1'&&[16,32,64].includes(Number(s3Tiles??landQuery29.get('s3Tiles')))?buildS3():null;
 function buildS3(){
  const band=8,step=8,cell=256,width=dem.width;
  const tables=new Map(),interleave=new Uint16Array(128);
  for(let i=0;i<128;i++)for(let j=0;j<7;j++)interleave[i]|=((i>>j)&1)<<(j*2);
  const offsets=new Uint32Array(128*128),ends=new Uint32Array(offsets.length);
  let deviceBytes=0,cpuBytes=0;
  function indexBuffer(a){
   deviceBytes+=(a.byteLength+3)&~3;
   return upload('S3 static depth bins',a,B.INDEX);
  }
  function table(rows){
   if(tables.has(rows))return tables.get(rows);
   const p=new Uint16Array(6*rows*(width-1));
   let n=0;
   for(let x=0;x<width-1;x++)for(let z=0;z<rows;z++){
    const a=x+z*width,b=a+width;
    p[n++]=a;p[n++]=b;p[n++]=a+1;p[n++]=b;p[n++]=b+1;p[n++]=a+1;
   }
   const ib=indexBuffer(p);
   tables.set(rows,ib);return ib;
  }
  function regular(a,n){
   if((band+1)*width>65536||n%width||a.length!==6*(width-1)*(n/width-1))return false;
   for(let j=0,i=0;j<a.length;j+=6,i++){
    const v=i+Math.floor(i/(width-1)),b=v+width;
    if(a[j]!==v||a[j+1]!==b||a[j+2]!==v+1||a[j+3]!==b||a[j+4]!==b+1||a[j+5]!==v+1)return false;
   }
   return true;
  }
  const parts=[];
  for(const g of geometries){
   if(g.part)continue;
   const geo=g.m.geometry,a=geo.index.array,p=geo.attributes.position.array;
   const grid=regular(a,p.length/3);
   let bins=0,sorted,ib,tail;
   if(grid){
    const rows=p.length/(3*width)-1;
    bins=Math.ceil((width-1)/step)*Math.ceil(rows/band);
    ib=table(band);tail=rows%band?table(rows%band):ib;
   }else{
    // Assignment by first vertex is only for locality. Bounds below always
    // include all three vertices, including long seam triangles.
    const key=j=>{
     const v=3*a[j];
     const x=Math.max(0,Math.min(127,Math.floor(p[v]/cell)+64));
     const z=Math.max(0,Math.min(127,Math.floor(p[v+2]/cell)+64));
     return interleave[x]|(interleave[z]<<1);
    };
    offsets.fill(0);
    for(let j=0;j<a.length;j+=3)offsets[key(j)]+=3;
    for(let j=0,k=0;j<offsets.length;j++){
     const count=offsets[j];
     offsets[j]=k;if(count)ends[bins++]=k+=count;
    }
    sorted=p.length/3<=65536?new Uint16Array(a.length):new Uint32Array(a.length);
    for(let j=0;j<a.length;j+=3){
     const id=key(j),k=offsets[id];offsets[id]=k+3;
     sorted[k]=a[j];sorted[k+1]=a[j+1];sorted[k+2]=a[j+2];
    }
    ib=tail=indexBuffer(sorted);
   }
   const base=2**Math.ceil(Math.log2(bins)),bounds=new Float32Array(base*12),runs=new Uint32Array(bins*3);
   cpuBytes+=bounds.byteLength+runs.byteLength;
   if(grid){
    const rows=p.length/(3*width)-1;
    let i=0;
    for(let z=0;z<rows;z+=band){
     const h=Math.min(rows-z,band);
     for(let x=0;x<width-1;x+=step,i++){
      const r=Math.min(x+step,width-1);
      let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
      for(let j=z;j<=z+h;j++)for(let k=3*(j*width+x),end=3*(j*width+r);k<=end;k+=3){
       x0=Math.min(x0,p[k]);x1=Math.max(x1,p[k]);
       y0=Math.min(y0,p[k+1]);y1=Math.max(y1,p[k+1]);
       z0=Math.min(z0,p[k+2]);z1=Math.max(z1,p[k+2]);
      }
      const t=(base+i)*6;
      bounds[t]=x0;bounds[t+1]=y0;bounds[t+2]=z0;bounds[t+3]=x1;bounds[t+4]=y1;bounds[t+5]=z1;
      runs[i*3]=x*6*h;runs[i*3+1]=r*6*h;runs[i*3+2]=z*width;
     }
    }
   }else{
    for(let i=0,k=0;i<bins;i++){
     let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
     runs[i*3]=k;runs[i*3+1]=ends[i];
     for(;k<ends[i];k++){
      const v=3*sorted[k];
      x0=Math.min(x0,p[v]);x1=Math.max(x1,p[v]);
      y0=Math.min(y0,p[v+1]);y1=Math.max(y1,p[v+1]);
      z0=Math.min(z0,p[v+2]);z1=Math.max(z1,p[v+2]);
     }
     const t=(base+i)*6;
     bounds[t]=x0;bounds[t+1]=y0;bounds[t+2]=z0;bounds[t+3]=x1;bounds[t+4]=y1;bounds[t+5]=z1;
    }
   }
   for(let i=base+bins;i<2*base;i++){
    bounds.fill(Infinity,i*6,i*6+3);bounds.fill(-Infinity,i*6+3,i*6+6);
   }
   for(let i=6*(base-1);i>0;i-=6){
    for(let j=0;j<3;j++)bounds[i+j]=Math.min(bounds[2*i+j],bounds[2*i+j+6]);
    for(let j=3;j<6;j++)bounds[i+j]=Math.max(bounds[2*i+j],bounds[2*i+j+6]);
   }
   const last=grid?Math.floor((p.length/(3*width)-1)/band)*band*width:Infinity;
   parts.push({g,bounds,base,runs,ib,tail,last,format:grid||sorted.BYTES_PER_ELEMENT===2?'uint16':'uint32'});
  }
  stats.s3Terrain={deviceBytes,cpuBytes};
  return {parts,m:new T3.Matrix4(),f:new T3.Frustum(),deviceBytes,cpuBytes};
 }
 function shadowTile3(pass,view,block,x,y,w,h,size,first){
  const s=s3cache;
  const full=s.f.setFromProjectionMatrix(s.m.fromArray(block),T3.WebGPUCoordinateSystem??2001,false);
  const guard=.0002; // ~1.3 m outward slack at the S3 radius
  const minX=2*x/size-1-guard,maxX=2*(x+w)/size-1+guard;
  const minY=1-2*(y+h)/size-guard,maxY=1-2*y/size+guard;
  const m=block;
  let calls=0,triangles=0,original=0,meshes=0;
  if(!landSets.has(view))landSets.set(view,d.createBindGroup({layout:landDepth.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:view}}]}));
  pass.setPipeline(landDepth);pass.setBindGroup(0,landSets.get(view));
  let start=0,end=0,vertex=0,part,b,base,runs,bound;
  function flush(){
   if(end<=start)return;
   const buf=vertex===part.last?part.tail:part.ib;
   if(!bound){pass.setVertexBuffer(0,part.g.xyz);meshes++}
   if(bound!==buf){pass.setIndexBuffer(buf,part.format);bound=buf}
   pass.drawIndexed(end-start,1,start,vertex);
   triangles+=(end-start)/3;calls++;start=end;
  }
  function walk(i){
   const n=i*6;
   if(b[n]===Infinity)return;
   const a=b[n],c=b[n+1],e=b[n+2],A=b[n+3],C=b[n+4],E=b[n+5];
   for(let t=0;t<3;t++){
    const u=m[t],v=m[t+4],z=m[t+8],d=m[t+12];
    if(u*(u<0?a:A)+v*(v<0?c:C)+z*(z<0?e:E)+d<(t===0?minX:t===1?minY:-guard)||
       u*(u<0?A:a)+v*(v<0?C:c)+z*(z<0?E:e)+d>(t===0?maxX:t===1?maxY:1+guard))return;
   }
   if(i<base){walk(2*i);walk(2*i+1);return}
   const j=3*(i-base);
   if(end!==runs[j]||vertex!==runs[j+2]){flush();start=runs[j];vertex=runs[j+2]}
   end=runs[j+1];
  }
  for(part of s.parts){
   if(!full.intersectsSphere(part.g.m.geometry.boundingSphere))continue;
   original+=part.g.count/3;
   b=part.bounds;base=part.base;runs=part.runs;bound=null;
   start=end=vertex=0;walk(1);flush();
  }
  return {calls,triangles,original,meshes,deviceBytes:s.deviceBytes,cpuBytes:s.cpuBytes};
 }
 return {prepareField,shadow,shadowTile3,s11Fields:{prefix:shader.slice(0,shader.indexOf('struct Pixel')),images,sampler,repeat,demData,constants,get clearTex(){return clearTex}},update,draw,stats,info:stats,get greenMaps(){return greenMaps;},destroy(){dead119=true;for(const r of resources)r.destroy()}};
}
