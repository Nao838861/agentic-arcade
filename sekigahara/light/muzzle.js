
// Existing XP.step and sM.set/.light own the animation clock, sorted IDs and local lights.
// No texture upload, no extra submit. Keep the current TAA history free of late effects.
const code=`
struct Gun {
 pos:vec4f, axis:vec4f, data:vec4f,
}
struct Frame {
 vp:mat4x4f, inv:mat4x4f, view:mat4x4f, proj:mat4x4f,
 eye:vec4f, sun:vec4f, rgb:vec4f, fwd:vec4f, nf:vec4f, size:vec4f, phase:vec4f,
 guns:array<Gun,2>,
}
@group(0) @binding(0) var<uniform> u:Frame;
@group(0) @binding(1) var depth:texture_depth_2d;
@group(0) @binding(2) var field:texture_3d<f32>;
@group(0) @binding(3) var filt:sampler;
@group(0) @binding(4) var image:texture_2d<f32>;
@group(0) @binding(5) var xpAtmosphere:texture_2d<f32>;
@group(0) @binding(6) var xpLinear:sampler;
// Convert GL lower-left nearest sample to the top-left depth texture. At exact
// half-resolution centers y=floor(2*k+1) must address the preceding WebGPU row.
fn xpDepth(uv:vec2f)->f32{
 let dims=vec2i(textureDimensions(depth));
 let glUV=vec2f(uv.x,1.-uv.y);
 var pt=vec2i(floor(glUV*vec2f(dims)));pt.y=dims.y-1-pt.y;
 if(all(dims==vec2i(u.size.xy)*2)){
  let g=vec2i(floor(uv*u.size.xy));
  pt=vec2i(g.x*2+1,g.y*2);
 }
 return textureLoad(depth,clamp(pt,vec2i(0),dims-1),0);
}
fn xpInverse(d:f32)->f32{return 1./max(1.e-7,select(1.-d,d,u.nf.z>.5));}
fn scene(uv:vec2f)->f32{
 let size=vec2i(textureDimensions(depth));let d=textureLoad(depth,clamp(vec2i(uv*vec2f(size)),vec2i(0),size-1),0);
 return u.nf.x*u.nf.y/(u.nf.x+select(1.-d,d,u.nf.z>.5)*(u.nf.y-u.nf.x));
}
fn noise(p:vec3f)->vec4f{return textureSampleLevel(field,filt,p,0.);}
fn n3(p:vec3f)->f32{return noise(p).r;}
fn sq(x:f32)->f32{return x*x;}
fn ray(uv:vec2f)->vec3f{
 let p=u.inv*vec4f(uv*vec2f(2,-2)+vec2f(-1,1),.25,1.);
 return normalize(p.xyz/p.w-u.eye.xyz);
}
fn slab(ro:vec3f,d:vec3f,lo:vec3f,hi:vec3f,z:f32)->vec2f{
 let v=select(vec3f(1.e-8),d,abs(d)>vec3f(1.e-8));
 let i0=(lo-ro)/v;let i1=(hi-ro)/v;let mn=min(i0,i1);let mx=max(i0,i1);
 return vec2f(max(max(mn.x,mn.y),max(mn.z,0.)),min(min(mx.x,mx.y),min(mx.z,z)));
}
fn quad(i:u32)->vec2f{return vec2f(f32(i&1u),f32((i>>1u)&1u));}
// Conservative projected rectangle of the box. The ray/box intersection clips exact coverage.
fn rect(i:u32,lo:vec3f,hi:vec3f)->vec4f{
 var mn=vec2f(2.);var mx=vec2f(-2.);var back=0u;
 for(var j=0u;j<8u;j++){
  let p=u.vp*vec4f(select(lo,hi,(vec3u(j)&vec3u(1,2,4))!=vec3u(0)),1.);
  if(p.w<=.001){back++;continue;}
  mn=min(mn,p.xy/p.w);mx=max(mx,p.xy/p.w);
 }
 if(back==8u){return vec4f(2,2,0,1);}
 if(back>0u){mn=vec2f(-1.);mx=vec2f(1.);}
 return vec4f(clamp(mix(mn,mx,quad(i)),vec2f(-1.),vec2f(1.)),0.,1.);
}
struct Plume {
 @builtin(position) clip:vec4f,
 @location(0) @interpolate(flat) c:vec3f,
 @location(1) @interpolate(flat) m:vec3f,
 @location(2) @interpolate(flat) d:vec3f,
 @location(3) @interpolate(flat) lo:vec3f,
 @location(4) @interpolate(flat) hi:vec3f,
 @location(5) @interpolate(flat) k:vec4f,
 @location(6) @interpolate(flat) emit203:f32,
}
@vertex fn xpVS(@builtin(vertex_index) i:u32,@location(0) pos:vec4f,@location(1) axis:vec4f,@location(2) emit203:f32)->Plume{
 let pan=step(1.5,axis.w);let s=axis.w-2.*pan;let t=max(pos.w,0.);let d=axis.xyz;let m=pos.xyz;
 let w=t-(1.-exp(-t*1.1))/1.1;let dr=(vec3f(.85,0,.27)+vec3f(sin(s*40.)*.1,.16+.1*s,cos(s*31.)*.1))*w;
 let c=m+select(d*(2.1+1.5*s)*(1.-exp(-t*(5.5+2.*s))),vec3f(0.,(1.05+.5*s)*(1.-exp(-t*1.9)),0.)-d*.1*(1.-exp(-t*3.)),pan>.5)+dr;
 let r=select(.16+.5*(1.-exp(-t*7.))+(.34+.10*s)*sqrt(t),.09+.20*(1.-exp(-t*3.))+.21*sqrt(t),pan>.5);
 let q=mix(m,c,smoothstep(.9,2.,t));let e=vec3f(1.62,1.50,1.62)*r;
 var lo=min(c-e,q-.30);let hi=max(c+e,q+.30);if(pan>.5){lo.y=min(lo.y,mix(m.y,c.y-e.y,smoothstep(1.5,3.5,t)));}
 return Plume(rect(i,lo,hi),c,m,d,lo,hi,vec4f(t,r,s,pan),emit203);
}
fn dens(p:vec3f,o:Plume,fine:bool)->f32{
 let t=o.k.x;let R=o.k.y;let seed=o.k.z;let pan=o.k.w>.5;
 let q=(p-o.c)/R*vec3f(1.02,mix(.92,1.42,fract(seed*7.3)),1.02);
 let r=length(q);let e=1.-r;var jt= -2.;${new URLSearchParams(globalThis.__sekiRenderQuery??globalThis.location?.search).get("edge186")!=="0"?"var tip186=0.;\n if(t<2.2){\n  let b=o.c-o.m;let L=max(length(b),.05);let bn=b/L;let x=dot(p-o.m,bn);let f=x/L;tip186=smoothstep(.76,1.,f);\n  let y=length(p-o.m-bn*x);let w=select(.035,.05,pan)+select(.20,.10,pan)*smoothstep(0.,1.,f)*min(1.,.35+t);\n  if(f>-.02&&f<1.){let a=1.-y/w;jt=select(max(-2.,a),a*smoothstep(-.02,.06,f)*select(mix(.25,1.,smoothstep(.15,.9,f)),1.,pan),a>0.);}\n }\n if(max(e,jt)<-.55){return 0.;}\n let ax=select(o.d,vec3f(0,1,0),pan);let x=dot(q,ax);let rad=q-ax*x;let l=max(length(rad),.001);\n let a=.78*smoothstep(0.,.24,l)*(1.-exp(-t*1.3))*(1.-smoothstep(.35,1.5,length(vec2f(x,l-.55))));\n let roll=ax*(cos(a)*x+sin(a)*(l-.55))+rad/l*(.55+cos(a)*(l-.55)-sin(a)*x);\n let uv=roll*(.30+.055*min(t,6.))+seed*vec3f(3.1,7.7,5.3);let n=noise(uv*.62+vec3f(0.,-t*.012,0.));\n var s=e*1.30+(n.r-.5)*(1.15+.7*seed)+(n.b-.5)*1.05-.10-.20*seed-1.6*smoothstep(1.12,1.55,r);\n var j=jt*1.1+(n.r-.5)*1.8+(n.b-.5)*.9-.22;\n if(fine&&max(s,j)>-.30){\n  let h=noise(uv*2.3+n.rgb*.22+t*.010);var f=(h.b-.5)*.80+(h.g-.5)*.55;\n  if(s<.75){f+=(n3(uv*6.1+h.rgb*.15)-.5)*.42;}\n  f*=smoothstep(-.30,-.04,max(s,j));s+=f*(1.-.6*clamp(s,0.,1.));j+=f*1.2;\n }\n // Soften the outer shell with the same advected noise. Fade the end of the jet.\n let edge186=smoothstep(.61,1.32,r+.28*(n.g-.5));\n s+=edge186*((n.a-.5)*.50-.04);j-=2.*tip186;\n let M=select(.95,.05,pan)*u.phase.y*mix(.40,1.55,fract(seed*3.7));\n return (1.-.66*edge186)*smoothstep(0.,.22+.05*t+.16*edge186,s)*min(5.,M/(R*R*R))*(.55+.45*smoothstep(0.,.9,s))+smoothstep(0.,.5,j)*select(1.5,2.2,pan)*u.phase.y*exp(-t*3.7":"\n if(t<2.2){\n  let b=o.c-o.m;let L=max(length(b),.05);let bn=b/L;let x=dot(p-o.m,bn);let f=x/L;\n  let y=length(p-o.m-bn*x);let w=select(.035,.05,pan)+select(.20,.10,pan)*smoothstep(0.,1.,f)*min(1.,.35+t);\n  if(f>-.02&&f<1.){let a=1.-y/w;jt=select(max(-2.,a),a*smoothstep(-.02,.06,f)*select(mix(.25,1.,smoothstep(.15,.9,f)),1.,pan),a>0.);}\n }\n if(max(e,jt)<-.55){return 0.;}\n let ax=select(o.d,vec3f(0,1,0),pan);let x=dot(q,ax);let rad=q-ax*x;let l=max(length(rad),.001);\n let a=1.5*(1.-exp(-t*1.3))*(1.-smoothstep(.35,1.5,length(vec2f(x,l-.55))));\n let roll=ax*(cos(a)*x+sin(a)*(l-.55))+rad/l*(.55+cos(a)*(l-.55)-sin(a)*x);\n let uv=roll*(.30+.055*min(t,6.))+seed*vec3f(3.1,7.7,5.3);let n=noise(uv*.62+vec3f(0.,-t*.012,0.));\n var s=e*1.30+(n.r-.5)*(1.15+.7*seed)+(n.b-.5)*1.05-.10-.20*seed-1.6*smoothstep(1.12,1.55,r);\n var j=jt*1.1+(n.r-.5)*1.8+(n.b-.5)*.9-.22;\n if(fine&&max(s,j)>-.30){\n  let h=noise(uv*2.3+n.rgb*.22+t*.010);var f=(h.b-.5)*.80+(h.g-.5)*.55;\n  if(s<.75){f+=(n3(uv*6.1+h.rgb*.15)-.5)*.42;}\n  s+=f*(1.-.6*clamp(s,0.,1.));j+=f*1.2;\n }\n let M=select(.95,.05,pan)*u.phase.y*mix(.40,1.55,fract(seed*3.7));\n return smoothstep(0.,.22+.05*t,s)*min(5.,M/(R*R*R))*(.55+.45*smoothstep(0.,.9,s))+smoothstep(0.,.5,j)*select(1.5,2.2,pan)*u.phase.y*exp(-t*2.4"});
}
@fragment fn xpFS(o:Plume)->@location(0) vec4f{
 let uv=o.clip.xy/u.size.xy;let rd=ray(uv);let ca=max(.05,dot(rd,u.fwd.xyz));let dz=xpDepth(uv);
 let zz=u.nf.x*u.nf.y/(u.nf.x+select(1.-dz,dz,u.nf.z>.5)*(u.nf.y-u.nf.x));
 let s=slab(u.eye.xyz,rd,o.lo,o.hi,zz/ca);let a=max(s.x,.02);let b=s.y;if(b<=a){discard;}
 let R=o.k.y;let t=o.k.x;let fade=(1.-smoothstep(2.2,12.,t))*select(1.,1.-smoothstep(4.,8.8,t),o.k.w>.5);var N=i32(clamp((b-a)/(R*.075),10.,34.));
 let focus=u.phase.z;if(focus>1.5){N*=2;}else if(focus>.5){N+=(N+1)/2;}
 let ds=(b-a)/f32(N);let coord=vec2f(o.clip.x,u.size.y-o.clip.y)+5.588238*(u.phase.x%64.);
 let jit=mix(.5,fract(52.9829189*fract(dot(coord,vec2f(.06711056,.00583715)))),select(select(1.,.5,focus>.5),.38,focus>1.5));
 let mu=dot(rd,u.sun.xyz);let ph=.62*.64/pow(1.36-1.2*mu,1.5)+.55;
 var col=vec3f(0.);var T=1.;var zc=0.;var zw=.0001;
 for(var i=0;i<N;i++){
  let x=a+(f32(i)+jit)*ds;let p=u.eye.xyz+rd*x;let D=dens(p,o,true)*fade;if(D<.004){continue;}
  var od=0.;var st=R*.13;var lp=p;
  for(var j=0;j<4;j++){lp+=u.sun.xyz*st;od+=dens(lp,o,false)*st;st*=1.75;}od*=fade;
  let hs=clamp((p.y-o.c.y)/R*.5+.5,0.,1.);let inner=1.-.45*clamp(D*R*.30,0.,1.);
  var li=u.rgb.xyz*.150*ph*(.72*exp(-od*1.25)+.28*exp(-od*.24))+mix(vec3f(.52,.44,.30)*.20,vec3f(.78,.94,1.18)*.27,hs)*inner*(.62+.38*exp(-od*.35));
  let delta=p-o.m-o.d*.5;li+=vec3f(1.,.34,.07)*26.*exp(-o.emit203*15.)*exp(-dot(delta,delta)*.9);
  let al=1.-exp(-D*ds*1.55);col+=T*al*li*vec3f(.96,.95,.94);zc+=T*al*x;zw+=T*al;T*=1.-al;if(T<.015){T=0.;break;}
 }
 let A=1.-T;if(A<.003){discard;}
 let f=clamp(zc/zw*ca/max(zz,1.),0.,1.);
 let v=textureSampleLevel(xpAtmosphere,xpLinear,uv,0.);
 let tf=pow(clamp(v.a,.001,1.),f);
 return vec4f(col*tf+v.rgb*A*(1.-tf)/max(.02,1.-v.a)*step(v.a,.985),A);
}
@vertex fn full(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{return vec4f(quad(i)*2.-1.,0.,1.);}
@fragment fn up(@builtin(position) p:vec4f)->@location(0) vec4f{
 let uv=p.xy/vec2f(textureDimensions(depth));let fp=uv*u.size.xy-.5;let a=floor(fp);let f=fract(fp);let z=xpInverse(textureLoad(depth,vec2i(p.xy),0));
 var s=vec4f(0.);var w=0.;
 for(var i=0u;i<4u;i++){
  let g=quad(i);let q=(a+g+.5)/u.size.xy;let zz=xpInverse(xpDepth(q));
  let fac=mix(1.-f,f,g);let k=fac.x*fac.y/(.02+abs(zz-z)/z)+.00001;
  s+=textureLoad(image,clamp(vec2i(a+g),vec2i(0),vec2i(u.size.xy)-1),0)*k;w+=k;
 }
 if(s.a/w<.002){discard;}return s/w;
}
@fragment fn baseFS(@builtin(position) p:vec4f)->@location(0) vec4f{return textureLoad(image,vec2i(p.xy),0);}

struct Late {
 @builtin(position) p:vec4f,
 @location(0) @interpolate(flat) id:u32,
 @location(1) uv:vec2f, @location(2) data:vec3f,
}
const Y=vec3f(0,1,0);
@vertex fn panVS(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32)->Late{
 let g=u.guns[id];let a=g.axis.xyz;let m=g.axis.w;
 let v=u.view*vec4f(g.pos.xyz+(-a*.8+normalize(cross(a,Y))*.045+Y*.17)*m,1.);
 let uv=quad(i)*2.-1.;return Late(u.proj*vec4f(v.xy+uv*.27*m,v.zw),id,uv,vec3f(-v.z,0,0));
}
@fragment fn panFS(o:Late)->@location(0) vec4f{
 let t=u.guns[o.id].pos.w+.14;if(t<0.||t>.75||scene(o.p.xy/u.size.zw)<o.data.x-.5){discard;}
 let p=o.uv+vec2f(0.,.62);
 let n=n3(vec3f(o.uv*.55-vec2f(0.,t*3.),t*1.3))-.5;
 let m=noise(vec3f(o.uv*1.4-vec2f(0.,t*4.),t)).b-.5;
 let h=max(.00001,1.25*(1.-exp(-t*22.)));let w=.10+.30*p.y*(1.-.4*p.y);
 let f=max(0.,(1.-abs(p.x+n*.5*p.y)/max(.03,w)+n*1.1+m*.7)*smoothstep(-.03,.06,p.y)*(1.-smoothstep(h*.35,h,p.y+m*.3))*exp(-t*9.));
 let c=vec3f(60.,22.,5.)*f+vec3f(60.,48.,34.)*f*f*1.6;
 let a=(1.-smoothstep(.1,.85,length(p*vec2f(1.2,.75)-vec2f(0.,.25+t*.9))+n*.9+m*.4))*.55*smoothstep(.02,.14,t)*(1.-t/.75);
 return vec4f(c+a*(u.rgb.xyz*.07+.42)*vec3f(.93,.9,.86),a*(1.-min(1.,f)));
}
fn puff(p:vec3f,t:f32,fine:bool)->f32{
 let g=1.-exp(-t*3.6);let fr=.45+3.7*(1.-exp(-t*4.2));let dr=t*(.10+.16*smoothstep(0.,2.5,p.x));
 let q=p-vec3f(0.,-dr*1.5,dr*.8);let a1=vec3f(q.x-t*1.7,q.yz);
 let n=n3(a1*vec3f(.20,.26,.26)+vec3f(.1,.3,.7+t*.03));let m=n3(a1*vec3f(.50,.62,.62)+vec3f(t*.06,.2,-t*.09));let bend=vec2f(n,m)-.5;
 let x=q.x/fr;let R=.05+.17*g*smoothstep(0.,.5,x)+.62*g*exp(-sq((x-.66)/.30));
 let e=min(1.-length(q.yz+bend*(.25+.9*x))/R,min(q.x*5.+.1,(1.02-x)*2.6));
 let f=p-vec3f(-.80+.10*t,-.05-.30*t,.17+.62*(1.-exp(-t*2.4))+.10*t);let T2=t+.14;
 let e2=1.-length(f*vec3f(1.,1.,.72)+vec3f(bend,m-n)*.40)/(.07+.42*(1.-exp(-T2*2.6)));
 let k=n3(a1*1.15+vec3f(-t*.12,.5,.1));let b=(n-.5)*1.7+(m-.5)*2.1+(k-.5)*1.5;
 var d1=e*1.25+b*1.05-.34-3.*max(0.,-e-.05);var d2=e2*1.25+b*.95-.34-3.*max(0.,-e2-.05);
 if(fine&&max(d1,d2)>-.2){
  let h=(n3(a1*2.7+vec3f(.7,-t*.2,.3))-.5)*1.3+(n3(a1*6.1+vec3f(t*.3,.1,.8))-.5)*.6;
  d1+=h*(1.-.5*clamp(d1,0.,1.));d2+=h*(1.-.5*clamp(d2,0.,1.));
 }
 return smoothstep(0.,.42,d1)*(3.*exp(-t*3.5)+.10)*smoothstep(.012,.09,t)+smoothstep(0.,.42,d2)*(3.*exp(-T2*3.3)+.08)*smoothstep(-.02,.10,T2-.05);
}
fn heat(t:f32)->vec3f{
 return vec3f(1.,.27,.035)*smoothstep(.02,.35,t)*t*15.+vec3f(1.,.60,.18)*smoothstep(.45,.95,t)*15.+vec3f(1.,.92,.78)*smoothstep(.95,1.4,t)*60.;
}
const nearBox=vec3f(-1.7,-2.4,-1.5);
const farBox=vec3f(5.4,1.9,2.6);
fn axisMat(a:vec3f)->mat3x3f{let b=normalize(cross(Y,a));return mat3x3f(a,b,cross(a,b));}
@vertex fn flameVS(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32)->Late{
 let g=u.guns[id];let m=axisMat(g.axis.xyz);let c=g.pos.xyz+m*((nearBox+farBox)*.5)*g.axis.w;
 let r=mat3x3f(abs(m[0]),abs(m[1]),abs(m[2]))*((farBox-nearBox)*.5)*g.axis.w;
 return Late(rect(i,c-r,c+r),id,vec2f(0.),vec3f(0.));
}

@fragment fn flameFS(o:Late)->@location(0) vec4f{
 let g=u.guns[o.id];let t=max(g.pos.w,.000001);let S=g.axis.w;let uv=o.p.xy/u.size.zw;let rd=ray(uv);
 let m=transpose(axisMat(g.axis.xyz));let ro=m*((u.eye.xyz-g.pos.xyz)/S);let d=m*rd;
 let ss=slab(ro,d,nearBox,farBox,scene(uv)/max(.05,dot(rd,u.fwd.xyz))/S);if(ss.y<=ss.x||g.pos.w<0.){discard;}
 let ds=(ss.y-ss.x)/g.data.y;let jit=fract(sin(dot(vec2f(o.p.x,u.size.w-o.p.y),vec2f(12.9898,78.233)))*43758.5453);
 var col=vec3f(0.);var T=1.;let len=3.1*(1.-exp(-t*15.));let cool=exp(-t*4.2);let burst=exp(-t*17.);let sun=m*u.sun.xyz;
 for(var i=0;i<i32(g.data.y);i++){
  let p=ro+d*(ss.x+(f32(i)+jit)*ds);let x=p.x;let adv=vec3f(x-t*2.6,p.yz);let lift=.10*t*max(0.,x);
  let n1=n3(adv*vec3f(.16,.22,.22)+vec3f(.1,.3,.7));let n2=n3(adv*vec3f(.42,.55,.55)+vec3f(t*.10,.2,-t*.13));
  let n4=n3(adv*1.25+vec3f(-t*.3,.5,.1));let pq=p.yz-vec2f(0.,lift)+(vec2f(n2,n3(adv*.5+4.3))-.5)*(.10+.42*max(0.,x))*.9;
  let r=length(pq);let bill=(n1-.5)*1.3+(n2-.5)*.9+(n4-.5)*.55;
  let rad=.055+.30*pow(max(x,0.),.75)*(1.-.35*smoothstep(len*.6,len*1.05,x))+.10*t;
  let fl=(1.-r/rad+bill*.95)*smoothstep(-.05,.05,x)*(1.-smoothstep(len*.55,len*1.05,x+bill*.7));
  let an=atan2(p.z,p.y);let tong=pow(.5+.5*sin(an*5.+2.*n1+1.3),5.)*(.55+.45*sin(an*3.+.7));let cr=length(p.yz);
  let st=(1.-smoothstep(0.,.13+cr*.10,abs(x-.10-cr*.28+(n2-.5)*.2)))*(1.-smoothstep(0.,(.25+1.05*tong)*(1.-exp(-t*40.)),cr))*burst*1.6;
  let dx=p-vec3f(.12,0,0);var ht=max(max(0.,fl)*(.42+1.1*exp(-x*.9))*cool*1.35,st)+burst*1.5*exp(-dot(dx,dx)*22.)*max(0.,1.+bill*1.7)*(.7+.7*tong);
  let jl=3.6*(1.-exp(-t*22.));let jr=.018+.020*max(x,0.);let jet=p.yz-vec2f(0.,lift)+(vec2f(n2,n4)-.5)*.05*max(x,0.);
  ht+=2.1*exp(-dot(jet,jet)/(jr*jr))*smoothstep(0.,.05,x)*(1.-smoothstep(jl*.35,jl,x+(n4-.5)*.8))*exp(-t*6.5);
  var den=0.;if(g.data.z>.5){den=puff(p,t,true);}
  den+=exp(-sq((cr-.22-5.2*t)/.055)-sq((x-.25-1.6*t)/.10))*exp(-t*11.)*.72*smoothstep(0.,.02,t);
  if(den+ht<.002){continue;}
  var od=0.;if(den>.01){for(var j=1;j<5;j++){od+=puff(p+sun*(.11*f32(j)),t,false)*.11;}}
  let sh=exp(-od*(3.8+9.*t))*.85+.15*exp(-od*.8);let cre=mix(.40,1.,smoothstep(-.35,.45,bill))*mix(1.,.58,smoothstep(.1,.8,den/(3.*exp(-t*3.5)+.10)));
  let ph=.72+1.1*pow(max(0.,.5+.5*dot(d,sun)),6.);
  let inner=vec3f(1.,.33,.06)*15.*exp(-t*6.)*exp(-2.4*r-.55*abs(x-len*.30))*cre;
  let li=(u.rgb.xyz*.34*sh*ph+vec3f(.84,.98,1.18)*.50*cre)*vec3f(.95,.94,.93)+inner;
  let al=1.-exp(-den*ds*2.2);col+=T*(li*al+heat(ht)*ds*3.2*smoothstep(0.,.05,ht));T*=1.-al;if(T<.01){break;}
 }
 return vec4f(col,1.-T)*g.data.x;
}
fn hash1(n:f32)->f32{return fract(sin(n)*43758.5453);}
fn spark(g:Gun,k:vec4f,t:f32)->vec3f{
 let a=g.axis.xyz;let S=g.axis.w;let an=k.x*6.2832;let sp=mix(.05,.62,k.y*k.y);var v=mix(5.,30.,k.z*k.z);
 let b=normalize(cross(Y,a));let c=cross(a,b);var d=normalize(a+(b*cos(an)+c*sin(an))*sp);
 let drag=2.2+3.*k.w;let pan=fract(k.y*37.3)<.12;
 if(pan){d=normalize(Y*1.1-a*.15+(b*cos(an)*.9+a*sin(an)*.8));v*=.62;}
 return g.pos.xyz+select(vec3f(0.),(-a*.8+Y*.17)*S,pan)+d*v*.55*(1.-exp(-drag*t))/drag*S+vec3f(sin(t*9.+k.x*40.)*.03,-1.5*t*t+.10*t*sin(k.y*50.),cos(t*8.+k.z*30.)*.03)*S;
}
@vertex fn sparkVS(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32,@location(0) k:vec4f)->Late{
 let g=u.guns[id/340u];let life=.20+.85*k.w*k.w;let t=g.pos.w-k.w*.02;
 if(t<0.||t>life){return Late(vec4f(2,2,0,1),id,vec2f(0.),vec3f(0.));}
 let c=u.view*vec4f(spark(g,k,t),1.);let d=u.view*vec4f(spark(g,k,max(0.,t-mix(.016,.034,hash1(k.w*77.))*exp(-t*1.5))),1.);
 let l=length(c.xy-d.xy);let e=select(vec2f(1,0),(c.xy-d.xy)/max(l,.0001),l>.0001);
 let w=max(.0030*(.6+hash1(k.x*91.)),-c.z*.00050);let uv=quad(i)*2.-1.;
 let pos=mix(d.xy-e*w,c.xy+e*w,uv.x*.5+.5)+vec2f(-e.y,e.x)*uv.y*w;
 let hot=1.-t/life;let fk=pow(hot,1.3)*(.55+.45*sin(t*70.+k.x*60.))*smoothstep(0.,.01,t);
 return Late(u.proj*vec4f(pos,c.zw),id,uv,vec3f(-c.z,fk,hot));
}
@fragment fn sparkFS(o:Late)->@location(0) vec4f{
 if(scene(o.p.xy/u.size.zw)<o.data.x){discard;}
 return vec4f(mix(vec3f(34.,8.,1.2),vec3f(80.,46.,18.),sq(o.data.z))*o.data.y*(1.-sq(o.uv.y))*(.35+.65*(o.uv.x*.5+.5)),0.);
}
`;

