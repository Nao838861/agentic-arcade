// Same wm/F9/L9 lists as flash(). Poses include offscreen shooters.
const shader=/*wgsl*/`
struct Pose{root:vec4f,b:vec4f,c:vec4f}
struct Frame{view:mat4x4f,proj:mat4x4f,hero:vec4f,sun:vec4f,scale:vec4f,nearFar:vec4f}
@group(0) @binding(0) var<uniform> frame:Frame;
@group(0) @binding(1) var<storage,read> poses:array<Pose>;
@group(0) @binding(2) var zScene:texture_depth_2d;
@group(0) @binding(3) var smokeNoise:texture_3d<f32>;
@group(0) @binding(4) var linear:sampler;
struct Sprite{@builtin(position) clip:vec4f,@location(0) uv:vec2f,@location(1) info:vec3f}
fn h1(v:f32)->f32{return fract(sin(v)*43758.5453);}
//CLIPS
struct Hold176{anchor:vec4f,state:vec4f,light203:f32}
@group(0) @binding(5) var<storage,read> records176:array<Hold176>;
@vertex fn draw(@builtin(instance_index) idx:u32,@location(0) iid:f32,@location(1) pt:vec2f,@location(2) attr:vec3f)->Sprite{
 var o:Sprite;o.clip=vec4f(0,0,-9,1);o.uv=pt;
 if(attr.y>=0.){
 let p=poses[u32(iid)];
 if(p.b.x<=0.||p.c.z<=.5){return o;}
 let fwd=vec3f(sin(p.root.w),0,cos(p.root.w));let rgt=vec3f(-fwd.z,0,fwd.x);let k=p.c.x;
  let sk=attr;
  for(var i=0u;i<20u;i++){
   let e=ev[i];let t=p.c.y-e.y;
   if(abs(k-e.x)>.4||t<0.||t>.42){continue;}
   let v=vec3f(sk.x-.5,sk.y*.9-.15,sk.z-.5)*(5.+5.*h1(sk.x*77.));
   let world=p.root.xyz+(fwd*e.w+vec3f(0,e.z,0))*frame.scale.x+v*t*(1.-t*.6)-vec3f(0,4.9*t*t,0);
   let c=frame.view*vec4f(world,1);let d=frame.view*vec4f(world-(v-vec3f(0,9.8*t,0))*.022,1);
   let dir0=c.xy-d.xy;let dir=select(vec2f(1,0),normalize(dir0),length(dir0)>.0001);
   let xy=mix(d.xy,c.xy,pt.x*.5+.5)+vec2f(-dir.y,dir.x)*pt.y*max(.007,-c.z*.0011);
   o.info.x=pow(1.-t/.42,1.5)*(.4+.6*sk.z);o.clip=frame.proj*vec4f(xy,c.zw);
  }
  return o;
 }
 let rec=records176[idx];let t=rec.state.y;let m=rec.anchor.xyz;
 if(rec.state.w==0.){return o;}
 let s=abs(rec.state.w);let id=rec.state.x-1.;
 let fwd=vec3f(sin(rec.anchor.w),0,cos(rec.anchor.w));let rgt=vec3f(-fwd.z,0,fwd.x);
 if(attr.x<0.){
  let age203=rec.light203;if(age203<0.||age203>.11){return o;}
  let gain=1.-age203/.11;let c=frame.view*vec4f(m,1);
  let extent=(.55+.5*h1(id*.173))*s*(1.6-gain*.6)*max(1.,-c.z/420.);
  o.clip=frame.proj*vec4f(c.xy+pt*extent,c.zw);o.info.x=gain;return o;
 }
 if(t>=3.6||rec.state.w<0.){return o;}
 let pk=attr.x;let fs=h1(id*.31+pk*7.);let go=1.-exp(-t*(3.2+2.*fs));
 let point=m+(fwd*(.3+2.3*pk)*go+rgt*(fs-.5)*.9*go+vec3f(0,(.25+.5*fs)*t*.45+(h1(fs*9.)-.5)*.4*go,0))*s+vec3f(.5,0,.15)*t*t*.35;
 let c=frame.view*vec4f(point,1.);
 if(-c.z>260.){return o;}
 let extent=(.12+(.55+.5*fs)*(1.-exp(-t*2.1)))*s;
 let gain=smoothstep(0.,.05,t)*pow(1.-t/3.6,1.4)*.55;
 o.info=vec3f(gain,fs,-c.z);o.clip=frame.proj*vec4f(c.xy+pt*extent,c.zw);return o;
}
fn dep(p:vec4f)->f32{return textureLoad(zScene,vec2i(p.xy),0);}
@fragment fn powder(o:Sprite)->@location(0) vec4f{
 let fu=o.uv;let r=length(fu);let fs=o.info.y;let tm=frame.sun.w;
 let n=textureSampleLevel(smokeNoise,linear,vec3f(fu*.26+fs*7.,fs*3.+tm*.05),0.).r;
 let m=textureSampleLevel(smokeNoise,linear,vec3f(fu*.7+fs*3.,tm*.09),0.).b;
 let a=(1.-smoothstep(.1,1.,r+(n-.5)*1.3+(m-.5)*.6))*(1.-smoothstep(.36,1.,r+max(0.,m-.45)*.5))*o.info.x;
 let nf=frame.nearFar.xy;let z=nf.x*nf.y/(nf.x+dep(o.clip)*(nf.y-nf.x));
 let al=a*clamp((z-o.info.z)/.8,0.,1.);
 if(al<.004){discard;}
 let c=(frame.sun.rgb*.11*(.55+.45*fu.y)+vec3f(.9,1.05,1.25)*.42)*vec3f(.92,.90,.87)*(.62+.6*n);
 return vec4f(c*al,al);
}
@fragment fn flash(o:Sprite)->@location(0) vec4f{
 if(dep(o.clip)>o.clip.z){discard;}
 let r=length(o.uv);let f=o.info.x;let a=atan2(o.uv.y,o.uv.x);
 let s=pow(max(0.,1.-r),3.)+.5*pow(max(0.,1.-r),1.5)*pow(abs(cos(a*2.5+f*3.)),14.);
 return vec4f((vec3f(60,24,6)*s+30.*pow(max(0.,1.-r*2.4),4.))*f,1.);
}
@fragment fn sparks(o:Sprite)->@location(0) vec4f{
 if(dep(o.clip)>o.clip.z){discard;}
 return vec4f(vec3f(30,13,3.5)*o.info.x*(1.-abs(o.uv.y)),1.);
}`;
export async function makePowder(d,E,U,noise3d,poseBuffer,T){
 const src=E.fx.children.filter(m=>m.geometry?.attributes.iid);
 const nodes=[src.find(m=>!m.geometry.attributes.pk&&!m.geometry.attributes.sk),src.find(m=>m.geometry.attributes.pk),src.find(m=>m.geometry.attributes.sk)];
 const {C,clipIds}=T.qa(), {ev,delay}=T.directShots;
 const clips=['teppo','zShot','nShot','uShot','vShot'].map(k=>'const '+k+':f32='+clipIds[k].toFixed(5)+';').join('\n');
 const table='const ev=array<vec4f,20>('+ev.map(line=>'vec4f('+line.map(x=>x.toFixed(6)).join(',')+')').join(',')+');';
 const module=d.createShaderModule({label:'wm F9 L9',code:shader.replace('//CLIPS',clips+'\n'+table)});
 const messages=await module.getCompilationInfo();
 for(const m of messages.messages)if(m.type==='error')throw Error('powder line '+m.lineNum+' '+m.message);
 const B=GPUBufferUsage;
 const source176=shader.slice(0,shader.indexOf('@group(0) @binding(2)'))+clips+'\n'+`struct Hold176{anchor:vec4f,state:vec4f,light203:f32}
@group(0) @binding(2) var<storage,read> issued:array<f32>;
@group(0) @binding(3) var<storage,read_write> pool:array<Hold176>;
@compute @workgroup_size(64) fn freeze176(@builtin(global_invocation_id) gid:vec3u){
 let i=gid.x;if(i>=u32(frame.nearFar.z)){return;}
 let key=issued[i];
 var h=pool[i];if(frame.scale.w>.5){h=Hold176();}
 h.state.y+=frame.scale.z;h.light203+=frame.nearFar.w;
 if(key==0.){pool[i]=h;return;}
 let iid=abs(key)-1.;let p=poses[u32(iid)];let k=p.c.x;
 let fwd=vec3f(sin(p.root.w),0,cos(p.root.w));let rgt=vec3f(-fwd.z,0,fwd.x);
 var live=p.b.x>0.&&p.c.z>.5&&all(abs(vec3f(iid)-frame.hero.xyz)>vec3f(.5));
 var q=vec2f(1.29,1.53);
 if(abs(k-zShot)<.4){q=vec2f(1.50,1.0);}
 else if(abs(k-nShot)<.4){q=vec2f(1.50,1.185);}
 else if(abs(k-uShot)<.4){q=vec2f(1.24,1.7);}
 else if(abs(k-vShot)<.4){q=vec2f(1.44,1.22);}
 else if(abs(k-teppo)>=.4){live=false;}
 let phase=p.c.y-frame.hero.w;
 let same=h.state.x==abs(key);
 let fire=live&&phase>=0.&&phase<3.6&&(!same||h.state.z<0.||phase<h.state.z-.1);
 if(!same){h.light203=10.;h.state=vec4f(abs(key),10.,-99.,0.);}
 if(fire){
  h.anchor=vec4f(p.root.xyz+(fwd*q.x+rgt*.07+vec3f(0,q.y,0))*frame.scale.y,p.root.w);
  h.light203=phase;h.state.y=phase;h.state.w=select(frame.scale.y,-frame.scale.y,key<0.);
 }
 h.state.z=select(-99.,phase,live);
 pool[i]=h;
}
`;
 const kernel=d.createShaderModule({label:'powder frozen origins',code:source176});
 const pipe176=await d.createComputePipelineAsync({layout:'auto',compute:{module:kernel,entryPoint:'freeze176'}});

 const layout=d.createBindGroupLayout({entries:[
  {binding:0,visibility:3,buffer:{}},{binding:1,visibility:1,buffer:{type:'read-only-storage'}},
  {binding:2,visibility:2,texture:{sampleType:'depth'}},{binding:3,visibility:2,texture:{viewDimension:'3d'}},{binding:4,visibility:2,sampler:{}},{binding:5,visibility:1,buffer:{type:"read-only-storage"}}]});
 const pipelineLayout=d.createPipelineLayout({bindGroupLayouts:[layout]});
 const passes=await Promise.all(['flash','powder','sparks'].map((entryPoint,i)=>{
  const blend={srcFactor:'one',dstFactor:i===1?'one-minus-src-alpha':'one'};
  return d.createRenderPipelineAsync({label:'powder '+entryPoint,layout:pipelineLayout,
   vertex:{module,entryPoint:'draw',buffers:[{arrayStride:4,stepMode:'instance',attributes:[{shaderLocation:0,offset:0,format:'float32'}]},
    {arrayStride:20,attributes:[{shaderLocation:1,offset:0,format:'float32x2'},{shaderLocation:2,offset:8,format:'float32x3'}]}]},
   fragment:{module,entryPoint,targets:[{format:'rgba16float',blend:{color:blend,alpha:blend}}]}});
 }));
 const buffer=(size,flag)=>d.createBuffer({size,usage:flag|B.COPY_DST});
 const uniforms=buffer(192,B.UNIFORM);
 const ids=nodes.map((m,j)=>buffer(m.geometry.attributes.iid.array.byteLength,j===0?B.VERTEX|B.STORAGE:B.VERTEX));
 const records=buffer(nodes[0].geometry.attributes.iid.array.length*48,B.STORAGE);
 const group176=d.createBindGroup({layout:pipe176.getBindGroupLayout(0),entries:[uniforms,poseBuffer,ids[0],records].map((buffer,binding)=>({resource:{buffer},binding}))});
 const geometry=nodes.map(m=>{
  const {position,pk,sk}=m.geometry.attributes;
  const a=new Float32Array(position.count*5);
  for(let i=0;i<position.count;i++)a.set([position.getX(i),position.getY(i),pk?.getX(i)??sk?.getX(i)??-1,sk?.getY(i)??-1,sk?.getZ(i)??-1],i*5);
  let b=buffer(a.byteLength,B.VERTEX);d.queue.writeBuffer(b,0,a);return b;
 });
 const noise=noise3d.createView({dimension:'3d'}),sample=d.createSampler({addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat',magFilter:'linear',minFilter:'linear'});
 const block=new Float32Array(48),stats={frames:0,draws:0,bytes:0,instances:[],submitted:0};
 let bg,last,lastEpoch176;
 function encode(enc,cam,depthTex,hdrView,sun){
  if(last!==depthTex){
   bg=d.createBindGroup({layout,entries:[{buffer:uniforms},{buffer:poseBuffer},depthTex.createView(),noise,sample,{buffer:records}].map((resource,binding)=>({resource,binding}))});
   last=depthTex;
  }
  cam.matrixWorldInverse.toArray(block,0);cam.projectionMatrix.toArray(block,16);
  C.uHeroGun.value.toArray(block,32);block[35]=delay;
  block.set(sun,36);block[39]=U.uTime.value;block[40]=C.uScale.value[0];block[41]=C.uScale.value[1];
  block[44]=cam.near;block[45]=cam.far;
  const f=nodes[0].geometry.frozen176;if(!f)throw Error('missing matching smoke176 entry');
  if(lastEpoch176!==f.epoch){enc.clearBuffer(records);lastEpoch176=f.epoch;}
  block[42]=f.dt;block[43]=+f.reset;block[46]=f.n;block[47]=f.light203;
  d.queue.writeBuffer(uniforms,0,block);
  stats.frames++;stats.submitted=stats.draws=0;stats.bytes=192;
  if(f.n){
   d.queue.writeBuffer(ids[0],0,f.slots,0,f.n);stats.bytes+=4*f.n;
   const c=enc.beginComputePass({label:'freeze wm F9 origins'});
   c.setPipeline(pipe176);c.setBindGroup(0,group176);c.dispatchWorkgroups(Math.ceil(f.n/64));c.end();
  }
  const pass=enc.beginRenderPass({label:'S33 wm F9 L9',colorAttachments:[{view:hdrView,loadOp:'load',storeOp:'store'}]});
  pass.setBindGroup(0,bg);
  for(let i=0;i<3;i++){
   const m=nodes[i],g=m.geometry,n=(m.visible&&m.material.visible)?g.instanceCount:0;
   stats.instances[i]=n;if(!n)continue;
   const b=ids[i===1?0:i];if(i===2){d.queue.writeBuffer(b,0,g.attributes.iid.array,0,n);stats.bytes+=4*n;}
   pass.setPipeline(passes[i]);pass.setVertexBuffer(0,b);pass.setVertexBuffer(1,geometry[i]);pass.draw(g.attributes.position.count,n);
   stats.draws++;stats.submitted+=g.attributes.position.count*n;
  }
  pass.end();
 }
 return {encode,stats,destroy(){for(const b of [uniforms,records,...geometry,...ids])b.destroy()}};
}

