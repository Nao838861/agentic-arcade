import {makeStageMask58} from './stageMask58.js?v=sakon78';
import './skin/skin.js';
import {createAgentBridge} from './agent.js';
import {createGreen} from './green/green.js';
// Actual projected vertical pixel span of the presentation area. Preserve any higher backing-buffer floor.
// H and camera below are from the same frame that renders the display.
function presentationHeightA3(canvas,H,camera,dpr=globalThis.devicePixelRatio||1){
 const box=canvas.getBoundingClientRect();
 const p=camera.projectionMatrix.elements,ratio=Math.abs(p[0]/p[5]);
 if(!(dpr>0&&isFinite(dpr)&&box.height>0&&box.width>0&&ratio>0&&isFinite(ratio)))return H;
 return Math.max(H,box.height*dpr,box.width*ratio*dpr);
}

import {createPose} from './pose/pose.js?v=kiba94-e255-b253-otani93-sasao240-ease227-hold218-stride216-gap203-live202-pace201-stride200-banner192-ride183-escort190b-lane169-sasao159-fence157-seed134-smooth112-ph104';
import {createGround} from './ground/ground.js?v=otani93-inner101-land133-lm119-mob1-land118';
import {createLight} from './light/light.js?v=aa241-ed217-rise217b-flash203-live202-pulse185e-impact177-dust187b-smoke182-fogrp2-tent124-reflect123-pair133-up122-sky129-zero127-head124-fog116-drs84-fog118-crowd87-cap119-mob1';
// Shadow depth is position-only, without vertex_index, fragment discard or vertex writes.
// Reuse one actual index at a seam iff every input to validity and position is identical.
// No quantization, triangle reordering or changes to any camera index buffer.
function shadowWeld43(mesh){
 const I=mesh.index?.array,A=mesh.attributes;
 const p=A?.position,b=A?.bn,a=A?.a0,N=p?.count;
 const raw=(x,n)=>x?.count===N&&x.itemSize===n&&!x.normalized&&!x.isInterleavedBufferAttribute&&x.array instanceof Float32Array&&x.array.length===n*N;
 if(!(I instanceof Uint16Array||I instanceof Uint32Array)||!I.length||I.length%3||mesh.index.count!==I.length||
    !(N>0&&N<=262144)||!raw(p,3)||!raw(b,3)||!raw(a,4))return null;
 const words=x=>new Uint32Array(x.array.buffer,x.array.byteOffset,x.array.length);
 const P=words(p),B=words(b),A0=words(a);
 // The hash only selects a bin. Compare all 10 words, including signed zero.
 const bins=1<<Math.ceil(Math.log2(2*N)),head=new Int32Array(bins),link=new Int32Array(N),alias=new Uint32Array(N);
 const out=new Uint32Array(I.length);
 let used=0,saved=0,changed=0;
 for(let i=0;i<I.length;i++){
  const j=I[i];
  if(j>=N)return null;
  if(!alias[j]){
   alias[j]=j+1;used++;
   const kind=a.array[4*j+2];
   // Whitelist rigid surface classes. Keep cloth, fur, flex, flags, all non-integer
   // attributes and all other material tags intact, including their normals and UVs.
   if((kind===0||kind===1||kind===6||kind===7)&&a.array[4*j+1]===0){
    const x=3*j,y=4*j,h=(Math.imul(P[x]^(P[x+1]>>>7),0x9e3779b1)^Math.imul(P[x+2]^P[x+1],0x85ebca77))>>>0;
    const slot=(h^(h>>>16))&(bins-1);
    for(let next=head[slot];next;next=link[next-1]){
     const k=next-1,u=k*3,v=k*4;
     if(P[x]===P[u]&&P[x+1]===P[u+1]&&P[x+2]===P[u+2]&&
        B[x]===B[u]&&B[x+1]===B[u+1]&&B[x+2]===B[u+2]&&
        A0[y]===A0[v]&&A0[y+1]===A0[v+1]&&A0[y+2]===A0[v+2]&&A0[y+3]===A0[v+3]){
      alias[j]=next;saved++;break;
     }
    }
    if(alias[j]===j+1){link[j]=head[slot];head[slot]=j+1;}
   }
  }
  out[i]=alias[j]-1;
  if(out[i]!==j)changed++;
 }
 return saved?{out,used,saved,changed}:null;
}

// S0 is redrawn each frame. A blocker must lie on a visible ray shifted
// TOWARD the sun, including rays into the fog. Keep only inward planes
// nonnegative on both the padded camera cone and the sunlight direction.
// The S0 depth pass does not read motion. No S1 history or buffer is shared.
function makeCone66(T3,stat){
 const vec=()=>new T3.Vector3(),n=vec(),x=vec(),y=vec(),f=vec(),corners=[vec(),vec(),vec(),vec()];
 return (c,L,R,tex,b)=>{
  stat.planes=0;b[43]=0;
  const w=c.matrixWorld,p=c.projectionMatrix.elements;
  if(!(c.isPerspectiveCamera&&R>0&&R<=20.25&&L.y>=.02&&L.y<=.52&&tex>0&&tex<=.04&&
      p[0]>.2&&p[5]>.2&&p[11]===-1&&Math.abs(p[8])+Math.abs(p[9])<.1)||
      p[1]||p[3]||p[4]||p[7]||p[12]||p[13]||p[15])return;
  x.setFromMatrixColumn(w,0);y.setFromMatrixColumn(w,1);f.setFromMatrixColumn(w,2).negate();
  if(!(Math.abs(x.lengthSq()-1)+Math.abs(y.lengthSq()-1)+Math.abs(f.lengthSq()-1)+
       Math.abs(x.dot(y))+Math.abs(x.dot(f))+Math.abs(y.dot(f))<1e-4))return;
  const tx=1/p[0]+.05,ty=1/p[5]+.05,dx=p[8]/p[0],dy=p[9]/p[5];
  for(let i=0;i<4;i++)corners[i].copy(f).addScaledVector(x,dx+(i&1?tx:-tx)).addScaledVector(y,dy+(i&2?ty:-ty));
  b.fill(0,32,48);
  function keep(){
   if(!(n.lengthSq()>1e-8))return;
   n.normalize();
   if(!(n.y>=-.32&&n.dot(L)>=-1e-8))return;
   for(let j=0;j<4;j++)if(!(n.dot(corners[j])>=-1e-8))return;
   n.toArray(b,32+4*stat.planes++);
  }
  // Side planes reject casters that are *behind* the receivers, even
  // when their light-space XY overlaps. Fill unused slots with tangents.
  for(let i=0;i<4;i++){
   const s=i&1?-1:1;
   n.copy(i<2?x:y).multiplyScalar(s).addScaledVector(f,i<2?tx-s*dx:ty-s*dy);keep();
  }
  for(let j=0;j<4&&stat.planes<4;j++){
   n.crossVectors(corners[j],L);if(n.dot(f)<0)n.negate();keep();
  }
  if(stat.planes){b[35]=1+24*tex;b[43]=-66;stat.active++}
 };
}

// Shadow 1 only. A potential light ray ends anywhere in the infinite view cone,
// including fog and offscreen casters. Project the four slopes along the sun.
// The two tangent planes through the eye bound their convex cone in light XY.
function s1Envelope(T3,stat,side96=false){
 // S1 depth alone has no motion target. Preserve both fan planes and S1LOD.
 const sides=side96?[new T3.Vector3(),new T3.Vector3(),new T3.Vector3(),new T3.Vector3()]:null;
 let count96=0;
 const vec=()=>new T3.Vector3(),eye=vec(),f=vec(),x=vec(),y=vec(),n=vec();
 const edge=[vec(),vec()],corner=[vec(),vec(),vec(),vec()];
 let used=0,reach=0;
 function rays(c,pad){
  const p=c.projectionMatrix.elements,w=c.matrixWorld;
  if(p[1]||p[4]||p[3]||p[7]||p[12]||p[13]||p[11]!==-1||p[15]||
     !(p[0]>0&&p[5]>0)||!Number.isFinite(p[8]+p[9]))return false;
  f.setFromMatrixColumn(w,2).negate();x.setFromMatrixColumn(w,0);y.setFromMatrixColumn(w,1);
  for(let k=0;k<4;k++)corner[k].copy(f).addScaledVector(x,((k&1?1:-1)+p[8])/p[0]+(k&1?pad:-pad))
   .addScaledVector(y,((k&2?1:-1)+p[9])/p[5]+(k&2?pad:-pad));
  return true;
 }
 function inside(v,tol){
  for(let j=0;j<4;j++)if(!(v.dot(corner[j])>=tol))return false;
  return true;
 }
 return {
  covers(c){
   if(!used)return true;
   if(!rays(c,0)||eye.distanceToSquared(c.position)>reach*reach)return false;
   for(let j=0;j<used;j++)if(!inside(edge[j],0))return false;
   // Held S1 must contain the current view too. Rebuild before any read.
   for(let j=0;j<count96;j++)if(!inside(sides[j],0))return false;
   return true;
  },
  fit(c,sun,radius,texel,b){
   used=0;eye.copy(c.position);reach=.08*radius+.5;
   if(rays(c,.085)){
    for(let i=0;i<4&&used<2;i++){
     n.crossVectors(corner[i],sun);
     if(n.lengthSq()<1e-8)continue;
     n.normalize();if(n.dot(f)<0)n.negate();
     if(!inside(n,-1e-7)||used&&n.dot(edge[0])>.999999)continue;
     edge[used++].copy(n);
    }
   }
   stat.planes=used;stat.fits++;
   if(side96){
    count96=0;b[47]=0;
    // Each kept plane contains every padded view ray AND its extrusion
    // toward the sun. No ground-height or screen-depth assumptions.
    if(used&&radius<=1024&&sun.y>=.12){
     for(let i=0;i<4;i++){
      const lo=i<2?0:i-1,hi=i<2?i+1:3;
      n.crossVectors(corner[lo],corner[hi]);
      if(!(n.lengthSq()>1e-9))continue;
      n.normalize();if(n.dot(f)<0)n.negate();
      if(n.dot(sun)>1e-5&&inside(n,-1e-7))sides[count96++].copy(n);
     }
     if(count96){
      b.fill(0,16,32);
      for(let j=0;j<count96;j++)sides[j].toArray(b,16+4*j);
      b[47]=-96;
     }
    }
    stat.side96=count96;
   }
   if(!used)return;
   // The shadow depth shaders do not consume previous-frame motion.
   // Allow for stale S1 reuse, both PCSS footprints, normal bias and rounding.
   edge[0].toArray(b,32);b[35]=reach+22*texel+1;
   edge[used-1].toArray(b,36);b[39]=0;
   b[43]=-36;
  }
 };
}

// Three MRTs, 20 B including depth. Signed tag on G1.a:
// negative class 2 = dialogue skin (original XYZ, optical coefficient zero);
// negative other class = two signed oct components plus full FP16 optical Z.
// All other pixels keep original XYZ. Restore abs(a) before material decode.
function sparse46(replace){
 const encode=String.raw`
fn packN46(b:vec4f,optics:f32)->vec4f {
 if(optics==0.){return b;}
 // Match the pre-existing FP16 rounding before normalising.
 // Match the tested attachment packing. quantizeToF16 can round
 // differently on SwiftShader. Keep optics and material at FP16.
 let xy47=unpack2x16float(pack2x16float(b.xy));
 let z47=unpack2x16float(pack2x16float(b.zw)).x;
 let n=vec3f(xy47,z47)*2.-1.;
 var p=n.xy/max(1e-8,dot(abs(n),vec3f(1.)));
 if(n.z<0.){p=(1.-abs(p.yx))*select(vec2f(1.),vec2f(-1.),p<vec2f(0.));}
 // Finite normal half codes only: 0x0400..0x43ff per sign.
 let q=vec2u(round(clamp(abs(p),vec2f(0.),vec2f(1.))*16383.))+vec2u(1024u);
 let a=unpack2x16float(q.x|(q.y<<16u));
 return vec4f(select(a,-a,p<vec2f(0.)),optics,-max(.04,b.w));
}
`;
 const decode=String.raw`
fn usesOct46(b:vec4f)->bool{return b.w<0.&&(b.w> -4.||b.w<= -6.);}
fn unpackN46(b:vec4f)->vec3f {
 if(!usesOct46(b)){return normalize(b.xyz*2.-1.);}
 let bits=pack2x16float(abs(b.xy));
 let q=vec2u(bits&65535u,bits>>16u)-vec2u(1024u);
 let p=vec2f(q)*(1./16383.)*select(vec2f(1.),vec2f(-1.),b.xy<vec2f(0.));
 let z=1.-dot(abs(p),vec2f(1.));
 let t=max(0.,-z);
 return normalize(vec3f(p+select(vec2f(-t),vec2f(t),p<vec2f(0.)),z));
}
`;
 const split=(s,k,n=1)=>replace(s,'@location(2) '+k+':vec4f','@location(2) '+k+':vec2f',n);
 return {
  sparse:true,formats:['rgba8unorm','rgba16float','rg16float'],
  actors(s){
   const start=s.indexOf('cls=2.;let x='),end=s.indexOf('}else if(gl<.125)',start);
   if(start<0||end<0||s.split('cls=2.').length!==2||/\btr\s*=/.test(s.slice(start,end)))throw Error('gbSparse: incompatible skin');
   s=split(s,'motion');
   s=replace(s,'o.motion=vec4f(vel,tr,0.);','o.motion=vel;o.norm=packN46(o.norm,tr);',2);
   s+=encode;return replace(s,'o.motion.w=select(0.,1.,i32(.5*o.norm.w)==2);',
    'if(i32(.5*o.norm.w)==2){o.norm.w= -o.norm.w;}');
  },
  trees(s){
   s=split(s,'motion',2);
   s+=encode;return replace(s,'o.motion=vec4f(clamp((now.xy/now.w-prev.xy/prev.w)*.5,vec2f(-1),vec2f(1)),leaf*.55,0.);',
    'o.motion=clamp((now.xy/now.w-prev.xy/prev.w)*.5,vec2f(-1),vec2f(1));o.norm=packN46(o.norm,leaf*.55);');
  },
  ground(s){
   s+=encode;return replace(split(s,'g2'),
    'o.g2=vec4f(select(vec2f(0),clamp(motion,vec2f(-1),vec2f(1)),abs(v.prev.w)>.0001),wood*.15+meadow*.12,0.);',
    'o.g2=select(vec2f(0),clamp(motion,vec2f(-1),vec2f(1)),abs(v.prev.w)>.0001);o.g1=packN46(o.g1,wood*.15+meadow*.12);');
  },
  grass(s){
   s+=encode;return replace(split(s,'velocity'),'o.velocity=vec4f(vel,v.color.a,0.);','o.velocity=vel;o.normal=packN46(o.normal,v.color.a);');
  },
  shade(s){
   s=replace(s,'@group(0) @binding(3) var g2:texture_2d<f32>;','');
   s=replace(s,'let b=textureLoad(g1,q,0);let vel=textureLoad(g2,q,0);',
    'let b46=textureLoad(g1,q,0);let b=vec4f(b46.xyz,abs(b46.w));let optical46=select(0.,b46.z,usesOct46(b46));');
   s=replace(s,'let N=normalize(b.xyz*2.-1.);','let N=unpackN46(b46);');
   s+=decode;return replace(s,'vel.z','optical46',2);
  },
  ao(s){
   s+=decode;return replace(s,'normalize(textureLoad(normals,center,0).xyz*2.-1.)','unpackN46(textureLoad(normals,center,0))');
  },
  speaker(s){
   s=replace(s,'@group(0) @binding(5) var speakerMask:texture_2d<f32>;','');
   s=replace(s,'if(textureLoad(speakerMask,i,0).w!=1.){discard;}let base=textureLoad(skinFrame,i,0);',
     '');
   s=replace(s,'if(i32(.5*normal.w)!=2){return base;}','if(normal.w> -4.||normal.w<= -6.){discard;}let base=textureLoad(skinFrame,i,0);');
   return replace(s,'if(i32(g.w*.5)!=2||textureLoad(speakerMask,tap,0).w!=1.)','if(g.w> -4.||g.w<= -6.)');
  }
 };
}

// WebGPU only. Lighting needs the optical coefficient; TAA and blur need
// XY. Split the producers without adding any sampled texture to a pass.
// Only the dialogue skin branch has W=1. Its Z is always zero. -2 is
// outside all material domains and exactly representable in binary16.
async function otaniFence149(d,game,ground,formats,view,buffer,bind,info){
 const rows=game.world.fence?.all?.flatMap(w=>w.meshes149||[]).concat(game.world.fence.scenery153||[]);
 if(!rows?.length)return ()=>{};
 const B=GPUBufferUsage,q=d.queue;
 const code=`
 struct Frame{clip:mat4x4f,vp:mat4x4f,prior:mat4x4f}
 @group(0) @binding(0) var<uniform> f:Frame;
 @group(0) @binding(1) var samp:sampler;
 @group(0) @binding(2) var grain:texture_2d<f32>;
 struct V{@location(0) p:vec3f,@location(1) n:vec3f,@location(2) c:vec3f,@location(3) k:f32,
  @location(4) a:vec4f,@location(5) b:vec4f,@location(6) r:vec4f,@location(7) t:vec4f}
 struct P{@builtin(position) pos:vec4f,@location(0) p:vec3f,@location(1) n:vec3f,@location(2) c:vec4f}
 @vertex fn vs(v:V)->P{
  let m=mat3x3f(v.a.xyz,v.b.xyz,v.r.xyz);
  let p=m*v.p+v.t.xyz;
  return P(f.clip*vec4f(p,1.),p,m*v.n,vec4f(v.c,v.k));
 }
 @vertex fn vsDepth(v:V)->@builtin(position) vec4f{
  return f.clip*vec4f(mat3x3f(v.a.xyz,v.b.xyz,v.r.xyz)*v.p+v.t.xyz,1.);
 }
 struct G{@location(0) a:vec4f,@location(1) b:vec4f,@location(2) m:${formats[2]==='rg16float'?'vec2f':'vec4f'}${formats.length===4?',@location(3) extra:f32':''}}
 @fragment fn fs(v:P,@builtin(front_facing) face:bool)->G{
  let n=normalize(v.n)*select(-1.,1.,face);
  let uv=select(select(v.p.xy,v.p.zy,abs(n.x)>abs(n.z)),v.p.xz,abs(n.y)>.75);
  let g=textureSample(grain,samp,uv*vec2f(2.2,.22)).g;
  let wood=v.c.w>1.5&&v.c.w<2.5;
  let color=v.c.xyz*select(1.,.55+.9*g,wood);
  let a=f.vp*vec4f(v.p,1.);let b=f.prior*vec4f(v.p,1.);
  let motion=select(vec2f(0),clamp((a.xy/a.w-b.xy/b.w)*.5,vec2f(-1),vec2f(1)),abs(b.w)>.0001);
  var o:G;
  o.a=vec4f(sqrt(clamp(color*1.18,vec3f(0),vec3f(1))),0.);
  o.b=vec4f(n*.5+.5,select(.85,.8,wood));
  o.m=${formats[2]==='rg16float'?'motion':'vec4f(motion,0.,0.)'};
  return o;
 }`;
 const module=d.createShaderModule({label:'Otani stockade',code});
 const buffers=[{arrayStride:40,attributes:[0,1,2,3].map(i=>({shaderLocation:i,format:i===3?'float32':'float32x3',offset:i*12}))},
  {arrayStride:64,stepMode:'instance',attributes:[0,1,2,3].map(i=>({shaderLocation:i+4,format:'float32x4',offset:i*16}))}];
 const pipes=await Promise.all([false,true].map(z=>d.createRenderPipelineAsync({
  label:z?'Otani shadow':'Otani fence',layout:'auto',vertex:{module,entryPoint:z?'vsDepth':'vs',buffers},
  fragment:z?undefined:{module,entryPoint:'fs',targets:formats.map(format=>({format}))},
  primitive:{cullMode:'none'},depthStencil:{format:'depth32float',depthCompare:z?'less':'greater-equal',depthWriteEnabled:true}
 })));
 const stats=info.otani149={rows:rows.map(m=>m.count),draws:[0,0,0],bytes:0,updates:0};
 const pack175=(m,offset=0,length)=>{
  const a=m.geometry.attributes,count=length??a.position.count,v=new Float32Array(count*10);
  for(let j=0;j<count;j++){
   for(let k=0;k<3;k++){
    v[j*10+k]=a.position.array[3*(j+offset)+k];v[j*10+3+k]=a.normal.array[3*(j+offset)+k];v[j*10+6+k]=a.color.array[3*(j+offset)+k]
   }
   v[j*10+9]=a.kind.array[j+offset]
  }
  return v
 };
 const data=rows.map(m=>{
  const v=pack175(m),count=v.length/10;
  const ix=m.geometry.index?.array;
  stats.bytes+=(ix?.byteLength||0)+v.byteLength+m.instanceMatrix.array.byteLength;
  return {m,count,index:ix&&buffer('Fence indices',ix,B.INDEX),size:ix?.length,type:ix instanceof Uint16Array?'uint16':'uint32',vb:buffer('Otani panel',v,B.VERTEX),ib:buffer('Otani transforms',m.instanceMatrix.array.byteLength,B.VERTEX),version:-1}
 });
 // Single WebGL source. Update only after a formation rebuild, including alternate HQs.
 let camps175,cloth175,identity175,spans175=[];
 const groups=new WeakMap();let maps,bg;
 return (pass,mat,level=-1,sun=null)=>{
  const current=game.troops.camp175;
  if(current&&current!==camps175&&current.mesh===camps175?.mesh&&current.changes?.size&&current.changes.size<80){
   for(const [first,count] of current.changes)q.writeBuffer(cloth175,first*40,pack175(current.mesh,first,count));
   current.changes.clear();camps175=current
  }
  if(current&&current!==camps175){
   current.changes?.clear();
   const {mesh,ranges}=current;
   const v=pack175(mesh),T=game.T3;
   if(!identity175)identity175=buffer('Camp identity',new Float32Array(new T.Matrix4().elements),B.VERTEX);
   if(cloth175?.size===v.byteLength)q.writeBuffer(cloth175,0,v);
   else{cloth175?.destroy();cloth175=buffer('Camp cloth',v,B.VERTEX)}
   spans175=ranges.map(([first,count])=>{
    const sub=new T.BufferAttribute(mesh.geometry.attributes.position.array.subarray(3*first,3*(first+count)),3);
    const boundingSphere=new T.Box3().setFromBufferAttribute(sub).getBoundingSphere(new T.Sphere());
    if(game.troops.fall180)boundingSphere.radius+=4;return {first,count,boundingSphere,userData:{shMax:1},parent:mesh,visible:true}
   });
   stats.cloth175={sections:v.length/360,camps:ranges.length,bytes:v.byteLength+64};
   camps175=current
  }
  const visible=m=>{
   if(!m.visible||!m.parent||level>m.userData.shMax)return false;
   const {center:c,radius}=m.boundingSphere;
   for(let i=0;i<3;i++)for(let sign=-1;sign<=1;sign+=2){
    const x=mat[3]+sign*mat[i],y=mat[7]+sign*mat[i+4],z=mat[11]+sign*mat[i+8];
    if(x*c.x+y*c.y+z*c.z+mat[15]+sign*mat[i+12]<-radius*Math.hypot(x,y,z))return false
   }
   return true
  };
  const drawCamps=current?.mesh.visible&&current.mesh.parent&&level<=1;
  if(!rows.some(visible)&&!(drawCamps&&spans175.some(visible)))return;
  if(sun){
   if(!groups.has(sun))groups.set(sun,bind(pipes[1].getBindGroupLayout(0),[sun]));
   pass.setPipeline(pipes[1]);pass.setBindGroup(0,groups.get(sun))
  }else{
   if(!bg||maps!==ground.greenMaps){
    maps=ground.greenMaps;bg=bind(pipes[0].getBindGroupLayout(0),[view,maps.repeat,maps.grain])
   }
   pass.setPipeline(pipes[0]);pass.setBindGroup(0,bg)
  }
  if(drawCamps){
   pass.setVertexBuffer(0,cloth175);pass.setVertexBuffer(1,identity175);
   for(const part of spans175)if(visible(part)){
    pass.draw(part.count,1,part.first);stats.draws[level+1]++
   }
  }
  for(const item of data){
   const m=item.m,a=m.instanceMatrix;
   if(!visible(m))continue;
   // WebGL compacts a.array per frustum. Use the updated, unsorted transforms here.
   const matrices=a.siteFull173||a.array,instances=a.siteFull173?matrices.length/16:m.count;
   if(a.version!==item.version){q.writeBuffer(item.ib,0,matrices);item.version=a.version;stats.updates++}
   pass.setVertexBuffer(0,item.vb);pass.setVertexBuffer(1,item.ib);if(item.index){pass.setIndexBuffer(item.index,item.type);pass.drawIndexed(item.size,instances)}else pass.draw(item.count,instances);stats.draws[level+1]++
  }
 };
}

function opticLayout45(options,limits,nav){
 const sparse=options.get('gbSparse')==='1';
 if(options.get('compute')!=='1'||sparse===(options.get('gbOptic')==='1'))return null;
 if(!(limits.maxColorAttachments>=4&&limits.maxColorAttachmentBytesPerSample>=24)||
    /iPad|iPhone|iPod/.test(nav.userAgent)||(nav.maxTouchPoints>1&&/Mac/.test(nav.platform)))return null;
 const replace=(src,a,b,n=1)=>{
  const pieces=src.split(a);
  if(pieces.length!==n+1)throw Error('gbOptic shader mismatch: '+a);
  return pieces.join(b);
 };
 if(sparse)return sparse46(replace);
 const split=(s,key,n=1)=>replace(s,'@location(2) '+key+':vec4f',
   '@location(2) '+key+':vec2f,@location(3) optical45:f32',n);
 return {
  formats:['rgba8unorm','rgba16float','rg16float','r16float'],
  actors(s){
   s=split(s,'motion');
   s=replace(s,'o.motion=vec4f(vel,tr,0.);','o.motion=vel;o.optical45=tr;',2);
   return replace(s,'o.motion.w=select(0.,1.,i32(.5*o.norm.w)==2);',
    'if(i32(.5*o.norm.w)==2){o.optical45=-2.;}');
  },
  trees(s){
   s=split(s,'motion',2);
   s=replace(s,'o.motion=vec4f(clamp((now.xy/now.w-prev.xy/prev.w)*.5,vec2f(-1),vec2f(1)),leaf*.55,0.);',
    'o.motion=clamp((now.xy/now.w-prev.xy/prev.w)*.5,vec2f(-1),vec2f(1));o.optical45=leaf*.55;');
   return replace(s,'o.motion=shade.motion;','o.motion=shade.motion;o.optical45=shade.optical45;');
  },
  ground(s){
   return replace(split(s,'g2'),
    'o.g2=vec4f(select(vec2f(0),clamp(motion,vec2f(-1),vec2f(1)),abs(v.prev.w)>.0001),wood*.15+meadow*.12,0.);',
    'o.g2=select(vec2f(0),clamp(motion,vec2f(-1),vec2f(1)),abs(v.prev.w)>.0001);o.optical45=wood*.15+meadow*.12;');
  },
  grass(s){
   return replace(split(s,'velocity'),'o.velocity=vec4f(vel,v.color.a,0.);','o.velocity=vel;o.optical45=v.color.a;');
  },
  shade(s){
   s=replace(s,'let vel=textureLoad(g2,q,0);','let k45=textureLoad(g2,q,0).x;let optical45=select(k45,0.,k45== -2.);');
   return replace(s,'vel.z','optical45',2);
  },
  speaker(s){
   s=replace(s,'textureLoad(speakerMask,i,0).w!=1.','textureLoad(speakerMask,i,0).x!= -2.');
   return replace(s,'textureLoad(speakerMask,tap,0).w!=1.','textureLoad(speakerMask,tap,0).x!= -2.');
  }
 };
}


