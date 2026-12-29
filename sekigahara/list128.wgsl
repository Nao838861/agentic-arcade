// list128. The ordinary selector, thresholds, cut detection and actor history
// stay in select.wgsl. Only construction of the ordered draw lists changes.
// Reuse binding 4 as 4 vec2u counts per tile, 5 as 128 packed scalar ranks.
// 22 bits of source ID, 3 bits of LOD and 7 bits of exclusive lane offset.
var<workgroup> selected39:array<atomic<u32>,32>;
var<workgroup> stripe39:array<vec2u,128>;

@compute @workgroup_size(128)
fn classify39(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) x:u32){
 let y=g.x;let b=batches[y];let i=128u*y+x;
 var band=8u;var id=0u;
 if(x<u32(b.y)){
  id=u32(batches[u32(b.x)+(x>>2u)][x&3u]);
  band=choose(i,0u,y,vec4f(f32(id),1.,b.zw));
  if(b.z==7.){
   let order=(y-u32(batches[u32(frame.grid.y)+7u].x))*128u+x;
   let off=405u+10u*order;
   indirect[off+1u]=select(0u,1u,band==3u||band==4u);
   indirect[off+6u]=select(0u,1u,band==0u);
  }
 }
 let word=x>>5u;let bit=1u<<(x&31u);
 if(band<8u){atomicOr(&selected39[4u*band+word],bit);}
 // Empty and padded lanes must participate. WGSL initializes shared memory to zero.
 workgroupBarrier();
 var packed=0xffffffffu;
 if(band<8u){
  var rank=countOneBits(atomicLoad(&selected39[4u*band+word])&(bit-1u));
  for(var j=0u;j<word;j++){rank+=countOneBits(atomicLoad(&selected39[4u*band+j]));}
  packed=id|(band<<22u)|(rank<<25u);
 }
 totals[i>>3u][i&7u]=packed;
 if(x<4u){
  var pair=vec2u(0u);
  for(var k=0u;k<4u;k++){
   let base=x*8u+k;
   pair+=countOneBits(vec2u(atomicLoad(&selected39[base]),atomicLoad(&selected39[base+4u])));
  }
  temp[y*4u+x]=pair;
 }
}

// Four pairs of LOD levels x 32 ordered stripes. Stripes never overlap.
// Every stripe reads and writes only its own offsets. No grid-wide spin wait.
@compute @workgroup_size(128)
fn prefix39(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) x:u32){
 let role=g.x;let pair=x&3u;let stripe=x>>2u;
 let range=batches[u32(frame.grid.y)+role];
 let start=u32(range.x);let end=u32(range.y);let n=end-start;
 let lo=start+(n*stripe)/32u;let hi=start+(n*(stripe+1u))/32u;
 var count=vec2u(0u);
 for(var y=lo;y<hi;y++){count+=temp[4u*y+pair];}
 stripe39[x]=count;
 workgroupBarrier();
 var offset=vec2u(0u);
 for(var j=pair;j<x;j+=4u){offset+=stripe39[j];}
 for(var y=lo;y<hi;y++){
  let idx=4u*y+pair;let c=temp[idx];temp[idx]=offset;offset+=c;
 }
 if(stripe==31u){
  let k=(role*8u+pair*2u)*5u;
  indirect[k+1u]=offset.x;indirect[k+6u]=offset.y;
 }
 if(role==0u&&x==0u){
  let tag=srcPoses[arrayLength(&srcPoses)-1u];
  indirect[400]=u32(tag.root.x);
  indirect[401]=u32(frame.grid.w);
  indirect[402]=bitcast<u32>(frame.clip[3].x);
  indirect[403]=bitcast<u32>(tag.p1.x);
  indirect[404]=bitcast<u32>(frame.screen.z);
 }
}

@compute @workgroup_size(128)
fn compact39(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) x:u32){
 let i=128u*g.x+x;let packed=totals[i>>3u][i&7u];
 if(packed==0xffffffffu){return;}
 let band=(packed>>22u)&7u;
 let loc=temp[4u*g.x+(band>>1u)][band&1u]+(packed>>25u);
 let b=batches[g.x];let span=batches[u32(frame.grid.y)+u32(b.z)];
 let bucket=band-select(0u,3u,frame.screen.z<0.&&frame.grid.x==1.);
 ids[u32(span.z)+bucket*u32(span.w)+loc]=(packed&0x3fffffu)|(band<<24u);
}
