// Port of the game's X5/ak late compound sprite. CPU flash() owns the sparse
// shooter list. No pose download and no extra simulation or queue submission.
export async function createArrows16(d,E,T,current,linear){
 const mesh=E.late.children.find(m=>m.geometry?.attributes?.ak?.itemSize===1&&m.geometry.attributes.iid);
 if(!mesh)throw Error('Missing X5 archery list');
 const geo=mesh.geometry,{position,ak,iid}=geo.attributes;
 const land=geo.attributes.landFX;
 const {C,clipIds}=T.qa();
 const code=`
struct Pose{root:vec4f,b:vec4f,c:vec4f}
struct ArrowFrame{view:mat4x4f,proj:mat4x4f,sunScale:vec4f,sizeNF:vec4f}
@group(0) @binding(0) var<uniform> fr:ArrowFrame;
@group(0) @binding(1) var<storage,read> poses:array<Pose>;
@group(0) @binding(2) var sceneZ:texture_depth_2d;
@group(0) @binding(3) var atmospheric:texture_2d<f32>;
@group(0) @binding(4) var linearClamp:sampler;
const yumi:f32=${clipIds.yumi.toFixed(4)};
const releaseAt:f32=${T.directArrowDelay.toFixed(4)};
fn h1(n:f32)->f32{return fract(sin(n)*43758.5453);}
struct Arrow{
 @builtin(position) clip:vec4f,
 @location(0) fu:vec2f,
 @location(1) px:f32,
 @location(2) vz:f32,
}
@vertex fn arrows(@location(0) iid:f32,@location(1) point:vec3f${land?",@location(2) landFX:vec4f":""})->Arrow{
 var o=Arrow(vec4f(0.,0.,-9.,1.),vec2f(0.),1.,0.);
 let pose=poses[u32(iid)];
 if(pose.b.x<=0.||pose.c.z<=.5||abs(pose.c.x-yumi)>.4){return o;}
 let ak=point.z;
 let u=pose.c.y-releaseAt+ak*.75+step(.5,ak)*.7*h1(iid*.53+ak);
 let t=u-6.*floor(u/6.);
 if(t>2.7){return o;}
 let yaw=pose.root.w;
 let fwd=vec3f(sin(yaw),0.,cos(yaw));let rgt=vec3f(-fwd.z,0.,fwd.x);
 let scale=fr.sunScale.w;
 let s=h1(iid*.37+ak*1.7);let el=.20+.22*h1(iid*.91+ak*2.3);
 let v=normalize(fwd*cos(el)+vec3f(0.,sin(el),0.)+rgt*(s-.5)*.10)*(34.+8.*s);
 ${land?"var":"let"} p=pose.root.xyz+(fwd*.8+vec3f(0.,1.42,0.))*scale+v*t-vec3f(0.,4.9*t*t,0.);
 ${land?"var":"let"} d=normalize(v-vec3f(0.,9.8*t,0.));
 ${land?`if(ak<.5&&landFX.w>0.){
  if(t>landFX.w){return o;}
  let k=t/landFX.w;
  let startFX=pose.root.xyz+(fwd*.8+vec3f(0.,1.42,0.))*scale;
  let liftFX=vec3f(0.,5.6*scale,0.);
  p=mix(startFX,landFX.xyz,k)+liftFX*k*(1.-k);
  d=normalize(landFX.xyz-startFX+liftFX*(1.-2.*k));
 }`:""}
 let a=mix(-min(.55,t*30.),.90,point.x*.5+.5);
 let c=(fr.view*vec4f(p+d*a*scale,1.)).xyz;
 let dv=(fr.view*vec4f(d,0.)).xyz;
 let side=cross(dv,normalize(c));let l=length(side);
 let sd=select(vec3f(1.,0.,0.),side/max(l,.001),l>.001);
 o.vz= -c.z;
 let px=max(.0001,o.vz*2./(fr.proj[1][1]*fr.sizeNF.y));
 let width=.032*scale+px;
 o.fu=vec2f(a,point.y*width/scale);o.px=px/scale;
 o.clip=fr.proj*vec4f(c+sd*point.y*width,1.);
 return o;
}
fn cover(hw:f32,y:f32,px:f32)->f32{
 return clamp((min(hw,y+px*.5)-max(-hw,y-px*.5))/px,0.,1.);
}
@fragment fn flight(o:Arrow)->@location(0) vec4f{
 let uv=o.clip.xy/fr.sizeNF.xy;
 let dims=textureDimensions(sceneZ);
 let xy=min(vec2u(uv*vec2f(dims)),dims-vec2u(1u));
 let depth=textureLoad(sceneZ,vec2i(xy),0);
 if(depth>o.clip.z){discard;}
 let a=o.fu.x;var k=1.;var c=vec3f(.30,.21,.11);var hw=.0042;
 if(a<0.){k=.30*(1.+a/.55);c=vec3f(.34,.29,.22);hw=.010;}
 else if(a>.82){c=vec3f(.16,.16,.17);hw=mix(.0085,.0008,(a-.82)/.08);}
 var alpha=cover(hw,o.fu.y,o.px);
 if(a>.035&&a<.185){
  let f=cover(.026*smoothstep(.035,.060,a)*(1.-.55*smoothstep(.08,.185,a)),o.fu.y,o.px);
  let tint=smoothstep(.075,.085,a)*(1.-smoothstep(.110,.120,a))+.8*smoothstep(.150,.158,a);
  c=mix(mix(vec3f(.46,.42,.35),vec3f(.13,.09,.06),tint),c,min(1.,alpha)*.6);
  alpha=max(alpha,f*.85);
 }
 let nf=fr.sizeNF.zw;
 let z=nf.x*nf.y/(nf.x+depth*(nf.y-nf.x));
 let trans=pow(clamp(textureSampleLevel(atmospheric,linearClamp,uv,0.).a,.001,1.),clamp(o.vz/max(z,1.),0.,1.));
 alpha=pow(alpha,.62)*k*trans;
 if(alpha<.004){discard;}
 return vec4f(c*(fr.sunScale.rgb*.10+vec3f(.34,.37,.42))*alpha,alpha);
}`;
 const module=d.createShaderModule({label:'S33 arrow flight',code});
 const errors=(await module.getCompilationInfo()).messages.filter(x=>x.type==='error');
 if(errors.length)throw Error('Arrow WGSL '+errors.map(x=>x.lineNum+':'+x.linePos+' '+x.message).join('\n'));
 const over={srcFactor:'one',dstFactor:'one-minus-src-alpha'};
 const pipeline=await d.createRenderPipelineAsync({
  label:'Late yumi arrows',layout:'auto',
  vertex:{module,entryPoint:'arrows',buffers:[
   {arrayStride:4,stepMode:'instance',attributes:[{shaderLocation:0,offset:0,format:'float32'}]},
   {arrayStride:12,attributes:[{shaderLocation:1,offset:0,format:'float32x3'}]},
   ...(land?[{arrayStride:16,stepMode:'instance',attributes:[{shaderLocation:2,offset:0,format:'float32x4'}]}]:[])]},
  primitive:{cullMode:'none'},
  fragment:{module,entryPoint:'flight',targets:[{format:'rgba16float',blend:{color:over,alpha:over}}]}
 });
 const B=GPUBufferUsage;
 const alloc=(size,usage)=>d.createBuffer({size,usage:usage|B.COPY_DST,label:'X5 archery'});
 const cpu=new Float32Array(40),uniform=alloc(cpu.byteLength,B.UNIFORM);
 const ids=alloc(iid.array.byteLength,B.VERTEX);
 const endpoints=land?alloc(land.array.byteLength,B.VERTEX):null;
 let oldTop=0;
 const src=new Float32Array(3*position.count);
 let single=0;
 for(let i=0;i<position.count;i++){
  const n=ak.getX(i);
  if(n<.5){if(i!==single)throw Error('Unordered X5 volley geometry');single++;}
  src.set([position.getX(i),position.getY(i),n],i*3);
 }
 if(!single||single%3||position.count%3)throw Error('Malformed X5 geometry');
 const verts=alloc(src.byteLength,B.VERTEX);d.queue.writeBuffer(verts,0,src);
 const stats={frames:0,staticBytes:src.byteLength};
 let group,prevDepth,prevField;
 function prepare(cam,depth,fieldView,W,H,block){
  const n=mesh.visible&&mesh.material.visible?geo.instanceCount:0;
  if(!Number.isInteger(n)||n<0||n>iid.count)throw Error('Bad arrow instance count: '+n);
  const volley=T.volley.value>=.5;
  const vertices=volley?position.count:single;
  stats.frames++;stats.instances=n;stats.volley=volley;stats.perInstance=vertices;
  stats.vertices=n*vertices;stats.bytes=0;stats.draws=0;stats.base=false;
  if(!n)return;
  if(prevDepth!==depth||prevField!==fieldView){
   group=d.createBindGroup({layout:pipeline.getBindGroupLayout(0),
    entries:[{buffer:uniform},{buffer:current},depth.createView({aspect:'depth-only'}),fieldView,linear]
     .map((resource,binding)=>({binding,resource}))});
   prevDepth=depth;prevField=fieldView;
  }
  cam.matrixWorldInverse.toArray(cpu,0);cam.projectionMatrix.toArray(cpu,16);
  cpu.set(block.subarray(40,43),32);cpu[35]=C.uScale.value[2];
  cpu.set([W,H,cam.near,cam.far],36);
  d.queue.writeBuffer(uniform,0,cpu);
  d.queue.writeBuffer(ids,0,iid.array,0,n);
  stats.bytes=cpu.byteLength+4*n;
  if(land){
   const top=land.impactTop||0,count=Math.max(oldTop,top);
   if(count){d.queue.writeBuffer(endpoints,0,land.array,0,count*4);stats.bytes+=16*count}
   oldTop=top;
  }
 }
 function draw(pass,base){
  if(!stats.instances)return;
  pass.setPipeline(pipeline);pass.setBindGroup(0,group);
  pass.setVertexBuffer(0,ids);pass.setVertexBuffer(1,verts);if(endpoints)pass.setVertexBuffer(2,endpoints);
  pass.draw(stats.perInstance,stats.instances);
  stats.draws=1;stats.base=base;
 }
 return {prepare,draw,stats,destroy(){endpoints?.destroy();uniform.destroy();ids.destroy();verts.destroy()}};
}