const get=async f=>{const r=await fetch(new URL(f==='draw'&&new URLSearchParams(globalThis.location?.search).get('soil191')!=='0'?'draw191.wgsl?v=soil191-a1951':(f+'.wgsl'+(f==='draw'?'?v=coat102-hr65-a1951':'')),import.meta.url));if(!r.ok)throw Error(f);return r.text()};
const assert=(v,m)=>{if(!v)throw Error(m)};
// Static layout for caster selection. Lanes retain their original source IDs.
// Preserve the one-block-per-chief contract for commands 405 and above.
function casterTable35(segments,groups,typeCounts){
 const start=performance.now(),roles=groups.length;
 let n=0;
 for(let g=0;g<roles;g++)n+=g<7?Math.ceil(typeCounts[g]/16):groups[g][1]-groups[g][0];
 if(!n||n>=segments.length)return null;
 const mem=new Float32Array((n+roles)*4+n*16),lane=new Uint32Array(16);
 let dst=0,end=(n+roles)*4,mixed=0,indirectLanes=0;
 for(let g=0;g<roles;g++){
  const [from,to,offset,stride]=groups[g];
  const mark=dst;
  if(g>=7){
   for(let k=from;k<to;k++)mem.set(segments[k],4*dst++);
  }else if(from<to){
   const scale=segments[from][3];
   let used=0,continuous=true;
   for(let k=from;k<to;k++){
    const [base,len,role,size]=segments[k];
    if(role!==g||scale!==size||base<0||base+len>16777216)return null;
    for(let j=0;j<len;j++){
     const id=base+j;
     if(used&&id!==lane[0]+used)continuous=false;
     lane[used++]=id;
     if(used===16||(k===to-1&&j===len-1)){
      const at=4*dst++;
      mem[at]=continuous?lane[0]:-end/4;mem[at+1]=used;
      mem[at+2]=g;mem[at+3]=scale;
      if(!continuous){
       mem.set(lane,end);end+=16;mixed++;indirectLanes+=used;
      }
      used=0;continuous=true;
     }
    }
   }
  }
  mem.set([mark,dst,offset,stride],4*(n+g));
 }
 if(dst!==n)return null;
 const table=mem.subarray(0,end);
 return {table,n,mixed,indirectLanes,ms:performance.now()-start};
}


// All input IDs stay in source order, including chiefs and attachment slots.
// pack once on creation. Mixed sizes or IDs outside the packed ABI use the stock path.
function listTable39(segments,groups,typeCounts){
 const start=performance.now(),roles=groups.length;
 const n=typeCounts.reduce((sum,c)=>sum+Math.ceil(c/128),0);
 if(!n||n>=65536||roles!==10)return null;
 const table=new Float32Array((n+roles)*4+n*128);
 let tile=0,longest=0;
 for(let role=0;role<roles;role++){
  const [begin,end,offset,stride]=groups[role];
  const count=typeCounts[role],first=tile,size=segments[begin]?.[3];
  const base=4*(n+roles)+128*tile;
  let slot=0;
  for(let j=begin;j<end;j++){
   const seg=segments[j];
   if(seg[2]!==role||seg[3]!==size||seg[0]<0||seg[0]+seg[1]>0x3fffff||
      !Number.isInteger(seg[0])||!Number.isInteger(seg[1])||seg[1]<1||seg[1]>16)return null;
   for(let k=0;k<seg[1];k++)table[base+slot++]=seg[0]+k;
  }
  if(slot!==count)return null;
  for(let i=0;i<count;i+=128){
   table.set([(base+i)/4,Math.min(128,count-i),role,size],4*tile++);
  }
  longest=Math.max(longest,tile-first);
  table.set([first,tile,offset,stride],4*(n+role));
 }
 if(tile!==n)return null;
 return {table,n,longest,ms:performance.now()-start};
}



