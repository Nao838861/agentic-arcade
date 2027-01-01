// Same-device vegetation. No own adapter, render target, readback, frame submission or animation loop.
import {createGrassS11} from './grass/main.js?v=seed134-mob1-gs120';
import {createTreeDraw,createNoiseS11} from './treeDraw/main.js?v=tree121';
import {bakeTrees} from './atlas/main.js?v=130-tree121';
export {bakeTrees as bake125};
const check=(ok,msg)=>{if(!ok)throw Error("S11 "+msg)};
async function treeListFactory(d,ctx){
 const {T3,W,qa,shadowSize}=ctx,B=GPUBufferUsage;
 const url=new URL('./trees.wgsl',import.meta.url),response=await fetch(url);
 check(response.ok,'missing tree classifier');
 let code=await response.text();
 const mark='fn caster(c:Chunk,d:f32)->bool {';
 const tree99=!!(ctx.tree99&&ctx.mid?.view&&code.split(mark).length===2);
 // Only S1 uses this test. Read the actual depth view certified by Inner97.
 // A held list is never recut. Other cascades keep their original selections.
 if(tree99)code=code.replace(mark,`
 struct Window99 { clip:mat4x4f, vp:mat4x4f, prior:mat4x4f, eye:vec4f }
 @group(0) @binding(9) var<uniform> mid99:Window99;
 ${mark}
  if(view.bands.z== -2. && mid99.vp[1].w== -97. && c.rangeInfo.w==0.){
   let p99=(mid99.clip*vec4f(c.sphere.xyz,1.)).xy;
   let pad99=vec2f((c.sphere.w+128.)*mid99.eye.w);
   let rect99=mid99.vp[0];
   if(all(p99-pad99>rect99.xy)&&all(p99+pad99<rect99.zw)){return false;}
  }
 `);
 const m=d.createShaderModule({label:'S11 ridge + S0',code});
 for(const e of (await m.getCompilationInfo()).messages)check(e.type!=='error',e.lineNum+' '+e.message);
 const layout=d.createBindGroupLayout({entries:['uniform','storage','read-only-storage','storage','storage','storage','storage','read-only-storage','uniform',...(tree99?['uniform']:[])].map((type,binding)=>({binding,visibility:GPUShaderStage.COMPUTE,buffer:{type}}))});
 const pl=d.createPipelineLayout({bindGroupLayouts:[layout]});
 const wholeTree=ctx.options?.get('compute')==='1'&&ctx.options.get('treeSpan')==='1';
 const pipelines=await Promise.all(['classify','scan','scatter'].map(entryPoint=>d.createComputePipelineAsync({label:'S11 '+entryPoint,layout:pl,compute:{module:m,entryPoint,...(wholeTree&&entryPoint!=='scan'?{constants:{wholeTree:true}}:{})}})));
 const diagnostic=qa?B.COPY_SRC:0;
 // A layout change never recompiles the GPU pipelines or reloads assets.
 return function treeLists(tree,owned){
 const n=W.treeCount,N=W.chunks.length,groups=Math.ceil(N/64);
 let deviceBytes=0,initBytes=0;
 function buf(label,size,usage=B.STORAGE,src){
  const b=d.createBuffer({label:'S11 '+label,size,usage,mappedAtCreation:!!src});
  owned.push(b);
  if(src){new Uint8Array(b.getMappedRange()).set(new Uint8Array(src.buffer,src.byteOffset,src.byteLength));b.unmap();initBytes+=src.byteLength}
  deviceBytes+=b.size;return b;
 }
 // Only the original static ridge preprocessing, not the per-frame JS culling loop.
 const start=performance.now();
 W.s11Ridge();
 check(W.ridge26?.length===n&&W.treeMesh.length===8&&N>0,'tree data');
 const counts=[0,0,0,0],raw=new Uint32Array(N*12),f=new Float32Array(raw.buffer);
 const [dw,dh,sx,sz]=W.TU.uDemInfo.value.toArray(),[[lo],[lo14]]=W.cull.s11AllBounds;
 const rows=lo.length/dw,cell=sx/(dw-1);
 let end=0;
 W.chunks.forEach(({c,r,s,n,k,out,step22},j)=>{
  check(s===end&&n>0&&k>=0&&k<4,'chunk extent');counts[k]+=n;end+=n;
  const x=Math.round((c.x/sx+.5)*(dw-1)),z=Math.round((c.z/sz+.5)*(dh-1));
  const edge=Math.abs(c.x)>sx/2-15*cell||c.z< -sz/2+15*cell||c.z> -sz/2+(rows-16)*cell;
  const i=edge?0:z*dw+x;
  f.set([c.x,c.y,c.z,r],12*j);raw.set([s,n,k,step22??1],12*j+4);
  f.set([lo[i],lo14[i],+edge,out||0],12*j+8);
 });
 check(end===n&&tree.size===n*32,'tree capacity');
 let cap=0;
 const main=new Float32Array(96),light=new Float32Array(96),meta=new Uint32Array(main.buffer);
 const bins=W.treeMesh.map(({k,l,m},j)=>{
  const len=m.geometry.index?.count,base=cap;
  check(k*2+l===j&&len>0&&counts[k]>0,'indexed mesh '+j);
  meta.set([base,counts[k],len,0],32+j*4);cap+=Math.ceil(counts[k]/64)*64;
  return {k,l,base,cap:counts[k],len};
 });
 // One static envelope per species. Reuse the two reserved bin words for its
 // outward-rounded min/max Y and horizontal extent including branches and wind.
 if(wholeTree)for(const {k,l,m} of W.treeMesh){
  if(l)continue;
  const {position:p,ak}=m.geometry.attributes;
  if(!p||!ak||p.count!==ak.count)continue;
  let below=0,above=0,r=0;
  for(let j=0;j<p.count;j++){
   const branch=ak.getW(j)>0,dy=branch&&k!==0?.18:0;
   above=Math.max(above,p.getY(j)+dy);below=Math.max(below,-p.getY(j)+dy);
   // gust in [-.35,.65]; 1.5*(.65*1.4+.22+.05) < 1.80.
   const scale=branch?(k===0?1.22:1.14):1;
   r=Math.max(r,Math.hypot(p.getX(j),p.getZ(j))*scale+1.8*Math.abs(ak.getY(j)));
  }
  if(!(above>0&&above<255&&below<255&&r>0&&r<255))continue;
  meta[35+8*k]=Math.ceil(above*256)*65536+Math.ceil(below*256);
  meta[39+8*k]=Math.ceil(r*256);
 }
 new Uint32Array(light.buffer).set(meta);
 const chunks=buf('chunks and sticky LOD',N*48,B.STORAGE|diagnostic,raw);
 const picks=buf('ridge representative offsets',Math.ceil(n/4)*4,B.STORAGE,W.ridge26);
 const span=buf('chunk bins',N*16),sum=buf('block bins',groups*32);
 // In direct.js, each S0/S1/S2 shadow pass ends before the next
 // classify/scan/scatter. Main survives all three, S3 also spans tile refreshes.
 const reuse135=!!ctx.mid&&!qa&&ctx.options?.get('compute')==='1'&&
  (ctx.options.get('treeScratch135')??'1')==='1'&&ctx.options.getAll('treeScratch135').length<=1&&!ctx.game?.mobileProbe&&!globalThis.__mobileMaps&&
  ctx.options.get('mobileCompute')!=='1'&&!navigator.maxTouchPoints&&!navigator.userAgentData?.mobile&&
  !/Android|Mobile|iPhone|iPod|iPad/i.test(navigator.userAgent);
 let shadow135;
 const lists=(ctx.mid?[main,light,light,light,light]:[main,light]).map((cpu,i)=>{
  const name=i?'S'+(i-1):'main';
  const uniform=buf(name+' globals',384,B.UNIFORM|B.COPY_DST,cpu);
  const ids=reuse135&&(i===2||i===3)?shadow135:
   buf(name+' visible',cap*4,B.STORAGE|B.VERTEX|diagnostic|(i===4?B.COPY_DST:0));
  if(reuse135&&i===1)shadow135=ids; // owned exactly once by this forest layout
  const args=buf(name+' indirect',8*20,B.STORAGE|B.INDIRECT|diagnostic);
  // lists: camera, S0, S1, S2, S3. Only S1/S2 consult the narrower clip.
  const previousSun=i===3?ctx.mid.extra[0].view:ctx.zView;
  const entries=[uniform,chunks,tree,span,sum,ids,args,picks,previousSun,...(tree99?[ctx.mid.view]:[])].map((buffer,binding)=>({binding,resource:{buffer}}));
  const bind=d.createBindGroup({layout,entries});
  return {name,uniform,ids,args,bind};
 });
 const stats={sharedShadowBytes135:reuse135?2*cap*4:0,tree99,wholeTree,trees:n,chunks:N,groups,bins,deviceBytes:deviceBytes+tree.size,initBytes:initBytes+tree.size,setupMs:performance.now()-start,dispatches:ctx.mid?15:6,draws:ctx.mid?40:16,frameBytes:ctx.mid?1152:384};
 // Main planes come from the unrounded projection to match W.lod at the edges.
 const fr=new T3.Frustum(),matrix=new T3.Matrix4();
 function planes(arr,coord,rev){
  fr.setFromProjectionMatrix(matrix,coord,rev);
  fr.planes.forEach(({normal,constant},i)=>{normal.toArray(arr,i*4);arr[i*4+3]=constant});
 }
 function update(cam,frame){
  const {treeLodD:r,h,lightVP}=frame,u=ctx.U.uSunDir.value;
  matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);planes(main,cam.coordinateSystem,cam.reversedDepth);
  cam.position.toArray(main,24);
  main.set([.5*h*cam.projectionMatrix.elements[5],r,r+W.s11Band,0,N],27);
  matrix.fromArray(lightVP);planes(light,2001,false);
  cam.position.toArray(light,24);light.set([0,r*.6,r*.6,-1,N],27);
  light.set(main.subarray(0,24),64);light.set([u.x,u.y,u.z,2*(ctx.mid?.r0??48)/(frame.shadowSize||shadowSize)*24+1,Math.hypot(u.x,u.z),+(W.cull.on&&!(ctx.E.frame-ctx.E.insetAt<4)),2*cell,13*cell],88);
  d.queue.writeBuffer(lists[0].uniform,0,main,0,32);
  d.queue.writeBuffer(lists[1].uniform,0,light,0,32);
  d.queue.writeBuffer(lists[1].uniform,256,light,64,32);
  if(ctx.mid){
   const nearCheck=light[93],margin=light[91];
   for(let j=0;j<ctx.mid.extra.length;j++){
    const stage=ctx.mid.extra[j];
    if(stage.i===3&&stage.refresh===false)continue; // Only full S3 runs the tree compute pass.
    matrix.fromArray(stage.block);planes(light,2001,false);
    // Shadow eyePx.w is unused by the main-view ridge classifier.
    // Store 1/radius of the map immediately inside this one.
    light[27]=j===0?1/ctx.mid.r0:ctx.mid.extra[j-1].block[51];
    light[30]=-2-j;light[91]=stage.block[62]*24+1;light[93]=j?0:nearCheck;
    d.queue.writeBuffer(lists[j+2].uniform,0,light,0,32);
    d.queue.writeBuffer(lists[j+2].uniform,256,light,64,32);
   }
   matrix.fromArray(lightVP);planes(light,2001,false);light[27]=0;light[30]=-1;light[91]=margin;light[93]=nearCheck;
  }
  stats.near=r;stats.far=r+W.s11Band;stats.shadowNear=r*.6;stats.history='preserve';
 }
 function encode(enc,second=false){
  for(const list of lists){
   if(second?list!==lists[second]:lists.indexOf(list)>1)continue;
   const pass=enc.beginComputePass({label:'S11 visibility '+list.name});
   pass.setBindGroup(0,list.bind);
   pipelines.forEach((p,i)=>{pass.setPipeline(p);pass.dispatchWorkgroups(i===1?1:groups)});
   pass.end();
  }
 }
 function draw(pass,shadow,material){
  const {ids,args}=lists[+shadow];
  for(let i=0;i<8;i++){
   const b=bins[i];material.bind(pass,i,shadow);
   pass.setVertexBuffer(1,ids,b.base*4,b.cap*4);pass.drawIndexedIndirect(args,i*20);
  }
 }
 return {stats,update,encode,draw,ids3:lists[4]?.ids,inspect:()=>({lists,bins,chunks,main,light,tree})};
}
}
export async function createVegetation(d,ctx){
 const {W}=ctx,B=GPUBufferUsage;
 const started=performance.now();
 check(W.s11Config.get('woodTier')==='ridge'&&W.s11Config.get('grassTier')==='front','quality preset');
 if(!ctx.noise)throw Error("field noise missing");
 const makeLists=await treeListFactory(d,ctx);
 function build(){
  const n=W.treeCount,data=W.treeData,srcChunks=W.chunks;
  check(data instanceof Float32Array&&n>0&&data.length>=8*n,'forest source');
  const tree=d.createBuffer({label:'S11 native tree attributes',size:n*32,usage:B.STORAGE|B.COPY_DST,mappedAtCreation:true});
  const owned=[tree],release=()=>{for(const buffer of owned)buffer.destroy()};
  try{
   new Float32Array(tree.getMappedRange()).set(data.subarray(0,8*n));tree.unmap();
   const lists=makeLists(tree,owned);
   return {tree,n,data,srcChunks,lists,release,revision:W.s11Revision||0};
  }catch(e){release();throw e}
 }
 let current=build(),{tree,lists,data,revision,n}=current;
 const atlas=ctx.prepared125??await bakeTrees(d,ctx);
 const material=await createTreeDraw(d,ctx,tree,atlas);
 // Experimental extra ranges only inside the desktop Ultra grass update.
 let buildGrass185=createGrassS11;
 // One producer survives Q menu changes. dense185.update already gates per frame.
 if((W.s11Config.get("kusa91")??"dense")==="dense"&&!globalThis.__mobileMaps&&!ctx.game.mobileProbe&&W.s11Config.get("mobileCompute")!=="1"&&!W.s11Config.has("stubble100")){
  try{buildGrass185=(await import('./grass/dense185.js?v=k185b')).createGrassS11}
  catch(e){console.warn("Grass preview unavailable",e)}
 }
 const grass=await buildGrass185(d,ctx);
 let ready=0;
 const stats={initMs:performance.now()-started,sharedNoiseBytes:1048576,trees:lists.stats,atlas:atlas.stats,material:material.stats,grass:grass.stats,cut:W.cut,step:W.step,frames:0,gladeWrites:0};
 function layoutChanged(){
  return W.treeData!==data||W.treeCount!==n||W.chunks!==current.srcChunks;
 }
 function update(cam,frame){
  check(!ready,'unsubmitted vegetation');
  if(layoutChanged()){
   // Before any S11 encode, after submission of the last frame. Never queue a
   // draw with old IDs and a new forest, even across multiple menu changes.
   const begin=performance.now(),next=build(),old=current;
   try{material.rebind(next.tree)}catch(e){next.release();throw e}
   current=next;({tree,lists,data,revision,n}=current);
   old.release(); // WebGPU retains backing storage for already submitted work.
   Object.assign(stats,{trees:lists.stats,cut:W.cut,step:W.step,rebuilds:(stats.rebuilds||0)+1,
    rebuildEpoch:frame.epoch,rebuildMs:performance.now()-begin});
  }
  stats.gladeBytes=0;
  if(revision!==(W.s11Revision||0)){
   d.queue.writeBuffer(tree,0,data,0,n*8);stats.gladeBytes=tree.size;stats.gladeWrites++;revision=W.s11Revision||0;
  }
  frame.treeLodD=62+34*ctx.E.Q.lod;
  const start=performance.now();
  lists.update(cam,frame);material.update(cam,frame);grass.update(cam,frame);
  stats.updateMs=performance.now()-start;stats.epoch=frame.epoch;stats.frames++;ready=1;
 }
 function encode(enc){
  check(ready===1,'missing vegetation update');
  const start=performance.now();lists.encode(enc);grass.encode(enc);stats.encodeMs=performance.now()-start;ready=2;
 }
 function draw(pass,shadow){
  check(ready===(shadow?2:3),'vegetation pass order');
  // Trial opening reuses a completed depth map. Main lists are current.
  if(shadow&&pass===null){stats.shadowIssueMs=0;ready=3;return}
  const start=performance.now();
  lists.draw(pass,shadow,material);grass.draw(pass,shadow);
  stats[shadow?'shadowIssueMs':'mainIssueMs']=performance.now()-start;ready=shadow?3:0;
 }
 function encodeMid(enc,i=2){check(ready===3,'cascade order');lists.encode(enc,i)}
 function drawMid(pass,i=2){check(ready===3,'cascade draw');lists.draw(pass,i,material)}
 function drawTile3(pass,view,block,x,y,w,h,size,first){
  check(ready===3&&lists.ids3,'S3 tile order');
  return material.drawTile3(pass,view,block,x,y,w,h,size,first,lists.ids3);
 }
 return {layoutChanged,update,encode,draw,encodeMid,drawMid,drawTile3,stats,inspect:()=>({trees:lists.inspect(),grass:grass.inspect(),atlas,stats})};
}
