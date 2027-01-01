// 33f62b9 Cm and Q9. The host owns the encoder and submission.
// Texture row 0 maps to negative world Z; consume at xz/mapExtent+.5.
const query185=new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search),use185=query185.get("gunPulse")!=="0"||["1","column"].includes(query185.get("signalPulse")??"column");
const code = /* wgsl */ `
struct Env { clock:vec4f, thin:vec4f }
@group(0) @binding(0) var<uniform> env:Env;
struct Splat {
 @builtin(position) clip:vec4f,
 @location(0) q:vec2f,
 @location(1) @interpolate(flat) value:vec4f,
}
fn quad(j:u32,p:vec2f,width:f32,v:vec4f)->Splat {
 var o:Splat;
 o.q=vec2f(f32(j&1u),f32(j>>1u))*2.-1.;
 let c=p/env.clock.yz*2.;
 // GL clips a point by its center before rasterizing the sprite.
 o.clip=vec4f((c+o.q*width/vec2f(2048,1306))*vec2f(1,-1),0,1);
 if(any(abs(c)>vec2f(1))){o.clip=vec4f(9,9,9,1);}
 o.value=v;return o;
}
@vertex fn smoke(@builtin(vertex_index) j:u32,@location(0) pos:vec3f,@location(1) attr:vec3f)->Splat{
 ${use185?"var age=env.clock.x-attr.x;let seed=attr.y;\n var travel=age;\n if(attr.z<0.){\n  if(attr.z< -1e8){age=-1.;}\n  else if(age>=0.){\n   travel=clamp(env.clock.w+attr.z,0.,age);\n   age=max(min(age,travel*9.),(age-260.)*(200./220.));\n  }\n }let big=max(0.,attr.z);\n let life=200.+big*300.;\n // The original Cm explicitly excludes nr, which is rendered by q9.\n var off:Splat;off.clip=vec4f(9,9,9,1);\n if(big>=1.9||age<0.||age>life){return off;}\n let k=clamp(travel/life,0.,1.);\n let q=vec3f(sin(seed*40.)*k*28.+k*34.,k*(17.+big*40.),cos(seed*31.)*k*28.+k*9.);\n let p=pos.xz+q.xz;\n let sz=5.+(26.+big*50.)*sqrt(k);\n let f=clamp(age/life,0.,1.);var a=(1.-f)*(1.-f":"let age=env.clock.x-attr.x;let seed=attr.y;let big=attr.z;\n let life=200.+big*300.;\n // The original Cm explicitly excludes nr, which is rendered by q9.\n var off:Splat;off.clip=vec4f(9,9,9,1);\n if(big>=1.9||age<0.||age>life){return off;}\n let k=clamp(age/life,0.,1.);\n let q=vec3f(sin(seed*40.)*k*28.+k*34.,k*(17.+big*40.),cos(seed*31.)*k*28.+k*9.);\n let p=pos.xz+q.xz;\n let sz=5.+(26.+big*50.)*sqrt(k);\n var a=(1.-k)*(1.-k"}*.4)*(.42+big*.3)*min(1.,age/3.+.15);
 let r=max(env.thin.z,.00001);
 a*=1.-env.thin.w*(1.-smoothstep(.45*r,r,distance(p,env.thin.xy)));
 if(a<=.001){return off;}
 return quad(j,p,min(64.,sz*2.4/(env.clock.y/2048.)),vec4f(a,q.y+3.,2.+sz*.26,0.));
}
@vertex fn dust(@builtin(vertex_index) j:u32,@location(0) p:vec3f)->Splat {
 return quad(j,p.xz,9.,vec4f(0,0,0,p.y));
}
@fragment fn smokeMap(v:Splat)->@location(0) vec4f {
 let d=exp(-dot(v.q,v.q)*3.2)*(1.-smoothstep(.6,1.,length(v.q)))*v.value.x;
 return vec4f(d,d*v.value.y,d*v.value.z,0.);
}
@fragment fn dustMap(v:Splat)->@location(0) vec4f {
 ${new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search).get("escort190b")!=="0"?`let d=exp(-dot(v.q,v.q)*2.5)*abs(v.value.w);
 // Only signed retreat stamps add a low suspended plume (4.5 m centre, 7 m width).
 return select(vec4f(0.,0.,0.,d),vec4f(.48,2.16,3.36,1.)*d,v.value.w<0.);`:`return vec4f(0.,0.,0.,exp(-dot(v.q,v.q)*2.5)*v.value.w);`}
}
`;

