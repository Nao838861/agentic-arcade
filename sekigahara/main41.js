// Optional CPU hints + same-frame GPU exception flags. Never use a cohort sphere as proof.
export function coarse41(p,dense,code,info){
 const table=dense.table,data=p.C.tInst.value,n=p.dt.length,version=data.version;
 const roster=data.image.data,head=4*(dense.n+10),raw=new Uint32Array(table.buffer);
 const gather='id=u32(batches[u32(b.x)+(x>>2u)][x&3u]);',call='band=choose(i,0u,y,vec4f(f32(id),1.,b.zw));';
 if(n<1||n>8060||p.Rt>262144||!(roster instanceof Float32Array)||roster.length<8*p.Rt||
    code.split(gather).length!==2||code.split(call).length!==2||table.length!==head+128*dense.n)return null;
 // The same immutable stable ID order is used for all passes. Pack only normal finite f32 bit patterns.
 for(let i=0;i<dense.n;i++){
  const scale=table[4*i+3];if(!(scale>0&&scale<=2))return null;
 }
 for(let j=head;j<table.length;j++){
  const id=table[j],g=roster[8*id+4];
  if(!(id>=0&&id<p.Rt&&Number.isInteger(g)&&g<n))return null;
 }
 for(let j=head;j<table.length;j++){
  const id=table[j],g=roster[8*id+4];raw[j]=((32+(g<0?n:g))<<18)|id;
 }
 const slots=n+1,codes=Math.ceil(slots/8),masks=Math.ceil(slots/32);
 const words=new Uint32Array(Math.ceil((16+codes+masks)/8)*8),plane=new Float32Array(words.buffer,0,16);
 const hints=info.mainGate={enabled:true,groups:n,bytes:words.byteLength,codes,masks,attempted:0,fallback:''};
 const base=dense.n*128,offset=base*4;
 const shader=code.replace(gather,
  'let bits41=bitcast<u32>(batches[u32(b.x)+(x>>2u)][x&3u]);id=bits41&262143u;let group41=(bits41>>18u)-32u;')
  .replace(call,'if(frame.screen.z<0.||admit41(group41)){'+call+'}')+`
fn admit41(g:u32)->bool{
 let j=${base+16}u+(g>>3u);
 let hint=(totals[j>>3u][j&7u]>>((g&7u)*4u))&15u;
 if(hint==0u){return true;}
 let a=${base+16+codes}u+(g>>5u);
 return (totals[a>>3u][a&7u]&(1u<<(g&31u)))!=0u;
}
`;
 function augment(source){
  // Only intercept the final agent and regular writes. The invisible sentinel and leaders are untouched.
  const a='nowPose[id]=agent(s,slot,k,seed,scale,false);',b='nowPose[id]=Pose(root(p,yaw0),';
  if(source.split(a).length!==2||source.split(b).length!==2||source.split('nowPose[id]=').length!==5)
   throw Error('mainGate: pose source changed');
  const x=source.indexOf(b),end=source.indexOf(';',x);
  return (source.slice(0,x)+'emit41(id,select(g,'+n+'u,lead),'+source.slice(x+'nowPose[id]='.length,end)+')'+source.slice(end))
    .replace(a,'emit41(id,g,agent(s,slot,k,seed,scale,false));')+`
struct Proof41{planes:array<vec4f,4>,hint:array<u32,${codes}>,exception:array<atomic<u32>>}
@group(0) @binding(11) var<storage,read_write> proof41:Proof41;
fn emit41(id:u32,g:u32,pose:Pose){
 nowPose[id]=pose;
 if(!(pose.p1.x>0.&&pose.p1.y>0.)||g>=${n}u){return;}
 let side=(proof41.hint[g>>3u]>>((g&7u)*4u))&15u;
 if(side==0u){return;}
 let r=pose.root.xyz;
 // CPU supplies a widened clip plane, but only the final pose can certify an exclusion.
 if(!(all(abs(r)<vec3f(32768.))&&dot(proof41.planes[side-1u],vec4f(r,1.))>1.)){
  atomicOr(&proof41.exception[g>>5u],1u<<(g&31u));
 }
}
`;
 }
 function upload(q,totals,m,reset){
  words.fill(0);hints.attempted=0;
  // No preculling on cuts, changed instance metadata, or an invalid camera.
  const loc=p.C.cohortMap.value?.image?.data;
  const safe=loc instanceof Float32Array&&loc.length>=12*n&&data===p.C.tInst.value&&version===data.version&&m[51]>.01&&m[51]<128;
  hints.fallback=!safe?'layout':reset?'reset':'';
  if(!hints.fallback){
   for(let k=0;k<4;k++){
    const axis=k>>1,sign=(k&1)?1:-1,o=k*4;
    const x=sign*m[axis]-m[3],y=sign*m[axis+4]-m[7],z=sign*m[axis+8]-m[11];
    const norm=Math.hypot(x,y,z);
    if(!(norm>.01&&norm<256)){hints.fallback='camera';break}
    // body/2 <= 9m, extent <= 20m for scale <= 2, including large banners.
    const D=(sign*m[axis+12]-m[15]-20*m[51]-9*Math.abs(y))/norm;
    if(!(Math.abs(D)<65536)){hints.fallback='origin';break}
    plane[o]=x/norm;plane[o+1]=y/norm;plane[o+2]=z/norm;plane[o+3]=D;
   }
   if(!hints.fallback)for(let g=0;g<n;g++){
    // Horizontal endpoint is already in the simulation upload, 3 vec4 per cohort.
    // Eye height is a prediction only. The GPU checks actual elevation and movement.
    const k=g*12,rout=loc[k+11]>0,i=rout?k:k+2;
    const x=loc[i],z=loc[i+1],y=m[49];
    let best=rout?75:46,code=0;
    for(let j=0;j<16;j+=4){
     const v=plane[j]*x+plane[j+1]*y+plane[j+2]*z+plane[j+3];
     if(v>best){best=v;code=1+(j>>2)}
    }
    if(code){words[16+(g>>3)]|=code<<((g&7)*4);hints.attempted++}
   }
  }
  q.writeBuffer(totals,offset,words);
 }
 return {shader,offset,bytes:words.byteLength,augment,upload};
}
