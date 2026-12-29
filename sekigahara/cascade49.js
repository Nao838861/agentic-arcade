// S49. Only current XY candidate masks are nested. Exact depths, S1 planes,
// residency, LOD, stable prefix and index streams stay in the stock selector.
export function arm49(w,stages,epoch,reset){
 if(reset||!w||!Number.isInteger(epoch)||epoch<1||epoch>=16777184)return 0;
 let active=0,prev=0,nested=true;
 for(let k=0;k<3;k++){
  const i=8+4*k;
  if(!stages[k].refresh)continue;
  if(w[i+3]!==epoch||!(w[i+2]>.1&&w[i+2]<8192)||
     !(Math.abs(w[i])<65536&&Math.abs(w[i+1])<65536))return 0;
  // Only the current updateCamera writes w. Same axes and same per-ID padding.
  // A half metre covers f32 edge arithmetic at the admitted coordinate limits.
  if(prev&&Math.max(Math.abs(w[i]-w[prev]),Math.abs(w[i+1]-w[prev+1]))+
     w[prev+2]+.5>w[i+2])nested=false;
  active|=1<<k;prev=i;
 }
 // Bit 3 disables the hierarchy. Independent stock masks still identify empty tiles.
 return active&1?(nested?active:active|8):0;
}
function once(src,old,next){
 if(src.split(old).length!==2)throw Error('C49 shader interface '+old);
 return src.replace(old,()=>next);
}
function nest49(s,pose){
 const start=s.indexOf('fn '+(pose?'shadow42(':'build40(')),stop=s.indexOf('for(var k=0u;k<3u;k++){',start);
 if(start<0||stop<start)throw Error('C49 missing original gate');
 const a=pose?'light42':'win40',r=pose?'16.':'pad+.5';
 const body=`
 let mask49=u32(${a}[0].w);
 if(mask49!=0u&&mask49<8u){
  var flags49=mask49;
  if(safe){
   // For S0+S1+S2 the middle test decides which second test is needed.
   // With two stages, reject the outside of the larger square first.
   if(mask49==7u){
    if(in49(xy,${a}[3],${r})){
     flags49=select(6u,7u,in49(xy,${a}[2],${r}));
    }else{flags49=select(0u,4u,in49(xy,${a}[4],${r}));}
   }else{
    if(mask49!=1u&&!in49(xy,${a}[select(3u,4u,mask49==5u)],${r})){return;}
    flags49=(mask49&6u)|select(0u,1u,in49(xy,${a}[2],${r}));
   }
  }
  ${pose?'caster42=flags49;':`for(var j=0u;j<3u;j++){
   if((flags49&(1u<<j))!=0u){atomicOr(&mask40[j*4u+((i>>5u)&3u)],bit);}
  }`}
  return;
 }
 `;
 // For G40 the original association is (R+pad)+.5, not R+(pad+.5).
 const cmp=pose?'box.z+extent':'box.z+extent+.5';
 return s.slice(0,stop)+body.replaceAll('pad+.5','pad')+s.slice(stop)+`
fn in49(p:vec2f,box:vec4f,extent:f32)->bool{
 return all(abs(p-box.xy)<=vec2f(${cmp}));
}
`;
}
function tiles49(src,count,tail,cmd){
 const compact=src.indexOf('fn compact39('),end=src.indexOf('\n}',compact);
 if(compact<0||end<0)throw Error('C49 compact39 interface');
 const dst=src.slice(compact,end).replaceAll('g.x','tile49');
 let s=src.slice(0,compact)+once(dst,'let i=128u*tile49+x;', 'let tile49=map49(g.x);let i=128u*tile49+x;')+src.slice(end);
 s=once(s,'let y=g.x;let b=batches[y];','let y=map49(g.x);let b=batches[y];');
 s=once(s,'let role=g.x;let pair=x&3u;',`let role=g.x;
 if(role>=10u){queue49(role-10u,x);return;}
 let pair=x&3u;`);
 return s+`
// One extra main-prefix workgroup per refreshed cascade, without CPU readback.
// Disjoint output ranges. Word indices and offsets are in u32 units.
fn map49(t:u32)->u32{
 if(frame.screen.z>=0.||win40[0].w==0.){return t;}
 let at=${tail}u+u32(frame.quality.w)*${count}u+t;
 return totals[at>>3u][at&7u];
}
fn queue49(k:u32,x:u32){
 if((u32(win40[0].w)&(1u<<k))==0u){return;}
 let head=x*${Math.ceil(count/128)}u;
 let n=${count}u;
 var bits=0u;
 for(var y=head;y<min(head+${Math.ceil(count/128)}u,n);y++){
  let off=slot40(y,4u*k);
  var vote=0u;
  for(var m=0u;m<4u;m++){
   let at=off+m;vote|=totals[at>>3u][at&7u];
  }
  // A chief tile clears its independent indirect slots even when invisible.
  if(vote!=0u||batches[y].z==7.||win40[2u+k].w!=frame.grid.w){
   bits|=1u<<(y-head);
  }
 }
 stripe39[x]=vec2u(countOneBits(bits),0u);
 workgroupBarrier();
 var first=0u;
 for(var i=0u;i<x;i++){first+=stripe39[i].x;}
 if(x==127u){
  let arg=${cmd}u+3u*k;
  indirect[arg]=first+countOneBits(bits);
  indirect[arg+1u]=1u;indirect[arg+2u]=1u;
 }
 var base=${tail}u+k*n+first;
 while(bits!=0u){
  totals[base>>3u][base&7u]=head+firstTrailingBit(bits);
  base++;bits&=bits-1u;
 }
}
`;
}
export function build49(code,hint,pair,count,tail,meta,mode){
 if(count<1||count>4096||tail%8!==0)return null;
 const sparse=mode!=='tree',tree=mode!=='tiles';
 if(tree&&!pair)code=nest49(code,false);
 const augment=tree&&pair?s=>nest49(hint.augment(s),true):hint?.augment;
 if(sparse)code=tiles49(code,count,tail,meta.length);
 const args=sparse?new Uint32Array(meta.length+9):meta;
 if(sparse)args.set(meta);
 const bytes=sparse?32*Math.ceil(count*3/8):0;
 return {code,augment,args,bytes,sparse,offset:meta.byteLength,arm:arm49};
}
