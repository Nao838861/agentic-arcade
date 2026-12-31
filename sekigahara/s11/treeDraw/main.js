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
// Only S3 uses boards for all admitted chunks (out <= 1). Preserve species and ID order.
// The full light frustum is fixed until the back buffer is complete. The tile test is
// conservative even when a tree leans, moves in wind, or straddles a scissor edge.
export function treeTiles3(W,T3,env){
 const m=new T3.Matrix4(),fr=new T3.Frustum(),planes=new Float32Array(24);
 const raw=W.treeData,source=W.chunks,N=source.length,ids=new Uint32Array(W.treeCount);
 const chunks=new Float32Array(N*6),projected=new Float32Array(N*5);
 const offsets=new Uint32Array(5),ends=new Uint32Array(5),pad=new Float32Array(4);
 let groups=0,total=0,M;
 for(let k=0;k<4;k++){
  offsets[k]=groups;
  const j=20+4*k;
  // boardVS: orthogonal right/up at ±1, stretch, lean <= .13, wind <= .226 * scale.
  // Scale <= 1.7 * 1.12, vertical stretch <= 1.25. Cover root deviations at last cell.
  const diagonal=1.25*Math.hypot(env[j],env[j+1]),height=1.25*Math.abs(env[j+2]);
  pad[k]=1.91*(1.13*diagonal+.13*height+.24)+.2;
  for(const a of source){
   if(a.k!==k||a.out>1)continue;
   const j=groups++*6;
   chunks[j]=a.c.x;chunks[j+1]=a.c.y;chunks[j+2]=a.c.z;chunks[j+3]=a.r;
   chunks[j+4]=a.s;chunks[j+5]=a.s+a.n;
  }
 }
 offsets[4]=groups;
 const starts=new Uint32Array(5);
 function begin(block){
  M=block;total=0;
  fr.setFromProjectionMatrix(m.fromArray(block),2001,false);
  fr.planes.forEach(({normal,constant},i)=>{normal.toArray(planes,i*4);planes[i*4+3]=constant});
  let count=0;
  for(let k=0;k<4;k++){
   starts[k]=count;
   const slack=pad[k]+Math.abs(env[22+4*k])*1.25*1.91+(W.step||0)*1.42+.2;
   entries:for(let i=offsets[k]*6;i<offsets[k+1]*6;i+=6){
    const X=chunks[i],Y=chunks[i+1],Z=chunks[i+2],r=chunks[i+3];
    for(let j=0;j<24;j+=4){
     const side=Math.fround(Math.fround(planes[j]*X+planes[j+1]*Y+planes[j+2]*Z)+planes[j+3]);
     if(side< -r)continue entries;
    }
    const t=count++*5;
    projected[t]=M[0]*X+M[4]*Y+M[8]*Z+M[12];
    projected[t+1]=M[1]*X+M[5]*Y+M[9]*Z+M[13];
    projected[t+2]=(r+slack)*M[51];
    projected[t+3]=chunks[i+4];projected[t+4]=chunks[i+5];
    total+=chunks[i+5]-chunks[i+4];
   }
  }
  starts[4]=count;
  return total;
 }
 function select(x,y,w,h,size){
  const L=2*x/size-1,R=2*(x+w)/size-1,B=1-2*(y+h)/size,T=1-2*y/size;
  let n=0;
  for(let k=0;k<4;k++){
   ends[k]=n;
   const g=pad[k]*M[51],cy=env[22+4*k];
   for(let j=starts[k]*5;j<starts[k+1]*5;j+=5){
    const a=projected[j],b=projected[j+1],r=projected[j+2];
    if(a+r<L||a-r>R||b+r<B||b-r>T)continue;
    const s=projected[j+3]|0,e=projected[j+4]|0;
    if(a-r>=L&&a+r<=R&&b-r>=B&&b+r<=T){
     for(let i=s;i<e;i++)ids[n++]=i;
    }else{
     for(let i=s;i<e;i++){
      const t=i*8,X=raw[t],Y=raw[t+1]+cy*raw[t+3]*raw[t+5],Z=raw[t+2];
      const u=M[0]*X+M[4]*Y+M[8]*Z+M[12];
      if(u+g<L||u-g>R)continue;
      const v=M[1]*X+M[5]*Y+M[9]*Z+M[13];
      if(v+g<B||v-g>T)continue;
      ids[n++]=i;
     }
    }
   }
  }
  ends[4]=n;
  return n;
 }
 return {begin,select,ends,ids,groups,pad,bytes:[chunks,projected,offsets,ends,starts,pad,planes,ids].reduce((n,a)=>n+a.byteLength,0)};
}
// Experimental main-view impostor contour, only for S11's original four-vertex boards.
// Insets in 1/256 UV units, 4 species x 16 azimuths at elevation zero.
// Per face: lower left, lower right, upper left, upper right. See CPU bake/fit kit.
function taper76(ctx,source){
 const mode=ctx.options?.get('treeTaper');
 if(ctx.options?.get('compute')!=='1'||(mode!=='leaf'&&mode!=='mesh'))return null;
 const px=Number(ctx.options.get('treeTaperPx')??4);
 if(![0,4,8,12,16,24,32,48,64].includes(px))return null;
 const marker='let p=pos.xy;';
 if(source.split(marker).length!==2||!source.includes('fn boardVS('))return null;
 const table=new Float32Array(mode==='leaf'?[
  76,0,20,41,42,48,34,17,0,66,64,4,0,49,29,38,
  0,50,25,53,0,68,48,22,0,4,51,79,0,53,45,38,
  0,75,41,19,39,34,27,40,52,0,39,50,52,0,39,32,
  50,0,53,26,68,0,22,49,16,0,71,50,52,0,39,45,
  0,0,59,46,17,20,40,26,37,15,38,7,88,12,2,3,
  66,10,4,15,72,67,2,10,7,100,57,6,0,34,41,41,
  9,0,34,61,18,12,25,48,15,0,7,75,12,87,3,1,
  23,66,3,4,76,73,5,2,88,5,15,55,0,0,75,41,
  41,66,2,2,33,25,0,25,0,55,0,0,0,46,0,0,
  35,44,2,2,51,54,0,0,71,59,1,0,71,43,0,1,
  55,41,13,2,42,29,11,0,54,0,1,0,46,0,0,0,
  44,35,3,2,54,49,0,2,59,70,0,1,41,71,3,0,
  33,51,1,2,0,51,0,2,32,51,0,0,49,49,0,1,
  44,84,7,0,9,104,16,10,18,104,11,10,45,87,1,0,
  54,35,0,0,51,22,2,0,51,33,1,1,54,45,0,2,
  89,53,0,0,106,23,10,3,104,25,9,4,84,45,0,1,
 ]:[
  52,0,2,19,41,39,4,2,25,54,25,0,0,48,0,23,
  0,7,0,73,0,17,22,40,0,18,32,35,0,53,0,0,
  0,54,19,0,42,41,0,4,55,0,2,32,44,0,29,0,
  29,0,49,0,17,0,40,22,11,0,42,33,51,0,2,0,
  18,0,18,31,18,0,18,0,18,0,25,0,49,0,9,0,
  41,0,2,0,43,18,1,25,12,68,27,2,0,0,19,39,
  10,18,22,18,0,18,0,18,0,18,0,25,0,55,0,1,
  0,42,0,0,47,44,5,0,70,17,1,19,0,0,39,0,
  33,27,0,13,0,18,0,18,0,36,0,3,0,0,0,0,
  0,0,0,0,37,37,0,1,47,33,0,2,45,0,0,0,
  24,32,15,2,18,0,18,0,38,0,1,0,0,0,0,0,
  0,0,0,0,38,37,0,0,38,45,0,1,24,45,0,0,
  0,0,0,0,0,0,0,0,0,0,0,0,0,33,0,0,
  0,45,0,1,0,76,0,0,0,94,0,6,0,44,0,1,
  0,0,0,0,0,0,0,0,0,0,0,0,32,0,1,0,
  47,0,0,0,72,0,0,0,82,0,15,0,42,0,0,0,
 ]).map(v=>v/128); // convert UV inset to the [-1,+1] coordinates of boardVS
 if(table.length!==256)throw Error('S11 taper table');
 // Keep original Y. Lean, wind, current/previous clips and depth remain affine in X.
 // Use current raster size even when DRS classifies on a different lodView.
 const gate=px===0?'':' && diam*diam>='+String(px*px)+'.*dot(toEye,toEye)';
 const edits=`var p=pos.xy;
 if(!shadow){
  let toEye=f.eye.xyz-ctr;
  let diam=f.screen.y*f.eye.w*a.w*min(box.x,box.y*b.y);
  if(ei==0.${gate}){
   let v76=taperBounds76[u32(b.w)*16u+u32(ai)];
   let gap=select(v76.xy,v76.zw,p.y>0.);
   p.x=select(-1.+gap.x,1.-gap.y,p.x>0.);
  }
 }`;
 const code=source.replace(marker,edits)+'\n@group(0) @binding(12) var<uniform> taperBounds76:array<vec4f,64>;\n';
 return {code,table,mode,px};
}
export async function createTreeDraw(d,ctx,treeBuffer,atlas){
 const {W,U,formats,noise,view,zView}=ctx;
 const leafClass=!!ctx.leafClass;
 if(leafClass&&formats[1]!=='rgba16float')throw Error('S11 leaf class needs float G1 and leaf-light.py');
 const res=await fetch(new URL('./trees.wgsl?v=tree121',import.meta.url));
 if(!res.ok)throw Error('S11 missing treeDraw/trees.wgsl');
 const base76=await res.text(),taper=taper76(ctx,base76);
 const code45=taper?.code??base76;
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
 if(taper)entries.push({binding:12,visibility:V,buffer:{type:'uniform'}});
 const bgLayout=d.createBindGroupLayout({entries});
 const layout=d.createPipelineLayout({bindGroupLayouts:[bgLayout]});
 const linear={minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'};
 const bindings=[{buffer:env},{buffer:treeBuffer},noise.createView(),
  d.createSampler({...linear,addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat'}),
  atlas.leaf.createView(),atlas.leafSampler,atlas.grain.createView(),atlas.a.createView(),atlas.b.createView(),
  d.createSampler(linear),atlas.grainSampler];
 if(taper){
  bindings.push({buffer:upload('S11 main board contour',taper.table,B.UNIFORM)});
  stats.treeTaper={mode:taper.mode,minPx:taper.px,bytes:taper.table.byteLength};
 }
 const makeGroups=bindings=>(ctx.mid?[view,zView,...ctx.mid.extra.map(v=>v.view)]:[view,zView]).map(buffer=>d.createBindGroup({layout:bgLayout,
  entries:[{buffer},...bindings].map((resource,binding)=>({binding,resource}))}));
 let groups=makeGroups(bindings);
 const instance={arrayStride:4,stepMode:'instance',attributes:[{shaderLocation:4,format:'uint32',offset:0}]};
 const attrs=['float32x3','float32x3','float32x2','float32x4'].map((format,shaderLocation)=>
  ({format,shaderLocation,offset:[0,12,24,32][shaderLocation]}));
 const pipelines=await Promise.all([0,1,2,3].map(which=>{
  const board=which&1,shadow=which>>1,kind=board?'board':'near';
  const stream=board?{arrayStride:12,attributes:[attrs[0]]}:(atlas.layout121??{arrayStride:48,attributes:attrs});
  return d.createRenderPipelineAsync({label:'S11 '+kind+(shadow?' shadow':' MRT'),layout,
   vertex:{module,entryPoint:!board&&atlas.layout121?'packed121':kind+'VS',buffers:[stream,instance],constants:{shadow}},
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
 // Same S3 board pipeline and atlas. Freeze all 36 material floats for a build.
 // Ordinary S3 and tiled S3 are mutually exclusive within a submitted frame.
 let tile3,frozen3,group3,view3,frame3=-1,cursor3=0,page3=0;
 const pages3=[];
 function rebind(tree){
  const next=bindings.slice();next[1]={buffer:tree};
  groups=makeGroups(next);bindings[1]=next[1];
  // The S3 cache owns its additional pages only. Page zero is the old list's
  // borrowed ID buffer, and its CPU selector captured the old chunks.
  for(const b of pages3.slice(1)){
   owned.splice(owned.indexOf(b),1);stats.deviceBytes-=b.size;b.destroy();
  }
  pages3.length=0;frame3=-1;page3=cursor3=0;
  tile3=group3=view3=null;delete stats.tile3;
 }
 function drawTile3(pass,view,block,x,y,w,h,size,first,ids){
  if(!tile3){
   tile3=treeTiles3(W,ctx.T3,data);
   frozen3??=upload('S3 frozen tree material',data,B.UNIFORM|B.COPY_DST);
   pages3.push(ids);
   stats.tile3={cpuBytes:tile3.bytes,extraGpuBytes:frozen3.size};
  }
  const stat=stats.tile3;
  if(first){
   if(view3!==view){
    view3=view;
    group3=d.createBindGroup({layout:bgLayout,entries:[{buffer:view},{buffer:frozen3},...bindings.slice(1)].map((resource,binding)=>({binding,resource}))});
   }
   d.queue.writeBuffer(frozen3,0,data);
   Object.assign(stat,{full:tile3.begin(block),tiles:0,submitted:0,peak:0,draws:0,writeBytes:data.byteLength});
  }
  if(!group3||view!==view3)throw Error('S3 tree cycle missing or view changed');
  if(frame3!==ctx.E.frame){frame3=ctx.E.frame;cursor3=0;page3=0}
  const n=tile3.select(x,y,w,h,size);
  stat.tiles++;stat.last=n;stat.submitted+=n;stat.peak=Math.max(stat.peak,n);
  if(!n)return 0;
  if((cursor3+n)*4>pages3[page3].size){
   cursor3=0;page3++;
   if(!pages3[page3]){
    const b=d.createBuffer({label:'S3 extra tree IDs',size:ids.size,usage:B.VERTEX|B.COPY_DST});
    owned.push(b);pages3.push(b);stat.extraGpuBytes+=b.size;stats.deviceBytes+=b.size;
   }
  }
  const page=pages3[page3];
  d.queue.writeBuffer(page,cursor3*4,tile3.ids,0,n);stat.writeBytes+=n*4;
  pass.setPipeline(pipelines[3]);pass.setBindGroup(0,group3);
  for(let k=0;k<4;k++){
   const i=tile3.ends[k],length=tile3.ends[k+1]-i;
   if(!length)continue;
   const g=meshes[2*k+1];
   pass.setVertexBuffer(0,g.vertex);pass.setIndexBuffer(g.index,g.format);
   pass.setVertexBuffer(1,page,(cursor3+i)*4,length*4);pass.drawIndexed(g.count,length);
   stat.draws++;stats.shadowBinds++;
  }
  cursor3+=n;return n;
 }
 return {bind,rebind,update,drawTile3,stats,destroy(){for(const b of owned)b.destroy()}};
}
