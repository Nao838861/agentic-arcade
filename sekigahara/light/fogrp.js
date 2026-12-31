// fogRp：霧を 1/4 の画素（2x2 のうち毎フレーム1つ）でレイマーチし、残りは前のフレームを深度で照合して引き継ぐ
// 既定は auto：GPU が重くて目標の fps に届かない時だけ入る（drs.js の最初の段）。?fogRp=0 で切、=1 で常に入る、=up は比較用
export const want=(q,name)=>{const v=q.get('fogRp')??'auto';return q.get('compute')==='1'&&!q.has('mobileCompute')&&!q.has('fieldFog')&&['高','最高','極'].includes(name)&&['1','up','auto'].includes(v)?v:null;};
const QUAD=`
fn fogQuad()->vec2f{let k=u32(env.opts.z)%4u;return vec2f(f32((k&1u)^(k>>1u)),f32(k&1u));}
`;
// 元の coarseField の「画素の場所」だけを差し替える
export function quarter(src){
 const head='@fragment fn coarseField(@builtin(position) frag:vec4f)->@location(0) vec4f{';
 if(src.split(head).length!==2)throw Error('fogRp hook');
 return src.replace(head,QUAD+'@fragment fn coarseField(@builtin(position) low:vec4f)->@location(0) vec4f{\n let frag=select(low,vec4f(min(floor(low.xy)*2.+fogQuad(),vec2f(gridFog.xy)-1.)+.5,0.,1.),gridFog.w==1u);');
}
// 第3版：履歴も、深度の合う粗い画素も無い画素だけ、元の霧の計算をそのまま流す（resolve が深度に -1 を書いて印にする）
export function exact(src){
 const head='@fragment fn coarseField(@builtin(position) frag:vec4f)->@location(0) vec4f{';
 if(src.split(head).length!==2)throw Error('fogRp exact hook');
 return src.replace(head,'fn fieldAt(frag:vec4f)->vec4f{')+`
@group(2) @binding(0) var needRp:texture_2d<f32>;
@fragment fn fixField(@builtin(position) frag:vec4f)->@location(0) vec4f{
 if(textureLoad(needRp,vec2i(frag.xy),0).r>=0.){discard;}
 return fieldAt(frag);
}`;
}
const code=(shared,mode)=>shared+QUAD+`
struct Taa{invVP:mat4x4f,prevVP:mat4x4f,jitter:vec2f,nearFar:vec2f,reset:f32,alpha:f32,upscale:f32,reversedZ:f32,invRes:vec2f,pad:vec2f}
@group(0) @binding(1) var<uniform> taa:Taa;
@group(0) @binding(2) var zbuf:texture_depth_2d;
@group(0) @binding(3) var low:texture_2d<f32>;
@group(0) @binding(4) var past:texture_2d<f32>;
@group(0) @binding(5) var pastZ:texture_2d<f32>;
@group(0) @binding(6) var<uniform> gridFog:vec4u;
struct Out{@location(0) field:vec4f,@location(1) keep:vec4f,@location(2) z:vec4f}
fn frameDepth(cell:vec2i)->f32{
 let dim=vec2i(textureDimensions(zbuf));let k=clamp(cell,vec2i(0),vec2i(gridFog.xy)-1);
 let f=(vec2f(k)+.5)/vec2f(gridFog.xy);var ix=vec2i(f*vec2f(dim));
 ix.y=i32(((2u*u32(k.y)+1u)*u32(dim.y)-1u)/(2u*gridFog.y));
 if(all(dim==vec2i(gridFog.xy)*2)){ix=vec2i(k.x*2+1,dim.y-2-(i32(gridFog.y)-1-k.y)*2);}
 return textureLoad(zbuf,clamp(ix,vec2i(0),dim-1),0);
}
fn lin(d:f32)->f32{if(d<=0.){return 60000.;}let n=taa.nearFar.x;let f=taa.nearFar.y;return min(60000.,n*f/(n+d*(f-n)));}
@fragment fn resolveFog(@builtin(position) frag:vec4f)->Out{
 let px=vec2i(frag.xy);let dim=vec2i(gridFog.xy);let ld=vec2i(textureDimensions(low));let off=vec2i(fogQuad());
 let d=frameDepth(px);let z=lin(d);let sky=d<=0.;
 // 近くの粗い4点を、深度が近いほど強く混ぜる
 let g=(vec2f(px)-vec2f(off))*.5;let base=vec2i(floor(g));let f=fract(g);
 var up=vec4f(0);var tw=0.;var hit=0.;var used=false;var thick=0.;
 for(var i=0;i<4;i++){
  let e=vec2i(i&1,i>>1);let c=clamp(base+e,vec2i(0),ld-1);let zz=lin(frameDepth(c*2+off));
  let t=select(1.-f,f,e==vec2i(1));let w=t.x*t.y/(.02+abs(zz/z-1.))+.00001;
  let s=textureLoad(low,c,0);up+=s*w;tw+=w;thick=max(thick,select(1.-s.a,1.,zz<z*.94));hit+=select(0.,t.x*t.y,abs(zz-z)<=z*.06+.05);
 }
 up/=tw;
 let own=all((px&vec2i(1))==off);
 if(own){hit=1.;up=textureLoad(low,clamp(px/2,vec2i(0),ld-1),0);}
 var res=up;
 ${mode==='up'?'if(taa.reset>9.){res=textureLoad(past,px,0)+textureLoad(pastZ,px,0);}':`
 // gridFog.w==2：履歴の無いコマ（カットの直後、入った瞬間）。霧は全画素で計算済みで past に入っている。そのまま使い、履歴の始まりにする
 if(gridFog.w==2u){res=textureLoad(past,px,0);used=true;}
 else{
  let uv=frag.xy/vec2f(dim);let h=env.inv*vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),d,1.);
  let ray=h.xyz/max(1.e-7,h.w)-env.eye.xyz;
  let P=env.eye.xyz+select(ray,normalize(ray)*26000.,sky);
  let q=taa.prevVP*vec4f(P,1.);
  if(q.w>0.){
   let pt=(q.xy/q.w*vec2f(.5,-.5)+.5)*vec2f(dim)-.5;let want=select(min(q.w,60000.),60000.,sky);
   if(all(pt>vec2f(-.5))&&all(pt<vec2f(dim)-.5)){
    let b=vec2i(floor(pt));let r=fract(pt);var sum=vec4f(0);var ok=0.;
    for(var i=0;i<4;i++){
     let e=vec2i(i&1,i>>1);let c=clamp(b+e,vec2i(0),dim-1);let t=select(1.-r,r,e==vec2i(1));
     let near=abs(textureLoad(pastZ,c,0).r-want)<want*.06+.05;
     let w=t.x*t.y*select(0.,1.,near);sum+=textureLoad(past,c,0)*w;ok+=w;
    }
    if(ok>.2){
     // 動く煙の残像を抑える：今のフレームの周り 3x3 の範囲に、少し余裕を付けて収める
     // 範囲は、深度の合う画素だけで作る。1つも無い細い物は、履歴をそのまま使う
     var lo=up;var hi=up;let cc=px/2;var same=0.;
     for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){let c=clamp(cc+vec2i(x,y),vec2i(0),ld-1);let zz=lin(frameDepth(c*2+off));if(abs(zz-z)>z*.06+.05){continue;}let s=textureLoad(low,c,0);lo=min(lo,s);hi=max(hi,s);same+=1.;}}
     let pad=(hi-lo)*.25;
     let old=sum/ok;used=true;res=old;if(same>0.){let v=clamp(old,lo-pad,hi+pad);res=mix(v,up,select(select(0.,.06,hit>.02),.35,own));}
    }
   }
  }
 }`}
 var o:Out;o.field=res;o.keep=res;o.z=vec4f(select(z,-1.,!used&&hit<=.02&&thick>.02),0.,0.,1.);return o;
}`;
export async function makeFogRp(d,shared,mode,uni,taaUni,grid){
 const module=d.createShaderModule({label:'fogRp',code:code(shared,mode)});
 const err=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error');
 if(err.length)throw Error('fogRp '+err.map(m=>m.lineNum+':'+m.linePos+' '+m.message).join('\n'));
 const pipe=await d.createRenderPipelineAsync({label:'fogRp',layout:'auto',vertex:{module,entryPoint:'triangle'},fragment:{module,entryPoint:'resolveFog',targets:[{format:'rgba16float'},{format:'rgba16float'},{format:'r16float'}]}});
 const X=GPUTextureUsage;const flag=new Uint32Array(1);let on=false,W=0,H=0,T=[],low,V,i=0,cache=new WeakMap(),needs=new WeakMap();
 const tex=(label,w,h,format)=>{const t=d.createTexture({label,size:[w,h],format,usage:X.RENDER_ATTACHMENT|X.TEXTURE_BINDING});T.push(t);return t.createView();};
 const drop=()=>{for(const t of T)t.destroy();T=[];W=H=0;cache=new WeakMap();needs=new WeakMap();};
 return {
  // このフレームで使うか
  // 戻り値＝霧を描く先。履歴が無いコマは全画素（past へ直に描く）、ほかは 1/4。使わない時は null
  turn(fresh,w,h){
   const want=mode!=='auto'||globalThis.__fogRpOn===true;let full=false;
   if(want){full=fresh||!on||w!==W||h!==H;this.size(w,h);if(mode==='up')full=false;}
   on=want;flag[0]=want?(full?2:1):0;d.queue.writeBuffer(grid,12,flag);this.full=full;return want?(full?V[i][0]:low):null;
  },
  size(w,h){
   if(w===W&&h===H)return low;
   drop();W=w;H=h;const lw=Math.ceil(w/2),lh=Math.ceil(h/2);
   low=tex('fogRp low',lw,lh,'rgba16float');V=[0,1].map(k=>[tex('fogRp past '+k,w,h,'rgba16float'),tex('fogRp depth '+k,w,h,'r16float')]);i=0;
   this.info={mode,low:[lw,lh],bytes:8*lw*lh+20*w*h};return low;
  },
  // field＝元の霧のテクスチャ（この後の照明・合成は、元のまま読む）
  encode(enc,depthTex,field,fix){
   let g=cache.get(depthTex);
   if(!g){const z=depthTex.createView({aspect:'depth-only'});g=[0,1].map(k=>d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[uni,taaUni,z,low,V[k][0],V[k][1],{buffer:grid}].map((resource,binding)=>({binding,resource}))}));cache.set(depthTex,g);}
   const o=V[1-i],at=v=>({view:v,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]});
   const pass=enc.beginRenderPass({label:'fogRp resolve',colorAttachments:[at(field),at(o[0]),at(o[1])]});
   pass.setPipeline(pipe);pass.setBindGroup(0,g[i]);pass.draw(3);pass.end();
   if(!needs.has(o[1]))needs.set(o[1],d.createBindGroup({layout:fix.pipe.getBindGroupLayout(2),entries:[{binding:0,resource:o[1]}]}));
   const more=enc.beginRenderPass({label:'fogRp exact',colorAttachments:[{view:field,loadOp:'load',storeOp:'store'}]});
   more.setPipeline(fix.pipe);more.setBindGroup(0,fix.group);more.setBindGroup(1,fix.shadows);more.setBindGroup(2,needs.get(o[1]));more.draw(3);more.end();
   i=1-i;
  },
  destroy:drop,info:null
 };
}
