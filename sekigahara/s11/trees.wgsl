// S11, based on K31. Main woodTier=ridge and S0 light; only the main list commits hysteresis.
// Uniform updates at frame start. Bounds and packed representatives persist.
struct View {
 planes:array<vec4<f32>,6>,
 eyePx:vec4<f32>,
 bands:vec4<f32>, // d0, d1, clear-history flag, number of chunks
 bins:array<vec4<u32>,8>, // padded offset, logical capacity, geometry index count, reserved
 mainPlanes:array<vec4f,6>, sun:vec4f, limits:vec4f,
}
struct Chunk { sphere:vec4<f32>, first:u32, n:u32, k:u32, step:u32, rangeInfo:vec4f }
struct Tree { a:vec4f,b:vec4f }
struct Segment { local:vec2<u32>, stride:u32, pad:u32 }
struct Args { count:u32, instances:u32, first:u32, base:i32, firstInstance:u32 }
@group(0) @binding(0) var<uniform> view:View;
@group(0) @binding(1) var<storage,read_write> chunks:array<Chunk>;
@group(0) @binding(2) var<storage,read> trees:array<Tree>;
@group(0) @binding(3) var<storage,read_write> spans:array<Segment>;
@group(0) @binding(4) var<storage,read_write> sums:array<vec2<u32>>;
@group(0) @binding(5) var<storage,read_write> outputIDs:array<u32>;
@group(0) @binding(6) var<storage,read_write> draws:array<Args>;
@group(0) @binding(7) var<storage,read> picks:array<u32>;
@group(0) @binding(8) var<uniform> innerClip:mat4x4f;
// Original OP.casts test. rangeInfo.xy are dem minima, z is edge exemption, w is out.
fn caster(c:Chunk,d:f32)->bool {
 if(c.rangeInfo.w>1. || (view.bands.z> -3. && d>6000.)){return false;}
 // flag7 p0: only out==1 chunks wholly within the inner 80% of S0/S1.
 // Its UV radius bound is half the WebGPU NDC radius; Y reversal cancels in abs().
 if(c.rangeInfo.w>0. && (view.bands.z== -2. || view.bands.z== -3.)){
  let xy=abs((innerClip*vec4f(c.sphere.xyz,1.)).xy);
  if(max(xy.x,xy.y)+c.sphere.w*view.eyePx.w < .8){return false;}
 }
 if(c.rangeInfo.z>0. || view.limits.y<.5){return true;}
 var t=1e9;
 if(view.sun.y>.02){
  for(var i=0u;i<2u;i++){
   let dist=(c.sphere.y+c.sphere.w-c.rangeInfo[i]+7.)/view.sun.y;
   if(dist*view.limits.x+c.sphere.w<view.limits.zw[i]){t=dist;break;}
  }
 }
 for(var i=0u;i<6u;i++){
  let p=view.mainPlanes[i];
  if(dot(p.xyz,c.sphere.xyz)+p.w+max(0.,-dot(p.xyz,view.sun.xyz)*t)< -c.sphere.w-view.sun.w){return false;}
 }
 return true;
}
fn visible(b:vec4<f32>)->bool{
 for(var i=0u;i<6u;i++){
  let p=view.planes[i];
  if(dot(p.xyz,b.xyz)+p.w < -b.w){return false;}
 }
 return true;
}
fn below(h:f32,limit:f32,s:u32,prior:u32)->bool{
 return h < limit*select(.94,1.1,s<=prior);
}
fn farStride(c:Chunk,d:f32,prior:u32)->u32{
 let h=view.eyePx.w*vec4f(13,10,9.5,7)[c.k]/max(1.,d+c.sphere.w*.65);
 if(below(h,3.1,16u,prior)){return 16u;}
 if(below(h,5.3,8u,prior)){return 8u;}
 if(below(h,8.,4u,prior)){return 4u;}
 if(below(h,13.,2u,prior)){return 2u;}
 return 1u;
}
// Current camera or S0 side planes. Boards and far lists are not clipped.
// Zero extents mean unknown geometry: keep it.
override wholeTree:bool=false;
fn intersectsTree(t:Tree)->bool{
 let k=u32(t.b.w);
 let scale=t.a.w;let height=scale*t.b.y;
 if(k>=4u||t.b.w!=f32(k)||!(scale>0.&&height>0.)){return true;}
 let ext=view.bins[2u*k].w;
 if(ext==0u){return true;}
 let low=-f32(ext&65535u)*height/256.;
 let high=f32(ext>>16u)*height/256.;
 let lean=select(select(.085,.13,k==1u),.045,k==0u);
 let radius=f32(view.bins[2u*k+1u].w)*scale/256.+lean*high;
 for(var j=0u;j<4u;j++){
  let p=view.planes[j];
  let reach=length(p.xz)*radius+p.y*select(low,high,p.y>=0.);
  if(dot(p.xyz,t.a.xyz)+p.w+reach< -.35){return false;}
 }
 return true;
}
fn nearFlags(i:u32)->vec2u{
 let d=distance(trees[i].a.xyz,view.eyePx.xyz);
 var close=d<view.bands.y;
 if(wholeTree && close){close=intersectsTree(trees[i]);}
 return vec2u(u32(close),u32(d>=view.bands.x));
}
var<workgroup> totals:array<vec2u,64>;
var<workgroup> kinds:array<u32,64>;
@compute @workgroup_size(64)
fn classify(@builtin(global_invocation_id) id:vec3u,@builtin(local_invocation_index) r:u32,@builtin(workgroup_id) wg:vec3u){
 let j=id.x;
 var bin=4u;
 var pair=vec2u(0);
 var stride=0u;
 if(j<u32(view.bands.w)){
  let c=chunks[j];
  var prior=select(c.step,1u,view.bands.z>0.);
  if(visible(c.sphere)){
   bin=c.k;
   let d=max(0.,distance(c.sphere.xyz,view.eyePx.xyz)-c.sphere.w);
   if(view.bands.z<0.){
    if(caster(c,d)){
     if(view.bands.z<= -2. || d>view.bands.y){stride=1u;pair.y=c.n;}
     else{stride=32u;for(var i=c.first;i<c.first+c.n;i++){pair+=nearFlags(i);}}
    }
   }else if(d>view.bands.y){
    stride=farStride(c,d,prior);
    prior=stride;
    pair.y=(c.n+stride-1u)/stride;
   }else{
    // sentinel distinguishes near chunks from invisible chunks
    stride=32u;
    for(var i=c.first;i<c.first+c.n;i++){pair+=nearFlags(i);}
   }
  }
  if(view.bands.z>=0.){chunks[j].step=prior;}
 }
 totals[r]=pair;kinds[r]=bin;
 workgroupBarrier();
 // One writer per species and element. Never use the GPU scheduler as the sort key.
 if(r<4u){
  var acc=vec2u(0);
  for(var i=0u;i<64u;i++){
   if(kinds[i]==r){let v=totals[i];totals[i]=acc;acc+=v;}
  }
  sums[4u*wg.x+r]=acc;
 }
 workgroupBarrier();
 if(j<u32(view.bands.w)){spans[j]=Segment(totals[r],stride,0u);}
}
@compute @workgroup_size(4)
fn scan(@builtin(local_invocation_index) k:u32){
 var acc=vec2u(0);
 for(var i=k;i<arrayLength(&sums);i+=4u){
  let q=sums[i];sums[i]=acc;acc+=q;
 }
 for(var t=0u;t<2u;t++){
  let j=k*2u+t;let b=view.bins[j];
  draws[j]=Args(b.z,min(acc[t],b.y),0u,0,0u);
 }
}
@compute @workgroup_size(64)
fn scatter(@builtin(global_invocation_id) id:vec3u){
 let j=id.x;
 if(j>=u32(view.bands.w)){return;}
 let span=spans[j];let step=span.stride;
 if(step==0u){return;}
 let c=chunks[j];let k=c.k*2u;let end=c.first+c.n;
 var dst=sums[(j/64u)*4u+c.k]+span.local+vec2u(view.bins[k].x,view.bins[k+1u].x);
 if(step==32u){
  for(var i=c.first;i<end;i++){
   let flag=nearFlags(i);
   if(flag.x!=0u){outputIDs[dst.x]=i;}
   if(flag.y!=0u){outputIDs[dst.y]=i;}
   dst+=flag;
  }
 }else{
  for(var i=c.first;i<end;i+=step){
   var h=step>>1u;
   while(h!=0u&&i+h>=end){h=h>>1u;}
   var chosen=i;
   if(h!=0u){let index=i+h-1u;chosen+=(picks[index>>2u]>>((index&3u)*8u))&255u;}
   outputIDs[dst.y]=chosen;dst.y++;
  }
 }
}
