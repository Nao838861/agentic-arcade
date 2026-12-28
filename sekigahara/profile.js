// Optional K31 collector. No image copies. The last frame triggers one timestamp buffer transfer only when enabled.
export function installCollector(game){
 const {eng:E,troops:T,camera:C}=game;
 const timing=globalThis.__direct;
 let recording=false;
 globalThis.measure951=async function measure951(count=120,pre=24){
  if(recording||count<1||count>256||pre<0)throw Error("Use 1-256 frames, one run at a time");
  recording=true;
  const orig=E.render,rows=[],scene=globalThis.__sim,first=scene().t;
  let n=0,done,prev=0;
  const runPose=T.runPose,lod=T.lod,tick=T.agents.tick;
  const events=()=>({poseWall:0,poseN:0,aiWall:0,aiN:0,lodWall:0,lodN:0});
  let stage=events();
  const instrumentStage=(fn,name)=>function(...args){
   const a=performance.now();try{return fn.apply(this,args)}finally{stage[name+'Wall']+=performance.now()-a;stage[name+'N']++}
  };
  T.runPose=instrumentStage(runPose,'pose');T.lod=instrumentStage(lod,'lod');T.agents.tick=instrumentStage(tick,'ai');
  const wait=new Promise(r=>done=r);
  if(pre===0)timing?.startProfile(count);
  const timeout=setTimeout(()=>done(false),180000);
  E.render=function(...args){
   const a=performance.now(),gpuBefore=timing?.info.frames;
   const result=orig.apply(this,args),end=performance.now();
   if(n>=pre)rows.push({frame:E.frame,sim:scene().t,engineRenderMs:end-a,delta:prev?a-prev:null,direct:!!(timing&&timing.info.frames!==gpuBefore),individuals:T.agents.count,cam:C.position.toArray(),...stage,transfers:timing?{...timing.info.bridge}:null,epoch:timing?.info.epoch,writes:timing?.info.pose?.writeBytes});
   stage=events();
   n++;prev=a;
   if(n===pre)timing?.startProfile(count);
   if(n===pre+count)done(true);
   return result;
  };
  let ok;
  try{ok=await wait}finally{E.render=orig;clearTimeout(timeout);T.runPose=runPose;T.lod=lod;T.agents.tick=tick;recording=false}
  const profile=await timing?.finishProfile();
  const pct=a=>{a=a.filter(Number.isFinite).sort((x,y)=>x-y);return [.5,.95].map(t=>a[Math.floor(t*(a.length-1))])};
  const cost={};
  for(const key of ['poseWall','aiWall','lodWall','engineRenderMs','delta'])cost[key]=pct(rows.map(r=>r[key]));
  cost.purePose=pct(rows.map(r=>r.poseWall-r.aiWall));
  // engineRender may include lod and the WebGPU submission, never add them as independent durations.
  cost.poseAndRender=pct(rows.map(r=>r.poseWall+r.engineRenderMs));
  const result={ok,cost,quality:E.Q.name,cameraStart:first,cameraEnd:scene().t,pre,rows,profile,direct:timing?.info,frameMs:pct(rows.map(r=>r.delta)),renderMs:pct(rows.map(r=>r.engineRenderMs)),gpuPassMs:profile?.timing?profile.passes.map((k,i)=>[k,pct(profile.rows.map(r=>r.gpuMs[i]))]):null};
  globalThis.last951=result;
  console.info('951',result);return result;
 };
 globalThis.save951=()=>{
  if(!globalThis.last951)throw Error("Run measure951 first");
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(globalThis.last951)],{type:'application/json'}));
  a.download='951-'+(timing?'direct':'gl')+'-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 };
}
