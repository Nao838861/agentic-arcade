// a3ed50f CPU texture sources -> direct GPU-resident poses. Globals are vec4 aligned.
/*CLIP_CONSTANTS*/
struct Pose { root:vec4f, p1:vec4f, p2:vec4f }
@group(0) @binding(0) var<uniform> F:array<vec4f,224>;
@group(0) @binding(1) var<storage,read> inst:array<vec4f>;
@group(0) @binding(2) var<storage,read> roster:array<vec4f>;
@group(0) @binding(3) var<storage,read> dem:array<f32>;
@group(0) @binding(4) var<storage,read_write> nowPose:array<Pose>;
@group(0) @binding(5) var<storage,read_write> history:array<Pose>;
@group(0) @binding(6) var<storage,read_write> grid:array<atomic<u32>>;
@group(0) @binding(7) var levee:texture_2d<f32>;
@group(0) @binding(8) var water:texture_2d<f32>;
@group(0) @binding(9) var linearMap:sampler;
@group(0) @binding(10) var obstacles:texture_2d<f32>;
const PI=3.14159265359;
const sets=array<f32,10>(0.,1.,2.,3.,6.,0.,4.,6.,4.,4.);
fn modulo(x:f32,s:f32)->f32{return x-s*floor(x/s);}
fn wrap(x:f32)->f32{return modulo(x+PI,2.*PI)-PI;}
fn rot(p:vec2f,a:f32)->vec2f{return cos(a)*p+sin(a)*vec2f(p.y,-p.x);}
fn dir(a:f32)->vec2f{return vec2f(sin(a),cos(a));}
fn heading(p:vec2f)->f32{if(all(p==vec2f(0.))){return 0.;}return atan2(p.x,p.y);}
fn hash(x:f32)->f32{return fract(sin(x)*43758.5453);}
fn hash2(x:f32,y:f32)->f32{var h=fract(vec3f(x,y,x)*.1031);h+=vec3f(dot(h,h.yzx+33.33));return fract((h.x+h.y)*h.z);}
fn visible(p:vec2f,h:f32)->bool{
 let c=mat4x4f(F[16],F[17],F[18],F[19])*vec4f(p.x,h,p.y,1.);
 return c.w> -20.&&max(abs(c.x),abs(c.y))<c.w*1.12+30.;
}
fn demH(p:vec2f)->f32{
 let x=clamp((p/F[0].zw+.5)*(F[0].xy-1.),vec2f(0.),vec2f(F[0].x,F[1].x)-1.001);
 let w=u32(F[0].x);let a=u32(x.x)+u32(x.y)*w;let f=fract(x);
 return mix(mix(dem[a],dem[a+1],f.x),mix(dem[a+w],dem[a+w+1],f.x),f.y);
}
fn bend91(q:vec2f)->vec2f{
 let A=abs(q.x);let v=vec2f(A-79.2158,q.y-(-39.4788));let t=atan2(v.x,v.y);
 if(A>79.2158&&t>0.4547){return vec2f(select(1.,-1.,q.x<0.)*(88.+20.0000*(t-0.4547)),length(v)-20.0000);}
 return vec2f(q.x,q.y+q.x*q.x/360.);
}
fn relief(p:vec2f)->f32{
 let q=p/F[0].zw+.5;let uv=vec2f(q.x,1.-q.y*F[1].y);
 let levees=abs(textureSampleLevel(levee,linearMap,uv,0.).xyz*16.-8.);
 let l=min(min(levees.x,levees.y),levees.z);let w=textureSampleLevel(water,linearMap,uv,0.).x*24.-12.;
 let delta=.34*(1.-smoothstep(.35,1.25,l))-1.15*(1.-smoothstep(-1.2,1.6,w));
 let mz=F[2];let mw=F[3];let e=p-mz.xy;
 if(mw.w<.5||dot(e,e)>24025.0000){return delta;}
 let bd=bend91(vec2f(dot(e,vec2f(-mz.w,mz.z)),dot(e,mz.zw)));let x=bd.x;let a=bd.y;
 let wf=1.-smoothstep(84.,150.,abs(x));
 if(abs(x)>129.8000||a< -4.||a>10.){return delta;}
 let g=(x-5.4)/mw.z;
 let m=smoothstep(2.6,4.4,abs(g-clamp(floor(g+.5),-3.,2.))*mw.z)*(1.-smoothstep(125.8000,129.8000,abs(x)));
 let slope=select(2.*x/mw.y,0.,abs(x)>88.);
 let pos=a/sqrt(1.+slope*slope)+.16*sin(x*.83)+.10*sin(x*2.1+1.);
 let ramp=(pos-vec3f(.1,3.5,6.1))/vec3f(1.7,1.75,1.2);
 let r=max(vec3f(0.),1.-ramp*ramp);
 return delta+m*(mix(.4,1.,wf)*.62*r.x*r.x+wf*(.22*r.z*r.z-1.1*r.y*sqrt(r.y)));
}
fn root(p:vec2f,yaw:f32)->vec4f{return vec4f(p.x,demH(p)+relief(p)*.85,p.y,yaw);}
fn bodyStride29(k:u32,seed:f32)->f32{
 let a=fract(seed*331.);let b=fract(seed*757.);
 return select((.95+.10*b)*select(.965+.07*a,1.,k==4u)*(.93+.15*a),1.,k>5u);
}
fn gaitStep(v:f32,mount:bool)->f32{
 if(!mount){return mix(WALK,RUN,smoothstep(1.6,2.35,v));}
 if(v<1.){return 1.9;}
 if(v<2.6){return mix(1.9,2.7,smoothstep(1.65,2.05,v));}
 if(v<5.2){return mix(2.7,3.9,smoothstep(3.7,4.4,v));}
 return mix(3.9,5.6,smoothstep(6.,6.9,v));
}
fn crowdSample(g:u32,age:u32)->vec4f{
 let k=(u32(F[6].z)+13u-age)%13u;
 return roster[u32(F[8].y)+(g/64u*13u+k)*64u+g%64u];
}
fn delayed(g:u32,sec:f32)->vec4f{
 let age=1.+sec/.45-F[6].y;let f=fract(age);
 let a=crowdSample(g,u32(age));let b=crowdSample(g,u32(age)+1u);
 return vec4f(mix(a.xy,b.xy,f),a.z+wrap(b.z-a.z)*f,mix(a.w,b.w,f));
}
struct Goal{p:vec2f,yaw:f32,act:f32,ex:f32,run:vec4f,base169:vec2f}
fn unitPose(g:u32,a:vec4f,b:vec4f)->Goal{
 let offset=u32(F[8].x)+3u*g;let path=roster[offset];let pose=roster[offset+1];let st=roster[offset+2];
 var goalOut=Goal(path.zw,pose.z,-1.,1.,vec4f(0.),mix(path.xy,path.zw,F[6].x));
 if(a.w>pose.w){return goalOut;}
 let seed=fract(a.w*271.79+fract(b.x*.7548777)*17.1);let side=hash(seed*57.7);
 let loc=(a.xy+(vec2f(seed,side)-.5)*(1.-min(1.,st.y))*1.8)*(1.-max(0.,st.y-1.));
 let alpha=F[6].x;
 var personal=vec4f(0.);
 if(b.y>=0.){personal=roster[u32(F[8].z)+u32(b.y)];}
 let delta=personal.zw-personal.xy;let walking=length(delta);
 goalOut.yaw=pose.y+wrap(pose.z-pose.y)*alpha;
 if(st.x<0.){
  goalOut.p=path.zw+rot(loc,st.z);goalOut.act=0.;
  if(b.y>=0.){goalOut.p=mix(personal.xy,personal.zw,alpha);goalOut.act=min(1.,walking/2.4);
   if(walking>.3){goalOut.yaw=heading(delta);}
  }
  return goalOut;
 }
 let pocket=.5+.5*sin(a.x*.46+a.y*.21+b.x*4.7);
 let reaction=smoothstep(.12,.87,.59*seed+.31*pocket+.1*clamp(.5-a.y*.1,0.,1.));
 let spread=st.x;let sway=1.-F[1].w;let phase=6.2831853*side;let time=F[6].w;
 let delay=spread*reaction*(4.15+.55*sway*sin(time*.45+phase));
 var center=mix(path.xy,path.zw,alpha);var ry=pose.x+wrap(st.z-pose.x)*alpha;
 if(st.w>0.){center=path.xy;ry=pose.x;}
 var past=delayed(g,delay);
 if(spread<.99){
  let form=delayed(g,0.);let gap=past.xy-form.xy;
  let lim=mix(4.,19.,reaction)*spread/(1.-spread);
  past=vec4f(form.xy+gap*min(1.,lim/max(.001,length(gap))),form.z+wrap(past.z-form.z)*spread,past.w);
 }
 let behind=past.xy-center;
 let push=sway*sin(time*(.30+.18*seed)+phase+3.1*pocket);
 let detour=vec2f((side-.5)*8.+2.2*sway*sin(time*.36+phase),(pocket-.5)*7.+push*4.2)*past.w*spread;
 let off=behind+rot(detour,past.z);
 if(st.w>0.){
  let age=max(0.,F[7].w-(st.w-1.));let y=pose.z+(seed-.5)*.38;let t=max(0.,age-reaction*2.8);
  let start=select(path.xy+rot(loc,pose.x),personal.zw,b.y>=0.)+behind+rot(detour,past.z)*(1.-smoothstep(1.,4.5,age));
  goalOut.run=vec4f(dir(y),t,select(mix(4.2,5.4,seed),1.3,b.y>=0.));goalOut.p=start+goalOut.run.xy*t*goalOut.run.w;
  goalOut.yaw=pose.y+wrap(y-pose.y)*smoothstep(0.,.4,age);goalOut.act=1.4*smoothstep(0.,.18,t);
  let leave=3.+3.5*hash(b.x*3.7+a.w*79.);goalOut.ex=1.-smoothstep(leave,leave+1.4,age);
  return goalOut;
 }
 if(b.y>=0.){
  goalOut.p=mix(personal.xy,personal.zw,alpha)+off;goalOut.act=min(1.,walking/2.4);
  if(walking>.3&&spread<.5){goalOut.yaw=heading(delta);}
 }else{goalOut.p=center+rot(loc,past.z)+off;goalOut.act=past.w;}
 goalOut.yaw+=wrap(past.z-ry)+(side-.5)*.75*past.w*spread;
 goalOut.act=min(1.,max(goalOut.act,past.w)*(.58+.42*mix(1.,sin(time*1.65+phase),sway)));
 return goalOut;
}
// Render-only cue, timed to each clip's fall. d5B exits standing.
fn fallPose62(p:vec2f,yaw:f32,clip:f32,ct:f32,weight:f32,bank:f32,prior:Pose)->f32{
 if(ct<=.49||weight<=0.){return bank;}
 var span:vec2f;
 if(clip==DUELS[0].y){span=vec2f(5.42,7.06);}
 else if(clip==DUELS[1].y){span=vec2f(4.36,6.25);}
 else if(clip==DUELS[2].y){span=vec2f(4.96,6.05);}
 else if(clip==DUELS[3].y){span=vec2f(3.72,4.9);}
 else if(clip==DUELS[4].y){span=vec2f(2.98,3.91);}
 else if(clip==DUELS[6].y){span=vec2f(3.81,6.58);}
 else if(clip==DUELS[7].y){span=vec2f(2.18,2.79);}
 else if(clip==DUELS[8].y){span=vec2f(4.2,5.7);}
 else if(clip==CL_d8Solo){span=vec2f(0.5,1.76667);}
 else if(clip==CL_dShot){span=vec2f(0.73,2.48);}
 else if(clip==CL_dNob){span=vec2f(0.5,3.74);}
 else{return bank;}
 if(ct<=span.x){return bank;}
 if(ct>=span.y&&weight>=1.&&prior.p2.x==clip&&prior.p2.y>=span.y&&prior.p2.z>=1.&&prior.p1.x>=.5&&prior.p1.x<1.&&all(prior.root.xz==p)&&prior.root.w==yaw){return prior.p1.x;}
 let x=vec2f(1.2,0.);let z=x.yx;
 let g=vec2f(demH(p+x)-demH(p-x),demH(p+z)-demH(p-z))/2.4;
 let g2=dot(g,g);
 if(g2<=.00274658){return bank;}
 let k=smoothstep(.05240778,.10510424,sqrt(g2))*smoothstep(span.x,span.y,ct)*smoothstep(0.,1.,weight);
 let d=dir(yaw);let f=dot(g,d);let r=dot(g,vec2f(d.y,-d.x));
 let v=vec2f(f,r)*inverseSqrt(vec2f(1.+f*f,1.+g2));
 return .5+dot(floor(v*(255.*k)+vec2f(256.5)),vec2f(512.,1.))/524288.;
}
fn agent(s:Pose,slot:u32,k:u32,seed:f32,scale:f32,leader:bool)->Pose{
 let i=u32(F[9].z)+(slot/512u)*1536u+slot%512u;
 let a=roster[i];let b=roster[i+512];let c=roster[i+1024];
 if(c.y<=0.){return Pose(vec4f(0.,-500.,0.,0.),vec4f(0.),vec4f(0.));}
 let fresh=F[9].w>.5||s.p1.x<=0.||!(abs(s.root.x)<1e6)||!(abs(s.root.w)<1e6);let dt=F[7].y;
 var follow=select(1.-exp(-dt*(4.+16.*c.z)),1.,fresh||c.z>1.2);
 let shift=select(vec2f(0.),F[157].zw,leader);
 if(leader){follow=select(1.-exp(-dt*7.),1.,fresh||abs(b.w-1.75)<.01);}
 var p=select(mix(s.root.xz+shift,a.xy,follow),a.xy,fresh);if(distance(p,a.xy)>12.){p=a.xy;}
 if(!fresh&&!leader&&distance(s.root.xz,a.xy)<=12.){
  let q=stop159(s.root.xz,p,select(.62,1.3,k==4u));
  if(distance(q,p)>.02&&distance(s.root.xz,a.xy)>1.5){
   let v=fenceVia(fencePick(s.root.xz),s.root.xz,a.xy)-s.root.xz;let L=length(v);
   p=s.root.xz+v/max(L,.01)*min(L,5.5*dt);
  }else{p=q;}
 }
 let yaw=select(s.root.w+wrap(a.z-s.root.w)*follow,a.z,fresh);
 let speed=abs(a.w)/scale;let v=select(mix(s.p1.z,speed,1.-exp(-dt*12.)),speed,fresh);
 let phase=fract(select(s.p1.w,seed*7.,fresh)+min(v*dt/(gaitStep(v,k==4u||k==7u)*bodyStride29(k,seed)),dt*2.4)*select(1.,-1.,a.w<0.)+1.);
 var clipId=b.x;var time=b.y;var weight=0.;
 if(!fresh&&s.p2.z>.12&&abs(clipId-s.p2.x)>.4&&b.w<.5){
  clipId=s.p2.x;time=s.p2.y+dt;weight=max(0.,s.p2.z-dt*7.);
 }else{
  let br=select(7.,-b.w,b.w< -.1);
  weight=select(s.p2.z+clamp(b.z-s.p2.z,-dt*br,dt*select(br,14.,b.w>.5)),b.z,fresh||b.w>1.5);
 }
 var lean=select(mix(fract(s.p2.w)-.5,c.w,1.-exp(-dt*7.)),0.,fresh);
 var bank=clamp((c.x-floor(c.x+.5))/.45,0.,1.)*.9;
 if(k==4u||k==7u){
  let e=dir(yaw)*1.3*scale;
  bank=select(mix(s.p1.x-2.,clamp(-wrap(a.z-s.root.w)/max(dt,.001)*v*scale*.022,-.22,.22),1.-exp(-dt*4.)),0.,fresh);
  lean=select(mix(fract(s.p2.w)-.5,clamp(atan2(demH(p+e)-demH(p-e),2.6*scale)/.9,-.45,.45),1.-exp(-dt*5.)),0.,fresh);
  if(weight<=0.){time=select(0.,b.y,k==4u&&b.y<0.);}
 }
 let ex=select(s.p1.y+clamp(c.y-s.p1.y,-dt*2.,dt*2.),c.y,fresh||b.w>1.5||(k==6u&&F[15].z< -63.));
 var origin=root(p,yaw);
 if(leader&&!fresh&&abs(origin.y-s.root.y)<1.5){
  let slope=vec2f(demH(p+vec2f(1.,0.))-demH(p-vec2f(1.,0.)),demH(p+vec2f(0.,1.))-demH(p-vec2f(0.,1.)))*.5;
  origin.y=mix(s.root.y+dot(shift,slope),origin.y,1.-exp(-dt*9.));
 }
 return Pose(origin,vec4f(fallPose62(p,yaw,clipId,time,weight,2.+bank,s),ex,v,phase),vec4f(clipId,time,weight,floor(c.x+.5)+.5+clamp(lean,-.45,.45)));
}
// GL grid rasterizes points in ascending id order. Last writer wins within a cell.
@compute @workgroup_size(64) fn scatter(@builtin(global_invocation_id) tid:vec3u){
 let id=tid.x;if(id>=u32(F[1].z)){return;}
 var s=nowPose[id];if(F[9].w>.5){s=Pose();}
 history[id]=s;
 if(F[5].z<.5||F[7].y<=.00001||s.p1.x<=0.||s.p1.y<.3){return;}
 let t=u32(inst[id*2u+1u].z)%16u;let mount=t==4u||t==7u;
 if(!mount&&s.p2.z>.5){
  if(s.p2.y>5.){for(var j=0;j<9;j++){if(abs(s.p2.x-DUELS[j].y)<.4){return;}}}
  if(abs(s.p2.x-CL_dShot)<.4&&s.p2.y>1.5){return;}
  if(abs(s.p2.x-CL_d8Solo)<.4&&s.p2.y>1.06667){return;}
 }
 let c=vec2i(floor((s.root.xz-F[5].xy)/select(.75,2.4,mount)))+160;
 if(all(c>=vec2i(0))&&all(c<vec2i(320))){
  atomicMax(&grid[u32(c.y*640+c.x)+select(0u,320u,mount)],id+1u);
 }
}
// Both layers come from the preceding step, before any actor is advanced.
struct MountedContact{pushXZ:vec2f,room:f32,jam:bool}
fn horseContact(p:vec2f,id:u32,scale:f32,fwd:vec2f)->MountedContact{
 var r=MountedContact(vec2f(0.),99.,false);
 let base=vec2i(floor((p-F[5].xy)/2.4))+160;
 for(var y= -2;y<=2;y++){for(var x= -2;x<=2;x++){
  let c=base+vec2i(x,y);if(any(c<vec2i(0))||any(c>=vec2i(320))){continue;}
  let h=atomicLoad(&grid[u32(c.y*640+c.x+320)]);
  if(h==0u||h==id+1u){continue;}
  let other=history[h-1u].root;let axis=dir(other.w);
  for(var j=0;j<2;j++){
   let e=p+fwd*select(-.8,.8,j==1)*scale-other.xz;
   let q=e-axis*clamp(dot(e,axis),-scale,scale);
   let d=length(q);let R=1.02*scale;
   if(d<R){
    let side=vec2f(axis.y,-axis.x)*sign(f32(id)-f32(h)+1.5);
    r.pushXZ+=select(side,q/max(d,.00001),d>.03)*(R-d)*.5;
   }
   if(d<.62*scale&&h-1u<id){r.jam=true;}
  }
  let v=other.xz-p;let a=dot(v,fwd);let sd=abs(dot(v,vec2f(fwd.y,-fwd.x)));
  if(a>0.&&sd<1.15*scale&&dot(axis,fwd)> -.3){r.room=min(r.room,a-2.7*scale);}
 }}
 return r;
}
fn repel(p:vec2f,id:u32,scale:f32,duel:bool)->vec2f{
 var pu=vec2f(0.);
 if(F[5].z<.5||any(abs(p-F[5].xy)>=vec2f(105.))){return pu;}
 for(var k=1;k>=0;k--){
  let horse=k!=0;
  let base=vec2i(floor((p-F[5].xy)/select(.75,2.4,horse)))+160;
  for(var y= -1;y<=1;y++){for(var x= -1;x<=1;x++){
   let c=base+vec2i(x,y);if(any(c<vec2i(0))||any(c>=vec2i(320))){continue;}
   let h=atomicLoad(&grid[u32(c.y*640+c.x+k*320)]);
   if(h==0u||h==id+1u){continue;}
   let other=history[h-1u].root;var diff=p-other.xz;let face=dir(other.w);
   if(horse){diff-=face*clamp(dot(diff,face),-1.2*scale,1.25*scale);}
   let l=length(diff);let r=select(.56,.74,horse)*scale;
   if(l<r){
    let v=select(vec2f(cos(f32(id)),sin(f32(id))),vec2f(face.y,-face.x),horse);
    let strength=select(.5*select(1.,.35,duel),select(1.,.5,duel),horse);
    pu+=select(v,diff/max(l,.000001),l>select(.02,.03,horse))*(r-l)*strength;
   }
  }}
 }
 return pu;
}
const OBH=vec2f(10.,9.);
fn signSide(x:f32)->f32{return select(1.,-1.,x<0.);}
fn obstacleAt(p:vec2f)->vec4f{
 let c=vec2i(floor((p-F[13].xy)*F[13].z));
 if(F[13].w<.5||any(c<vec2i(0))||any(c>=vec2i(textureDimensions(obstacles)))){return vec4f(60.,0.,99.,0.);}
 return textureLoad(obstacles,c,0);
}
fn campIn(p:vec2f,C:vec4f)->vec2f{
 let v=p-C.xy;return vec2f(v.x*C.w-v.y*C.z,dot(v,C.zw));
}
fn campOut(v:vec2f,C:vec4f)->vec2f{
 return C.xy+vec2f(C.w*v.x+C.z*v.y,C.w*v.y-C.z*v.x);
}
fn hit203(m:vec4f,p:vec2f)->i32{
 let side=abs(p.x)-10.>abs(p.y)-9.;
 if(!side&&p.y>0.&&abs(p.x)<1.85){return 2;}
 let col=select(select(m.z,m.x,p.y>0.),select(m.w,m.y,p.x>0.),side);
 let u=select(p.y,-p.y,p.x>0.);
 var k=select((select(-p.x,p.x,p.y>0.)+10.)*13./20.,(u+9.)*12./18.,side);
 if(m.x==16384.){k=select(select(-1.,(10.-p.x)*7./20.,p.y<0.),(u+9.)/6.,side);}
 if(k<0.||k>=13.){return 0;}
 return select(0,1,(u32(col)&(1u<<u32(floor(k))))!=0u);
}
fn gap203(o:vec4f,start203:vec2f,end203:vec2f)->bool{
 let m=F[160u+u32(o.z)-100u];if(all(m==vec4f(0.))){return false;}
 var a=start203;var b=end203;
 if(m.x==16384.){a=(a+vec2f(2.4,3.))*vec2f(10./5.6,9./2.4);b=(b+vec2f(2.4,3.))*vec2f(10./5.6,9./2.4);}
 let delta=b-a;let h=select(delta,vec2f(1e-8),delta==vec2f(0.));
 let l=(-OBH-a)/h;let r=(OBH-a)/h;let v=min(l,r);let w=max(l,r);
 let lo=max(v.x,v.y);let hi=min(w.x,w.y);
 if(lo>=hi||lo>1.||hi<0.||(lo<0.&&hi>1.)){return hit203(m,b)==1;}
 var A=2;var B=2;
 if(lo>=0.){A=hit203(m,a+delta*lo);}
 if(hi<=1.){B=hit203(m,a+delta*hi);}
 return A*B>0&&A+B<4;
}
fn outside(p:vec2f,o:vec4f,r:f32,seat203:bool)->vec2f{
 if(o.z<100.){return p;}
 let C=F[20+u32(o.z)-100];var v=campIn(p,C);let d=abs(v)-OBH-r;
 if(max(d.x,d.y)>=0.||(seat203&&gap203(o,v,v))){return p;}
 if(d.x>d.y){v.x=signSide(v.x)*(OBH.x+r);}else{v.y=signSide(v.y)*(OBH.y+r);}
 return campOut(v,C);
}
fn treeCenter(p:vec2f)->vec2f{return (floor((p-F[13].xy)*F[13].z)+.5)/F[13].z+F[13].xy;}
fn adjust(f:vec2f,previous:vec2f,yaw:f32,home:bool,seed:f32,motion:f32,k:u32)->vec2f{
 let margin=select(1.1,2.5,k==4u);
 let o=obstacleAt(f);
 if(o.z>=100.){
  let C=F[20+u32(o.z)-100];var v=campIn(f,C);
  if(!gap203(o,campIn(previous,C),v)){let dif=abs(v)-OBH;let m=max(dif.x,dif.y);let xa=dif.x>dif.y;
  if(home&&m<0.){
   if(m> -2.||k==3u||k==4u){
    let pad=margin+min(-m,2.6)*.8;
    if(xa){v.x=signSide(v.x)*(OBH.x+pad);}else{v.y=signSide(v.y)*(OBH.y+pad);}
   }else{
    var r=length(v);if(r<.2){v=dir(seed*40.)*.5;r=.5;}
    v=clamp(v*(3.5+r*.62)/r,vec2f(-8.7,-7.7),vec2f(8.7,7.7));
   }
  }else if(m<margin){
   if(m<0.){
    let w=vec2f(cos(yaw),-sin(yaw));var l=vec2f(w.x*C.w-w.y*C.z,dot(w,C.zw));let z=campIn(previous,C);
    let approach=dot(z,l);l*=signSide(select(dot(v,l),approach,abs(approach)>2.&&length(z)<24.));
    let B=OBH+margin+2.4*seed;var r=1e9;
    if(abs(l.x)>.05){r=(signSide(l.x)*B.x-v.x)/l.x;}
    if(abs(l.y)>.05){r=min(r,(signSide(l.y)*B.y-v.y)/l.y);}v+=l*r;
   }else if(xa){v.x=signSide(v.x)*(OBH.x+margin);}else{v.y=signSide(v.y)*(OBH.y+margin);}
  }
  if(v.y>OBH.y&&v.y<OBH.y+5.&&abs(v.x)<2.6){v.x=signSide(v.x)*(2.6+abs(v.x)*.5);}
  var e=vec2f(abs(v.x)-5.,v.y-OBH.y-1.5);let r=length(e);
  if(r<margin+.5){e*=(margin+.5)/max(r,.01);v=vec2f(signSide(v.x)*(5.+e.x),OBH.y+1.5+abs(e.y));}
  let result=campOut(v,C);if(distance(result,f)>.02){return result;}}
 }
 if(motion<.5&&o.x<4.){
  let g=dir(o.y);let d=o.x+dot(g,f-(floor((f-F[13].xy)*F[13].z)+.5)/F[13].z-F[13].xy);
  if(d<1.5&&d> -36.){return f+g*(2.-d+2.*seed)*(1.-smoothstep(.15,.5,motion));}
 }
 return f;
}
fn cutCamp(a:vec2f,b:vec2f,e:f32)->bool{
 let v=b-a;let d=select(v,vec2f(1e-5),abs(v)<vec2f(1e-5));
 let start=(-(OBH+e)-a)/d;let last=(OBH+e-a)/d;
 let lo=min(start,last);let hi=max(start,last);
 return max(max(lo.x,lo.y),0.)<min(min(hi.x,hi.y),1.);
}
fn viaCamp(o:vec4f,p:vec2f,goal:vec2f,m:f32)->vec2f{
 if(o.z<100.){return goal;}
 let C=F[20u+u32(o.z)-100u];let q=campIn(p,C);let g=campIn(goal,C);
 if(gap203(o,q,g)){return goal;}
 let inside=all(abs(q)<OBH);let enter=all(abs(g)<OBH);let big=m>1.;let e=select(.4,1.9,big);
 if(big&&!(inside&&enter)){
  let x=clamp(q.x,-.6,.6);let ax=abs(q.x);
  if(ax<1.9&&q.y>6.5&&q.y<11.3){return campOut(vec2f(x,select(12.6,5.,enter)),C);}
  if(inside){let w=1.-smoothstep(1.9,3.1,ax);return campOut(vec2f(x*w,3.5+9.1*w),C);}
  if(enter&&ax<1.3&&q.y>0.&&q.y<15.){return campOut(vec2f(x,5.),C);}
 }
 if(inside){
  if(enter){return goal;}
  return campOut(select(vec2f(clamp(q.x,-1.3,1.3),7.4),vec2f(clamp(q.x,-1.4,1.4),10.8),abs(q.x)<1.7&&q.y>6.5),C);
 }
 var t=g;
 if(enter){
  if(!big&&abs(q.x)<1.7&&q.y>0.&&q.y<11.5){return campOut(vec2f(clamp(q.x,-1.4,1.4),7.),C);}
  t=select(vec2f(clamp(q.x,-1.4,1.4),10.6),vec2f(0.,12.9),big);
 }
 if(!cutCamp(q,t,e)){return select(goal,campOut(t,C),enter);}
 var score=1e9;
 var best=select(vec2f(q.x,signSide(q.y)*(OBH.y+m)),vec2f(signSide(q.x)*(OBH.x+m),q.y),abs(q.x)-OBH.x>abs(q.y)-OBH.y);
 for(var j=0;j<4;j++){
  let corner=vec2f(select(1.,-1.,j%2==0),select(1.,-1.,j<2))*(OBH+m);
  if(cutCamp(q,corner,e)){continue;}
  let cost=distance(q,corner)+distance(corner,t)+select(0.,20.,cutCamp(corner,t,e));
  if(cost<score){score=cost;best=corner;}
 }
 return campOut(best,C);
}
fn obBlock(p:vec2f,p0:vec2f,o:vec4f,r:f32)->vec2f{
 if(o.z>=100.){
  let C=F[20+u32(o.z)-100];let a=campIn(p0,C);let b=campIn(p,C);
  if(gap203(o,a,b)){return p;}
  if(abs(b.x)<1.85&&b.y>6.){return p;}
  if(r>1.&&abs(a.x)<=1.85&&a.y>OBH.y-r&&a.y<OBH.y+r){
   let nx=clamp(b.x,-1.85,1.85);if(nx==b.x){return p;}return campOut(vec2f(nx,b.y),C);
  }
  if(all(abs(a)<OBH)){
   let n=clamp(b,vec2f(r)-OBH,OBH-r);if(all(n==b)){return p;}return campOut(n,C);
  }
  return outside(p,o,r,false);
 }
 if(o.z<50.){
  let c=treeCenter(p0)+o.zw;let e=p-c;let l=length(e);
  if(l<r+.3&&l>.0001){return c+e/l*(r+.3);}
 }
 return p;
}
// Bamboo fences share the game's eight vec4s and the two row bit masks per site.
// Read the integer bytes as raw bits, never as floating-point values.
struct Fence{site:vec4f,rows:vec4f,par:vec4f,span:vec4f,bits:vec2u}
fn fencePick(p:vec2f)->Fence{
 let e=abs(p-F[88].xy);let second=F[88].z!=0.&&max(e.x,e.y)<330.;
 let i=select(84u,88u,second);
 let mask=bitcast<vec4u>(F[92]);
 return Fence(F[i],F[i+1u],F[i+2u],F[i+3u],select(mask.xy,mask.zw,second));
}
fn fenceSpace(f:Fence,p:vec2f)->vec2f{
 let d=p-f.site.xy;let q=vec2f(dot(d,vec2f(-f.site.w,f.site.z)),dot(d,f.site.zw));
 if(f.par.y!=3.){return q;}
 let b=bend91(q);return vec2f(b.x,b.y-b.x*b.x/f.par.x);
}
fn fenceK(f:Fence,q:vec2f)->f32{return q.y+select(0.,q.x*q.x/f.par.x,f.par.y==3.);}
fn fromFence(f:Fence,p0:vec2f)->vec2f{
 var p=p0;
 if(f.par.y==3.&&abs(p.x)>88.){
  let t=0.4547+(abs(p.x)-88.)/20.0000;let l=20.0000+p.y+p.x*p.x/f.par.x;
  p=vec2f(select(1.,-1.,p.x<0.)*(79.2158+l*sin(t)),(-39.4788)+l*cos(t));
 }
 return f.site.xy+vec2f(-f.site.w,f.site.z)*p.x+f.site.zw*p.y;
}
fn fenceGap(f:Fence,j:i32,r:i32)->vec2f{
 let gate=j%max(1,i32(f.par.y))==0&&(f.par.y!=3.||(j> -10&&j<7));
 let mid=5.+15.*f32(j)+select((fract(f32(j*7+r*3+200)*.618)-.5)*5.,.4,gate);
 var width= -1.;
 let works=f.par.y==3.;
 if(gate){width=select(4.8,2.9,works&&r==0);}
 else if(j> -16&&j<16){if(((f.bits[r]>>u32(j+16))&1u)==1u){width=select(2.,7.7,works);}}
 return vec2f(mid,width);
}
const edge240I_S=array<vec4f,21>(vec4f(-2534.46,-1170.32,-2539.848,-1169.959),vec4f(-2539.848,-1169.959,-2546.034,-1169.543),vec4f(-2546.034,-1169.543,-2550.892,-1169.218),vec4f(-2550.892,-1169.218,-2557.078,-1168.802),vec4f(-2557.078,-1168.802,-2573.51,-1167.7),vec4f(-2573.51,-1167.7,-2582.923,-1168.288),vec4f(-2582.923,-1168.288,-2589.111,-1168.675),vec4f(-2589.111,-1168.675,-2598.524,-1169.263),vec4f(-2612.492,-1170.199,-2619.909,-1170.728),vec4f(-2619.909,-1170.728,-2626.093,-1171.17),vec4f(-2626.093,-1171.17,-2633.51,-1171.7),vec4f(-2633.51,-1171.7,-2656.987,-1177.015),vec4f(-2656.987,-1177.015,-2663.033,-1178.385),vec4f(-2663.033,-1178.385,-2686.51,-1183.7),vec4f(-2686.51,-1183.7,-2698.561,-1194.333),vec4f(-2698.561,-1194.333,-2703.21,-1198.435),vec4f(-2703.21,-1198.435,-2715.261,-1209.069),vec4f(-2716.832,-1219.656,-2699.51,-1247.7),vec4f(-2699.51,-1247.7,-2688.429,-1261.765),vec4f(-2688.429,-1261.765,-2684.591,-1266.635),vec4f(-2684.591,-1266.635,-2673.51,-1280.7));
const edge240O_S=array<vec4f,16>(vec4f(-2508.12,-1104.75,-2534.719,-1103.384),vec4f(-2534.719,-1103.384,-2540.911,-1103.066),vec4f(-2540.911,-1103.066,-2567.51,-1101.7),vec4f(-2567.51,-1101.7,-2593.913,-1102.5),vec4f(-2593.913,-1102.5,-2600.11,-1102.688),vec4f(-2600.11,-1102.688,-2626.513,-1103.488),vec4f(-2640.293,-1105.429,-2659.398,-1110.299),vec4f(-2659.398,-1110.299,-2665.405,-1111.83),vec4f(-2665.405,-1111.83,-2684.51,-1116.7),vec4f(-2684.51,-1116.7,-2713.51,-1129.7),vec4f(-2713.51,-1129.7,-2723.527,-1142.937),vec4f(-2723.527,-1142.937,-2727.269,-1147.881),vec4f(-2727.269,-1147.881,-2737.286,-1161.118),vec4f(-2744.601,-1172.981,-2772.51,-1229.7),vec4f(-2772.51,-1229.7,-2766.51,-1270.7),vec4f(-2766.51,-1270.7,-2728.51,-1346.7));
const edge240I_N=array<vec4f,3>(vec4f(-2520.66,-1406.51,-2561.51,-1481.7),vec4f(-2561.51,-1481.7,-2613.51,-1551.7),vec4f(-2613.51,-1551.7,-2647.51,-1594.7));
const edge240O_N=array<vec4f,2>(vec4f(-2481.1,-1440.15,-2493.51,-1497.7),vec4f(-2493.51,-1497.7,-2515.51,-1554.7));
fn clip240(a:vec2f,b:vec2f,pad:f32)->vec2f{
 if(F[87].x> -399.||F[84].z==0.){return b;}
 let Fbits=bitcast<vec4u>(F[92]).xy;
 let lo=min(a,b)-vec2f(pad);let hi=max(a,b)+vec2f(pad);var q=b;
if(all(hi>=vec2f(-2716.932,-1280.8))&&all(lo<=vec2f(-2534.36,-1167.6))){
 for(var i=0;i<21;i++){
  if(i==1&&(Fbits[0]&1048576u)!=0u){continue;}
  if(i==3&&(Fbits[0]&2097152u)!=0u){continue;}
  if(i==6&&(Fbits[0]&8388608u)!=0u){continue;}
  if(i==9&&(Fbits[0]&16777216u)!=0u){continue;}
  if(i==12&&(Fbits[0]&33554432u)!=0u){continue;}
  if(i==15&&(Fbits[0]&134217728u)!=0u){continue;}
  if(i==19&&(Fbits[0]&67108864u)!=0u){continue;}
  let e=edge240I_S[i];
  let d=e.zw-e.xy; let v=normalize(d); let n=vec2f(v.y,-v.x);
  let h=dot(a-e.xy,n); let g=dot(q-e.xy,n);
  if(h*g>0.&&abs(g)>=pad){continue;}
  var t=1.;if(h*g<=0.&&h!=g){t=h/(h-g);}
  let u=dot(mix(a,q,t)-e.xy,v);if(u< -.01||u>length(d)+.01){continue;}
  let s=select(1.,-1.,h<0.);q+=n*(s*pad-g);
 }
}
if(all(hi>=vec2f(-2772.61,-1346.8))&&all(lo<=vec2f(-2508.02,-1101.6))){
 for(var i=0;i<16;i++){
  if(i==1&&(Fbits[1]&33554432u)!=0u){continue;}
  if(i==4&&(Fbits[1]&67108864u)!=0u){continue;}
  if(i==7&&(Fbits[1]&134217728u)!=0u){continue;}
  if(i==11&&(Fbits[1]&536870912u)!=0u){continue;}
  let e=edge240O_S[i];
  let d=e.zw-e.xy; let v=normalize(d); let n=vec2f(v.y,-v.x);
  let h=dot(a-e.xy,n); let g=dot(q-e.xy,n);
  if(h*g>0.&&abs(g)>=pad){continue;}
  var t=1.;if(h*g<=0.&&h!=g){t=h/(h-g);}
  let u=dot(mix(a,q,t)-e.xy,v);if(u< -.01||u>length(d)+.01){continue;}
  let s=select(1.,-1.,h<0.);q+=n*(s*pad-g);
 }
}
if(all(hi>=vec2f(-2647.61,-1594.8))&&all(lo<=vec2f(-2520.56,-1406.41))){
 for(var i=0;i<3;i++){
  let e=edge240I_N[i];
  let d=e.zw-e.xy; let v=normalize(d); let n=vec2f(v.y,-v.x);
  let h=dot(a-e.xy,n); let g=dot(q-e.xy,n);
  if(h*g>0.&&abs(g)>=pad){continue;}
  var t=1.;if(h*g<=0.&&h!=g){t=h/(h-g);}
  let u=dot(mix(a,q,t)-e.xy,v);if(u< -.01||u>length(d)+.01){continue;}
  let s=select(1.,-1.,h<0.);q+=n*(s*pad-g);
 }
}
if(all(hi>=vec2f(-2515.61,-1554.8))&&all(lo<=vec2f(-2481.0,-1440.05))){
 for(var i=0;i<2;i++){
  let e=edge240O_N[i];
  let d=e.zw-e.xy; let v=normalize(d); let n=vec2f(v.y,-v.x);
  let h=dot(a-e.xy,n); let g=dot(q-e.xy,n);
  if(h*g>0.&&abs(g)>=pad){continue;}
  var t=1.;if(h*g<=0.&&h!=g){t=h/(h-g);}
  let u=dot(mix(a,q,t)-e.xy,v);if(u< -.01||u>length(d)+.01){continue;}
  let s=select(1.,-1.,h<0.);q+=n*(s*pad-g);
 }
}
return q;
}
fn fenceOpen(f:Fence,r:i32,x:f32,spanX:f32)->bool{
 if(f.span.x< -399.&&x>select(65.,125.,r==1)){return true;}
 if(abs(x)>spanX+1.6){return true;}
 let j=i32(round((x-5.)/15.));
 for(var i=j-1;i<=j+1;i++){let gap=fenceGap(f,i,r);if(abs(x-gap.x)<gap.y){return true;}}
 return false;
}

