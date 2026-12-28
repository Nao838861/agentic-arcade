// S11 a3ed50f. 0..4 are main grass, 5..6 are contact shadow casters 3..4.
// One lane per nominal 8x8 or 16x16 parent. Four-by-four tiles are compacted
// in stable parent order. The GPU consumes all seven indirect arguments.
struct Params {
  map: vec4f,
  size: vec4f,
  layer: array<vec4f, 21>, // c, n, B, from | height, padding, active, span | indexCount, firstIndex, scale, kind
  planes: array<vec4f,12>,
  cell: array<vec4f,15>,
  time: vec4f,  // wind, simulation time, film.z
  clear: vec4f, // clearing, kusa
  tr: vec4f,
  glade: array<vec4f,4>,
}
@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(2) var<storage,read> limits: array<vec2f>;
@group(0) @binding(3) var<storage,read_write> lanes: array<vec2u>;
@group(0) @binding(4) var<storage,read_write> offsets: array<u32>;
@group(0) @binding(5) var<storage,read_write> keys: array<u32>;
@group(0) @binding(6) var<storage,read_write> args: array<u32>;

var<workgroup> totals: array<u32,128>;
fn scan(value:u32, i:u32)->u32 {
  totals[i]=value;
  workgroupBarrier();
  for(var step=1u;step<128u;step*=2u){
    var left=0u;
    if(i>=step){left=totals[i-step];}
    workgroupBarrier();
    totals[i]+=left;
    workgroupBarrier();
  }
  return totals[i];
}

fn classify(g:u32,id:u32)->u32 {
  let a=params.layer[3*g];
  let b=params.layer[3*g+1];
  let B=u32(a.z);
  let M=B/4u;
  let N=u32(b.w)/M;
  if(b.z<.5 || id>=N*N){return 0u;}
  let root=vec2u(id%N,id/N)*B;
  let layer=select(g,g-2u,g>=5u);
  let p=params.cell[3*layer];
  let q=params.cell[3*layer+1];
  let range2=params.cell[3*layer+2];
  let center=(p.xy+vec2f(root)+a.z*.5)*a.x;
  let rel=p.zw+vec2f(root)*a.x;
  let d2=dot(rel,rel);
  if(d2<range2.x || d2>range2.y){return 0u;}
  let map=params.map;
  let j=vec2u(clamp(floor((center/map.zw+.5)*(map.xy-1.)+.5),vec2f(0),vec2f(map.x,params.size.x)-1.));
  let pair=limits[j.y*u32(map.x)+j.x];
  let low=pair.x-5.;
  let high=pair.y+b.x+3.;
  let halfY=(high-low)*.5;
  let midY=(high+low)*.5;
  let R=a.z*a.x*.7072+3.2;
  let radius=sqrt(R*R+halfY*halfY);
  let step=4.*a.x;
  let origin=q.xy+vec2f(root)*a.x;
  let halfRow=f32(M-1u)*step*.5;
  var bits=0u;
  var supports:array<vec3f,6>;
  for(var k=0u;k<6u;k++){
    let plane=params.planes[select(k,k+6u,g>=5u)];
    if(dot(plane.xz,rel)+plane.y*midY+plane.w < -radius){return 0u;}
    let margin=dot(abs(plane.xz),q.zw+b.y);
    let w=plane.y*select(high,low,plane.y<0.)+plane.w+margin;
    let v=dot(plane.xz,origin+halfRow)+w;
    let extent=halfRow*(abs(plane.x)+abs(plane.z));
    if(v < -extent){return 0u;}
    if(v < extent){bits|=1u<<k;}
    supports[k]=vec3f(plane.xz,w);
  }
  var mask=0u;
  for(var t=0u;t<M*M;t++){
    let off=vec2u(t%M,t/M);
    if(any(root+off*4u>=vec2u(u32(a.y)))){continue;}
    let xz=origin+vec2f(off)*step;
    let mn=max(vec2f(0.),abs(xz)-q.zw);
    let mx=abs(xz)+q.zw;
    if(dot(mn,mn)>range2.z || dot(mx,mx)<range2.w){continue;}
    var accept=true;
    for(var f=bits;f!=0u;f&=f-1u){
      let s=supports[countTrailingZeros(f)];
      if(dot(xz,s.xy)+s.z<0.){accept=false;break;}
    }
    if(accept){mask|=1u<<t;}
  }
  return mask;
}

@compute @workgroup_size(128)
fn classifyMain(@builtin(global_invocation_id) id:vec3u,@builtin(local_invocation_index) i:u32){
  let mask=classify(id.y,id.x);
  let n=countOneBits(mask);
  let sum=scan(n,i);
  lanes[id.y*u32(params.size.y)+id.x]=vec2u(mask,sum-n);
  if(i==127u){offsets[id.y*u32(params.size.z)+id.x/128u]=sum;}
}
@compute @workgroup_size(128)
fn prefixMain(@builtin(global_invocation_id) id:vec3u){
  let n=u32(params.size.z);
  let addr=id.y*n+id.x;
  var v=0u;
  if(id.x<n){v=offsets[addr];}
  let sum=scan(v,id.x);
  if(id.x<n){offsets[addr]=sum-v;}
  if(id.x==127u){
    let j=id.y*5u;
    let geom=params.layer[id.y*3u+2u];
    args[j]=u32(geom.x);args[j+1u]=16u*sum;
    args[j+2u]=u32(geom.y);args[j+3u]=0u;args[j+4u]=0u;
  }
}
@compute @workgroup_size(128)
fn scatterMain(@builtin(global_invocation_id) id:vec3u){
  let pair=lanes[id.y*u32(params.size.y)+id.x];
  if(pair.x==0u){return;}
  let B=u32(params.layer[3u*id.y].z);let M=B/4u;
  let N=u32(params.layer[3u*id.y+1u].w)/M;
  let root=vec2u(id.x%N,id.x/N)*B;
  let base=id.y*u32(params.size.w)+offsets[id.y*u32(params.size.z)+id.x/128u]+pair.y;
  var index=0u;
  for(var bits=pair.x;bits!=0u;bits&=bits-1u){
    let i=countTrailingZeros(bits);
    let xz=root+vec2u(i%M,i/M)*4u;
    keys[base+index]=xz.x|(xz.y<<16u);
    index++;
  }
}
