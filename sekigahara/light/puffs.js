// 33f62b9 q9, executed after opaque lighting and plume composite, before TAAU.
// splats.encode(enc) owns the single D2 upload. Keep source order for 'over'.
const query185=new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search),use185=query185.get("gunPulse")!=="0"||["1","column"].includes(query185.get("signalPulse")??"column");
// Same fourteen appended, normally expired view-only points as the GL q9 pass.
const soil315=`
 if(data.y<0.){
  let m315=env.view*vec4f(world,1.);
  let z315= -m315.z;
  if(z315<env.bounds.x||z315>env.bounds.y){return o;}
  let p315=env.projection*m315;
  let size315=clamp(floor(-data.y)*.1*env.clock.z/z315,1.,700.);
  let corner315=vec2f(select(-1.,1.,(i&1u)!=0u),select(-1.,1.,(i&2u)!=0u));
  o.clip=vec4f(p315.xy+corner315*size315*env.bounds.zw*p315.w,p315.z,p315.w);
  o.uv=corner315;o.asz=vec3f(fract(-data.y),-1.-fract(f32(slot315)*.618),z315);
  return o;
 }`;
const code=`
struct CameraSmoke {
 view:mat4x4f,projection:mat4x4f,
 thin:vec4f,         // xz center, radius, strength, from td.uThin
 clock:vec4f,        // gameT, environment time, internal height / (2*tan(fov/2)), reverse flag
 bounds:vec4f,       // near, far, 1/w, 1/h
 sun:vec4f,
${use185?" pulse:vec4f,\n}\n@group(0) @binding(0) var<uniform> env:CameraSmoke;\n@group(0) @binding(1) var zScene:texture_depth_2d;\n@group(0) @binding(2) var smokeNoise:texture_3d<f32>;\n@group(0) @binding(3) var bilinear:sampler;\nstruct Interpolants {\n @builtin(position) clip:vec4f,\n @location(0) uv:vec2f,\n @location(1) @interpolate(flat) asz:vec3f,\n}\n@vertex fn q9vs(@builtin(vertex_index) i:u32,@builtin(instance_index) slot315:u32,@location(0) world:vec3f,@location(1) data:vec3f)->Interpolants{\n var o:Interpolants;\n o.clip=vec4f(2.,2.,0.,1.);"+soil315+"\n var age=env.clock.x-data.x;var seed=data.y;\n var travel=age;\n if(data.z<0.){\n  if(data.z< -1e8){age=-1.;}\n  else if(age>=0.){\n   travel=clamp(env.pulse.x+data.z,0.,age);\n   age=max(min(age,travel*9.),(age-260.)*(200./220.));\n  }\n }else if(data.z>=3.){travel=clamp(env.pulse.y-(data.z-3.),0.,max(0.,age));}if(data.z>90000.&&data.z<2e5){let capped=clamp(env.pulse.y-(data.z-1e5),0.,max(0.,age));travel=mix(age,min(age,capped+.02),.28);}if(data.z>9e5){\n  travel=max(0.,floor(env.clock.x*2.)*.5-data.x);\n  if(data.z>1000001.){travel=mix(travel,clamp(env.pulse.y-(data.z-1e6),0.,travel),.28);}\n  let flow=travel-env.pulse.y;\n  seed=.5+.12*sin(flow*.043)+.035*cos(flow*.117);\n }\n let nearSmoke=data.z>=1.9;\n let big=select(max(0.,data.z),0.,nearSmoke);let life=select(200.+big*300.,480.,nearSmoke);\n if(age<0.||age>life||(!nearSmoke&&age>=45.)){return o;}\n let k=clamp(travel/life,0.,1.);let f=clamp(age/life,0.,1.);\n var shift:vec3f;var size:f32;var opacity:f32;\n if(nearSmoke){\n  shift=vec3f(k*k*90.+sin(seed*40.+travel*.05)*(1.+k*8.),travel*1.2,k*k*25.+cos(seed*31.)*(1.+k*6.));\n  size=5.+26.*k;\n  opacity=pow(1.-f,1.5)*.6;\n }else{\n  shift=vec3f(sin(seed*40.)*k*28.+k*34.,k*(17.+big*40.),cos(seed*31.)*k*28.+k*9.);\n  // Carried by the wind and rising. It used to hang almost still in the air.\n  shift+=vec3f(.62+.25*sin(seed*17.),.10+.10*fract(seed*5.3),.20+.2*cos(seed*23.))*travel;\n  size=5.+(26.+big*50.)*sqrt(k);\n  opacity=(1.-f)*(1.-f":"}\n@group(0) @binding(0) var<uniform> env:CameraSmoke;\n@group(0) @binding(1) var zScene:texture_depth_2d;\n@group(0) @binding(2) var smokeNoise:texture_3d<f32>;\n@group(0) @binding(3) var bilinear:sampler;\nstruct Interpolants {\n @builtin(position) clip:vec4f,\n @location(0) uv:vec2f,\n @location(1) @interpolate(flat) asz:vec3f,\n}\n@vertex fn q9vs(@builtin(vertex_index) i:u32,@builtin(instance_index) slot315:u32,@location(0) world:vec3f,@location(1) data:vec3f)->Interpolants{\n var o:Interpolants;\n o.clip=vec4f(2.,2.,0.,1.);"+soil315+"\n let age=env.clock.x-data.x;let seed=data.y;let nearSmoke=data.z>=1.9;\n let big=select(data.z,0.,nearSmoke);let life=select(200.+big*300.,480.,nearSmoke);\n if(age<0.||age>life||(!nearSmoke&&age>=45.)){return o;}\n let k=clamp(age/life,0.,1.);\n var shift:vec3f;var size:f32;var opacity:f32;\n if(nearSmoke){\n  shift=vec3f(k*k*90.+sin(seed*40.+age*.05)*(1.+k*8.),age*1.2,k*k*25.+cos(seed*31.)*(1.+k*6.));\n  size=5.+26.*k;\n  opacity=pow(1.-k,1.5)*.6;\n }else{\n  shift=vec3f(sin(seed*40.)*k*28.+k*34.,k*(17.+big*40.),cos(seed*31.)*k*28.+k*9.);\n  // Carried by the wind and rising. It used to hang almost still in the air.\n  shift+=vec3f(.62+.25*sin(seed*17.),.10+.10*fract(seed*5.3),.20+.2*cos(seed*23.))*age;\n  size=5.+(26.+big*50.)*sqrt(k);\n  opacity=(1.-k)*(1.-k"}*.4)*(.42+big*.3);
 }
 opacity*=min(1.,age/3.+.15);
 let center=world+shift;
 if(env.thin.w!=0.&&env.thin.z>0.){
  opacity*=1.-env.thin.w*(1.-smoothstep(env.thin.z*.45,env.thin.z,distance(center.xz,env.thin.xy)));
 }
 if(!nearSmoke){opacity*=.6*(1.-smoothstep(8.,45.,age));}
 if(opacity<=.004){return o;}
 let mv=env.view*vec4f(center,1.);let z= -mv.z;
 if(z<env.bounds.x||z>env.bounds.y){return o;}
 let clip=env.projection*mv;
 // ANGLE/SwiftShader keeps the covered part when XY of the center is outside.
 // The primitive clipper now clips the footprint. Center Z still uses the original test.
  let diameter=clamp(size*select(.8,1.1,nearSmoke)*env.clock.z/z,1.,700.);
 let corner=vec2f(select(-1.,1.,(i&1u)!=0u),select(-1.,1.,(i&2u)!=0u));
 // WebGPU's positive NDC y already corresponds to -gl_PointCoord.y on screen.
 o.clip=vec4f(clip.xy+corner*diameter*env.bounds.zw*clip.w,clip.z,clip.w);
 o.uv=corner;o.asz=vec3f(opacity,seed,z);
 return o;
}
@fragment fn q9fs(f:Interpolants)->@location(0) vec4f {
 let q=f.uv;let r=length(q);if(r>=1.){discard;}
 let depth=textureLoad(zScene,vec2i(f.clip.xy),0);
 let nf=env.bounds.xy;
 let d=select(1.-depth,depth,env.clock.w>.5);
 let z=nf.x*nf.y/(nf.x+d*(nf.y-nf.x));
 let soft=clamp((z-f.asz.z)/select(4.,1.3,f.asz.y<0.),0.,1.);
 if(soft*f.asz.x<.004){discard;}
 let n=textureSampleLevel(smokeNoise,bilinear,vec3f(q*.30+f.asz.y*7.,f.asz.y*3.+env.clock.y*.03),0.).r;
 let m=textureSampleLevel(smokeNoise,bilinear,vec3f(q*.8+f.asz.y*3.,env.clock.y*.05),0.).b;
 let a=(1.-smoothstep(.15,1.,r+(n-.5)*1.3+(m-.5)*.5))*(1.-smoothstep(.36,1.,r+max(0.,m-.45)*.5))*f.asz.x*soft;
 if(a<.004){discard;}
 let l=.5+.5*dot(normalize(vec3f(q*.8,.6)),normalize(vec3f(.5,.7,.3)));
 var c=(env.sun.rgb*.095*l+vec3f(.9,1.05,1.25)*.42)*vec3f(.92,.90,.87)*(.62+.6*n);
 if(f.asz.y<0.){c=mix(vec3f(.060,.026,.011),vec3f(.66,.33,.105),clamp(.63*q.y+.52*n+.32*m+.07,0.,1.));}
 return vec4f(c*a,a);
}
`;
export async function createPuffs(d,E,U,noise3d,splats){
 const shader=d.createShaderModule({label:'S33 q9 depth-soft smoke points',code});
 const over={srcFactor:'one',dstFactor:'one-minus-src-alpha',operation:'add'};
 const pipe=await d.createRenderPipelineAsync({label:'S33 q9 premultiplied over',layout:'auto',
  vertex:{module:shader,entryPoint:'q9vs',buffers:[{arrayStride:24,stepMode:'instance',attributes:[
   {shaderLocation:0,offset:0,format:'float32x3'},{shaderLocation:1,offset:12,format:'float32x3'}]}]},
  fragment:{module:shader,entryPoint:'q9fs',targets:[{format:'rgba16float',blend:{color:over,alpha:over}}]},
  primitive:{topology:'triangle-strip',cullMode:'none'}});
 const data=new Float32Array(use185?52:48);
 const uni=d.createBuffer({label:'q9 camera and clock',size:data.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
 const noise=noise3d.createView({dimension:'3d'});
 const sample=d.createSampler({addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat',magFilter:'linear',minFilter:'linear'});
 const stats={frames:0,draws:0,instances:0,uploadBytes:0,readbackBytes:0,shared:true};
 let lastDepth,bg;
 function encode(enc,{cam,depthTex,hdrView,w,h,sunColor}){
  const src=E.splat.children[0],uniforms=src.material.uniforms;
  const count=splats.count;
  stats.frames++;stats.instances=0;stats.uploadBytes=0;
  if(!count||E.view!==undefined&&E.view!==0)return;
  if(!bg||lastDepth!==depthTex){
   bg=d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[{buffer:uni},depthTex.createView(),noise,sample].map((resource,binding)=>({resource,binding}))});
   lastDepth=depthTex;
  }
  cam.matrixWorldInverse.toArray(data,0);cam.projectionMatrix.toArray(data,16);
  uniforms.uThin.value.toArray(data,32);
  data[36]=uniforms.uNow.value;data[37]=U.uTime.value;
  // The direct test may override E.b.h. Preserve q9's original FOV convention without camera.zoom.
  data[38]=h/(2*Math.tan(cam.fov*Math.PI/360));data[39]=cam.reversedDepth===false?0:1;
  data[40]=cam.near;data[41]=cam.far;data[42]=1/w;data[43]=1/h;
  if(sunColor){data[44]=sunColor[0];data[45]=sunColor[1];data[46]=sunColor[2];}
  else U.uSunCol.value.toArray(data,44);
  if(use185){data[48]=uniforms.uPulse185?.value??0;data[49]=uniforms.uColumn185?.value??0;}
  d.queue.writeBuffer(uni,0,data);
  const pass=enc.beginRenderPass({label:'S33 q9 close smoke',colorAttachments:[{view:hdrView,loadOp:'load',storeOp:'store'}]});
  pass.setPipeline(pipe);pass.setBindGroup(0,bg);pass.setVertexBuffer(0,splats.buffer);pass.draw(4,count);pass.end();
  stats.draws++;stats.instances=count;stats.uploadBytes=data.byteLength;stats.gameT=data[36];stats.time=data[37];stats.px=data[38];
 }
 return {encode,stats,destroy(){bg=null;lastDepth=null;uni.destroy()}};
}

