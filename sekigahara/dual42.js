// Keep the full shadow-side listGate tile ordering. A short-lived 3-bit
// record bridges final character motion and main classification by true ID.
export function dual42(hint,groups,gate,bytes){
 const once=(s,k,v)=>{if(s.split(k).length!==2)throw Error('dualGate ABI '+k);return s.replace(k,v)};
 const tail=(hint.offset+hint.bytes)/4;
 const advance='@compute @workgroup_size(64) fn advance(@builtin(global_invocation_id) tid:vec3u)';
 const gateFn=gate.slice(gate.indexOf('fn slot40('));
 if(!gateFn.startsWith('fn slot40('))throw Error('dualGate missing slots');
 const masks=once(gateFn,'128u*u32(frame.grid.y)+tile*12u+j',String(tail+bytes/4)+'u+tile*12u+j');
 let shader=once(hint.shader,'if(x<u32(b.y)){','let pass42=allow40(y,x);if(x<u32(b.y)){if(pass42){');
 shader=once(shader,'if(frame.screen.z<0.||admit41(group41))',`
  if(frame.screen.z>=0.){
   let i42=${tail}u+id;
   let light=select(totals[i42>>3u][i42&7u],7u,b.z>=7.||group41>=${groups}u);
   let bit42=1u<<(x&31u);
   if(light!=0u){
    for(var k=0u;k<3u;k++){
     if((light&(1u<<k))!=0u){atomicOr(&mask40[4u*k+(x>>5u)],bit42);}
    }
   }
  }
  if(frame.screen.z<0.||admit41(group41))`);
 shader=once(shader,'if(b.z==7.){','}if(b.z==7.){');
 shader=once(shader,'workgroupBarrier();\n var packed','workgroupBarrier();store40(y,x);\n var packed');
 shader=once(shader,'totals[i>>3u][i&7u]=packed;', 'if(pass42){totals[i>>3u][i&7u]=packed;}');
 shader=once(shader,'let packed=totals[i>>3u][i&7u];','if(!allow40(g.x,x)){return;}let packed=totals[i>>3u][i&7u];')+`
@group(0) @binding(9) var<uniform> win40:array<vec4f,5>;
var<workgroup> mask40:array<atomic<u32>,12>;
`+masks;
 function augment(source){
  let s=once(hint.augment(source),advance,'fn move42(tid:vec3u)');
  const exc=hint.bytes/4-16-Math.ceil((groups+1)/8);
  s=once(s,'exception:array<atomic<u32>>}', 'exception:array<atomic<u32>,'+exc+'>,caster:array<u32>}');
  s=once(s,'let side=(proof41.hint','shadow42(pose.root.xyz);let side=(proof41.hint');
  return s+`
@group(0) @binding(12) var<uniform> light42:array<vec4f,5>;
var<private> caster42:u32;
fn shadow42(root:vec3f){
 if(F[159].w>0.){return;}
 let xy=vec2f(dot(light42[0].xyz,root),dot(light42[1].xyz,root));
 let safe=all(abs(root)<vec3f(32768.));
 for(var k=0u;k<3u;k++){
  let zone=light42[2u+k];
  // Non-chief body offset <= 2.8 m, lateral padding <= 12 m. 1.2 m guard.
  if(zone.w==F[158].x && (!safe || zone.z<0. || !any(abs(xy-zone.xy)>vec2f(zone.z+16.)))){
   caster42|=1u<<k;
  }
 }
}
${advance}{
 move42(tid);
 // One writer for every real ID, including invisible ones. No barrier in advance.
 if(F[159].w==0. && tid.x<u32(F[1].z)){proof41.caster[tid.x]=caster42;}
}
`;
 }
 return {...hint,shader,augment,poseBytes:hint.bytes+bytes};
}