// Compute-only S2 L5 shadow shapes. No new skin or animation path.
function footCaster51(source,indices,slot,mode){
 const lean=mode==='lean';
 if(![5,13,21,29].includes(slot)||indices?.length!==3*(slot===21?108:96)||
   source.length%18||!['lean','tight'].includes(mode))return null;
 const v=[],ix=[],old=new Map();
 function reuse(i){
  if(!old.has(i)){old.set(i,v.length/18);v.push(...source.subarray(18*i,18*i+18))}
  return old.get(i);
 }
 function push(x,y,z,b,nx=0,ny=1,nz=0,kind=0){
  const id=v.length/18;
  v.push(x,y,z,nx,ny,nz,1,1,1,b,b,0,b<9?1:0,0,kind,b<9?.5:0,0,0);
  return id;
 }
 function tube(n,rows){
  let a;
  for(const [x,y,z,rx,ry,b] of rows){
   const r=[];
   for(let i=0;i<(rx?n:1);i++){
    const co=rx?Math.cos(i*2*Math.PI/n):0,si=rx?Math.sin(i*2*Math.PI/n):0;
    r.push(push(x+co*rx,y,z+si*ry,b,co,rx?0:1,si));
   }
   if(a)for(let i=0;i<n;i++){
    const u=a[i%a.length],w=a[(i+1)%a.length],p=r[i%r.length],q=r[(i+1)%r.length];
    if(u!==w)ix.push(u,p,w);
    if(p!==q)ix.push(p,q,w);
   }
   a=r;
  }
 }
 for(let k=0;k<indices.length;k+=3){
  const i=indices[k]*18,b=source[i+9],flag=source[i+13]>.5;
  // Preserve all weapons and banners including their UV, flag visibility and animation.
  if(!flag&&!(b>=15&&b<=17)){
   if(lean)continue;
   if(b<=1)continue;
  }
  ix.push(reuse(indices[k]),reuse(indices[k+1]),reuse(indices[k+2]));
 }
 if(lean){
  tube(3,[[0,.715,0,.28,.21,0],[0,1.40,0,.26,.18,1]]);
  tube(4,[[0,1.40,0,.20,.20,2],[0,slot===29?1.88:1.74,0,0,0,2]]);
  for(const sign of [-1,1]){
   const b=sign>0?3:6;
   ix.push(push(sign*.15,1.33,-.10,b),push(sign*.28,1.34,.10,b),push(sign*.2,.739,.02,b+1));
  }
 }else{
  // End rings and tip are unchanged. Only the waist is spanned directly.
  tube(4,[[0,.735,0,.246,.184,0],[0,1.33,0,.212,.152,1],[0,1.444,0,0,0,1]]);
 }
 if(lean)for(const sign of [-1,1]){
  const b=sign>0?9:12,x=sign*.098;
  tube(3,[[x,.86,0,.124,.126,b],[x,.01,.04,0,.076,b+1]]);
 }
 if(ix.length>=indices.length||ix.length%3||!v.every(Number.isFinite))return null;
 return {v:new Float32Array(v),ix:new Uint32Array(ix)};
}
// Only regular infantry L5 in the second far shadow map. Angled cards are
// fixed to the skeleton. No camera-facing offset or unlit main-pass model.
function low52(source,indices,slot,faces){
 if(![5,13,21,29].includes(slot)||indices?.length!==3*(slot===21?108:96)||
   source.length%18||![4,8,16].includes(faces))return null;
 const v=[],ix=[];
 function point(x,y,z,b,gl=0){
  const id=v.length/18;
  v.push(x,y,z,0,1,0,1,1,1,b,b,0,b<9?1:0,0,0,gl,0,0);
  return id;
 }
 function quad(a,b,c,d){ix.push(a,b,c,b,d,c)}
 const crest=slot===29?1.88:1.727;
 if(faces<=8){
  // A pair of intersecting, double-sided trapezoids. The front profile
  // follows the feet and head, the shorter side sheet tracks the hips.
  quad(point(-.155,.01,.04,13),point(.155,.01,.04,10),
       point(-.233,crest-.068,2e-3,2),point(.233,crest-.068,2e-3,2));
  quad(point(0,.34,-.148,0),point(0,.34,.177,0),
       point(0,1.56,-.164,1),point(0,1.56,.166,1));
 }else{
  quad(point(-.24,.72,0,0),point(.24,.72,0,0),point(-.305,1.395,0,1),point(.305,1.395,0,1));
  quad(point(0,.72,-.182,0),point(0,.72,.182,0),point(0,1.395,-.165,1),point(0,1.395,.165,1));
  // Crossed head panels with common crown, each leg ends on its own foot.
  const top=point(0,crest,0,2);
  ix.push(point(-.235,1.366,0,2),point(.235,1.366,0,2),top,
          point(0,1.366,-.217,2),point(0,1.366,.217,2),top);
  for(const sign of [-1,1]){
   const b=sign>0?10:13,x=sign*.098;
   quad(point(x-.067,.01,-.024,b),point(x+.067,.01,.105,b),
        point(x-.112,.865,-.044,b-1),point(x+.112,.865,.057,b-1));
  }
 }
 if(faces>4){
  // Take the weapon endpoints from the L5 geometry (long and short yari,
  // musket, bow). Preserve the original weapon-bone axis and flag panel.
  let lo=Infinity,hi=-Infinity,begin=-1,end=-1,flag=0;
  const remap=new Map();
  for(let at=0;at<source.length;at+=18){
   if(source[at+9]!==15)continue;
   const y=source[at+1];
   if(y<lo){lo=y;begin=at}
   if(y>hi){hi=y;end=at}
  }
  if(!(hi>lo))return null;
  const bow=slot===21,rifle=slot===13;
  const z0=bow?source[begin+2]:0,z1=bow?source[end+2]:0;
  const w=rifle?.019:bow?.012:.016,gl=(bow||rifle)?.5:0;
  const blade=(dx,dz)=>quad(point(-dx,lo,z0-dz,15,gl),point(dx,lo,z0+dz,15,gl),
                           point(-dx,hi,z1-dz,15,gl),point(dx,hi,z1+dz,15,gl));
  blade(w*.8,w*.6);if(faces===16)blade(-w*.6,w*.8);
  for(let i=0;i<indices.length;i+=3){
   if(source[18*indices[i]+13]<=.5)continue;
   for(let j=i;j<i+3;j++){
    const k=indices[j];
    if(!remap.has(k)){remap.set(k,v.length/18);v.push(...source.subarray(k*18,k*18+18))}
    ix.push(remap.get(k));
   }
   flag++;
  }
  if(flag!==2)return null;
 }
 return ix.length===faces*3&&v.every(Number.isFinite)?{v:new Float32Array(v),ix:new Uint32Array(ix)}:null;
}
export async function create(game){
 const {eng:E,troops:T,T3,U}=game;
 const options=new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search);
 // Local Compute defaults. Explicit URL values always win, including 0 and off.
 if(options.get('compute')==='1'){
  for(const k of ['troopBundles','index16','g1Reuse','treeSpan','s1Fan','joint48','platePack','aaFit']){
   if(!options.has(k))options.set(k,'1');
  }
  if(!options.has('outline31'))options.set('outline31','single');
  if(!options.has('treeTaper'))options.set('treeTaper','leaf');
  if(!options.has('s3Tiles')&&!options.has('s3Sleep'))options.set('s3Tiles','16');
  if(!options.has('gbSparse')&&options.get('gbOptic')!=='1')options.set('gbSparse','1');
  if(!options.has('shadowWeld'))options.set('shadowWeld','1');
  if(!options.has('mainPack'))options.set('mainPack','dense');
  if(!options.has('footShape'))options.set('footShape','plates');
  if(!options.has('lodShape'))options.set('lodShape','outer');
  if(!options.has('mountR1'))options.set('mountR1','spare');
  if(!options.has('s1Lod'))options.set('s1Lod','mid');
  // Keep the original shadowPack and mainGate comparisons addressable.
  if(!options.has('list128')&&options.get('shadowPack')!=='1')options.set('list128','1');
  if(!options.has('listGate')&&options.get('mainGate')!=='1')options.set('listGate','1');
 }
 const reuseG1=options.get('compute')==='1'&&options.get('g1Reuse')==='1';
 // The product comparison path has one renderer contract. No second pose simulation,
 // CSS-dependent LOD loss, partial vegetation or QA-only size/quality overrides.
 if(options.get('compute')==='1'){
  for(const k of ['singlePose','displayFloor','s11'])options.set(k,'1');
  for(const k of ['directHeight','directWarm','qaShadow','casterCut','s11Audit'])options.delete(k);
 }
 const [common,select,baseDraw252]=await Promise.all(['common','select','draw'].map(get));
 // Flag252: specialize once at module setup, before the existing shader
 // variants. Index only forwards this tag on desktop with the stock palette.
 const mode252=new URL(import.meta.url).searchParams.get('flag252');
 let draw=baseDraw252;
 let sdk=globalThis.FootSkin;
 if(mode252==='mid'){
  function swap252(s,a,b,n=1){
   if(s.split(a).length!==n+1)throw Error('Flag252: incompatible source '+a);
   return s.replaceAll(a,b);
  }
  {
   let wgsl=swap252(sdk.wgsl,'mix(select(select(.13,.85,typ==5u),.80,typ==4u),select(.72,1.4,typ==4u||typ==5u),smoothstep(90.,340.,d))',
    'select(select(.13,.85,typ==5u),.80,typ==4u)',2); // current and previous

   draw=swap252(draw,'mix(select(.13,.85,typ==5u),select(.72,1.4,typ==5u),smoothstep(90.,340.,distance(frame.eye.xyz,p.xyz)))','select(.13,.85,typ==5u)');
   {
    for(const key of ['fr-ftHash(seed*151.3)','select(r,1.5,ftEnv.factors.x>1.5)-ftHash(seed*151.3)'])
     wgsl=swap252(wgsl,'smoothstep(0.,.10,'+key,'smoothstep(0.,.10-.088*smoothstep(90.,340.,d),'+key);
    draw=swap252(draw,'smoothstep(0.,.10,rate-ftHash','smoothstep(0.,.10-.088*smoothstep(90.,340.,distance(frame.eye.xyz,p.xyz)),rate-ftHash');
   }
   {
    wgsl=swap252(wgsl,'select(select(.13,.85,typ==5u),.80,typ==4u)','select(select(.34,.85,typ==5u),.80,typ==4u)',2);
    draw=swap252(draw,'select(.13,.85,typ==5u)','select(.34,.85,typ==5u)');
    wgsl=swap252(wgsl,'.10-.088*smoothstep(90.,340.,d)','mix(select(.43,.10,typ>=3u),.012,smoothstep(90.,340.,d))',2);
    draw=swap252(draw,'.10-.088*smoothstep(90.,340.,distance(frame.eye.xyz,p.xyz))','mix(select(.43,.10,typ>=3u),.012,smoothstep(90.,340.,distance(frame.eye.xyz,p.xyz)))');
   }
   sdk={...sdk,wgsl};
  }
  draw=swap252(draw,'ftUnit[clan+2u].rgb,.135)*.86;','ftUnit[clan+2u].rgb,ftUnit[clan+1u].a)*.965;');
  draw=swap252(draw,'v.rough=.86;v.ex=b.y;','v.rough=.86;if(a.pos.z>1.5){v.n=vec3f(f.x,0.,f.y);v.rough=.9;v.trans=.72;}v.ex=b.y;');
  // The flags use the existing two-sided normal handling. Keep the fast
  // card material (no texture reads) and pass transmission through fade.y.
  draw=swap252(draw,'if(v.attire.z<0.){rough=v.norm.w;}','if(v.attire.z<0.){rough=v.norm.w;tr=v.fade.y;}');
 }
 let adapter=E.r.adapter93??await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
 assert(adapter,'WebGPU unavailable');
 if(window.__cloudOnly)assert(adapter.info.architecture==='swiftshader','software-only');
 const fps34=options.get('compute')==='1'?Number(options.get('drs')):0;
 const ask34=fps34===30||fps34===60;
 const menu54=options.get('compute')==='1'&&options.get('aaFit')==='1';
 const canTime=adapter.features.has('timestamp-query');
 let timing=options.get('gpuTime')==='1'&&canTime;
 let rate34=(menu54||ask34)&&canTime?(await import('./drs.js?v=fogrp2').catch(()=>null))?.createAdaptive:null;
 let d;
 try{d=await adapter.requestDevice({requiredFeatures:timing||rate34?['timestamp-query']:[]})}
 catch(error){
  if(!rate34)throw error;
  // requestDevice consumes the adapter even when the optional feature fails.
  rate34=null;timing=false;
  const fallback=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
  if(!fallback)throw error;
  if(window.__cloudOnly)assert(fallback.info.architecture==='swiftshader','software-only');
  adapter=fallback;d=await adapter.requestDevice();
 }
 const B=GPUBufferUsage,X=GPUTextureUsage,q=d.queue;
 const before={run:T.runPose,stats:T.singleStats,statsOwn:Object.hasOwn(T,'singleStats')};
 let layer,failed=false;
 try{
 if(globalThis.__mobileMaps){
  const l=d.limits;
  assert(l.maxStorageBuffersPerShaderStage>=8&&l.maxTextureDimension2D>=8192&&l.maxColorAttachments>=4&&l.maxColorAttachmentBytesPerSample>=24&&l.maxBindGroups>=4&&l.maxVertexAttributes>=16&&l.maxStorageBufferBindingSize>=134217728,'mobile device limits');
 }
 const renderer=E.r,gl=renderer.adapter93?null:renderer.getContext(),canvas=renderer.domElement;
 const p=T.qa(),types=[0,1,2,5,4,3,6,7,8,9];
 const slots=80,chiefs=T.leads,chiefWords=slots*5+5;
 const segments=[],groups=[],typeCounts=[];let cursor=0;
 for(let slot=0;slot<types.length;slot++){
  const type=types[slot],begin=segments.length;
  let count=0;
  if(type>=7){
   for(const l of chiefs){
    if(type!==7&&type!==l.b)continue;
    const id=l.s+(type===7?0:1),a=p.C.tInst.value.image.data;
    assert(id>=0&&id<p.Rt&&a[id*8+4]===-1-l.i&&Math.trunc(a[id*8+6])%16===type,'chief ID '+id);
    segments.push([id,1,slot,p.C.uScale.value[type]]);count++;
   }
  }else for(const cohort of p.dt)for(const part of cohort.parts){
   if(part.t!==type)continue;
   count+=part.n;
   for(let j=0;j<part.n;j+=16)segments.push([part.s+j,Math.min(16,part.n-j),slot,p.C.uScale.value[type]]);
  }
  const stride=Math.max(count,1);
  groups.push([begin,segments.length,cursor,stride]);typeCounts.push(count);cursor+=stride*8;
 }
 const blocks=segments.length,capacity=Math.max(...typeCounts);
 assert(capacity&&blocks&&blocks<65536,'invalid troop layout');
 const data=Float32Array.from(segments.concat(groups).flat());
 const info={idBytes:cursor*8,types,adapter:adapter.info?.architecture,timing,capacity,typeCounts,blocks,eligible:typeCounts.reduce((a,b)=>a+b),population:p.Rt,geometry:[],error:null,frames:0,apiImageBytesPerFrame:0};
 const drs=rate34?.(d,info,ask34?fps34:0);
 if(ask34&&!drs)info.drs={target:fps34,reason:canTime?'timing-init-failed':'no-timestamp',level:0,bytes:0,changes:0};
 let encoding=false,enabled=true,epoch=1,scene=T.bound,invalidated=true,shown=false;
 const stop=e=>{game.mobileProbe?.fail(e);if(enabled){console.error("direct951",String(e),e?.stack);info.error=String(e)}enabled=false;E.fresh=1;canvas.style.opacity=wasOpacity;showLayer(false);window.__directError=String(e)};
 const wasOpacity=canvas.style.opacity;
 let close113=game.mobileProbe?.watch113?.(d,game.mobileProbe,stop);
 // #view canvas {display:block} can override the browser's [hidden] rule.
 function showLayer(on){
  if(!layer)return;
  layer.hidden=!on;
  if(on)layer.style.removeProperty('display');else layer.style.setProperty('display','none','important');
 }
 d.addEventListener('uncapturederror',e=>stop(game.mobileProbe?'uncaptured '+e.error.message:e.error.message));d.lost.then(e=>{if(!failed)stop(game.mobileProbe?"device lost "+e.reason+" "+e.message:e.message)});
 d.pushErrorScope('validation');
 // Only the immutable triangle-list index buffers may shrink. Instance IDs,
 // indirect arguments, counts, offsets and draw order keep their original ABI.
 const useI16=options.get('compute')==='1'&&options.get('index16')==='1';
 const shortIB=useI16?new WeakSet():null;
 const fmtIB=ib=>shortIB?.has(ib)?'uint16':'uint32';
 const ibStats=info.index16={enabled:useI16,short:0,wide:0,sourceBytes:0,uploadedBytes:0,paddingBytes:0};
 function compactIB(data){
  // All legacy index uploads arrive as Uint32Array. In a triangle-list,
  // index 65535 is a vertex, not a restart marker.
  if(!useI16||!(data instanceof Uint32Array)||!data.length)return data;
  for(let i=0;i<data.length;i++)if(data[i]>65535)return data;
  // queue.writeBuffer requires a multiple of four bytes. The pad is never drawn.
  const out=new Uint16Array(data.length+(data.length&1));
  out.set(data);return out;
 }
 const buffer=(name,bytes,usage=B.STORAGE)=>{
  const index=usage===B.INDEX;
  if(index){
   ibStats.sourceBytes+=bytes.byteLength;
   // Horse coat supplies its own width. Never compact untyped consumers here.
   const typed=name.startsWith('index ')||name.startsWith('chief I ')||name==='rest index';
   const packed=typed?compactIB(bytes):bytes;
   if(packed!==bytes){ibStats.short++;ibStats.paddingBytes+=packed.byteLength-bytes.length*2;}
   else if(useI16&&packed instanceof Uint16Array)ibStats.short++;else ibStats.wide++;
   bytes=packed;ibStats.uploadedBytes+=bytes.byteLength;
  }
  const f=d.createBuffer({label:name,size:bytes.byteLength||bytes,usage:usage|B.COPY_SRC|B.COPY_DST});
  if(index&&useI16&&bytes instanceof Uint16Array)shortIB.add(f);
  if(bytes.byteLength)q.writeBuffer(f,0,bytes);return f;
 };
 const bind=(layout,entries)=>d.createBindGroup({layout,entries:entries.map((resource,binding)=>({binding,resource:resource instanceof GPUBuffer?{buffer:resource}:resource}))});
 const mode48=options.get('compute')==='1'?options.get('joint48'):null;
 const want48=(mode48==='1'||mode48==='cost')&&d.limits.maxStorageBuffersPerShaderStage>=7&&d.limits.maxBindGroups>=3;
 const skin=sdk.create(d,T,undefined,want48);
 // Different LOD index lists and fallen actor wrappers can share immutable vertex streams.
 // No lifetime crosses a GPUDevice. A repaired normal can depend on triangle order.
 const streams=info.streams22={requestedBytes:0,uploadedBytes:0,vertexHits:0,indexHits:0,morphHits:0,repaired:0,skippedBytes:0,saved:{},uploaded:{}};
 const vCache=new WeakMap(),iCache=new WeakMap(),mCache=new WeakMap();
 const baseFields=['position','normal','color','bn','a0','uv'],faceFields=['position','m0','m1','m2','m3','m4','m5'];
 function attributesStamp(mesh,fields){
  const tag=[];
  for(const k of fields){
   const a=k==='index'?mesh.index:mesh.attributes[k];tag.push(a);
   if(a)tag.push(a.array,a.count,a.itemSize,a.version,a.normalized,a.offset,a.data?.stride,a.data?.version);
  }
  return tag;
 }
 function shared(mesh,label,kind,cache,fields,source,pack){
  const stamp=attributesStamp(mesh,fields),old=cache.get(source);
  if(old&&old.stamp.length===stamp.length&&old.stamp.every((x,i)=>x===stamp[i])){
   const n=old.buffer.size;
   streams[kind+'Hits']++;streams.skippedBytes+=n;streams.requestedBytes+=n;
   streams.saved[label]=(streams.saved[label]||0)+n;
   return old.buffer;
  }
  const hint={},data=pack(hint);
  const out=buffer(label,data,kind==='index'?B.INDEX:B.VERTEX),n=out.size;
  streams.requestedBytes+=n;streams.uploadedBytes+=n;
  streams.uploaded[label]=(streams.uploaded[label]||0)+n;
  if(hint.repaired)streams.repaired++;
  else cache.set(source,{stamp,buffer:out});
  return out;
 }
// Retain only referenced rows in first use order. Keep every index reference.
function primary44(mesh,sdk,detail,original48=null){
 const raw=mesh.index?.array,n=mesh.attributes.position?.count;
 if(!n||n>262144||!(raw instanceof Uint16Array||raw instanceof Uint32Array)||raw.length!==mesh.index.count||
    !raw.length||raw.length%3||raw.length>600000)return null;
 const widths={position:3,normal:3,color:3,bn:3,a0:4,uv:2,m0:3,m1:3,m2:3,m3:3,m4:3,m5:3};
 for(const [k,a] of Object.entries(mesh.attributes)){
  if(a.isInstancedBufferAttribute)continue;
  if(widths[k]!==a.itemSize||a.count!==n||a.normalized||a.isInterleavedBufferAttribute||!(a.array instanceof Float32Array))return null;
 }
 const index=new Uint32Array(raw.length),order=new Uint32Array(Math.min(n,raw.length)),id=new Uint32Array(n);
 let used=0;
 for(let j=0;j<raw.length;j++){
  const x=raw[j];if(x>=n)return null;
  if(!id[x]){order[used]=x;id[x]=++used}
  index[j]=id[x]-1;
 }
 // Preserve first incident triangle for every normal repair. No change
 // to the original WebGL mesh, alternative profiles or their index arrays.
 const attributes={};
 for(const k of ['position','normal','color','bn','a0','uv']){
  const a=mesh.attributes[k];if(!a)continue;
  attributes[k]={count:used,itemSize:a.itemSize,getX:i=>a.getX(order[i]),getY:i=>a.getY(order[i]),
   getZ:i=>a.getZ(order[i]),getW:i=>a.getW(order[i])};
 }
 const hint={},vertex=sdk.vertices({attributes,index:{array:index}},hint);
 if(vertex.length!==18*used)return null;
 // Plates L0/1 previously sampled streamV(original). Repairs depend on the
 // first incident triangle in that source, not the joined profile order.
 if(original48&&hint.repaired){
  const old=sdk.vertices(original48);
  for(let i=0;i<used;i++){
   const v=18*i+3,o=18*order[i]+3;
   vertex[v]=old[o];vertex[v+1]=old[o+1];vertex[v+2]=old[o+2];
  }
 }
 let extra=null;
 if(detail){
  extra=new Float32Array(used*18);
  for(let k=0;k<6;k++){
   const attr=mesh.attributes['m'+k];if(!attr)continue;
   for(let i=0;i<used;i++){
    const j=18*i+3*k;extra[j]=attr.getX(order[i]);extra[j+1]=attr.getY(order[i]);extra[j+2]=attr.getZ(order[i]);
   }
  }
 }
 return {index,vertex,extra,active:used,used,source:n,repair:!!hint.repaired};
}

 const flag44=options.get('compute')==='1'?options.get('mainPack'):null;
 const ask44=flag44==='dense';
 // Alternative living infantry profiles can still reference the original sparse buffers.
 // Leave those profiles and all shadow-recording bindings alone.
 const active44=ask44&&['0','off'].includes(options.get('footShape'));
 const counter44=ask44?(info.mainPack={requested:flag44,active:active44,
  shapeGuard:!active44,initialMs:0,restMs:0,fallbacks:0,body:[],details:[]}):null;
 function build44(mesh,id,detail=false,original48=null){
  const t=performance.now(),pack=primary44(mesh,sdk,detail,original48);
  if(!pack){counter44.fallbacks++;return null;}
  const ib=buffer('index main44 '+id,pack.index,B.INDEX);
  const pos=buffer('vertex main44 '+id,pack.vertex,B.VERTEX);
  const extra=detail?buffer('morph main44',pack.extra,B.VERTEX):null;
  const {used,source,active,repair}=pack;
  const stats={id,used,source,active,repair,refs:pack.index.length,vb:pos.size,ib:ib.size,morph:extra?.size||0};
  if(detail){counter44.restMs+=performance.now()-t;counter44.details.push(stats);}
  else{counter44.initialMs+=performance.now()-t;counter44.body.push(stats);}
  return {pos,extra,index:ib,indexFormat:fmtIB(ib),count:pack.index.length,unique44:active};
 }
 function streamV(mesh,label){
  return shared(mesh,label,'vertex',vCache,baseFields,mesh.attributes.position,h=>sdk.vertices(mesh,h));
 }
 function streamI(mesh,label){
  if(!mesh.index)return null;
  return shared(mesh,label,'index',iCache,['index'],mesh.index,()=>new Uint32Array(mesh.index.array));
 }
 function streamFace(mesh){
  const src=mesh.attributes,N=src.position.count;
  return shared(mesh,'closed eyes','morph',mCache,faceFields,src.position,()=>{
   const face=new Float32Array(N*18);
   for(let k=0;k<6;k++){
    const a=src['m'+k];if(!a)continue;
    for(let i=0;i<N;i++){let j=i*18+k*3;face[j]=a.getX(i);face[j+1]=a.getY(i);face[j+2]=a.getZ(i)}
   }
   return face;
  });
 }
 const meta=new Uint32Array(chiefWords+chiefs.length*10),geometry=[],reused=new Map();
 const weld43=options.get('compute')==='1'&&options.get('shadowWeld')==='1';
 const shade43=weld43?[]:null;
 // Resolve profile indices once, then compact the actual visible index stream.
 // Shadow slots start at 3. Keep the original indirect metadata for them.
 const plate48=ask44&&options.get('footShape')==='plates'&&options.get('platePack')==='1';
 const profiles48=plate48?new Map():null;
 const active48=plate48?new Map():null;
 const stat48=plate48?(info.platePack={slots:[],profileMs:0,skipped:0,bytes:0}):null;
 const data43=weld43?(info.shadowWeld={enabled:true,meshes:[],indexBytes:0,prepareMs:0}):null;
 for(const type of types)for(let l=0;l<8;l++){
  const chief=type>=7,auxiliary=type===3||type===6||chief,tiers=p.F0[type];
  const heroAvailable=tiers?.length>=5&&[0,1,3,4].every(k=>tiers[k]?.m?.geometry?.attributes?.position);
  const id=chief?(type===7&&l===0&&p.chiefBody?-7:4*type+Math.max(0,Math.min(2,l-3))):auxiliary?(l<4&&heroAvailable?[-1,-2,-4,-5][l]:4*type+[0,0,0,0,1,2,3,3][l]):[-1,-2,-4,-5,type*4+1,p.C0[type]??type*4+2,p.far3[type]??type*4+3,type===4?(p.far3[type]??type*4+3):p.p0][l];
  const mesh=type>=8&&l===0&&p.standard29?.[type]?p.standard29[type].m.geometry:id===-7?p.chiefBody:id===-5&&type!==4&&!auxiliary?p.F0[type][4].footMiddle:id<0?p.F0[type][-id-1].m.geometry:p.F[id]?.m.geometry;assert(mesh?.attributes?.position,'Missing regular mesh '+id);
  if(weld43&&type<7&&l>=3&&l<=5){
   const start=performance.now(),map=shadowWeld43(mesh);
   if(map){
    const i=geometry.length,ib=buffer('index shadow '+i,map.out,B.INDEX);
    shade43[i]=[ib,fmtIB(ib)];
    data43.indexBytes+=ib.size;
    data43.meshes.push({slot:i,type,l,indices:map.out.length,refs:map.changed,used:map.used,saved:map.saved,bytes:ib.size});
   }
   data43.prepareMs+=performance.now()-start;
  }
  if(plate48&&l<3&&(type===0||type===1||type===2||type===5)&&tiers?.length===5&&tiers[4].footMiddle){
   if(!profiles48.has(type)){
    const t=performance.now();profiles48.set(type,p.footProfile(type));
    stat48.profileMs+=performance.now()-t;
   }
   const i=geometry.length,part=profiles48.get(type)[l],chosen=part??mesh;
   // Live profiles can share raw attribute objects across tiers. Validate
   // identity before using their indices to address the original stream.
   if(mesh.index&&(!part||l<2&&baseFields.every(k=>part.attributes[k]===mesh.attributes[k]))){
    const g=build44(chosen,i,false,part?mesh:null);
    if(g){
     const n=mesh.index.count;
     meta[5*i]=n;geometry.push([g.pos,g.index,g.indexFormat]);
     info.geometry.push({type,l,id,tri:n/3});
     active48.set(i,g.count);stat48.slots.push(i);stat48.bytes+=g.pos.size+g.index.size;
     continue;
    }
   }
   stat48.skipped++;
  }
  if(reused.has(mesh)){
   const prev=reused.get(mesh);meta[geometry.length*5]=meta[prev*5];
   geometry.push(geometry[prev]);info.geometry.push({type,l,id,tri:meta[prev*5]/3,reuse:prev});continue;
  }
  reused.set(mesh,geometry.length);
  // Only slots 0/1/2 of the four ordinary infantry types. Native shadows
  // consume slots 3/4/5 and retain their existing vertex and index streams.
  if(active44&&l<3&&(type===0||type===1||type===2||type===5)){
   const g=build44(mesh,geometry.length);
   if(g){
    meta[geometry.length*5]=g.count;
    geometry.push([g.pos,g.index,g.indexFormat]);info.geometry.push({type,l,id,tri:g.count/3});
    continue;
   }
  }
  const indexCount=mesh.index?.array.length??mesh.attributes.position.count;
  const idx=streamI(mesh,'index '+id)??buffer('index '+id,Uint32Array.from({length:indexCount},(_,i)=>i),B.INDEX);
  let arr;
  if(l===7&&type!==4&&!auxiliary){const a=mesh.attributes.position;arr=new Float32Array(a.count*18);for(let j=0;j<a.count;j++)arr.set([a.getX(j),a.getY(j),a.getZ(j)],18*j)}
  meta[geometry.length*5]=indexCount;
  geometry.push([arr?buffer('vertex '+id,arr,B.VERTEX):streamV(mesh,'vertex '+id),idx,fmtIB(idx)]);
  info.geometry.push({type,l,id,tri:indexCount/3});
 }
 ibStats.slotBits=geometry.map(g=>g[2]==='uint16'?16:32);
 // CPU71. QA opt-in. The normal syncKits threshold remains the sole consumer.
 // Stable ornament inputs. Preserve the desktop opening's original material and trim.
 const seeds310={ii:1,ukita:21601,konishi:41201,common:60801,kuroda:84001,ishida:127201,gamo:127201,sakon:127201};
 function seed310(id){
  let h=17;for(let j=0;j<id.length;j++)h=(Math.imul(h,31)+id.charCodeAt(j))>>>0;
  return [seeds310[id]??(1+h%1000000),1.5,'#c89a3e',1,1,1]
 }
 function chief310(id){
  if(!local310)return p.chiefHigh(id);
  const saved=p.kitState71();
  try{p.kitState71(seed310(id));return p.chiefHigh(id)}
  finally{p.kitState71(saved)}
 }
 const local310=desktopKit73()&&options.get('compute')==='1'&&E.Q.name==='高'&&
  options.get('kitSeed310')!=='0'&&typeof p.kitState71==='function';
 function kitPrefetch71(){
  const clock=()=>performance.now(), MiB=1048576, ready=new Map(), pending=[];
  const paced=options.get("kit71")==="5", guided=paced||options.get("kit71")==="3", demand=guided||options.get("kit71")==="2";
  const state=info.kit71={demand,guided,paced,gaps75:[],autoTransfers:[],rescued:[],plans:[],releasedBytes:0,hits:[],generated:[],staged:[],synchronous:[],runs:0,bytes:0,
    slices:0,maxSliceMs:0,maxBytes:0,reason:'idle'};
  let worker=null,owner=null,active=false,lastSeen=null,nextKey=null,plan=[],serial=null,start=0;
  let queued75=null,firstK75=0,wait75=0;
  let current=null,holdUntil=0,commonOnly=false,lastCue=0;
  const baseHas=k=>Map.prototype.has.call(cache,k);
  const same=(a,b)=>a.length===b.length&&a.every((x,i)=>Object.is(x,b[i]));
  // An opening exists only after Play. Leave preview/capture, mobile, the
  // normal Sakon flight and manual views on their original paths.
  const auto103=guided&&!paced&&options.get('opening103')!=='0'&&!(globalThis.navigator?.maxTouchPoints>1&&globalThis.matchMedia?.('(pointer:coarse)')?.matches);
  // Desktop WebGPU opening only. Keep opt-outs independent for diagnosis.
  // Do not infer future use from the historical clock. Read only scheduled dialogue.
  const manage311=local310&&auto103&&options.get('kitQueue311')!=='0'&&typeof q.onSubmittedWorkDone==='function';
  const supported311=new Set(['common','sakon','gamo','konishi','ishida','honda','ii','ukita','kuroda','fukushima','shimazu','toyohisa']);
  const reserved311=new Set();
  const cap311=84813504;
  let cue311=null,retiring311=0,retired311=0;
  function release311(buffers){
   const list=buffers.filter(Boolean);if(!list.length)return;
   const bytes=list.reduce((n,b)=>n+b.size,0);
   const done=()=>{for(const b of list)b.destroy();state.releasedBytes+=bytes};
   if(!manage311){done();return}
   retiring311++;retired311+=bytes;
   // No more bindings or writes can be issued against this detached row.
   const finish=()=>{done();retiring311--;retired311-=bytes};
   q.onSubmittedWorkDone().then(finish,finish);
  }
  function forget311(row){
   reserved311.delete(row);release311(row.buffers)
  }
  function reserve311(row){
   if(!manage311||reserved311.has(row))return true;
   const bytes=row.arrays.reduce((n,a)=>n+a.byteLength,0);
   let total=retired311+bytes;
   for(const r of reserved311)total+=r.cost311;
   if(reserved311.size+retiring311>=3||total>cap311)return false;
   row.cost311=bytes;reserved311.add(row);return true
  }
  // A committed kit remains addressable by future shots, free camera and rewind.
  // Only abandoned speculative transfers can be retired within a session.
  const intro147=name=>auto103&&options.get(name)!=='0';
  const rebased147=new WeakSet();
  let phase103=0,preview103=null;
  let introStart122=-1, introFrame122=0;
  function stage103(){
   if(!auto103||globalThis.__manual||!enabled||failed||!game.play||game.play.seeking)return 0;
   const id=T.bound?.log?.at(-1)?.id;
   if(id!=='intro_night'&&id!=='otsu'&&id!=='fog'||!p.opening103?.())return 0;
   // Light108: only the two confirmed opening close-ups on desktop WebGPU.
   // A separate phase keeps quality/route changes on the existing cancel path.
   if(E.Q.name==='軽量')return id==='intro_night'?3:0;
   if(!['高','最高','極'].includes(E.Q.name))return 0;
   // Skip116: the map's opening shortcut bypassed the first high-detail
   // common kit. Rebase on the live decoration cursor at Otsu, then keep
   // that same worker, pending slices and staged kits through the fog cut.
   // On a natural opening Otsu is reached BEFORE the first common-kit
   // draw. Preserve the valid Konishi/common/Kuroda queue. A click before
   // Ii and Ukita still takes the short route.
   if(phase103===1&&active&&E.Q.name==='高'&&intro147('route147')&&
      baseHas('Hii')&&baseHas('Hukita'))return 1;
   if(id!=='intro_night'&&(phase103===4||!baseHas('Hcommon')))return 4;
   if(id==='intro_night'||phase103===1&&active&&(id==='otsu'||baseHas('Hcommon')))return 1;
   if(id==='otsu'&&(!baseHas('Hcommon')||p.crossing103()))return phase103===1?1:0;
   return 2;
  }
  function acknowledged105(id){
   if(id!=="ishida"||!preview103||!active||!phase103||owner!==T.bound)return;
   if(same(p.kitState71(),preview103.after)&&same(current,preview103.serial)){
    current=preview103.after;preview103=null;state.skippedGL105=true
   }
  }
  // A new manual flight has its own lifetime even when the simulation is unchanged.
  const manualEnabled223=!!p.kitManual223&&guided&&!paced&&!globalThis.__manual&&typeof p.cursor105==='function';
  let manual223=null,quality223=null,lastRoute230=null,scans230=0,jobs230=0,next230=0,until230=0;
  function usable230(){
   return !manual223||(owner===T.bound&&manual223.k<=until230);
  }
  function manualFlight223(){
   if(!manualEnabled223||!enabled||failed||!game.play?.playing||game.play.seeking||
      globalThis.document?.hidden||T.agents?.stage||E.Q.name!=='軽量')return null;
   return p.kitManual223()||null;
  }
  function sameRoute(){
   if(manual223)return quality223===E.Q.name&&manualFlight223()===manual223&&(!active||usable230());
   if(phase103)return phase103===stage103();
   if(cue311)return enabled&&!failed&&game.play?.autoCam&&!game.play.seeking&&!globalThis.__manual;
   return !globalThis.__manual&&!!game.play&&(guided?p.kitPeek73():game.play.autoCam)&&!game.play.seeking&&
     T.bound?.log?.at(-1)?.id==='sakon_voice'&&enabled&&!failed;
  }
  // Start a low-priority transfer on the committed shortcut only. Never
  // wait for it. Keep only compressed bytes until the original CPU worker
  // has finished the common mesh and its geometry storage can be reused.
  let sack119=null;
  function discard119(){
   const a=sack119;sack119=null;
   if(a){a.abort.abort();a.bytes=null}
  }
  function target119(){
   if(phase103!==4)return null;
   const cn=globalThis.navigator?.connection;
   if(options.get('packed119')==='0'||globalThis.document?.hidden||cn?.saveData||
      (cn?.effectiveType&&cn.effectiveType!=='4g')||!globalThis.DecompressionStream||
      !(globalThis.navigator?.deviceMemory>=8)||typeof fetch!=='function')return null;
   return E.Q.name==='最高'?'sakon':null;
  }
  async function load119(id){
   let a;
   try{
    const at=clock(),log=state.packed119={id,status:'pending'};
    a=sack119={id,abort:new AbortController(),bytes:null,log};
    const r=await fetch(new URL('./sakon119-82f7ddf82d9e1a61.bin',import.meta.url),{
     signal:a.abort.signal,integrity:'sha256-gvfd+C2eGmEBdPzKpVmd37VvQfhx6qC5Orr0q3NAArk=',priority:'low'
    });
    if(a!==sack119)return;
    if(!r.ok)throw Error('asset');
    const bytes=await r.arrayBuffer();
    if(a!==sack119)return;
    if(bytes.byteLength!==5935624)throw Error('length');
    a.bytes=bytes;log.status='ready';log.fetchMs=clock()-at;
   }catch(_){
    if(a&&a===sack119){a.log.status='fallback';discard119()}
   }
  }
  // High, committed desktop shortcut only. Speculation never edits the live cursor.
  let side138=null,guard148=null;
  function capable148(){
   return globalThis.navigator?.hardwareConcurrency>=6&&(globalThis.navigator?.deviceMemory??8)>=8;
  }
  function drop138(){
   const t=side138;side138=null;
   if(!t)return;
   t.w?.terminate();
   if(t.row)forget311(t.row)
  }
  function begin138(url){
   if(!intro147('ishida138')||phase103!==4||E.Q.name!=='高'||
      nextKey!=='common'||plan.length!==2||plan[0]!=='gamo'||plan[1]!=='ishida'||
      globalThis.document?.hidden||!capable148()||typeof p.cursor105!=='function')return;
   const t=side138={waiting:false},log=state.ishida138={start:E.frame};
   function retry(reason){
    if(side138!==t||!worker)return;
    log.fallback=reason;drop138();
    if(t.waiting&&!t.mirror148)try{worker.postMessage({id:'ishida',serial})}catch{close('worker-error')}
   }
   try{
    const predicted=local310?seed310('ishida'):p.cursor105('gamo',p.cursor105('common',serial));
    const after=p.cursor105('ishida',predicted);
    const u=t.w=new Worker(new URL(url,import.meta.url),{type:'module',name:'kit71-ishida'});
    u.onerror=u.onmessageerror=()=>retry('error');
    u.onmessage=e=>{
     if(side138!==t||!worker)return;
     const m=e.data;
     if(!m||m.error||m.id!=='ishida'||!Array.isArray(m.serial)||!same(m.serial,predicted)||
        !Array.isArray(m.after)||!same(m.after,after)||!valid138(m.arrays))return retry('result');
     u.terminate();t.w=null;log.done=E.frame;log.ms=m.ms;
     t.row={key:'Hishida',serial:m.serial,after:m.after,arrays:m.arrays,buffers:[],slot:0,offset:0};
     if(t.waiting)t.join();
    };
    t.join=()=>{
     t.waiting=true;
     if(!same(serial,predicted))return retry('cursor');
     if(!t.row)return;
     const row=t.row;t.row=null;drop138();
     if(row.pair)ready.set(row.key,row);else pending.push(row);
     log.join=E.frame;serial=row.after;
     state.generated.push({id:'ishida',ms:log.ms,elapsed:clock()-start});
     worker.terminate();worker=null;state.reason='waiting-consumer';
    };
    u.postMessage({id:'ishida',serial:predicted});
   }catch{retry('unavailable')}
  }
  function valid138(arrays){
   if(!Array.isArray(arrays)||arrays.length!==3)return false;
   const [v,i,f]=arrays;
   return v instanceof Float32Array&&i instanceof Uint32Array&&f instanceof Int8Array&&
     i.length>0&&i.length%3===0&&v.length/18===f.length/24&&v.length>0&&
     v.byteLength+i.byteLength+f.byteLength<40*MiB;
  }
  // Spare uploads use the normal row and offset. Never wait for idle time.
  const spare141=intro147('kitSlice141')&&
   typeof globalThis.requestIdleCallback==='function'&&typeof globalThis.cancelIdleCallback==='function';
  let job141=null,frame141=-1,count141=0,last141=0;
  function plan141(){
   const row=pending[0];
   if(!row||job141!==null||!active||!phase103||E.Q.name!=='高'||ready.size>=3||
      (row.key!=='Hgamo'&&row.key!=='Hishida')||!game.play?.playing||
      globalThis.document?.hidden||frame141===E.frame&&count141>=2)return;
   try{
    const id=requestIdleCallback(slot=>{
     if(job141!==id)return;
     job141=null;
     if(!active||pending[0]!==row||ready.size>=3||owner!==T.bound||E.Q.name!=='高'||
        !game.play?.playing||globalThis.document?.hidden||!sameRoute()||
        !local310&&!same(current,p.kitState71()))return;
     if(frame141!==E.frame){frame141=E.frame;count141=0}
     if(count141>=2||slot.didTimeout||slot.timeRemaining()<Math.max(7,last141*1.5+2))return;
     const t=clock(),before=state.bytes;
     try{upload(row,false)}catch{close('idle-upload-unavailable');return}
     if(!active)return;
     last141=clock()-t;count141++;
     const s=state.spare141??={calls:0,bytes:0,maxMs:0};
     s.calls++;s.bytes+=state.bytes-before;s.maxMs=Math.max(s.maxMs,last141);
     if(count141<2&&last141<5)plan141()
    });
    job141=id;
   }catch{} // If idle callbacks are unavailable the original pump still runs.
  }
  function close(reason){
   guard148?.cancel();guard148=null;
   if(job141!==null){const id=job141;job141=null;try{cancelIdleCallback(id)}catch{}}
   if(side138)drop138();
   if(sack119)discard119();
   if(worker)worker.terminate();
   preview103=null;queued75=null;worker=null;active=false;owner=null;state.reason=reason;
   for(const item of [...ready.values(),...pending])forget311(item)
   pending.length=0;ready.clear();
  }
  function matches(key){
   if(!active||owner!==T.bound||!sameRoute())return false;
   const item=ready.get(key);
   return !!item&&same(local310?seed310(key.slice(1)):p.kitState71(),item.serial);
  }
  // Once the worker is finished, never rebuild a mesh because its last upload slice
  // is late. Only finish the requested mesh; stale or absent data uses normal code.
  function available(key){
   if(matches(key))return true;
   if(!demand||!active||owner!==T.bound||!sameRoute())return false;
   const item=pending[0];
   if(!item||item.key!==key||!same(local310?seed310(key.slice(1)):p.kitState71(),item.serial))return false;
   const t=clock(),before=state.bytes;
   try{
    if(!reserve311(item))return false;
    while(active&&pending[0]===item)upload(item,true);
    if(!matches(key))return false;
    state.rescued.push({key,frame:E.frame,bytes:state.bytes-before,ms:clock()-t});return true;
   }catch(_){close('rescue-unavailable');return false}
  }
  // Original distance and order checks remain authoritative. The original kitGeometry() calls get() immediately
  // on a hit. Only that call may publish the buffers and commit the decoration cursor.
  const cache=new class extends Map{
   has(key){return super.has(key)||available(key)}
   get(key){
    if(super.has(key))return super.get(key);
    if(!matches(key))return undefined;
    const item=ready.get(key);ready.delete(key);reserved311.delete(item);
    if(!local310){p.kitState71(item.after);current=item.after}holdUntil=clock()+16000;
    ibStats.wide++;ibStats.sourceBytes+=item.indices*4;ibStats.uploadedBytes+=item.indices*4;
    super.set(key,item.pair);
    state.hits.push({key,frame:E.frame,ms:clock()-start,slack:clock()-item.readyAt});
    if(!ready.size&&!pending.length&&!worker)close('consumed');
    return item.pair;
   }
   set(key,v){
    if(key[0]==='H'){
     state.synchronous.push({key,frame:E.frame});
     if(active&&!local310)close('unpredicted-or-late');
     if(active&&local310){
      // A synchronous miss supersedes this ID only. Preserve unrelated uploads.
      const row=ready.get(key)||pending.find(v=>v.key===key);
      if(row){
       ready.delete(key);
       const i=pending.indexOf(row);if(i>=0)pending.splice(i,1);
       forget311(row)
      }
      plan=plan.filter(id=>'H'+id!==key);
      if(key==='Hishida'&&side138){const joined=side138.waiting;drop138();if(joined){worker?.terminate();worker=null}}
     }
    }
    return super.set(key,v);
   }
  };
  // Sample the already committed AS/PO camera path once. No RNG, path mutation,
  // map scan, GPU query or change to the real visibility threshold.
  function flightIds(){
   const f=manual223||p.kitFlight73();
   if(!f||!Number.isFinite(f.k)||f.k>=1||f.then)return [];
   const {p0,p1,back,side,D}=f,dx=p1.x-p0.x,dz=p1.z-p0.z,d=D||1;
   const raw=p.poseU.uLeadP.value,seen=new Set,ids=[];
   const ease=t=>(t=Math.min(1,Math.max(0,t)),t*t*t*(t*(t*6-15)+10));
   const reach=38*Math.min(E.Q.lod||1,1.8),begin=Math.ceil(f.k*240);
   for(let n=begin;n<=240;n++){
    const t=n/240,s=ease(t),offset=side*Math.sin(Math.PI*s)*D*.13;
    const sway=t<.42?13*Math.sin(Math.PI*Math.min(1,t*2.4)):0;
    const x=p0.x+dx*s+back.x*sway-dz/d*offset,z=p0.z+dz*s+back.z*sway+dx/d*offset;
    if(manual223&&(t-f.k)*f.dur>5.4)break;
    const m=Math.min(1,t*1.02),o=Math.sin(Math.PI*m)**.8*(t>.5?ease((1-m)/.28):1);
    const fov=f.fov+(38-f.fov)*ease(t*1.3)+9*o;
    const r=42+Math.fround(reach/Math.min(1,Math.max(.22,Math.tan(fov*Math.PI/360)/.344)));
    for(let j=0;j<chiefs.length;j++){
     const l=chiefs[j],k=l.i*4,xx=x-raw[k],zz=z-raw[k+1];
     const inner=manual223?r-3:r;
     if(!(xx*xx+zz*zz<inner*inner))continue;
     const who=l.who;
     if(seen.has(who)||baseHas('H'+who))continue;
     // Honda may be the first high-detail kit on the wide approach. Preserve decoration order.
     if(manual223){
      // Never bypass a confirmed unsupported crossing. Targets are re-checked in flight.
      if((t-f.k)*f.dur<.85)return [];
      until230=Math.min(1,t+.45/f.dur);
      if(!['common','sakon','gamo','konishi','ishida','honda','ii','ukita','kuroda','fukushima','shimazu','toyohisa'].includes(who))return ids;
     }else if(!(['common','sakon','gamo','konishi','ishida'].includes(who)||(!ids.length&&who==='honda')))return ids;
     if(paced&&!ids.length)firstK75=t;
     seen.add(who);ids.push(who);
     if(manual223||ids.length===(ids[0]==='honda'?4:3))return ids;
    }
   }
   return ids;
  }
  function launch(){
   // A confirmed different close-up is not a reason to prepare the whole trio.
   lastCue=demand&&!guided?p.kitCue72():0;commonOnly=lastCue<0;
   // Hints only, in camera-crossing order. The real range test and the
   // six-word decoration cursor are still authoritative, even during a skip.
   const openingIds103=()=>{
    if(phase103===3)return ['ii','ukita'].filter(id=>!baseHas('H'+id));
    const lod=E.Q.lod||1;
    if(phase103===4){
     // The dialogue cursor advances BEFORE this crossing on the shortcut.
     // High misses Sakon at this FOV. The normal distance/serial tests win.
     const a=!local310&&p.needsPreview103()?['preview103']:[];
     a.push('common');
     if(lod>.8)a.push('sakon');
     return a.concat('gamo','ishida').filter(id=>!baseHas('H'+id));
    }
    const a=phase103!==1?[]:lod<=.45?['ii','ukita','kuroda','common']:
     lod<=1.2?['ii','ukita','konishi','common','kuroda']:
     ['fukushima','ii','ukita','konishi','shimazu','toyohisa','common','kuroda'];
    if(local310)return a.concat('ishida','gamo','sakon').filter(id=>!baseHas('H'+id));
    if(p.needsPreview103())a.push('preview103');
    // Same high-range crossing as the shortcut. The actual distance
    // test still owns each draw and cursor commit.
    if(E.Q.name==='高'&&lod===.8&&intro147('route147'))
     return a.concat('gamo','ishida').filter(id=>!baseHas('H'+id));
    return a.concat('sakon','gamo','ishida').filter(id=>!baseHas('H'+id));
   };
   const ids=cue311?(baseHas('H'+cue311)?[]:[cue311]):phase103?openingIds103():
      guided?flightIds():(commonOnly?['common']:['common','sakon','gamo']).filter(id=>!baseHas('H'+id));
   if(!ids.length){state.reason='no-eligible-flight-model';return;}
   if(manual223)jobs230++;
   owner=T.bound;active=true;state.runs++;start=clock();state.reason='generating';
   const target=local310?null:target119();
   const url119=target?'./pack119-10a9c7099ef4089b.mjs':(E.Q.name==='高'?(cue311||phase103&&intro147('kitIndex140')?'./kit71-134d729d51240fb0.mjs':'./kit71-4efcf238cae97546.mjs'):'./kit71-8964c17b4ab4d63c.mjs');
   const create148=()=>new Worker(new URL(url119,import.meta.url),{type:'module',name:'kit71'});
   let w=worker=create148(),sent148=0;
   state.plans.push({ids:ids.slice(),frame:E.frame,cue:lastCue});
   // Borrow only from long, committed approaches. Always start the first mesh immediately.
   if(paced&&!phase103){
    const flight=p.kitFlight73();
    wait75=flight&&(firstK75-flight.k)*flight.dur>=5?1250:0;
   }
   plan=ids;serial=current=p.kitState71();holdUntil=0;
   const send=()=>{
    nextKey=plan.shift();
    if(nextKey==="preview103"){
     const after=p.cursor105("ishida",serial);
     preview103={serial,after};serial=after;nextKey=plan.shift()
    }
    if(!nextKey){w.terminate();worker=null;return}
    if(local310)serial=seed310(nextKey);
    sent148=clock();
    if(side138&&nextKey==='ishida'){side138.join();return}
    if(sack119&&nextKey===sack119.id){
     const {bytes,log}=sack119;discard119();
     if(bytes&&same(serial,[44801,1.5,'#c89a3e',1,1,1])){
      try{w.postMessage({id:nextKey,serial,packed119:bytes},[bytes]);log.status='sent';return}catch(_){}
     }
     log.status='late-or-mismatch';
    }
    w.postMessage({id:nextKey,serial});
    if(nextKey==='common')begin138(url119);
    if(target&&nextKey==='common'&&plan.includes(target)&&
       same(serial,[21601,1.5,'#c89a3e',1,1,1]))void load119(target)
   };
   const receive=e=>{
    if(worker!==w)return;
    const m=e.data;
    if(!m||m.error||m.id!==nextKey||!Array.isArray(m.serial)||!same(m.serial,serial)||
       !Array.isArray(m.after)||m.after.length!==6||!Array.isArray(m.arrays)||m.arrays.length!==3){
     close('worker-data');return;
    }
    if(manual223&&(clock()-start>=7000||!sameRoute()||!same(m.after,p.cursor105(nextKey,serial)))){close('manual-stale');return}
    if(!valid138(m.arrays)||manual223&&m.arrays.reduce((v,a)=>v+a.byteLength,0)>32*MiB){
     close('layout');return;
    }
    state.generated.push({id:m.id,ms:m.ms,elapsed:clock()-start});
    if(state.packed119?.status==='sent'&&m.id===state.packed119.id)state.packed119.status=m.packed119?'used':'fallback';
    if(!guided&&demand&&m.id==='common'&&p.kitCue72()<0){commonOnly=true;plan=[]}
    if(!local310||!baseHas('H'+m.id))pending.push({key:'H'+m.id,serial,after:m.after,arrays:m.arrays,buffers:[],slot:0,offset:0});
    if(spare141)plan141();
    if(!local310)serial=m.after;
    if(!plan.length){w.terminate();worker=null;state.reason='waiting-consumer'}
    else if(phase103&&ready.size+pending.length>=3){
     // A stalled frame can leave two consecutive results untouched. Keep the
     // worker useful for just the next large kit. No extra GPU slot or draw.
     // At higher LOD a fourth model is needed within a few frames.
     // Allow the existing single CPU lead, still at most three staged GPU kits.
     if(phase103===4&&ready.size+pending.length===3&&plan.length===1&&
        plan[0]==='ishida'&&!globalThis.document?.hidden){
      state.cpuLead105=true;send()
     }else if(ready.size+pending.length===3&&pending.length>=2&&
        (plan[0]==="preview103"||plan[0]==="sakon")&&
        pending.every(v=>!v.slot&&!v.offset)&&!globalThis.document?.hidden){
      state.cpuLead105=true;send()
     }else queued75={send,opening:true}
    }
    else if(wait75>0)queued75={at:clock(),send,id:plan[0]};
    else send();
   };
   // Keep the normal upload queue and cursor as the sole commit point.
   // Only one recovery per opening plan. No extra work on the healthy path.
   let spent=false,spare=null;
   const cancel=()=>{spare?.terminate();spare=null};
   const safe=()=>active&&worker===w&&owner===T.bound&&game.play?.playing&&
    !globalThis.document?.hidden&&sameRoute()&&(local310||same(current,p.kitState71()))&&!queued75;
   function attach(u){
    u.onerror=u.onmessageerror=()=>{
     if(worker!==u)return;
     if(spare&&safe()){adopt(spare);return}
     if(guard148&&!spent&&safe()&&['common','gamo','ishida'].includes(nextKey)){
      spent=true;
      state.recover148={key:nextKey,mode:'replace',frame:E.frame};
      u.terminate();
      try{
       w=worker=create148();attach(w);
       w.postMessage({id:nextKey,serial});return;
      }catch{}
     }
     if(side138?.waiting&&side138.w&&side138.mirror148)return;
     close('worker-error')
    };
    u.onmessage=e=>{
     if(worker!==u)return;
     if(guard148&&(spare||side138?.mirror148)){
      const m=e.data;
      if(!m||m.error||m.id!==nextKey||!Array.isArray(m.serial)||!same(m.serial,serial)||
         !Array.isArray(m.after)||!same(m.after,p.cursor105(nextKey,serial))||!valid138(m.arrays)){
       u.onerror();return
      }
     }
     cancel();
     if(side138?.waiting&&side138.mirror148)drop138();
     receive(e)
    };
   }
   function adopt(v){
    spare=null;w.terminate();w=worker=v;attach(w);
    state.recover148.adopted=E.frame
   }
   if(phase103&&E.Q.name==='高'&&intro147('recover148')&&typeof p.cursor105==='function'){
    guard148={cancel,check(){
     if(spent||!safe()||clock()-(side138?.waiting?start:sent148)<4500||!['common','gamo','ishida'].includes(nextKey))return;
     if(side138?.waiting&&side138.w){
      // Main worker is idle after Gamo. Keep the original Ishida job alive.
      spent=true;
      try{
       w.postMessage({id:nextKey,serial});side138.mirror148=true;
       state.recover148={key:nextKey,mode:'warm',frame:E.frame}
      }catch{}
      return
     }
     if(side138?.w||!capable148())return;
     // One vacant slot only, only after prolonged silence. Do not restart the
     // original slow job. Reject stale replies before they can allocate a buffer.
     spent=true;
     try{
      const key=nextKey,from=serial,v=spare=create148();
      state.recover148={key,mode:'spare',frame:E.frame};
      v.onerror=v.onmessageerror=()=>{if(spare===v)cancel()};
      v.onmessage=e=>{
       if(spare!==v)return;
       const m=e.data;
       if(!safe()||key!==nextKey||from!==serial||m?.id!==key||m.error||
          !Array.isArray(m.serial)||!same(m.serial,from)||!Array.isArray(m.after)||
          !same(m.after,p.cursor105(key,from))||!valid138(m.arrays)){cancel();return}
       adopt(v);receive(e)
      };
      v.postMessage({id:key,serial:from})
     }catch{cancel()}
    }}
   }
   attach(w);send();
  }
  function slice(){
   const flight223=manualFlight223();
   if(flight223!==manual223||manual223&&quality223!==E.Q.name){
    if(active)close('manual-change');
    manual223=flight223;quality223=E.Q.name;lastSeen=null;
   }
   if(manual223&&lastRoute230!==manual223){
    lastRoute230=manual223;scans230=jobs230=0;next230=.018;
   }
   const route=manual223?0:stage103();
   if(manage311){
    const target=!route&&!manual223&&game.play?.autoCam&&!game.play.seeking&&enabled&&!failed&&
     !globalThis.__manual&&!globalThis.document?.hidden&&!(p.kitPeek73()&&T.bound?.log?.at(-1)?.id==='sakon_voice')&&p.nextKit311?.(baseHas);
    const id=supported311.has(target)?target:null;
    if(id!==cue311){
     if(active)close('speaker-change');
     cue311=id;lastSeen=null;
    }
   }
   if(route!==phase103){
    if(active)close('opening-change');
    lastSeen=null;phase103=route;
   }
   // Check expiry once per pump so has() and get() cannot disagree at the deadline.
   if(!sameRoute()||owner&&owner!==T.bound||manual223&&active&&clock()-start>=7000){
    if(active)close('route-changed');
    lastSeen=null;return;
   }
   // Grace122: let the opening shortcut settle before starting a disposable
   // intro job. A committed skip is phase 4 and launches on this same pump.
   // No timer to outlive a seek, no model retained, no delay on later jobs.
   if(phase103===1&&!active&&!state.runs&&game.play.playing&&
      E.Q.name==='高'&&options.get('grace122')!=='0'){
    const t=clock();
    if(introStart122<0){introStart122=t;introFrame122=E.frame}
    // Hold through slow initial frames, but keep a hard wall-time cap.
    const age=t-introStart122;
    if(age<900||(age<2100&&E.frame-introFrame122<14))return;
   }
   if(manual223&&!active){
    const f=manual223;
    if(scans230>=10||jobs230>=2||!(f.k>=next230)||!((1-f.k)*f.dur>=.85))return;
    if(jobs230&&state.reason!=='consumed')return;
    next230=f.k+.42/f.dur;scans230++;
    // Admission only. This browser estimate cannot include worker heaps or driver allocations.
    if(performance.memory?.usedJSHeapSize>565*MiB)return;
    lastSeen=null;
   }
   if(guided&&game.play.playing&&!active&&lastSeen!==T.bound){
    state.autoTransfers.push({frame:E.frame,k:p.kitFlight73()?.k??null});
   }
   if(demand){
    const cue=guided?0:p.kitCue72();
    if(active&&!local310&&!same(current,p.kitState71())){
     // Example: a concurrent existing WebGL preview advanced the decoration serial.
     close('stale-decoration');lastSeen=null;return;
    }
    if(active&&holdUntil&&clock()>holdUntil&&!worker&&!pending.length){close('unused');return}
    if(!active&&cue===1&&(lastCue!==1||commonOnly))lastSeen=null;
    lastCue=cue;
   }
   if(!game.play.playing)return;
   // A late earlier officer can invalidate the original load order.
   // Only once at the confirmed fog cue, rebuild the remaining hints
   // from the live decoration state. Don't retry an unavailable Worker.
   if(!active&&lastSeen===T.bound&&phase103&&intro147('route147')&&
      E.Q.name==='高'&&!rebased147.has(T.bound)&&T.bound?.log?.at(-1)?.id==='fog'&&
      state.reason==='unpredicted-or-late'&&baseHas('Hcommon')&&!baseHas('Hishida')){
    rebased147.add(T.bound);state.rebased147=E.frame;lastSeen=null;
   }
   if(!active&&lastSeen!==T.bound){lastSeen=T.bound;launch();return}
   if(!active)return;
   // Use at most one not-yet-visible GPU kit in Light. After Ii is consumed,
   // the regular slices prepare Ukita. Keep urgent upload and sync fallback.
   if(pending.length&&(!phase103||ready.size<(phase103===3?1:3)))upload(pending[0],false);
   // Only spend an otherwise idle slice. The staged kit is private until Gamo confirms its cursor.
   else if(!pending.length&&side138?.row&&!side138.row.pair&&ready.size<3){
    try{upload(side138.row,false,true)}catch{state.ishida138.fallback='upload';drop138()}
   }
   if(queued75?.opening){
    if(ready.size+pending.length>=3)return;
    const task=queued75;queued75=null;task.send();return;
   }
   if(queued75){
    const f=p.kitFlight73(),span=clock()-queued75.at;
    // Overlap again when the cap or safety margin is reached. Do not await GPU completion.
    const spare=f?(firstK75-f.k)*f.dur:0;
    if(pending.length&&span<wait75&&spare>(plan.length>=2?3.4:1.9))return;
    const task=queued75;queued75=null;
    state.gaps75.push({frame:E.frame,id:task.id,span,spare,remaining:pending.length});
    wait75=Math.max(0,wait75-span);
    task.send();
   }
  }
  function upload(row,urgent,side=false){
   if(!reserve311(row))return;
   const slot=row.slot,a=row.arrays[slot],t=clock();
   // Use the live default index16 rule. All three approved meshes require uint32.
   if(slot===1&&!row.offset&&compactIB(a)!==a){close('narrow-index');return}
   const buf=row.buffers[slot]??=d.createBuffer({label:['chief V ','chief I ','speaking '][slot]+row.key,
    size:a.byteLength,usage:(slot===1?B.INDEX:B.VERTEX)|B.COPY_SRC|B.COPY_DST});
   const count=urgent&&!manage311?a.byteLength-row.offset:Math.min(2*MiB,a.byteLength-row.offset);
   q.writeBuffer(buf,row.offset,a.buffer,a.byteOffset+row.offset,count);
   row.offset+=count;
   state.slices++;state.bytes+=count;state.maxBytes=Math.max(state.maxBytes,count);
   if(row.offset===a.byteLength){
    if(slot===1)row.indices=a.length;
    row.arrays[slot]=null;row.offset=0;row.slot++;
    if(row.slot===3){
     const [vb,ib,fb]=row.buffers;
     row.pair=[vb,ib,row.indices,fb];row.pair.indexFormat=fmtIB(ib);
     row.readyAt=clock();
     if(side){state.ishida138.staged=E.frame;return}
     pending.shift();holdUntil=row.readyAt+16000;ready.set(row.key,row);
     state.staged.push({key:row.key,frame:E.frame,elapsed:row.readyAt-start});
    }
   }
   state.maxSliceMs=Math.max(state.maxSliceMs,clock()-t);
  }
  d.lost.then(()=>close('device-lost'));
  // An optional pre-flight barrier. Do not call cache.has(): it may force a
  // synchronous upload. Only wait for a live, fillable three-slot window.
  function waiting139(){
   if(!intro147('hold139')||!active||!phase103||E.Q.name!=='高'||
      owner!==T.bound||!sameRoute()||!local310&&!same(current,p.kitState71())||
      baseHas('Hishida')||ready.has('Hishida')||queued75)return null;
   if(pending.some(r=>r.key==='Hishida'))return state;
   if(!worker||nextKey!=='ishida'&&!plan.includes('ishida'))return null;
   // A normal (non-skipped) opening may have earlier, unconsumed meshes.
   // Its camera has to advance to free slots, so never wait on a full queue.
   if(ready.size+pending.length+1+plan.length>3)return null;
   const elapsed=state.hold139?.ms||0;
   if(elapsed>=5500&&elapsed<12000)guard148?.check();
   return state;
  }
  return {waiting139,cache,acknowledged105,cancel(){if(active)close('hidden');lastSeen=null},pump(){
   try{slice();if(spare141&&pending.length)plan141()}catch(_){close('unavailable')}
  }};
 }
 // PC only. No worker or prefetch allocation on iOS, iPad desktop UA, Android or touch-only devices.
 function desktopKit73(n=globalThis.navigator,coarse=globalThis.matchMedia?.('(pointer:coarse)')?.matches){
  if(!n||n.userAgentData?.mobile||/iPhone|iPod|iPad|Android|Mobile/i.test(n.userAgent||''))return false;
  if(n.maxTouchPoints>1&&/Mac/i.test((n.platform||'')+' '+(n.userAgent||'')))return false;
  return !coarse||/Win32|Win64|Windows NT/i.test((n.platform||'')+' '+(n.userAgent||''));
 }
 if(!options.has('kit71')&&options.get('compute')==='1'&&desktopKit73())options.set('kit71','3');
 const prefetch71=['1','2','3','5'].includes(options.get('kit71'))&&desktopKit73()&&options.get('compute')==='1'&&typeof Worker==='function'&&p.kitState71?kitPrefetch71():null;
 const kitCache=prefetch71?.cache??new Map(),kitDraw=[],kitHigh=[],kitWho=[];
 const kitInstances=buffer('chief kit IDs',new Uint32Array(chiefs.flatMap(l=>[l.s|(4<<24),l.s])),B.VERTEX);
 function kitGeometry(who,high){
  const key=(high?'H':'R')+who;
  if(kitCache.has(key))return kitCache.get(key);
  const mesh=high?chief310(who):p.F[p.chiefKits[who]]?.m.geometry;
  assert(mesh?.attributes?.position,'missing lord equipment '+who);
  const index=mesh.index?new Uint32Array(mesh.index.array):Uint32Array.from({length:mesh.attributes.position.count},(_,i)=>i);
  const pair=[buffer('chief V '+key,sdk.vertices(mesh,undefined,high),B.VERTEX),buffer('chief I '+key,index,B.INDEX),index.length];
  if(high){
   const attrs=mesh.attributes,N=attrs.position.count,delta=new Int8Array(N*24);
   for(let j=0;j<3;j++){
    const attr=attrs['m'+(j+3)],k=[127,2540,5080][j];if(!attr)continue;
    // Each channel owns disjoint bytes in a fresh, zero-filled buffer.
    const m=attrs['m'+j]?.array;
    for(let i=0;i<N;i++){
     const p=i*24+j*4;
     if(m){delta[p+12]=m[i*3];delta[p+13]=m[i*3+1];delta[p+14]=m[i*3+2]}
     const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i);
     if(x===0&&y===0&&z===0)continue;
     delta[p]=Math.min(127,Math.max(-127,Math.round(x*k)));
     delta[p+1]=Math.min(127,Math.max(-127,Math.round(y*k)));
     delta[p+2]=Math.min(127,Math.max(-127,Math.round(z*k)));
    }
   }
   pair[3]=buffer('speaking '+key,delta,B.VERTEX);
  }
  pair.indexFormat=fmtIB(pair[1]);
  kitCache.set(key,pair);if(high)mesh.dispose();return pair;
 }
 for(let i=0;i<chiefs.length;i++){
  const who=chiefs[i].who;kitWho.push(who);
  const low=kitDraw[i]=kitGeometry(who,false);
  meta[chiefWords+i*10]=meta[chiefWords+i*10+5]=low[2];
 }
 info.chiefs={count:chiefs.length,flags:typeCounts[8],fans:typeCounts[9],offset:chiefWords,lowMeshes:kitCache.size};
 const maneHold=options.get("maneHold")==="1";
 let maneLead=null;
 function maneRank(a,k,s,keep){
  // Three bounding discs along the actual uploaded heading: tail, ribcage, mane.
  const x=a[k],z=a[k+1],y=game.heightAt(x,z),dx=Math.sin(a[k+2])*s,dz=Math.cos(a[k+2])*s;
  const r=Math.hypot(x-params[48],y+1.25*s-params[49],z-params[50]);
  if(!(r<(keep?8.4:7.8)*s))return Infinity;
  const m=params,fx=m[51]*m[53]/m[52],fy=m[51];
  let best=Infinity;
  for(let j=-1;j<=1;j++){
   const X=x+j*dx,Y=y+s*(j<0?1:j>0?1.64:1.22),Z=z+j*dz;
   const depth=m[3]*X+m[7]*Y+m[11]*Z+m[15],radius=s*(j===0?.64:.47);
   if(depth<.08||depth*(keep?.35:.43)>1.05*s*fy)continue;
   const px=Math.abs(m[0]*X+m[4]*Y+m[8]*Z+m[12]);
   const py=Math.abs(m[1]*X+m[5]*Y+m[9]*Z+m[13]);
   const u=Math.max(0,px-depth)/(fx*radius),v=Math.max(0,py-depth)/(fy*radius);
   if(u*u+v*v>(keep?1:.72))continue;
   best=Math.min(best,r*(1+.24*(px+py)/depth)*(keep?.75:1));
  }
  return best;
 }
 let close58=null;
 function stage58(cam){
  const v=T.agents?.stage?.lead;
  if(!v||v.veil||v.st==="gone"||!(v.ex>0)||!v.lead||v.id!==v.lead.s||!(E.Q.hada>=17))return null;
  const camera=cam.position,scale=T.U.uScale.value[7],limit=12*scale;
  const planar=Math.hypot(v.x-camera.x,v.z-camera.z);
  // Preserve G59's near shots and all non-stage decisions.
  if(planar<limit)return Math.abs(camera.y-game.heightAt(v.x,v.z)-2*scale)<limit?v:null;
  if(!(planar*.22<limit))return null;
  const zoom=Math.min(1,Math.max(.22,Math.tan(cam.fov*Math.PI/360)/.344));
  if(!(zoom<1))return null;
  const x=v.x,z=v.z,ground=game.heightAt(x,z);
  if(!(Math.abs(camera.y-ground-2*scale)<limit))return null;
  // Match select.wgsl's mounted center and nominal height, before DRS.
  // Use camera depth instead of Euclidean range at a tilted view or screen edge.
  const p=cam.projectionMatrix.elements,m=cam.matrixWorldInverse.elements,y=ground+1.4*scale;
  const depth=-(m[2]*x+m[6]*y+m[10]*z+m[14]);
  if(!(depth>0&&depth<limit*.344*p[5]))return null;
  // Never request the high kit outside the current camera's hero range.
  if(!(Math.hypot(planar,ground+6-camera.y)*zoom<38*Math.min(E.Q.lod||1,1.8)))return null;
  const cx=m[0]*x+m[4]*y+m[8]*z+m[12],cy=m[1]*x+m[5]*y+m[9]*z+m[13];
  // Conservative sphere for body and horse. This is not an occlusion test.
  const r=2.1*scale;
  if(Math.abs(cx*p[0]-p[8]*depth)>depth+r*Math.hypot(p[0],1+Math.abs(p[8]))||
     Math.abs(cy*p[5]-p[9]*depth)>depth+r*Math.hypot(p[5],1+Math.abs(p[9])))return null;
  return v;
 }
 function syncKits(cam,range){
  const v58=T.agents?.stage?.lead;
  info.stageLead58=close58?.lead.i??-1;
  info.stageSkinMask58=false;
  let candidate=null,cost=Infinity;
  const check=maneHold&&E.Q.hada>=11&&T.fur!==false,scale=T.U.uScale.value[7];
  const a=p.poseU.uLeadP.value;
  for(let j=0;j<chiefs.length;j++){
   const l=chiefs[j],who=l.who,k=l.i*4,base=chiefWords+10*j;
   if(check&&Math.abs(cam.x-a[k])<8.4*scale&&Math.abs(cam.z-a[k+1])<8.4*scale&&
      a[k+3]>.5&&l.vis>.5&&who!=="common"&&who!=="otani"){
    const score=maneRank(a,k,scale,maneLead===l);
    if(score<cost){cost=score;candidate=l;}
   }
   if(kitWho[j]!==who){
    kitWho[j]=who;kitDraw[j]=kitGeometry(who,false);kitHigh[j]=null;
    if(reuseTroops94)troopBundles94.length=0;
    meta[base]=meta[base+5]=kitDraw[j][2];
    const more=typeof extras!=='undefined'?extras.map(x=>x.cmd):(mid?[mid.cmd]:[]);
    for(const dst of [cmd,zCmd,...more])q.writeBuffer(dst,base*4,meta,base,6);
   }
   // Asset prefetch only. Visibility and draw counts are GPU decisions.
   if(!kitHigh[j]&&(v58?.lead===l?Math.hypot(cam.x-v58.x,cam.z-v58.z):Math.hypot(cam.x-a[k],cam.z-a[k+1]))<range+42){
    kitHigh[j]=kitGeometry(who,true);
    if(reuseTroops94)troopBundles94[0]=undefined;
    meta[base+5]=kitHigh[j][2];q.writeBuffer(cmd,(base+5)*4,meta,base+5,1);
   }
  }
  maneLead=candidate;
  info.chiefs.cache=kitCache.size;
 }
 const listMode=options.get('compute')==='1'&&options.get('list128')==='1';
 const listCode=listMode?await get('list128').catch(()=>''):'';
 const dense39=listCode?listTable39(segments,groups,typeCounts):null;
 const ask42=options.get('dualGate')==='1'&&!!dense39;
 const ask40=(ask42||options.get('listGate')==='1')&&!!dense39;
 const gateSrc40=ask40?await get('gate40').catch(()=>''):'';
 // Stale or modified shader variants retain the exact original pipeline.
 const read40='let pose=srcPoses[id];';
 const gather40='id=u32(batches[u32(b.x)+(x>>2u)][x&3u]);',call40='band=choose(i,0u,y,vec4f(f32(id),1.,b.zw));';
 const writes40='totals[i>>3u][i&7u]=packed;',loads40='let packed=totals[i>>3u][i&7u];';
 const lane40='var band=8u;var id=0u;',barrier40='workgroupBarrier();';
 const use40=!!gateSrc40&&gateSrc40.includes('fn allow40(')&&select.split(read40).length===2&&
  [lane40,gather40,call40,writes40,loads40].every(v=>listCode.split(v).length===2)&&
  listCode.indexOf(barrier40)>listCode.indexOf(call40)&&listCode.indexOf(barrier40)<listCode.indexOf(writes40);
 const selector40=use40?select.replace(read40,read40+'if(frame.screen.z>=0.){build40(i,b,pose);}'):select;
 // Rejected lanes still clear chief counts and participate in the existing barrier.
 // compact39 checks the exact same mask before reading any skipped lane.
 const list40=use40?listCode.replace(lane40,lane40+'let valid40=allow40(y,x);')
  .replace(gather40,'if(valid40){'+gather40+'}').replace(call40,'if(valid40){'+call40+'}')
  .replace(barrier40,barrier40+'store40(y,x);').replace(writes40,'if(valid40){'+writes40+'}')
  .replace(loads40,'if(!allow40(g.x,x)){return;}'+loads40)+gateSrc40:listCode;
 const live39=dense39?.n??blocks,rankBytes39=dense39?32*live39:blocks*16*8;
 const laneBytes39=dense39?512*live39:32*blocks;
 if(listMode)info.list128={enabled:!!dense39,blocks,tiles:live39,rangeBytes:dense39?.table.byteLength??data.byteLength,
  scratchBytes:rankBytes39+laneBytes39,packMs:dense39?.ms??0,maxTiles:dense39?.longest??0,
  prefixStripes:dense39?32:1,mainDispatch:[live39,dense39?types.length:1,live39]};
 const maskBytes40=use40?Math.ceil(live39*48/32)*32:0;
 const coarse40=use40?buffer('shadow windows',80,B.UNIFORM):null;
 const win40=use40?new Float32Array(20):null;
 if(ask40)Object.assign(info.list128,{gate:use40,maskBytes:maskBytes40,windowBytes:use40?80:0,scratchBytes:rankBytes39+laneBytes39+maskBytes40});
 const want41=options.get('mainGate')==='1'&&!!dense39;
 const fuse42=ask42&&use40&&p.Rt<=live39*128?await import('./dual42.js').catch(()=>null):null;
 const read41=(fuse42?.dual42||want41&&!use40)?await import('./main41.js').catch(()=>null):null;
 const single41=read41?.coarse41(p,dense39,listCode,info)??null;
 const pair42=single41&&use40&&!!fuse42?.dual42;
 const lane42=pair42?Math.ceil(p.Rt/8)*32:0;
 const hint41=pair42?fuse42.dual42(single41,p.dt.length,gateSrc40,lane42):single41;
 if(ask42)Object.assign(info.list128,{dualGate:!!pair42,dualScope:pair42?'tile':'unavailable',lane42});
 if(want41&&!hint41)info.mainGate={enabled:false,reason:use40?'listGate-priority':'unsupported'};
 if(hint41)Object.assign(info.list128,{mainGate:true,hintBytes:hint41.bytes,scratchBytes:rankBytes39+laneBytes39+maskBytes40+hint41.bytes+lane42});
 const mask58=makeStageMask58({p,T,q,info});
 const view=buffer('camera',256,B.UNIFORM),ranges=buffer('ranges',mask58.table(dense39?.table??data)),resident=buffer('current/previous',112*p.Rt);
 // Alternative main-pass index streams. Do not reuse the main draw counts
 // for the shadow passes or replace the simulation's shared F0/Jt meshes.
 const shapeMode=options.get('compute')==='1'&&options.get('footShape')==='plates';
 const mainMeta=shapeMode?meta.slice():meta;
 const mainModels=shapeMode?geometry.slice():geometry;
 if(shapeMode){
  const start=performance.now();
  for(let slot=0;slot<4;slot++){
   const type=types[slot],tiers=p.F0[type];
   if(tiers?.length!==5||!tiers[4].footMiddle)continue;
   const parts=profiles48?.get(type)??p.footProfile(type);
   parts.forEach((mesh,l)=>{
    if(!mesh)return;
    const i=slot*8+l,id=info.geometry[i].id;
    if(active48?.has(i)){
     mainMeta[i*5]=active48.get(i);
     info.geometry[i].originalTri=info.geometry[i].tri;
     info.geometry[i].tri=mainMeta[i*5]/3;
     return;
    }
    const idx=streamI(mesh,'index '+id);
    mainModels[i]=[l<2?geometry[i][0]:streamV(mesh,'vertex '+id),idx,fmtIB(idx)];
    mainMeta[i*5]=mesh.index.count;
    info.geometry[i].originalTri=info.geometry[i].tri;
    info.geometry[i].tri=mesh.index.count/3;
   });
  }
  info.footShape={mode:options.get('footShape'),setupMs:performance.now()-start+(stat48?.profileMs??0)};
  if(plate48){
   counter44.active=active48.size>0;counter44.shapeGuard=active48.size!==12;
   profiles48.clear();active48.clear();
  }
 }
 const source49='struct FootPose {root:vec4f,p1:vec4f,p2:vec4f}'+common+(pair42?select:selector40)+(hint41?hint41.shader:dense39?list40:'');
 const total49=laneBytes39+maskBytes40+lane42+(hint41?.bytes??0);
 const mode49=options.get('csm49')??'1';
 let plan49=null;
 if(use40&&['1','tree','tiles'].includes(mode49)){
  try{
   const {build49}=await import('./cascade49.js');
   plan49=build49(source49,hint41,pair42,live39,total49/4,mainMeta,mode49);
  }catch(err){console.warn('C49 disabled',err)}
  info.csm49={enabled:!!plan49,mode:mode49,bytes:(plan49?.bytes??0)+(plan49?.sparse?36:0),mask:0};
 }
 const temp=buffer('ranks',rankBytes39),totals=buffer('totals',total49+(plan49?.bytes??0)),cmd=buffer('commands',plan49?.args??mainMeta,B.STORAGE|B.INDIRECT);
 const ids=buffer('visible ids',cursor*4,B.STORAGE|B.VERTEX);
 // Ordinary riders only. The unmodified model and index count remain bound for shadows.
 let mountR1=null;
 if(options.get('compute')==='1'&&options.get('mountR1')==='spare'&&
    info.geometry[36]?.type===4&&info.geometry[36].l===4&&info.geometry[36].tri===2267&&T.buildMount){
  const ms=performance.now(),mode=options.get('mountR1'),g=T.buildMount();
  const index=streamI(g,'index mount R1'),vertices=streamV(g,'vertex mount R1');
  mountR1=[vertices,index,fmtIB(index)];
  q.writeBuffer(cmd,36*20,new Uint32Array([g.index.count]));
  info.geometry[36].tri=g.index.count/3;
  info.mountR1={mode,tri:g.index.count/3,bytes:vertices.size+index.size,loadMs:performance.now()-ms};
 }
 const entries=['uniform','read-only-storage','read-only-storage','storage','storage','storage','storage','storage','read-only-storage'].map((type,binding)=>({binding,visibility:GPUShaderStage.COMPUTE,...(type==='image'?{texture:{}}:{buffer:{type}})}));
 if(use40)entries.push({binding:9,visibility:GPUShaderStage.COMPUTE,buffer:{type:'uniform'}});
 const cl=d.createBindGroupLayout({entries}),computeLayout=d.createPipelineLayout({bindGroupLayouts:[cl]});
 // Compute shadow LOD. Preserve the chosen selector, all prior guards,
 // residency writes and fan rejection. Only ordinary foot slots 0..3 qualify.
 let selector52=plan49?.code??source49;
 const h52=options.get('compute')==='1'?(options.get('h52')??'hard'):null;
 if(h52==='hard'||h52==='soft'){
  const hard=h52==='hard',needle='return select(select(5u,4u,h>=26.),3u,h>=64.);';
  const enabled=selector52.split(needle).length===2;
  info.h52={mode:h52,enabled};
  if(enabled)selector52=selector52.replace(needle,`if(b.z<4. && frame.quality.w<2.){
   let r52=a0-frame.eye.xyz;
   let d52=dot(r52,r52);
   if(frame.quality.w==0. && h>=64. && h<${hard?'416.':'304.'} && d52>${hard?'256.':'729.'}){return 4u;}
   if(frame.quality.w==1. && h>=26. && h<64. && d52>${hard?'784.':'1849.'}){return 5u;}
  }
  `+needle);
 }
 const coneKey66='if(b.z>=7.){return chiefLevel;}';
 const cone66=options.get('compute')==='1'&&(options.get('s0Cone66')??'1')==='1'&&
  selector52.split(coneKey66).length===2&&[1565,815,96,1656,906,96,1662,912,108,1788,945,96].every((v,j)=>meta[5*((j/3|0)*8+3+j%3)]===3*v)
  ?makeCone66(T3,info.s0Cone66={planes:0,active:0}):null;
 const side96=options.get('compute')==='1'&&options.get('s1Fan')==='1'&&
  (options.get('s1Cone96')??'1')==='1'&&options.getAll('s1Cone96').length<=1&&desktopKit73()&&
  !game.mobileProbe&&selector52.split(coneKey66).length===2;
 if(side96)selector52=selector52.replace(coneKey66,coneKey66+`
  // Only regular foot and horse poses, after residency. S1 reuses its
  // original translation allowance, 22-texel PCSS pad and body margin.
  if(frame.quality.w==1. && frame.prior[3].w== -96. && b.z<5. &&
     pose.p1.z>=0. && pose.p2.z==0. && b.w>0. && b.w<=2.){
   let r96=a0-frame.eye.xyz;
   let d96=min(min(dot(r96,frame.vp[0].xyz),dot(r96,frame.vp[1].xyz)),
               min(dot(r96,frame.vp[2].xyz),dot(r96,frame.vp[3].xyz)));
   if(d96 < -(frame.prior[0].w+max(7.,12.*b.w))){return 8u;}
  }
`);
 const inner97=options.get('compute')==='1'&&desktopKit73()&&!game.mobileProbe&&
  (options.get('s1Inner97')??'1')==='1'&&options.getAll('s1Inner97').length<=1&&
  selector52.split(coneKey66).length===2;
 if(inner97)selector52=selector52.replace(coneKey66,coneKey66+`
  // Only S1. Keep stage roles, oversized models and nonstandard poses.
  // w is the same projected body centre used for shadow culling.
  if(frame.quality.w==1. && frame.vp[1].w== -97. &&
     b.z<5. && b.w>0. && b.w<=2. && pose.p1.z>=0. && pose.p2.z==0.){
   let box97=frame.vp[0];
   if(all(w.xy>box97.xy)&&all(w.xy<box97.zw)){return 8u;}
  }
`);
 if(cone66)selector52=selector52.replace(coneKey66,coneKey66+`
  // S0 only. Ordinary infantry locomotion and matching weapon set only.
  // Keep actions, riders, unrecognised poses and all other stages as before.
  if(frame.quality.w==0. && frame.prior[2].w== -66. && b.z<4. &&
     b.w>=1.59 && b.w<=1.61 && pose.p1.z>=0. && pose.p2.z==0. && pose.p2.y>=0. &&
     abs(pose.p2.w-select(b.z,0.,b.z==3.)-.5)<.01){
   let eye66=a0-frame.eye.xyz;
   let p66=frame.prior;
   let d66=min(min(dot(eye66,p66[0].xyz),dot(eye66,p66[1].xyz)),
               min(dot(eye66,p66[2].xyz),dot(eye66,p66[3].xyz)));
   // Guard the extended spear and stowed equipment of bow/gun troops.
   if(d66 < -(p66[0].w + b.w*select(6.,8.,b.z==1. || b.z==2.))){return 8u;}
  }
`);
 // G56: specialize only the returned G-buffer draw bucket. Keep the
 // nominal band, hysteresis, history and every caster on the original path.
 const rim56=options.has('footRim56')?options.getAll('footRim56'):['guard'];
 if(options.get('compute')==='1'&&options.get('footShape')==='plates'&&
    options.get('lodShape')==='outer'&&rim56.length===1&&['guard','mid','fast'].includes(rim56[0])){
  const mode=rim56[0];
  const far='vec4f(4.45,2.65,2.65,4.05)[u32(b.z)]';
  const lo=mode==='guard'?far:mode==='mid'?'2.40':'2.05';
  const hi=mode==='guard'?'5.10':mode==='mid'?far:'3.65';
  const marker=' return band;';
  const enabled=selector52.split(marker).length===2&&selector52.includes('if(outerFoot && b.z<4. && band<2u)')&&
   selector52.includes('resident[id].px=size;resident[id].slot=u32(b.z);');
  if(enabled)selector52=selector52.replace(marker,`
 // Both individual clip planes and their positive sum separate an
 // offscreen sphere from the view. Compare in world units, including
 // behind the eye. No projection divide, no square root, no lag.
 if(band==0u && b.z<4. && u32(pose.p2.w)!=6u){
  let gap=max(vec2f(0.),abs(w.xy)-w.ww);
  if(any(gap>vec2f(0.))){
   let m=transpose(frame.clip);
   let nx=sign(w.x)*m[0].xyz-m[3].xyz;
   let ny=sign(w.y)*m[1].xyz-m[3].xyz;
   let nc=nx+ny;
   let g=vec3f(gap,select(0.,gap.x+gap.y,all(gap>vec2f(0.))));
   let n2=max(vec3f(dot(nx,nx),dot(ny,ny),dot(nc,nc)),vec3f(.00001));
   let d2=g*g;
   let outer=${hi}*b.w;
   if(any(d2>n2*(outer*outer))){return 2u;}
   let inner=${lo}*b.w;
   if(any(d2>n2*(inner*inner))){return 1u;}
  }
 }
`+marker);
  info.footRim56={mode,enabled};
 }
 // Keep the ordinary L4 interval from vanishing at 540p / 720p.
 // Only applies to a cinematic camera. The upper four thresholds are unchanged.
 selector52=selector52.replace('let limits=array<f32,7>(r.x,r.y,r.z,r.w,60.,38.,20.);',
  'let tail59=select(vec3f(60.,38.,20.),min(vec3f(60.,38.,20.),r.w*vec3f(.52,.33,.18)),batches[first58].x>0.);let limits=array<f32,7>(r.x,r.y,r.z,r.w,tail59.x,tail59.y,tail59.z);');
 selector52=mask58.source(selector52);
 const vl=d.createBindGroupLayout({entries:['uniform','read-only-storage'].map((type,binding)=>({binding,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type}}))});
 const stab=p.clipIds.hStab;
 assert(Number.isInteger(stab)&&stab>=0&&p.C.uClip.value[stab]?.z>0,'missing hStab');
 const kb94=p.clipIds.kbTsuki??-99;const riderWGSL='const RIDER_STAB: u32 = '+(34+stab)+'u;\nconst KB94:f32='+kb94.toFixed(1)+';\n';
 const makeZ101=module=>d.createRenderPipelineAsync({label:'951 troop shadow',layout:d.createPipelineLayout({bindGroupLayouts:[vl,skin.layout]}),
   vertex:{module,entryPoint:'vs',buffers:[...sdk.layout,{arrayStride:4,stepMode:'instance',attributes:[{shaderLocation:6,format:'uint32',offset:0}]}]},
   depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'less-equal'}});

 // G101. A caster only needs the displayed pose from this very frame.
 // S0..2 all read the same pose.display output used by choose(). No writes
 // into the motion history for actors outside the main camera.
 const copy101=`if(resident[id].epoch!=u32(frame.grid.w)){
    resident[id].now=pose;resident[id].prev=pose;
  }`;
 const ask101=options.get('compute')==='1'&&(options.get('caster101')??'1')==='1';
 // The optional S2 static pipeline expects a 112-byte resident stride.
 // Keep its original path intact, including the stock selector and bindings.
 let depth101=null;
 if(ask101&&!options.has('s2Static56')&&selector52.split(copy101).length===2){
  const z101=riderWGSL+sdk.wgsl+common+`
@group(0) @binding(0) var<uniform> frame:ViewData;
@group(0) @binding(1) var<storage,read> current101:array<FootPose>;
fn skinPose(id:u32,prior:bool)->FootPose{return current101[id];}
@vertex fn vs(a:FootIn,@location(6) packed:u32)->@builtin(position) vec4f{
 let id=packed&0xffffffu;let level=packed>>24u;
 let typ=u32(ftUnit[id*2u+1u].z)%16u;
 let detailed=select((level < 4u),level==0u,(typ >= 7u));
 // Shadow slots and chief equipment use levels 3..5; no level-7 cards.
 let v=footVertexPass(a,id,frame.eye.xyz,min(3u,max(4u,level)-3u),detailed,true);
 if(!v.valid){return vec4f(0,0,-1,1);}
 return frame.clip*vec4f(v.world,1.);
}`;
  d.pushErrorScope('validation');
  try{depth101=await makeZ101(d.createShaderModule({label:'S0-S2 current pose depth',code:z101}))}
  catch(e){console.warn('caster101 using resident path',e)}
  finally{const e=await d.popErrorScope();if(e){depth101=null;console.warn('caster101 validation',e.message)}}
 }
 if(depth101)selector52=selector52.replace(copy101,'');
 info.caster101={requested:ask101,active:!!depth101,poseStride:depth101?48:112};
 // Only S0..S2 L3..5 use the caster ID stream. Keep the main view,
 // indirect command slots, packed LOD bits, and workgroup ordering intact.
 const old136='let bucket=band-select(0u,3u,frame.screen.z<0.&&frame.grid.x==1.);\n ids[u32(span.z)+bucket*u32(span.w)+loc]';
 let packed136=!!dense39&&options.get('compute')==='1'&&(options.get('casterIds136')??'1')==='1'&&options.getAll('casterIds136').length<=1&&
  !options.has('s2Static56')&&desktopKit73()&&!game.mobileProbe&&!globalThis.__mobileMaps&&
  options.get('mobileCompute')!=='1'&&cursor%8===0&&groups.every(g=>g[2]%8===0)&&
  selector52.split(old136).length===2&&selector52.includes('fn compact39(')&&
  selector52.includes('return select(select(5u,4u,h>=26.),3u,h>=64.);');
 const original136=selector52;
 if(packed136)selector52=selector52.replace(old136,`var first136=u32(span.z);var bucket=band;
 if(frame.screen.z<0.){
  if(band<3u||band>5u){return;}
  first136=(first136>>3u)*3u;bucket=band-3u;
 }
 ids[first136+bucket*u32(span.w)+loc]`);
 let cs,cp;
 async function compile136(){
  cs=d.createShaderModule({code:selector52});
  cp=await Promise.all((dense39?['classify39','prefix39','compact39']:['classify','prefix','compact']).map(entryPoint=>d.createComputePipelineAsync({layout:computeLayout,compute:{module:cs,entryPoint,...((entryPoint==='classify'||entryPoint==='classify39')&&options.get('compute')==='1'&&options.get('lodShape')==='outer'?{constants:{outerFoot:true}}:{})}})));
 }
 try{await compile136()}
 catch(err){
  if(!packed136)throw err;
  packed136=false;selector52=original136;
  await compile136();
 }
 // Casters share the main scratch buffers, outputs, prefix and stable ordering.
 // Reserve the extra static layout and specialized kernels only for this trial.
 const shadowJob35=options.get('compute')==='1'&&options.get('shadowPack')==='1';
 const packed35=shadowJob35&&!dense39?casterTable35(segments,groups,typeCounts):null;
 const shadowBlocks=packed35?.n??live39;
 const shadowRanges=packed35?buffer('packed caster ranges',mask58.table(packed35.table)):ranges;
 mask58.bind(ranges,shadowRanges);
 const shadowCP=packed35?await Promise.all(['classify','prefix','compact'].map((entryPoint,i)=>i===1?cp[i]:
  d.createComputePipelineAsync({layout:computeLayout,compute:{module:cs,entryPoint,constants:{packedCasters35:1}}}))):cp;
 if(shadowJob35)info.shadowPack={enabled:!!packed35,coveredByList128:!!dense39,blocks,shadowBlocks,extraStaticBytes:packed35?.table.byteLength??0,
  mapBlocks:packed35?.mixed??0,indirectLanes:packed35?.indirectLanes??0,packMs:packed35?.ms??0};
 const optic45=opticLayout45(options,d.limits,navigator);
 const vs=d.createShaderModule({code:riderWGSL+sdk.wgsl+common+(optic45?optic45.actors(draw):draw)}),vbg=bind(vl,[view,resident]);
 const reversed=!!renderer.capabilities.reversedDepthBuffer;
 info.reversed=reversed;
 assert(reversed,'reverse depth required');
 const formats=optic45?.formats??['rgba8unorm','rgba16float','rgba16float'];
 if(options.get('gbOptic')==='1'||options.get('gbSparse')==='1')info.gbOptic={active:!!optic45,bpp:optic45?.sparse?20:optic45?22:24,formats:[...formats]};
 // G48. One ephemeral page per role and ACTUAL submitted LOD. The first
 // 128 instances per page reuse this frame's exact ftBone evaluation.
 // Pages 20..23 hold the second bank of 18 bones for horses only.
 const joint48=want48&&skin.joint48?await prepareJoint48():null;
 if(!joint48&&(mode48==='1'||mode48==='cost'))info.joint48={active:false,mode:mode48,unsupported:true};
 async function prepareJoint48(){
  const n=sdk.wgsl.indexOf('struct FootPN');
  const oldVS='@vertex fn vs(a:FootIn,@location(6) packed:u32)->Fragment{return shadeTroop(a,packed);}';
  const oldBone='fn ftBone(',oldPrev='let prev=ftPlace(q,';
  const match=(s,k)=>s.split(k).length===2;
  if(n<0||!match(draw,oldVS)||!match(sdk.wgsl,oldBone)||!match(sdk.wgsl,oldPrev)||
     types.slice(0,5).join()!=='0,1,2,5,4'||Array.from({length:40},(_,i)=>mainMeta[5*i+4]).some(Boolean))return null;
  const size=128*24*36*32;
  const cache=buffer('G48 same-frame VAT',size);
  const ranges=groups.slice(0,5).map(g=>'vec2u('+g[2]+'u,'+g[3]+'u)').join(',');
  const code=riderWGSL+sdk.wgsl.slice(0,n)+common+`
@group(0) @binding(0) var<storage,read> alive48:array<Actor>;
@group(0) @binding(1) var<storage,read> cmd48:array<u32>;
@group(0) @binding(2) var<storage,read> ids48:array<u32>;
@group(0) @binding(3) var<storage,read_write> page48:array<FootJoint>;
const spans48=array<vec2u,5>(${ranges});
@compute @workgroup_size(64)
fn fill48(@builtin(global_invocation_id) g:vec3u){
 let slot=min(g.y/4u,4u);let level=g.y%4u;let i=g.x/18u;
 if(i>=cmd48[(8u*slot+level)*5u+1u]){return;}
 let span=spans48[slot];
 let id=ids48[span.x+level*span.y+i]&0xffffffu;
 let a=alive48[id];let sd=ftUnit[2u*id+1u].w;
 let b=g.x%18u+select(0u,18u,g.y>=20u);
 let k=(128u*g.y+i)*36u+g.x%18u;
 page48[k]=ftBone(a.now,b,ftEnv.clock.x,sd,1u);
 // Match the original VS prior guard there, never evaluate an invalid pose.
 if(a.prev.p1.x>0.){page48[k+18u]=ftBone(a.prev,b,ftEnv.clock.y,sd,1u);}
}`;
  const l=d.createBindGroupLayout({entries:[0,1,2,3].map(binding=>({binding,visibility:GPUShaderStage.COMPUTE,buffer:{type:binding===3?'storage':'read-only-storage'}}))});
  const fill=await d.createComputePipelineAsync({layout:d.createPipelineLayout({bindGroupLayouts:[l,skin.layout]}),
    compute:{module:d.createShaderModule({label:'G48 prepare',code}),entryPoint:'fill48'}});
  const src=bind(l,[resident,cmd,ids,cache]);
  const active=mode48==='1';
  info.joint48={mode:mode48,active,size,maxInstancesPerBucket:128,pages:24,groups:864};
  function encode(enc,timestampWrites){
   const pass=enc.beginComputePass({label:'G48 current and prior VAT',timestampWrites});
   pass.setPipeline(fill);pass.setBindGroup(0,src);pass.setBindGroup(1,skin.bind);
   pass.dispatchWorkgroups(36,24);pass.end();
  }
  if(!active)return {encode};
  const layout=d.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.VERTEX,buffer:{type:'read-only-storage'}}]});
  const custom=sdk.wgsl.replace(oldBone,'fn fullJoint48(').replace(oldPrev,'prior48=18u;'+oldPrev);
  const mainVS=`@vertex fn vs(a:FootIn,@location(6) packed:u32,@builtin(instance_index) i:u32)->Fragment{
 let level=packed>>24u;
 if(i<128u&&level<4u){
  let id=packed&0xffffffu;let slot=actors[id].slot;
  if(slot<5u&&actors[id].epoch==u32(frame.grid.w)){
   row48=1u+(128u*(slot*4u+level)+i)*36u;
   limit48=select(18u,36u,slot==4u);
  }
 }
 return shadeTroop(a,packed);
}`;
  const lookup=`
@group(2) @binding(0) var<storage,read> joints48:array<FootJoint>;
var<private> row48:u32;
var<private> limit48:u32;
var<private> prior48:u32;
fn ftBone(p:FootPose,b:u32,now:f32,sd:f32,lod:u32)->FootJoint{
 if(b<limit48&&lod==1u){
  let k=row48-1u+prior48+(b%18u)+select(0u,18432u,b>=18u);
  return joints48[k];
 }
 return fullJoint48(p,b,now,sd,lod);
}`;
  const actors=(optic45?optic45.actors(draw):draw).replace(oldVS,mainVS);
  const module=d.createShaderModule({label:'G48 body vertex',code:riderWGSL+custom+common+lookup+actors});
  return {module,layout,group:bind(layout,[cache]),encode};
 }
 const pipeline=await d.createRenderPipelineAsync({layout:d.createPipelineLayout({bindGroupLayouts:joint48?.layout?[vl,skin.layout,joint48.layout]:[vl,skin.layout]}),
   vertex:{module:joint48?.module??vs,entryPoint:'vs',buffers:[...sdk.layout,{arrayStride:4,stepMode:'instance',attributes:[{shaderLocation:6,format:'uint32',offset:0}]}]},
   fragment:{module:vs,entryPoint:'fs',targets:formats.map(format=>({format}))},
   depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:reversed?'greater-equal':'less-equal'}});
 // Close officers mix in pipelines without instance_index. Browsers can then lose every indirect
 // draw of the cached-joint pipeline in the same pass, so those frames use the plain vertex path.
 let plain48=null;
 if(joint48?.group)d.createRenderPipelineAsync({label:'951 troops, plain joints',layout:d.createPipelineLayout({bindGroupLayouts:[vl,skin.layout]}),
   vertex:{module:vs,entryPoint:'vs',buffers:[...sdk.layout,{arrayStride:4,stepMode:'instance',attributes:[{shaderLocation:6,format:'uint32',offset:0}]}]},
   fragment:{module:vs,entryPoint:'fs',targets:formats.map(format=>({format}))},
   depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:reversed?'greater-equal':'less-equal'}}).then(p=>{plain48=p}).catch(()=>{});
 const mixed48=()=>!!(close58||T.U.uLineFace?.value.x>=0||maneLead||horse101);
 const expression=buffer('dialogue weights',32,B.VERTEX),expressionData=new Float32Array(8);
 const speakPipe=await d.createRenderPipelineAsync({layout:d.createPipelineLayout({bindGroupLayouts:[vl,skin.layout]}),
   vertex:{module:vs,entryPoint:'vsSpeaking',buffers:[...sdk.layout,
    {arrayStride:4,stepMode:'instance',attributes:[{shaderLocation:6,format:'uint32',offset:0}]},
    {arrayStride:24,attributes:[7,8,9,11,12,13].map((shaderLocation,i)=>({shaderLocation,format:'snorm8x4',offset:4*i}))},
    {arrayStride:32,stepMode:'instance',attributes:[{shaderLocation:10,format:'float32x4',offset:0},{shaderLocation:14,format:'float32x4',offset:16}]}]},
   fragment:{module:vs,entryPoint:'fsVoice',targets:formats.map(format=>({format}))},
   depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:reversed?'greater-equal':'less-equal'}});
 const silent58=await d.createRenderPipelineAsync({label:'Stage close skin mask',
   layout:d.createPipelineLayout({bindGroupLayouts:[vl,skin.layout]}),
   vertex:{module:vs,entryPoint:'vs',buffers:[...sdk.layout,{arrayStride:4,stepMode:'instance',attributes:[{shaderLocation:6,format:'uint32',offset:0}]}]},
   fragment:{module:vs,entryPoint:'fsVoice',targets:formats.map(format=>({format}))},
   depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:reversed?'greater-equal':'less-equal'}});
 const coatPipe=await d.createRenderPipelineAsync({layout:d.createPipelineLayout({bindGroupLayouts:[vl,skin.layout]}),
   vertex:{module:vs,entryPoint:'vsCoat',buffers:[...sdk.layout,
    {arrayStride:12,stepMode:'instance',attributes:[{shaderLocation:6,format:'uint32',offset:0},{shaderLocation:8,format:'float32x2',offset:4}]},
    {arrayStride:16,attributes:[{shaderLocation:7,format:'float32x4',offset:0}]}]},
   fragment:{module:vs,entryPoint:'fsCoat',targets:formats.map(format=>({format}))},
   depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:reversed?'greater-equal':'less-equal'}});
 let coatMesh,coatKey='';
 const coat146=useI16&&desktopKit73()&&!game.mobileProbe&&!globalThis.__mobileMaps&&!options.has('mobileCompute')&&
  (options.get('coat146')??'1')==='1'&&options.getAll('coat146').length<=1;
 const coatData=new Float32Array(3*26),coatID=new Uint32Array(coatData.buffer);
 const coatBuffer=buffer('close horse layers',coatData.byteLength,B.VERTEX|B.UNIFORM);
 const horseLayout61=d.createBindGroupLayout({entries:[{binding:1,visibility:GPUShaderStage.VERTEX,buffer:{type:'uniform',minBindingSize:4}}]});
 const horseID61=d.createBindGroup({layout:horseLayout61,entries:[{binding:1,resource:{buffer:coatBuffer,size:4}}]});
 const horsePipe61=await d.createRenderPipelineAsync({label:'G61 covered lord horse',
   layout:d.createPipelineLayout({bindGroupLayouts:[vl,skin.layout,horseLayout61]}),
   vertex:{module:vs,entryPoint:'vsBase61',buffers:[...sdk.layout,{arrayStride:4,stepMode:'instance',attributes:[{shaderLocation:6,format:'uint32',offset:0}]}]},
   fragment:{module:vs,entryPoint:'fsBase61',targets:formats.map(format=>({format}))},
   depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:reversed?'greater-equal':'less-equal'}});
 // One high mounted body, selected from current poses before any bundle lookup.
 const local101=desktopKit73()&&options.get('coatNear')!=='0'&&draw.includes('fn coatNoise101(');
 let horse101=null,loss101=0,layers102=0;
 function select101(){
  const prev=horse101,scale=T.U.uScale.value[7],m=params;
  horse101=null;loss101=0;layers102=0;info.nearCoat101=-1;
  if(!local101||T.fur===false||E.Q.hada<11||!p.chiefCoat)return;
  const a=p.poseU.uLeadP.value,limit=Math.min(18*scale*Math.max(1,Math.min(4.55,.344*m[51])),m[56]-6);
  const actor=close58?.lead??T.agents?.actor?.l;
  let best=Infinity;
  for(const l of chiefs){
   const i=l.i*4,stage=close58?.lead===l?close58:null;
   const x=stage?stage.x:a[i],z=stage?stage.z:a[i+1];
   if(Math.abs(x-m[48])>limit||Math.abs(z-m[50])>limit||(!stage&&!(a[i+3]>.5&&l.vis>.5))||l.who==='common'||l.who==='otani')continue;
   const y=game.heightAt(x,z)+1.25*scale,dist=Math.hypot(x-m[48],y-m[49],z-m[50]);
   if(!(dist<limit))continue;
   const depth=m[3]*x+m[7]*y+m[11]*z+m[15];
   if(!(depth>.08))continue;
   const h=scale*m[51]/depth;
   const u=Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])/depth,v=Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])/depth;
   const edge=Math.hypot(Math.max(0,u-1)*m[52]/m[53],Math.max(0,v-1))/h;
   const t=Math.min(1,Math.max(0,(h-.15)/.12),Math.max(0,(limit-dist)/(5*scale)),Math.max(0,(1.65-edge)/.65));
   const loss=Math.round(255*(1-t*t*(3-2*t)));
   const rank=l===actor?0:dist*(1+.2*(u+v))*(prev===l?.76:1);
   if(loss<255&&rank<best){
    best=rank;horse101=l;loss101=loss;
    // Same projected height and opacity on both sides of a dialogue cut.
    const cap=E.Q.hada>=25?18:E.Q.hada>=17?12:6;
    layers102=Math.min(cap,h>=.50?cap:h>=.31?8:5);
   }
  }
  if(horse101)info.nearCoat101=horse101.i;
 }
 function prepareCoat61(){
  info.speakerCoat=0;info.coatTriangles=0;
  const actor=T.agents?.stage?null:T.agents?.actor?.l;
  const full=local101?false:close58?T.fur!==false:E.Q.hada>=17&&actor&&T.U.uLineFace?.value.x===actor.i&&Math.hypot(actor.x-params[48],actor.z-params[50])<12*T.U.uScale.value[7];
  const prior=full?(close58?.lead??actor):null;
  const near=(!prior||prior===horse101)&&horse101,extra=!full&&!near,l=prior||near||maneLead;
  const loss=near?loss101:0;
  if(!p.chiefCoat||!l)return;
  if(!coatMesh||(!extra&&!coatMesh[0])){
   const geometries=p.chiefCoat();
   if(geometries.length!==2||!geometries.every(g=>g?.attributes.fd&&g.index))return;
   coatMesh??=[];
   for(let i=extra?1:0;i<2;i++){
    if(coatMesh[i])continue;
    const g=geometries[i];
    // Keep the welded triangle list in its native width. Odd Uint16 lists
    // fall back to the original path to satisfy writeBuffer alignment.
    const src=g.index.array,native=coat146&&(src instanceof Uint32Array||
     (src instanceof Uint16Array&&!(src.length&1)))&&src.byteLength&&src.buffer instanceof ArrayBuffer;
    coatMesh[i]=[buffer('horse V'+i,sdk.vertices(g,undefined,coat146),B.VERTEX),buffer('horse FD'+i,g.attributes.fd.array,B.VERTEX),
    buffer('horse I'+i,native?src:new Uint32Array(src),B.INDEX),g.index.count];
   }
  }
  const layers=extra?1:Math.max(1,Math.min(near?layers102:close58?26:E.Q.hada>=25?18:12,T.U.uFurK.value|0)),restore=!extra&&layers>1&&(near||E.Q.hada>=17)&&T.fur!==false,signed61=restore?-layers:layers,key=l.s+':'+signed61+':'+loss;
  if(key!==coatKey){
   for(let i=0;i<layers;i++){coatID[3*i]=l.s|(loss<<24);coatData[3*i+1]=(i+1)/layers;coatData[3*i+2]=signed61;}
   q.writeBuffer(coatBuffer,0,coatData);coatKey=key;
  }
  return {restore,extra,layers};
 }
 function drawCoat(pass,coat61){
  if(!coat61)return;
  const {extra,layers}=coat61;
  pass.setPipeline(coatPipe);pass.setVertexBuffer(1,coatBuffer);
  for(let i=extra?1:0;i<2;i++){
   const [verts,flow,idx,count]=coatMesh[i];pass.setVertexBuffer(0,verts);pass.setVertexBuffer(2,flow);
   pass.setIndexBuffer(idx,fmtIB(idx));pass.drawIndexed(count,i?1:layers);
  }
  info.speakerCoat=extra?0:layers;info.coatTriangles=((extra?0:coatMesh[0][3]*layers)+coatMesh[1][3])/3;
 }
 const zPipe=depth101??await makeZ101(vs);

 const make56=options.get('compute')==='1'&&options.has('s2Static56')?
  (await import('./fold56.js').catch(()=>null))?.create56:null;
 const active56=make56?await make56({d,options,info,code:selector52,computeLayout,vl,skin,dense39,types,groups,typeCounts,segments,buffer,B}):null;
 // The pre-existing corpses are outside soldier slots, including the GPU animation atlas.
 const restPipelines=[];
 const restObjects=new WeakMap(),restStreams=new WeakMap();
 const at=(offset,shaderLocation,format='float32x3')=>({offset,shaderLocation,format});
 const coarseLayouts=[
  {arrayStride:40,attributes:[at(0,0),at(12,1),at(24,2),at(36,3,'float32')]},
  {arrayStride:64,stepMode:'instance',attributes:[0,1,2,3].map(k=>at(16*k,k+4,'float32x4'))},
  {arrayStride:12,stepMode:'instance',attributes:[at(0,8)]}
 ];
 const detailLayouts=[...sdk.layout,{arrayStride:52,stepMode:'instance',attributes:[at(0,6,'float32x4'),at(16,7,'float32x4'),at(32,8,'float32x4'),at(48,9,'float32')]},
  {arrayStride:72,attributes:[0,1,2,3,4,5].map(k=>at(12*k,k+10))}];
 for(let i=0;i<3;i++){
  const z=i===2;
  restPipelines.push(await d.createRenderPipelineAsync({label:'Battlefield remains '+i,layout:d.createPipelineLayout({bindGroupLayouts:[vl,skin.layout]}),
   vertex:{module:vs,entryPoint:i===1?'restDetail':'restBaked',buffers:i===1?detailLayouts:coarseLayouts},
   ...(z?{}:{fragment:{module:vs,entryPoint:'fs',targets:formats.map(format=>({format}))}}),
   depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:z?'less-equal':'greater-equal'}}));
 }
 function restMesh(mesh,detail){
  if(restObjects.has(mesh))return restObjects.get(mesh);
  const src=mesh.attributes,N=src.position.count;
  let v,extra=null;
  if(detail){
   if(ask44){
    // Close remains have their own pre-retier index sequence and six morph targets.
    const dense=build44(mesh,counter44.details.length,true);
    if(dense){restObjects.set(mesh,dense);return dense;}
   }
   const r={pos:streamV(mesh,'rest vertices'),extra:streamFace(mesh),index:streamI(mesh,'rest index'),count:mesh.index?.array.length??N};
   r.indexFormat=fmtIB(r.index);
   restObjects.set(mesh,r);return r;
  }else{
   v=new Float32Array(N*10);
   for(let i=0;i<N;i++){
    const j=i*10;for(const [off,a] of [[0,src.position],[3,src.normal],[6,src.color]]){v[j+off]=a.getX(i);v[j+off+1]=a.getY(i);v[j+off+2]=a.getZ(i)}
    v[j+9]=src.armor.getX(i);
   }
  }
  let ix=mesh.index?new Uint32Array(mesh.index.array):null;
  const r={pos:buffer('rest vertices',v,B.VERTEX),extra,index:ix?buffer('rest index',ix,B.INDEX):null,count:ix?.length??N};
  restObjects.set(mesh,r);return r;
 }
 const restCPU=options.get('measure')==='1'?(info.restCPU=Array.from({length:3},()=>({
   calls:0,prepareMs:0,preparePeakMs:0,encodeMs:0,encodePeakMs:0,near:0,baked:0,dirtySpan:0,upload:0,draws:0
 }))):null;
 function restSample(t,st,t0,t1){
  const dt=t1-t0,enc=performance.now()-t1;
  t.calls++;t.prepareMs+=dt;t.preparePeakMs=Math.max(t.preparePeakMs,dt);
  t.encodeMs+=enc;t.encodePeakMs=Math.max(t.encodePeakMs,enc);
  t.near+=st.near;t.baked+=st.baked;t.upload+=st.upload;t.draws+=st.draws;
 }
 function restDraw(pass,cam,s){
  const meter=restCPU&&restCPU[1+s],t0=meter?performance.now():0;
  const hidden=s>=0;
  const {Xt,Jt,yt,N,active,budget}=p.prepareRest(cam,s,hidden?sunStages[s].block:null,E.Q.lod||1);
  const t1=meter?performance.now():0;
  const stat=info.fallen[1+s]={near:0,baked:0,fades:0,draws:0,tri:0,upload:0,candidates:N,active,budget,hist:[]};
  const bg=s<0?vbg:s===0?zbg:mid.bg;
  pass.setPipeline(restPipelines[hidden?2:0]);pass.setBindGroup(0,bg);pass.setBindGroup(1,skin.bind);
  const getStream=(arr,count,k,lo,hi)=>{
   let dst=restStreams.get(arr);
   if(!dst){dst=buffer('remains',arr.byteLength,B.VERTEX);restStreams.set(arr,dst);lo=0;hi=count}
   if(hi>lo){q.writeBuffer(dst,lo*k*4,arr,lo*k,(hi-lo)*k);stat.upload+=(hi-lo)*k*4;}
   return dst;
  };
  for(const row of Xt||[])for(const item of row){
   if(!item.visible||!item.count)continue;
   const obj=item.userData.buf[s<0?'gpuM':'gpuS'+s],n=obj.n;
   // Number of records spanned by dirty intervals, not necessarily all changed.
   if(meter)meter.dirtySpan+=Math.max(0,obj.hi-obj.lo);
   const g=restMesh(item.geometry,false);
   pass.setVertexBuffer(0,g.pos);pass.setVertexBuffer(1,getStream(obj.m.array,n,16,obj.lo,obj.hi));
   pass.setVertexBuffer(2,getStream(obj.c.array,n,3,obj.lo,obj.hi));pass.draw(g.count,n);
   stat.tri+=g.count/3*n;stat.baked+=n;stat.draws++;
  }
  if(hidden||!N){if(meter)restSample(meter,stat,t0,t1);return;}
  pass.setPipeline(restPipelines[1]);pass.setBindGroup(0,bg);pass.setBindGroup(1,skin.bind);
  for(const [role,row] of Object.entries(Jt))for(let k=0;k<row.length;k++){
   const slot=row[k],n=slot.n;if(!n)continue;
   const g=restMesh(slot.m.geometry,true),a=slot.webRest??=new Float32Array(slot.a.array.length*13);
   for(let i=0;i<n;i++){
    const b=slot.a.array[i],j=Math.floor(b),fade=b-j;assert(j<N,'bad remains index');
    a.set(yt.subarray(j*12,j*12+12),i*13);a[i*13+12]=fade===0?1:fade*2;if(fade>0)stat.fades++;
   }
   pass.setVertexBuffer(0,g.pos);pass.setVertexBuffer(1,getStream(a,n,13,0,n));pass.setVertexBuffer(2,g.extra);
   pass.setIndexBuffer(g.index,g.indexFormat);pass.drawIndexed(g.count,n);
   stat.tri+=g.count/3*n;stat.near+=n;stat.draws++;stat.hist.push([+role,k+2,n]);
  }
  assert(stat.near===N,'missing detailed remains');
  if(meter)restSample(meter,stat,t0,t1);
 }
 const zView=buffer('near sun',256,B.UNIFORM);
 const zCmd=buffer('caster commands',meta,B.STORAGE|B.INDIRECT);
 const casterBytes136=packed136?cursor/8*3*4:cursor*4;
 const zIds=buffer('caster ids',casterBytes136,B.STORAGE|B.VERTEX);
 info.idBytes=cursor*4+casterBytes136;
 info.casterIds136={active:packed136,saved:cursor*4-casterBytes136};
 const qaSize=window.__cloudOnly?Number(options.get('qaShadow')):0;
 const qaCSM=[256,512,1024,2048].includes(qaSize);
 let shadowSize=qaCSM?Math.min(E.Q.shadow,qaSize):E.Q.shadow;
 // Only S3 may be capped. A small main shadow map is never enlarged.
 const cap3=options.get('compute')==='1'?Number(options.get('s3Size')??2048):0;
 const side3=n=>[1024,2048,4096].includes(cap3)?Math.min(n,cap3):n;
 const depthBytes3=n=>12*n*n+4*side3(n)**2;
 Object.assign(info,{qaCSM,shadowSize,s3Size:side3(shadowSize),shadowBytes:depthBytes3(shadowSize)});
 const target=(label,format,w,h,extra=0)=>d.createTexture({label,format,size:[w,h],usage:extra|X.TEXTURE_BINDING|X.RENDER_ATTACHMENT|X.COPY_SRC});
 let shadowTex=target('near soldier shadows','depth32float',shadowSize,shadowSize);
 const zAttachment={view:shadowTex.createView(),depthLoadOp:'clear',depthStoreOp:'store',depthClearValue:1};
 layer=document.createElement('canvas');layer.id='direct951';layer.hidden=true;
 layer.style.cssText='pointer-events:none;position:absolute;inset:0;width:100%;height:100%';
 showLayer(false);
 const ctx=layer.getContext('webgpu');
 ctx.configure({device:d,format:'rgba8unorm',alphaMode:'opaque',usage:X.RENDER_ATTACHMENT|X.COPY_SRC});
 const warmSteps=Math.max(0,Math.min(60,parseInt(options.get('directWarm')??'60',10)||0));
 const cue41=hint41?{augment:plan49?.augment??hint41.augment,windows:pair42?{buffer:coarse40}:null,resource:{buffer:totals,offset:hint41.offset,size:hint41.poseBytes??hint41.bytes}}:null;
 const seeds134=(options.get('seeds134')??'1')==='1'&&options.getAll('seeds134').length<=1&&options.get('compute')==='1'&&desktopKit73()&&
  !game.mobileProbe&&!globalThis.__mobileMaps&&options.get('mobileCompute')!=='1'?skin.seeds134:null;
 const pose=await createPose(d,T,{warmSteps,cue41,seeds134});info.cutMotion22={binding:8,storageCount:8,storageLimit:d.limits.maxStorageBuffersPerShaderStage};
 // Mobile trial only. The queue snapshots external images at the copy call.
 // Retain the array itself for the downstream mobile grass and quality checks.
 const maps108=globalThis.__mobileMaps;
 const early108=options.get('mobileCompute')==='1'&&options.get('compute')==='1'&&
  options.get('mapRelease108')!=='0'&&Array.isArray(maps108)&&maps108.length===8&&
  maps108.every(c=>c instanceof HTMLCanvasElement)&&new Set(maps108).size===8&&
  globalThis.__poseSources?.length===4&&maps108.slice(4).every((v,k)=>v===globalThis.__poseSources[k])&&
  pose.groundData?.levee&&pose.groundData.water&&pose.groundData.demBuf;
 if(early108)for(let k=4;k<8;k++)maps108[k].width=maps108[k].height=1;
 const source101=depth101?pose.buffer:resident;
 const zbg=bind(vl,[zView,source101]);
 const ground=await createGround(d,{E,T,U,T3,game,view,vl,groundData:pose.groundData,optic45,fieldPose:pose.buffer,s3Tiles:options.get('s3Tiles')});
 if(early108)for(let k=0;k<4;k++)maps108[k].width=maps108[k].height=1;
 // S2-only geometry. Neither the main metadata nor the S0/S1
 // resources may be mutated. Classify still writes its normal instance count.
 const requestFoot51=options.get('compute')==='1'?(options.get('s2Foot51')??'lean'):null;
 const base51=requestFoot51==='88'?'tight':['tight','lean'].includes(requestFoot51)?requestFoot51:null;
 const n52=options.get('compute')==='1'?Number(options.get('s2Foot52')??(options.has('s2Foot51')?0:8)):0;
 const faces52=[4,8,16,32].includes(n52)?n52:0;
 const s2Mode51=faces52===32?'lean':faces52?String(faces52):base51;
 const s2Shapes51=s2Mode51&&(!active56||active56.card54)?geometry.slice():null;
 const s2Meta51=s2Shapes51?meta.slice():meta;
 if(s2Shapes51){
  const st=info.s2Foot51={mode:s2Mode51,bytes:0,changed:[],skipped:[]};
  if(faces52)info.s2Foot52={mode:s2Mode51,faces:faces52,stats:st};
  for(const slot of [5,13,21,29]){
   const id=info.geometry[slot].id;
   const mesh=id>=0?p.F[id]?.m.geometry:null;
   if(!mesh?.index||mesh.index.count!==meta[slot*5]){
    st.skipped.push(slot);continue;
   }
   const v52=sdk.vertices(mesh,{}),ix52=mesh.index.array;
   const data51=faces52&&faces52<32?low52(v52,ix52,slot,faces52):
    footCaster51(v52,ix52,slot,s2Mode51);
   if(!data51){st.skipped.push(slot);continue}
   const vb=buffer('S2 shape '+slot,data51.v,B.VERTEX);
   const ib=buffer('index S2 shape '+slot,data51.ix,B.INDEX);
   s2Shapes51[slot]=[vb,ib,fmtIB(ib)];s2Meta51[slot*5]=data51.ix.length;
   st.changed.push([slot,meta[slot*5]/3,data51.ix.length/3]);st.bytes+=vb.size+ib.size;
  }
 }
 // S0Sky81: keep all receivers, lists and transforms. Change only L5
 // index counts and the matching four meshes before recording this frame.
 const sky110=!!game.mobileProbe&&options.get('trialShadow110')!=='0';
 const sky81=info.s0Sky81={enabled:options.get('compute')==='1'&&(options.get('s0Sky81')??'1')==='1'&&(desktopKit73()||sky110)&&
  faces52===8&&!active56&&info.s2Foot51?.changed.length===4,active:false,switches:0};
 // Dawn94: preserve Sky81's projected shadow-length limit at a lower sun.
 // Only the PC high preset can enter. No changes to S2 pairing or refresh rates.
 const dawn94=(options.get('skyDawn94')??'1')==='1'&&options.getAll('skyDawn94').length<=1&&desktopKit73()&&!game.mobileProbe;
 function updateSky81(c,D){
  const a=sky81.active,p=c.position,dx=zParams[62];
  const pixels=layer.height*2.8/(2*Math.tan(c.fov*Math.PI/360)*D);
  // Keep the max projected shadow length of Sky81 also for the lower dawn sun.
  const phone=sky110&&E.Q.name==='軽量'&&shadowSize===512;
  const dawn=dawn94&&game.play?.gameT>=0&&game.play.gameT<43200&&sunDir.y<.3421&&sunDir.y>=.20&&E.Q.name==='高'&&shadowSize===2048;
  const limit=phone?Math.min(1,sunDir.y/.3421):dawn?
   sunDir.y/.3421*Math.min(1,layer.height/1080):1;
  const next=(phone||E.Q.name==='高'&&shadowSize===2048)&&T.agents?.count===0&&
   !T.agents.stage&&!T.agents.actor?.l&&!T.staged&&
   sunDir.y>=(phone ? .15 : dawn ? .20 : .3421)&&Number.isFinite(D)&&D>=(a?750:900)&&dx>=(a?1.75:2)&&pixels>0&&pixels<=limit*(a?5:4)&&
   p.y-game.heightAt(p.x,p.z)>=(a?650:800);
  if(next===a)return;
  for(const slot of [5,13,21,29])q.writeBuffer(zCmd,slot*20,next?s2Meta51:meta,slot*5,1);
  troopBundles94[1]=undefined;
  sky81.active=next;sky81.switches++;
 }
 // S1Sky82 borrows the existing S2 mesh only while S0 uses that same mesh.
 // Never lower S1 on a held frame. On exit, restore before S2 coverage testing.
 const sky82=info.s1Sky82={enabled:sky81.enabled&&(options.get('s1Sky82')??'1')==='1',
  active:false,switches:0,forced:0,draws:0};
 function updateSky82(stage,radius){
  const want=sky81.active&&2*radius/shadowSize>=(sky82.active?4:4.5);
  if(!stage.refresh){
   if(!sky82.active||want)return;
   stage.refresh=true;sky82.forced++;
  }
  if(want!==sky82.active){
   for(const slot of [5,13,21,29])q.writeBuffer(stage.cmd,slot*20,want?s2Meta51:meta,slot*5,1);
   troopBundles94[2]=undefined;
   sky82.active=want;sky82.switches++;
  }
  if(want)sky82.draws++;
 }
 const extras=[1,2,3].map(i=>{
  const name='S'+i,view=buffer(name+' camera',256,B.UNIFORM),cmd=buffer(name+' commands',i===2?(active56?.headers(s2Meta51)??s2Meta51):meta,B.STORAGE|B.INDIRECT);
  const size=i===3?side3(shadowSize):shadowSize;
  const tex=target(name+' depth','depth32float',size,size);
  const depth={view:tex.createView(),depthLoadOp:'clear',depthStoreOp:'store',depthClearValue:1};
  return {view,cmd,tex,depth,size,block:new Float32Array(64),bg:bind(vl,[view,source101]),
   compute:bind(cl,[view,pose.buffer,shadowRanges,resident,temp,totals,cmd,zIds,pose.previous,...(use40?[coarse40]:[])]),i};
 });
 const mid=extras[0],nearStage={view:zView,i:0},sunStages=[nearStage,...extras];
 mid.extra=extras.map(stage=>({view:stage.view,depth:stage.depth,block:stage.block,i:stage.i,get refresh(){return stage.refresh}}));mid.nearUniform=zView;
 const sunDir=new T3.Vector3(),sunRight=new T3.Vector3(),sunUp=new T3.Vector3(),forward=new T3.Vector3();
 // On high flights both S1 and S2 can hit the 9000 m cap. All light,
 // contact and fog receivers select the FIRST matching clip, with the
 // same XY and Z tests in S1 and S2. Never approximate the equality.
 const cover78=options.get('compute')==='1'&&((options.get('s2Cover78')??(desktopKit73()||sky110?'1':'0'))==='1');
 const stat78=info.s2Cover78={enabled:cover78,skips:0,restores:0,held:false,forced:false};
 // S2Pair85: pair the refresh clocks only on steady 9 km projections.
 // Independent of the S0/S1 sky geometry switches. Keep explicit tests intact.
 const duo85=cover78&&desktopKit73()&&faces52===8&&!active56&&(options.get('s2Pair85')??'1')==='1'?
  (info.s2Pair85={stable:0,settle:3,linked:false,paired:0,deferred:0,exits:0}):null;
 function same78(a,b){
  for(let j=0;j<16;j++)if(!Number.isFinite(a[j])||a[j]!==b[j])return false;
  return true;
 }
 const fit36=options.get('compute')==='1'&&options.get('s1Fan')==='1'?
  s1Envelope(T3,info.s1Fan={planes:0,fits:0,misses:0},side96):null;
 const restoreRate=['rate','restore','fast'].includes(options.get('casterCut')||'restore');
 // Comparison only. S1 shadow distance in world metres, independent of screen LOD.
 const mode37=options.get('compute')==='1'?options.get('s1Lod'):null;
 const dist37=mode37==='weak'?90:mode37==='mid'?55:mode37==='strong'?0:-1;
 if(dist37>=0)info.s1Lod={mode:mode37,distance:dist37};
 for(const stage of sunStages)Object.assign(stage,{center:new T3.Vector3(),dir:new T3.Vector3(),sun:new T3.Vector3(),when:-1});
 info.cascades=4;info.s3Troops=false;info.shadowEpochs=[0,0,0,0];info.shadowRadii=[0,0,0,0];
 // Atlas125. The atlas depends only on the current tree meshes and the
 // device. Submit once, then compile lighting while this GPU job runs.
 // Keep its consumer on the same queue. No wait or readback is required.
 const early125=(options.get('atlas125')??'1')==='1'&&options.get('s11')==='1'&&
  options.get('compute')==='1'&&E.Q.name==='高'&&!game.mobileProbe&&desktopKit73()
  ?await (await import('./s11/main.js?v=switch217-live202-kusa185-tree135-seed134-mob1-atlas125-gs120-cache130-tree121-tree99')).bake125(d,{W:game.world,qa:options.get('s11Audit')==='1'}):null;
 function fail125(error){early125?.destroy();throw error}
 if(early125)game.atlasSubmitted125?.();
 const light=await createLight(d,E,U,ctx,mid,pose.buffer,T,optic45,desktopKit73()).catch(fail125);
 const cb=bind(cl,[view,pose.buffer,ranges,resident,temp,totals,cmd,ids,pose.previous,...(use40?[coarse40]:[])]);
 // The rasterizer gets actual screen coordinates. LOD stays at the
 // user's original input height with the *same* jittered clip and epoch.
 let lodView,lodBind,scaled=false;
 const zcb=bind(cl,[zView,pose.buffer,shadowRanges,resident,temp,totals,zCmd,zIds,pose.previous,...(use40?[coarse40]:[])]);
 const bridge=await createAgentBridge(d,pose.raw110,T,stop,!!restCPU).catch(fail125);
 const single=options.get('singlePose')==='1';T.singleStats=info.bridge=bridge.state;
 let s11;
 const producer=options.get('s11')==='1'?async(device,c)=>{
  const {createVegetation}=await import(game.mobileProbe?'./s11/main.js?v=seed134-mob1-hold111':'./s11/main.js?v=switch217-live202-kusa185-tree135-seed134-mob1-atlas125-gs120-cache130-tree121-tree99');
  const tree99=inner97&&(options.get('treeInner99')??'1')==='1'&&options.getAll('treeInner99').length<=1;
  s11=await createVegetation(device,{...c,tree99,prepared125:early125,optic45,noise:light.noise3d,pose,mid,W:c.world,leafClass:true,qa:options.get('s11Audit')==='1'});
  info.vegetation=s11.stats;
  info.singleDevice=device===d;
  if(!info.singleDevice)throw Error('S11 device mismatch');
  return {
   stats:s11.stats,
   encode(enc,f){
    s11.update(f.cam,{params:f.params,zParams:f.zParams,lightVP:f.zParams.subarray(0,16),
      w:f.width,h:scaled?E.b.h:f.height,reset:f.reset,epoch:f.epoch,shadowSize:f.shadowSize});
    s11.encode(enc);
    if(s11.stats.epoch!==epoch||f.epoch!==epoch||f.params[59]!==epoch||f.zParams[59]!==epoch)throw Error('S11 epoch mismatch');
   },
   shadow(pass){s11.draw(pass,true)},
   draw(pass){s11.draw(pass,false)}
  };
 }:game.createVegetation;
 const drawFence149=await otaniFence149(d,game,ground,formats,view,buffer,bind,info);
 const green=await createGreen(d,{game,view,zView,groundData:pose.groundData,ground,shadowSize,formats,options,optic45},producer).catch(fail125);
 info.green=green.stats;
 const count3=[16,32,64].includes(Number(options.get('s3Tiles')))?Number(options.get('s3Tiles')):0;
 const stream3=options.get('compute')==='1'&&s11&&(count3||options.get('s3Sleep')==='1')?
  await (await import('./s3shadow.js')).createS3Stream(d,options,count3,info):null;
 // A 4K screen uses the public game's selected 2048 or 4096 map size.
 // Replace only depth textures and their dependent bindings, before encoding.
 function resizeCSM(n){
  assert(!encoding&&n>0&&Number.isInteger(n)&&n<=d.limits.maxTextureDimension2D,'shadow dimension');
  const next=[];
  try{
   for(let j=0;j<4;j++){
    const size=j===3?side3(n):n;
    next.push(target('S'+j+' resized depth','depth32float',size,size));
   }
   const views=next.map(t=>t.createView());
   const old=[shadowTex,...extras.map(s=>s.tex)];
   shadowSize=n;shadowTex=next[0];zAttachment.view=views[0];
   for(const s of extras){s.tex=next[s.i];s.depth.view=views[s.i];s.size=s.tex.width}
   for(const t of old)t.destroy();
   invalidated=true;
   Object.assign(info,{shadowSize,s3Size:side3(n),shadowBytes:depthBytes3(n),shadowResizes:(info.shadowResizes||0)+1});
  }catch(e){for(const t of next)t.destroy();throw e}
 }
 const validation=await d.popErrorScope();assert(!validation,validation?.message);
 // Physics uses the engine's eye at runPose, before setCam overwrites it.
 // The classify/draw matrix always comes from the current display camera.
 const nativePose=T.runPose;
 let poseScene=T.bound,cast58=T.agents?.stage??null;
 function dropNearSamples(){
  const n=T.near;
  if(!n)return;
  const req=n.pend;
  if(req){
   gl.deleteSync(req.f);
   for(const buf of req.buf)gl.deleteBuffer(buf);
   n.pend=null;
  }
  n.at.clear();n.want=[];n.cut=false;
  n.rows=n.sampleRows=n.sampleScene=n.sampleSource=null;
 }
 T.runPose=function(...args){pose.captureEye();
  if(single){
   const owner=api.active()&&(T.camera??game.camera)?.isPerspectiveCamera&&p.dt===T.qa().dt&&p.Rt===T.qa().Rt?bridge:null;
   const reset58=!!T.singlePose!==!!owner||T.fresh||poseScene!==T.bound;
   const next58=T.agents?.stage??null;
   if(reset58||cast58!==next58){
    poseScene=T.bound;cast58=next58;pose.clearCast58();
    dropNearSamples();
    T.agents?.cancelPoseTransfers?.();bridge.reset();bridge.state.transitions++;invalidated=true;if(reset58)pose.reset();
   }
   if(renderer.adapter93&&!owner)throw Error("WebGPU pose unavailable");T.singlePose=owner;
  }
  // The scripted pre-roll and the first visible tick can precede one submit.
  // Do not advance AI, emit shots or re-run CPU warm steps here.
  const prime58=single&&T.singlePose&&T.fresh&&cast58&&(args[1]??0)===0;
  const result58=nativePose.apply(this,args);
  if(prime58&&T.agents?.stage===cast58)pose.primeCast58(cast58);
  return result58};
 canvas.parentElement.insertBefore(layer,canvas.nextSibling);
 let W,H,tex=[],depthTex,colorAttachments,depthStencilAttachment;
 const params=new Float32Array(64),zParams=new Float32Array(64);
 const lightVP=zParams.subarray(0,16),m=new T3.Matrix4(),focus=new T3.Vector3(),eye=new T3.Vector3(),up=new T3.Vector3(0,1,0);
 const sunlight=new T3.Matrix4(),ortho=new T3.Matrix4(),sunView=new T3.Matrix4();
 let activeG=null;
 function dropG({tex,depthTex}){for(const t of tex)t.destroy();depthTex?.destroy()}
 const resize=(w,h,w2,h2,slot)=>{
  const max=d.limits.maxTextureDimension2D;
  assert(w>0&&h>0&&Math.max(w,h,w2,h2)<=max,'unsupported viewport');
  if(layer.width!==w2||layer.height!==h2){layer.width=w2;layer.height=h2;invalidated=true}
  if(w===W&&h===H&&activeG===slot)return;
  const same=slot&&activeG?.family===slot.family;
  if(!same){
   if(activeG){for(const s of activeG.family){if(s.g)dropG(s.g);s.g=null}}
   else dropG({tex,depthTex});
   invalidated=true;
  }
  activeG=slot;
  if(slot?.g){
   ({tex,depthTex,colorAttachments,depthStencilAttachment}=slot.g);W=w;H=h;return;
  }
  W=w;H=h;tex=formats.map((format,i)=>target('G'+i,format,w,h,reuseG1&&i===1?X.STORAGE_BINDING:0));depthTex=target('G depth','depth32float',w,h);
  colorAttachments=tex.map(t=>({view:t.createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}));
  depthStencilAttachment={view:depthTex.createView(),depthLoadOp:'clear',depthStoreOp:'store',depthClearValue:0};
  if(slot)slot.g={tex,depthTex,colorAttachments,depthStencilAttachment};
 };
 // Trial only. Keep the completed title's shadow maps AND clip transforms
 // for one adjacent opening tick. No position, color, or history is frozen.
 const trial111=sky110&&options.get('trialHold111')!=='0'&&s11;
 let prevT111,revision111;
 function canHold111(reset,stepSq,facing,fov,groundY,cam){
  const time=game.play?.gameT;
  return !!trial111&&!reset&&E.Q.name==='軽量'&&shadowSize===512&&
   sky81.active&&sky82.active&&info.shadowEpochs[0]===epoch-1&&
   info.shadowEpochs[1]>0&&(info.shadowEpochs[2]>0||stat78.held&&same78(mid.block,extras[1].block))&&
   prevT111===27000&&time>=prevT111&&time-prevT111<=4&&revision111===game.world.s11Revision&&
   stepSq<=9&&facing>=.9999999&&fov<=.01&&cam.position.y-groundY>=1500&&
   zParams[62]>=16&&nearStage.sun.dot(U.uSunDir.value)>=.9999999&&
   T.agents?.count===0&&!T.agents.stage&&!T.agents.actor?.l&&!T.staged;
 }
 // Pair95: keep S0's *actual* depth, clip, texel and view buffer together
 // for one adjacent S1 tick. S1/S2/S3 retain their own update clocks.
 const pair95=(options.get('s0Pair95')??'1')==='1'&&options.getAll('s0Pair95').length<=1&&
  duo85&&s11&&sky81.enabled&&sky82.enabled&&restoreRate&&!game.mobileProbe?
  (info.s0Pair95={held:false,skips:0,ready:false,time:-1,rev:-1}):null;
 // S1 depth has no velocity target. Encode an interior caster rectangle
 // in the otherwise unused vp, only for broad PC High shadow views.
 const hole97=inner97?(info.s1Inner97={draws:0,holds:0,forced:0}):null;
 function inside97(b,build){
  if(build)b[23]=0;
  else if(b[23]!==-97)return true;
  const a=zParams,r=1/a[51],s=1/b[51],sy=-a[6]/a[60],uy=a[5]*r;
  if(!(E.Q.name==='高'&&shadowSize===2048&&r>=2047&&s>=4095&&s<6600&&
       sy>=.20&&sy<.94&&uy>.3&&T.agents?.count===0&&
       !T.agents.stage&&!T.agents.actor?.l&&!T.staged))return false;
  // Bound change of axes for any receiver within 64 km of world origin.
  // Use the two stored matrices (S0 can itself be held by Pair95).
  const err=65536*Math.sqrt(Math.max(
   (a[0]*r-b[0]*s)**2+(a[4]*r-b[4]*s)**2+(a[8]*r-b[8]*s)**2,
   (a[1]*r-b[1]*s)**2+(a[5]*r-b[5]*s)**2+(a[9]*r-b[9]*s)**2));
  // 0.85 is the smallest PCSS half-width in clip space. Include
  // caster envelope, search, bias, PCF and arithmetic padding.
  const pad=err+48+22*b[62]+4,edge=(build ? .76 : .84)*r;
  const x=b[12]*s-a[12]*r,y=b[13]*s-a[13]*r;
  // Avoid the far-depth exit: worldY = uy*dot(up,P)+sy*dot(sun,P).
  // Even at Y=-1200m, require z0 < 1. Below this is a fog approximation.
  const top=(-1200+sy*(1-a[14])/a[60])/uy+b[13]*s-(build?128:0);
  const l=(x-edge+pad)/s,t=(y-edge+pad)/s,h=(x+edge-pad)/s,k=(Math.min(y+edge,top)-pad)/s;
  if(!(l<h&&t<k))return false;
  if(!build)return b[16]>=l&&b[17]>=t&&b[18]<=h&&b[19]<=k;
  b[16]=l;b[17]=t;b[18]=h;b[19]=k;b[23]=-97;
  hole97.draws++;return true;
 }
 function updateCamera(c,reset,shadowDistance,travel70,steady85,groundY,hold111){
  m.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse).toArray(params);
  U.uVP.value.toArray(params,16);(reset?U.uVP:U.uPVP).value.toArray(params,32);
  params.set([c.position.x,c.position.y,c.position.z,c.projectionMatrix.elements[5],W,H,1,U.uFrame.value,0,live39,capacity,epoch],48);
  const displayH=options.get("displayFloor")==="1"?presentationHeightA3(canvas,layer.height,c):layer.height;
  info.presentationHeight=displayH;
  // Cuts use a 2160-line projection reference at every internal resolution.
  const cast59=!!T.agents?.stage;
  const unit=cast59?H/2160:T.floorUnit?H/layer.height*T.floorUnit(layer.height):H/displayH*Math.max(.44,displayH/2160);
  const bands=E.Q.name==='最高'?[1080,420,254,195]:E.Q.name==='極'?[810,340,215,158]:[1400,530,292,225];
  for(let k=0;k<4;k++)params[60+k]=bands[k]*unit;
  const chiefLod=E.Q.lod||1,zoom=Math.min(1,Math.max(.22,Math.tan(c.fov*Math.PI/360)/.344));
  params[58]=chiefLod/zoom;params[56]=38*Math.min(chiefLod,1.8)/zoom;
  syncKits(c.position,params[56]);q.writeBuffer(view,0,params);select101();
  if(scaled){
   const a=E.b,ref=cast59?a.h/2160:T.floorUnit?a.h/layer.height*T.floorUnit(layer.height):a.h/displayH*Math.max(.44,displayH/2160);
   params[52]=a.w;params[53]=a.h;
   for(let k=0;k<4;k++)params[60+k]=bands[k]*ref;
   q.writeBuffer(lodView,0,params);
   params[52]=W;params[53]=H;
   for(let k=0;k<4;k++)params[60+k]=bands[k]*unit;
  }
  // fitCascades: GL radius, quantized world light-space origin, native depth [0,1].
  nearStage.block=zParams;c.getWorldDirection(forward);sunDir.copy(U.uSunDir.value).normalize();
  if(Math.abs(sunDir.y)>.95)up.set(0,0,1);else up.set(0,1,0);
  sunRight.crossVectors(up,sunDir).normalize();sunUp.crossVectors(sunDir,sunRight);
  const fov2=Math.tan(c.fov*Math.PI/360)**2*(1+c.aspect*c.aspect);
  // nearStage.sun is still the previous S0 direction. Reuse the height
  // sampled for lighting. Radius, age and sun invalidations remain live.
  const quiet85=steady85&&!reset&&nearStage.sun.dot(sunDir)>=.99999994;
  let start=shadowDistance*.55,cap85=false;
  const now=U.uTime.value;
  if(use40){
   // All refreshed cascades use these exact axes. Only refresh frames consume masks.
   win40.fill(0);sunRight.toArray(win40,0);sunUp.toArray(win40,4);
  }
  for(const stage of sunStages){
   const i=stage.i;
   if(hold111&&i<3){
    // No queue writes to any held view. S11 checks current CPU frame tags.
    stage.refresh=false;
    if(!i){zParams[55]=params[55];zParams[59]=epoch}
    continue;
   }
   let radius=6300;
   if(i<3){
    const end=Math.min(9000,[3.2,14,70][i]*shadowDistance),z=Math.min(end,.5*(start+end)*(1+fov2));
    if(i===1&&duo85){
     const ready85=quiet85&&z===9000&&sunDir.y>=.3421&&
      T.agents?.count===0&&!T.agents.stage&&!T.agents.actor?.l&&!T.staged&&
      shadowDistance>=900&&c.position.y-groundY>=800&&
      layer.height*2.8<=8*Math.tan(c.fov*Math.PI/360)*shadowDistance;
     duo85.stable=ready85?Math.min(duo85.settle,duo85.stable+1):0;
     cap85=duo85.stable===duo85.settle;
    }
    focus.copy(c.position).addScaledVector(forward,z);
    radius=Math.min(6200,Math.hypot(end-z,end*Math.sqrt(fov2))*1.03);start=.92*end;
   }else focus.set(0,200,0);
   radius=2**(Math.ceil(Math.log2(radius)*6)/6);
   if(!i&&pair95){
    const t=game.play?.gameT,rev=game.world.s11Revision;
    const ready=E.Q.name==='高'&&shadowSize===2048&&radius>=2048&&
     shadowDistance>=750&&c.position.y-groundY>=480&&sunDir.y>=.2&&
     Math.max(1080,layer.height)*2.8<=12*Math.tan(c.fov*Math.PI/360)*shadowDistance&&
     T.agents?.count===0&&!T.agents.stage&&!T.agents.actor?.l&&!T.staged;
    const use=ready&&pair95.ready&&quiet85&&!mask58.changed&&
     (E.frame+1)%2===0&&info.shadowEpochs[0]===epoch-1&&
     radius===stage.radius&&stage.center.distanceToSquared(focus)<=4&&
     now>=stage.when&&now-stage.when<=.085&&t>=pair95.time&&t-pair95.time<=2.1&&rev===pair95.rev;
    pair95.held=false;pair95.time=t;pair95.rev=rev;pair95.ready=ready;
    if(use){
     // Validate the current LOD before deciding. Equal radius means equal dx.
     const old=sky81.active;
     updateSky81(c,shadowDistance);
     if(old===sky81.active){
      pair95.held=true;pair95.skips++;stage.refresh=false;
      // quiet85 expects the previous frame's light direction. Do not
      // advance shadowEpochs[0] or upload a matrix for a map not drawn.
      stage.sun.copy(sunDir);zParams[55]=params[55];zParams[59]=epoch;
      continue;
     }
    }
   }
   const rate=(restoreRate?[1,2,4,20]:[1,1,2,10])[i];
   // Enter only at or immediately before a scheduled S2 tick. A brief
   // steady interval can then end without adding an unearned redraw.
   const due85=(E.frame+i)%rate===0;
   const link85=i===2&&cap85&&(duo85.linked||due85||(E.frame+i+1)%rate===0);
   const tick85=link85&&(mid.refresh||duo85.linked)?mid.refresh:due85;
   stage.refresh=!!(reset||(i<3&&mask58.changed)||stage.radius!==radius||stage.sun.dot(sunDir)<.999998||now<stage.when||
    tick85||(i>0&&i<3&&(now-stage.when>.105||stage.center.distanceToSquared(focus)>(.045*radius)**2||stage.dir.dot(forward)<.99975)));
   if(i===2&&cover78){
    // S1 can advance alone. Never expose an unwritten or stale S2 then.
    const exit85=duo85?.linked&&!link85;
    if(exit85)duo85.exits++;
    stat78.forced=stat78.held&&!stage.refresh&&(exit85||!same78(mid.block,stage.block));
    if(stat78.forced){stage.refresh=true;stat78.restores++}
    // A forced exit can coincide with an S1 draw. After one, require
    // three full S2 periods of stability before pairing again.
    if(exit85&&stat78.forced)duo85.settle=3*rate;
    if(link85&&due85&&!stage.refresh)duo85.deferred++;
   }
   if(fit36&&i===1&&!stage.refresh&&!fit36.covers(c)){
    stage.refresh=true;info.s1Fan.misses++;
   }
   if(i===1&&sky82.enabled)updateSky82(stage,radius);
   if(i===1&&hole97&&!stage.refresh&&stage.block[23]===-97){
    if(!inside97(stage.block,false)){stage.refresh=true;hole97.forced++}
    else hole97.holds++;
   }
   let freeze3=false;
   if(i===3&&stream3){
    const step=stream3.begin(stage,extras[1],sunDir,c,layer.height,(reset&&!travel70)||radius!==stage.radius,game.world.s11Revision||0,now,radius);
    stage.refresh=step.op==='full';
    freeze3=step.op==='tile'&&step.start===0;
   }
   if(!stage.refresh&&!freeze3)continue;
   if(!freeze3){stage.center.copy(focus);stage.dir.copy(forward);stage.sun.copy(sunDir);stage.when=now;stage.radius=radius}
   const side=i===3?stage.size:shadowSize;
   const dx=2*radius/side,offset=i===3?7500:2600+radius,range=offset+radius+900;
   const x=Math.round(focus.dot(sunRight)/dx)*dx,y=Math.round(focus.dot(sunUp)/dx)*dx,z=focus.dot(sunDir)+offset;
   if(use40&&i<3){
    const o=8+4*i;
    win40[o]=x;win40[o+1]=y;
    win40[o+2]=Math.abs(x)<65536&&Math.abs(y)<65536&&radius>.1&&radius<8192?radius:-1;
    win40[o+3]=epoch;
   }
   sunView.set(sunRight.x,sunRight.y,sunRight.z,-x,sunUp.x,sunUp.y,sunUp.z,-y,sunDir.x,sunDir.y,sunDir.z,-z,0,0,0,1);
   ortho.set(1/radius,0,0,0, 0,1/radius,0,0, 0,0,-1/range,0, 0,0,0,1);
   const block=freeze3?stream3.block:stage.block;block.set(params);sunlight.multiplyMatrices(ortho,sunView).toArray(block);
   // This shadow-only block has no motion target. Keep prior[2].w for s1Fan.
   if(i===1&&dist37>=0){block[40]=36;block[41]=-3601;block[42]=dist37;}
   block.set([1/radius,side,side,-1],51);block[56]=i?1:0;block[57]=shadowBlocks;
   block.set([1/range,E.Q.taps,dx,i],60);
   if(i===0&&sky81.enabled)updateSky81(c,shadowDistance);
   if(i===0&&cone66)cone66(c,sunDir,radius,dx,block);
   if(fit36&&i===1)fit36.fit(c,sunDir,radius,dx,block);
   if(i===1&&hole97)inside97(block,true);
   if(freeze3){stream3.freeze(epoch);continue}
   if(i===2&&cover78){
    // Publish the actual S2 uniform for lighting and S3. Only skip its
    // list and depth if every finite clip coefficient matches S1.
    stat78.held=(reset||link85)&&mid.refresh&&same78(mid.block,block);
    if(duo85){
     duo85.linked=link85&&stat78.held;
     if(duo85.linked){duo85.paired++;duo85.settle=3;duo85.stable=3}
    }
    if(stat78.held){
     stage.refresh=false;stat78.skips++;
     if(use40)win40.fill(0,16,20);
    }
   }
   if(i===2&&active56&&stage.refresh)active56.update(stage);
   q.writeBuffer(stage.view,0,block);
   if(stage.refresh)info.shadowEpochs[i]=epoch;
   info.shadowRadii[i]=radius;
  }
  if(plan49)win40[3]=plan49.arm(win40,sunStages,epoch,reset);
  if(use40&&!pair42)q.writeBuffer(coarse40,0,win40);
  mid.r0=nearStage.radius;info.s1Radius=mid.radius;info.s1Epoch=mid.block[59];
 }
