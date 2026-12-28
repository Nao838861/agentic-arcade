// K31 fef-derived Temporal, engine.js 7701b75a. Physical textures have row 0 at the top.
// Logical UVs, jitter and G2.xy use positive Y up (GL). Keep depth ties in GL loop order.
struct Params {
  invVP: mat4x4f, prevVP: mat4x4f,
  jitter: vec2f, nearFar: vec2f,
  reset: f32, alpha: f32, upscale: f32, reversedZ: f32,
  invRes: vec2f, pad: vec2f
}
@group(0) @binding(0) var<uniform> p: Params;
@group(0) @binding(1) var color: texture_2d<f32>;
@group(0) @binding(2) var depth: texture_depth_2d;
@group(0) @binding(3) var g2: texture_2d<f32>;
@group(0) @binding(4) var history: texture_2d<f32>;
@group(0) @binding(5) var linearClamp: sampler;
@group(0) @binding(6) var result: texture_storage_2d<rgba16float, write>;
// DEBUG_BINDING
fn phys(q:vec2i,h:i32)->vec2i{return vec2i(q.x,h-1-q.y);}
fn sky(d:f32)->bool{return select(d>=1.,d<=0.,p.reversedZ>.5);}
fn lin(d:f32)->f32 {
 let n=p.nearFar.x; let f=p.nearFar.y;
 return n*f/select(f-d*(f-n),n+d*(f-n),p.reversedZ>.5);
}
fn prev(q:vec2f,d:f32)->vec4f {
 let pt=p.invVP*vec4f(q*2.-1.,select(d*2.-1.,d,p.reversedZ>.5),1.);
 return p.prevVP*vec4f(pt.xyz/pt.w,1.);
}
fn max3(c:vec3f)->f32{return max(c.x,max(c.y,c.z));}
fn encode(c:vec3f)->vec3f {
 let t=c/(1.+max3(c));
 return vec3f(dot(t,vec3f(.25,.5,.25)),dot(t,vec3f(.5,0.,-.5)),dot(t,vec3f(-.25,.5,-.25)));
}
fn decode(c:vec3f)->vec3f {
 let t=vec3f(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z);
 return t/max(1e-4,1.-max3(t));
}
fn tap(q:vec2f)->vec4f {
 return vec4f(textureSampleLevel(history,linearClamp,vec2f(q.x,1.-q.y),0.).rgb,1.);
}
fn hist(uv:vec2f,res:vec2f)->vec3f {
 let pt=uv*res;let c=floor(pt-.5)+.5;let f=pt-c;
 let w0=f*(-.5+f*(1.-.5*f));let w1=1.+f*f*(-2.5+1.5*f);
 let w2=f*(.5+f*(2.-1.5*f));let w3=f*f*(-.5+.5*f);let w=w1+w2;
 let a=(c-1.)/res;let b=(c+w2/w)/res;let e=(c+2.)/res;
 let r=tap(vec2f(b.x,a.y))*(w.x*w0.y)+tap(vec2f(a.x,b.y))*(w0.x*w.y)+tap(b)*(w.x*w.y)
      +tap(vec2f(e.x,b.y))*(w3.x*w.y)+tap(vec2f(b.x,e.y))*(w.x*w3.y);
 return max(r.rgb/r.a,vec3f(0.));
}
@compute @workgroup_size(8,8)
fn resolve(@builtin(global_invocation_id) gid: vec3u) {
 let outSize=vec2i(textureDimensions(result));
 let dst=vec2i(gid.xy);
 if(any(dst>=outSize)){return;}
 let sz=vec2i(textureDimensions(color));
 let res=vec2f(outSize);let src=vec2f(sz);let hi=sz-1;
 // GL full-screen UV gradients are f32 reciprocals. A second rounding on division
 // changes the texel selected at exact -0.25 jitter / 2x horizontal ties.
 let uv=(vec2f(phys(dst,outSize.y))+.5)*p.invRes;
 let up=p.upscale>.5;let rz=p.reversedZ>.5;
 let q0=uv*src-p.jitter;
 let I=select(phys(dst,outSize.y),vec2i(floor(q0)),up);
 let center=clamp(I,vec2i(0),hi);let K=res.y/src.y;
 var bi=center;var dm=select(2.,-1.,rz);var dc=dm;
 var ws=0.;var wn=0.;var c=vec3f(0.);var n0=c;var m1=c;var m2=c;
 for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
   let raw=I+vec2i(x,y);let q=clamp(raw,vec2i(0),hi);let at=phys(q,sz.y);
   let s=encode(textureLoad(color,at,0).rgb);
   let d=textureLoad(depth,at,0);
   if(up){
     let e=vec2f(raw)+.5-q0;let r2=dot(e,e);let w=exp(-r2*4.);
     c+=s*w;ws+=w;wn=max(wn,exp(-r2*K*K*2.3));
   }
   if(x==0&&y==0){n0=s;dc=d;}
   m1+=s;m2+=s*s;
   if(select((d < dm),(d > dm),rz)){dm=d;bi=q;}
 }}
 if(up){c/=ws;}else{c=n0;}
 m1/=9.;m2=sqrt(max(m2/9.-m1*m1,vec3f(0.)));
 var mo=vec2f(0.);
 if(sky(select(dm,dc,up))){
   let v=prev(select(uv,uv-p.jitter/src,up),select(.99999,0.,rz));
   mo=uv-(v.xy/v.w*.5+.5);
 }else{
   if(up&&abs(lin(dm)-lin(dc))>.035*lin(dc)){bi=center;}
   mo=textureLoad(g2,phys(bi,sz.y),0).xy;
 }
 let z=select(1.,select(min(60000.,lin(dc)),60000.,sky(dc)),up);
 let pu=uv-mo;
 // DEBUG_WRITE
 if(p.reset>.5||any(pu<vec2f(0.))||any(pu>vec2f(1.))){
    textureStore(result,dst,vec4f(decode(c),z));return;
 }
 var h=encode(hist(pu,res));let speed=length(mo*res);
 if(!up){
   let lo=m1-m2*1.25;let high=m1+m2*1.25;let ce=(lo+high)*.5;
   let ex=(high-lo)*.5+1e-4;let v=h-ce;let ma=max3(abs(v/ex));
   if(ma>1.){h=ce+v/ma;}
   textureStore(result,dst,vec4f(decode(mix(h,c,mix(p.alpha,.22,clamp(speed/24.,0.,1.)))),1.));return;
 }
 let motion=smoothstep(.1,3.,speed);
 var edge=0.;
 for(var k=0;k<4;k++){
   let d=vec2i(select(1,-1,(k&1)==0),select(1,-1,(k&2)==0));
   let delta=(textureLoad(g2,phys(clamp(I+d,vec2i(0),hi),sz.y),0).xy-mo)*res;
   edge=max(edge,smoothstep(.65,2.5,length(delta)));
 }
 let oldZ=textureLoad(history,phys(clamp(vec2i(pu*res),vec2i(0),outSize-1),outSize.y),0).a;
 var expected=60000.;
 if(!sky(dc)){expected=prev((vec2f(center)+.5)/src,dc).w;}
 let mismatch=smoothstep(.04,.15,abs(oldZ-expected)/max(.25,abs(expected)));
 let reactive=smoothstep(.07,.3,abs(c.x-h.x)-m2.x);
 let g=mix(2.65,1.55,motion);
 let v=h-m1;let a=abs(v/(g*m2+1e-4));h=m1+v/max(1.,max3(a));
 let moving=smoothstep(.05,.8,speed);
 var al=mix(.005+wn*.31,.017+.035*motion+wn*.54,moving);
 al=max(al,max(reactive*.65,mismatch*mix(.10,1.,max(edge,max(wn,smoothstep(.02,.45,speed))))));
 var cc=mix(c,n0,wn*wn);
 if(mismatch>.2&&max(edge,moving)>.2){
   var sum=vec3f(0.);var mass=0.;
   for(var j=-1;j<=1;j++){for(var i=-1;i<=1;i++){
     let q=clamp(I+vec2i(i,j),vec2i(0),hi);let at=phys(q,sz.y);
     let zd=textureLoad(depth,at,0);let zz=select(lin(zd),60000.,sky(zd));
     let f=vec2f(q)+.5-q0;
     let k=exp(-2.2*dot(f,f))*(1.-smoothstep(.03,.12,abs(z-zz)/max(z,.25)));
     sum+=k*encode(textureLoad(color,at,0).rgb);mass+=k;
   }}
   cc=mix(cc,sum/max(mass,1e-5),mismatch);
 }
 textureStore(result,dst,vec4f(decode(mix(h,cc,al)),z));
}
