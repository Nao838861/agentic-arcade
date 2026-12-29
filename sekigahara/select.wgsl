@group(0) @binding(0) var<uniform> frame:ViewData;
@group(0) @binding(1) var<storage,read> srcPoses:array<FootPose>;
@group(0) @binding(2) var<storage,read> batches:array<vec4f>;
@group(0) @binding(3) var<storage,read_write> resident:array<Actor>;
@group(0) @binding(4) var<storage,read_write> temp:array<vec2u>;
@group(0) @binding(5) var<storage,read_write> totals:array<array<u32,8>>;
@group(0) @binding(6) var<storage,read_write> indirect:array<u32>;
@group(0) @binding(7) var<storage,read_write> ids:array<u32>;
@group(0) @binding(8) var<storage,read> priorSimulation:array<FootPose>;
var<workgroup> lanes:array<u32,16>;
// Only the caster trial specializes this constant. Negative base references
// four packed vec4s at the end of the same immutable batch buffer.
override packedCasters35:bool=false;
override outerFoot:bool=false;
fn source35(b:vec4f,x:u32)->u32{
 if(packedCasters35 && b.x<0.){
  return u32(batches[u32(-b.x)+(x>>2u)][x&3u]);
 }
 return u32(b.x)+x;
}
fn choose(i:u32,x:u32,y:u32,b:vec4f)->u32{
 if(x>=u32(b.y)){return 8u;}
 let id=source35(b,x);
 let pose=srcPoses[id];
 if(!(pose.p1.x>0.&&pose.p1.y>0.)){return 8u;}
 let a0=pose.root.xyz;
 let body=select(select(1.75,2.8,b.z==4.||b.z==7.),9.,b.z>=8.)*b.w;
 let w=frame.clip*vec4f(a0+vec3f(0.,body*.5,0.),1.);
 let shadow=frame.screen.z<0.;
 let ext=select(select(4.5,6.,b.z==6.),10.,b.z>=7.);let pad=frame.eye.w*ext*b.w;
 if(w.w < -ext*b.w || abs(w.x)>w.w+pad || abs(w.y)>w.w+pad){return 8u;}
 var chiefLevel=5u;
 if(b.z>=7.){
  let dist=distance(a0+vec3f(0.,6.,0.),frame.eye.xyz);
  chiefLevel=select(select(5u,4u,dist<300.*frame.grid.z),3u,dist<60.*frame.grid.z);
  if(!shadow&&b.z==7.&&dist<frame.grid.x){chiefLevel=0u;}
  if(!shadow&&b.z>=8.&&dist<5.+frame.grid.x*(20./38.)){chiefLevel=0u;}
 }
 if(shadow){
  if(w.z< -.06||w.z>1.06){return 8u;}
  var h=body*frame.eye.w*frame.screen.y*.5;
  // Select the existing L5 model. Keep normal visibility, residency and stable order.
  if(frame.quality.w==1. && frame.prior[2].x==36. && frame.prior[2].y== -3601. &&
     b.z<6. && distance(a0,frame.eye.xyz)>frame.prior[2].z){h=0.;}
  if(resident[id].epoch!=u32(frame.grid.w)){
    resident[id].now=pose;resident[id].prev=pose;
  }
  if(b.z>=7.){return chiefLevel;}
  if(frame.quality.w==1. && frame.prior[2].w== -36. && b.z<6.){
   let rel=a0-frame.eye.xyz;
   let margin=frame.prior[0].w+max(7.,12.*b.w);
   if(min(dot(rel,frame.prior[0].xyz),dot(rel,frame.prior[1].xyz))< -margin){return 8u;}
  }
  return select(select(5u,4u,h>=26.),3u,h>=64.);
 }
 let size=frame.eye.w*frame.screen.y*.5*body/max(.1,w.w);
 let keep=resident[id].epoch+1u==u32(frame.grid.w);
 let old=select(8u,resident[id].band,keep);
 // Every promotion uses this frame. The preceding finer band can delay a downgrade only.
 let r=frame.quality;
 let limits=array<f32,7>(r.x,r.y,r.z,r.w,60.,38.,20.);
 var band=7u;
 for(var k=0u;k<7u;k++){
  if(size>=limits[k]*select(1.,.88,old<=k)){band=k;break;}
 }
 if(b.z>=7.){band=chiefLevel;}
 let tag=srcPoses[arrayLength(&srcPoses)-1u].root;
 let motionValid=tag.x==frame.grid.w && tag.y==1.;
 if(keep && motionValid){
  resident[id].prev=resident[id].now;
 }else{
  // Reset visibility and LOD on a cut. Only recover object motion for detailed vertices.
  // priorSimulation[id] was filled by pose.scatter before this frame's advance.
  // The stable soldier ID does not change when the individual AI slot moves.
  var prior=pose;
  prior.p1.x=0.;
  if(band<5u && motionValid){
    let q=priorSimulation[id];
    if(q.p1.x>0. && distance(q.root.xz,pose.root.xz)<4. && abs(q.p2.x-pose.p2.x)<.5){
      prior=q;
    }
  }
  resident[id].prev=prior;
 }
 resident[id].now=pose;resident[id].band=band;resident[id].epoch=u32(frame.grid.w);
 resident[id].px=size;resident[id].slot=u32(b.z);
 // Keep nominal residency for the original hysteresis and immediate return on panning.
 // Only change a main-pass draw slot outside a padded left/right frustum plane.
 if(outerFoot && b.z<4. && band<2u){
  let gap=abs(w.x)-w.w;
  if(gap>0.){
   let plane=transpose(frame.clip);
   let normal=plane[0].xyz*sign(w.x)-plane[3].xyz;
   let reach=5.25*b.w;
   if(gap*gap>dot(normal,normal)*reach*reach){return 2u;}
  }
 }
 return band;
}
@compute @workgroup_size(16)
fn classify(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) x:u32){
 let y=g.x;let i=y*16u+x;
 let band=choose(i,x,y,batches[y]);
 // One block per chief. Clear both counts even for rejected IDs.
 if(x==0u&&batches[y].z==7.){
  let order=y-u32(batches[u32(frame.grid.y)+7u].x);
  let off=405u+10u*order;
  indirect[off+1u]=select(0u,1u,band==3u||band==4u);
  indirect[off+6u]=select(0u,1u,band==0u);
 }
 lanes[x]=band;workgroupBarrier();
 if(x<8u){
  var n=0u;
  for(var j=0u;j<16u;j++){
   if(lanes[j]==x){temp[y*16u+j]=vec2u(x,n);n++;}
  }
  totals[y][x]=n;
 }
 if(band==8u){temp[i]=vec2u(8,0);}
}
@compute @workgroup_size(80)
fn prefix(@builtin(local_invocation_index) s:u32){
 var sum=0u;
 let range=batches[u32(frame.grid.y)+s/8u];
 for(var y=u32(range.x);y<u32(range.y);y++){
  if(u32(batches[y].z)==(s/8u)){
   let k=s%8u;let v=totals[y][k];totals[y][k]=sum;sum+=v;
  }
 }
 indirect[s*5u+1u]=sum;
 if(s==0u){
  let tag=srcPoses[arrayLength(&srcPoses)-1u];
  indirect[400]=u32(tag.root.x);
  indirect[401]=u32(frame.grid.w);
  indirect[402]=bitcast<u32>(frame.clip[3].x);
  indirect[403]=bitcast<u32>(tag.p1.x);
  indirect[404]=bitcast<u32>(frame.screen.z);
 }
}
@compute @workgroup_size(16)
fn compact(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) x:u32){
 let b=batches[g.x];let t=temp[g.x*16u+x];
 if(t.x==8u){return;}
 let slot=u32(b.z)*8u+t.x;let loc=totals[g.x][t.x]+t.y;
 let bucket=slot-select(0u,3u,frame.screen.z<0.&&frame.grid.x==1.);
 let span=batches[u32(frame.grid.y)+u32(b.z)];
 ids[u32(span.z)+(bucket&7u)*u32(span.w)+loc]=source35(b,x)|(t.x<<24u);
}
