// Scripted casts reuse ordinary stable actor IDs. Filtering is a display decision:
// no simulation or AI texture is modified, and main/shadow draws share the same table.
export function makeStageMask58({p,T,q,info}){
 const count=p.Rt;
 if(!Number.isInteger(count)||count<1)throw Error("stageMask58 population");
 // Numeric f32 payloads avoid NaN/denormal bit patterns in batches:array<vec4f>.
 // 12 IDs per exact 24-bit integer. bit 0 blocks main, bit 1 blocks the sun.
 const rows=Math.ceil(count/48)+1;
 const bits=new Float32Array(rows*4),prev=new Float32Array(rows*4);
 const bytes=bits.byteLength;
 const stat=info.stageMask58={active:false,bytes:0,writes:0,upload:0,uploaded:0,changes:0,
  hiddenGroups:0,heldGroups:0,actors:0,noFlagShadow:0};
 let targets=null,owner=null,roster=null,pv=false,changed=false;
 function table(a){
  if(!(a instanceof Float32Array)||a.length%4)throw Error("stageMask58 table");
  const out=new Float32Array(a.length+bits.length);
  out.set(a);return out;
 }
 function bind(a,b){
  targets=a===b?[a]:[a,b];
  for(const t of targets)if(!(t.size>=bytes&&t.size%16===0))throw Error("stageMask58 binding");
  stat.bytes=bytes*targets.length;
 }
 function source(code){
  const needle="let id=source35(b,x);";
  if(code.split(needle).length!==2||code.includes("first58="))throw Error("stageMask58 selector ABI");
  return code.replace(needle,needle+`
 // Reject before pose history, listGate/CSM admission and hero-kit argument generation.
 // choose returns a rejected band. All lanes still clear counters and reach the barrier.
 let first58=arrayLength(&batches)-${rows}u;
 if(batches[first58].x>0.){
  let row58=id/12u;
  let pair58=u32(batches[first58+1u+(row58>>2u)][row58&3u]);
  let flag58=select(1u,2u,frame.screen.z<0.);
  if((pair58&(flag58<<(2u*(id%12u))))!=0u){return 8u;}
 }`);
 }
 function set(id,b){
  if(!Number.isInteger(id)||id<0||id>=count)throw Error("stageMask58 ID");
  const word=4+Math.floor(id/12),shift=(id%12)*2;
  bits[word]=(bits[word]&~(3<<shift))|(b<<shift);
 }
 function block(part){
  const start=part.s,end=start+part.n;
  if(start<0||end>count)throw Error("stageMask58 span");
  let i=start;
  while(i<end&&i%12)set(i++,3);
  while(i+12<=end){bits[4+i/12]=16777215;i+=12;}
  while(i<end)set(i++,3);
 }
 function sync(){
  const st=T.agents?.stage||null,ids=st?.ids||null,uv=!!T.staged;
  const cut=owner!==st||roster!==ids||pv!==uv;
  pv=uv;stat.upload=0;changed=false;
  // Unscripted PV (T.staged alone) has no stage.ids and ordinary cohorts stay present.
  if(!st&&!owner)return cut;
  stat.active=!!st;stat.hiddenGroups=stat.heldGroups=stat.actors=stat.noFlagShadow=0;
  if(st){
   if(!ids||!Array.isArray(st.cast))throw Error("stageMask58 cast");
   bits.fill(0);bits[0]=1;
   for(const row of p.dt){
    const g=row.g,selected=ids.has(g.id);
    if(selected)stat.heldGroups++;
    else if(st.hide?st.hide(g.x,g.z):Math.hypot(g.x-st.x,g.z-st.z)<260)stat.hiddenGroups++;
    else continue;
    for(const part of row.parts)block(part);
   }
   // The stage uploader can represent ex=0 as a tiny positive value. Test the
   // authoritative cast here. Current GPU pose validity is still required.
   for(const a of st.cast){
    if(a.type>=7||!(a.ex>0)||a.veil||a.st==="gone"||!ids.has(a.G?.g?.id))continue;
    // WebGL km() excludes staged type 6 from the ordinary caster list.
    set(a.id,a.type===6?2:0);stat.actors++;if(a.type===6)stat.noFlagShadow++;
   }
   // Sakon reverse shot packs replacement poses into otherwise hidden cast slots.
   if(st.bg78)for(const a of st.bg78){
    if(a.ex>0&&a.type<6&&ids.has(a.G.g.id)){set(a.id,0);stat.actors++}
   }
   // Chiefs and their standards are separate stable slots outside cohort.parts.
   // Preserve pose visibility for all other chiefs, including off-camera casters.
   const lead=st.lead;
   if(lead&&(!(lead.ex>0)||lead.veil||lead.st==="gone")){
    set(lead.id,3);set(lead.id+1,3);
   }
  }else bits[0]=0;
  let lo=0,hi=st?bits.length:1;
  while(lo<hi&&prev[lo]===bits[lo])lo++;
  while(hi>lo&&prev[hi-1]===bits[hi-1])hi--;
  if(hi>lo){
   for(const target of targets){
    q.writeBuffer(target,target.size-bytes+lo*4,bits,lo,hi-lo);
    stat.writes++;stat.upload+=4*(hi-lo);
   }
   stat.uploaded+=stat.upload;stat.changes++;changed=true;
   if(st)prev.set(bits);else prev[0]=0;
  }
  owner=st;roster=ids;
  return cut;
 }
 return {table,bind,source,sync,get changed(){return changed}};
}

