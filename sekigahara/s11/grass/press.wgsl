// Source: a3ed50f troop footprint stamps. WebGPU triangle strips take the place
// of GL point sprites. A persistent, max-blended surface is touched only in film mode.
struct Pose { root:vec4f, p1:vec4f, p2:vec4f }
@group(0) @binding(0) var<uniform> press:Params;
@group(0) @binding(1) var<storage,read> now:array<Pose>;
@group(0) @binding(2) var<storage,read> unit:array<vec4f>;
struct Stamp {
 @builtin(position) pos:vec4f, @location(0) delta:vec2f, @location(1) @interpolate(flat) stampInfo:vec4f,
}
@vertex fn stamp(@builtin(vertex_index) j:u32,@builtin(instance_index) id:u32)->Stamp{
 var o:Stamp;o.pos=vec4f(9,9,9,1);
 let a=now[id].root;let b=now[id].p1;
 if(b.x<=0.||b.y<.3){return o;}
 let u=(a.xz-press.tr.xy)/press.tr.z;
 if(any(abs(u)>vec2f(.5))){return o;}
 let t=u32(unit[2u*id+1u].z)%16u;let horse=t==4u||t==7u;
 let w=select(1.7,4.2,horse);
 o.delta=(vec2f(f32(j&1u),f32(j>>1u))-.5)*w;
 o.pos=vec4f((u+o.delta/press.tr.z)*vec2f(2,-2),0,1);
 o.stampInfo=vec4f(a.w,b.w,b.z,select(0.,1.,horse));return o;
}
@fragment fn footprint(i:Stamp)->@location(0) vec4f{
 let a=i.stampInfo;let h=a.w>.5;
 let f=vec2f(sin(a.x),cos(a.x));let q=vec2f(dot(i.delta,vec2f(f.y,-f.x)),dot(i.delta,f));
 var k=0.;
 for(var j=0u;j<select(2u,4u,h);j++){
  let side=select(1.,-1.,(j&1u)!=0u);
  let y=select(side*.10,select(1.15,-1.05,j>1u),h);
  let phase=fract(a.y+select(0.,.5,side<0.)+select(0.,.3,h&&j>1u));
  if(a.z>.4&&abs(phase-.25)>.16){continue;}
  let r=select(vec2f(.15,.27),vec2f(.24,.28),h);
  k=max(k,1.-smoothstep(.45,1.,length((q-vec2f(side*select(.19,.26,h),y))/r)));
 }
 let w=(1.-smoothstep(select(.15,.5,h),select(.70,1.5,h),length(q*vec2f(1.3,select(1.,.75,h)))))*.42;
 return vec4f(max(k,w),k,0.,1.);
}
