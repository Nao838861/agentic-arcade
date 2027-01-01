@group(0) @binding(0) var<uniform> frame:ViewData;
@group(0) @binding(1) var<storage,read> actors:array<Actor>;
fn skinPose(id:u32,prior:bool)->FootPose{
 if(prior){return actors[id].prev;}return actors[id].now;
}
// Stock distant 6-triangle body, weapon and clan flag. Uses original positions and palette.
fn veryFar(a:FootIn,id:u32)->FootVertex{
 var v:FootVertex;
 let t=actors[id].now;let p=t.root;let b=t.p1;
 let unit=ftUnit[id*2u+1u];let typ=u32(unit.z)%16u;let seed=unit.w;
 let clan=u32(ftEnv.factors.y)+3u*(u32(unit.z)/16u);
 let h=ftHash(seed*37.3);let r=ftHash(seed*91.7);
 let sy=ftEnv.sizes[typ/4u][typ%4u]*(.95+.1*h)*(.965+.07*r);
 let f=vec2f(sin(p.w),cos(p.w));let side=normalize(vec2f(frame.eye.z-p.z+.0001,p.x-frame.eye.x));
 let c=ftUnit[clan];var coat=c.rgb;
 if(c.a<.5){coat=mix(coat,select(select(vec3f(.045,.036,.028),vec3f(.075,.030,.020),h<.62),vec3f(.030,.034,.055),h<.34),.62);}
 let x=a.pos.x;var y=a.pos.y;var w=side*x;
 if(a.pos.z<.5){
  w+=f*(.105*sin(b.w*6.283)*min(b.z,1.)*(1.-y*.55));
  v.base=mix(vec3f(.039,.043,.058),coat*(.8+.4*r),min(1.,y));
  v.base=mix(v.base,vec3f(.131,.087,.049),fract(c.a)*(1.84+.61*r));
 }else if(a.pos.z<1.5){
  let tip=select(select(select(3.23,2.72,typ==5u),2.29,typ==2u),1.76,typ==1u);
  w+=f*(.20+(tip-1.)*y*.52);y=mix(.64,tip,y);v.base=vec3f(.132,.066,.021);
 }else{
  let rate=select(mix(select(.13,.85,typ==5u),select(.72,1.4,typ==5u),smoothstep(90.,340.,distance(frame.eye.xyz,p.xyz))),1.5,ftEnv.factors.x>1.5);
  let k=smoothstep(0.,.10,rate-ftHash(seed*151.3));
  if(k<=0.||ftEnv.factors.x<.5){return v;}
  let tip=select(0.,1.,x<0.);y=1.35+(y+.045-1.35)*k;
  w=vec2f(f.y,-f.x)*(-.39*tip*k)-f*(.185+tip*k*min(b.z,3.)*.062);
  v.base=mix(ftUnit[clan+1u].rgb*(.92+.16*r),ftUnit[clan+2u].rgb,.135)*.86;
 }
 v.world=p.xyz+vec3f(w.x,y,w.y)*sy;v.prev=v.world;
 v.n=normalize(vec3f(-side.y,.25,side.x)+.21*vec3f(f.x,0.,f.y));v.rough=.86;v.ex=b.y;v.valid=true;return v;
}
struct Fragment {
 @builtin(position) p:vec4f,@location(0) base:vec4f,@location(1) norm:vec4f,
 @location(2) now:vec4f,@location(3) prev:vec4f,@location(4) fade:vec2f,@location(5) flagUV:vec2f,@location(6) @interpolate(flat) crest:vec4f,@location(7) @interpolate(flat) flagSeed:vec2f,@location(8) attireP:vec3f,@location(9) @interpolate(flat) attire:vec3f,@location(10) gearPos:vec3f,
}
@vertex fn vs(a:FootIn,@location(6) packed:u32)->Fragment{return shadeTroop(a,packed);}
@vertex fn vsSpeaking(a:FootIn,@location(6) packed:u32,
 @location(7) lidNormal:vec4f,@location(8) mouth:vec4f,@location(9) eyelid:vec4f,@location(10) weights:vec4f,@location(11) resolveFace:vec4f,@location(12) angryFace:vec4f,@location(13) sadFace:vec4f,@location(14) mood:vec4f)->Fragment{
 var v=a;
 let band=(1.-smoothstep(.003,.014,abs(a.pos.y-1.561)))*smoothstep(.045,.068,a.pos.z)*(1.-smoothstep(.045,.061,abs(a.pos.x)));
 v.pos.y+=band*(smoothstep(.013,.040,abs(a.pos.x))-.8)*.0045*weights.w;
 v.pos+=mouth.xyz*(.05*weights.y)+eyelid.xyz*(.025*weights.z);
 v.norm=normalize(a.norm+lidNormal.xyz*(2.*weights.z));
 v.pos+=.01*(resolveFace.xyz*mood.x+angryFace.xyz*mood.y+sadFace.xyz*mood.z);
 var o=shadeTroop(v,packed);o.attireP=a.pos;
 // The unused expression ID carries the stage role. The integer material
 // class is flat, so the offset is exact and removed before shading.
 if(weights.x<0.){o.attire.z+=64.;}
 return o;
}
fn shadeTroop(a:FootIn,packed:u32)->Fragment{
 let id=packed&0xffffffu;let level=packed>>24u;
 var v:FootVertex;
 // Only types 0,1,2,5 have the six-triangle proxy.
 let troopKind=u32(ftUnit[id*2u+1u].z)%16u;
 let detailed=select((level < 4u),level==0u,(troopKind >= 7u));
 let distantCard=level==7u&&(troopKind<=2u||troopKind==5u);
 if(distantCard){v=veryFar(a,id);}
 else{v=footVertexPass(a,id,frame.eye.xyz,min(3u,max(4u,level)-3u),detailed,frame.screen.z<0.);}
 var o:Fragment;
 if(!v.valid){o.p=vec4f(0,0,-1,1);return o;}
 o.p=frame.clip*vec4f(v.world,1.);
 if(frame.screen.z==0.){o.p.z=(o.p.z+o.p.w)*.5;}
 o.now=frame.vp*vec4f(v.world,1.);o.prev=frame.prior*vec4f(v.prev,1.);
 o.gearPos=v.world-frame.eye.xyz;o.attireP=a.pos;
 // Reserved interpolant .09 marks horse skin only. Keep the mesh and LOD tags unchanged.
 o.attire=vec3f(select(a.a0.w,.09,u32(a.a0.z+.5)==4u&&a.a0.w>.095&&a.a0.w<.115),a.a0.x,f32(troopKind)+select(0.,16.,detailed));
 if(distantCard){o.attire.z= -1.;}o.flagUV=a.uv;o.crest=v.crest;o.flagSeed=v.flagSeed;o.base=vec4f(v.base,v.metal);o.norm=vec4f(v.n,v.rough);o.fade=vec2f(v.ex,v.trans);
 if(!distantCard&&v.flagSeed.y>.5){o.attireP=v.world-frame.eye.xyz;o.fade.y=actors[id].now.p1.y;}
 return o;
}
// Only selected for the existing high-detail leader body draw, and only
// while the two real replacement meshes are both available. The first word
// is the exact integer ID written to the existing coat instance buffer.
@group(2) @binding(1) var<uniform> horseID61:u32;
fn coatNoise101(p:vec2f)->f32{
 let c=vec2f(p.x,frame.screen.y-p.y)+5.588238*(frame.screen.w%64.);
 return fract(52.9829189*fract(dot(c,vec2f(.06711056,.00583715))));
}
@vertex fn vsBase61(a:FootIn,@location(6) packed:u32)->Fragment{
 var o=shadeTroop(a,packed);
 let bone=u32(a.bn.x+.5);
 if((packed&0xffffffu)==(horseID61&0xffffffu)&&bone>=18u&&bone<=33u){
  let gloss=a.a0.w;let loss=f32(horseID61>>24u)/255.;
  // The same material also occurs on the rider's surcoat.
  if(gloss>.14&&gloss<.16){o.attire.y= -61.-loss;}
  if(a.a0.x<.5&&gloss>.05&&gloss<.125){o.base=vec4f(o.base.rgb*mix(.55,1.,loss),o.base.a);}
 }
 return o;
}
@fragment fn fsBase61(v:Fragment,@builtin(front_facing) front:bool)->Out{
 let out61=material(v,front);
 if(v.attire.y<= -61. && coatNoise101(v.p.xy)>= -61.-v.attire.y){discard;}
 return out61;
}
fn cellR61(c:vec2f)->vec4f{
 let u=vec2u(vec2i(c)+vec2i(40000));
 var k=(u.x*1597334677u)^(u.y*3812015801u);
 k=(k^(k>>16u))*73244475u;k=(k^(k>>16u))*73244475u;k=k^(k>>16u);
 return vec4f(vec4u(k&255u,(k>>8u)&255u,(k>>16u)&255u,k>>24u))*(1./255.);
}
fn hairN61(n:vec3f,t:vec3f,r:f32,w:f32)->vec3f{
 let a=normalize(n-t*dot(n,t)*.92);
 return normalize(a*cos(r*w)+cross(t,a)*sin(r*w));
}
@vertex fn vsCoat(a:FootIn,@location(6) packed:u32,@location(7) fd:vec4f,@location(8) coatLayer:vec2f)->Fragment{
 var v=a;
 let fh=coatLayer.x;
 let id=packed&0xffffffu;
 // Shells are direct draws. Match the main view's high body bucket before
 // reading a pose, even if a shadow pass refreshed an offscreen caster.
 if(coatLayer.y<0. && (actors[id].epoch!=u32(frame.grid.w) ||
    actors[id].band!=0u || actors[id].slot!=7u)){
  var off61:Fragment;off61.p=vec4f(0,0,-1,1);return off61;
 }
 if(a.a0.w>.14){
  let seed=ftUnit[id*2u+1u].w;let pose=actors[id].now;
  let go=min(pose.p1.z/5.,1.);let now=ftEnv.clock.x;let s=pose.p1.w*6.283+a.pos.z*2.5;
  v.pos+=vec3f(sin(now*1.9+seed*40.+a.pos.z*7.+a.pos.x*9.)*(.018+.03*go)+.012*sin(now*5.3+a.pos.z*23.+seed*9.),(.05+.055*sin(s))*go,-(.10+.045*sin(s+1.3))*go)*fd.w;
 }else{
  v.pos+=a.norm*fd.w*fh*(.92-.42*fh)+fd.xyz*fd.w*1.9*fh*sqrt(fh);
 }
 var o=shadeTroop(v,id);o.attire.y= -2.-fh;o.crest.w=coatLayer.y;o.base.a=f32(packed>>24u)/255.;
 if(coatLayer.y<0.&&actors[id].now.p1.x>0.){
  // For the uniformly scaled lord horse R(fd) equals the WebGL
  // place(p+.02*fd)-place(p) direction, without subtracting world coordinates.
  let tangent=ftPlace(actors[id].now,a.bn,v.pos,fd.xyz,vec3f(1.),1u,ftEnv.clock.x,ftUnit[id*2u+1u].w).n;
  o.attireP=tangent/max(length(tangent),1.e-5)*clamp(fd.w*85.,.1,1.);
  o.gearPos=a.pos;
 }
 return o;
}
fn portraitUV(point:vec3f,cell:f32)->vec2f{
 let az=atan2(point.x,point.z+.03)*57.29578;
 let q=vec2f((az+80.)/160.,(1.66-point.y)/.26);
 return (vec2f(cell%5.,floor(cell/5.))+clamp(q,vec2f(.004),vec2f(.996)))/vec2f(5.,4.);
}
const atClasses=true;
fn atG(x:f32,u:f32,v:f32)->f32{let t=(x-u)/v;return exp(-t*t);}
struct Out { @location(0) col:vec4f,@location(1) norm:vec4f,@location(2) motion:vec4f }
@fragment fn fsCoat(v:Fragment,@builtin(front_facing) front:bool)->Out{
 let p=v.attireP;let uv=v.flagUV;let dx=dpdx(p);let dy=dpdy(p);let ux=dpdx(uv);let uy=dpdy(uv);
 let span=abs(ux.x)+abs(uy.x);let gearDx=dpdx(v.gearPos);let gearDy=dpdy(v.gearPos);
 let px=max(length(gearDx),length(gearDy));
 var relief=0.;var hasRelief=false;
 let nx=length(dpdx(normalize(v.norm.xyz)));
 let coord=vec2f(v.p.x,frame.screen.y-v.p.y)+5.588238*(frame.screen.w%64.);
 let dq=fract(52.9829189*fract(dot(coord,vec2f(.06711056,.00583715))));
 var fade=v.fade.x;
 if(v.flagSeed.y>.5&&fade>=0.){fade=v.fade.y*smoothstep(.55,1.25,length(p));}
 
 let vel=clamp((v.now.xy/v.now.w-v.prev.xy/v.prev.w)*.5,vec2f(-1),vec2f(1));
 var o:Out;
 var c=v.base.rgb;var rough=.88;var me=0.;var tr=0.;var cls=0.;
 var n=normalize(v.norm.xyz)*select(-1.,1.,front);
 let hero=v.attire.z>=16.;let typ=v.attire.z%16.;let arm=v.attire.y>.5;let gl=v.attire.x;
 let sd=v.flagSeed.x;let r1=fract(sd*47.31);let r2=fract(sd*113.7);let lord=typ==7.;
 let K=ftEnv.extra.z*select(1.,.5,lord&&v.flagSeed.y<.5);
  let fh= -v.attire.y-2.;
  let grid=uv*vec2f(460.,170.);
  if(dq<v.base.a){discard;}
  if(v.crest.w<0.){
   let fl=length(v.attireP);let ft=v.attireP/max(fl,1.e-4);
   if(gl>.14){
    let x=uv.x*24.;let y=clamp(uv.y,0.,1.);
    let fr=cellR61(vec2f(floor(x),floor(uv.x)));
    let width=mix(.52,.15,y*sqrt(y));let off=abs(fract(x)-.5+(fr.x-.5)*.3+.10*sin(y*9.+fr.y*6.));
    var alpha=mix(1.-smoothstep(width*.55,width,off),min(1.,width*1.9),clamp(span*28.8-.35,0.,1.));
    alpha*=1.-smoothstep(.80,1.,abs(fract(uv.x)*2.-1.)*(.8+.4*y));
    alpha*=1.-smoothstep(-.12,0.,y-(.62+.38*fr.z));
    if(alpha<=dq){discard;}
    c*=(.7+1.1*fr.w)*(.65+.6*y);c+=vec3f(.010,.006,.003)*fr.y*y;
    n=hairN61(n,ft,fr.x-.5,1.2);rough=.50+.14*fr.y;tr=.35;
   }else{
    let fr=cellR61(floor(grid));
    let off=fract(grid)-.5-(fr.xy-.5)*.45;
    let fp=max(length(ux*vec2f(460.,170.)),length(uy*vec2f(460.,170.)));
    let grain=mix(.5,textureSampleGrad(ftGrainTex,ftClothSampler,uv*5.3,ux*5.3,uy*5.3).b,fl);
    let len=(.50+.50*fr.z)*(.62+.75*grain);
    let radius=max(.0001,.66*sqrt(max(0.,1.-fh/len)));
    let alpha=mix(1.-smoothstep(radius*.72,radius,length(off)),pow(max(0.,1.-fh/(.55+.55*grain)),.9),smoothstep(.55,1.5,fp));
    if(fh>1.5/(-v.crest.w)&&alpha<=fract(dq+fh*7.31)){discard;}
    let g=textureSampleGrad(ftGrainTex,ftClothSampler,uv*vec2f(34.,3.2),ux*vec2f(34.,3.2),uy*vec2f(34.,3.2)).g;
    let h=textureSampleGrad(ftGrainTex,ftClothSampler,v.gearPos.zy*2.1+sd*5.,gearDx.zy*2.1,gearDy.zy*2.1).b;
    let q=textureSampleGrad(ftGrainTex,ftClothSampler,uv*vec2f(90.,9.),ux*vec2f(90.,9.),uy*vec2f(90.,9.)).r;
    let fd=1.-clamp(span*60.,0.,1.);c*=(1.+(.20*(g-.5)+.12*(q-.5))*fd)*(.86+.28*h);
    n=normalize(n+vec3f(q-.5,g-.5,g-q)*.06*fd);
    c*=mix(mix(.88,.66,fl),1.07,fh)*(.90+.20*fr.w)*(.88+.24*grain);
    c=mix(c,c*vec3f(1.20,1.14,1.04)+.002,fh*fh*.4);
    n=hairN61(n,ft,fr.x-.5,.62*fl);
    rough=mix(.46+.16*g,.50+.14*fr.y,.75);tr=.10+.25*fh*fh;
   }
  }else{
  let cell=floor(grid);
  let fr=fract(sin(vec4f(dot(cell,vec2f(12.989,78.23)),dot(cell,vec2f(27.43,35.54)),dot(cell,vec2f(7.84,121.65)),dot(cell,vec2f(91.08,12.44))))*43758.545);
  if(gl>.14){
   let x=uv.x*24.;let y=clamp(uv.y,0.,1.);
   let r=ftHash(floor(x)*23.19+13.);
   let width=mix(.52,.15,y*sqrt(y));let off=abs(fract(x)-.5+(r-.5)*.3+.10*sin(y*9.+r*6.));
   var alpha=mix(1.-smoothstep(width*.55,width,off),min(1.,width*1.9),clamp(span*28.8-.35,0.,1.));
   alpha*=1.-smoothstep(.80,1.,abs(fract(uv.x)*2.-1.)*(.8+.4*y));
   alpha*=1.-smoothstep(-.12,0.,y-(.62+.38*r));
   if(alpha<=dq){discard;}
   c*=(.7+1.1*r)*(.65+.6*y);rough=.50+.14*r;tr=.35;
  }else{
   let off=fract(grid)-.5-(fr.xy-.5)*.45;
   let fp=max(length(ux*vec2f(460.,170.)),length(uy*vec2f(460.,170.)));
   let grain=textureSampleGrad(ftGrainTex,ftClothSampler,uv*5.3,ux*5.3,uy*5.3).b;
   let len=(.50+.50*fr.z)*(.62+.75*grain);
   let radius=max(.0001,.66*sqrt(max(0.,1.-fh/len)));
   let alpha=mix(1.-smoothstep(radius*.72,radius,length(off)),pow(max(0.,1.-fh/(.55+.55*grain)),.9),smoothstep(.55,1.5,fp));
   if(fh>1.5/v.crest.w&&alpha<=fract(dq+fh*7.31)){discard;}
   c*=mix(.74,1.07,fh)*(.90+.20*fr.w)*(.88+.24*grain);rough=.58;tr=.1;
  }
  }
 if(fade<0.){if(dq< -fade){discard;}}else if(fade<.999&&fade<=dq){discard;}
 o.col=vec4f(sqrt(clamp(c,vec3f(0),vec3f(1))),me);
 if(abs(gl-.09)<.002){rough+=.065;}
 o.norm=vec4f(n*.5+.5,min(rough,.99));
 o.motion=vec4f(vel,tr,0.);return o;
}
// Skin61. Only the existing speaking and silent close-up pipelines use fsVoice.
// All derivatives are evaluated outside divergent branches, before material's discard.
fn portraitHash61(p:vec2f)->vec2f{
 var h=fract(p.xyx*vec3f(.1031,.1030,.0973));
 h+=dot(h,h.yzx+33.33);
 return fract((h.xx+h.yz)*h.zy);
}
fn pore61(p:vec2f)->f32{
 let q=p/1.2;let cell=floor(q);let local=q-cell;
 var h=0.;
 for(var y= -1;y<=1;y++){
  for(var x= -1;x<=1;x++){
   let g=vec2f(f32(x),f32(y));let r=portraitHash61(cell+g+71.);
   let d=(g+.15+.7*r-local)*vec2f(1.25,.9);
   h=max(h,(1.-smoothstep(.04,.34,length(d)))*(.35+.65*fract(r.x*7.3)));
  }
 }
 return h;
}
fn poreUV61(p:vec3f,head:bool)->vec2f{
 if(head){return vec2f(atan2(p.x,p.z+.03)*98.,p.y*1000.);}
 return vec2f((abs(p.x)+p.z)*900.,(p.y+p.z*.4)*1000.);
}
// xy = heights (metres), z = unresolved pore roughness term, w = strength.
fn portraitHeight61(v:Fragment,dx:vec3f,dy:vec3f)->vec4f{
 let p=v.attireP;let x=abs(p.x);let y=p.y;
 let radius=length(p-vec3f(0.,1.54,-.01));
 let level=ftEnv.hito.x;
 if(level<0. || v.attire.z!=23. || v.attire.x<=.225 || v.attire.x>.42 || v.flagSeed.y>.5 ||
    y<=1.402 || radius>=.18 || p.z<= -.03){return vec4f(0.,0.,0.,-1.);}
 let lp=max(length(dx),length(dy))*1000.;
 var wr=0.;
 if(lp<1.6 && v.crest.w>.5 && v.crest.x*9.>=.5 && v.flagSeed.y<0.){
  let az=atan2(p.x,p.z+.03)*57.29578;
  let coverage=(1.-smoothstep(70.,80.,abs(az)))*smoothstep(1.403,1.426,y)*
   (1.-smoothstep(.158,.180,radius))*(1.-smoothstep(1.63,1.655,y));
  let cell=v.crest.w-1.;let q=portraitUV(p,cell);
  // GLSL texture(tHada,q,1.6) as explicit gradients for divergent flow.
  let blur=3.03143313;
  let e=textureSampleGrad(ftPortrait,ftPortraitSampler,q,
     (portraitUV(p+dx,cell)-q)*blur,(portraitUV(p+dy,cell)-q)*blur).rgb;
  wr=(dot(e,vec3f(.35,.50,.15))-.5)*.003*(-v.flagSeed.y)*coverage*(1.-lp/1.6);
 }
 let head=y>1.425&&radius<.155;
 let fr=select(0.,smoothstep(.02,.06,p.z),head);
 let nose=fr*atG(x,0.,.015)*smoothstep(1.492,1.5,y)*(1.-smoothstep(1.530,1.552,y));
 let cheek=fr*atG(x,.046,.018)*atG(y,1.508,.017);
 let brow=fr*smoothstep(1.566,1.580,y)*(1.-smoothstep(.030,.064,x));
 let lip=select(0.,clamp(v.flagUV.x,0.,1.),head);
 let ey=1.-.75*fr*atG(x,.031,.017)*atG(y,1.5275,.0055);
 let pd=(.35+.65*max(nose,cheek)+.2*brow)*(1.-lip)*v.crest.y*ey*.62;
 let pw=1.-smoothstep(.18,.55,lp);
 var hh=0.;
 if(pw*level>.01){
  let q=poreUV61(p,head);let freq=vec2f(.021,.034);
  let grain=textureSampleGrad(ftGrainTex,ftClothSampler,q*freq,
    (poreUV61(p+dx,head)-q)*freq,(poreUV61(p+dy,head)-q)*freq).r;
  hh=(-pore61(q)*pd*.000078+(grain-.5)*.00010*v.crest.y*.6*ey+
   lip*sin(p.x*3300.+2.*sin(p.x*900.))*.000045)*level*pw*1.6;
 }
 return vec4f(wr,hh,.020*pd*(1.-pw),level);
}
fn portraitBump61(n:vec3f,a:vec3f,b:vec3f,hx:f32,hy:f32)->vec3f{
 let t1=cross(b,n);let t2=cross(n,a);let d=dot(a,t1);
 if(abs(d)<1.e-13){return n;}
 return normalize(abs(d)*n-sign(d)*(hx*t1+hy*t2));
}
@fragment fn fsVoice(in61:Fragment,@builtin(front_facing) front:bool)->Out{
 var v=in61;let secondary61=v.attire.z>40.;
 if(secondary61){v.attire.z-=64.;}
 let relief61=portraitHeight61(v,dpdx(v.attireP),dpdy(v.attireP));
 let hx61=dpdx(relief61.xy);let hy61=dpdy(relief61.xy);
 let ax61=dpdx(v.gearPos);let ay61=dpdy(v.gearPos);
 var o=material(v,front);
 if(relief61.w>=0. && i32(.5*o.norm.w)==2){
  let raw61=o.norm.xyz*2.-1.;
  let soft61=portraitBump61(raw61,ax61,ay61,hx61.x,hy61.x);
  let n61=portraitBump61(soft61,ax61,ay61,hx61.y,hy61.y);
  let r61=o.norm.w-4.;
  let ro61=mix(r61,sqrt(sqrt(r61*r61*r61*r61+relief61.z)),relief61.w);
  o.norm=vec4f(n61*.5+.5,4.+min(ro61,.99));
 }
 if(secondary61){return o;}
 o.motion.w=select(0.,1.,i32(.5*o.norm.w)==2);
 return o;
}
@fragment fn fs(v:Fragment,@builtin(front_facing) front:bool)->Out{return material(v,front);}
fn material(v:Fragment,front:bool)->Out{
 let p=v.attireP;let uv=v.flagUV;let dx=dpdx(p);let dy=dpdy(p);let ux=dpdx(uv);let uy=dpdy(uv);
 let span=abs(ux.x)+abs(uy.x);let gearDx=dpdx(v.gearPos);let gearDy=dpdy(v.gearPos);
 let px=max(length(gearDx),length(gearDy));
 var relief=0.;var hasRelief=false;
 let nx=length(dpdx(normalize(v.norm.xyz)));
 let coord=vec2f(v.p.x,frame.screen.y-v.p.y)+5.588238*(frame.screen.w%64.);
 let dq=fract(52.9829189*fract(dot(coord,vec2f(.06711056,.00583715))));
 var fade=v.fade.x;
 if(v.flagSeed.y>.5&&fade>=0.){fade=v.fade.y*smoothstep(.55,1.25,length(p));}
 
 let vel=clamp((v.now.xy/v.now.w-v.prev.xy/v.prev.w)*.5,vec2f(-1),vec2f(1));
 var o:Out;
 var c=v.base.rgb;var rough=.88;var me=0.;var tr=0.;var cls=0.;
 var n=normalize(v.norm.xyz)*select(-1.,1.,front);
 let hero=v.attire.z>=16.;let typ=v.attire.z%16.;let arm=v.attire.y>.5;let gl=v.attire.x;
 let sd=v.flagSeed.x;let r1=fract(sd*47.31);let r2=fract(sd*113.7);let lord=typ==7.;
 let K=ftEnv.extra.z*select(1.,.5,lord&&v.flagSeed.y<.5);
 if(v.attire.z<0.){rough=v.norm.w;}
 else if(v.flagSeed.y>.5){
  let tall=typ==6.;
  let fac=vec2f(1.,select(select(1.45,4.33/1.5*1.04,tall),1.9/1.5*1.04,typ>6.5));
  let e=vec2f(uv.x,(uv.y-select(.5,.70,tall))*fac.y+.5);
  let mask=atCrest(e,ftEnv.extra.xy,v.crest.w,ux*fac,uy*fac);
  let w=textureSampleGrad(ftGrainTex,ftClothSampler,uv*vec2f(.5,1.2)+sd,ux*vec2f(.5,1.2),uy*vec2f(.5,1.2)).g;
  let hem=smoothstep(0.,.03,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
  c=mix(c,v.crest.xyz,mask);
  if(tall){
   let stripes=2.-smoothstep(0.,.008,abs(uv.y-.10)-.028)-smoothstep(0.,.008,abs(uv.y-.21)-.028);
   c=mix(c,v.crest.xyz,stripes);
  }
  c*=(.86+.24*w)*(.75+.25*hem);rough=.90;tr=.72;
  if(K>0.){
   let st=textureSampleGrad(ftGrainTex,ftClothSampler,uv*vec2f(.7,.45)+r1*3.,ux*vec2f(.7,.45),uy*vec2f(.7,.45)).b;
   let sk=textureSampleGrad(ftGrainTex,ftClothSampler,uv*vec2f(2.7,.22)+vec2f(r2,r1),ux*vec2f(2.7,.22),uy*vec2f(2.7,.22)).g;
   let cr=textureSampleGrad(ftGrainTex,ftClothSampler,uv*vec2f(3.1,1.7)+r2,ux*vec2f(3.1,1.7),uy*vec2f(3.1,1.7)).r;
   c=mix(c,dot(c,vec3f(.25,.65,.10))*vec3f(1.07,1.,.88),.20*K);
   c*=mix(1.,(.74+.56*sk)*(.86+.28*cr),K);
   c=mix(c,vec3f(.115,.085,.052),K*(.42*smoothstep(.52,.72,st)+.45*(1.-smoothstep(0.,.36,uv.y+(st-.5)*.5))));
   n=normalize(n+vec3f(cr-.5,sk-.5,cr-sk)*.22*K);
  }
 }else{
  if(hero&&gl>.05&&gl<.62&&abs(gl-.5)>.02){
   if(gl>.55){
    let x=uv.x;let y=uv.y;let q=fract(x)-.5;let fad=1.-clamp(span*1.5,0.,1.);
    let density=clamp(-v.flagSeed.y,0.,1.);
    if(lord){c*=.75;}
    let lac=select(mix(v.crest.rgb,vec3f(.10,.03,.02),.35),v.crest.rgb,lord);
    c*=(.80+.24*cos(q*6.283)*fad)*mix(.42,1.,smoothstep(.0,.30,y));
    let cov=smoothstep(.02,.08,y)*(1.-smoothstep(.76,.84,y));var m=0.;var sh=1.;
    if(lord&&density<.65){
     let pitch=mix(9.,4.,density*1.5);let f=fract(x/pitch)-.5;
     let z=abs(abs(f)-.5/pitch)*pitch;
     m=step(.02,density)*mix(1.6/pitch*cov,(1.-smoothstep(.30,.42,z))*cov,1.-clamp(span*.8,0.,1.));
     sh=(.62+.46*cos(min(z,.5)*3.4))*(1.+.34*sin((y*22.+z*6.*sign(f))*3.14159)*fad);
    }else if(lord){
     m=mix(.82*cov,(1.-smoothstep(.38,.47,abs(q)))*cov,fad);
     sh=mix(.86,(.62+.50*cos(q*3.3))*(.86+.14*sin((y*26.+abs(q)*7.)*3.14)*fad),fad);
    }else if(typ>3.5){let z=abs(abs(fract(x/7.)-.5)-.085)*7.;m=(1.-smoothstep(.32,.44,z))*cov*(1.-clamp(span*.8,0.,1.));sh=.75+.3*cos(z*3.);}
    if(lord){me=.38*(1.-m);}c=mix(c,lac*sh,m);rough=mix(select(.30,.52,lord),.82,m);c*=1.+.5*smoothstep(.90,.99,y)*(1.-m);
   }else if(gl>.42){
    rough=.10;
    if(p.y<1.60&&p.y>1.50&&p.z>.04){
     let q=vec2f(abs(p.x)-.0317,p.y-1.545);
     c*=mix(vec3f(1.),vec3f(.52,.46,.46),smoothstep(-.0005,.0062,q.y));
     c*=mix(vec3f(1.),vec3f(1.,.80,.76),smoothstep(.0065,.0125,abs(q.x)))*.72;rough=.075;
    }
   }else if(gl>.225){
    cls=2.;let x=abs(p.x);let y=p.y;
    let head=y>1.425&&length(p-vec3f(0.,1.54,-.01))<.155;
    let fr=select(0.,smoothstep(.02,.06,p.z),head);
    let h=textureSampleGrad(ftGrainTex,ftClothSampler,vec2f(select(p.x+p.z,atan2(p.x,p.z+.03)*.098,y>1.40),y)*3.1+sd*5.,dx.xy*3.1,dy.xy*3.1).b;
    let g=textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*17.+p.z*9.,dx.xy*17.+dx.z*9.,dy.xy*17.+dy.z*9.).g;
    let lo=.5+.25*(sin(p.x*83.+2.*sin(y*61.)+sd*40.)+sin(y*97.+p.z*71.+1.7*sin(p.x*53.)));
    let brow=fr*smoothstep(1.566,1.580,y)*(1.-smoothstep(.030,.064,x));
    let nose=fr*atG(x,0.,.015)*smoothstep(1.492,1.5,y)*(1.-smoothstep(1.530,1.552,y));
    let cheek=fr*atG(x,.046,.018)*atG(y,1.508,.017);let chin=fr*atG(x,0.,.018)*atG(y,1.449,.011);
    var lip=fr*step(1.466,y)*step(y,1.487)*(1.-smoothstep(.021,.026,x))*step(.075,p.z);
    var ear=select(0.,smoothstep(.080,.085,x)*smoothstep(1.482,1.492,y)*(1.-smoothstep(1.568,1.578,y)),head);
    let eyeb=fr*atG(x,.031,.017)*atG(y,1.5275,.0055);
    var coverage=0.;var portraitColor=vec3f(1.);var oilScale=1.;
    if(lord){
     lip=select(0.,clamp(uv.x,0.,1.),head);ear=select(0.,clamp(-uv.x,0.,1.),head);
     oilScale=v.crest.z;
     let radius=length(p-vec3f(0.,1.54,-.01));
     if(y>1.402 && radius<.18 && v.crest.w>.5 && p.z>-.03){
      let az=atan2(p.x,p.z+.03)*57.29578;
      coverage=(1.-smoothstep(70.,80.,abs(az)))*smoothstep(1.403,1.426,y)*
       (1.-smoothstep(.158,.180,radius))*(1.-smoothstep(1.63,1.655,y))*step(.5,v.crest.x*9.);
      let cell=v.crest.w-1.;let q=portraitUV(p,cell);
      // Gradients from the precomputed local-position derivatives are safe in divergent control flow.
      let e=textureSampleGrad(ftPortrait,ftPortraitSampler,q,portraitUV(p+dx,cell)-q,portraitUV(p+dy,cell)-q).rgb;
      portraitColor=mix(vec3f(1.),4.*e*e,coverage*v.crest.x);
     }
    }
    let oil=max(max(max(nose*.95,brow*.75),chin*.45),cheek*.5*coverage)*(.55+.9*g)*oilScale;
    let swt=(brow+nose*.6+cheek*.35)*smoothstep(.56,.72,lo);
    rough=clamp(select(.62,.60,head)+.05*cheek-.17*oil-.12*swt-.18*lip+.10*(g-.5),.30,.80);
    c*=mix(1.,(.90+.18*g)*(.90+.20*h)*.985,.25)*.98;
    c=mix(vec3f(dot(c,vec3f(.3,.6,.1))),c,.86);
    c*=mix(vec3f(.97,1.,1.02),vec3f(.985,1.,1.01),smoothstep(.40,.75,h));
    if(lord){
     let red=max(select(max(cheek*.75,fr*atG(x,0.,.016)*atG(y,1.507,.013)*.85),clamp(-uv.y,0.,1.)*.45,head),ear*.9)*(.65+.7*lo);
     let jaw=select(0.,clamp(uv.y,0.,1.),head);
     let lit=1.-coverage;let gate=lit*smoothstep(1.425,1.442,y);
     c*=mix(vec3f(1.),vec3f(1.06,.92,.92),red*.6*gate)*mix(vec3f(1.),vec3f(.88,.84,.92),eyeb*.55*lit)*mix(vec3f(1.),vec3f(.86,.93,.99),jaw*.42*gate);
     c*=mix(vec3f(1.02,1.01,1.),vec3f(.95,.90,.84),.4*fr*smoothstep(1.500,1.560,y)*(1.-eyeb)*.6*lit)*mix(vec3f(1.03,.99,.97),vec3f(.97,1.,1.02),mix(lo,.5,coverage))*vec3f(1.03,.93,.76)*portraitColor;
    }else{
    let red=max(max(cheek*.75,fr*atG(x,0.,.016)*atG(y,1.507,.013)*.85),ear*.9)*(.65+.7*lo);
    let jaw=select(0.,(1.-smoothstep(1.480,1.502,y-.02*smoothstep(.05,.075,x)))*smoothstep(1.422,1.438,y)*smoothstep(-.005,.012,p.z)*(1.-lip),head);
    c*=mix(vec3f(1.),vec3f(1.06,.92,.92),red*.6)*mix(vec3f(1.),vec3f(.88,.84,.92),eyeb*.55)*mix(vec3f(1.),vec3f(.86,.93,.99),jaw*.42);
    c*=mix(vec3f(1.02,1.01,1.),vec3f(.95,.90,.84),fr*smoothstep(1.500,1.560,y)*(1.-eyeb)*.6)*mix(vec3f(1.03,.99,.97),vec3f(.97,1.,1.02),lo)*vec3f(.96,.87,.74);
    }
    if(atClasses){
     let ala=fr*atG(x,.0145,.0065)*atG(y,1.496,.006);
     var th=min(mix(40.,mix(8.5,4.8,smoothstep(.083,.090,x)),smoothstep(.15,.7,ear)),mix(40.,11.,smoothstep(.25,.8,ala)));
     if(!head){th=min(th,clamp(2./max(nx/max(length(dx)*1000.,1.e-4),.02),9.,40.));}
     me=th/40.;
    }
   }else if(gl<.125){
    let g=textureSampleGrad(ftGrainTex,ftClothSampler,uv*vec2f(34.,3.2),ux*vec2f(34.,3.2),uy*vec2f(34.,3.2)).g;
    let h=textureSampleGrad(ftGrainTex,ftClothSampler,p.zy*2.1+sd*5.,dx.zy*2.1,dy.zy*2.1).b;
    let q=textureSampleGrad(ftGrainTex,ftClothSampler,uv*vec2f(90.,9.),ux*vec2f(90.,9.),uy*vec2f(90.,9.)).r;
    let fd=1.-clamp(span*60.,0.,1.);c*=(1.+(.20*(g-.5)+.12*(q-.5))*fd)*(.86+.28*h);
    n=normalize(n+vec3f(q-.5,g-.5,g-q)*.06*fd);rough=select(.46,.525,abs(gl-.09)<.002)+.16*g;tr=.12;
   }else if(gl>.175){
    let w=abs(fract(uv.x+.5*floor(uv.y))-.5)+abs(fract(uv.y)-.5);
    c=mix(c,c*vec3f(.45,.22,.16),(1.-smoothstep(.30,.36,w))*smoothstep(.10,.16,w));rough=.7;tr=.2;
   }else{
    let w=textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*vec2f(9.,14.),dx.xy*vec2f(9.,14.),dy.xy*vec2f(9.,14.)).g;
    c*=.80+.34*w;
    if(p.z<0.){c=mix(c,vec3f(.62,.57,.46),atCrest(uv,ftEnv.extra.xy,v.crest.w,ux,uy));}
    rough=.86;tr=.25;
   }
  }else if(hero&&gl>1.05){
   let g=textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*6.3+p.z*4.7,dx.xy*6.3+dx.z*4.7,dy.xy*6.3+dy.z*4.7).g;
   let b1=textureSampleGrad(ftGrainTex,ftClothSampler,p.zy*1.9+p.x*1.3,dx.zy*1.9+dx.x*1.3,dy.zy*1.9+dy.x*1.3).b;
   let f1=textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*23.+p.z*19.,dx.xy*23.+dx.z*19.,dy.xy*23.+dy.z*19.).r;
   let dust=smoothstep(.10,.95,n.y)*smoothstep(.30,.70,b1*.6+g*.4);let dc=vec3f(.20,.165,.115);
   if(gl<1.15){
    let x=fract(uv.x)-.5;let fd=1.-clamp(px/.0017-.15,0.,1.);
    let st=abs(sin(3.14159*(uv.y*2.1+abs(x)*1.7)));let r=fract(sin(floor(uv.x)*12.9898)*43758.5453);
    c=mix(c,dot(c,vec3f(.3,.6,.1))*vec3f(1.22,1.04,.80)+.004,.14+.22*smoothstep(.45,.75,b1));
    c*=(.78+.36*r)*mix(.86,.46+.70*st,fd)*(.88+.24*g);c=mix(c,dc*.8,.20*dust);rough=.80;tr=.10;cls=4.;relief=(st*.00050+f1*.00022)*fd;hasRelief=true;
   }else if(gl<1.25){
    let q=uv/.0066;let fd=1.-clamp(px/.003-.1,0.,1.);var R=0.;var H=0.;
    for(var k=0u;k<2u;k++){let z=(fract(q+.5*f32(k))-.5)*vec2f(1.,1.14);let d=abs(length(z)-.35);R=max(R,1.-smoothstep(.08,.15,d));H=max(H,sqrt(max(0.,1.-d*d/.0225)));}
    let w=abs(fract(uv/vec2f(.034,.038))-.5);let win=(1.-smoothstep(.24,.27,max(w.x,w.y)))*smoothstep(.27,.33,uv.y+(b1-.5)*.05);
    let m=mix(.58,R,fd)*(1.-win*.96);let wv=sin(uv.x*5200.)*sin(uv.y*5200.);
    let cl=mix(c*(.75+.5*g)*(1.+.12*wv*(1.-clamp(px/.0006,0.,1.))),dc*.6,.25*smoothstep(.5,.8,b1));
    let fe=mix(vec3f(.150,.143,.135),vec3f(.10,.056,.034),smoothstep(.52,.74,f1*.5+b1*.5))*(.45+.75*mix(.6,H,fd));
    c=mix(cl*mix(.55,1.,win),fe,m);me=.80*m;rough=mix(.90,.40+.2*f1,m);cls=select(4.,0.,m>.4);relief=(H*.0012*(1.-win)+g*.0006)*fd;hasRelief=true;
   }else if(gl<1.35){
    let x=fract(uv.x);let fd=1.-clamp(px/.0036-.1,0.,1.);let gr=smoothstep(.0,.17,min(x,1.-x));
    c*=1.15*(.86+.28*g)*mix(.80,mix(.30,1.,gr),fd)*mix(.30,1.,smoothstep(.02,.34,uv.y));
    let w=smoothstep(.90,1.,uv.y+.05*f1)*smoothstep(.42,.62,f1*.5+b1*.5);
    c=mix(c,vec3f(.115,.060,.032),w*.75);c=mix(c,dc*.7,.30*dust+.22*(1.-gr)*fd*smoothstep(.4,.7,b1));
    c=mix(c,dc*.8,.16*smoothstep(.45,.75,b1));rough=.56+.16*g+.2*w;cls=3.;relief=(sqrt(max(0.,1.-pow(abs(x*2.-1.),2.6)))*.0013+f1*.00003)*fd;hasRelief=true;
    tr=.55*(1.-w)*(1.-.85*dust)*mix(.35,.75,fd)*(.65+.9*(g-.5))*(1.-.6*smoothstep(.42,.70,b1));
   }else if(gl<1.45){
    let k=abs(textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*.71+p.z*.53,dx.xy*.71+dx.z*.53,dy.xy*.71+dy.z*.53).r+textureSampleGrad(ftGrainTex,ftClothSampler,p.zy*1.63+p.x*.4,dx.zy*1.63+dx.x*.4,dy.zy*1.63+dy.x*.4).g-1.);
    let cr=(1.-smoothstep(.004,.020,k))*smoothstep(.50,.66,b1)*(1.-clamp(px/.0014,0.,1.));
    let sc=smoothstep(.70,.78,textureSampleGrad(ftGrainTex,ftClothSampler,vec2f(p.x*2.1+p.z*1.7+p.y*.4,p.y*37.),vec2f(dx.x*2.1+dx.z*1.7+dx.y*.4,dx.y*37.),vec2f(dy.x*2.1+dy.z*1.7+dy.y*.4,dy.y*37.)).r)*smoothstep(.5,.7,g);
    c*=.86+.28*b1;c=mix(c,c*.35,cr*.8);c=mix(c,c*1.5+.006,sc*.35);c=mix(c,dc*.75,.34*dust);
    let wr=smoothstep(.56,.68,f1*.5+b1*.5);c=mix(c,vec3f(.085,.052,.032),.45*wr);c=mix(c,dc*.8,.20*smoothstep(.42,.72,b1));
    rough=.54+.14*g+.14*sc+.12*wr;cls=3.;relief=(sin(p.x*61.+2.3*sin(p.y*37.))+sin(p.y*83.+p.z*41.+1.7*sin(p.x*29.)))*.00016+(f1*.000012-cr*.00022)*(1.-clamp(px/.002,0.,1.));hasRelief=true;tr=.58*clamp(1.-.90*dust-.55*sc-.45*smoothstep(.50,.72,g)-.5*wr,.04,1.);
   }else{
    let lf=(p.xy+p.z*vec2f(.7,.2))/.023;let fr=fract(lf);
    let r=fract(sin(dot(floor(lf),vec2f(12.9,78.2)))*43758.5);
    let sm=(1.-smoothstep(0.,.05,min(min(fr.x,1.-fr.x),min(fr.y,1.-fr.y))))*(1.-clamp(px/.0012,0.,1.));
    let sl=textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*.83+p.z*.6,dx.xy*.83+dx.z*.6,dy.xy*.83+dy.z*.6).b;
    let pa=smoothstep(.54,.74,sl*.7+g*.3);
    c=select(c*1.6,mix(vec3f(.80,.50,.155),vec3f(.84,.57,.20),r)*(.90+.12*r),c.x>c.z*2.);
    c=mix(c,c*vec3f(.50,.36,.26),pa*.55);c*=1.-.22*sm;c=mix(c,c*vec3f(.62,.50,.38),.35*smoothstep(.45,.72,b1));
    c=mix(c,dc*.7,.30*dust);me=.84;rough=.40+.08*f1+.24*pa;relief=(sl*.00050+f1*.000012)*(1.-clamp(px/.004,0.,1.))+r*.00004;hasRelief=true;
   }
  }else if(hero&&gl>.64&&gl<.86&&abs(gl-.7)>.002){
   if(gl<.80){c*=.72;}
   let h=textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*3.7+p.z*2.9,dx.xy*3.7+dx.z*2.9,dy.xy*3.7+dy.z*2.9).b;
   let g=textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*13.+p.z*11.,dx.xy*13.+dx.z*11.,dy.xy*13.+dy.z*11.).g;
   if(gl<.685){
    let r=textureSampleGrad(ftGrainTex,ftClothSampler,p.zy*5.3+p.x*7.,dx.zy*5.3+dx.x*7.,dy.zy*5.3+dy.x*7.).r;
    c*=.66+.62*g;
    c=mix(c,c*vec3f(1.55,.86,.55)+vec3f(.012,.004,.001),.75*smoothstep(.44,.66,h*.6+r*.4));
    n=normalize(n+vec3f(g-.5,r-.5,g-r)*.16);rough=.36+.26*h;me=.30;
   }else if(gl>.80){
    let f=1.-clamp(span*1.2,0.,1.);
    let s=textureSampleGrad(ftGrainTex,ftClothSampler,vec2f(uv.x*.37,p.y*.9),vec2f(ux.x*.37,dx.y*.9),vec2f(uy.x*.37,dy.y*.9)).g;
    let s2=textureSampleGrad(ftGrainTex,ftClothSampler,vec2f(uv.x*1.31,p.y*1.7+.3),vec2f(ux.x*1.31,dx.y*1.7),vec2f(uy.x*1.31,dy.y*1.7)).r;
    c*=mix(1.,.50+.62*s+.42*s2,f);n=normalize(n+vec3f(s2-.5,0.,s-.5)*.42*f);
    rough=.55+.16*s;me=.85*(1.-smoothstep(.02,.16,c.g));
    if(uv.y>1.5){n=normalize(v.norm.xyz);}
   }else{
    let q=uv*620.;let fw=max(span,abs(ux.y)+abs(uy.y));let fd=1.-clamp(fw*620.*.8,0.,1.);
    let tw=sin((q.x+q.y)*3.14159)*sin((q.x-q.y)*1.5708);
    c*=(1.+.16*tw*fd)*(.80+.36*g)*(.88+.24*h);
    n=normalize(n+vec3f(g-.5,h-.5,0.)*.10);rough=.90;tr=.16;cls=4.;
    let cr=textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*1.35+p.z*.9,dx.xy*1.35+dx.z*.9,dy.xy*1.35+dy.z*.9).b
        +.5*textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*2.9+p.z*2.3,dx.xy*2.9+dx.z*2.3,dy.xy*2.9+dy.z*2.3).r;
    c*=.90+.10*cr;relief=(sin(p.x*31.+p.y*9.+2.*sin(p.y*13.+p.z*7.))+.6*sin(p.y*41.-p.x*23.+2.4*sin(p.x*17.)))*.0016+cr*.0011*(1.-clamp(length(gearDx)/.006,0.,1.));hasRelief=true;
    if(gl>.725){
     let gold=gl>.75;let pitch=select(.034,.036,gold);let e=uv/pitch+vec2f(.5*floor(uv.y/pitch),0.);
     let k=fract(e)-.5;let r=length(k);let a=atan2(k.y,k.x);
     let mf=1.-clamp(fw/pitch*1.4,0.,1.);var m=0.;
     if(gold){
      let rn=fract(sin(dot(floor(e),vec2f(12.9,78.2)))*43758.5);
      if(rn<.5){
       m=(1.-smoothstep(-.01,.03,r-.26-.10*cos(a*5.+rn*9.)))*smoothstep(.02,.05,abs(r-.15));
      }else{
       for(var j=0;j<3;j++){
        let y=k.y-.20+.19*f32(j);
        m=max(m,(1.-smoothstep(-.01,.03,length(vec2f(k.x*.62-select(-.04,.06,j==1),y*1.5))-.13))*smoothstep(-.10,-.06,y));
       }
       m*=.65+.35*step(.5,fract(k.x*13.));
      }
      m=mix(.22,m,mf)*(.70+.5*g);c=mix(c,vec3f(.25,.17,.065),m*.38);rough=mix(rough,.50,m);me=m*.25;
     }else{
      m=max(1.-smoothstep(-.02,.05,r-.24-.09*cos(a*6.)),(1.-smoothstep(.01,.05,abs(abs(k.x)+abs(k.y)-.47)))*.8);
      m=mix(.45,m,mf);c=mix(c*.86,c*1.75+.012,m*.75);rough=mix(.80,.52,m);
     }
    }
   }
  }else if(gl>.08&&gl<.125){
   let g=textureSampleGrad(ftGrainTex,ftClothSampler,uv*vec2f(34.,3.2),ux*vec2f(34.,3.2),uy*vec2f(34.,3.2)).g;
   let h=textureSampleGrad(ftGrainTex,ftClothSampler,p.zy*2.1+sd*5.,dx.zy*2.1,dy.zy*2.1).b;
   c*=(.90+.20*(g-.5)*(1.-clamp(span*60.,0.,1.)))*(.86+.28*h);rough=select(.52,.585,abs(gl-.09)<.002)+.10*g;tr=.10;
  }else if(gl>.14&&gl<.16){rough=.55;tr=.2;}
  else if(gl>.9&&gl<=1.05){
   let au=c.x>c.z*2.;me=select(.85,.45,au);rough=.3;
   if(gl<.97){
    let g=textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*7.+p.z*5.,dx.xy*7.+dx.z*5.,dy.xy*7.+dy.z*5.).g;
    let h=textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*2.3+p.zy*1.9,dx.xy*2.3+dx.zy*1.9,dy.xy*2.3+dy.zy*1.9).b;
    c*=select(.50+.34*g,1.05+.45*g,au)*mix(vec3f(1.),vec3f(.70,.58,.46),select(.6,.4,au)*smoothstep(.50,.72,h));
    me=select(.80,.38,au);rough=select(.30,.42,au)+.26*h;
   }
  }else if(gl>.4&&gl<=.9){
   rough=.34;
   if(arm&&hero){
    let g=textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*6.+p.z*4.,dx.xy*6.+dx.z*4.,dy.xy*6.+dy.z*4.).g;
    let h=textureSampleGrad(ftGrainTex,ftClothSampler,p.zy*1.7+sd*3.,dx.zy*1.7,dy.zy*1.7).b;
    let ag=.35+.65*fract(sd*71.7);
    let e1=textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*19.+p.z*15.,dx.xy*19.+dx.z*15.,dy.xy*19.+dy.z*15.).r;
    let b2=textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*3.3+p.zy*2.7+sd*9.,dx.xy*3.3+dx.zy*2.7,dy.xy*3.3+dy.zy*2.7).b;
    let ch=smoothstep(.60,.70,e1*.45+b2*.40+.30*smoothstep(.80,.97,uv.y)*ag+.05*ag);
    let sc=smoothstep(.68,.76,textureSampleGrad(ftGrainTex,ftClothSampler,vec2f(p.x*2.3+p.z*1.9+sd*5.,p.y*31.+p.x*7.),vec2f(dx.x*2.3+dx.z*1.9,dx.y*31.+dx.x*7.),vec2f(dy.x*2.3+dy.z*1.9,dy.y*31.+dy.x*7.)).r)*smoothstep(.42,.62,h);
    c*=(.80+.30*g)*(.82+.34*h);c=mix(c,dot(c,vec3f(.3,.6,.1))*vec3f(1.18,1.05,.88)+.010,.42*ag*smoothstep(.35,.70,b2));
    c=mix(c,c*1.6+.012,.45*sc*ag);c=mix(c,mix(vec3f(.070,.040,.024),vec3f(.115,.100,.085),step(.5,fract(e1*7.))),.85*ch*ag);
    let du=smoothstep(.15,.95,n.y)*.55+.45*smoothstep(.46,.74,b2);c=mix(c,vec3f(.165,.132,.092),.34*du*ag);rough=mix(.40,.62,ag*du)+.16*g+.14*max(sc,ch); let wear195=select(0.,1.,typ>=0.&&typ<2.5&&abs(gl-.5)<.001);
    rough+=wear195*(.075+.035*ag+.035*(b2-.5)+.025*sc)*(1.-.6*ag*du);let dx59=length(gearDx);relief=(e1*.00010-ch*.00035+sin(p.x*47.+3.*sin(p.y*29.))*.00020)*(1.-clamp(dx59/.004,0.,1.));hasRelief=true;
    if(abs(gl-.5)<.001&&typ<=5.&&typ!=4.&&K==0.&&p.y>.80&&p.y<1.40&&dx59<.016){
     let dirt59=vec2f(p.x+.40*p.z+.30*(.5-r1),p.y-.97-.26*r2);
     let mud59=.67*smoothstep(.36,.69,ag)*(1.-smoothstep(.006,.016,dx59))*smoothstep(.14,.68,.74-dot(dirt59,dirt59)*41.+(b2-.45)*2.45+(g-.43)*.88);
     c=mix(c,vec3f(.151,.101,.054)*(.64+.84*g),mud59);rough=mix(rough,.80,mud59);
    }
   }else if(arm&&gl>.46){
    let y=p.y*24.;let x=p.x*62.;let f=clamp((abs(dx.y)+abs(dy.y))*38.4,0.,1.);
    let s=mix(smoothstep(.12,.3,abs(fract(y)-.5)),.75,f);c*=.55+.6*s;
    let lace=smoothstep(.5,.62,abs(fract(x+floor(y)*.5)-.5)*2.)*(1.-s)*(1.-f)*(1.-clamp((abs(dx.x)+abs(dy.x))*86.8,0.,1.));
    c=mix(c,mix(vec3f(.28,.05,.03),v.crest.xyz*.55,.5),lace*.8);rough=mix(.34,.75,lace); if(typ>=0.&&typ<2.5&&abs(gl-.5)<.001){rough=mix(.485+.035*fract(sd*71.7),.75,lace);}
    n=normalize(n+vec3f(0.,(fract(y)-.5)*.35*(1.-f),0.));
   }else if(hero&&typ==0.&&uv.x< -1.5&&abs(gl-.5)<.001&&px<.0035){
    // Only the plain yari handle, object space along +Y. No extra lookup or new varying.
    let a50=1.-smoothstep(.00065,.0035,px);
    let k50=fract(p.y*.73+r1);
    let q50=p.xz*23.+vec2f(.62+1.15*r2,.62+k50*(1.-k50)*.65);
    let r50=fract(p.y*3.91+p.x*12.+r2);
    let ring50=dot(q50,q50)+.44*r50*(1.-r50);
    let f50=abs(fract(ring50*2.35+r1)-.5);
    let fibre50=smoothstep(.30,.49,f50)*(1.-smoothstep(.00060,.00185,px));
    let wide50=abs(fract(ring50*.47+r2)-.5);
    let fleck50=abs(fract(ring50*3.46+p.y*4.8+r2)-.5);
    c*=1.+a50*(.07+.27*(wide50-.24)-.29*fibre50+.1*(r1-.5)+.31*(fleck50-.25)*(1.-smoothstep(.00045,.0012,px)));
    c*=mix(vec3f(1.),vec3f(.66,.84,1.08),a50);
    rough+=a50*(.205+.075*fibre50);
   }
  }
  var grit51=.46;var soilTex191=vec3f(.46);
  if((p.y<.55||v.crest.w< -2.)&&typ<=6.5){
   soilTex191=textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*.9+sd*7.,dx.xy*.9,dy.xy*.9).rgb;let mud=soilTex191.b;
   grit51=mud;
   let low=1.-smoothstep(.0,.55,p.y);c=mix(c,vec3f(.12,.085,.05)*(.6+mud),low*.55*smoothstep(.35,.6,mud+low*.25));
  }
  // Restrict to detailed footmen. No extra fetch, no film double-coat or changed ID.
  if(hero&&typ<=5.&&typ!=4.&&K==0.&&v.attire.y>.20&&p.y<1.02&&px<.018){
   let h51=p.y;
   let x51=p.x+.48*p.z;
   let m51=abs(fract(vec3f(x51*3.7+h51*.86+r1,h51*2.8+p.z*2.1+r2,(p.z-p.x)*6.1-h51*4.3+sd))-.5);
   let grit=(grit51-.46)*clamp((.55-h51)*10.,0.,1.);
   let pile51=.54+grit*.48-m51.x*.64-m51.y*.74-m51.z*.32;
   let reach51=.40+.24*r1+pile51*.91;
   let splash51=smoothstep(.14,.42,pile51)*(1.-smoothstep(.52,1.02,h51));
   let coat51=max(splash51,1.-smoothstep(reach51-.21,reach51+.03,h51));
   let damp51=clamp(.88+r2*.52-1.24*h51-m51.y*.70,0.,1.);
   let color51=mix(vec3f(.187,.137,.082),vec3f(.051,.031,.018),damp51);
   let w51=.61*clamp(.83+1.32*grit,0.,1.)*coat51*(1.-smoothstep(.86,1.02,h51))*(1.-smoothstep(.006,.018,px));
   c=mix(c,color51*(.81+.76*m51.z+.80*grit),w51);
   rough=mix(rough,.87-.39*damp51,w51);
  }
  if(K>0.){
   let h=select(p.y,p.y*.80,typ==4.||typ>6.5);
   let a=textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*1.3+p.z*.7+r1*7.,dx.xy*1.3+dx.z*.7,dy.xy*1.3+dy.z*.7).b;
   let b=textureSampleGrad(ftGrainTex,ftClothSampler,p.zy*4.7+p.x*2.1+r2*5.,dx.zy*4.7+dx.x*2.1,dy.zy*4.7+dy.x*2.1).g;
   let e=textureSampleGrad(ftGrainTex,ftClothSampler,p.xy*13.+p.z*11.+r1,dx.xy*13.+dx.z*11.,dy.xy*13.+dy.z*11.).r;
   c=mix(dot(c,vec3f(.25,.65,.10))*vec3f(1.05,1.,.92),c,1.-.26*K);c*=mix(1.,.80+.62*r1,K*.75);c*=mix(vec3f(1.),mix(vec3f(1.12,1.,.84),vec3f(.90,.98,1.07),r2),K*.6);
   if(gl<.05){
    let q=vec2f(atan2(p.x,p.z)*1.9+p.y*.8,p.y*1.6+r1*3.)*.9;
    let h0=textureSampleGrad(ftGrainTex,ftClothSampler,q,dx.xy*1.5,dy.xy*1.5).r;
    let hx=textureSampleGrad(ftGrainTex,ftClothSampler,q+vec2f(.035,0.),dx.xy*1.5,dy.xy*1.5).r;
    let hy=textureSampleGrad(ftGrainTex,ftClothSampler,q+vec2f(0.,.05),dx.xy*1.5,dy.xy*1.5).r;
    n=normalize(n+vec3f(h0-hx,(h0-hy)*.8,hx-h0)*2.1*K);c*=mix(1.,.62+.76*h0,K*.8);rough=.93;
   }
   if(gl>.48&&gl<.64){let w=smoothstep(.56,.76,e*.55+b*.50);c=mix(c,vec3f(.155,.120,.085),.42*K*w);rough=mix(rough,.50+.34*b,K*.8);}
   if(gl>.9&&gl<1.05){rough=mix(rough,.52,K);c*=1.-.25*K*b;}
   if(gl>.225&&gl<.30){c*=1.-.30*K*smoothstep(.45,.68,a);}
   let md=(1.-smoothstep(.12,1.05,h+(a-.5)*1.15))*smoothstep(.28,.60,b*.55+a*.40+.42*(1.-smoothstep(.0,.55,h)));
   let sp=smoothstep(.66,.76,e*.5+b*.5)*(1.-smoothstep(.5,1.75,h));
   let mc=mix(vec3f(.075,.054,.034),vec3f(.250,.190,.128),e*.55+r2*.35);let mk=select(clamp(md*.88+sp*.62,0.,1.)*K,0.,lord&&gl>.225&&gl<.42&&p.y>1.40);
   c=mix(c,mc,mk);rough=mix(rough,mix(.46,.92,b),mk);
  }
  if(v.crest.w< -2. && typ<=5. && typ!=4. && typ>=0. && v.flagSeed.y<.5){
    let load191= -v.crest.w-2.;
    let r191=fract(sd*47.31);let s191=fract(sd*113.7);
    let grit191=clamp(.605+.34*(.5-2.*abs(fract(p.y*.84+p.x*.65+s191)-.5))+1.45*(soilTex191.b-.46)+.65*(soilTex191.g-.5)+.40*(soilTex191.r-.5),0.,1.);
    let low191=1.-smoothstep(.22,1.63,p.y);
    let mask191=smoothstep(.39,.83,grit191+low191*.22+(r191-.5)*.20);
    let w191=min(.86,load191*(.37+.19*low191+.44*mask191)*(.85+.24*s191));
    let earth191=mix(vec3f(.039,.026,.017),vec3f(.217,.148,.085),smoothstep(.22,.86,grit191+.23*r191-.18*low191));
    c=mix(c,earth191*(.72+.28*s191),w191);
    rough=mix(rough,.87,w191*.80);
  }

 }
 let reliefX=dpdx(relief);let reliefY=dpdy(relief);
 if(fade<0.){if(dq< -fade){discard;}}else if(fade<.999&&fade<=dq){discard;}
 if(hasRelief){
  let t1=cross(gearDy,n);let t2=cross(n,gearDx);let det=dot(gearDx,t1);
  if(abs(det)>=1.e-13){n=normalize(abs(det)*n-sign(det)*(reliefX*t1+reliefY*t2));}
 }
 o.col=vec4f(sqrt(clamp(c,vec3f(0),vec3f(1))),me);
 o.norm=vec4f(n*.5+.5,min(rough,.99)+select(0.,2.*cls,atClasses));

 o.motion=vec4f(vel,tr,0.);return o;
}

