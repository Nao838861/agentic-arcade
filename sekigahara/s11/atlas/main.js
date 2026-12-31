// S11. One-time atlas construction on the device which will draw the trees.
// The source is the actual a3ed50f near mesh, leaf canvas and bark image.
// A and B use bottom-up atlas rows, the same numeric UVs as the GL sampler.
const tw=144, th=208, azCount=16, elevations=[.04,.51,.98,1.45], pack=4, ss=4;
const bakeWGSL=/* wgsl */`
struct Face {
 right:vec4f, up:vec4f, toward:vec4f,
}
@group(0) @binding(0) var<storage,read> cameras:array<Face>;
@group(0) @binding(1) var leaves:texture_2d<f32>;
@group(0) @binding(2) var bark:texture_2d<f32>;
@group(0) @binding(3) var leafSampler:sampler;
@group(0) @binding(4) var barkSampler:sampler;
struct V {
 @builtin(position) clip:vec4f,
 @location(0) n:vec3f, @location(1) uv:vec2f,
 @location(2) aoDepth:vec2f, @location(3) @interpolate(flat) leaf:f32
}
@vertex fn vs(@location(0) p:vec3f,@location(1) n:vec3f,@location(2) uv:vec2f,@location(3) ak:vec4f,
              @builtin(instance_index) face:u32)->V {
 return bakeVertex(p,n,uv,ak,face);
}
@vertex fn packed121(@location(0) p:vec3f,@location(1) nl:vec4f,@location(2) uv:vec2f,
                     @location(3) extra:vec3f,@builtin(instance_index) face:u32)->V {
 return bakeVertex(p,nl.xyz,uv,vec4f(nl.w,extra),face);
}
fn bakeVertex(p:vec3f,n:vec3f,uv:vec2f,ak:vec4f,face:u32)->V {
 let cam=cameras[face];
 let v=p-vec3f(0.,cam.up.w,0.);
 let z=dot(cam.toward.xyz,v);
 let tile=f32(face%4u);
 // The stock uImp extents enclose the whole tree, including its roots.
 let x=(dot(cam.right.xyz,v)+2.*tile+1.)*.25-1.;
 var o:V;
 o.clip=vec4f(x,-dot(cam.up.xyz,v),(30.+z)/59.9,1.);
 o.n=n; o.uv=uv; o.aoDepth=vec2f(ak.z,z/cam.toward.w); o.leaf=ak.x;
 return o;
}
struct Out { @location(0) a:vec4f, @location(1) b:vec4f }
@fragment fn fs(v:V)->Out {
 var n=normalize(v.n);
 var intensity=1.;
 var tone=.5;
 var leaf=0.;
 let gx=dpdx(v.uv);let gy=dpdy(v.uv);
 if(v.leaf>.5) {
   let t=textureSampleGrad(leaves,leafSampler,v.uv,gx,gy);
   if(t.a<.40){discard;}
   let q=t.rgb/max(t.a,.2);
   intensity=(.30+1.10*q.r)*v.aoDepth.x;
   leaf=1.;tone=q.g;
   n=normalize(n+vec3f(q.g-.5,(q.g+q.b-1.)*.35,q.b-.5)*1.25);
 } else {
   let r=vec2f(3.,.22);
   intensity=(.25+1.15*textureSampleGrad(bark,barkSampler,v.uv*r,gx*r,gy*r).g+.45*.5)*v.aoDepth.x;
 }
 return Out(vec4f(intensity*.6,leaf,tone,1.),vec4f(n*.5+.5,clamp(.5+.5*v.aoDepth.y,0.,1.)));
}
`;
const filterWGSL=/* wgsl */`
@group(0) @binding(0) var src:texture_2d<f32>;
@group(0) @binding(1) var linearSampler:sampler;
@group(0) @binding(2) var srcB:texture_2d<f32>;
struct V { @builtin(position) pos:vec4f, @location(0) uv:vec2f }
@vertex fn vs(@builtin(vertex_index) id:u32)->V {
 let uv=vec2f(f32((id<<1u)&2u),f32(id&2u));
 return V(vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.),uv);
}
@fragment fn mip(v:V)->@location(0) vec4f {
 return textureSampleLevel(src,linearSampler,v.uv,0.);
}
// Four bilinear samples are four first-stage 2x2 boxes from the same
// 4x4 footprint. Quantize the intermediate 8-bit mip before averaging.
fn box(t:texture_2d<f32>,uv:vec2f,dt:vec2f)->vec4f {
 let du=dt*vec2f(1.,-1.);
 return (round(textureSampleLevel(t,linearSampler,uv-dt,0.)*255.)+
         round(textureSampleLevel(t,linearSampler,uv-du,0.)*255.)+
         round(textureSampleLevel(t,linearSampler,uv+du,0.)*255.)+
         round(textureSampleLevel(t,linearSampler,uv+dt,0.)*255.))*(.25/255.);
}
struct Out { @location(0) a:vec4f, @location(1) b:vec4f }
@fragment fn resolve(v:V)->Out {
 let dt=1./vec2f(textureDimensions(src,0));
 let uv=v.pos.xy*4.*dt;
 return Out(box(src,uv,dt),box(srcB,uv,dt));
}
`;