// Both sites: test the whole shortcut against both arcs, including broken panels.
fn stop159(a:vec2f,raw240:vec2f,pad:f32)->vec2f{
 let b=clip240(a,raw240,pad);
 if(F[84].z==0.){return b;}
 let span=abs(b-a);
 if(any(abs(a-F[84].xy)>span+vec2f(260.))&&any(abs(a-F[88].xy)>span+vec2f(145.))){return b;}
 let w=fencePick(a);
 if(w.site.z==0.){return b;}
 let u=fenceSpace(w,a);let v=fenceSpace(w,b);
 if(w.par.y==3.&&max(abs(u.x),abs(v.x))>80.){
  let L=distance(a,b);let n=select(12,1,L<9.);var o=u;
  for(var s=1;s<=n;s++){
   let q=fenceSpace(w,mix(a,b,f32(s)/f32(n)));
   if(abs(q.x-o.x)<50.&&min(abs(q.x),abs(o.x))<w.par.w){
    for(var i=0;i<2;i++){
     let row=select(w.rows.xy,w.rows.zw,i==1);let k0=fenceK(w,o)-row.x;let k1=fenceK(w,q)-row.x;
     if(k0*k1>=0.){continue;}
     let h=k0/(k0-k1);if(fenceOpen(w,i,mix(o.x,q.x,h),row.y)){continue;}
     return mix(a,b,max(0.,(f32(s-1)+h)/f32(n)-pad/max(L,.001)));
    }
   }
   o=q;
  }
  return b;
 }
 if(min(u.x,v.x)>w.par.w||max(u.x,v.x)< -w.par.w||min(u.y,v.y)>w.span.w||max(u.y,v.y)<w.span.z){return b;}
 let d=v-u;let A=d.x*d.x/w.par.x;let B=d.y+2.*u.x*d.x/w.par.x;
 var hit=2.;
 for(var i=0;i<2;i++){
  let row=select(w.rows.xy,w.rows.zw,i==1);
  let C=u.y-row.x+u.x*u.x/w.par.x;
  let disc=B*B-4.*A*C;if(disc<=0.){continue;}
  let q= -.5*(B+signSide(B)*sqrt(disc));
  for(var j=0;j<2;j++){
   var t=0.;
   if(j==0){if(q==0.){continue;}t=C/q;}else{if(A==0.){continue;}t=q/A;}
   if(t>0.&&t<=1.&&t<hit&&!fenceOpen(w,i,u.x+d.x*t,row.y)){hit=t;}
  }
 }
 if(hit>1.){return b;}
 return mix(a,b,max(0.,hit-pad/max(length(d),.001)));
}
fn fenceVia(f:Fence,p:vec2f,dst:vec2f)->vec2f{
 let a=fenceSpace(f,p);var b=fenceSpace(f,dst);let ak=fenceK(f,a);
 if(abs(a.x)>f.par.z||ak<f.span.x||ak>f.span.y){return dst;}
 if(f.par.y==3.&&max(abs(a.x),abs(b.x))>80.){
  let v=dst-p;b=fenceSpace(f,p+v*min(1.,40./max(length(v),.01)));
  if(abs(b.x-a.x)>60.){return dst;}
 }
 var best=9.;var waypoint=dst;
 for(var r=0;r<2;r++){
  let row=select(f.rows.xy,f.rows.zw,r==1);
  let k0=a.y-row.x+a.x*a.x/f.par.x;let k1=b.y-row.x+b.x*b.x/f.par.x;
  if(k0*k1>=0.||abs(k0)>30.){continue;}
  let t=k0/(k0-k1);let mid=mix(a.x,b.x,t);
  if(t>best||fenceOpen(f,r,mid,row.y)){continue;}
  best=t;let j0=i32(round((mid-5.)/15.));var gap=vec2f(0.,-1.);var cost=1e9;
  for(var j=j0-3;j<=j0+3;j++){
   let v=fenceGap(f,j,r);let w=abs(a.x-v.x)+.8*abs(b.x-v.x);
   if(v.y>0.&&w<cost&&abs(v.x)<row.y&&(f.span.x> -399.||v.x<select(65.,125.,r==1))){cost=w;gap=v;}
  }
  if(gap.y<0.){continue;}
  let g=signSide(k0);var e=vec2f(gap.x,g*1.5);
  if(abs(a.x-gap.x)<gap.y-.25){e=vec2f(clamp(a.x,gap.x-gap.y+.5,gap.x+gap.y-.5),-g*3.);}
  waypoint=fromFence(f,vec2f(e.x,row.x-e.x*e.x/f.par.x+e.y));
 }
 return waypoint;
}
fn fenceBlock(f:Fence,p0:vec2f,raw240:vec2f,radius:f32)->vec2f{
 let p=clip240(p0,raw240,radius);
 let a=fenceSpace(f,p0);var b=fenceSpace(f,p);
 let bk=fenceK(f,b);var mv=vec2f(0.);let wing=f.par.y==3.&&abs(b.x)>88.;
 if(abs(b.x)>f.par.w||bk<f.span.z||bk>f.span.w||abs(b.x-a.x)>40.){return p;}
 for(var r=0;r<2;r++){
  let row=select(f.rows.xy,f.rows.zw,r==1);
  let k0=a.y-row.x+a.x*a.x/f.par.x;let k1=b.y-row.x+b.x*b.x/f.par.x;
  if(k0*k1>=0.&&abs(k1)>=radius){continue;}
  if(fenceOpen(f,r,b.x,row.y)&&(k0*k1>=0.||fenceOpen(f,r,mix(a.x,b.x,k0/(k0-k1)),row.y))){continue;}
  let g=2.*b.x/f.par.x;let m=(signSide(k0)*radius-k1)/select(1.+g*g,1.,wing);var nn=vec2f(g,1.);
  if(wing){let t=0.4547+(abs(b.x)-88.)/20.0000;nn=vec2f(select(1.,-1.,b.x<0.)*sin(t),cos(t));b.y+=m;}else{b+=nn*m;}
  mv+=nn*m;
 }
 return p+vec2f(-f.site.w,f.site.z)*mv.x+f.site.zw*mv.y;
}
fn rearClip(h:f32,front:bool)->f32{
 if(front){
  if(h<.2){return CL_yThrust;}if(h<.34){return CL_yBeat;}if(h<.52){return CL_yGuard;}
  if(h<.68){return CL_yWary;}if(h<.77){return CL_yFlinch;}if(h<.86){return CL_yJostle;}
  return select(CL_yPoint,CL_yShout,h<.93);
 }
 if(h<.2){return CL_yGuard;}if(h<.38){return CL_yWary;}if(h<.5){return CL_yShout;}
 if(h<.62){return CL_yJostle;}if(h<.72){return CL_yPant;}if(h<.8){return CL_yFlinch;}
 if(h<.88){return CL_yPoint;}return select(-1.,CL_yWipe,h<.95);
}
fn duelIdx(h:f32,pairing:f32)->u32{
 if(pairing<=.5){if(h<.38){return 8u;}return select(4u,1u,h<.62);}
 if(h<.22){return 7u;}if(h<.4){return 5u;}if(h<.6){return 6u;}if(h<.76){return 3u;}
 if(h<.86){return 4u;}if(h<.94){return 8u;}return 1u;
}
fn banner191(p:vec2f,g:f32,seed:f32,eye:vec3f,subj:vec2f)->vec2f{
 let width=length(eye.xy);let dir=eye.xy/max(.001,width);let right=vec2f(-dir.y,dir.x);
 let ix=floor(-eye.z/64.);let depth= -eye.z-64.*ix;
 if(g<0.&&abs(g+ix%128.)<.25){return subj+dir*depth+right*width*select(1.,-1.,ix>=128.);}
 let rel=p-subj;let z=dot(dir,rel);let x=dot(right,rel);
 let pad=clamp(depth*.55,5.,10.);
 let r=length(vec2f(x,max(0.,z)));
 if(r>=pad+2.||z< -pad*2.4){return p;}
 let phase=fract(seed*37.7);
 let side=select(-1.,1.,phase>.76);
 let target191=subj+dir*(depth*(1.04+phase*.42))+right*(side*width*(.95+.48*phase));
 let mix191=(1.-smoothstep(pad,pad+2.,r))*smoothstep(-pad*2.4,-pad*1.8,z);
 return mix(p,target191,mix191);
}