export async function createMuzzle(d,E,noiseView,noiseFilter){
 const module=d.createShaderModule({label:'S33 XP + sM',code});
 const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error');
 if(errors.length)throw Error('muzzle '+errors.map(m=>m.lineNum+':'+m.linePos+' '+m.message).join('\n'));
 const over={operation:'add',srcFactor:'one',dstFactor:'one-minus-src-alpha'};
 const attr=shaderLocation=>({arrayStride:16,stepMode:'instance',attributes:[{shaderLocation,offset:0,format:'float32x4'}]});
 const pipeline=(entryPoint,fs,buffers=[],opaque=false)=>d.createRenderPipelineAsync({
  label:'S33 '+fs,layout:'auto',vertex:{module,entryPoint,buffers},primitive:{topology:'triangle-strip'},
  fragment:{module,entryPoint:fs,targets:[{format:'rgba16float',blend:opaque?undefined:{color:over,alpha:over}}]}});
 const [xp,up,base,pan,flame,spark]=await Promise.all([
  pipeline('xpVS','xpFS',[attr(0),attr(1),{arrayStride:4,stepMode:'instance',attributes:[{shaderLocation:2,offset:0,format:'float32'}]}]),pipeline('full','up'),pipeline('full','baseFS',[],true),
  pipeline('panVS','panFS'),pipeline('flameVS','flameFS'),pipeline('sparkVS','sparkFS',[attr(0)])]);
 const B=GPUBufferUsage,X=GPUTextureUsage;
 const buffer=(size,usage=B.VERTEX)=>d.createBuffer({label:'S33 gun',size,usage:usage|B.COPY_DST});
 const frame=new Float32Array(116),uniform=buffer(frame.byteLength,B.UNIFORM),pos=buffer(288*16),dir=buffer(288*16),glow203=buffer(288*4);
 // sM uses the same Park-Miller sequence in both slots. One float4 per spark.
 const seed=new Float32Array(340*2*4);let s=7;
 for(let i=0;i<340*4;i++)seed[i]=(s=s*16807%2147483647)/2147483647;
 seed.copyWithin(340*4,0,340*4);const sk=buffer(seed.byteLength);d.queue.writeBuffer(sk,0,seed);
 let depthRef,airRef,z,smoke,sv,bindings;
 let airSlot;
 function switchInput(slot,keep){
  if(!airSlot&&!slot)return;
  if(keep){
   airSlot.air={depthRef,airRef,z,smoke,sv,bindings};
  }else{
   smoke?.destroy();
   if(airSlot)for(const a of airSlot.family){a.air?.smoke?.destroy();a.air=null}
  }
  airSlot=slot;
  ({depthRef,airRef,z,smoke,sv,bindings}=slot?.air||{});
  if(slot)slot.air=null;
 }
 const group=(p,resources)=>d.createBindGroup({layout:p.getBindGroupLayout(0),entries:resources.flatMap((resource,binding)=>resource?[{resource,binding}]:[])});
 const start=(enc,label,view,clear=false)=>enc.beginRenderPass({label,colorAttachments:[{view,loadOp:clear?'clear':'load',clearValue:[0,0,0,0],storeOp:'store'}]});
 const draw=(pass,pipe,bg,n=1)=>{pass.setPipeline(pipe);pass.setBindGroup(0,bg);pass.draw(4,n)};
 const stats={};const mode=new URLSearchParams(globalThis.location?.search||'').get('smokeDetail')??'dense';
 function prepare(enc,cam,depthTex,hdrView,w,h,W,H,block,airBlock,airView,airSample){
  const src=E.plumes,geom=src?.muzzleGeometry??src?.warmScene?.children[0]?.geometry;
  const n=Math.min(288,src?.n??0);let count=0;
  for(const g of E.late?.children??[]){
   if(count>=2)break;
   const a=g.children?.[0]?.material?.uniforms;
   if(!g.visible||!a?.uMp||!a.uMa||!a.uTau)continue;
   const i=92+12*count++;
   a.uMp.value.toArray(frame,i);frame[i+3]=a.uTau.value;
   a.uMa.value.toArray(frame,i+4);frame[i+7]=a.uMs.value;
   frame.set([a.uFade.value,a.uN.value,a.uPf.value,0],i+8);
  }
  stats.late=count;stats.plumes=n;stats.bytes=0;stats.draws=0;stats.base=false;
  stats.usesField=n>0;
  if(!n&&!count)return;
  if(airRef!==airView){airRef=airView;bindings=null;}
  const div=E.Q.volDiv||2,sw=Math.ceil(w/div),sh=Math.ceil(h/div);
  if(depthRef!==depthTex){depthRef=depthTex;z=depthTex.createView({aspect:'depth-only'});bindings=null;}
  if(n&&(!smoke||smoke.width!==sw||smoke.height!==sh)){
   smoke?.destroy();smoke=d.createTexture({label:'XP smoke',size:[sw,sh],format:'rgba16float',usage:X.TEXTURE_BINDING|X.RENDER_ATTACHMENT});
   sv=smoke.createView();bindings=null;
  }
  if(!bindings){
   const common=[{buffer:uniform},z,noiseView,noiseFilter];
   bindings={xp:group(xp,[...common,null,airView,airSample]),up:sv&&group(up,[...common.slice(0,2),null,null,sv]),pan:group(pan,common),flame:group(flame,common),spark:group(spark,common.slice(0,2))};
  }
  frame.set(airBlock.subarray(44,60),0);frame.set(block.subarray(0,16),16);
  cam.matrixWorldInverse.toArray(frame,32);cam.projectionMatrix.toArray(frame,48);
  frame.set(block.subarray(32,44),64);const el=cam.matrixWorld.elements;
  frame.set([-el[8],-el[9],-el[10],0,cam.near,cam.far,block[56],0,sw,sh,W,H],76);
  const focus=E.Q.name==='最高'?(mode==='dense'?2:mode==='soft'?1:0):0;
  frame.set([block[58],src?.k?.value??1,focus,0],88);
  d.queue.writeBuffer(uniform,0,frame);stats.bytes=frame.byteLength;
  if(!n)return;
  if(!geom?.attributes?.iP||!geom.attributes.iD)throw Error('XP geometry not exported');
  d.queue.writeBuffer(pos,0,geom.attributes.iP.array,0,n*4);
  d.queue.writeBuffer(dir,0,geom.attributes.iD.array,0,n*4);d.queue.writeBuffer(glow203,0,geom.attributes.iGlow203.array,0,n);stats.bytes+=n*36;
  const p=start(enc,'XP plumes',sv,true);p.setVertexBuffer(0,pos);p.setVertexBuffer(1,dir);p.setVertexBuffer(2,glow203);
  draw(p,xp,bindings.xp,n);p.end();
  const q=start(enc,'XP joint upsample',hdrView);draw(q,up,bindings.up);q.end();stats.draws=2;
 }
 function late(enc,hist,present,index,arrows,post49){
  const n=stats.late;if(!n&&!arrows.stats.instances)return present;
  const dest=1-index,needBase=present===index;
  const p=post49??start(enc,'sM late (no temporal feedback)',hist[dest],needBase);
  if(needBase){draw(p,base,group(base,[null,null,null,null,hist[index]]));stats.base=true;stats.draws++;}
  arrows.draw(p,needBase);
  if(n){draw(p,pan,bindings.pan,n);draw(p,flame,bindings.flame,n);
  p.setVertexBuffer(0,sk);draw(p,spark,bindings.spark,n*340);stats.draws+=3;}if(!post49)p.end();
  return dest;
 }
 return {canJoin49:true,prepare,late,stats,switchInput,destroy(){switchInput(null,false);smoke?.destroy();for(const b of [uniform,pos,dir,glow203,sk])b.destroy();}};
}
