// Current-frame coarse shadow windows. Main eligibility and its LOD stay untouched.
// Every 128-wide source tile emits 3 x 4 packed words, even when no ID is alive.
@group(0) @binding(9) var<uniform> win40:array<vec4f,5>;
var<workgroup> mask40:array<atomic<u32>,12>;
fn build40(i:u32,b:vec4f,s:FootPose){
 if(!(s.p1.x>0.&&s.p1.y>0.)){return;}
 let body=select(select(1.75,2.8,b.z==4.||b.z==7.),9.,b.z>=8.)*b.w;
 let c=s.root.xyz+vec3f(0.,body*.5,0.);
 let pad=select(select(4.5,6.,b.z==6.),10.,b.z>=7.)*b.w;
 let xy=vec2f(dot(win40[0].xyz,c),dot(win40[1].xyz,c));
 let safe=all(abs(c)<vec3f(65536.)) && pad>=0. && pad<128.;
 let bit=1u<<(i&31u);
 for(var k=0u;k<3u;k++){
  let zone=win40[2u+k];
  // The test is deliberately wider than choose(). No near/far, PCSS or S1 fan rejection here.
  if(zone.w==frame.grid.w && (!safe || zone.z<0. || all(abs(xy-zone.xy)<=vec2f(zone.z+pad+.5)))){
   atomicOr(&mask40[k*4u+((i>>5u)&3u)],bit);
  }
 }
}
fn slot40(tile:u32,j:u32)->u32{return 128u*u32(frame.grid.y)+tile*12u+j;}
fn store40(tile:u32,lane:u32){
 if(frame.screen.z>=0.&&lane<12u){
  let dst=slot40(tile,lane);totals[dst>>3u][dst&7u]=atomicLoad(&mask40[lane]);
 }
}
fn allow40(tile:u32,lane:u32)->bool{
 if(frame.screen.z>=0.){return true;}
 let k=u32(frame.quality.w);
 if(k>=3u||win40[2u+k].w!=frame.grid.w){return true;}
 let i=slot40(tile,4u*k+(lane>>5u));
 return (totals[i>>3u][i&7u]&(1u<<(lane&31u)))!=0u;
}