function cameraData(imp){
 const out=new Float32Array(256*12);
 let b=0;
 for(const i of imp){
  if(!(i.x>0 && i.y>0 && i.w>0))throw Error('S11 invalid tree atlas bounds');
  for(const el of elevations)for(let a=0;a<azCount;++a){
   const y=a/azCount*6.283185,c=Math.cos(y),s=Math.sin(y),ce=Math.cos(el),se=Math.sin(el);
   out.set([c/i.x,0,-s/i.x,0,-s*se/i.y,ce/i.y,-c*se/i.y,i.z,s*ce,se,c*ce,i.w],b);b+=12;
  }
 }
 return out;
}
export async function bakeTrees(d,{W,qa=false}){
 const begin=performance.now();
 // Desktop WebGPU only. Disable with atlasCache129=0.
 const pc129=()=>{
  const n=globalThis.navigator,g=globalThis.__g;
  return !!(g?.eng?.r?.adapter93&&!g.mobileProbe&&g.world===W&&!qa&&
   !n.userAgentData?.mobile&&!/iPhone|iPad|iPod|Mobile|Android/i.test(n.userAgent)&&
   !(n.maxTouchPoints>1&&/Mac/.test(n.platform+n.userAgent))&&
   (!globalThis.matchMedia?.('(pointer:coarse)').matches||/Win32|Win64|Windows NT/i.test(n.platform+n.userAgent)));
 };
 const use129=(new URLSearchParams(globalThis.location?.search).get('atlasCache129')??'1')==='1'&&pc129();
 const cacheModule130=use129?import('./cache129.js?v=130').catch(()=>null):null;
 const mesh=(k,l)=>W.treeMesh.find(o=>o.k===k&&o.l===l)?.m;
 const tu=mesh(0,0)?.material.uniforms, imp=mesh(0,1)?.material.uniforms.uImp.value;
 if(!tu?.tLeaf.value||!tu?.tGrain.value||imp?.length!==4)throw Error('S11 tree assets not ready');
 const X=GPUTextureUsage,B=GPUBufferUsage,q=d.queue,format='rgba8unorm';
 const stats={faces:256,species:4,tile:[tw,th],ssaa:[ss,ss],size:[tw*16,th*16],hostBytes:0,uploadedImageTexelBytes:0,
              residentBytes:0,temporaryBytes:0,atlasBytes:0,triangles:[],readbackBytes:0,perFrameBytes:0,mipDraws:0,draws:0};
 const temp=[],owned=[];
 function hold(obj,bytes,scratch){
  (scratch?temp:owned).push(obj);
  stats[scratch?'temporaryBytes':'residentBytes']+=bytes;
  return obj;
 }
 function buffer(label,data,usage,scratch=false){
  const size=Math.ceil(data.byteLength/4)*4;
  const t=hold(d.createBuffer({label,size,usage,mappedAtCreation:true}),size,scratch);
  new data.constructor(t.getMappedRange(),0,data.length).set(data);t.unmap();stats.hostBytes+=data.byteLength;return t;
 }
 function texture(label,w,h,usage,mips=false,scratch=false,fmt=format){
  const mipLevelCount=mips?1+Math.floor(Math.log2(Math.max(w,h))):1;
  let bytes=0;
  for(let m=0;m<mipLevelCount;++m)bytes+=Math.max(1,w>>m)*Math.max(1,h>>m)*4;
  if(label.startsWith('S11 imp'))stats.atlasBytes+=bytes;
  return hold(d.createTexture({label,size:[w,h],format:fmt,usage,mipLevelCount}),bytes,scratch);
 }
 // A single layout for the atlas, close trees and shadows. Only normals
 // are rounded. The leaf bit has exact SNORM endpoints. Keep wind, branch
 // seeds and cutout UVs in f32. Reject incompatible future assets up front.
 const query121=new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search);
 const packed=stats.pack121=pc129()&&!globalThis.__mobileMaps&&query121.get('mobileCompute')!=='1'&&
   (query121.get('treePack121')??'1')==='1'&&query121.getAll('treePack121').length<=1&&[0,1,2,3].every(k=>{
    const a=mesh(k,0).geometry.attributes,n=a.normal.array,v=a.ak.array;
    for(let i=0;i<n.length;i++)if(!(Math.abs(n[i])<=1))return false;
    for(let i=0;i<v.length;i+=4)if(v[i]!==0&&v[i]!==1)return false;
    return true;
   });
 const layout121=packed?{arrayStride:40,
   attributes:['float32x3','snorm16x4','float32x2','float32x3'].map((format,shaderLocation)=>
     ({format,shaderLocation,offset:[0,12,20,28][shaderLocation]}))}:null;
 function geo(k){
  const g=mesh(k,0).geometry,a=g.attributes;
  const n=a.position.count,v=new Float32Array((packed?10:12)*n);
  for(const [attr,size,offset] of [[a.position,3,0],[a.normal,3,3],[a.uv,2,6],[a.ak,4,8]]){
   if(attr.count!==n||attr.itemSize!==size||!(attr.array instanceof Float32Array)||attr.isInterleavedBufferAttribute)throw Error('S11 geometry changed');
   if(!packed)for(let i=0;i<n;++i)for(let j=0;j<size;++j)v[12*i+offset+j]=attr.array[i*size+j];
  }
  if(packed){
   const sn=new Int16Array(v.buffer),p=a.position.array,nr=a.normal.array,uv=a.uv.array,ak=a.ak.array;
   for(let i=0;i<n;i++){
    const t=i*10,b=i*20+6;
    for(let j=0;j<3;j++){
     v[t+j]=p[i*3+j];sn[b+j]=Math.round(nr[i*3+j]*32767);
     v[t+7+j]=ak[i*4+1+j];
    }
    sn[b+3]=ak[i*4]*32767;
    v[t+5]=uv[i*2];v[t+6]=uv[i*2+1];
   }
  }
  const indices=g.index?.array;
  if(!(indices instanceof Uint16Array||indices instanceof Uint32Array))throw Error('S11 indexed trees required');
  stats.triangles.push(indices.length/3);
  return {vertex:buffer('S11 tree vertices '+k,new Uint8Array(v.buffer),B.VERTEX),index:buffer('S11 tree indices '+k,indices,B.INDEX),
          format:indices instanceof Uint16Array?'uint16':'uint32',count:indices.length};
 }
 const linear={minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'};
 const sample=d.createSampler(linear);
 const materialSampler=(t,wrap)=>d.createSampler({...linear,addressModeU:wrap,addressModeV:wrap,maxAnisotropy:Math.max(1,Math.min(16,t.anisotropy||1))});
 const shader=d.createShaderModule({label:'S11 tree atlas',code:bakeWGSL});
 const filter=d.createShaderModule({label:'S11 tree filter',code:filterWGSL});
 const mrt=[{format},{format}];
 const targets=(entryPoint,targets)=>d.createRenderPipelineAsync({label:'S11 tree '+entryPoint,layout:'auto',
    vertex:{module:filter,entryPoint:'vs'},fragment:{module:filter,entryPoint,targets}});
 const [bake,resolve,mip]=await Promise.all([
   d.createRenderPipelineAsync({label:'S11 imp bake',layout:'auto',vertex:{module:shader,entryPoint:packed?'packed121':'vs',buffers:[layout121??{arrayStride:48,
      attributes:['float32x3','float32x3','float32x2','float32x4'].map((format,shaderLocation)=>({format,shaderLocation,offset:[0,12,24,32][shaderLocation]}))}]},
     fragment:{module:shader,entryPoint:'fs',targets:mrt},primitive:{cullMode:'none'},
     depthStencil:{format:'depth32float',depthCompare:'greater-equal',depthWriteEnabled:true}}),
   targets('resolve',mrt),targets('mip',[{format}])]);
 const enc=d.createCommandEncoder({label:'S11 one-time tree materials'});
 const bind=(pipeline,list)=>d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:list.map((resource,binding)=>({resource,binding}))});
 const clear=view=>({view,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]});
 function draw(pipe,bg,options,model,first=0){
  const p=enc.beginRenderPass(options);p.setPipeline(pipe);p.setBindGroup(0,bg);
  if(model){p.setVertexBuffer(0,model.vertex);p.setIndexBuffer(model.index,model.format);p.drawIndexed(model.count,pack,0,0,first);}
  else p.draw(3);
  p.end();stats.draws++;
 }
 function mipmaps(t){
  const level=baseMipLevel=>t.createView({baseMipLevel,mipLevelCount:1});
  let prev=level(0);
  for(let i=1;i<t.mipLevelCount;++i){
    const next=level(i);
    draw(mip,bind(mip,[prev,sample]),{colorAttachments:[clear(next)]});
    prev=next;stats.mipDraws++;
  }
 }
 const imageFlags=X.RENDER_ATTACHMENT|X.TEXTURE_BINDING|X.COPY_DST;
 function image(label,t){
   const source=t.image,w=source.naturalWidth||source.width,h=source.naturalHeight||source.height;
   const tex=texture(label,w,h,imageFlags,true);
   q.copyExternalImageToTexture({source,flipY:t.flipY},{texture:tex,premultipliedAlpha:t.premultiplyAlpha},[w,h]);
   stats.uploadedImageTexelBytes+=w*h*4;mipmaps(tex);return tex;
 }
 try{
  const geos=[0,1,2,3].map(geo),cameras=cameraData(imp),cam=buffer('S11 256 atlas cameras',cameras,B.STORAGE,true);
  const leaf=image('S11 leaf',tu.tLeaf.value),grain=image('S11 bark',tu.tGrain.value);
  const leafSampler=materialSampler(tu.tLeaf.value,'clamp-to-edge'),grainSampler=materialSampler(tu.tGrain.value,'repeat');
  const faces=bind(bake,[{buffer:cam},leaf.createView(),grain.createView(),leafSampler,grainSampler]);
  // Reuse only a four-face scratch strip. No 9216x13312 texture is allocated.
  const atlasTex=n=>texture('S11 imp '+n,tw*16,th*16,imageFlags|((qa||use129)?X.COPY_SRC:0),true);
  const a=atlasTex('A'),b=atlasTex('B'),width=tw*pack;
  let cache129;
  if(use129){
   try{
    const helper=await Promise.race([cacheModule130,new Promise(ok=>setTimeout(ok,350))]);
    if(helper)cache129=await helper.restore(d,[a,b],W,[bakeWGSL,filterWGSL,bakeTrees.toString(),packed?40:48],cameras,stats);
   }catch{stats.cache129={unavailable:true}}
  }
  if(cache129?.hits.size!==64){
  const hi=()=>texture('S11 4x strip',width*ss,th*ss,X.RENDER_ATTACHMENT|X.TEXTURE_BINDING,false,true).createView();
  const lo=()=>texture('S11 resolved strip',width,th,X.RENDER_ATTACHMENT|X.COPY_SRC,false,true);
  const [hiA,hiB,loA,loB]=[hi(),hi(),lo(),lo()];
  const z=texture('S11 bake depth',width*ss,th*ss,X.RENDER_ATTACHMENT,false,true,'depth32float');
  const renderPass={colorAttachments:[clear(hiA),clear(hiB)],depthStencilAttachment:{view:z.createView(),depthLoadOp:'clear',depthStoreOp:'discard',depthClearValue:0}};
  const reducePass={colorAttachments:[clear(loA.createView()),clear(loB.createView())]};
  const reduction=bind(resolve,[hiA,sample,hiB]);
  for(let first=0;first<256;first+=pack){
   if(cache129?.hits.has(first/pack))continue;
   draw(bake,faces,renderPass,geos[first>>6],first);draw(resolve,reduction,reducePass);
   const origin=[(first%16)*tw,(first>>4)*th];
   enc.copyTextureToTexture({texture:loA},{texture:a,origin},[width,th]);
   enc.copyTextureToTexture({texture:loB},{texture:b,origin},[width,th]);
  }
  }
  mipmaps(a);mipmaps(b);
  q.submit([enc.finish()]);
  stats.initSubmitMs=performance.now()-begin;stats.mips=a.mipLevelCount;
  try{cache129?.later()}catch{cache129?.stop()}
  return {a,b,imp,leaf,grain,leafSampler,grainSampler,geos,layout121,stats,destroy(){cache129?.stop();for(const r of owned)r.destroy()}};
 }catch(e){for(const r of owned)r.destroy();throw e;}
 finally{for(const r of temp)r.destroy()}
}