// Persistent battlefield remains use the same projection, velocity convention and light targets.
fn restVertex(w:vec3f,n:vec3f,c:vec3f,fade:f32)->Fragment {
 var o:Fragment;
 o.gearPos=w-frame.eye.xyz;o.p=frame.clip*vec4f(w,1.);
 o.now=frame.vp*vec4f(w,1.);o.prev=frame.prior*vec4f(w,1.);
 o.attire.z= -1.;o.base=vec4f(c,0.);o.norm=vec4f(n,.85);o.fade.x=fade;
 return o;
}
@vertex fn restBaked(@location(0) p:vec3f,@location(1) n:vec3f,@location(2) c:vec3f,@location(3) arm:f32,
 @location(4) x:vec4f,@location(5) y:vec4f,@location(6) z:vec4f,@location(7) t:vec4f,@location(8) tint:vec3f)->Fragment{
 let m=mat3x3f(x.xyz,y.xyz,z.xyz);
 return restVertex(m*p+t.xyz,normalize(m*n),c*mix(vec3f(1.),tint,arm),select(1.,x.w,x.w<0.));
}
@vertex fn restDetail(a:FootIn,@location(6) root:vec4f,@location(7) f1:vec4f,@location(8) f2:vec4f,@location(9) fade:f32,
 @location(10) m0:vec3f,@location(11) m1:vec3f,@location(12) m2:vec3f,@location(13) m3:vec3f,@location(14) m4:vec3f,@location(15) m5:vec3f)->Fragment{
 let typ=u32(f1.w+.5);let sd=f2.w;let h1=.47+.22*fract(sd*7.3);let h2=.47+.33*fract(sd*3.7);
 let bi=u32(a.bn.x+.5);let kind=u32(a.a0.z+.5);
 if(kind==5u||a.a0.y>.5||(bi==15u&&typ!=1u)||(kind==2u&&h2<.30)||(kind==22u&&h2<.55)||(kind==23u&&h2<.85)){
  var reject:Fragment;reject.p=vec4f(0,0,-1,1);return reject;
 }
 var p=a.pos+m0*max(0.,h1*1.5-.45)+m1*((ftHash(sd*61.3)-.45)*.9)+m2*((ftHash(sd*17.9)-.25)*1.1)+m3*((ftHash(sd*43.7)-.35)*.9)+m4*.12+m5;
 if(bi==15u&&a.a0.w>.4){let r=clamp(ftEnv.clock.w*distance(frame.eye.xyz,root.xyz)*.62/.018,1.,5.);p*=vec3f(r,1,r);}
 if(a.a0.x>.5&&bi<9u){let r=.985+.05*h2;p*=vec3f(r,1,r);}
 let pose=FootPose(vec4f(0.,0.,0.,select(root.w,0.,f1.y>=.5)),vec4f(1.,1.,0.,0.),vec4f(f1.x,8.,1.,.5));
 let r=ftPlace(pose,a.bn,p,a.norm,vec3f(f1.z),1u,ftEnv.clock.x,sd);
 var w:vec3f;var normal62:vec3f;
 let lp=r.p+vec3f(0.,.02*f1.z,0.);
 if(f1.y>=.5){
  let f=ftFall62(lp,r.n,f1.y);
  w=root.xyz+ftYaw(f.p,root.w);normal62=ftYaw(f.n,root.w);
 }else{
  let ca=cos(f1.y);let sa= -sin(f1.y);
  w=root.xyz+ftPitch(lp,ca,sa);normal62=ftPitch(r.n,ca,sa);
 }
 var c=a.col;
 if(a.a0.x>.5){c*=f2.xyz;}
 else if(kind==6u){c=vec3f(.55,.52,.45);}
 else if(kind==1u){c*=mix(vec3f(.62,.56,.52),vec3f(1.05,1.,.95),h1);}
 else if(kind==3u&&a.col.x<.1){c*=vec3f(.95,.92,.80)*(.65+.7*h2);}
 var o=restVertex(w,normal62,c,min(fade,smoothstep(.55,1.25,distance(w,frame.eye.xyz))));
 o.flagUV=a.uv;o.flagSeed.x=sd;o.attire=vec3f(select(a.a0.w,.09,kind==4u&&a.a0.w>.095&&a.a0.w<.115),a.a0.x,f32(typ)+16.);o.attireP=a.pos;
 return o;
}
