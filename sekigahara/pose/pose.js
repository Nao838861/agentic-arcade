// 9512715 direct pose stage. Run after the game's CPU simulation and agent.tick.
// Stable output storage, indexed by the true soldier ID. No WebGL object is sampled.
export async function createPose(device,T,{warmSteps=0,cue41=null,seeds134=null,grid=true,images=globalThis.__poseSources}={}){
 const {C,poseU:u,Rt,clipIds,duelDefs,duelEnds,strides}=T.qa();
 if(!u||!C||!Rt||!images?.[3])throw Error('pose requires poseU, CPU terrain images and initialized troops');
 if(!Number.isInteger(warmSteps)||warmSteps<0||warmSteps>120)throw Error('bad pose warmSteps');
 const queue=device.queue,B=GPUBufferUsage,X=GPUTextureUsage,garbage=[];
 const alloc=(label,size,usage=B.STORAGE)=>{const b=device.createBuffer({label:'pose.'+label,size,usage:usage|B.COPY_DST});garbage.push(b);return b};
 const stats={count:Rt,frames:0,warmSteps,staticBytes:0,writeBytes:0,uploads:{},resets:0,steps:0};
 const count=Math.ceil(Rt/64),buffer=alloc('current',48*(Rt+1),B.STORAGE|B.COPY_SRC);
 const view110=alloc('screen',48*(Rt+1),B.STORAGE|B.COPY_SRC);let displayBG;const prior=alloc('previous',48*Rt),cells=alloc('grid',320*640*4);
 const preview192=new URLSearchParams(globalThis.location?.search||'').get('banner192')!=='0';
 const wg=await fetch(new URL(preview192?'./banner192.wgsl?v=kiba94-e255-b253-otani93-sasao240-ease227-hold218-gap203-b192a':'./pose.wgsl?v=kiba94-b253-otani93-sasao240-ease227-hold218-gap203-lane169-sasao159-fence157-smooth112',import.meta.url));
 if(!wg.ok)throw Error('pose.wgsl '+wg.status);
 const scalar=v=>{if(!Number.isFinite(v))throw Error('bad pose constant: '+v);return Number(v).toFixed(4)};
 const clips=['yThrust','yBeat','yGuard','yWary','yFlinch','yJostle','yShout','yPoint','yPant','yWipe','yLean','yMop','teppo','yumi','kGuard','kShout','dShot','hRear','dNob','hDown','hHit','kbTsuki','kbNagi','kbUchi','kbUke','kbNoke'];
 const decl="const CL_d8Solo:f32="+scalar(clipIds.d8Solo??-99)+";\n"+clips.map(k=>'const CL_'+k+':f32='+scalar(clipIds[k])+';').join('\n');
 const ringQuery94=new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search);
 const ring94=ringQuery94.get('compute')==='1'&&(ringQuery94.get('crowdRing')??'1')==='1';
 const split54=ringQuery94.get('compute')==='1'&&(ringQuery94.get('cohortSplit54')??'1')==='1';
 // G104. scatter already writes last frame's raw Pose into prior. project110
 // changes only root, and only for non-negative cohorts with a nonzero .zw
 // display shift. Keep the ranges from the PREVIOUS upload until after the copy.
 const reuse104=ringQuery94.get('poseHistory104')!=='0';
 const spans104=reuse104?new Uint32Array(16):null;
 const log104=reuse104?(stats.history104={copies:0,bytes:0,saved:0,plans:0,full:0}):null;
 let bins104=null,dirty104=true,count104=-1,prior191=false;
 function plan104(){
  if(!dirty104&&!stats.uploads.tAgM)return;
  count104=-1;
  dirty104=false;
  // Don't infer a GPU map from unversioned CPU edits.
  if(!bins104||!stats.uploads.tAgM)return;
  log104.plans++;
  const a=C.tAgM.value.image.data;
  let n=0;
  for(let i=0;i<a.length;i+=4){
   if(a[i+2]===0&&a[i+3]===0)continue;
   const k=i>>1,end=bins104[k+1];
   if(!end)continue;
   const start=bins104[k];
   // Merge short gaps, cap encoder work, and include any overflow in the tail.
   if(n&&(n===16||start<=spans104[n-1]+1024))spans104[n-1]=end;
   else{spans104[n++]=start;spans104[n++]=end}
  }
  let rows=0;
  for(let j=0;j<n;j+=2)rows+=spans104[j+1]-spans104[j];
  if(rows*4<Rt*3)count104=n;
 }
 function history104(enc,reset){
  let bytes=0,copies=0;
  if(reset)enc.clearBuffer(prior);
  else if(count104<0){enc.copyBufferToBuffer(view110,0,prior,0,48*Rt);bytes=48*Rt;copies=1;log104.full++}
  else for(let j=0;j<count104;j+=2){
   const offset=48*spans104[j],size=48*spans104[j+1]-offset;
   enc.copyBufferToBuffer(view110,offset,prior,offset,size);bytes+=size;copies++;
  }
  log104.copies=copies;log104.bytes=bytes;log104.saved=reset?0:48*Rt-bytes;
  plan104();
 }
 let shader94=await wg.text();
 if(ringQuery94.get("ride183")!=="0"&&ringQuery94.get("uke")!=="0")shader94=shader94.replace("var origin=root(p,yaw);","var origin=root(p,yaw);\n origin.y+=max(0.,b.w-2.);");
 const escort190=ringQuery94.get("escort190b")!=="0"&&shader94.includes("let l=F[93u+ix];goal.p=l.xy+rot(a.xy,l.z);");
 if(escort190)shader94=shader94.replace("let l=F[93u+ix];goal.p=l.xy+rot(a.xy,l.z);","var l=F[93u+ix];\n  if(l.w<0.){\n   let first190=u32(-l.w)-1u;l.w=1.;\n   if(!snap&&rate<18.&&F[14].z<=0.&&first190+12u<=u32(F[1].z)){\n    var sum190=vec2f(0.);var n190=0.;\n    for(var j190=0u;j190<12u;j190++){\n     let v190=history[first190+j190];\n     if(v190.p1.x<=0.||v190.p1.y<.5){continue;}\n     let e190=v190.root.xz-l.xy;\n     if(dot(e190,e190)<8100.){sum190+=e190;n190+=1.;}\n    }\n    if(n190>=5.){\n     let d190=sum190/n190;let r190=length(d190);\n     l=vec4f(l.xy+d190*(.56*smoothstep(1.5,6.,r190)*min(1.,44./max(.001,r190))*(1.-smoothstep(48.,80.,r190))*(1.-smoothstep(12.,18.,rate))),l.zw);\n    }\n   }\n  }\n  goal.p=l.xy+rot(a.xy,l.z);");
 if(split54){
  const old54='let offset=u32(F[8].x)+3u*g;let path=roster[offset];let pose=roster[offset+1];let st=roster[offset+2];';
  const routed54='let offset=u32(F[8].x)+2u*g;let path=roster[offset];let pose=roster[offset+1];let st=roster[g];';
  const flee54='roster[u32(F[8].x)+3u*g+2u].w';
  if(shader94.split('F[8].x').length!==3||!shader94.includes(old54)||!shader94.includes(flee54))throw Error('Unexpected cohortMap shader');
  shader94=shader94.replace(old54,routed54).replace(flee54,'roster[g].w');
 }
 if(ring94){
  const oldIndex94='(g/64u*13u+k)*64u+g%64u';
  if(shader94.split(oldIndex94).length!==2)throw Error('Unexpected crowd sample layout');
  shader94=shader94.replace(oldIndex94,'k*u32(F[159].y)+g');
 }
 const code=shader94.replace('/*CLIP_CONSTANTS*/',decl+
  '\nconst DUELS=array<vec4f,9>('+duelDefs.map(([name,len])=>'vec4f('+[clipIds[name+'A'],clipIds[name+'B'],len,duelEnds[name][0]].map(scalar).join(',')+')').join(',')+');\n'+
  'const DS5:f32='+scalar(duelEnds.d5[1])+';\n'+
  'const WALK:f32='+scalar(strides.walk)+';const RUN:f32='+scalar(strides.run)+';');
 const optsFight=new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search);
 const useFight=optsFight.get('compute')==='1'&&(optsFight.get('fightFlags')??'1')==='1';
 const fightMeter=useFight?(stats.fightFlags={updates:0,writes:0,savedBytes:0}):null;
 let poseCode=code;
 if(useFight){
  // Keep the WebGL source and CPU smoothing untouched. Refuse a stale shader contract.
  const readFight='st=roster[u32(F[8].w)+g];';
  const uses=code.slice(code.indexOf(readFight)).match(/\bst\b(?:\.[xyzw]>\.[35])?/g);
  if(code.split(readFight).length!==2||uses?.join(',')!=='st,st.z>.3,st.x>.3,st.w>.5,st.y>.3,st.x>.3,st.z>.3')throw Error('Unexpected pose fight thresholds');
  poseCode=code.replace(readFight,
   'let bits=u32(roster[u32(F[8].w)+(g>>4u)][(g>>2u)&3u])>>((g&3u)*4u);'+
   'st=select(vec4f(0.),vec4f(1.),(vec4u(bits)&vec4u(1,2,4,8))!=vec4u(0));');
 }
 if(new URLSearchParams(globalThis.location?.search||'').get('stride216')!=='0'){
  const prev216=new URLSearchParams(globalThis.location.search).get('stride200')==='1'
   ? 'select(dt*3.,max(dt*3.,min(dt*8.,.35)),rate>3.&&!routing&&!rear&&!atFence&&!away&&clipId<0.&&(k<3u||k==5u))' : 'dt*3.';
  poseCode=poseCode.replace('min(v*dt/stepLen,dt*3.)',
    'min(v*dt/stepLen,select('+prev216+',max(dt*3.,min(dt*14.,.35)),F[14].w>.5&&rate>3.&&!routing&&!rear&&!atFence&&!away&&(k<3u||k==5u)&&(clipId<0.||(s.p2.z<=0.&&speed>.6&&(clipId==CL_yLean||clipId==CL_yMop)))))');
 }else if(new URLSearchParams(globalThis.location?.search||'').get('stride200')==='1')poseCode=poseCode.replace('min(v*dt/stepLen,dt*3.)','min(v*dt/stepLen,select(dt*3.,max(dt*3.,min(dt*8.,.35)),rate>3.&&!routing&&!rear&&!atFence&&!away&&clipId<0.&&(k<3u||k==5u)))');
 if(new URLSearchParams(globalThis.location?.search||'').get('pace201')==='1')poseCode=poseCode.replace("  if(want>1.2*scale){want=max(1.2*scale,want*mix(","  // Pace201. F[14].w is the unused fourth lane of shotSubject.\n  if(F[14].w>.5&&rate>3.&&rel>1.&&want>1.8*scale&&!routing&&!rear&&!atFence&&!away&&clipId<0.&&(k<3u||k==5u)){\n   let room201=max(0.,4.1*scale*(.86+.14*seed)*rel-want);\n   let amp201=min(min(1.4,.14*want),room201)*smoothstep(1.,2.,rel)*smoothstep(1.8,3.,want/scale);\n   want+=amp201*sin(F[6].w*(2.3+1.1*seed)+seed*67.);\n  }\n  if(want>1.2*scale){want=max(1.2*scale,want*mix(");
 if(cue41)poseCode=cue41.augment(poseCode);
 const module=device.createShaderModule({code:poseCode,label:'pose.951'});
 const errs=(await module.getCompilationInfo()).messages.filter(x=>x.type==='error');
 if(errs.length)throw Error(errs.slice(0,8).map(x=>'pose:'+x.lineNum+':'+x.linePos+' '+x.message).join('\n'));
 const layout=device.createBindGroupLayout({entries:['uniform','read-only-storage','read-only-storage','read-only-storage','storage','storage','storage','image','image','sampler','image',...(cue41?['storage']:[]),...(cue41?.windows?['uniform']:[])].map((type,binding)=>({
   binding,visibility:GPUShaderStage.COMPUTE,...(type==='image'?{texture:{}}:type==='sampler'?{sampler:{type:'filtering'}}:{buffer:{type,hasDynamicOffset:binding===0}})
 }))});
 const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[layout]});
 const [scatter,advance,project110]=await Promise.all(['scatter','advance','project110'].map(entryPoint=>device.createComputePipelineAsync({label:'pose.'+entryPoint,layout:pipelineLayout,compute:{module,entryPoint}})));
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
 const instBytes134=C.tInst.value.image.data.byteLength;
 let inst=seeds134?.(C.tInst.value),shared134=!!inst;
 if(!inst)inst=alloc('inst',instBytes134);
 if(seeds134)stats.sharedSeedBytes134=shared134?instBytes134:0;
 // The PV variant uses 130 steps. Reserve one dt=0 pre-cut pose too.
 const warmCap58=warmSteps===60?130:warmSteps;
 const stride=3584,params=new Float32Array(stride*(warmCap58+3)/4);
 const frame=alloc('globals',params.byteLength,B.UNIFORM);
 // Four cohorts per exact 16-bit integer. No subnormal, NaN or endian-dependent bitcasts.
 const cutoffFight=Math.fround(.3);
 let fightPacked;
 function flagsAt(x,j){
  return (x[j]>cutoffFight)|((x[j+1]>cutoffFight)<<1)|((x[j+2]>cutoffFight)<<2)|((x[j+3]>.5)<<3);
 }
 function packFight(x,force){
  if((x.length&63)!==0||!x.length)throw Error('Unexpected pose fight capacity');
  const n=x.length>>>4;
  if(fightPacked?.length!==n){fightPacked=new Float32Array(n);force=true}
  let diff=0;
  for(let i=0,j=0;i<n;i++,j+=16){
   const next=flagsAt(x,j)|(flagsAt(x,j+4)<<4)|(flagsAt(x,j+8)<<8)|(flagsAt(x,j+12)<<12);
   diff|=fightPacked[i]^next;fightPacked[i]=next;
  }
  const write=force||diff!==0;
  fightMeter.updates++;if(write)fightMeter.writes++;
  fightMeter.savedBytes+=x.byteLength-(write?fightPacked.byteLength:0);
  return write?fightPacked:null;
 }
 const inputs=['cohortMap','crowdMap','footMap','tFight','tDuel','tAgM','tAg'];
 // Stable texture row: two RGBA32 words per cohort. The producer reserves twice as many.
 // Count once per topology change. Malformed or larger rosters keep the full path.
 let duelFloats=null,duelVersion=-1,duelInst;
 let lastOb,lastObVersion=-1,lastInst,lastVersion=-1,dyn,bg,versions=[],starts=[],lengths=[],prevScene,freshId,boot=true;
 // CPU keeps the original [group][age][64][4]. GPU-only [age][group][64][4].
 // Numeric generation checks are deliberately conservative. gG can re-seed
 // individual cohorts across every row without changing the current head.
 const meter94=ring94?(stats.crowdRing={full:0,partial:0,skipped:0,rows:0,writes:0,bytes:0,savedBytes:0}):null;
 let pack94,words94,src94;
 function sendCrowd94(tx,prev){
  const data=tx.image.data,n=data.length;
  if(!n||n%(13*256)!==0||tx.image.width!==64||tx.image.height*256!==n)throw Error('Unexpected crowd row shape');
  const row=n/13,head=C.crowdHead.value,time=C.crowdTime.value,phase=C.crowdPhase.value;
  params[159*4+1]=row/4;
  const same=prev&&prev.tex===tx&&src94===data&&pack94.length===n&&!boot&&freshId===T.freshId&&prevScene===T.bound;
  if(same&&prev.ver===tx.version&&prev.head===head&&time>=prev.time){
   prev.phase=phase;prev.time=time;meter94.skipped++;return;
  }
  if(!pack94||pack94.length!==n)pack94=new Uint32Array(n);
  if(src94!==data){src94=data;words94=new Uint32Array(data.buffer,data.byteOffset,n)}
  const step=same?(head-prev.head+13)%13:0;
  const dt=same?time-prev.time:0;
  const partial=same&&Number.isSafeInteger(tx.version)&&tx.version===prev.ver+1&&
   Number.isInteger(head)&&head>=0&&head<13&&Number.isInteger(prev.head)&&prev.head>=0&&prev.head<13&&
   step>=1&&step<=3&&time>0&&dt>0&&dt<=1.00000001&&
   phase>=0&&phase<1&&prev.phase>=0&&prev.phase<1&&Math.abs(dt/.45+prev.phase-phase-step)<1e-5;
  const lo=partial?(prev.head+1)%13:0,count=partial?step:13,first=Math.min(13-lo,count);
  function emit(start,len){
   for(let k=start;k<start+len;k++){
    let a=k*256,b=k*row;
    for(let end=b+row;b<end;b+=256,a+=13*256)pack94.set(words94.subarray(a,a+256),b);
   }
   queue.writeBuffer(dyn,starts[1]+start*row*4,pack94,start*row,len*row);
   meter94.writes++;
  }
  emit(lo,first);if(count>first)emit(0,count-first);
  const bytes=count*row*4;
  stats.uploads.crowdMap=bytes;stats.writeBytes+=bytes;
  if(partial)meter94.partial++;else meter94.full++;
  meter94.rows+=count;meter94.bytes+=bytes;meter94.savedBytes+=data.byteLength-bytes;
  versions[1]={tex:tx,ver:tx.version,head,time,phase};
 }
 // cohortSplit54 uses the existing roster allocation. Keep the CPU/WebGL AoS.
 // Packed [state vec4 x n] [path + pose vec4 x n]. Only AG owns partial writes.
 const meter54=split54?(stats.cohortSplit54={full:0,partial:0,skipped:0,bytes:0,savedBytes:0,forced:0}):null;
 let map54,src54,bits54,pack54,hot54;
 function release54(){
  if(map54&&map54._hot54===hot54)delete map54._hot54;
  map54=src54=bits54=pack54=hot54=null;
 }
 function sendCohort54(tx,prev){
  const data=tx.image.data,n=data.length/12;
  if(!n||n%64||tx.image.width!==192||tx.image.height*64!==n||starts[0]!==0)throw Error('Unexpected cohortMap shape');
  params[4*8]=n; // F[8].x becomes the base of path/pose, in vec4 units.
  const valid=prev&&prev.tex===tx&&map54===tx&&tx._hot54===hot54&&src54===data&&
   bits54.length===data.length&&!boot&&freshId===T.freshId&&prevScene===T.bound;
  if(valid&&prev.ver===tx.version){meter54.skipped++;return}
  const partial=valid&&Number.isSafeInteger(tx.version)&&tx.version===prev.ver+1&&hot54.version===tx.version;
  if(!partial){
   if(map54!==tx||src54!==data||bits54.length!==data.length||tx._hot54!==hot54){
    release54();
    map54=tx;src54=data;bits54=new Uint32Array(data.buffer,data.byteOffset,data.length);
    pack54=new Uint32Array(data.length);
    hot54=tx._hot54={values:new Float32Array(pack54.buffer,0,n*4),version:-1};
   }
   for(let i=0,j=0,k=n*4;i<data.length;i+=12,j+=4,k+=8){
    pack54[j]=bits54[i+8];pack54[j+1]=bits54[i+9];pack54[j+2]=bits54[i+10];pack54[j+3]=bits54[i+11];
    pack54[k]=bits54[i];pack54[k+1]=bits54[i+1];pack54[k+2]=bits54[i+2];pack54[k+3]=bits54[i+3];
    pack54[k+4]=bits54[i+4];pack54[k+5]=bits54[i+5];pack54[k+6]=bits54[i+6];pack54[k+7]=bits54[i+7];
   }
   hot54.version=-1;
  }
  const words=partial?n*4:data.length,bytes=words*4;
  queue.writeBuffer(dyn,0,pack54,0,words);
  stats.uploads.cohortMap=bytes;stats.writeBytes+=bytes;meter54.bytes+=bytes;
  if(partial){meter54.partial++;meter54.savedBytes+=data.byteLength-bytes}
  else{meter54.full++;if(prev&&prev.tex===tx&&prev.ver===tx.version)meter54.forced++}
  versions[0]={tex:tx,ver:tx.version};
 }
 function updateInputs(){
  const arr=inputs.map(k=>C[k]?.value);
  if(arr.some(a=>!(a?.image?.data instanceof Float32Array)))throw Error('pose missing map '+inputs.find((k,i)=>!arr[i]?.image?.data));
  const resize=!dyn||arr.some((v,i)=>v.image.data.length!==lengths[i]);
  const tx=C.tInst.value;
  // skin.sync runs before pose.compute. Rebind on roster/clan replacement.
  // An independent texture version change permanently restores the owned path.
  const active134=shared134?seeds134(tx):inst;
  const rebind134=active134!==inst;
  if(rebind134){
   if(tx.image.data.byteLength!==instBytes134||Rt!==u.uCount.value)throw Error('pose roster size changed');
   inst=active134||alloc('inst',instBytes134);
   if(!active134){shared134=false;stats.sharedSeedBytes134=0;lastInst=null;}
  }
  if(resize){
   let bytes=0;lengths=arr.map(a=>a.image.data.length);starts=arr.map(a=>{const first=bytes;bytes+=a.image.data.byteLength;return first});
   dyn?.destroy();dyn=alloc('roster',bytes+(warmSteps?arr[6].image.data.byteLength:0));versions=[];
  }
  if(resize||rebind134){
   const group110=dst=>device.createBindGroup({layout,entries:[{buffer:frame,size:stride},{buffer:inst,size:instBytes134},...[dyn,demBuf,buffer,dst,preview192&&dst===view110?prior:cells].map(buffer=>({buffer})),levee,water,sampler,obView,...(cue41?[cue41.resource]:[]),...(cue41?.windows?[cue41.windows]:[])].map((resource,binding)=>({binding,resource}))});
   bg=group110(prior);displayBG=group110(view110);
  }
  if(tx!==lastInst||tx.version!==lastVersion){
   if(tx.image.data.byteLength!==instBytes134||Rt!==u.uCount.value)throw Error('pose roster size changed');
   if(!shared134){queue.writeBuffer(inst,0,tx.image.data);stats.staticBytes+=instBytes134;}
   lastInst=tx;lastVersion=tx.version;boot=true;
  }
  if(resize||duelFloats===null||duelVersion!==tx.version||duelInst!==tx){
   dirty104=true;
   const ids=tx.image.data,cap=lengths[3]/4;
   let valid=ids.length>=Rt*8 && ids instanceof Float32Array && Number.isInteger(cap) && cap>0 && lengths[4]===cap*16;
   // Reuse the existing roster validation walk. Unknown layouts keep the original copy.
   let last104=-1;
   if(reuse104)bins104=valid&&lengths[5]===4*cap?new Uint32Array(2*cap):null;
   for(let id=0;valid&&id<Rt;id++){
    const g=ids[id*8+4];
    if(!(g<cap&&Number.isInteger(g)))valid=false;
    else if(bins104&&g>=0){
     if(g<last104)bins104=null;
     else{
      if(g!==last104){bins104[2*g]=id;last104=g}
      bins104[2*g+1]=id+1;
     }
    }
   }
   if(!valid)bins104=null;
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
   if(split54&&i===0){sendCohort54(tx,prev);return}
   if(ring94&&i===1){sendCrowd94(tx,prev);return}
   if(prev&&prev.tex===tx&&prev.ver===tx.version)return;
   let values=tx.image.data;
   if(useFight&&i===3){
    values=packFight(values,!prev||prev.tex!==tx||boot||freshId!==T.freshId||prevScene!==T.bound);
    if(!values){versions[i]={tex:tx,ver:tx.version};return}
   }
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
 // Run once after a scripted hidden pre-roll. Before the next submit the
 // live cut can repack tAg in-place, including the extra slot of a lead.
 // The reserved tail of roster has the same 512 x 3 page addressing as tAg.
 let castPrime58=null,serial58=0;
 const captureEye=()=>{serial58++;movementEye.copy(T.E.uCam.value)};
 function clearCast58(){castPrime58=null}
 function primeCast58(cast){
  if(!warmSteps)return;
  const tex=C.tAg.value,map=C.tAgM.value;
  castPrime58={cast,tex,map,mapVer:map.version,fresh:T.freshId,scene:T.bound,serial:serial58,
    data:tex.image.data.slice(),clock:C.uAct.value,eye:movementEye.clone(),lead:C.uLeadAg.value.clone(),
    subject:C.shotSubject.value.clone(),see:u.uSee.value.clone(),view:u.uEye.value.clone(),
    crowd:u.uCrowd.value,ob:u.uOb.value.clone(),rate:u.uRate.value,vmax:u.uVmax.value};
 }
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
  params[39]=+reset;params[158*4]=epoch;params[158*4+1]=reset?0:1;params[159*4]=u.uVmax.value;params[159*4+2]=u.uBanner253?.value??0;
  write(10,C.uScale.value);
  vec(13,u.uOb.value);vec(14,C.shotSubject.value);params[59]=u.uPace201?.value??0;vec(15,u.uEye.value);
  u.uSee.value.toArray(params,64);
  for(let j=0;j<64;j++){vec(20+j,u.uCamp.value[j]);vec(160+j,u.uGap203.value[j]);}
  write(84,u.uFnA.value);new Int32Array(params.buffer,92*16,4).set(u.uFnI.value);
  write(93,escort190?(u.uMarchP?.value??u.uLeadP.value):u.uLeadP.value);vec(157,C.uLeadAg.value);
  const c58=castPrime58;castPrime58=null;
  const pre58=reset&&c58&&serial58!==c58.serial&&T.agents?.stage===c58.cast&&T.bound===c58.scene&&
   c58.fresh===T.freshId&&c58.tex===C.tAg.value&&c58.data.length===lengths[6]&&
   c58.map===C.tAgM.value&&c58.mapVer===C.tAgM.value.version?c58:null;
  const warm58=warmSteps===60&&Number.isInteger(T.warm)&&T.warm>0?
   Math.min(warmCap58,T.warm):warmSteps;
  const extra=reset&&warm58?warm58+1+(pre58?1:0):0;
  if(extra){
   const tail58=starts[6]+lengths[6]*4;
   if(pre58){
    queue.writeBuffer(dyn,tail58,pre58.data);stats.writeBytes+=pre58.data.byteLength;
    stats.uploads.tAgPre58=pre58.data.byteLength;stats.preRolls58=(stats.preRolls58||0)+1;
   }
   const eye58=pre58?pre58.eye:movementEye;
   const end58=pre58?pre58.clock:C.uActP.value;
   for(let j=1;j<=extra;j++){
    const start=j*stride/4;
    params.copyWithin(start,0,stride/4);
    params[start+28]=end58-.05*Math.max(0,warm58+1-j);
    params[start+29]=j===1?0:.05;params[start+30]=1;params[start+39]=+(j===1);params[start+159*4]=9;if(cue41?.windows)params[start+159*4+3]=1;
    const paused58=pre58&&j===extra;
    if(pre58){
     params[start+38]=tail58/16;params[start+7]=pre58.crowd;
     eye58.toArray(params,start+16);pre58.ob.toArray(params,start+52);
     pre58.subject.toArray(params,start+56);pre58.view.toArray(params,start+60);
     pre58.see.toArray(params,start+64);pre58.lead.toArray(params,start+157*4);
     if(paused58){params[start+29]=0;params[start+30]=pre58.rate;params[start+159*4]=pre58.vmax}
    }
    params[start+20]=Math.round(eye58.x/2.4)*2.4;
    params[start+21]=Math.round(eye58.z/2.4)*2.4;
    params[start+22]=j>1&&!paused58&&grid&&eye58.y-globalThis.__g.heightAt(eye58.x,eye58.z)<90?1:0;
   }
   params[39]=0;
  }
  if(preview192)params[63]=+(reuse104&&!reset&&prior191&&count104>=0);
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
  // Scatter recreates the raw history on the next step. Save the displayed history for motion vectors.
  if(reuse104){history104(enc,reset);prior191=preview192&&params[62]<0;}
  else if(reset)enc.clearBuffer(prior);else enc.copyBufferToBuffer(view110,0,prior,0,48*Rt);
  const viewPass=enc.beginComputePass({label:'pose.display'});
  viewPass.setBindGroup(0,displayBG,[0]);viewPass.setPipeline(project110);
  viewPass.dispatchWorkgroups(Math.ceil((Rt+1)/64));viewPass.end();T.didPose112();
  stats.frames++;stats.steps+=1+extra;prevScene=T.bound;freshId=T.freshId;boot=false;
 }
 return {buffer:view110,raw110:buffer,get inst(){return inst},instBytes134,captureEye,primeCast58,clearCast58,groundData:{demBuf,levee,water,mapScale,sampler},previous:prior,compute,stats,reset(){boot=true},destroy(){if(split54)release54();for(const r of garbage)r.destroy()}};
}
