// S2 static infantry only. No added dispatch, per-frame upload or readback.
// The normal depth pipeline, S0/S1 and non-infantry/kit commands are unchanged.
export function selector56(code){
 const sig='@compute @workgroup_size(128)\nfn prefix39(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) x:u32){';
 const compact='let bucket=band-select(0u,3u,frame.screen.z<0.&&frame.grid.x==1.);';
 if(![sig,compact,'return select(select(5u,4u,h>=26.),3u,h>=64.);',
   'let b=batches[','let role=g.x;','fn compact39(','let loc=temp[4u*'].every((s,k)=>
   k===3?code.includes(s):code.split(s).length===2)||code.includes('rule54'))return null;
 const prefix=`
@compute @workgroup_size(128)
fn prefix56(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) x:u32){
 if(g.x>0u){other56(vec3u(g.x+3u,0u,0u),x);return;}
 // Roles 0..3 are contiguous. Only band 5 is reachable for this entry.
 let n=u32(batches[u32(frame.grid.y)+3u].y);
 let lo=(n*x)>>7u;let hi=(n*(x+1u))>>7u;
 var sum=0u;
 for(var j=lo;j<hi;j++){sum+=temp[4u*j+2u].y;}
 stripe39[x]=vec2u(sum,0u);
 workgroupBarrier();
 var off=0u;
 for(var z=0u;z<x;z++){off+=stripe39[z].x;}
 for(var j=lo;j<hi;j++){
  let a=4u*j+2u;let c=temp[a].y;temp[a]=vec2u(0u,off);off+=c;
 }
 if(x==127u){indirect[1]=off;}
 if(x>0u&&x<32u){indirect[5u*x+1u]=0u;}
}
`;
 // other56 still runs for roles 4..9; queue49 is only produced by the main prefix.
 // Compact consumes the original per-lane rank; sparse map49/allow40 stay in place.
 return code.replace(sig,'fn other56(g:vec3u,x:u32){')
  .replace(compact,'if(b.z<4.){ids[loc]=(packed&0x3fffffu)|(5u<<24u);return;}\n '+compact)+prefix;
}
// S54C. Optional S2-only light-facing strip. Reuse the unchanged S56 count and ID stream.
const card54=`
struct Frame54 {clip:mat4x4f,vp:mat4x4f,prior:mat4x4f,eye:vec4f,screen:vec4f,grid:vec4f,quality:vec4f}
struct Root54 {root:vec4f,rest:array<vec4f,6>}
struct Sizes54 {clock:vec4f,factors:vec4f,sizes:array<vec4f,3>}
@group(0) @binding(0) var<uniform> frame:Frame54;
@group(0) @binding(1) var<storage,read> roots54:array<Root54>;
@group(1) @binding(0) var<storage,read> unit54:array<vec4f>;
@group(1) @binding(3) var<uniform> env54:Sizes54;
fn hash54(n:f32)->f32{return fract(sin(n)*43758.5453);}
@vertex fn fixed56(@builtin(vertex_index) v:u32,@location(0) packed:u32)->@builtin(position) vec4f{
 let id=packed&0x3fffffu;
 let root=roots54[id].root;let unit=unit54[id*2u+1u];
 let typ=u32(unit.z)%16u;let seed=unit.w;
 let side=select(-1.,1.,(v&1u)!=0u);let top=f32(v>>1u);
 let r=hash54(seed*91.7);
 let size=env54.sizes[typ/4u][typ%4u]*(.95+.1*hash54(seed*37.3))*(.965+.07*r);
 let width=mix(.128,.220,top)*(.93+.15*r)*1.32;
 let y=mix(.01,select(1.74,1.85,typ==5u)+.12,top);
 let p=frame.clip*vec4f(root.xyz+vec3f(0.,size*y,0.),1.);
 let up54=normalize(frame.clip[1].xy);
 return vec4f(p.xy+vec2f(up54.y,-up54.x)*(side*size*width*frame.eye.w),
              p.z-size*.17*frame.quality.x,1.);
}`;
export function vertex56(mode){
 if(mode==='2')return card54;
 const cross=mode.endsWith('i'),eight=mode.startsWith('8');
 const body=cross?`
 if(i<4u){
  p=vec3f(select(-1.,1.,(i&1u)>0u)*select(.20,.23,i>=2u),select(0.,crest,i>=2u),.05);
 }else{
  p=vec3f(0.,select(0.,1.55,i>=6u),select(-.11,.22,(i&1u)>0u));
 }`:`
 // Three vertical edges, one bent strip. Unlike one flat card, no yaw
 // can project the entire torso edge-on. Do not rotate toward the camera.
 let top=(i&1u)!=0u;let column=i>>1u;
 p=vec3f((f32(column)-1.)*select(.213,.255,top),select(0.,crest,top),
         select(.187,-.164,column==1u));`;
 const parts=eight?`
 if(v<${cross?'8u':'7u'}){
  let i=min(v,${cross?'7u':'5u'});${body}
 }else if(v<${cross?'12u':'13u'}){
  let i=clamp(v,${cross?'8u,11u':'8u,11u'})-8u;
  let top=i>=2u;
  p=vec3f(-.327,select(.023,select(4.01,3.61,typ==5u),top),select(.235,.324,top));
  if(typ==1u){p=vec3f(-.235,select(.476,1.723,top),select(.279,.189,top));}
  if(typ==2u){p=vec3f(.30,select(.306,2.385,top),select(-.105,.233,top));}
  width=select(select(.016,.052,typ==1u),.037,typ==2u)*select(-1.,1.,(i&1u)!=0u);
 }else{
  let i=${cross?'v-12u':'max(14u,v)-14u'};
  let d=distance(frame.eye.xyz,root.xyz);
  let rate=mix(select(.13,.85,typ==5u),select(.72,1.4,typ==5u),smoothstep(90.,340.,d));
  let density=env56.factors.x;
  let k=select(smoothstep(0.,.10,select(rate,1.5,density>1.5)-hash56(seed*151.3)),0.,density<.5);
  let a=vec3f(0.,1.35,-.185);
  p=mix(a,vec3f(select(-.39,0.,(i&1u)!=0u),select(1.71,2.53,i>=2u),-.11),k);
 }`:'let i=v;'+body;
 return `
struct Frame56 {clip:mat4x4f,vp:mat4x4f,prior:mat4x4f,eye:vec4f}
struct Root56 {root:vec4f,rest:array<vec4f,6>}
struct Sizes56 {clock:vec4f,factors:vec4f,sizes:array<vec4f,3>}
@group(0) @binding(0) var<uniform> frame:Frame56;
@group(0) @binding(1) var<storage,read> actor56:array<Root56>;
@group(1) @binding(0) var<storage,read> unit56:array<vec4f>;
@group(1) @binding(3) var<uniform> env56:Sizes56;
fn hash56(n:f32)->f32{return fract(sin(n)*43758.5453);}
@vertex fn fixed56(@builtin(vertex_index) v:u32,@location(0) packed:u32)->@builtin(position) vec4f{
 let id=packed&0x3fffffu;
 let root=actor56[id].root;let unit=unit56[id*2u+1u];
 let typ=u32(unit.z)%16u;let seed=unit.w;
 let h1=hash56(seed*91.7);let h2=hash56(seed*37.3);
 let k56=env56.sizes[typ/4u][typ%4u]*(.95+.10*h2)*(.965+.07*h1);
 let crest=select(1.65,1.80,typ==5u);var p:vec3f;var width=0.;
 ${parts}
 p*=k56*vec3f(.93+.15*h1,1.,.93+.15*h1);
 let s=sin(root.w);let c=cos(root.w);
 let a=vec3f(c*p.x+s*p.z,p.y,c*p.z-s*p.x);
 var clip=frame.clip*vec4f(root.xyz+a,1.);
 clip.x+=width*k56*frame.eye.w;
 return clip;
}`;
}
export async function create56({d,options,info,code,computeLayout,vl,skin,dense39,types,groups,typeCounts,segments,buffer,B}){
 const mode=options.get('s2Static56');
 const card=mode==='2';
 // A split draw would replace the four K5 headers that must survive a low-sun fallback.
 if(card?options.get('s2Split56')==='1':!['4','8','4i','8i'].includes(mode))return null;
 const split=options.get('s2Split56')==='1',cross=mode.endsWith('i'),eight=mode.startsWith('8');
 const note=info.s2Static56={mode,split,enabled:false,active:false,updates:0,stock:0};
 const roles=types.slice(0,4),scale=segments[groups[0][0]]?.[3];
 const shader=dense39&&selector56(code);
 if(!shader||types.length!==10||roles.join(',')!=='0,1,2,5'||!(scale>0&&scale<16)||
    groups[0][2]!==0||roles.some((t,j)=>!typeCounts[j]||segments[groups[j][0]][3]!==scale)
    ||options.has('sprite54')){
  note.reason='requires compatible list128, equal foot scales and no sprite54';return null;
 }
 const count=typeCounts.slice(0,4).reduce((n,v)=>n+v,0);
 if(groups[4][2]<count){note.reason='insufficient ID range';return null;}
 const cp=[];
 if(!split){
  const module=d.createShaderModule({label:'S2 unified list',code:shader});
  for(const entryPoint of ['prefix56','compact39'])cp.push(await d.createComputePipelineAsync({layout:computeLayout,compute:{module,entryPoint}}));
 }
 const pipe=await d.createRenderPipelineAsync({
  label:'S2 unskinned '+mode,layout:d.createPipelineLayout({bindGroupLayouts:[vl,skin.layout]}),
  vertex:{module:d.createShaderModule({code:vertex56(mode)}),entryPoint:'fixed56',
    buffers:[{arrayStride:4,stepMode:'instance',attributes:[{shaderLocation:0,format:'uint32',offset:0}]}]},
  primitive:{topology:'triangle-strip',...(cross?{stripIndexFormat:'uint16'}:{})},
  depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'less-equal'}});
 const vertices=card?4:cross?(eight?19:9):(eight?18:6);
 const strip=cross?buffer('S2 strip',new Uint16Array([0,1,2,3,65535,4,5,6,7,65535,8,9,10,11,65535,12,13,14,15,65535].slice(0,vertices+1)),B.INDEX):null;
 const saved=split?8:11;
 Object.assign(note,{enabled:true,vertices,stripBytes:strip?.size??0,capacity:count,saved,prefix:split?10:7});
 return {note,cp,split,saved,card54:card,
  headers(meta){
   const data=meta.slice();
   for(const j of split?[5,13,21,29]:[0])data.set([vertices,0,0,0,0],5*j);
   return data;
  },
  update(stage){
   // Every ordinary foot soldier has identical projected h in an ortho map.
   // The transition uses the exact f32 order of choose(); all four are L5 or none.
   const q=stage.block,h=Math.fround(Math.fround(Math.fround(1.75*scale)*q[51])*q[53])*.5;
   note.h=h;note.active=h<26.;
   if(card){
    // clip[1].z = -sun.y/range, quality.x = 1/range. No extra uniforms.
    const up=-q[6]/q[60];
    note.active=note.active&&up>=.22&&up<=.94;
   }
   if(note.active)note.updates++;else note.stock++;
   stage.static56=note.active;
  },
  draw(pass,mid,ids){
   pass.setPipeline(pipe);pass.setBindGroup(0,mid.bg);pass.setBindGroup(1,skin.bind);
   for(let j=0;j<(split?4:1);j++){
    const span=groups[j],slot=split?j*8+5:0;
    pass.setVertexBuffer(0,ids,split?4*(span[2]+2*span[3]):0,4*(split?span[3]:count));
    if(cross){pass.setIndexBuffer(strip,'uint16');pass.drawIndexedIndirect(mid.cmd,slot*20);}
    else pass.drawIndirect(mid.cmd,slot*20);
   }
  }
 };
}