// Build from the L5 palette, joints, weapons and banner. No L4 stream is read.
function outline31(g,samurai,lean=false){
 const A=g.attributes,keys=['position','normal','color','bn','a0','uv'],V=Object.fromEntries(keys.map(k=>[k,[]])),I=[];
 function point(src,pos,n,b){
  const i=V.position.length/3;
  for(const k of keys){
   const a=A[k],m=a.itemSize;
   V[k].push(...(k==='position'&&pos||k==='normal'&&n||k==='bn'&&b||a.array.subarray(src*m,(src+1)*m)));
  }
  return i;
 }
 function shape(src,n,rings){
  let prev;
  for(const [x,y,z,w,d,b,u=0] of rings){
   const row=[];
   for(let j=0;j<(w?n:1);j++){
    const a=j*2*Math.PI/n,c=Math.cos(a),s=Math.sin(a),l=Math.hypot(1,u);
    row.push(point(src,[x+c*w,y,z+s*d],w?[c/l,u/l,s/l]:[0,prev?1:-1,0],Array.isArray(b)?b:[b,b,0]))
   }
   if(prev)for(let j=0;j<n;j++){
    const k=(j+1)%n,a=prev[j%prev.length],b=prev[k%prev.length],c=row[j%row.length],d=row[k%row.length];
    if(a!==b)I.push(a,c,b);if(c!==d)I.push(c,d,b);
   }
   prev=row
  }
 }
 for(const sign of [-1,1]){
  const x=sign*.098,l=sign>0?9:12,h=sign>0?3:6,a=sign*.202;
  shape(0,lean?3:4,[[x,.045,.047,.054,.067,l+1],[x,.474,.014,.087,.094,[l,l+1,.25]],[x,.855,0,.108,.122,l]]);
  shape(0,lean?3:4,[[x,.003,.065,.059,.146,l+2],[x,.067,.037,.051,.08,l+2,.55],[x,.105,0,0,0,l+2]]);
  shape(9,4,[[a,lean?.708:.782,0,lean?.032:.038,.043,h+1],[a,1.05,.01,.06,.063,[h,h+1,.45]],...lean?[]:[[a,1.103,0,.08,.082,h]],[a,1.33,0,.089,.094,h],[a,1.383,0,0,0,h]]);
  if(!lean)shape(45,5,[[a-sign*.015,.687,.01,0,0,h+2],[a,.74,.012,.042,.045,h+2],[a,.81,0,.031,.03,h+2]]);
 }
 shape(32,6,[[0,.696,0,.24,.174,0],[0,.944,0,.17,.13,0],...lean?[]:[[0,.977,0,.197,.147,[0,1,.45]]],[0,1.314,0,.212,.151,1],[0,1.392,0,.082,.078,1,.75]]);
 shape(45,5,[[0,1.35,0,.076,.077,2],...lean?[]:[[0,1.49,.012,.095,.093,2]],[0,1.635,0,.099,.102,2]]);
 shape(54,lean?6:7,[[0,1.56,0,0,0,2],[0,1.593,0,samurai?.19:.232,samurai?.184:.23,2],[0,1.68,0,.132,.123,2,.8],[0,samurai?1.88:1.735,0,0,0,2]]);
 const old=new Map(),ix=g.index.array;
 for(let j=0;j<ix.length;j+=3){
  const v=ix[j];if(A.bn.getX(v)<15&&A.a0.getY(v)<.5)continue;
  for(const id of ix.subarray(j,j+3)){if(!old.has(id))old.set(id,point(id));I.push(old.get(id))}
 }
 const attributes={};for(const k of keys)attributes[k]=new A[k].constructor(new Float32Array(V[k]),A[k].itemSize);
 return {attributes,index:new g.index.constructor(new Uint16Array(I),1)};
}
async function createOutline31(mode){
 const duo=mode==='duo',N=duo?3:2;
 const base=[],draw=[],geom=[],stats=[];let cursor31=0;
 for(let s=0;s<4;s++){
  const t=types[s],slot=8*s+5,src=p.F[p.C0[t]]?.m?.geometry;
  if(!src||src.index?.count!==3*(s===2?108:96))throw Error('Unsupported L5');
  base.push(groups[s][2]+5*groups[s][3],groups[s][3],cursor31,slot);
  for(let l=0;l<N;l++){
   let g=mainModels[slot],count=src.index.count;
   if(l){
    const shape=outline31(src,t===5,duo&&l===1);
    const ib=buffer('outline index',new Uint32Array(shape.index.array),B.INDEX);
    g=[streamV(shape,'outline vertex'),ib,fmtIB(ib)];count=shape.index.count;
    stats.push([s,l,count/3,g[0].size+ib.size]);
   }
   draw.push(count,0,0,0,0);
   geom.push([g,cursor31*4,groups[s][3]*4]);cursor31+=groups[s][3];
  }
 }
 const pool=buffer('outline IDs',cursor31*4,B.VERTEX|B.STORAGE);
 const args=buffer('outline commands',new Uint32Array(draw),B.INDIRECT|B.STORAGE);
 const prior=buffer('outline history',p.Rt*4,B.STORAGE);
 const shader=`
struct View31 { a:mat4x4f,b:mat4x4f,c:mat4x4f,eye:vec4f,screen:vec4f,grid:vec4f,r:vec4f }
@group(0) @binding(0) var<uniform> f:View31;
@group(0) @binding(1) var<storage,read> cm:array<u32>;
@group(0) @binding(2) var<storage,read> source:array<u32>;
@group(0) @binding(3) var<storage,read> res:array<f32>;
@group(0) @binding(4) var<storage,read_write> out31:array<u32>;
@group(0) @binding(5) var<storage,read_write> args31:array<u32>;
@group(0) @binding(6) var<storage,read_write> history31:array<u32>;
var<workgroup> masks:array<atomic<u32>,12>;
const N=${N}u;
@compute @workgroup_size(128)
fn split31(@builtin(workgroup_id) wg:vec3u,@builtin(local_invocation_index) x:u32){
 let s=wg.x;let span=array<vec4u,4>(${[0,1,2,3].map(i=>'vec4u('+base.slice(i*4,i*4+4).map(v=>v+'u').join()+')').join()})[s];
 let n=cm[span.w*5u+1u];
 let w=x>>5u;let bit=1u<<(x&31u);let epoch=u32(f.grid.w);
 var counts=vec3u(0u);
 for(var start=0u;start<n;start+=128u){
  if(x<12u){atomicStore(&masks[x],0u);}
  workgroupBarrier();
  let i=start+x;var val=0u;var bin=0u;
  if(i<n){
   val=source[span.x+i];let id=val&0xffffffu;
   let size=res[id*28u+26u]*2160./f.screen.y;
   let prev=history31[id];let old=select(0u,prev&3u,(prev>>2u)+1u==epoch);
   if(size>=150.*select(1.,.88,old==N-1u)){bin=N-1u;}
   else if(N==3u&&size>=120.*select(1.,.88,old>0u)){bin=1u;}
   history31[id]=(epoch<<2u)|bin;
   atomicOr(&masks[bin*4u+w],bit);
  }
  workgroupBarrier();
  if(i<n){
   var rank=counts[bin]+countOneBits(atomicLoad(&masks[bin*4u+w])&(bit-1u));
   for(var k=0u;k<w;k++){rank+=countOneBits(atomicLoad(&masks[bin*4u+k]));}
   out31[span.z+bin*span.y+rank]=val;
  }
  for(var j=0u;j<N;j++){
   for(var k=0u;k<4u;k++){counts[j]+=countOneBits(atomicLoad(&masks[j*4u+k]));}
  }
  workgroupBarrier();
 }
 if(x<N){args31[5u*(s*N+x)+1u]=counts[x];}
}`;
 const pipe=await d.createComputePipelineAsync({layout:'auto',compute:{module:d.createShaderModule({code:shader}),entryPoint:'split31'}});
 let last,bg;
 return {pool,args,stats,extra:4*(N-1),bytes:pool.size+prior.size+args.size+stats.reduce((v,r)=>v+r[3],0),
 encode(e,v){
  if(last!==v){bg=bind(pipe.getBindGroupLayout(0),[v,cmd,ids,resident,pool,args,prior]);last=v}
  const pass=e.beginComputePass({label:'outline31 main L5'});pass.setPipeline(pipe);pass.setBindGroup(0,bg);pass.dispatchWorkgroups(4);pass.end();
 },
 record(pass,s){
  for(let j=s*N;j<(s+1)*N;j++){
   const [g,start,len]=geom[j];pass.setVertexBuffer(0,g[0]);pass.setVertexBuffer(1,pool,start,len);
   pass.setIndexBuffer(g[1],g[2]);pass.drawIndexedIndirect(args,j*20);
  }
 }};
}
 const mode31=options.get('outline31');
 const available31=options.get('compute')==='1'&&
  (mode31==='single'||mode31==='duo')&&[0,1,2,5].every(t=>p.C0?.[t]!=null)
  ?await createOutline31(mode31):null;
 const use31=()=>E.Q.name==='高'||E.Q.name==='最高';
 let stage31=use31()?available31:null;
 if(available31)info.outline31={mode:mode31,active:!!stage31,stats:available31.stats,extra:available31.extra,bytes:available31.bytes};
 function classify(enc,bg,name,shadowJob=false,level=0){
  const queue=plan49?.sparse&&win40[3]!==0;
  const sparse=shadowJob&&queue;
  const merge56=level===2&&active56&&!active56.split&&extras[1].static56;
  // Dropped tiles must have zero counts before the ordinary stable prefix.
  if(sparse)enc.clearBuffer(temp);
  const pass=enc.beginComputePass({label:name});pass.setBindGroup(0,bg);
  for(let i=0;i<3;i++){
   pass.setPipeline(merge56&&i>0?active56.cp[i-1]:shadowJob?shadowCP[i]:cp[i]);
   if(sparse&&i!==1)pass.dispatchWorkgroupsIndirect(cmd,plan49.offset+12*level);
   else if(i===1)pass.dispatchWorkgroups(merge56?7:dense39?types.length+(queue&&!shadowJob?3:0):1);
   else pass.dispatchWorkgroups(shadowJob?shadowBlocks:live39);
  }
  pass.end();
 }
 // CPU94. Bundles record immutable command parameters, never the per-frame
 // contents of instance IDs, uniforms, poses or indexed indirect arguments.
 const reuseTroops94=options.get('compute')==='1'&&options.get('troopBundles')==='1'&&typeof d.createRenderBundleEncoder==='function';
 const troopBundles94=[];
 const bundleStats94=info.troopBundles={enabled:reuseTroops94,created:0,executes:0,replayedDraws:0,recordedDraws:0,skinChanges:0};
 let troopSkin94;
 function troops(pass,shadow,mid=extras[0]){
  // Keep counters current on cached frames after a close-up ends.
  if(!shadow){info.speakerCoat=info.coatTriangles=0;info.fur61=false;}
  // Speaking selects a different pipeline and writes live expression weights each frame.
  if(!reuseTroops94||(!shadow&&(close58||T.U.uLineFace?.value.x>=0||maneLead||horse101))||typeof pass.executeBundles!=='function')return recordTroops94(pass,shadow,mid);
  // sync() may have destroyed the old unit buffer and installed a new bind group.
  if(troopSkin94!==skin.bind){
   if(troopSkin94)bundleStats94.skinChanges++;
   troopBundles94.length=0;troopSkin94=skin.bind;
  }
  const slot=shadow===2?mid.i+1:shadow?1:0;
  const group=shadow===2?mid.bg:shadow?zbg:vbg;
  const indirect=shadow===2?mid.cmd:shadow?zCmd:cmd;
  const fixed56=slot===3&&!!mid.static56;
  let item=troopBundles94[slot];
  if(!item||item.group!==group||item.indirect!==indirect||item.fixed56!==fixed56){
   const builder=d.createRenderBundleEncoder({label:'troop commands '+slot,
     colorFormats:shadow?[]:formats,depthStencilFormat:'depth32float',sampleCount:1});
   recordTroops94(builder,shadow,mid);
   const draws=shadow?types.length*3+chiefs.length-(fixed56?active56.saved:0):68+chiefs.length*2+(stage31?.extra??0);
   item=troopBundles94[slot]={group,indirect,draws,fixed56,list:[builder.finish()]};
   bundleStats94.created++;bundleStats94.recordedDraws+=draws;
  }
  // executeBundles clears all pass bindings. restDraw, or S11 on S2,
  // establishes its own pipeline, bind groups, vertex and index buffers.
  pass.executeBundles(item.list);
  bundleStats94.executes++;bundleStats94.replayedDraws+=item.draws;
 }
 function recordTroops94(pass,shadow,mid=extras[0]){
  const fixed56=shadow===2&&mid.i===2&&mid.static56;
  if(fixed56)active56.draw(pass,mid,zIds);
  const shapes=shadow===true&&sky81.active?s2Shapes51:shadow===2&&s2Shapes51&&
    (mid.i===2||(mid.i===1&&sky82.active))?s2Shapes51:shadow?geometry:mainModels;
  const plain=!shadow&&plain48&&mixed48()?plain48:null,main48=plain||pipeline;
  pass.setPipeline(shadow?zPipe:main48);pass.setBindGroup(0,shadow===2?mid.bg:shadow?zbg:vbg);pass.setBindGroup(1,skin.bind);
  if(!shadow&&!plain&&joint48?.group)pass.setBindGroup(2,joint48.group);
  const coat61=shadow?null:prepareCoat61();
  for(let i=fixed56?32:0;i<slots;i++){
   if(i>=56&&((i%8)<3||(i%8)>5)&&i!==56&&i!==64&&i!==72)continue;
   const span=groups[i>>3];
   if(!shadow&&stage31&&i<32&&(i&7)===5){stage31.record(pass,i>>3);continue}
   if(i===36&&!shadow&&mountR1){
    pass.setVertexBuffer(0,mountR1[0]);pass.setVertexBuffer(1,ids,(span[2]+4*span[3])*4,span[3]*4);
    pass.setIndexBuffer(mountR1[1],mountR1[2]);pass.drawIndexedIndirect(cmd,36*20);continue;
   }
   if(shadow&&((i%8)<3||(i%8)>5))continue;
   const at136=shadow&&packed136?span[2]/8*3+((i&7)-3)*span[3]:
    span[2]+((i&7)-(shadow===2?3:0))*span[3];
   pass.setVertexBuffer(0,shapes[i][0]);pass.setVertexBuffer(1,shadow?zIds:ids,at136*4,span[3]*4);
   // A replacement S2 mesh owns its indices. Welded indices address only the original vertex buffer.
   const seam=shadow&&shapes[i]===geometry[i]&&shade43?.[i];
   if(seam)pass.setIndexBuffer(seam[0],seam[1]);
   else pass.setIndexBuffer(shapes[i][1],shapes[i][2]);
   // 7 * 8 is the sole high-detail leader body bucket. Never change kit or shadow draws.
   if(i===56&&coat61?.restore){
    info.fur61=true;
    pass.setPipeline(horsePipe61);pass.setBindGroup(2,horseID61);
    pass.drawIndexedIndirect(cmd,i*20);
    pass.setPipeline(main48);if(!plain&&joint48?.group)pass.setBindGroup(2,joint48.group);
   }else pass.drawIndexedIndirect(shadow===2?mid.cmd:shadow?zCmd:cmd,i*20);
  }
  const kitCmd=shadow===2?mid.cmd:shadow?zCmd:cmd;
  for(let i=0;i<chiefs.length;i++){
   const base=chiefWords+i*10,low=kitDraw[i];
   pass.setVertexBuffer(0,low[0]);pass.setVertexBuffer(1,kitInstances,i*8,4);
   pass.setIndexBuffer(low[1],low.indexFormat);pass.drawIndexedIndirect(kitCmd,base*4);
   if(!shadow){
    const hi=kitHigh[i]||low,face=T.U.uLineFace?.value;
    const speaking=hi[3]&&face?.x===chiefs[i].i;
    const mask58=!!hi[3]&&close58?.lead===chiefs[i];
    if(mask58){info.stageSkinMask58=true;if(!speaking)pass.setPipeline(silent58);}
    if(speaking){
     face.toArray(expressionData);T.U.uOfficerMood.value.toArray(expressionData,4);
     // Keep the speaking mesh animated, even when the stage key light follows
     // another officer. Only the lead may contribute a diffusion mask.
     if(T.agents?.stage&&!mask58)expressionData[0]=-1;
     q.writeBuffer(expression,0,expressionData);
     pass.setPipeline(speakPipe);pass.setVertexBuffer(2,hi[3]);pass.setVertexBuffer(3,expression);
    }
    pass.setVertexBuffer(0,hi[0]);pass.setVertexBuffer(1,kitInstances,i*8+4,4);
    pass.setIndexBuffer(hi[1],hi.indexFormat);pass.drawIndexedIndirect(kitCmd,(base+5)*4);if(speaking||mask58)pass.setPipeline(main48);
   }
  }
  if(!shadow)drawCoat(pass,coat61);
 }
 const profileRows=[];let profileN=0,profileGoal=0;
 // Optional resolve-only timestamps inside lightTemporalPresent. No extra pass.
 // Camera motion can restart temporal histories without moving the world-fixed S3.
 // Keep the existing solar/receiver error bound and unpublished back-map protocol.
 const opt70=!!stream3&&(options.get('s3Travel70')??'1')==='1';
 const prevDir70=new T3.Vector3(),camDir70=new T3.Vector3();
 let lastFov70=NaN;
 // S3 only. Confirm two consecutive airborne translations before allowing
 // the existing world-space error controller to decide on a fast glide.
 const air100=opt70&&desktopKit73()&&!game.mobileProbe&&
  (options.get('s3Air100')??'1')==='1'&&options.getAll('s3Air100').length<=1;
 let ax100=0,ay100=0,az100=0,len100=0;
 function glide100(cam,prev,d2,facing,fov,blocked){
  if(blocked||E.Q.name!=='高'||shadowSize!==2048||!(cam.y>=940&&prev.y>=940&&
    d2>256&&d2<=384*384&&facing>=.999&&fov<=.35&&T.agents?.count===0)||
    T.agents.stage||T.agents.actor?.l||T.staged){len100=0;return false}
  const x=cam.x-prev.x,y=cam.y-prev.y,z=cam.z-prev.z;
  const ok=d2>4096&&len100>0&&d2<=4*len100&&len100<=4*d2&&
   x*ax100+y*ay100+z*az100>=.98*Math.sqrt(len100*d2);
  ax100=x;ay100=y;az100=z;len100=d2;
  return ok;
 }
 const meter3=options.get('s3Meter')==='1';
 const aaMeter=options.get('aaClock')==='1';
 // Diagnostic only. 0..18 belong to the original meters. 32..95 are per-pass pairs.
 const clock49=timing&&['1','out'].includes(options.get('lightClock49'))?options.get('lightClock49'):null;
 const measure78=!!(clock49&&meter3&&options.has('s2Cover78'));
 const row49=clock49?96:32,stride49=row49*8;
 const query=timing?d.createQuerySet({type:'timestamp',count:clock49?96:joint48?19:meter3?13:aaMeter?11:9}):null;
 const times=timing?d.createBuffer({size:256*stride49,usage:B.QUERY_RESOLVE|B.COPY_SRC}):null;
 const stamp=(enc,k)=>{if(profileN<profileGoal&&query){const pin=enc.beginComputePass({timestampWrites:{querySet:query,beginningOfPassWriteIndex:k}});pin.end()}};
 function lightSample49(enc){
  const data={mode:clock49,seen:0,dropped:0,pairs:[]};
  let next=32;
  function measure(desc){
   const label=desc.label||'(unnamed)';
   data.seen++;
   if(clock49==='out'&&label!=='951 output')return desc;
   const t=desc.timestampWrites;
   if(t){
    // aaClock owns 9/10. Do not stamp this pass twice.
    if(t.querySet===query&&t.beginningOfPassWriteIndex===9&&t.endOfPassWriteIndex===10)data.pairs.push([label,9]);
    else data.dropped++;
    return desc;
   }
   if(next+2>row49){data.dropped++;return desc}
   const a=next;next+=2;data.pairs.push([label,a]);
   return {...desc,timestampWrites:{querySet:query,beginningOfPassWriteIndex:a,endOfPassWriteIndex:a+1}};
  }
  return {data,get count(){return next},encoder:{
   beginRenderPass:desc=>enc.beginRenderPass(measure(desc)),
   beginComputePass:desc=>enc.beginComputePass(measure(desc))
  }};
 }
 function decodeLight49(data,t,k){
  const start=t[k+6],stop=t[k+7];
  let valid=stop>=start&&data.dropped===0,prev=start,sum=0n,outputs=0;
  data.passes=data.pairs.map(([label,j])=>{
   const a=t[k+j],b=t[k+j+1];
   if(a<start||b<a||b>stop||a<prev)valid=false;
   if(label==='951 output')outputs++;
   prev=b;sum+=b-a;
   return [label,Number(b-a)*1e-6,Number(a-start)*1e-6];
  });
  delete data.pairs;
  data.valid=valid&&outputs===1;
  data.outerMs=Number(stop-start)*1e-6;
  data.otherMs=data.valid?Number(stop-start-sum)*1e-6:null;
 }
 const hide=()=>{if(shown){prefetch71?.cancel();drs?.discard();shown=false;E.s33ReturnGL=true;showLayer(false);canvas.style.opacity=wasOpacity;E.fresh=1;invalidated=true}};
 let last=new T3.Matrix4(),previous=new T3.Vector3(),lastType=null,lastFresh=0;
 const castStats59=info.cuts59={frames:0,enters:0,exits:0,staged:false,poseOwner:false,lastEpoch:0};
 // Arm only on a winning seek. First draw resolves syncKits before playback;
 // discard its elapsed delta once. Bounded even if direct rendering drops out.
 let seek312=0;
 const api={info,layer,bridge,
  arm312(){seek312=local310&&prefetch71&&enabled&&!failed&&E.Q.name==='高'&&E.view===0?6:0},
  hold312(){
   if(!enabled||failed||E.Q.name!=='高'||E.view!==0)seek312=0;
   if(!seek312)return false;
   seek312--;return true
  },
  waiting139(){return prefetch71?.waiting139()},
  openingSlice103(){prefetch71?.pump()},
  dialogue105(id){
   if(!p.dialogue105(id))return false;
   prefetch71?.acknowledged105(id);
   return true
  },
  restore(){if(T.restoreGL)T.restoreGL();bridge.reset()},
  active(){
   const ok=enabled&&T.hero&&T.hMid&&E.view===0&&['軽量','高','最高','極'].includes(E.Q.name);
   if(!ok)hide();return ok;
  },
  enable(v){enabled=!!v&&!info.error;if(!enabled)hide();else invalidated=true},
  frame(cam,a,dt,still,shadowDistance){
   try{
    if(!cam.reversedDepth||!cam.isPerspectiveCamera||p.dt!==T.qa().dt||p.Rt!==T.qa().Rt){hide();return false}
    if(!qaCSM&&shadowSize!==E.Q.shadow)resizeCSM(E.Q.shadow);
    const probeStart=game.mobileProbe?.begin(d);
    assert(!encoding,"unsubmitted frame overlap");encoding=true;const now=performance.now(),w2=canvas.width,h2=canvas.height;
    const requested=Number(options.get('directHeight'));
    const stepSq70=previous.distanceToSquared(cam.position);
    const facing70=prevDir70.setFromMatrixColumn(last,2).dot(camDir70.setFromMatrixColumn(cam.matrixWorld,2));
    const cut=stepSq70>64||facing70<.90;
    const stageCut58=mask58.sync(),layout70=s11?.layoutChanged();
    const other70=!!(layout70||stageCut58||invalidated||E.fresh||scene!==T.bound||T.freshId!==lastFresh||lastType!==E.Q.name);
    const discontinuity=other70||cut;
    close58=stage58(cam);
    const speaker=drs&&!!(T.agents?.stage?close58:T.agents?.actor?.l),playing=drs&&dt>0&&!still&&!speaker&&game.play?.playing!==false;
    if(drs&&(discontinuity||!playing))drs.discard();
    const slot=drs?.choose(a,E.Q.name,w2,h2,discontinuity||!playing);
    const h=slot?.h??(requested>=180?Math.min(h2,Math.round(requested)):a.h);
    const w=slot?.w??(requested>=180?Math.round(h*w2/h2):a.w);
    scaled=!!slot&&(h!==a.h||w!==a.w);
    resize(w,h,w2,h2,slot);
    if(a.w!==w||a.h!==h)E.setCam(cam,w,h,true);
    // Keep world-space simulation, fallen selection and downstream UI on their original basis.
    if(scaled)U.uRes.value.set(a.w,a.h);
    const reset=!!(invalidated||discontinuity);
    // Translation only. Keep explicit jumps, turns, actor cuts, resource changes
    // and all near cascades on the original path, including their epoch changes.
    const fov70=Math.abs(lastFov70-cam.fov);lastFov70=cam.fov;
    const allow70=cut&&!other70&&!invalidated&&stepSq70<=4096&&facing70>=.995&&fov70<=1&&
     !T.agents?.stage&&!T.agents?.actor?.l&&!T.staged;
    const glide=air100&&glide100(cam.position,previous,stepSq70,facing70,fov70,other70||invalidated);
    const travel70=opt70&&(allow70||glide);
    const resource70=invalidated,freshEngine70=!!E.fresh,sceneChanged70=scene!==T.bound,poseChanged70=T.freshId!==lastFresh,qualityChanged70=lastType!==E.Q.name;
    if(slot&&slot.family.length>1&&!slot.family.ready){
     // Allocate once at first use of a new input/history preset, never at a scale change.
     lodView??=buffer('fixed LOD projection',256,B.UNIFORM);
     lodBind??=bind(cl,[lodView,pose.buffer,ranges,resident,temp,totals,cmd,ids,pose.previous,...(use40?[coarse40]:[])]);
     params[54]=1;
     for(const item of slot.family){
      if(item===slot)continue;
      resize(item.w,item.h,w2,h2,item);
      light.prepare({slot:item,width:item.w,height:item.h,outputW:w2,outputH:h2,tex,depthTex,shadowTex,lightVP,params},reuseG1);
     }
     resize(w,h,w2,h2,slot);
     slot.family.ready=true;
    }
    if(reset){epoch+=2;info.resets=(info.resets||0)+1}
    if(!shown||scene!==T.bound)pose.reset();
    last.copy(cam.matrixWorld);previous.copy(cam.position);lastType=E.Q.name;lastFresh=T.freshId;scene=T.bound;epoch++;if(epoch>=16777184){epoch=1;throw Error("direct epoch rollover: reload")};
    const groundY=game.heightAt(cam.position.x,cam.position.z);
    const hold111=!!probeStart&&canHold111(reset,stepSq70,facing70,fov70,groundY,cam);
    if(probeStart){info.hold111=hold111;game.mobileProbe.shadow111(hold111)}
    if(trial111){prevT111=game.play?.gameT;revision111=game.world.s11Revision}
    updateCamera(cam,reset,shadowDistance,travel70,!!duo85&&stepSq70<=.25&&facing70>=.99999995&&fov70<=.05,groundY,hold111);
    if(hint41)hint41.upload(q,totals,params,reset||!!T.agents?.stage||!!T.staged);
    if(pair42){
     // A cut keeps full main selection. Each refreshed sun window uses only the new geometry.
     if(info.mainGate.fallback&&info.mainGate.fallback!=='reset')win40.fill(0);
     q.writeBuffer(coarse40,0,win40);
    }
    if(plan49)info.csm49.mask=win40[3];
    skin.sync(T,cam.position,reset,E.Q.hada>=17);ground.update(cam);
    const enc=d.createCommandEncoder({label:'951 direct frame '+epoch});
    drs?.begin(enc,reset,playing);stamp(enc,0);if(T.singlePose)bridge.encode(enc);pose.compute(enc,epoch);stamp(enc,1);
    green.encode(enc,{cam,params,zParams,shadowSize,epoch,reset,dt,still,outputW:w2,outputH:h2});stamp(enc,2);
    const uploaded=performance.now();
    classify(enc,scaled?lodBind:cb,'951 current view stable compact');
    if(available31&&use31()!==!!stage31){
     stage31=stage31?null:available31;info.outline31.active=!!stage31;
     // Main L5 command buffer changes along with the pass that populates it.
     troopBundles94[0]=null;
    }
    if(stage31)stage31.encode(enc,scaled?lodView:view);
    stamp(enc,3);
    info.fallen=[];
    if(hold111||pair95?.held){
     stamp(enc,4);green.shadow(null);
    }else{
     classify(enc,zcb,'951 light list',true);stamp(enc,4);
     const sun=enc.beginRenderPass({label:'951 shade depth',colorAttachments:[],depthStencilAttachment:zAttachment});
     ground.shadow(sun,zView,zParams);troops(sun,true);restDraw(sun,cam,0);green.shadow(sun);drawFence149(sun,zParams,0,zView);sun.end();
    }
    stamp(enc,5);
    // S1..S3 reuse scratch IDs sequentially after each shadow draw consumes them.
    for(const stage of extras){
     if(measure78&&stage.i===2)stamp(enc,13);
     if(meter3&&stage.i===3)stamp(enc,11);
     if(!stage.refresh){
      if(stage.i===3){if(meter3)stamp(enc,12);stream3?.render(enc,stage,ground,s11)}
      continue
     }
     if(stage.i!==3)classify(enc,stage.compute,'S'+stage.i+' troops',true,stage.i);s11?.encodeMid(enc,stage.i+1);
     if(meter3&&stage.i===3)stamp(enc,12);
     const far=enc.beginRenderPass({label:'S'+stage.i+' shadow',colorAttachments:[],depthStencilAttachment:stage.depth});
     ground.shadow(far,stage.view,stage.block);if(stage.i!==3)troops(far,2,stage);if(stage.i===1)restDraw(far,cam,1);s11?.drawMid(far,stage.i+1);if(stage.i===1)drawFence149(far,stage.block,1,stage.view);far.end();
    }
    stamp(enc,8);drs?.stamp(enc,1);
    joint48?.encode(enc,query&&profileN<profileGoal?{querySet:query,beginningOfPassWriteIndex:17,endOfPassWriteIndex:18}:undefined);
    // Resolve lifetime and parity before the G pass, including output-only resizes.
    const prepared=reuseG1?light.prepare({slot,width:w,height:h,outputW:w2,outputH:h2,tex,depthTex,shadowTex,lightVP,params},true):null;
    if(prepared)colorAttachments[1].view=prepared.normalView;
    ground.prepareField(enc);
    const gb=enc.beginRenderPass({label:'951 G buffer',colorAttachments,depthStencilAttachment});
    ground.draw(gb,w,h,w2,h2,a,cam.position);troops(gb,false);restDraw(gb,cam,-1);green.draw(gb);drawFence149(gb,params);gb.end();stamp(enc,6);
    const aaStamp=aaMeter&&query&&profileN<profileGoal?{querySet:query,beginningOfPassWriteIndex:9,endOfPassWriteIndex:10}:undefined;
    const sample49=clock49&&profileN<profileGoal?lightSample49(enc):null;
    const shade=light.encode(sample49?.encoder??enc,{aaMeter,aaStamp,slot,width:w,height:h,outputW:w2,outputH:h2,tex,depthTex,shadowTex,lightVP,params,frame:E.frame,reset,cam,groundY,dt:Math.max(0,dt??1/60),still:!!still,stage58:info.stageSkinMask58?close58:null},prepared);
    stamp(enc,7);drs?.stamp(enc,2);
    if(window.__cloudOnly&&window.__traceA3)window.__traceA3({epoch,enc,cmd,zCmd,params,zParams,shade,reset,act:T.U.uAct.value,frame:E.frame});
    if(query&&profileN<profileGoal)enc.resolveQuerySet(query,0,sample49?.count??(joint48?19:meter3?13:aaMeter?11:mid?9:8),times,profileN*stride49);
    const probeFinish=probeStart?.(enc,ctx,layer);
    q.submit([enc.finish()]);if(close113){close113();close113=null}probeFinish?.();drs?.submitted();encoding=false;skin.commit();if(T.singlePose)bridge.commit(epoch);green.commit();
    if(seek312>1)seek312=1; // first post-seek submission includes syncKits
    prefetch71?.pump();
    const end=performance.now();
    if(!shown){shown=true;canvas.style.opacity='0';showLayer(true)}
    const staged59=!!T.agents?.stage||!!T.staged;
    if(staged59!==castStats59.staged){
     if(staged59)castStats59.enters++;else castStats59.exits++;
     castStats59.staged=staged59;
    }
    if(staged59){castStats59.frames++;castStats59.lastEpoch=epoch}
    castStats59.poseOwner=T.singlePose===bridge;
    invalidated=false;
    Object.assign(info,{frames:info.frames+1,epoch,dim:[w,h,w2,h2],reset,pose:pose.stats,ground:ground.stats,light:shade,uploadMs:uploaded-now,submitMs:end-now,cmdCount:66+(stage31?.extra??0)+chiefs.length*2+types.length*3+chiefs.length+(s11?23:0)+extras.filter(v=>v.refresh&&v.i!==3).length*(types.length*3+chiefs.length)+extras.filter(v=>v.refresh).length*(s11?8:0)});
    if(hold111||pair95?.held)info.cmdCount-=types.length*3+chiefs.length+8;
    if(extras[1].refresh&&extras[1].static56)info.cmdCount-=active56.saved;
    if(profileN<profileGoal){profileRows.push({epoch,frame:E.frame,uploadMs:uploaded-now,submitMs:end-now,poseBytes:pose.stats.writeBytes});
     if(options.has('s1Sky82'))profileRows[profileN].sky82={...sky82,sky0:sky81.active,D:shadowDistance,dx:mid.block[62],
      mask:sunStages.reduce((m,s)=>m|(+!!s.refresh<<s.i),0)};
     if(pair95)profileRows[profileN].pair95={...pair95,epoch0:info.shadowEpochs[0],s1:mid.refresh};
     if(options.has('s0Sky81'))profileRows[profileN].sky81={...sky81,D:shadowDistance,dx:zParams[62],near:T.agents?.count};
     if(measure78)profileRows[profileN].cover78={...stat78,same:same78(mid.block,extras[1].block),
      mask:sunStages.reduce((m,s)=>m|(+!!s.refresh<<s.i),0),distance:shadowDistance,r1:mid.radius,r2:extras[1].radius};
     if(sample49)profileRows[profileN].light49={...sample49.data,dimensions:[w,h,...shade.historySize,w2,h2],early:shade.early,
      reset:shade.fresh||shade.motion.lensReset,blur:shade.motion.taps,dof:shade.lens.taps,arrows:shade.arrows.instances,
      sparks:shade.muzzle.late,base:shade.muzzle.base,joined:shade.lateJoin49===true,shadowSize,epoch};
     if(meter3)profileRows[profileN].s3={updated:extras[2].refresh,size:extras[2].size,reset,frame:E.frame,epoch,sun:[sunDir.x,sunDir.y,sunDir.z],...(info.s3Step||{}),
      travel70:{air100:glide,enabled:opt70,eligible:allow70,used:travel70,stepSq:stepSq70,facing:facing70,fovDelta:fov70,other:other70,invalidated:resource70,
       layout:!!layout70,stage:!!stageCut58,engine:freshEngine70,scene:sceneChanged70,pose:poseChanged70,quality:qualityChanged70,
       mask:sunStages.reduce((m,s)=>m|(+!!s.refresh<<s.i),0)}};
     if(aaMeter)profileRows[profileN].resolve29={mode:shade.resolve29,dimensions:[w,h,...shade.historySize,w2,h2],level:info.drs?.level??0,shadowSize,early:shade.early,reset:shade.fresh||shade.motion.lensReset,jitter:shade.jitter,gpuMs:null};
     profileN++}
    return true;
   }catch(e){encoding=false;stop(e);hide();return false}
  },
  // With g1Reuse enabled tex[1] is scratch after lighting. Inspect normals before that pass.
  inspect(){return {mid,vegetation:s11?.inspect(),d,cmd,ids,resident,pose:pose.buffer,zCmd,zIds,data,n:blocks,params,zParams,tex,depthTex,shadowTex,epoch,capacity,p,light:light.inspect()}},
  done(){return q.onSubmittedWorkDone()},
  // On-demand diagnostics only. Never read back from the frame loop.
  startProfile(count=120){profileN=0;profileGoal=Math.max(1,Math.min(count|0,256));profileRows.length=0},
  async finishProfile(){
   const rows=profileRows.splice(0),n=profileN;profileGoal=0;
   if(query&&n){
    const staging=d.createBuffer({size:n*stride49,usage:B.COPY_DST|B.MAP_READ});
    const enc=d.createCommandEncoder();enc.copyBufferToBuffer(times,0,staging,0,n*stride49);q.submit([enc.finish()]);
    await staging.mapAsync(GPUMapMode.READ);const stamps=new BigUint64Array(staging.getMappedRange());
    for(let i=0;i<n;i++){const k=i*row49;rows[i].gpuMs=(mid?[0,1,2,3,4,5,8,6,7]:[0,1,2,3,4,5,6,7]).slice(1).map((v,j)=>Number(stamps[k+v]-stamps[k+(mid?[0,1,2,3,4,5,8,6][j]:j)])/1e6)}
    if(joint48)for(let i=0;i<n;i++){
     const k=i*row49,a=stamps[k+17],b=stamps[k+18];
     if(a<=b&&a>=stamps[k+8]&&b<=stamps[k+6])rows[i].joint48Ms=Number(b-a)*1e-6;
    }
    if(aaMeter)for(let i=0;i<n;i++){
     const k=i*row49,t0=stamps[k+9],t1=stamps[k+10];
     if(t1>=t0&&t0>=stamps[k+6]&&t1<=stamps[k+7])rows[i].resolve29.gpuMs=Number(t1-t0)*1e-6;
    }
    if(meter3)for(let i=0;i<n;i++){
     const k=i*row49,a=stamps[k+11],b=stamps[k+12],c=stamps[k+8];
     const r=rows[i].s3;
     if(a<=b&&b<=c&&a>=stamps[k+5]&&c<=stamps[k+6]){
      if(measure78&&stamps[k+5]<=stamps[k+13]&&stamps[k+13]<=a){
       rows[i].cover78.s1Ms=Number(stamps[k+13]-stamps[k+5])*1e-6;
       rows[i].cover78.s2Ms=Number(a-stamps[k+13])*1e-6;
      }
      r.gpuMs=Number(c-a)*1e-6;r.classifyMs=Number(b-a)*1e-6;r.depthMs=Number(c-b)*1e-6;
     }
    }
    if(clock49)for(let i=0;i<n;i++)decodeLight49(rows[i].light49,stamps,i*row49);
    staging.unmap();staging.destroy();
   }
   return {timing,passes:['handoffAndPose','vegetationAndTrample','troops','troopShadowsList',...(mid?['S0Shadow','S123ListsAndShadow']:['allShadows']),'combinedGbuffer','lightTemporalPresent'],rows};
  }
 };
 assert(enabled,info.error||'Device unavailable');
 return api;
 }catch(error){
  failed=true;
  T.runPose=before.run;
  if(before.statsOwn)T.singleStats=before.stats;else delete T.singleStats;
  layer?.remove();
  d.destroy();
  throw error;
 }
}
