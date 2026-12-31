// S11 atlas cache. Desktop only. The sole DB is ours; never clear origin storage.
const DB='sekigahara-s11-atlas-129',STORE='strips',W=576,H=208,SIZE=W*H*8,LIMIT=316*1024; // 4 KiB per slot reserved for record headers.
const MIN_FREE=128*1024**2; // Conservative origin headroom, never request persistence.
async function enough(){
 try{
  const {quota,usage}=await bounded(navigator.storage.estimate(),300);
  return Number.isFinite(quota)&&Number.isFinite(usage)&&usage>=0&&quota-usage>=MIN_FREE;
 }catch{return false}
}
const now=()=>performance.now(),delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
const textHash=s=>digest(new TextEncoder().encode(s));
function bounded(task,ms=200){
 let id;
 return Promise.race([task,new Promise((_,fail)=>id=setTimeout(()=>fail(Error('timeout')),ms))]).finally(()=>clearTimeout(id));
}
async function version(d,world,source,cams){
 const info=d.adapterInfo||globalThis.__g.eng.r.adapter93.info;
 // Include actual geometry, texture source and procedural leaf code. Fail closed on unknown input.
 const script=Array.from(document.scripts).find(s=>!s.src&&s.text.includes('function PP(n){'));
 const code=script?.text||'',p=code.indexOf('function PP(n){'),end=code.indexOf('const x8=',p);
 const grain=globalThis.GROUND_DETAIL;
 if(p<0||end<=p||end-p>20000||!grain?.startsWith('data:image/')||grain.length>4194304)throw Error('source');
 const values=['s11.129.1',W,H,info.vendor,info.architecture,navigator.userAgent,source,code.slice(p,end),await textHash(grain),await digest(cams)];
 const attrs=[];
 for(const item of world.treeMesh)if(item.l===0){
  const g=item.m.geometry;values.push(item.k);
  for(const a of [g.attributes.position,g.attributes.normal,g.attributes.uv,g.attributes.ak,g.index])attrs.push(digest(a.array));
  if(item.k===0)for(const k of ['tLeaf','tGrain']){
   const t=item.m.material.uniforms[k].value;
   values.push(t.image.width,t.image.height,t.flipY,t.premultiplyAlpha,t.anisotropy);
  }
 }
 if(attrs.length!==20)throw Error('trees');
 return textHash(JSON.stringify(values.concat(await Promise.all(attrs))));
}
function openDB(){
 return new Promise((ok,fail)=>{
  const req=indexedDB.open(DB,1);let closed=false;
  const stop=()=>{closed=true;clearTimeout(timer);fail(Error('DB unavailable'))},timer=setTimeout(stop,250);
  req.onblocked=req.onerror=stop;
  req.onupgradeneeded=()=>req.result.createObjectStore(STORE);
  req.onsuccess=()=>{clearTimeout(timer);const db=req.result;if(closed)return db.close();db.onversionchange=()=>db.close();ok(db)};
 });
}
function request(db,write,fn,signal){
 return new Promise((ok,fail)=>{
  const tx=db.transaction(STORE,write?'readwrite':'readonly');
  let req;
  const cancel=()=>{try{tx.abort()}catch{}};
  const clear=()=>signal?.removeEventListener('abort',cancel);
  tx.oncomplete=()=>{clear();ok(req?.result)};tx.onabort=()=>{clear();fail(tx.error||Error('aborted'))};
  if(signal?.aborted)return cancel();
  signal?.addEventListener('abort',cancel,{once:true});
  try{req=fn(tx.objectStore(STORE))}catch(e){tx.abort();fail(e)}
 });
}
async function unpack(rec){
 if(!(rec.z instanceof ArrayBuffer)||rec.z.byteLength>LIMIT)throw Error('size');
 const reader=new Blob([rec.z]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
 const data=new Uint8Array(SIZE);let off=0;
 try{
  while(true){
   const {value,done}=await reader.read();if(done)break;
   if(off+value.length>SIZE)throw Error('overflow');
   data.set(value,off);off+=value.length;
  }
 }finally{reader.cancel().catch(()=>{})}
 if(off!==SIZE||await digest(data)!==rec.sha)throw Error('checksum');
 return data;
}
function origin(i){return [(i%4)*W,(i>>2)*H]}
async function readStrip(d,pair,i,signal){
 // Isolate optional staging failures; never hold an error scope across an await.
 let buf,errors;
 const cancel=()=>buf?.destroy();
 signal.addEventListener('abort',cancel,{once:true});
 try{
  d.pushErrorScope('out-of-memory');d.pushErrorScope('validation');
  try{
   buf=d.createBuffer({size:SIZE,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
   const enc=d.createCommandEncoder();
   pair.forEach((texture,k)=>enc.copyTextureToBuffer({texture,origin:origin(i)},{buffer:buf,offset:k*SIZE/2,bytesPerRow:W*4},[W,H]));
   d.queue.submit([enc.finish()]);
  }finally{errors=Promise.all([d.popErrorScope(),d.popErrorScope()]);errors.catch(()=>{})}
  const [,result]=await bounded(Promise.all([buf.mapAsync(GPUMapMode.READ),errors]),750);
  if(signal.aborted||result.some(Boolean))throw Error('readback');
  return buf.getMappedRange().slice(0)
 }finally{signal.removeEventListener('abort',cancel);buf?.destroy()}
}
function idle(){
 return new Promise(ok=>requestAnimationFrame(()=>requestIdleCallback(slot=>ok(slot.timeRemaining()>=6))));
}
async function save(d,pair,missing,v,stats,signal,observed){
 const stopped=()=>signal.aborted;
 if(!missing.length||!navigator.locks||!globalThis.Worker||!globalThis.CompressionStream||!globalThis.requestIdleCallback)return;
 const start=document.getElementById('start');
 const safe=()=>!stopped()&&document.visibilityState==='visible'&&start?.isConnected&&!start.hidden&&!globalThis.__g?.play?.playing;
 const ready=()=>globalThis.__directInit&&globalThis.__direct?.active()&&!document.getElementById('loading');
 const end=now()+60000;
 while(safe()&&!ready()&&now()<end)await delay(250);
 if(!safe()||!ready())return;
 // Never enqueue a capture behind an unfinished atlas or first title render.
 // Only this optional background task waits, never the start handler.
 if(d.queue?.onSubmittedWorkDone)await bounded(d.queue.onSubmittedWorkDone(),15000);
 if(!safe()||!ready())return;
 await delay(750);
 if(!safe()||!ready())return;
 await navigator.locks.request(DB,{ifAvailable:true},async lock=>{
  if(!lock||!safe()){stats.stop='busy';return}
  if(!await enough()||!safe()){stats.stop='capacity or start';return}
  let worker,db,cancelJob;
  const kill=()=>{worker?.terminate();worker=null;cancelJob?.(Error('cancelled'))};
  signal.addEventListener('abort',kill,{once:true});
  try{
   db=await openDB();
   for(const i of missing){
    if(!safe()||!Number.isInteger(i)||i<0||i>=64)return;
    if(stats.saved&&stats.saved%8===0&&!await enough()){stats.stop='capacity';return}
    // Web Lock is held: don't overwrite a slot refreshed by a competing tab.
    const before=observed.get(i);
    const cur=await bounded(request(db,false,s=>before?s.get(i):s.getKey(i)));
    if(before?(cur?.v!==before.v||cur?.sha!==before.sha):cur!==undefined)continue;
    const until=Math.min(end,now()+2500);
    while(safe()&&ready()&&now()<until){
     if(await bounded(idle(),1500))break;
     stats.idleSkips=(stats.idleSkips||0)+1;
     await delay(80);
    }
    if(!safe()||!ready()||now()>=until){stats.stop='start or busy';return}
    if(!worker)worker=new Worker(import.meta.url,{type:'module'});
    const raw=await readStrip(d,pair,i,signal);
    if(!safe())return;
    const part=await bounded(new Promise((ok,fail)=>{
     cancelJob=fail;
     worker.onmessage=({data})=>data.error?fail(Error('codec')):ok(data);
     worker.onerror=()=>fail(Error('worker'));
     worker.postMessage(raw,[raw]);
    }),2000);cancelJob=null;
    if(!safe())return;
    if(part.z instanceof ArrayBuffer&&part.z.byteLength<=LIMIT&&part.sha?.length===64){
     await bounded(request(db,true,s=>s.put({v,i,z:part.z,sha:part.sha},i),signal),1000);
     stats.saved++;stats.savedBytes+=part.z.byteLength
    }
    await delay(75);
   }
  }finally{signal.removeEventListener('abort',kill);kill();db?.close()}
 });
}
// Only this module's dedicated worker runs the compressor.
if(typeof DedicatedWorkerGlobalScope!=='undefined'&&self instanceof DedicatedWorkerGlobalScope){
 self.onmessage=async({data})=>{
  try{
   const sha=await digest(data),z=await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
   self.postMessage({z,sha},[z])
  }catch{self.postMessage({error:true})}
 };
}
export async function restore(d,pair,world,source,cams,stats){
 const started=now(),hits=new Set(),missing=[],observed=new Map();
 const info=stats.cache129={hits:0,saved:0,savedBytes:0,invalid:0};
 let db,v,stopped=false;const ctl=new AbortController();
 try{
  if(!globalThis.crypto?.subtle||!globalThis.DecompressionStream)throw Error('unsupported');
  if(!await enough()){info.stop='capacity';throw Error('capacity')}
  v=await bounded(version(d,world,source,cams),350);db=await openDB();
  const keys=await bounded(request(db,false,s=>s.getAllKeys(IDBKeyRange.bound(0,63),64)));
  for(const i of keys){
   if(!Number.isInteger(i))continue;
   if(now()-started>1000){stopped=true;break}
   const rec=await bounded(request(db,false,s=>s.get(i)));
   if(rec)observed.set(i,{v:rec.v,sha:rec.sha});
   if(!rec||rec.v!==v||rec.i!==i)continue;
   let data;
   try{data=await bounded(unpack(rec))}catch{info.invalid++;continue}
   pair.forEach((texture,k)=>d.queue.writeTexture({texture,origin:origin(i)},data.subarray(k*SIZE/2,(k+1)*SIZE/2),{bytesPerRow:W*4},[W,H]));
   hits.add(i);info.hits++;
  }
 }catch{stopped=true;info.unavailable=true}
 finally{db?.close();info.lookupMs=now()-started}
 for(let i=0;i<64;i++)if(!hits.has(i))missing.push(i);
 const stop=()=>{stopped=true;ctl.abort()};
 return {hits,stop,later(){
  if(stopped||!missing.length)return;
  const signal=ctl.signal,start=document.getElementById('start');
  window.addEventListener('pagehide',stop,{once:true,signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal});
  document.getElementById('startBtn')?.addEventListener('click',stop,{once:true,capture:true,signal});
  const watch=new MutationObserver(()=>{if(start.hidden)stop()});
  if(start)watch.observe(start,{attributes:true,attributeFilter:['hidden']});
  signal.addEventListener('abort',()=>watch.disconnect(),{once:true});
  save(d,pair,missing,v,info,signal,observed).catch(()=>{if(!signal.aborted)info.saveFailed=true})
   .finally(()=>{if(signal.aborted)info.cancelled=true;stop();info.finished=true});
 }};
}
