// Optional Compute equivalent of index.html u.crowd and crowdShade.
// Reuse current FootPose storage. The GL path, shadow maps and S3 scheduling stay intact.
const point=thin=>`
struct Pose59 { root:vec4f, p1:vec4f, p2:vec4f }
struct Params59 { ground:vec4f, sun:vec4f }
@group(0) @binding(0) var<storage,read> agents59:array<Pose59>;
@group(0) @binding(1) var<uniform> cfg59:Params59;
struct V59 {
 @builtin(position) p:vec4f,
 @location(0) xy:vec2f,
 @location(1) @interpolate(flat) params:vec3f
}
@vertex fn vs59(@builtin(vertex_index) v:u32,@location(0) key:u32)->V59 {
 var o:V59;
 o.p=vec4f(2,2,2,1);
 let a=agents59[key&0xffffffu];
 if(!(a.p1.x>0. && a.p1.y>=.05)){return o;}
 let t=key>>24u;let horse=t==4u||t==7u;
 let sun=cfg59.sun;let ground=cfg59.ground;
 let h=select(select(1.75,3.1,t==6u),2.5,horse)*sun.w;
 let len=min(13.,h*sun.z);
 let r=select(.40,.62,horse)*sun.w;let radius=max(r,${thin?'(ground.z/4096.)':'ground.w'}*.9);
 let center=(a.root.xz+sun.xy*(len*.5)-ground.xy)/ground.z;
 if(any(abs(center)>vec2f(.5))){return o;}
 // Tight rectangle around GL's projected capsule. No skeleton or mesh buffers.
 let side=vec2f(sun.y,-sun.x);
 let cap=radius*1.25;
 o.xy=(vec2f(f32(v&1u),f32(v>>1u))*2.-1.)*vec2f(len*.5+cap,cap);
 let uv=center+(sun.xy*o.xy.x+side*o.xy.y)/ground.z;
 o.p=vec4f(uv*vec2f(2.,-2.),0.,1.);
 o.params=vec3f(len*.5,radius,min(1.,a.p1.y)*mix(1.,r/radius,.7));
 return o;
}
@fragment fn fs59(i:V59)->@location(0) vec4f {
 let h=i.params.x;let x=i.xy.x;
 let k=length(vec2f(x-clamp(x,-h,h),i.xy.y))/i.params.y;
 let fade=mix(1.,.62,smoothstep(-h,h,x));
 return vec4f((1.-smoothstep(.45,1.25,k))*i.params.z*fade);
}`;
const receiver=thin=>`
@group(2) @binding(0) var tCs59:texture_2d<f32>;
@group(2) @binding(1) var<uniform> uCs59:vec4f;
fn crowdShade59(p:vec3f)->f32 {
 let q=(p.xz-uCs59.xy)/uCs59.z;
 let edge=max(abs(q.x),abs(q.y));
 if(edge>=.5){return 0.;}
 let c=shStage(p,.485);
 var w=1.;
 if(c>=0){w=smoothstep(.45,1.,lightInfo(c).z);}
 if(w<=0.){return 0.;}
 let g=textureSampleLevel(nearLand,clampAir,p.xz/air.nearMap.xy+.5,0.).g; // fieldImage puts uTerr.r in nearLand.g
 let fade=(1.-smoothstep(.7,2.4,p.y-g))*(1.-smoothstep(.46,.5,edge));
 return textureSampleLevel(tCs59,clampAir,q+.5,0.).r*w*fade${thin?'*uCs59.w':''};
}
`;
export function shade59(source,thin=false){
 const mark=' var c=(dif/pi*wrap';
 if(source.split(mark).length!==2)throw Error('crowd59 lighting hook');
 return source.replace(' let ao=mix(textureSampleLevel(contactAO',' var ao=mix(textureSampleLevel(contactAO')
  .replace(mark,' if(!water){let cs59=crowdShade59(P);sh*=1.-.82*cs59;ao*=1.-.34*cs59;}\n'+mark)+receiver(thin);
}
export async function make59(d,T,poses,base,pipe,mode,engine87=null){
 // Sample E.Q on each encode. Explicit crowd59 flags always keep the legacy path.
 const adaptive=!!engine87&&mode==='quarter';
 const pick=mode==='sixteenth'?15:mode==='eighth'?7:0;
 const shade=await pipe('951 GL crowd lighting',shade59(base,pick||adaptive),'lighting','rgba16float');
 const mod=d.createShaderModule({label:'951 GL crowd capsules',code:point(pick||adaptive).replace('ground.z/4096.',globalThis.__mobileMaps?'ground.z/1024.':'ground.z/4096.')});
 const blend={operation:'add',srcFactor:'one',dstFactor:'one-minus-src'};
 const draw=await d.createRenderPipelineAsync({label:'951 GL crowd',layout:'auto',
  vertex:{module:mod,entryPoint:'vs59',buffers:[{arrayStride:4,stepMode:'instance',attributes:[{shaderLocation:0,format:'uint32',offset:0}]}]},
  primitive:{topology:'triangle-strip'},fragment:{module:mod,entryPoint:'fs59',targets:[{format:'r8unorm',blend:{color:blend,alpha:blend}}]}});
 const W=globalThis.__mobileMaps?1024:4096,mask={sixteenth:1,eighth:1,quarter:1,half:2,all:4},v=new Float32Array(8);
 const stats={mode,enabled:false,drawn:0,updates:0,bytes:0};
 let tex,keys,params,bg,inputs,sample,tiles;
 function init(){
  const p=T.qa(),n=p.Rt,src=p.C.tInst.value.image.data;
  if(!(n>0&&n<16777216&&src.length>=n*8))throw Error('crowd59 roster');
  tiles=[0,0,0,0,0];
  const bucket=i=>{const a=(Math.imul(i,1664525)+1013904223)>>>0;const h=a^(a>>>16);
   // Sparse modes draw only bucket zero. Preserve every legacy order.
   if(adaptive)return (h&3)?2:(h>>>2)&1;
   return pick?Number((h&pick)!==0):h&3};
  for(let i=0;i<n;i++)tiles[bucket(i)+1]++;
  for(let i=1;i<=4;i++)tiles[i]+=tiles[i-1];
  // Store both stable orders in one buffer. Preserve the R8 blending order
  // within each preset. No re-sort, re-upload or second pipeline on a switch.
  const count=adaptive?Math.max(1,tiles[2]+tiles[1]):n;
  const B=GPUBufferUsage,X=GPUTextureUsage;
  keys=d.createBuffer({label:'stable GL shadow ID order',size:count*4,usage:B.VERTEX,mappedAtCreation:true});
  const ids=new Uint32Array(keys.getMappedRange());
  if(adaptive){
   let a=0,b=tiles[2];
   for(let i=0;i<n;i++){
    const group=bucket(i);if(group===2)continue;
    const id=i|((src[8*i+6]&15)<<24);
    ids[a++]=id;if(!group)ids[b++]=id;
   }
  }else{
   const next=tiles.slice();
   for(let i=0;i<n;i++)ids[next[bucket(i)]++]=i|((src[8*i+6]&15)<<24);
  }
  keys.unmap();
  params=d.createBuffer({size:32,usage:B.COPY_DST|B.UNIFORM});
  tex=d.createTexture({label:'current crowd R8',format:'r8unorm',size:[W,W],usage:X.RENDER_ATTACHMENT|X.TEXTURE_BINDING});
  const view=tex.createView();
  bg=d.createBindGroup({layout:draw.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:poses}},{binding:1,resource:{buffer:params}}]});
  sample=d.createBindGroup({layout:shade.getBindGroupLayout(2),entries:[{binding:0,resource:view},{binding:1,resource:{buffer:params}}]});
  inputs={label:'GL crowd shadow refresh',colorAttachments:[{view,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}]};
  stats.bytes=W*W+count*4+32;
 }
 let forward,lastWidth=0,weight=0,lastH=0;
 const ramp=t=>{const x=Math.min(1,Math.max(0,t));return x*x*(3-2*x)};
 return {shade,stats,get sample(){return sample},
  encode(enc,cam,groundY,sun,s1Tx){
   const live=adaptive&&engine87.Q.name==='軽量'?'eighth':mode;
   const thin=pick||live==='eighth',rate=mask[live];
   stats.enabled=false;stats.drawn=0;stats.mode=live;
   const eye=cam.position,h=eye.y-groundY;
   const enter=thin&&!lastWidth;
   if(!rate||!(h>(enter?77:75)&&s1Tx>(enter ? .45 : .4)&&sun.y>=.02)||window.__crowd===0){
    lastWidth=weight=0;if(pick||adaptive)stats.weight=0;return false;
   }
   forward??=cam.position.clone();cam.getWorldDirection(forward);
   const dist=Math.min(2600,Math.max(5,h)/Math.max(.05,-forward.y));
   const target=Math.min(6200,Math.max(500,dist*2.5));
   // Expand immediately, delay contraction by 4% to avoid repeated atlas jumps.
   const hold=thin&&target<=lastWidth&&target>=lastWidth*Math.SQRT1_2*.96;
   const width=hold?lastWidth:2**(Math.ceil(Math.log2(target)*2)/2),step=width/W;
   const sn=Math.hypot(sun.x,sun.z);if(!(sn>1e-5))return false;
   if(!tex)init();
   const snap=x=>Math.round(x/step)*step;
   v.set([snap(eye.x+forward.x*dist),snap(eye.z+forward.z*dist),width,step,-sun.x/sn,-sun.z/sn,sn/sun.y,T.qa().C.uScale.value[0]]);
   if(thin){
    // Only sparse modes repurpose .w. Vertex step is still width/4096.
    // Start earlier on descent. At a constant speed the cubic's peak
    // slope is 1.5 / 12 per frame. Keep the old band for slow or still shots.
    const approach=lastWidth?Math.max(0,lastH-h):0;
    const band=Math.min(288,Math.max(32,12*approach));
    lastWidth=width;lastH=h;
    const goal=ramp((h-75)/band)*ramp((s1Tx-.4)/.28)*ramp((sun.y-.02)/.03);
    weight=Math.min(weight+.125,Math.max(weight-.125,goal));
    v[3]=stats.weight=weight;
   }else if(adaptive){
    // Width/4096 is the exact vertex step. The regular preset uses full weight.
    lastWidth=0;v[3]=stats.weight=weight=1;
   }
   d.queue.writeBuffer(params,0,v);
   const pass=enc.beginRenderPass(inputs);
   pass.setPipeline(draw);pass.setBindGroup(0,bg);pass.setVertexBuffer(0,keys);
   const drawn=adaptive?tiles[thin?1:2]:tiles[rate];
   pass.draw(4,drawn,0,adaptive&&thin?tiles[2]:0);pass.end();
   stats.enabled=true;stats.updates++;stats.drawn=drawn;stats.width=width;stats.tx=step;stats.h=h;
   return true;
  },
  destroy(){tex?.destroy();keys?.destroy();params?.destroy()}
 };
}
