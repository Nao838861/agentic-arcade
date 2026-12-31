// One controller per view. Times are milliseconds for the SAME completed source frame.
// cpu is full JS frame work, not send time or rAF spacing. This is not an FPS meter.
// Feed only completed samples. Block waits/disjoint data, cuts, pauses and resizing.
// Invalidate outstanding tickets on reset. A repeated level cannot identify a new scene.
// CPU source time, GPU execution time and asynchronous delivery age are distinct.
// Give a result through frame +10 to arrive. Never extend validity across a cut or tier.
const maxLag54=10, cadence54=3;
export function makeRate34({target,levels,windowed=false}={}) {
  if (target!==30 && target!==60) throw RangeError('target must be 30 or 60')
  if (!Number.isSafeInteger(levels) || levels<1) throw RangeError('invalid level count')

  const budget=1000/target
  const maxGap=Math.max(16,Math.ceil(target/3))
  const settle=Math.ceil(target/2)
  const isFrame=f=>Number.isSafeInteger(f) && f>=0
  const validTime=t=>Number.isFinite(t) && t>0 && t<=250
  let current, last, latest, resume, direction, votes, first, lastPromotion, upAfter

  const times=windowed?new Float64Array(12):null
  let count,cheap

  function clear() {
    count=cheap=0
    direction=0
    votes=0
    first=-1
    return current
  }

  function reset(level=0) {
    if (!Number.isSafeInteger(level) || level<0 || level>=levels) throw RangeError('invalid level')
    current=level
    last=latest=-1
    resume=upAfter=0
    lastPromotion=-Infinity
    return clear()
  }

  function sample(input) {
    if (!input) return clear()
    const {frame,level,gpu,cpu,blocked,eligible,latestFrame=frame}=input
    // Ignore late completions, even when they belong to an old resolution.
    // Without a receive-frame number the caller must reject absolute age itself.
    if (level!==current || !isFrame(frame) || frame<=last ||
        !isFrame(latestFrame) || frame>latestFrame) return current
    latest=Math.max(latest,latestFrame)
    if (latest-frame>maxLag54) return current
    if (last>=0 && frame-last>maxGap) clear()
    last=frame
    if (eligible!==true || blocked || frame<resume ||
        !validTime(gpu) || !validTime(cpu)) return clear()

    let up
    if (windowed) {
      // Twelve independent results span three cycles of the common 4-sample pattern.
      // CPU-limited or invalid frames cannot complete a partially filled window.
      if (cpu>.95*budget || (gpu>=budget && gpu<1.15*cpu)) return clear()
      times[count++%12]=Math.min(gpu,1.25*budget)
      cheap=current>0 && frame>=upAfter && gpu<=.90*budget && cpu<=.88*budget ? cheap+1 : 0
      if (count<12) return current
      let sum=0,peak=0,over=0
      for (let i=0;i<12;i++) {
        const v=times[i]
        sum+=v
        peak=Math.max(peak,v)
        if (v>budget) ++over
      }
      // Ignore the largest value for a downstep. Require both sustained pressure
      // and an over-budget majority. Recovery needs two full windows of headroom.
      const down=current<levels-1 && over>=7 && sum-peak>=11*1.01*budget
      up=cheap>=24 && sum<=12*.82*budget
      if (!down && !up) return current
      direction=down?1:-1
    } else {
      // Lower only under sustained GPU pressure with CPU headroom. A second
      // lower threshold makes restoring detail intentionally slower.
      const down=current<levels-1 && gpu>=1.05*budget &&
                 cpu<=0.95*budget && gpu>=1.15*cpu
      up=current>0 && frame>=upAfter && gpu<=0.70*budget && cpu<=0.88*budget
      const wanted=down?1:up?-1:0
      if (!wanted) {
        votes-=2
        return votes<=0 ? clear() : current
      }
      if (wanted!==direction) {
        first=frame
        direction=wanted
        votes=0
      }
      ++votes
      // Require both enough observations and enough source time. Frame numbers
      // count renders, not simulation time, which can pause or change speed.
      if (votes<(down?8:16) || frame-first+1<(down?Math.ceil(target*0.3):target)) return current
    }
    if (up) lastPromotion=latest
    else if (latest-lastPromotion<=2*target) {
      // A quality probe failed. Avoid cycling at a sharp level boundary.
      upAfter=latest+4*target
      lastPromotion=-Infinity
    }
    current+=direction
    resume=latest+settle+1
    return clear()
  }

  reset()
  return {reset,sample}
}

