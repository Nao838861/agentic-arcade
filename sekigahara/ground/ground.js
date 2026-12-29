// Geometry, atlases and fields from the running 9512715 YP/ZP world.
// This is a separate G-buffer pass implementation. It does not call WebGL.
const shader = /* wgsl */ `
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
fn works(p:vec2f)->vec2f {
 let e=p-s.mz.xy;if(s.mw.w<.5 || dot(e,e)>14400.){return vec2f(0);}
 let a=dot(e,vec2f(-s.mz.w,s.mz.z));
 var k=dot(e,s.mz.zw)+a*a/s.mw.y;
 if(abs(a)>s.mw.x+9. || k< -4. || k>10.){return vec2f(0);}
 let g=(a-5.4)/s.mw.z;
 let m=smoothstep(2.6,4.4,abs(g-floor(g+.5))*s.mw.z)*(1.-smoothstep(s.mw.x+2.,s.mw.x+8.,abs(a)));
 let c=2.*a/s.mw.y;k=k/sqrt(1.+c*c)+.16*sin(a*.83)+.10*sin(a*2.1+1.);
 let q=(k-vec3f(.1,3.5,6.1))/vec3f(1.7,1.75,1.2);
 let u=max(vec3f(0),1.-q*q);
 return m*vec2f(.62*u.x*u.x-1.10*u.y*sqrt(u.y)+.22*u.z*u.z,smoothstep(-1.9,-.6,k)*(1.-smoothstep(5.8,7.2,k)));
}
// The shared pose source follows WebGL flipY. Color and material maps are north-first.
fn reliefUV(uv:vec2f)->vec2f {return select(uv,vec2f(uv.x,1.-uv.y),s.weather.w>.5);}
fn levee(uv:vec2f)->f32 {
 let v=abs(textureSampleLevel(leveeMap,clampTex,reliefUV(uv),0.).rgb*16.-8.);
 return min(v.r,min(v.g,v.b));
}
fn water(uv:vec2f)->f32 {return textureSampleLevel(waterMap,clampTex,reliefUV(uv),0.).r*24.-12.;}
struct Pixel {
 @builtin(position) pos:vec4f,@location(0) world:vec3f,@location(1) n:vec3f,
 @location(2) now:vec4f,@location(3) prev:vec4f,@location(4) @interpolate(flat) part:u32,
}
@vertex fn vert(@location(0) pos:vec3f,@location(1) normal:vec3f,@builtin(instance_index) part:u32)->Pixel{
 var v:Pixel;v.part=part;v.world=pos;v.n=normal;
 if(part>0u){
  let grid=select(s.grid1,s.grid2,part==2u);
  let p=pos.xz*grid.z+grid.xy;let uv=surfaceUV(p);
  let radius=max(abs(pos.x),abs(pos.z))*grid.z;
  let relief=.34*(1.-smoothstep(.35,1.25,levee(uv)))-1.15*(1.-smoothstep(-1.2,1.6,water(uv)))+works(p).x;
  v.world=vec3f(p.x,dem(p)+relief*(1.-smoothstep(grid.w*.80,grid.w*.96,radius)),p.y);
  let ds=vec2f(s.demInfo.z/(s.demInfo.x-1.),0.);
  v.n=normalize(vec3f(dem(p-ds)-dem(p+ds),2.*ds.x,dem(p-ds.yx)-dem(p+ds.yx)));
 }
 let w=vec4f(v.world,1.);v.pos=frame.clip*w;
 if(frame.screen.z==0.){v.pos.z=(v.pos.z+v.pos.w)*.5;}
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
 base=mix(base,vec3f(.150,.138,.058)*(.78+.5*fbm(p/23.))*mix(vec3f(1),vec3f(.62,.78,.62),smoothstep(.45,.7,fbm(p/61.+9.))),gd);
 if(gd>0.){base=mix(base,vec3f(.235,.185,.115)*(.8+.4*fbm(p/6.)),.85*clear.y);}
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
 let plot=mat2x2f(ca,-sa,sa,ca)*p+bend*.11;
 let row=cos(plot.y*10.47)*(1.-smoothstep(.10,.34,max(fp*2.,fwidth(plot.y))));
 let along=abs(dot(normalize(eye.xz+.0001),vec2f(ca,-sa)));
 alb*=mix(1.,mix(.8,1.2,along*along),fld*smoothstep(.2,.6,length(eye.xz)));
 var paddy=fld*(1.-smoothstep(.030,.055,abs(mask.r-.5325)))*smoothstep(1.2,2.2,ld);
 let sf=mix(mix(mix(fine.g,fine.b,.35),fine.b,wood),fine.r,fld);
 var hgt=fld*(row*.018+(broad.r-.5)*.05)+((sf-.5)*.055+(broad.g-.5)*.05+(micro.g-.5)*.016)*nearness;
 alb*=mix(1.,max(.22,1.+(sf-.5)*1.5+(broad.b-.5)*.7+(micro.r-.5)*.55+row*.12*fld),nearness);
 alb+=vec3f(.05,.034,.012)*fld*nearness*smoothstep(.5,.75,micro.r);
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
  const b=bottom?await decode(bottom):null;
  const w=a.naturalWidth||a.width,h=a.naturalHeight||a.height;
  if(!w||!h||(b&&(b.naturalWidth||b.width)!==w))throw Error('951 atlas dimensions '+label);
  const t=texture(label,w,h+(b?.naturalHeight||b?.height||0),format);
  q.copyExternalImageToTexture({source:a,flipY},{texture:t},[w,h]);
  if(b)q.copyExternalImageToTexture({source:b},{texture:t,origin:[0,h]},[w,b.naturalHeight||b.height]);
  mip(t);return t;
 }
 const code=d.createShaderModule({label:'951 DEM & near relief',code:optic45?optic45.ground(shader):shader});
 const pipe=await d.createRenderPipelineAsync({label:'951 terrain MRT',layout:'auto',
  vertex:{module:code,entryPoint:'vert',buffers:[0,1].map(shaderLocation=>({arrayStride:12,attributes:[{shaderLocation,offset:0,format:'float32x3'}]}))},
  fragment:{module:code,entryPoint:'frag',targets:(optic45?.formats??['rgba8unorm','rgba16float','rgba16float']).map(format=>({format}))},
  primitive:{cullMode:'back',frontFace:'ccw'},depthStencil:{format:'depth32float',depthCompare:'greater-equal',depthWriteEnabled:true}});
 const outer=window.OUTER;
 const shared=stats.sharedPoseMaps=!!(groundData?.levee&&groundData?.water&&groundData?.demBuf);
 const images=[
  await atlas('951 map',window.GROUND_JPG,outer.jpg,'rgba8unorm-srgb'),
  await atlas('951 mask',window.GROUND_MASK,outer.mask),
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
  bg=d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:bindings.map((resource,binding)=>({binding,resource}))});
 }
 // Static DEM shadow caster only. Positions are uploaded verbatim and the
 // depth-only vertex program multiplies them by a single orthographic matrix.
 // Keep one contiguous index range per draw without touching the WebGL mesh.
 const landQuery29=new URLSearchParams(globalThis.location?.search||'');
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
  const r=axes29[i+4]+Math.abs(x)+Math.abs(y)+Math.abs(z);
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
   box.min.set(boxes[n]-1,boxes[n+1]-1,boxes[n+2]-1);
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
  },first:0};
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
 const geometries=list.map(m=>{
  const part=m.material.uniforms.uPart.value,g=m.geometry;
  const xyz=upload('951 land positions',g.attributes.position.array,B.VERTEX);
  const normals=part===0?upload('951 land normals',g.attributes.normal.array,B.VERTEX):xyz;
  const span=(trim29&&!part)||eye38?buildSpan29(g,part):null;
  const band=bandStats&&span&&part?makeBand(g,part):null;
  const indices=upload('951 land indices',g.index.array,B.INDEX,band);
  const fmt=g.index.array instanceof Uint16Array?'uint16':'uint32';
  stats.geometry.push([part,g.attributes.position.count,g.index.count/3]);
  if(!part&&!g.boundingSphere)g.computeBoundingSphere();
  return {m,part,xyz,normals,indices,fmt,count:g.index.count,visible:true,span,band,first38:0,amount38:g.index.count};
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
 let fort=length(base+step*4.-s.mz.xy)<124.;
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
 function draw(pass){
  pass.setPipeline(pipe);pass.setBindGroup(0,bg);
  stats.calls=stats.triangles=0;
  for(const g of geometries){
   if(!g.visible||!g.amount38||field&&stats.fieldGrid.active&&g.part===2)continue;
   pass.setVertexBuffer(0,g.xyz);pass.setVertexBuffer(1,g.normals);pass.setIndexBuffer(g.indices,g.fmt);
   if(g.band){
    const {runs,used}=g.band;
    for(let i=0;i<used;i+=2)pass.drawIndexed(runs[i+1],1,runs[i],0,g.part);
    stats.calls+=used/2;
   }else {pass.drawIndexed(g.amount38,1,g.first38,0,g.part);stats.calls++}
   stats.triangles+=g.amount38/3;
  }
  // Direct triangles exclude the GPU-generated fine-grid commands.
  if(field&&stats.fieldGrid.active){field.draw(pass);stats.calls+=3;}
 }
 const landModule=d.createShaderModule({label:'CSM DEM',code:'@group(0) @binding(0) var<uniform> sunVP:mat4x4f; @vertex fn landShadow(@location(0) p:vec3f)->@builtin(position) vec4f{return sunVP*vec4f(p,1.);}'});
 const landDepth=await d.createRenderPipelineAsync({label:'CSM ground',layout:'auto',
  vertex:{module:landModule,entryPoint:'landShadow',buffers:[{arrayStride:12,attributes:[{offset:0,shaderLocation:0,format:'float32x3'}]}]},
  depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'less'}});
 // Opt-in S0..2 depth-only clipping. LandSpan already limits DEM rows.
 // The first sun axis has no Y component. Over a fixed row interval the two
 // horizontal clip planes therefore bound a conservative interval of columns.
 const rect60=trim29&&(landQuery29.get('landRect60')??'1')==='1'?makeRect60():null;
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
    pass.setVertexBuffer(0,g.xyz);pass.setIndexBuffer(ib,'uint16');
    for(let i=0;i<issued;i+=3)pass.drawIndexed(pageData[i],1,pageData[i+1],pageData[i+2]);
   }
   return true;
  }
  return {g,draw};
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
 return {prepareField,shadow,shadowTile3,s11Fields:{prefix:shader.slice(0,shader.indexOf('struct Pixel')),images,sampler,repeat,demData,constants,get clearTex(){return clearTex}},update,draw,stats,info:stats,get greenMaps(){return greenMaps;},destroy(){for(const r of resources)r.destroy()}};
}