export async function createSplats(d,E,U){
 const [W,H]=globalThis.__mobileMaps?[1024,653]:[2048,1306];
 const nodes=E.splat.children;
 const smoke=nodes.find(m=>m.geometry?.attributes?.aBirth);
 const dust=nodes.find(m=>m!==smoke&&m.isPoints);
 if(!smoke||!dust)throw Error('S33 missing Cm/Q9 splat geometry');
 const {defines,uniforms}=smoke.material, mx=+defines.MX,mz=+defines.MZ;
 const a=smoke.geometry.attributes,pos=a.position,birth=a.aBirth,seed=a.aSeed,big=a.aPulseKind??a.aBig;
 const count=pos.count,dp=dust.geometry.attributes.position;
 if(!(mx>0&&mz>0&&count>0&&dp.count>0&&[birth,seed,big].every(x=>x.count===count)))
  throw Error('S33 splat layout');
 const B=GPUBufferUsage,X=GPUTextureUsage,q=d.queue;
 const tex=d.createTexture({label:'S33 far smoke + dust',size:[W,H],format:'rgba16float',usage:X.TEXTURE_BINDING|X.RENDER_ATTACHMENT|X.COPY_SRC});
 const view=tex.createView();
 const module=d.createShaderModule({label:'S33 smokeAt and dust',code});
 const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error');
 if(errors.length)throw Error(errors.map(m=>'splats '+m.lineNum+':'+m.linePos+' '+m.message).join('\n'));
 const blend={operation:'add',srcFactor:'one',dstFactor:'one'};
 const bgl=d.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.VERTEX,buffer:{type:'uniform'}}]});
 const layout=d.createPipelineLayout({bindGroupLayouts:[bgl]});
 const [pl,dl]=await Promise.all(['smoke','dust'].map((name,i)=>d.createRenderPipelineAsync({
  label:'S33 '+name,layout,primitive:{topology:'triangle-strip'},
  vertex:{module,entryPoint:name,buffers:[{arrayStride:i?12:24,stepMode:'instance',
   attributes:(i?[0]:[0,1]).map(shaderLocation=>({format:'float32x3',offset:12*shaderLocation,shaderLocation}))}]},
  fragment:{module,entryPoint:name+'Map',targets:[{format:'rgba16float',blend:{color:blend,alpha:blend}}]}
 })));
 const buf=(label,size,usage)=>d.createBuffer({label,size,usage:usage|B.COPY_DST});
 const buffer=buf('S33 smoke ring xyz birth seed big',count*24,B.VERTEX|B.STORAGE);
 const dustBuffer=buf('S33 dust x alpha z',dp.count*12,B.VERTEX);
 const env=buf('S33 smoke clock + thin',32,B.UNIFORM);
 const bg=d.createBindGroup({layout:bgl,entries:[{binding:0,resource:{buffer:env}}]});
 const frame=new Float32Array(8), ring=new Float32Array(count*6);
 const stats={frames:0,count,dust:0,deviceBytes:W*H*8+count*24+dp.count*12+32,writeBytes:0,smokeBytes:0,dustBytes:0,smokeWrites:0};
 let pv=-1,bv=-1,sv=-1,gv=-1,dv=-1,ds=-1,dn=-1;
 function upload(){
  stats.smokeBytes=stats.smokeWrites=0;
  if(pv===pos.version&&bv===birth.version&&sv===seed.version&&gv===big.version)return;
  const p=pos.array,b=birth.array,s=seed.array,g=big.array;
  let lo=-1,hi=0;
  function flush(){
   if(lo===-1)return;
   const n=hi-lo+1;
   q.writeBuffer(buffer,lo*24,ring,lo*6,n*6);
   stats.smokeBytes+=n*24;stats.smokeWrites++;lo=-1;
  }
  // Match all changed runs, including wraparound, replay restore and mass expiry.
  for(let i=0;i<count;i++){
   const j=i*3,k=i*6;
   if(pv!==-1&&ring[k]===p[j]&&ring[k+1]===p[j+1]&&ring[k+2]===p[j+2]&&
     ring[k+3]===b[i]&&ring[k+4]===s[i]&&ring[k+5]===g[i])continue;
   if(i-hi>48&&stats.smokeWrites<7)flush();
   if(lo<0)lo=i;
   hi=i;ring[k]=p[j];ring[k+1]=p[j+1];ring[k+2]=p[j+2];
   ring[k+3]=b[i];ring[k+4]=s[i];ring[k+5]=g[i];
  }
  flush();pv=pos.version;bv=birth.version;sv=seed.version;gv=big.version;
 }
 function encode(enc){
  upload();
  frame[0]=uniforms.uNow.value;frame[1]=mx;frame[2]=mz;frame[3]=uniforms.uPulse185?.value??0;
  uniforms.uThin.value.toArray(frame,4);q.writeBuffer(env,0,frame);
  const r=dust.geometry.drawRange,start=r.start,n=Math.max(0,Math.min(dp.count-start,r.count));
  stats.dustBytes=0;
  if(n&&(dv!==dp.version||ds!==start||dn!==n)){
   q.writeBuffer(dustBuffer,0,dp.array,start*3,n*3);
   stats.dustBytes=n*12;dv=dp.version;ds=start;dn=n;
  }
  stats.dust=n;stats.now=frame[0];stats.writeBytes=32+stats.smokeBytes+stats.dustBytes;
  const pass=enc.beginRenderPass({label:'S33 far smoke + dust',colorAttachments:[{view,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}]});
  pass.setBindGroup(0,bg);
  if(smoke.visible&&smoke.material.visible!==false){
   pass.setPipeline(pl);pass.setVertexBuffer(0,buffer);pass.draw(4,count);
  }
  if(n&&dust.visible&&dust.material.visible!==false){
   pass.setPipeline(dl);pass.setVertexBuffer(0,dustBuffer);pass.draw(4,n);
  }
  pass.end();stats.frames++;
 }
 return {view,buffer,count,stats,encode,destroy(){tex.destroy();buffer.destroy();dustBuffer.destroy();env.destroy()}};
}