// Early TAAU only. The selected input is a hard ceiling, never altered in E.b.
// Permit only reduced, aligned 16:9 presets. Display and both history dimensions
// remain independent. Reserve a conservative margin for mip/RT alignment.
export function tiers34(b,name,w,h) {
 const a=b.aaTune;
 if(a){
  if(!a.fps||!b.early||!b.up||a.viewW!==w||a.viewH!==h||
     b.W!==a.historyW||b.H!==a.history||!['高','最高','極'].includes(name))return [];
  return a.sizes.map(({w,h})=>({w,h}));
 }
 if(!b.early||!b.up||w!==3840||h!==2160||b.W<b.w||b.H<=b.h||
    b.w*9!==b.h*16||b.W*9!==b.H*16)return [];
 const min=({'高':612,'最高':630,'極':720})[name]||Infinity;
 const low=Math.max(min,Math.ceil(b.h*.75/18)*18);
 const out=[b.h];
 if(low<b.h){
  const middle=Math.round((b.h+low)/36)*18;
  if(middle<b.h&&middle>low)out.push(middle);
  out.push(low);
 }
 // Extra resident surfaces only. 24 B G+depth, 8 HDR, 8 early lens,
 // ~5.34 bloom, AO, smoke and volume, and allowance for tile alignment.
 const bytes=a=>a.slice(1).reduce((v,y)=>v+y*y*16/9*64,0);
 while(bytes(out)>96*1048576)out.splice(1,1);
 return out.map(y=>({w:y*16/9,h:y}));
}

