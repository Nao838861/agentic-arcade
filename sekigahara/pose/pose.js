// 9512715 direct pose stage. Run after the game's CPU simulation and agent.tick.
// Stable output storage, indexed by the true soldier ID. No WebGL object is sampled.
export async function createPose(device,T,{warmSteps=0,grid=true,images=globalThis.__poseSources}={}){
 const {C,poseU:u,Rt,clipIds,duelDefs,duelEnds,strides}=T.qa();
 if(!u||!C||!Rt||!images?.[3])throw Error('pose requires poseU, CPU terrain images and initialized troops');
 if(!Number.isInteger(warmSteps)||warmSteps<0||warmSteps>120)throw Error('bad pose warmSteps');
 const queue=device.queue,B=GPUBufferUsage,X=GPUTextureUsage,garbage=[];
 const alloc=(label,size,usage=B.STORAGE)=>{const b=device.createBuffer({label:'pose.'+label,size,usage:usage|B.COPY_DST});garbage.push(b);return b};
 const stats={count:Rt,frames:0,warmSteps,staticBytes:0,writeBytes:0,uploads:{},resets:0,steps:0};
 const count=Math.ceil(Rt/64),buffer=alloc('current',48*(Rt+1),B.STORAGE|B.COPY_SRC);
 const prior=alloc('previous',48*Rt),cells=alloc('grid',320*640*4);
 const wg=await fetch(new URL('./pose.wgsl',import.meta.url));
 if(!wg.ok)throw Error('pose.wgsl '+wg.status);
 const scalar=v=>{if(!Number.isFinite(v))throw Error('bad pose constant: '+v);return Number(v).toFixed(4)};
 const clips=['yThrust','yBeat','yGuard','yWary','yFlinch','yJostle','yShout','yPoint','yPant','yWipe','yLean','yMop','teppo','yumi','kGuard','kShout','dShot','hRear','dNob'];
 const decl=clips.map(k=>'const CL_'+k+':f32='+scalar(clipIds[k])+';').join('\n');
 const code=(await wg.text()).replace('/*CLIP_CONSTANTS*/',decl+
  '\nconst DUELS=array<vec4f,9>('+duelDefs.map(([name,len])=>'vec4f('+[clipIds[name+'A'],clipIds[name+'B'],len,duelEnds[name][0]].map(scalar).join(',')+')').join(',')+');\n'+
  'const DS5:f32='+scalar(duelEnds.d5[1])+';\n'+
  'const WALK:f32='+scalar(strides.walk)+';const RUN:f32='+scalar(strides.run)+';');
 const module=device.createShaderModule({code,label:'pose.951'});
 const errs=(await module.getCompilationInfo()).messages.filter(x=>x.type==='error');
 if(errs.length)throw Error(errs.slice(0,8).map(x=>'pose:'+x.lineNum+':'+x.linePos+' '+x.message).join('\n'));
 const layout=device.createBindGroupLayout({entries:['uniform','read-only-storage','read-only-storage','read-only-storage','storage','storage','storage','image','image','sampler','image'].map((type,binding)=>({
   binding,visibility:GPUShaderStage.COMPUTE,...(type==='image'?{texture:{}}:type==='sampler'?{sampler:{type:'filtering'}}:{buffer:{type,hasDynamicOffset:binding===0}})
 }))});
 const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[layout]});
 const [scatter,advance]=await Promise.all(['scatter','advance'].map(entryPoint=>device.createComputePipelineAsync({label:'pose.'+entryPoint,layout:pipelineLayout,compute:{module,entryPoint}})));
 const tex=(label,w,h,format='rgba8unorm')=>{
  if(w>device.limits.maxTextureDimension2D||h>device.limits.maxTextureDimension2D)throw Error('pose grid too large');
  const result=device.createTexture({label:'pose.'+label,size:[w,h],format,usage:X.TEXTURE_BINDING|X.COPY_DST|(format==='rgba8unorm'?X.RENDER_ATTACHMENT:0)});
  garbage.push(result);return result;
 };
 // Original joined map is flipped in WebGL. The map south extension occupies the first rows.
 const joined=(a,b,label)=>{
  const w=a.naturalWidth||a.width,h=a.naturalHeight||a.height,h2=b.naturalHeight||b.height;
  if(!w||!h||!h2||w!==(b.naturalWidth||b.width))throw Error('pose map images not ready');
  const result=tex(label,w,h+h2);
  for(const [source,y,rows] of [[a,h2,h],[b,0,h2]])queue.copyExternalImageToTexture({source,flipY:true},{texture:result,origin:[0,y,0]},[w,rows]);
  stats.staticBytes+=w*(h+h2)*4;
  return result.createView();
 };
 const levee=joined(images[0],images[1],'levee'),water=joined(images[2],images[3],'water');
 const mapScale=+(globalThis.__g?.world?.DEMGLSL?.match(/MAP_S\s*=\s*([0-9.]+)/)?.[1] || images[0].height/(images[0].height+images[1].height));
 const sampler=device.createSampler({magFilter:'linear',minFilter:'linear'});
 const dem=C.uDem.value.image;
 if(!(dem.data instanceof Float32Array)||dem.data.length!==dem.width*dem.height)throw Error('pose expected Float32 DEM');
 const demBuf=alloc('dem',dem.data.byteLength);queue.writeBuffer(demBuf,0,dem.data);stats.staticBytes+=dem.data.byteLength;
 const ob=u.tOb.value.image;
 if(!(ob.data instanceof Uint16Array))throw Error('pose expected RGBA16F obstacles');
 const obstacle=tex('obstacle',ob.width,ob.height,'rgba16float'),obView=obstacle.createView();
 const inst=alloc('inst',C.tInst.value.image.data.byteLength);
 const stride=2560,params=new Float32Array(stride*(warmSteps+2)/4);
 const frame=alloc('globals',params.byteLength,B.UNIFORM);
 const inputs=['cohortMap','crowdMap','footMap','tFight','tDuel','tAgM','tAg'];
 // Stable texture row: two RGBA32 words per cohort. The producer reserves twice as many.
 // Count once per topology change. Malformed or larger rosters keep the full path.
 let duelFloats=null,duelVersion=-1,duelInst;
 let lastOb,lastObVersion=-1,lastInst,lastVersion=-1,dyn,bg,versions=[],starts=[],lengths=[],prevScene,freshId,boot=true;
 function updateInputs(){
  const arr=inputs.map(k=>C[k]?.value);
  if(arr.some(a=>!(a?.image?.data instanceof Float32Array)))throw Error('pose missing map '+inputs.find((k,i)=>!arr[i]?.image?.data));
  const resize=!dyn||arr.some((v,i)=>v.image.data.length!==lengths[i]);
  if(resize){
   let bytes=0;lengths=arr.map(a=>a.image.data.length);starts=arr.map(a=>{const first=bytes;bytes+=a.image.data.byteLength;return first});
   dyn?.destroy();dyn=alloc('roster',bytes);versions=[];
   bg=device.createBindGroup({layout,entries:[{buffer:frame,size:stride},...[inst,dyn,demBuf,buffer,prior,cells].map(buffer=>({buffer})),levee,water,sampler,obView].map((resource,binding)=>({binding,resource}))});
  }
  const tx=C.tInst.value;
  if(tx!==lastInst||tx.version!==lastVersion){
   if(tx.image.data.byteLength!==inst.size||Rt!==u.uCount.value)throw Error('pose roster size changed');
   queue.writeBuffer(inst,0,tx.image.data);stats.staticBytes+=inst.size;lastInst=tx;lastVersion=tx.version;boot=true;
  }
  if(resize||duelFloats===null||duelVersion!==tx.version||duelInst!==tx){
   const ids=tx.image.data,cap=lengths[3]/4;
   let valid=ids.length>=Rt*8 && ids instanceof Float32Array && Number.isInteger(cap) && cap>0 && lengths[4]===cap*16;
   for(let id=0;valid&&id<Rt;id++){
    const g=ids[id*8+4];
    if(!(g<cap&&Number.isInteger(g)))valid=false;
   }
   stats.duelRosterChecks=(stats.duelRosterChecks||0)+1;
   duelFloats=valid?cap*8:lengths[4];
   stats.duelFloats=duelFloats;duelVersion=tx.version;duelInst=tx;
   versions[4]=undefined;
  }
  const mask=u.tOb.value;
  if(mask!==lastOb||mask.version!==lastObVersion){
   const im=mask.image;
   queue.writeTexture({texture:obstacle},im.data,{bytesPerRow:im.width*8},[im.width,im.height]);
   stats.staticBytes+=im.data.byteLength;lastOb=mask;lastObVersion=mask.version;
  }
  arr.forEach((tx,i)=>{
   params[4*8+i]=starts[i]/16;
   const prev=versions[i];
   if(prev&&prev.tex===tx&&prev.ver===tx.version)return;
   let values=tx.image.data;
   if(i===4&&duelFloats<values.length){
    stats.duelSavedBytes=(stats.duelSavedBytes||0)+values.byteLength-duelFloats*4;
    values=values.subarray(0,duelFloats);
   }
   // Active slots are dense, organized in 3 rows per 512 agents.
   if(i===6&&!T.agents?.stage)values=values.subarray(0,Math.min(values.length,Math.ceil(((T.agents?.count??3072)+1)/512)*512*3*4));
   queue.writeBuffer(dyn,starts[i],values);stats.writeBytes+=values.byteLength;stats.uploads[inputs[i]]=values.byteLength;
   versions[i]={tex:tx,ver:tx.version};
  });
 }
 const movementEye=T.E.uCam.value.clone();
 const captureEye=()=>movementEye.copy(T.E.uCam.value);
 function compute(enc,epoch){
  stats.writeBytes=0;stats.uploads={};
  updateInputs();
  const reset=boot||freshId!==T.freshId||prevScene!==T.bound;
  if(reset)stats.resets++;
  const write=(slot,v)=>params.set(v,slot*4);
  const vec=(slot,v)=>v.toArray(params,slot*4);
  const dt=u.uDt.value;
  vec(0,C.uDemInfo.value);write(1,[dem.height,mapScale,Rt,u.uCrowd.value]);
  vec(2,C.uMz.value);vec(3,C.uMw.value);
  vec(4,movementEye);params[19]=u.uLoose.value;
  vec(5,C.uGrid.value);params[22]=grid?C.uGrid.value.z:0;
  write(6,[C.cohortAlpha.value,C.crowdPhase.value,C.crowdHead.value,C.crowdTime.value]);
  write(7,[C.uAct.value,dt,u.uRate.value,C.uAnim.value]);
  params[39]=+reset;params[158*4]=epoch;params[158*4+1]=reset?0:1;params[159*4]=u.uVmax.value;
  write(10,C.uScale.value);
  vec(13,u.uOb.value);vec(14,C.shotSubject.value);vec(15,u.uEye.value);
  u.uSee.value.toArray(params,64);
  for(let j=0;j<64;j++)vec(20+j,u.uCamp.value[j]);
  write(84,u.uFnA.value);new Int32Array(params.buffer,92*16,4).set(u.uFnI.value);
  write(93,u.uLeadP.value);vec(157,C.uLeadAg.value);
  const extra=reset&&warmSteps?warmSteps+1:0;
  if(extra){
   for(let j=1;j<=extra;j++){
    const start=j*stride/4;
    params.copyWithin(start,0,stride/4);
    params[start+28]=C.uActP.value-.05*(extra-j);
    params[start+29]=j===1?0:.05;params[start+30]=1;params[start+39]=+(j===1);params[start+159*4]=9;
    params[start+20]=Math.round(movementEye.x/2.4)*2.4;
    params[start+21]=Math.round(movementEye.z/2.4)*2.4;
    params[start+22]=j>1&&grid&&movementEye.y-globalThis.__g.heightAt(movementEye.x,movementEye.z)<90?1:0;
   }
   params[39]=0;
  }
  queue.writeBuffer(frame,0,params,0,stride/4*(1+extra));stats.writeBytes+=stride*(1+extra);
  for(let step=0;step<=extra;step++){
   const idx=step===extra?0:step+1;
   enc.clearBuffer(cells);
   const pass=enc.beginComputePass({label:'pose.step'});
   pass.setBindGroup(0,bg,[idx*stride]);
   pass.setPipeline(scatter);pass.dispatchWorkgroups(count);
   pass.setPipeline(advance);pass.dispatchWorkgroups(count);
   pass.end();
  }
  stats.frames++;stats.steps+=1+extra;prevScene=T.bound;freshId=T.freshId;boot=false;
 }
 return {buffer,inst,captureEye,groundData:{demBuf,levee,water,mapScale,sampler},previous:prior,compute,stats,reset(){boot=true},destroy(){for(const r of garbage)r.destroy()}};
}
