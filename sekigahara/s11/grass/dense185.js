// S11 for the a3ed50f "front/light + restore/contact" profile.
// A single 912-byte block supplies both draw passes and all visibility work.
// No queue submission, frame readback or ownership of shared ground/pose/noise resources.
const load = async name => {
 const r=await fetch(new URL((name==='draw'?'dense185.wgsl?v=k185a':name+'.wgsl'),import.meta.url))
 if(!r.ok)throw Error('S11 '+name+' '+r.status)
 return r.text()
}
const check=(ok,m)=>{if(!ok)throw Error('S11 grass '+m)}
const slotMap=[0,1,2,3,4,3,4], counts=[27,18,9,162,51,6,6]
function mesh(o,i){
 const a=o.g.attributes.position,k=o.g.attributes.k,plume=o.m.material.uniforms.uKind.value
 const data=new Float32Array(6*a.count),u=new Uint32Array(data.buffer)
 let ext=0
 for(let j=0;j<a.count;j++){
  const t=Math.abs(k.getX(j)),y=Math.abs(a.getY(j))*(plume?1.4:1.75)
  ext=Math.max(ext,Math.hypot(a.getX(j),a.getZ(j))+Math.max(.30*t,.575*y*t*t))
  data.set([a.getX(j),a.getY(j),a.getZ(j),k.getX(j),k.getY(j)],6*j);u[6*j+5]=i
 }
 // Narrow only the first, two-section near blade mesh, before its one GPU upload.
 // Keep the two edge centres, roots, tips and k coordinates unchanged. No per-frame math.
 if(i===0){
  const ix=o.g.index.array
  check(ix.length%9===0,'unexpected near blade topology')
  for(let m=0;m<ix.length;m+=9){
   const ia=ix[m],ib=ix[m+1],ic=ix[m+2],id=ix[m+5]
   check(k.getX(ia)===0&&k.getX(ib)===0&&k.getX(ic)===.5&&k.getX(id)===.5&&
         ix[m+3]===ia&&ix[m+4]===ic&&ix[m+6]===id&&ix[m+7]===ic&&k.getX(ix[m+8])===1,'near blade layout')
   const u=((m/9)*.61803399)%1
   for(const [l,r,w] of [[ia,ib,.48+.20*u],[id,ic,.36+.20*u]]){
    for(const j of [0,2]){
     const x=data[l*6+j],y=data[r*6+j],d=(x-y)*.5*w,c=(x+y)*.5
     data[l*6+j]=c+d;data[r*6+j]=c-d
    }
   }
  }
 }
 check(a.count<65536&&k.count===a.count&&o.g.index?.count>=counts[i],'missing position, k or index '+i)
 return {o,plume,data,index:o.g.index.array,ext:o.u.value.w*ext+(plume?.10:.37)}
}
// The loose pad covers a half rice row, sway and footprint deformation.
// A cell on a floating-point floor boundary can use either adjacent origin.
function packCell(p,off,cx,cz,c,n,B,from){
 const axis=(t,i)=>{
  const f=t/c,e=.0001+Math.abs(f)*.000002,lo=Math.floor(f-e),hi=Math.floor(f+e),base=Math.floor(f)-n/2
  p[off+i]=base;p[off+2+i]=(base+B/2)*c-t
  p[off+4+i]=(lo+hi-n+4)*.5*c-t;p[off+6+i]=(4+hi-lo)*.5*c+.045
 }
 axis(cx,0);axis(cz,1)
 const R=c*n*.5,r=c*B*.7072+3.2
 p[off+8]=Math.max(0,from-r)**2;p[off+9]=(R+r)**2
 p[off+10]=(R+.025)**2;p[off+11]=Math.max(0,from-.025)**2
}
export async function createGrassS11(d,ctx){
 const mobileTrial=!!globalThis.__mobileMaps
 const {W,T3,U,pose,view,zView,formats,ground,noise,qa}=ctx
 const fields=ground.s11Fields,config=W.s11Config
 for(const [key,value] of Object.entries({grassTier:'front',stalks:'light',casterCut:'restore',shadeCut:'contact'}))
  check(config.get(key)===value,'unsupported '+key+'='+config.get(key))
 check(fields?.prefix?.includes('fn surfaceUV')&&noise&&pose.inst&&pose.buffer,'shared WebGPU resources unavailable')
 // G100. Transition before the existing altitude gates. Keep the original
 // tile extents, instance counts, contacts, and film-mode grassFar multiplier.
 const stubble100=config.get('stubble100');
 const cuts100=[40,130,420,70,220];
 // Range of each layer by quality: near, middle, far blades, near and far plumes.
 const reach91={claude:[3,1.8,1,2,1.5],dense:[3,1.8,1.2,2,1.5]},most91=(o,i)=>Math.ceil(o.n*(i===0?3:2.3));
 const size91=new Uint16Array(5),from91=new Float64Array(5);
 const mode91=config.get('kusa91')??'dense';
 const blades=W.s11Grass.slice(0,5).map(mesh)
 check(blades.length===5&&blades.every(({o},i)=>o.cell===[.20,.62,1.9,1.25,1.25][i]),'asset order')
 const [select,draw,stamp]=await Promise.all(['select','draw','press'].map(load))
 const pre=select.slice(0,select.indexOf('@group'))
 async function module(name,code){
  const m=d.createShaderModule({label:'Grass '+name,code})
  const errors=(await m.getCompilationInfo()).messages.filter(t=>t.type==='error')
  check(!errors.length,name+' '+errors.map(e=>e.lineNum+':'+e.linePos+' '+e.message).join('\n'))
  return m
 }
 const [cm,dm,sm]=await Promise.all([module('select',select),module('blade',fields.prefix+'\n'+pre+(ctx.optic45?ctx.optic45.grass(draw):draw)),module('press',pre+stamp)])
 const B=GPUBufferUsage,X=GPUTextureUsage,owned=[],stats={
  perFrame:912,staticBytes:0,deviceBytes:0,apiImageBytesPerFrame:0,dispatches:3,
  mainCommands:5,shadowCommands:2,active:[0,0,0,0,0],model:[],indexCounts:counts,slotMap,
  shared:['DEM','relief','mask','map','clear','noise','pose','inst'],stampDraws:0,stampBytes:0
 }
 const buffer=(label,input,usage)=>{
  const data=ArrayBuffer.isView(input)?input:null
  const size=((data?data.byteLength:input)+3)&~3
  const b=d.createBuffer({label:'Grass '+label,size,usage,mappedAtCreation:!!data})
  if(data){new data.constructor(b.getMappedRange(),0,data.length).set(data);b.unmap();stats.staticBytes+=data.byteLength}
  owned.push(b);stats.deviceBytes+=size;return b
 }
 const p=new Float32Array(228),state=buffer('state',p.byteLength,B.UNIFORM|B.COPY_DST)
 const map=W.TU.uDemInfo.value,rows=W.TU.uDem.value.image.height
 const [lo,hi]=W.cull.s11Bounds
 check(lo.length===map.x*rows&&hi.length===lo.length,'DEM extent')
 const limits=new Float32Array(lo.length*2)
 for(let j=0;j<lo.length;j++){limits[2*j]=lo[j];limits[2*j+1]=hi[j]}
 const bounds=buffer('DEM bounds',limits,B.STORAGE)
 const vertexData=new Float32Array(blades.reduce((n,m)=>n+m.data.length,0))
 const indexData=new Uint16Array(blades.reduce((n,m)=>n+m.index.length,0))
 let vo=0,io=0,maxGroups=0,cap=0,slots91=0
 for(const b of blades){
  const {o,data,index}=b
  vertexData.set(data,vo*6);b.firstIndex=io
  for(let j=0;j<index.length;j++)indexData[io++]=vo+index[j]
  vo+=data.length/6
  stats.model.push({cell:o.cell,vertices:data.length/6,indices:index.length,firstIndex:b.firstIndex})
  const N=Math.ceil(most91(o,slots91++)/o.GB)
  maxGroups=Math.max(maxGroups,Math.ceil(N*N/128));cap=Math.max(cap,(N*o.GB/4)**2)
 }
 check(vo<=65535&&maxGroups<=128,'capacity overflow')
 const vertices=buffer('positions k layer',vertexData,B.VERTEX),index=buffer('indices',indexData,B.INDEX)
 const test=qa?B.COPY_SRC:0
 const slots=slotMap.length
 const lanes=buffer('masks',maxGroups*128*slots*8,B.STORAGE)
 const offsets=buffer('prefix',maxGroups*slots*4,B.STORAGE)
 const keys=buffer('keys',slots*cap*4,B.STORAGE|test),args=buffer('draw args',20*slots,B.STORAGE|B.INDIRECT|test)
 stats.stride=cap*4;stats.maxGroups=maxGroups
 const refs=[state,null,bounds,lanes,offsets,keys,args]
 const cl=d.createBindGroupLayout({entries:refs.map((v,binding)=>v&&({binding,visibility:GPUShaderStage.COMPUTE,buffer:{type:binding===0?'uniform':binding===2?'read-only-storage':'storage'}})).filter(Boolean)})
 const bind=(layout,resources)=>d.createBindGroup({layout,entries:resources.map((x,binding)=>x&&({binding,resource:x instanceof GPUBuffer?{buffer:x}:x})).filter(Boolean)})
 const layout=d.createPipelineLayout({bindGroupLayouts:[cl]})
 const compute=await Promise.all(['classifyMain','prefixMain','scatterMain'].map(entryPoint=>d.createComputePipelineAsync({label:'Grass '+entryPoint,layout,compute:{module:cm,entryPoint}})))
 const cb=bind(cl,refs)
 const vertex={module:dm,entryPoint:'blade',buffers:[{arrayStride:24,attributes:[
  {offset:0,format:'float32x3',shaderLocation:0},{offset:12,format:'float32x2',shaderLocation:1},{offset:20,format:'uint32',shaderLocation:2}]}]}
 const blend={operation:'max',srcFactor:'one',dstFactor:'one'}
 const query120=new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search)
 const on120=stats.surface120=!mobileTrial&&!ctx.game.mobileProbe&&query120.get('mobileCompute')!=='1'&&query120.get('grassSurface120')!=='0'
 const [main,shade,press]=await Promise.all([
  d.createRenderPipelineAsync({label:'Grass G-buffer',layout:'auto',vertex:{...vertex,constants:{surface120:on120}},
   fragment:{module:dm,entryPoint:'fs',targets:formats.map(format=>({format}))},
   primitive:{cullMode:'none'},depthStencil:{format:'depth32float',depthCompare:'greater-equal',depthWriteEnabled:true}}),
  d.createRenderPipelineAsync({label:'Grass contact',layout:'auto',vertex,
   primitive:{cullMode:'none'},depthStencil:{format:'depth32float',depthCompare:'less-equal',depthWriteEnabled:true}}),
  d.createRenderPipelineAsync({label:'Grass footprints',layout:'auto',vertex:{module:sm,entryPoint:'stamp'},
   primitive:{topology:'triangle-strip'},fragment:{module:sm,entryPoint:'footprint',targets:[{format:'rgba8unorm',blend:{color:blend,alpha:blend}}]}})
 ])
 let bound134=pose.inst
 const pressBind134=()=>bind(press.getBindGroupLayout(0),[state,pose.buffer,
  pose.instBytes134?{buffer:bound134,size:pose.instBytes134}:bound134])
 let pressBG=pressBind134()
 const repeat=d.createSampler({minFilter:'linear',magFilter:'linear',addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat'})
 const noiseView=noise.createView(),maps=fields.images.slice(0,4).map(t=>t.createView?t.createView():t)
 let oldClear,trTex,trView,gb,zbg,trKey='',trReset=false,groups
 function refresh(){
  const tr=U.uTr.value
  const key=tr.z>0?[tr.x,tr.y,tr.z,tr.w].join('/'):''
  trReset=key!==trKey;trKey=key
  if(!trTex||(key&&trTex.width===1)){
   if(trTex){trTex.destroy();stats.deviceBytes-=4}
   const size=key?(mobileTrial?1024:1536):1
   trTex=d.createTexture({label:'Grass footprints',size:[size,size],format:'rgba8unorm',usage:X.TEXTURE_BINDING|X.RENDER_ATTACHMENT})
   trView=trTex.createView();stats.stampBytes=size*size*4;stats.deviceBytes+=stats.stampBytes;oldClear=null
  }
  if(fields.clearTex===oldClear)return
  check(fields.clearTex,'ground.update must run before grass.update')
  oldClear=fields.clearTex
  const bindings=[view,fields.constants,fields.demData,fields.sampler,null,...maps,null,null,oldClear.createView(),state,keys,noiseView,repeat,trView]
  gb=bind(main.getBindGroupLayout(0),bindings);bindings[0]=zView;zbg=bind(shade.getBindGroupLayout(0),bindings)
 }
 const matrix=new T3.Matrix4(),frustum=new T3.Frustum()
 function planes(mat,coord,reversed,x,z,k){
  frustum.setFromProjectionMatrix(mat,coord,reversed)
  for(const f of frustum.planes){
   const a=f.normal
   p[k++]=a.x;p[k++]=a.y;p[k++]=a.z;p[k++]=f.constant+x*a.x+z*a.z
  }
 }
 function update(cam,frame){
  refresh()
  const x=cam.position.x,z=cam.position.z
  const on100=stubble100!=='0',film100=blades[1].o.u.value.z>19;
  const agl100=on100?cam.position.y-ctx.game.heightAt(x,z):0;
  // Limit the taper to the last part of the range; keep detail longer with a telephoto lens.
  const span100=Math.min(.33,Math.max(.12,.69/cam.projectionMatrix.elements[5]));
  const longer100=stubble100==='long'&&!film100&&ctx.E.Q.name==='最高';
  groups=1
  // Explicit G100 switches win. No distance extension on mobile, High or Light.
  const far91=!mobileTrial&&!ctx.game.mobileProbe&&config.get('mobileCompute')!=='1'&&
   stubble100==null&&ctx.E.Q.name==='極'&&(mode91==='claude'||mode91==='dense')?reach91[mode91]:null;
  const dense=far91&&mode91==='dense';p[206]=far91?(dense?2:1):0;
  for(let i=0;i<5;i++){
   const o=blades[i].o,v=o.u.value;
   const f=!far91?1:film100?Math.max(1,far91[i]/2.3):far91[i];
   size91[i]=!far91&&longer100&&i<2?Math.round(v.y*.58)*2:f===1?v.y:Math.min(most91(o,i),Math.round(v.y*f/2)*2);
   from91[i]=!far91||i===0||i===3?v.z:.25*size91[i-1]*blades[i-1].o.u.value.x;
   if(dense&&i!==0&&i!==3){
    // Restore existing inner coverage as the previous G100 layer goes away.
    const f=Math.min(1,Math.max(0,(1-agl100/(cuts100[i-1]*(film100?4:1)))/span100));
    const keep=blades[i-1].o.on===false?0:f*f*(3-2*f);
    from91[i]=v.z+Math.max(0,from91[i]-v.z)*keep;
   }
  }
  for(let j=0;j<slots;j++){
   const i=slotMap[j],b=blades[i],o=b.o,v=o.u.value
   const B=o.GB,n=size91[i],N=Math.ceil(n/B),span=N*B/4
   const active=+(o.on!==false)
   if(active)groups=Math.max(groups,Math.ceil(N*N/128))
   const k=8+12*j
   p[k]=v.x;p[k+1]=n;p[k+2]=B;p[k+3]=from91[i]
   p[k+4]=o.H;p[k+5]=dense?b.ext*(i===0?1.9:i<3?1.35:1):b.ext+(far91&&i===0?.6:0);p[k+6]=active;p[k+7]=span
   p[k+8]=counts[j];p[k+9]=b.firstIndex;p[k+10]=v.w;p[k+11]=b.plume
   if(on100&&active){
    const f=Math.min(1,Math.max(0,(1-agl100/(cuts100[i]*(film100?4:1)))/span100));
    p[k+10]=v.w*f*f*(3-2*f);
   }
   check(span*span<=cap&&groups<=maxGroups,'runtime capacity')
   if(j<5){packCell(p,140+12*i,x,z,v.x,n,B,from91[i]);stats.active[i]=active}
  }
  map.toArray(p,0);p[4]=rows;p[5]=groups*128;p[6]=groups;p[7]=cap
  planes(matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse),cam.coordinateSystem,cam.reversedDepth,x,z,92)
  planes(matrix.fromArray(frame.lightVP),T3.WebGPUCoordinateSystem??2001,false,x,z,116)
  U.uWind.value.toArray(p,200);p[202]=U.uTime.value;p[203]=U.uFilm.value.z
  p[204]=W.clearing.value;p[205]=U.uKusa.value;U.uTr.value.toArray(p,208)
  for(let i=0;i<4;i++)W.TU.uGlade.value[i].toArray(p,212+4*i)
  d.queue.writeBuffer(state,0,p)
  stats.stampDraws=+(!!trKey);stats.groups=groups;stats.time=p[202];stats.kusa185=p[206]
 }
 function encode(enc){
  if(trKey){
   const pass=enc.beginRenderPass({label:'Grass film footprints',colorAttachments:[{view:trView,loadOp:trReset?'clear':'load',storeOp:'store',clearValue:[0,0,0,0]}]})
   if(bound134!==pose.inst){bound134=pose.inst;pressBG=pressBind134()}
   pass.setPipeline(press);pass.setBindGroup(0,pressBG);pass.draw(4,pose.stats.count);pass.end()
  }
  const pass=enc.beginComputePass({label:'Grass 5+2 stable tiles'})
  pass.setBindGroup(0,cb)
  compute.forEach((pipe,i)=>{pass.setPipeline(pipe);pass.dispatchWorkgroups(i===1?1:groups,slots)})
  pass.end()
 }
 function drawGrass(pass,shadow){
  pass.setPipeline(shadow?shade:main);pass.setBindGroup(0,shadow?zbg:gb)
  pass.setVertexBuffer(0,vertices);pass.setIndexBuffer(index,'uint16')
  for(let j=shadow?5:0;j<(shadow?slots:5);j++)pass.drawIndexedIndirect(args,j*20)
 }
 return {update,encode,draw:drawGrass,stats,
  inspect(){return {keys,args,slots,slotMap,cap,stride:cap*4,params:p,stats,indexCounts:counts}},
  destroy(){for(const r of owned)r.destroy();trTex?.destroy()}}
}
