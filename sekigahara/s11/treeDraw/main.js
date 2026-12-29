// a3ed50f. This module owns the camera material block and four small indexed quads.
// treeBuffer + compacted IDs belong to selection; the four near meshes, leaf/grain and
// both impostor atlases are the very same GPU objects used by the WebGPU baker.
export function createNoiseS11(d,U){
 const {width,height,depth,data}=U.uNoise.value.image;
 if(!(data instanceof Uint8Array)||data.byteLength!==4*width*height*depth||depth!==64)
  throw Error('S11 noise format or dimensions changed');
 const size=[width,height,depth];
 const texture=d.createTexture({label:'S11 shared 3D wind',size,dimension:'3d',format:'rgba8unorm',
  usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
 d.queue.writeTexture({texture},data,{bytesPerRow:width*4,rowsPerImage:height},size);
 return texture;
}
export async function createTreeDraw(d,ctx,treeBuffer,atlas){
 const {W,U,formats,noise,view,zView}=ctx;
 const leafClass=!!ctx.leafClass;
 if(leafClass&&formats[1]!=='rgba16float')throw Error('S11 leaf class needs float G1 and leaf-light.py');
 const res=await fetch(new URL('./trees.wgsl',import.meta.url));
 if(!res.ok)throw Error('S11 missing treeDraw/trees.wgsl');
 const code45=await res.text();
 const module=d.createShaderModule({label:'S11 tree materials',code:ctx.optic45?ctx.optic45.trees(code45):code45});
 for(const m of (await module.getCompilationInfo()).messages)
  if(m.type==='error')throw Error('S11 tree material line '+m.lineNum+' '+m.message);
 const B=GPUBufferUsage,V=GPUShaderStage.VERTEX,F=GPUShaderStage.FRAGMENT;
 const stats={frameBytes:80,deviceBytes:0,initBytes:0,leafClass,meshIndices:[],sharedNearMeshes:4,
  boardDepth:'per-fragment reversed',motion:'stock emit(w,w)',pipelines:4,mainBinds:0,shadowBinds:0};
 const owned=[];
 function upload(label,x,usage){
  const size=(x.byteLength+3)&~3;
  const buf=d.createBuffer({label,size,usage,mappedAtCreation:true});
  new x.constructor(buf.getMappedRange(),0,x.length).set(x);
  buf.unmap();owned.push(buf);stats.deviceBytes+=size;stats.initBytes+=x.byteLength;
  return buf;
 }
 const meshes=[];
 for(let k=0;k<4;k++){
  const real=W.treeMesh.find(t=>t.k===k&&t.l===0).m.geometry;
  const quad=W.treeMesh.find(t=>t.k===k&&t.l===1).m.geometry;
  const pos=quad.attributes.position,ix=quad.index?.array;
  if(real.index?.count!==atlas.geos[k].count||pos.itemSize!==3||!(pos.array instanceof Float32Array)
   ||pos.isInterleavedBufferAttribute||!(ix instanceof Uint16Array||ix instanceof Uint32Array))
   throw Error('S11 tree material requires original indexed trees and boards');
  meshes.push(atlas.geos[k],{vertex:upload('S11 board '+k,pos.array,B.VERTEX),
   index:upload('S11 board indices '+k,ix,B.INDEX),format:ix instanceof Uint16Array?'uint16':'uint32',count:ix.length});
  stats.meshIndices.push(real.index.count,ix.length);
 }
 const data=new Float32Array(36);
 atlas.imp.forEach((v,k)=>v.toArray(data,20+4*k));
 const env=upload('S11 tree material frame',data,B.UNIFORM|B.COPY_DST);
 const entries=[
  {visibility:V|F,buffer:{}},{visibility:V|F,buffer:{}},{visibility:V,buffer:{type:'read-only-storage'}},
  {visibility:V,texture:{viewDimension:'3d'}},{visibility:V|F,sampler:{}},
  {visibility:F,texture:{}},{visibility:F,sampler:{}},{visibility:F,texture:{}},
  {visibility:F,texture:{}},{visibility:F,texture:{}},{visibility:F,sampler:{}},{visibility:F,sampler:{}},
 ].map((e,binding)=>({...e,binding}));
 const bgLayout=d.createBindGroupLayout({entries});
 const layout=d.createPipelineLayout({bindGroupLayouts:[bgLayout]});
 const linear={minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'};
 const bindings=[{buffer:env},{buffer:treeBuffer},noise.createView(),
  d.createSampler({...linear,addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat'}),
  atlas.leaf.createView(),atlas.leafSampler,atlas.grain.createView(),atlas.a.createView(),atlas.b.createView(),
  d.createSampler(linear),atlas.grainSampler];
 const groups=(ctx.mid?[view,zView,...ctx.mid.extra.map(v=>v.view)]:[view,zView]).map(buffer=>d.createBindGroup({layout:bgLayout,
  entries:[{buffer},...bindings].map((resource,binding)=>({binding,resource}))}));
 const instance={arrayStride:4,stepMode:'instance',attributes:[{shaderLocation:4,format:'uint32',offset:0}]};
 const attrs=['float32x3','float32x3','float32x2','float32x4'].map((format,shaderLocation)=>
  ({format,shaderLocation,offset:[0,12,24,32][shaderLocation]}));
 const pipelines=await Promise.all([0,1,2,3].map(which=>{
  const board=which&1,shadow=which>>1,kind=board?'board':'near';
  const stream=board?{arrayStride:12,attributes:[attrs[0]]}:{arrayStride:48,attributes:attrs};
  return d.createRenderPipelineAsync({label:'S11 '+kind+(shadow?' shadow':' MRT'),layout,
   vertex:{module,entryPoint:kind+'VS',buffers:[stream,instance],constants:{shadow}},
   fragment:{module,entryPoint:kind+(shadow?'Z':'FS'),targets:shadow?[]:formats.map(format=>({format}))},
   primitive:{topology:'triangle-list',cullMode:'none'},
   depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:shadow?'less-equal':'greater-equal'}});
 }));
 const uniforms=W.treeMesh[0].m.material.uniforms;
 function update(cam,frame){
  const p=cam.projectionMatrix.elements,m=cam.matrixWorldInverse.elements;
  U.uWind.value.toArray(data,0);
  data[2]=U.uTime.value;data[3]=frame.treeLodD??uniforms.uLodD.value;
  U.uSunDir.value.toArray(data,4);data[7]=leafClass?2.82:.82;
  uniforms.uVeil.value.toArray(data,8);
  data[12]=p[10];data[13]=p[14];data[14]=p[11];data[15]=p[15];
  data[16]=m[2];data[17]=m[6];data[18]=m[10];data[19]=m[14];
  d.queue.writeBuffer(env,0,data,0,20);
  stats.time=data[2];stats.lodStart=data[3];stats.mainBinds=0;stats.shadowBinds=0;
 }
 function bind(pass,bin,shadow){
  const g=meshes[bin],phase=shadow?1:0;
  pass.setPipeline(pipelines[phase*2+(bin&1)]);pass.setBindGroup(0,groups[+shadow]);
  pass.setVertexBuffer(0,g.vertex);pass.setIndexBuffer(g.index,g.format);
  if(shadow)stats.shadowBinds++;else stats.mainBinds++;
 }
 return {bind,update,stats,destroy(){for(const b of owned)b.destroy()}};
}