// Only project110 uses previous192. Grid is bound at 6 in scatter/advance instead.
@group(0) @binding(6) var<storage,read_write> previous192:array<Pose>;
// In this pass binding 5 is a display-only destination, never read by scatter.
@compute @workgroup_size(64) fn project110(@builtin(global_invocation_id) tid:vec3u){
 let id=tid.x;
 if(id>u32(F[1].z)){return;}
 // Preserve the previous display root before overwriting it, including cut exit.
 if(F[15].w>0.5&&id<u32(F[1].z)){
  let k192=u32(inst[2u*id+1u].z)%16u;
  if(k192==6u||k192>=8u){previous192[id].root=history[id].root;}
 }
 var v=nowPose[id];
 if(id<u32(F[1].z)&&v.p1.x>0.&&v.p1.y>0.){
  let g=inst[2u*id+1u].x;
  if(g>=0.){
   let shift=roster[u32(F[9].y)+u32(g)].zw;
   if(dot(shift,shift)>1e-8){v.root=root(v.root.xz+shift,v.root.w);}
  }
  if(F[15].z<0.&&F[15].z>=-32.&&g==2.*F[15].z&&u32(inst[2u*id+1u].z)%16u>=8u){
   v.root=root(F[15].xy,v.root.w);
  }else if(F[15].z< -63.){
   let info191=inst[2u*id+1u];let kind191=u32(info191.z)%16u;
   if(kind191==6u||kind191>=8u){
    let moved191=banner191(v.root.xz,g,info191.w,F[15].xyz,F[14].xy);
    if(any(moved191!=v.root.xz)){v.root=root(moved191,v.root.w);}
   }
  }
 }
 history[id]=v;
}
@compute @workgroup_size(64) fn advance(@builtin(global_invocation_id) tid:vec3u){
 let id=tid.x;if(id>=u32(F[1].z)){return;}
 // Stamped by advance, consumed by the actual two selection pipelines. The extra
 // slot is outside the ID range, including when Rt is a multiple of 64.
 if(id==0u){nowPose[u32(F[1].z)]=Pose(F[158],F[7],F[4]);}
 let a=inst[id*2u];let b=inst[id*2u+1u];let k=u32(b.z)%16u;
 let seed=b.w;let scale=F[10u+k/4u][k%4u];let clock=F[7].x;let dt=F[7].y;
 let rate=F[7].z;let crowd=F[1].w>.5;let cam=F[4].xyz;
 var s=history[id];var snap=F[9].w>.5||s.p1.x<=0.;
 nowPose[id]=Pose(vec4f(0.,-500.,0.,0.),vec4f(0.),vec4f(0.));
 let lead=b.x<0.;let g=u32(max(0.,b.x));let mount=k==4u||(k==7u&&lead);
 var vis=true;var goal=Goal();var st=vec4f(0.);var D=vec4f(0.);var d1=vec4f(0.);
 var hata91=0.;
 if(lead){
  let ix=u32(-b.x-1.);
  if(k==7u&&abs(f32(ix)-F[157].x)<.5&&F[157].y>.5){
   nowPose[id]=agent(s,u32(F[157].y+.5)-1u,k,seed,scale,true);return;
  }
  if(ix>=64u){return;}
  let l=F[93u+ix];goal.p=l.xy+rot(a.xy,l.z);goal.yaw=l.z;hata91=floor(l.w*.5);goal.ex=l.w-2.*hata91;vis=goal.ex>.01;
 }else{
  let ag=roster[u32(F[9].y)+g];
  if(ag.x>.5&&i32(ag.x+.5)-1+i32(id)-i32(ag.y+.5)>=0){
   let slot=u32(ag.x+.5)-1u+id-u32(ag.y+.5);
   nowPose[id]=agent(s,slot,k,seed,scale,false);return;
  }
  goal=unitPose(g,a,b);if(goal.act<0.){return;}
  st=roster[u32(F[8].w)+g];D=roster[u32(F[9].x)+g*2u];d1=roster[u32(F[9].x)+g*2u+1u];
 }
 let press94=st.z>.3;var f=goal.p;var yaw=goal.yaw;var ex=goal.ex;
 let banner253=lead&&k>=8u&&id>0u&&id==u32(F[159].z)&&F[14].z<=0.;
 if(banner253&&!snap&&rate>1.){
  let rider253=history[id-1u];
  if(rider253.p1.x>0.){f=mix(f,rider253.root.xz+rot(a.xy,rider253.root.w),smoothstep(1.,3.,rate));}
 }
 let subject=F[14].xyz;
 if(lead&&k>=8u&&F[15].z>= -63.&&subject.z>1.92&&subject.z<1.98&&distance(f,subject.xy)<5.){
  let bk=normalize(subject.xy-cam.xz);f=subject.xy+bk*9.+vec2f(bk.y,-bk.x)*4.6;
 }
 if(!lead&&subject.z>0.&&!(k==6u&&F[15].z< -63.)){
  let eye=F[15].xyz;let view=select(cam.xz,eye.xy,eye.z>.5)-subject.xy;let delta=f-subject.xy;
  let al=clamp(dot(delta,view)/max(.01,dot(view,view)),0.,1.);
  let rr=subject.z+select(select(.4,1.7,k==6u&&subject.z>1.92),1.5,k==4u)-.5*(1.-al);let dist=length(delta-al*view);
  ex*=select(smoothstep(rr,rr+.25,dist),step(rr+.1,dist),eye.z>.5);
 }
 let len=dot(D.zw,D.zw);let contact=st.x>.3&&len>.2;
 if(len<.2){f+=D.xy;}
 if(!lead){
 if(!contact){f=adjust(f,select(s.root.xz,f,snap),yaw,st.w>.5,seed,goal.act,k);}
 yaw+=a.z*select(select(.3,1.,goal.act<.05),mix(1.,.3,smoothstep(0.,.3,goal.act)),crowd);
 }
 let P4=3.3+1.6*fract(seed*17.3);let wave=clock+seed*40.;let hs=hash2(floor(wave/P4),seed*971.);
 let t4=modulo(wave,P4)/P4*4.;let idx=floor(fract(b.z)*256.+.5);
 var clipId= -1.;var ct=0.;var style=sets[k];var duel=false;var rear=false;var hold=false;
 var readyRange=1.2*scale;
 if(contact){
  let axis=normalize(D.zw);let dc=select(-axis,axis,d1.z<.5);let lat=vec2f(dc.y,-dc.x);
  if((k<3u||k==5u)&&idx<d1.x-.5){
   let ps=fract(d1.y*.618+idx*.37);let period=17.+4.*fract(ps*7.3);
   let tt=clock+ps*period*3.;let cycle=floor(tt/period);let t=tt-cycle*period;
   let h=hash2(cycle+d1.y,idx*3.1);let hp=hash2(cycle-1.+d1.y,idx*3.1);
   let h2=hash2(cycle*1.7+d1.y,idx+9.);let h3=hash2(cycle+3.,idx*5.+d1.y);
   duel=true;let A=(h<.5)==(d1.z<.5);let lost=(hp<.5)!=(d1.z<.5);
   let du=duelIdx(h2,d1.w);let action=DUELS[du];
   var c=D.xy+lat*((modulo(idx,3.)-1.)*5.4+(h3-.5)*1.6)+dc*((floor(idx/3.)-1.)*5.1+(h2-.5)*1.4);
   c=outside(c,obstacleAt(c),3.4,true);
   let pre=1.-smoothstep(1.,2.5,t);
   let ax=rot(select(dc,-dc,h<.5),(h3-.5)*1.3+pre*(h3-.5)*1.7);
   f=c+ax*(action.z*.5+pre*.7)*scale*select(1.,-1.,A);
   yaw=heading(select(-ax,ax,A));readyRange=1.6*scale;
   let fw=dir(yaw);
   style=select(array<f32,9>(5.,5.,0.,0.,5.,0.,0.,0.,5.)[du],array<f32,9>(5.,5.,0.,5.,5.,0.,0.,0.,5.)[du],A);
   let guardClip=select(CL_yGuard,CL_kGuard,style>4.5);
   if(t<2.6){
    clipId=guardClip;ct=t-2.6+4.;
    if(lost){
     if(t<dt*2.+.03){
      let loc=D.xy+axis*(9.5+2.*h3)*1.05+lat*((h2-.5)*10.);
      s.root=vec4f(loc.x,s.root.y,loc.y,heading(-axis));snap=false;s.p2.z=0.;s.p1.z=1.;s.p1.x=2.;
     }
     ex*=smoothstep(0.,.5,t);
    }
   }else if(t<10.6){clipId=select(action.y,action.x,A);ct=t-2.6;hold=(!A&&(du==5u||ct>4.5));}
   else if(A){
    let offset=fw*action.w*scale;if(t-dt<10.6){s.root.x+=offset.x;s.root.z+=offset.y;}
    f+=offset;ct=t-2.6-8.;clipId=guardClip;
    if(h3<.35&&ct<4.){clipId=select(CL_yShout,CL_kShout,style>4.5);}
    else if(h3>.62&&ct<4.&&style<1.){clipId=CL_yPant;}
   }else if(du==5u){
    if(t-dt<10.6){s.root.x+=fw.x*DS5*scale;s.root.z+=fw.y*DS5*scale;s.root.w+=2.93;s.p2.z=0.;}
    f=D.xy+axis*17.+lat*((h2-.5)*12.);yaw=heading(axis);clipId= -1.;style=sets[k];
    ex*=1.-smoothstep(period-2.,period-1.,t);
   }else{clipId=action.y;ct=8.;hold=true;ex*=1.-smoothstep(period-1.1,period-.1,t);}
   if(crowd&&!snap){
    let onClip=abs(s.p2.x-clipId)<.4&&s.p2.z>.1;let ld=distance(f,s.root.xz);
    if(!onClip&&(ld>2.*scale||(t>3.5&&t<10.6))){
     duel=false;hold=false;rear=F[9].w<.5;readyRange=1.2*scale;clipId=select(guardClip,-1.,ld>2.*scale);ct=clock;
    }
   }
  }else if(k==4u&&d1.x>.5&&idx<d1.x-.5){
   // Horsemen in pairs, right side to right side, trading blows. One of some pairs goes down with his horse.
   let ps=fract(d1.y*.618+idx*.37);let period=16.;let tt=clock+ps*period*3.;let cycle=floor(tt/period);let t=tt-cycle*period;
   let h=hash2(cycle+d1.y,idx*3.1);let h3=hash2(cycle+3.,idx*5.+d1.y);let A=d1.z<.5;
   let c=D.xy+lat*((modulo(idx,5.)-2.)*7.2+(h3-.5)*1.8)+dc*((floor(idx/5.)-1.5)*7.4+(h-.5)*1.8);
   let ax=rot(dc,(h3-.5)*1.5);let side94=vec2f(ax.y,-ax.x);let sg=select(1.,-1.,A);
   f=c+ax*sg*1.25*scale+side94*sg*(-.72)*scale;yaw=heading(-ax*sg);duel=true;readyRange=2.6*scale;
   let n94=floor(t/2.4);let u94=t-2.4*n94;let lost94=h<.42;let mine=(h<.42&&(hash2(cycle,idx+d1.y*2.)<.5)==A);
   let first94=(hash2(n94+cycle*7.,idx+d1.y)<.5)==A;let kd=hash2(n94*3.1+cycle,idx*2.3+d1.y);
   clipId=select(select(CL_kbUke,CL_kbNoke,kd>.62),select(select(CL_kbTsuki,CL_kbNagi,kd>.36),CL_kbUchi,kd>.7),first94);ct=u94;
   if(lost94&&t>=7.2+.8){if(mine){clipId=select(CL_hDown,CL_hHit,h3<.5);ct=t-8.;hold=true;ex*=1.-smoothstep(period-1.6,period-.2,t);}
    else if(t<9.6){clipId=CL_kbTsuki;ct=t-7.2;}else{clipId=select(CL_kbUchi,CL_hRear,h3>.6);ct=min(3.9,t-9.6);}}
   if(t<.6&&!snap&&s.p2.z>.3&&(abs(s.p2.x-CL_hDown)<.4||abs(s.p2.x-CL_hHit)<.4)){let loc=D.xy+axis*(15.+5.*h3)+lat*((h-.5)*20.);s.root=vec4f(loc.x,s.root.y,loc.y,heading(-axis));s.p2=vec4f(0.,0.,0.,s.p2.w);s.p1.y=0.;s.p1.z=2.;ex=0.;}
  }else if(k==4u){
   if(idx<select(5.5,12.5,d1.x>.5)+d1.x){
    let th=clock*.44+idx*1.0472+d1.y*2.+select(3.1,0.,d1.z<.5);let cs=cos(th);
    f=D.xy+axis*(11.2+sin(th)*(2.+5.5*smoothstep(.62,.95,abs(cs))))+lat*cs*19.;readyRange=0.;
   }else{rear=true;f+=axis*17.;yaw=heading(-axis)+(seed-.5)*.5;readyRange=1.6;if(hs<.10){clipId=CL_hRear;}ct=t4;}
  }else{
   rear=true;
   f=D.xy+axis*(14.6+(4.5-a.y)*.95+(seed-.5)*select(1.1,1.9,crowd))+select(-1.,1.,d1.z<.5)*lat*(a.x*1.08+(fract(seed*9.7)-.5)*select(.5,.9,crowd));
   yaw=heading(-axis)+(seed-.5)*.5;
   if(k==0u||k==5u){clipId=rearClip(hs+select(.1*(fract(seed*3.9)-.5),-.08,k==5u),a.y>1.);ct=t4;}
   else if(k==1u){clipId=CL_teppo;ct=modulo(clock+seed*1.6+floor(a.y*.6)*3.+d1.y,9.);}
   else if(k==2u){clipId=CL_yumi;ct=modulo(clock+seed*2.2+d1.y,6.);}
  }
 }else if(st.y>.3&&k==1u){clipId=CL_teppo;ct=modulo(clock+seed*1.6+floor(a.y*.6)*3.+b.x,9.);}
 else if(st.x>.3&&k==2u){clipId=CL_yumi;ct=modulo(clock+seed*2.2,6.);}
 else if(st.z>.3&&(k==0u||k==5u)){
  clipId=select(select(CL_yShout,CL_yPoint,hs<.84),select(select(CL_yJostle,CL_yWary,hs<.62),CL_yGuard,hs<.42),hs<.74);ct=t4;
 }else if((k==0u||k==5u)&&hs<.16){clipId=select(CL_yMop,CL_yLean,hs<.09);ct=t4;}
 else if(k==4u&&!press94&&hs>.985){clipId=CL_hRear;ct=t4;}
 if(k==6u&&fract(seed*31.7)<.7&&!lead){
  let fl= -roster[u32(F[8].x)+3u*g+2u].w;
  if(fl>0.){
   ct=(fl-2.*(1.-F[6].x)-24.*fract(seed*7.9))/5.;
   if(ct>0.){if(!snap){f=s.root.xz;}yaw=s.root.w;clipId=CL_dNob;hold=true;ex*=1.-smoothstep(9.,12.,ct);}
  }
 }
 let routing=goal.run.w>0.&&crowd&&!snap;
 if(rear&&contact&&!((k<3u||k==5u)&&idx<d1.x-.5)){
  f=adjust(f,select(s.root.xz,f,snap),heading(-normalize(D.zw)),false,seed,1.,k);
 }
 if(routing){
  let h=goal.run.xy;let e=f-s.root.xz;let al=dot(e,h);let side=e-h*al;
  clipId= -1.;readyRange=1.2*scale;duel=false;hold=false;
  f=select(s.root.xz,s.root.xz+side*min(1.,2.5/max(length(side),.01))+h*clamp(al,goal.run.w/1.6,9.),goal.run.z>0.);
 }
 let obTest=F[13].w>.5&&!snap&&!duel&&!hold;
 var ob=vec4f(0.);if(obTest){ob=obstacleAt(s.root.xz);}
 if(obTest&&ob.z>=100.){
  if(routing){
   let h=normalize(f-s.root.xz+.0001);let w=viaCamp(ob,s.root.xz,s.root.xz+h*26.,select(1.,2.5,k==4u))-s.root.xz;
   f=s.root.xz+w*min(1.,distance(f,s.root.xz)/max(length(w),.01));
  }else if(!mount){f=viaCamp(ob,s.root.xz,f,1.);}
  else if(distance(f,s.root.xz)>2.5){
   let w=viaCamp(ob,s.root.xz,f,2.5);if(any(w!=f)){yaw=heading(w-s.root.xz);}f=w;
  }
 }
 var atFence=F[84].z!=0.&&(!hold||(snap&&duel&&all(abs(f-F[84].xy)<vec2f(260.))));
 var fence=Fence();
 if(atFence){
  let src157=select(s.root.xz,f,snap);fence=fencePick(src157);
  let q157=fenceSpace(fence,src157);
  let k157=fenceK(fence,q157);
  atFence=abs(q157.x)<select(fence.par.z,410.,fence.span.x< -399.)&&k157>fence.span.x-28.&&k157<fence.span.y+28.;
  if(atFence){
   if(snap){
    let radius=select(.62,2.,mount);
    if(!lead){f=stop159(goal.base169,f,radius+seed*1.7);}
    f=fenceBlock(fence,f,f,radius);
   }
   else if(!duel){f=fenceVia(fence,src157,f);}
  }
 }
 var lean=select(fract(s.p2.w)-.5,0.,snap);
 var bank=select(s.p1.x-2.,0.,snap);
 var p=select(s.root.xz,f,snap);var p0=p;var delta=f-p;var lenGoal=length(delta);
 let walking=crowd&&!lead&&!snap&&!duel&&!hold&&readyRange>0.&&dt>1e-5;
 var away=false;var rel=1.;
 if(walking){
  let d=length(vec3f(p.x,s.root.y,p.y)-cam)/F[4].w;
  rel=max(1.,d*d)*(1.+max(0.,lenGoal-35.)*.06);
  if(atFence){rel=min(1.6,rel);}else if(lenGoal>1.5&&!visible(p,s.root.y+1.)&&!visible(f,s.root.y+1.)){
   p=stop159(p,f,select(.62,2.,mount));delta=vec2f(0.);lenGoal=0.;away=true;
  }
 }
 if(!banner253&&!atFence&&lenGoal>select(90.,200.,walking)){p=f;if(!hold){p=stop159(p0,f,select(.62,2.,mount));}p0=p;delta=vec2f(0.);lenGoal=0.;}
 var yaw0=select(s.root.w,yaw,snap);let e0=select(0.,max(0.,s.p2.y),mount&&!snap&&s.p2.z<=0.);
 let v0=select(s.p1.z*scale,0.,snap)-e0*scale;
 var forward=dir(yaw0);var hback=false;var tw=0.;var ev=0.;
 let vmaxPose=select(8.2+rate*2.6,F[159].x,F[159].x>0.);
 var fr=smoothstep(3.,9.,rate);var rush=mix(1.+rate,1.8+rate*smoothstep(5.,22.,lenGoal),fr);
 if(walking){fr=0.;rush=rel;}
 let inGrid=F[5].z>.5&&dt>1e-5&&!snap&&!hold&&all(abs(p-F[5].xy)<vec2f(105.));
 var contactState=MountedContact(vec2f(0.),99.,false);
 var pu=vec2f(0.);
 if(dt>1e-5&&!snap){
  if(inGrid){
   if(mount){contactState=horseContact(p,id,scale,forward);pu=contactState.pushXZ;}
   else{pu=repel(p,id,scale,duel);}
  }
  if(cam.y-demH(p)<4.2*scale){
   let e=p-cam.xz;let r=select(select(1.7,1.9,k==3u),4.7,mount);let l=length(e);
   if(l<r){pu+=select(vec2f(1.,0.),e/max(.00001,l),l>.01)*(r-l);}
  }
  if(!mount&&clipId>=0.&&s.p2.z>.35&&length(pu)<.16*scale){pu=vec2f(0.);}
  let l=length(pu);if(l>1e-5){pu*=min(l*min(1.,dt*7.),select(1.6,2.8,mount)*dt)/l;}
 }
 var planted=false;
 if(mount){
  // A horse follows an arc. Direction, reverse steps, speed and gait phase are coupled.
  let at=select(yaw,heading(delta),lenGoal>1e-4);let go=.2*(1.-smoothstep(.1,.5,v0));
  let kl=smoothstep(.7+go,1.6+go,lenGoal);
  // In the fight at the folded fence a horse that has dropped far behind its company gallops all out after it.
  let lag94=select(lenGoal,distance(goal.p,p),walking);let camp94=all(abs(p-vec2f(-3317.,159.))<vec2f(300.));let late94=select(0.,smoothstep(8.,22.,lag94),crowd&&!lead&&!snap&&!hold&&!routing&&dt>1e-5&&camp94);
  let limit=select(mix(vmaxPose*1.55*(1.+max(0.,lenGoal-25.)*.05),8.5+max(0.,lenGoal-8.)*1.8,fr),select(9.6,12.5,camp94)*scale*(.9+.1*seed)*rel*(1.+1.5*late94),walking);
  var want=min(max(0.,mix(max(0.,dot(delta,forward)),lenGoal,kl)-.4)*1.25,limit)*mix(1.,smoothstep(2.,10.,lenGoal),fr);
  var dy=mix(wrap(yaw-yaw0),wrap(at-yaw0),kl);
  want*=mix(1.,.30,smoothstep(.45,1.5,abs(dy)));want=min(want,max(0.,contactState.room*1.6+select(0.,.8,camp94)*v0*smoothstep(4.,9.,lenGoal)));
  let bv=select(0.,clamp((lenGoal-.6)*2.5,0.,.55),lenGoal<3.*scale&&abs(wrap(at-yaw0))>1.9);
  let back=bv>0.;if(back){want=0.;dy=wrap(yaw-yaw0);}
  var v1=select(v0+clamp(want-v0,-8.5*rush*(1.+select(0.,2.5,camp94)*smoothstep(13.,20.,v0))*dt,5.2*rush*(1.+3.*late94)*dt),0.,snap);
  if(back){v1=max(0.,min(v1,v0-bv));}hback=back&&v1<bv;
  let wm=min(1.7,6.5*(1.+1.2*late94)/max(v1,2.))*mix(.55,1.,smoothstep(0.,1.5,v1))*rush;
  let turn=clamp(dy*2.6,-wm,wm);yaw0+=turn*dt;forward=dir(yaw0);
  if(late94>0.&&lenGoal>.01){p+=delta/lenGoal*min(lenGoal,max(0.,min(30.,lag94*1.1)*clamp(rate/1.7,1.,5.)-v1)*late94*dt);}
  p+=forward*v1*dt+select(vec2f(0.),delta/max(lenGoal,.0001)*bv*dt,back);
  tw=abs(turn)*.75;
  let acc=select(0.,(v1-v0)/max(dt,1e-5),dt>1e-5);
  let e=forward*1.3*scale;let sl=atan2(demH(p+e)-demH(p-e),2.6*scale);let t=1.-exp(-dt*5.);
  lean=mix(lean,clamp((sl+clamp(acc*.006,-.05,.05))/.9,-.45,.45),select(t,1.,snap));
  bank=mix(bank,clamp(-turn*v1*.022,-.22,.22),t);
 }else if(walking){
  let lag=fract(seed*23.7);let fwd=dir(yaw0);
  planted=clipId>=0.&&s.p2.z>.35&&lenGoal<select(1.5,1.+1.4*lag,rear)*scale;
  let u=select(fwd,delta/max(.0001,lenGoal),lenGoal>.0001);let al=dot(fwd,u);
  let threshold=select(.45,select(1e4,.5+1.3*lag,fract(clock/1.8+seed*13.)<.14),rear);
  var want=select(min(lenGoal*1.6,4.1*scale*(.86+.14*seed)*rel),0.,planted||lenGoal<select(.1,threshold,v0<select(.15,.06,rear)*scale)*scale);
  if(want>1.2*scale){want=max(1.2*scale,want*mix(.3,1.,smoothstep(-.3,.75,al)));}
  if(clipId>=0.&&s.p2.z>.05&&lenGoal>.1){want=0.;}
  let va=yaw0+select(0.,(2.-s.p1.x-.02)/.9*6.2832-PI,s.p1.x>=1.&&s.p1.x<1.99);
  var vv=v0*dir(va);let dv=u*want-vv;
  vv+=dv*min(1.,select(4.*scale*rel,max(6.*scale*rel,1.9*v0),want<v0)*dt/max(length(dv),.0001));
  var v1=length(vv);
  if(v1>5.*scale&&F[14].w>.5&&rate<=45.&&!routing&&!rear&&!atFence&&!away&&
     (k<3u||k==5u)&&lenGoal<100.&&s.p2.z<=.05&&
     (clipId<0.||(s.p2.z<=0.&&v0>.6*scale&&(clipId==CL_yLean||clipId==CL_yMop)))&&
     distance(vec3f(p.x,s.root.y,p.y),cam)>420.&&
     !all(abs(p-F[84].xy)<vec2f(310.))&&!all(abs(p-F[88].xy)<vec2f(330.))){
   var cap227=scale*select(3.*RUN*bodyStride29(k,seed),12.*(.96+.04*seed),rate>3.);
   cap227+=max(0.,v0-cap227)*exp(-20.*dt);
   let excess227=max(0.,v1-.90*cap227);
   let next227=mix(v1-excess227*excess227/(.10*cap227+excess227),v1,smoothstep(72.,100.,lenGoal));
   vv*=next227/v1;v1=next227;
  }
  p+=vv*dt;
  lean=mix(lean,clamp((v1-v0)/dt*.03,-.22,.26),1.-exp(-dt*7.));
  let ty=select(select(yaw,heading(delta),lenGoal>1.3*scale),heading(vv),v1>.9*scale);
  yaw0+=clamp(wrap(ty-yaw0)*5.,-3.6,3.6)*min(dt,.2);
  bank=select(0.,-.02-(wrap(heading(vv)-yaw0)+PI)/6.2832*.9,v1>.02);
 }else{
  planted=clipId>=0.&&s.p2.z>.35&&!snap&&lenGoal<select(1.5,.55,duel)*scale;
  let vmax=vmaxPose*(1.+max(0.,lenGoal-16.)*.1);
  var want=select(min(lenGoal*select(4.5,3.,crowd),select(mix(vmax,5.2+max(0.,lenGoal-5.)*2.2,fr),3.9*scale,crowd)),0.,hold||planted);
  want=mix(want,mix(min(want,lenGoal*.35),want,smoothstep(4.,11.,lenGoal)),fr);
  if(banner253&&!atFence&&!hold&&!planted&&lenGoal>3.&&dt>1e-5){want=max(want,min(112.,(lenGoal-3.)*5.));}
  if(!duel&&clipId>=0.&&s.p2.z>.05&&lenGoal>.1){want=0.;}
  let v1=select(clamp(want,v0-14.*rush*dt,v0+7.*rush*dt),0.,snap);
  let mv=min(lenGoal,v1*dt);
  if(lenGoal>.0001){p+=delta/lenGoal*mv;}
  let acc=select(0.,(v1-v0)/max(dt,1e-5),dt>1e-5);
  lean=mix(lean,clamp(acc*.03,-.22,.26),select(1.-exp(-dt*7.),1.,snap));
  let ty=select(yaw,heading(delta),v0>mix(.5,2.4,fr)*scale&&lenGoal>.3);
  yaw0+=clamp(wrap(ty-yaw0),-dt*6.*rush,dt*6.*rush);
  if(clipId>=0.&&(planted||hold)&&duel){yaw0+=clamp(wrap(yaw-yaw0),-dt*9.,dt*9.);}
  bank=select(0.,-.02-(wrap(heading(delta)-yaw0)+PI)/6.2832*.9,lenGoal>.0001&&mv>1e-5);
 }
 if(mount&&inGrid){
  ex=min(ex,select(clamp(s.p1.y+select(.8,-1.6,contactState.jam)*dt,0.,1.),0.,s.p1.y<.02&&contactState.jam));
 }
 p+=pu;let beforeWalls=p;
 if(dt>1e-5&&atFence){p=fenceBlock(fence,p0,p,select(.62,2.,mount));}
 if(dt>1e-5&&obTest&&(ob.z<50.||ob.z>=100.)){p=obBlock(p,p0,ob,select(.62,2.2,mount));}
 if(dt>1e-5&&!snap&&!lead&&F[84].z!=0.&&(atFence||hold)){
  let prev169=history[id].root.xz;
  if(distance(prev169,p)>.45){p=stop159(prev169,p,select(.62,1.3,mount));}
 }
 var v=select(s.p1.z,distance(p,p0)/max(dt,1e-5)/scale,dt>1e-5);
 if(away){v=min(v,select(4.1,9.6,mount));}
 if(mount&&any(p!=beforeWalls)&&dt>1e-5){
  v=min(v,select(max(0.,dot(p-p0,forward)),distance(beforeWalls,p0),hback)/dt/scale);
 }
 var speed=select(mix(s.p1.z-e0,v,1.-exp(-dt*14.)),0.,snap);
 if(mount&&!snap){ev=mix(e0,max(0.,tw-speed),1.-exp(-dt*7.));}
 if(planted&&length(pu)<.002){speed=min(speed,v);}
 let stepLen=gaitStep(speed+ev,mount&&style>5.5)*bodyStride29(k,seed);let rev=select(1.,-1.,hback);var ph=select(s.p1.w,seed*7.,snap);
 if(walking){ph=fract(ph+min(v*dt/stepLen,dt*3.)*select(1.,-1.,dot(p-p0,dir(yaw0))<0.)+ev*dt/stepLen*rev+1.);}
 else if(banner253&&speed>3.9){ph=fract(ph+min(v*dt/stepLen,min(dt*3.,.30))*rev+1.);}
 else{ph=fract(ph+min(speed*dt/stepLen,dt*mix(2.4,1.5,fr))*rev+ev*dt/stepLen*rev+1.);}
 let ready=select(.30*scale,readyRange,duel||mount);
 var wt=select(0.,1.,clipId>=0.&&(hold||planted||lenGoal<ready));
 if((mount&&speed>.35)||(!mount&&!duel&&!planted&&speed>.6)){wt=0.;}
 let ws=dt*select(3.2,6.,duel);let w=select(clamp(s.p2.z+clamp(wt-s.p2.z,-ws,ws),0.,1.),wt,snap);
 if(clipId<0.){clipId=s.p2.x;ct=s.p2.y;}
 if(mount){if(w<=0.){ct=ev;
  if(k==4u&&!lead&&press94&&!hold){let c94=clock*.9+seed*37.;let u94=fract(c94/3.4)*3.4;let h94=hash2(floor(c94/3.4),seed*517.);
   if(u94<2.4&&h94<.78){ct= -max(.001,u94);clipId=select(select(CL_kbTsuki,CL_kbNagi,h94>.3),select(CL_kbUchi,CL_kbUke,h94>.66),h94>.5);}}
 }else{ev=0.;}}
 var tag62=2.+bank;
 if((duel||hold)&&vis&&!mount){tag62=fallPose62(p,yaw0,clipId,ct,w,tag62,s);}
 if(hata91>0.&&k>=8u){tag62=.5+(131072.+floor(sin(hata91*.00285)*255.+256.5))/524288.;}
 nowPose[id]=Pose(root(p,yaw0),vec4f(select(0.,tag62,vis),ex,speed+ev,ph),vec4f(clipId,ct,w,floor(style+.5)+.5+clamp(lean,-.45,.45)));
}
