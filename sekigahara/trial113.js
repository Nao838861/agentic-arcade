// Mobile Compute trial. Observe this device only, through its first frame.
// Never request optional features or record shader source in the report.
export function watch113(d,probe,stop){
 const map=new WeakMap(),undo=[],bad=[],prior=[],ids=new Map();
 const t={bundles:[],created:0,binds:0,scopes:0,settled:0,closed:false,events:bad,build:prior};
 probe.diagnostic113=t;
 const L=d.limits,short=x=>String(x?.message||x).replace(/\s+/g,' ').slice(0,370);
 const caps='BG '+L.maxBindGroups+' SB '+L.maxStorageBuffersPerShaderStage+' VA '+L.maxVertexAttributes+' MRT '+L.maxColorAttachments+'/'+L.maxColorAttachmentBytesPerSample+'B · '+[...d.features].join(',');
 let seq=0,mod=0,first=null,box=null;
 function show(){
  if(!first&&!probe.failed)return;
  if(!box){
   box=document.createElement('pre');box.id='gpu113';
   box.style.cssText='position:fixed;inset:max(8px,env(safe-area-inset-top)) 6px auto;margin:0;max-height:62vh;overflow:auto;z-index:2147483647;background:#180f0bf5;color:#fff;padding:10px;white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.4 monospace;user-select:text;-webkit-user-select:text;touch-action:pan-y';
   document.body.appendChild(box);
  }
  const a=first||bad[0],rows=['WebGPU 113 · '+(a?.where||'起動'),a?.why,a?.detail];
  if(a?.where?.includes('finish')||a?.where?.includes('scope外')){
   const listed=t.bundles.find(b=>a.why.includes(b.title.slice(b.title.indexOf(' ')+1)));
   if(listed)rows.push(listed.title+' '+listed.desc,...listed.pipelines.map(z=>z.id+' '+z.detail));
  }
  if(prior.length)rows.push('生成時の先行記録（復旧済みの可能性あり）',...prior.slice(0,3).map(x=>x.where+' '+x.why+' '+x.detail));
  if(t.unsupported)rows.push('未取得 '+t.unsupported);
  rows.push(caps,'生成 '+t.created+' / setPipeline '+t.binds+' / 検証 '+t.settled+'/'+t.scopes);
  box.textContent=rows.filter(Boolean).join('\n');
 }
 function record(n,where,e,detail='',build=false){
  const row={n,where,why:short(e),detail};
  const a=build?prior:bad;
  a.push(row);a.sort((x,y)=>x.n-y.n);if(a.length>6)a.length=6;
  if(!build&&(!first||n<first.n)){
   first=row;
   if(!probe.failed)stop('113 '+where+' '+row.why);
  }
  if(row===first||build&&prior.includes(row))show();
 }
 probe.failed113=e=>{if(!bad.length)bad.push({n:Infinity,where:'起動 / scope外',why:short(e),detail:t.last?'最後の記録（原因未確定） '+t.last:''});show()};
 function hook(o,k,fn,save=false){
  const orig=o[k];if(typeof orig!=='function')return;
  const old=Object.getOwnPropertyDescriptor(o,k);
  try{Object.defineProperty(o,k,{configurable:true,writable:true,value:function(...args){return fn((...a)=>orig.apply(o,a),...args)}})}
  catch{t.unsupported=k;return}
  if(save)undo.push(()=>{if(old)Object.defineProperty(o,k,old);else delete o[k]});
 }
 const device=(k,fn)=>hook(d,k,fn,true);
 // push and pop in the same JS stack. Never span an await or reorder sibling pipelines.
 function check(where,detail,call,build=false){
  const n=++seq;
  d.pushErrorScope('validation');t.scopes++;
  try{return call()}
  catch(e){record(n,where,e,detail,build);throw e}
  finally{d.popErrorScope().then(e=>{t.settled++;if(e)record(n,where,e,detail,build)},e=>record(n,where,e,detail,build))}
 }
 const mark=(o,v)=>{map.set(o,v);return o};
 const fmt=o=>map.get(o)?.format||'?';
 const sig=(cols=[],z,s)=>'['+cols.map(c=>c||'-').join(',')+'] '+(z||'-')+' x'+(s||1);
 function name(x,prefix){const n=(ids.get(prefix)||0)+1;ids.set(prefix,n);return prefix+n+' '+(x?.label||'')}
 device('createTexture',(run,x)=>{
  const o=run(x);
  hook(o,'createView',(go,v={})=>mark(go(v),{format:v.format||x.format,s:x.sampleCount||1}),true);
  return o;
 });
 device('createBindGroupLayout',(run,x)=>mark(run(x),Array.from(x.entries,e=>e.binding+':'+(e.buffer?.type||(e.buffer?'u':e.sampler?'s':e.storageTexture?'w':'t'))+'@'+e.visibility).join(',')));
 device('createPipelineLayout',(run,x)=>mark(run(x),Array.from(x.bindGroupLayouts,g=>map.get(g)||'?').join(' / ')));
 device('createShaderModule',(run,x)=>{
  const id='M'+(++mod)+' '+(x.label||'WGSL'),n=++seq;
  const m=mark(check(id,'shader',()=>run({...x,label:id}),true),id);
  if(typeof m.getCompilationInfo==='function')Promise.resolve().then(()=>m.getCompilationInfo()).then(c=>{
   for(const e of c.messages)if(e.type==='error')record(n,id+' L'+e.lineNum+':'+e.linePos,e,'',true);
  },e=>record(n,id+' info',e,'',true));
  return m;
 });
 for(const k of ['createRenderPipeline','createComputePipeline','createRenderPipelineAsync','createComputePipelineAsync']){
  device(k,(run,x)=>{
   const id='P'+(++t.created)+' '+(x.label||[x.vertex,x.fragment,x.compute].filter(Boolean).map(s=>s.entryPoint||'main').join('/'));
   const stages=[x.vertex,x.fragment,x.compute].filter(Boolean).map(s=>(map.get(s.module)||'?')+'.'+(s.entryPoint||'main')).join(' ');
   const io=x.compute?'compute':sig(x.fragment?.targets?.map(a=>a?.format),x.depthStencil?.format,x.multisample?.count);
   const detail='pipe '+io+'\n'+stages+'\nlayout '+(x.layout==='auto'?'auto':map.get(x.layout)??'?')+' VA '+(x.vertex?.buffers||[]).reduce((n,z)=>n+(z?.attributes?.length||0),0);
   const n=++seq,where='create '+id;
   const o=check(where,detail,()=>run({...x,label:id}),true);
   const save=p=>mark(p,{id,detail});
   return o?.then?o.then(save,e=>{record(n,where,e,detail,true);throw e}):save(o);
  });
 }
 function pass(o,x,kind){
  const title=name(x,kind);
  const views=x.colorAttachments?.map(a=>a?.view)||[];
  const depth=x.depthStencilAttachment?.view;
  const desc=kind==='C'?'compute':kind==='B'?sig(x.colorFormats,x.depthStencilFormat,x.sampleCount):
    sig(views.map(v=>v?(fmt(v)==='?'&&x.label==='951 output'?'rgba8unorm(canvas)':fmt(v)):'-'),depth?fmt(depth):null,map.get(views.find(Boolean)||depth)?.s);
  let last='';
  const bundle=kind==='B'?{title,desc,pipelines:[]}:null;
  if(bundle)t.bundles.push(bundle);

  hook(o,'setPipeline',(go,p)=>{
   const meta=map.get(p)||{id:p?.label||'?',detail:''};last=meta.id;t.binds++;
   const where=title+' → '+meta.id;
   t.last=where;
   if(bundle&&!bundle.pipelines.some(it=>it.id===meta.id))bundle.pipelines.push(meta);
   return check(where,'pass '+desc+'\n'+meta.detail,()=>go(p));
  });
  hook(o,'executeBundles',(go,b)=>check(title+' executeBundles','pass '+desc+' '+Array.from(b,u=>map.get(u)||'?').join(','),()=>go(b)));
  if(kind!=='C')hook(o,kind==='B'?'finish':'end',(go,...args)=>{
   const result=check(title+' end','pass '+desc+(bundle?' '+bundle.pipelines.map(z=>z.id).join(', '):' last '+last),()=>go(...args));
   return kind==='B'?mark(result,title):result;
  });
  return o;
 }
 device('createRenderBundleEncoder',(go,x)=>pass(go(x),x,'B'));
 device('createCommandEncoder',(go,x={})=>{
  const enc=go(x);
  for(const [key,kind] of [['beginRenderPass','R'],['beginComputePass','C']]){
   hook(enc,key,(start,v={})=>pass(start(v),v,kind));
  }
  hook(enc,'finish',(finish,...args)=>check((x.label||'command')+' finish',t.last?'最後の記録（原因未確定） '+t.last:'',()=>finish(...args)));
  return enc;
 });
 return ()=>{while(undo.length)undo.pop()();t.closed=true;if(probe.failed)show()};
}