export function createAdaptive(d,info,defaultTarget) {
 let target=defaultTarget;
 const opt54=new URLSearchParams(globalThis.location?.search||'').getAll('drsWindow');
 const windowed=!opt54.length||(opt54.length===1&&opt54[0]==='1');
 const B=GPUBufferUsage;
 const s=info.drs={target,reason:'no-early-TAAU',samples:0,missed:0,changes:0,
  level:0,bytes:0,slowSubmit:0,stale:0,topFrames:0,
  maxLag:maxLag54,expired:0,obsolete:0,reordered:0,peakDelay:0,
  saturated:false,saturationEvents:0,overFloor:0,overMs:0};
 if(windowed)s.windowed=true;
 let view,qname,displayW,displayH,slots=[],control,level=0,next=0;
 // Reprojected fog (light/fogrp.js): on while the GPU alone misses 60 fps, before
 // and independent of the pixel tiers. Off again only with ample headroom.
 const fogQ=new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search??'');
 const fogAuto=(fogQ.get('fogRp')??'auto')==='auto'&&!fogQ.has('mobileCompute')&&!fogQ.has('fieldFog');
 const fogMs=Number(fogQ.get('fogMs'))||1000/60; // ?fogMs= lowers the limit for testing
 let fogHigh=0,fogLow=0;
 globalThis.__fogRpOn=false;
 function fogRate(all){
  if(!fogAuto)return;
  const on=globalThis.__fogRpOn,limit=fogMs;
  fogHigh=all>1.03*limit?fogHigh+1:0;fogLow=all<.55*limit?fogLow+1:0;
  if(!on&&fogHigh>=8||on&&fogLow>=120){globalThis.__fogRpOn=!on;fogHigh=fogLow=0;s.fogRp=!on;s.fogChanges=(s.fogChanges??0)+1;}
 }
 let gen=0,frame=0,active=false,source=0,marker=0,ticket,broken=false,ring;
 let scheduled=false,high=0,low=0,lastAccepted=-1;
 function clearPressure(){
  high=low=0;s.saturated=false;s.overMs=0;
 }
 // Registered synchronously in direct.frame, ahead of the game's next B6.
 // JS until the end-of-callback microtask is a conservative CPU upper bound.
 // rAF spacing and map latency are NOT treated as GPU time.
 function mark(t){scheduled=false;marker=t;source=performance.now()}
 function discard(){clearPressure();++gen;control?.reset(level);next=level}
 // frame increases monotonically across all generations. Check before statistics,
 // including the floor pressure counter. A pending switch seals the old generation.
 function stale54(id,from,at){
  if(id!==gen||!active||from!==level||next!==level){++s.obsolete;return true}
  if(at<=lastAccepted||at>frame){++s.reordered;return true}
  if(frame-at>maxLag54){++s.expired;return true}
  return false;
 }
 function sample(slot){
  const {id,at,cpu,level:from,blocked}=slot;
  let all,g;
  try {
   const u=new BigUint64Array(slot.buf.getMappedRange());
   all=Number(u[2]-u[0])*1e-6;g=Number(u[2]-u[1])*1e-6;
   slot.buf.unmap();
  }finally{slot.busy=false}
  if(stale54(id,from,at)){++s.stale;return}
  lastAccepted=at;
  if(!(g>0&&all>=g&&all<250&&cpu>0)){
   control.sample(null);++s.missed;return;
  }
  fogRate(all);
  ++s.samples;s.cpuMs=cpu;s.gpuMs=all;s.gPostMs=g;s.delay=frame-at;
  s.receivedFrame=frame;s.peakDelay=Math.max(s.peakDelay,s.delay);
  if(blocked)++s.slowSubmit;
  const budget=1000/target;
  // Never lower shadows, fog or model detail when the allowed pixels run out.
  s.overMs=level===slots.length-1?Math.max(0,all-budget):0;
  if(s.overMs>0){
   ++s.overFloor;low=0;
   if(++high>=Math.max(4,Math.ceil(target*.4/3))&&!s.saturated){
    s.saturated=true;++s.saturationEvents;
   }
  }else{
   high=0;
   if(all<.90*budget&&++low>=8)s.saturated=false;
   if(all>=.90*budget)low=0;
  }
  s.sampleFrame=at;
  s.pressure=blocked?'submit':cpu>.95*budget?'cpu-or-wait':
    all>=1.05*budget&&all>=1.15*cpu?(g>.15*budget?'gpu':'fixed-gpu'):
    all<=.70*budget&&cpu<=.88*budget?'headroom':'mixed';
  next=control.sample({frame:at,latestFrame:frame,level,gpu:all,cpu,blocked,
    eligible:!document.hidden&&(all<1000/target||g>.15*1000/target)});
 }
 function fail(){broken=true;discard();s.reason='timing-failed'}
 function choose(b,name,w,h,pin){
  ++frame;ticket=null;
  if(view!==b||qname!==name||displayW!==w||displayH!==h){
   if(qname!==name){globalThis.__fogRpOn=s.fogRp=false;fogHigh=fogLow=0;}
   view=b;qname=name;displayW=w;displayH=h;
   target=b.aaTune?.fps??defaultTarget;s.target=target;
   slots=target?tiers34(b,name,w,h):[];
   level=next=s.level=0;active=slots.length>0;
   s.heights=slots.map(a=>a.h);s.extraUpperBytes=slots.slice(1).reduce((x,a)=>x+a.w*a.h*64,0);
   control=active?makeRate34({target,levels:slots.length,windowed}):null;
   s.reason=slots.length>1?'active':active?'quality-floor':'no-early-TAAU';discard();
   if(active){
    for(const slot of slots)slot.family=slots;
    if(!ring){
     const query=d.createQuerySet({type:'timestamp',count:3});
     const resolve=d.createBuffer({size:256,usage:B.QUERY_RESOLVE|B.COPY_SRC});
     // Four 24-byte readbacks keep the three-frame cadence even at +10.
     const pool=Array.from({length:1+Math.floor(maxLag54/cadence54)},()=>({buf:d.createBuffer({size:24,usage:B.MAP_READ|B.COPY_DST})}));
     ring={query,resolve,pool};
    }
   }
  }
  if(!active)return null;
  if(!scheduled){scheduled=true;requestAnimationFrame(mark)}
  if((pin||broken)&&(next||level)){
   ++gen;control.reset(0);next=0;
  }
  const pick=next;
  if(pick!==level){clearPressure();level=s.level=pick;++s.changes;++gen}
  if(!level)++s.topFrames;
  return slots[level];
 }
 let ok=false;
 function begin(enc,reset,eligible){
  if(!active)return;
  if(reset||!eligible||broken||document.hidden){if(ok||reset)discard();ok=false;return}
  ok=true;
  // Coprime to all shadow refresh periods (1, 2, 4, 10 and 20).
  if(frame%cadence54)return;
  if(!source||marker!==document.timeline.currentTime){++s.missed;return}
  const ptr=ring.pool.find(t=>!t.busy);
  if(!ptr){++s.missed;return}
  ticket=ptr;ptr.start=source;ptr.at=frame;ptr.id=gen;ptr.level=level;
  ptr.blocked=false;ptr.busy=true;
  stamp(enc,0);
 }
 function stamp(enc,k){
  if(!ticket)return;
  const pass=enc.beginComputePass({timestampWrites:{querySet:ring.query,beginningOfPassWriteIndex:k}});
  pass.end();
  if(k===2){
   enc.resolveQuerySet(ring.query,0,3,ring.resolve,0);
   enc.copyBufferToBuffer(ring.resolve,0,ticket.buf,0,24);
   ticket.send=performance.now();
  }
 }
 function submitted(){
  if(!ticket)return;
  const t=ticket;ticket=null;
  s.bytes+=24;
  s.sendMs=performance.now()-t.send;
  t.blocked=s.sendMs>250/target;
  queueMicrotask(()=>{t.cpu=performance.now()-t.start});
  t.buf.mapAsync(GPUMapMode.READ).then(()=>sample(t)).catch(()=>{
   t.busy=false;
   if(t.buf.mapState==='mapped')t.buf.unmap();
   if(stale54(t.id,t.level,t.at)){++s.stale;return}
   fail();
  });
 }
 return {choose,begin,stamp,submitted,discard};
}
