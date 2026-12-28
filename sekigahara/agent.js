// One GPU pose owner. Sparse AI handoffs use *the preceding submitted pose*, never a CPU proxy or a camera LOD stream.
const code=`
struct Pose {root:vec4f,p1:vec4f,p2:vec4f}
@group(0) @binding(0) var<storage,read> poses:array<Pose>;
@group(0) @binding(1) var<storage,read> ranges:array<vec4u>;
@group(0) @binding(2) var<storage,read_write> output:array<f32>;
@compute @workgroup_size(64)
fn gather(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) index:u32){
 let r=ranges[group.x];
 if(group.x==0u&&index==0u){output[0]=poses[arrayLength(&poses)-1u].root.x;}
 for(var j=index;j<r.y;j+=64u){
  let p=poses[r.x+j];
  let start=(r.z+j)*r.w+1u;
  if(r.w==7u){
   // J() consumes a validity bit, rounded clip id and two threshold tests.
   // JS compares a binary32 value against binary64 .3, so the closest f32
   // to .3 (0.30000001192092896) already passes the original JS test.
   let valid=select(0u,1u,p.p1.x>0.);
   let category=select(0u,2u,p.p2.z>=.3)+select(0u,2u,p.p2.z>.5);
   let id=floor(p.p2.x)+select(0.,1.,fract(p.p2.x)>=.5);
   let metadata=(u32(max(0.,id+1.))<<3u)|category|valid;
   output[start]=f32(metadata);output[start+1u]=p.p1.z;output[start+2u]=p.p1.w;
   output[start+3u]=p.root.x;output[start+4u]=p.root.z;output[start+5u]=p.root.w;
   output[start+6u]=p.p2.y;
  }else{
   // p1.w is produced by fract(). Negative phase is reserved for an invalid pose.
   output[start]=p.p1.z;output[start+1u]=select(-1.,p.p1.w,p.p1.x>0.);
  }
 }
}`;
export async function createAgentBridge(d,source,T,fail,measure=false){
 const B=GPUBufferUsage;
 const pipeline=await d.createComputePipelineAsync({layout:'auto',compute:{module:d.createShaderModule({label:'AI admissions + gait',code}),entryPoint:'gather'}});
 const state={suppressGL:0,legacyRuns:0,joinBytes:0,joinIDs:0,phaseBytes:0,phaseIDs:0,rangeBytes:0,requests:0,applied:0,dropped:0,badEpoch:0,transitions:0,ready:0};
 const stats16=()=>({requests:0,maps:0,resolved:0,rejected:0,dropped:0,accepted:0,notReady:0,
  prepareMs:0,mapMs:0,mapPeakMs:0,unpackMs:0,unpackPeakMs:0,applyMs:0,applyPeakMs:0,
  mapMinCommits:null,mapMaxCommits:0,takeMinCommits:null,takeMaxCommits:0});
 const cpu=measure?(state.cpu={join:stats16(),phase:stats16()}):null;
 let committedCount=0;
 function age16(q,prefix){
  const age=committedCount-q.start16,t=cpu[q.name],lo=prefix+'MinCommits',hi=prefix+'MaxCommits';
  t[lo]=Math.min(t[lo]??age,age);t[hi]=Math.max(t[hi],age);
 }
 function timing16(t,prefix,duration){
  t[prefix+'Ms']+=duration;
  t[prefix+'PeakMs']=Math.max(t[prefix+'PeakMs'],duration);
 }
 function consume16(){timing16(cpu[this.name],'apply',performance.now()-this.startApply16)}
 const active=new Map(),waiting=[],issued=[];
 let generation=0,committed=0,serial=0;
 function reset(){
  generation++;committed=0;
  for(const q of [...waiting.splice(0),...issued.splice(0)]){for(const b of q.resources)b.destroy()}
  if(cpu)for(const q of active.values())cpu[q.name].dropped++;
  state.dropped+=active.size;active.clear();
 }
 function request(name,spans,context){
  if(active.has(name)||spans.length===0||!committed)return;
  const started=cpu?performance.now():0;
  const width=name==='join'?7:2,n=spans.length,recs=new Uint32Array(n*4);
  let count=0;
  for(let i=0;i<n;i++){
   const r=spans[i];
   if(!(r.n>0&&r.first>=0&&r.first+r.n<=(source.size/48-1)))throw Error('invalid admission interval');
   recs.set([r.first,r.n,count,width],i*4);r.at=count;count+=r.n;
  }
  if(count>3072)throw Error('unexpected individual count '+count);
  const bytes=(1+width*count)*4;
  const ranges=d.createBuffer({size:recs.byteLength,usage:B.STORAGE|B.COPY_DST});
  const output=d.createBuffer({size:bytes,usage:B.STORAGE|B.COPY_SRC});
  const stage=d.createBuffer({size:bytes,usage:B.COPY_DST|B.MAP_READ});
  d.queue.writeBuffer(ranges,0,recs);
  const group=d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[source,ranges,output].map((buffer,binding)=>({binding,resource:{buffer}}))});
  const q={name,spans,context,group,stage,bytes,generation,epoch:committed,scene:T.bound,fresh:T.freshId,output,resources:[ranges,output,stage],ticket:++serial};
  state[name+'Bytes']+=bytes;state[name+'IDs']+=count;state.rangeBytes+=recs.byteLength;state.requests++;
  active.set(name,q);waiting.push(q);
  if(cpu){const t=cpu[name];t.requests++;q.start16=committedCount;t.prepareMs+=performance.now()-started;}
 }
 function encode(enc){
  // All such requests have to read pose N before advance overwrites it with N+1.
  for(const q of waiting.splice(0)){
   const p=enc.beginComputePass({label:'AI handoff '+q.name+' from '+q.epoch});
   p.setPipeline(pipeline);p.setBindGroup(0,q.group);p.dispatchWorkgroups(q.spans.length);p.end();
   enc.copyBufferToBuffer(q.output,0,q.stage,0,q.bytes);issued.push(q);
  }
 }
 function isValid(q){return q.generation===generation&&active.get(q.name)===q&&T.bound===q.scene&&T.freshId===q.fresh}
 function commit(epoch){
  committed=epoch;if(cpu)committedCount++;
  for(const q of issued.splice(0)){
   if(cpu){cpu[q.name].maps++;q.submitted16=performance.now();}
   q.pending=q.stage.mapAsync(GPUMapMode.READ).then(()=>{
    const t=cpu&&cpu[q.name],begin=t?performance.now():0;
    if(t){t.resolved++;timing16(t,'map',begin-q.submitted16);age16(q,'map');q.resolved16=true;}
    const unpack=t?performance.now():0;
    const v=new Float32Array(q.stage.getMappedRange());
    if(isValid(q)){
     if(v[0]!==q.epoch){state.badEpoch++;throw Error('old AI pose: expected '+q.epoch+' got '+v[0])}
     q.values=v.slice(1);state.ready++;
    }
    if(t)timing16(t,'unpack',performance.now()-unpack);
   }).catch(e=>{if(cpu&&!q.resolved16)cpu[q.name].rejected++;if(isValid(q))fail(e)}).finally(()=>{if(q.stage.mapState==='mapped')q.stage.unmap();for(const b of q.resources)b.destroy()});
  }
 }
 return {state,encode,commit,reset,has:k=>active.has(k),
   join(ids,cohorts){
    if(!active.has('join'))request('join',ids.map(id=>{
     const chunks=cohorts[id].parts;return {id,first:chunks[0].s,n:chunks.reduce((s,p)=>s+p.n,0)}
    }),cohorts);
   },
   phase(groups,t){
    const spans=groups.filter(g=>g.list.length).map(g=>({first:g.start,n:g.list.length,agents:g.list.map(a=>a.st==='gone'||a.ph===undefined?null:[a,a.ph,a.gv])}));
    request('phase',spans,t);
   },
   take(k){
    const q=active.get(k);if(!q)return;
    if(!isValid(q)){if(cpu)cpu[k].dropped++;state.dropped++;active.delete(k);return}
    if(!q.values){if(cpu)cpu[k].notReady++;return;}
    if(cpu){cpu[k].accepted++;age16(q,'take');q.consumed16=consume16;q.startApply16=performance.now();}
    active.delete(k);state.applied++;state.last={kind:k,epoch:q.epoch,ticket:q.ticket,bytes:q.bytes};return q;
   },
   // Called only by offline QA after the submitted frame, never by a game tick.
   async settleForQA(){if(!window.__cloudOnly)throw Error('QA only');await Promise.all([...active.values()].map(q=>q.pending))}
 };
}
