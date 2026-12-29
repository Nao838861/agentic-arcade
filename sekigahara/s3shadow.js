// Opt-in S3 scheduler. Never feed a partially written back map to lighting.
export function scheduler3(n,budget=.5,pixelLimit=2){
 let active,front,last,speed=0,serial=0
 function decide({sun,dx,screen,reset,revision,time,side}){
  const s=[sun.x,sun.y,sun.z], y=s[1], v=[s[0]/Math.max(.02,y),s[2]/Math.max(.02,y)]
  function error(t){
   if(!t)return Infinity
   const x=v[0]-t.v[0],z=v[1]-t.v[1]
   const dist=Math.hypot(x,z)
   // 100 m relief projected onto the frozen light plane, plus a 20 m
   // caster at the near edge of the S3 receiver band in screen pixels.
   const parallel=x*t.s[0]+z*t.s[2]
   return Math.max(100*Math.sqrt(Math.max(0,x*x+z*z-parallel*parallel))/(dx*budget),20*dist*screen/pixelLimit)
  }
  const current={s,v,revision,time,side,serial:++serial}
  const delta=last?error(last):0
  const discontinuity=reset||!front||front.side!==side||revision!==front.revision||time<last.time||
   (Math.abs(front.s[1])>.95)!==(Math.abs(y)>.95)||!Number.isFinite(delta)
  const e=error(front)
  speed=discontinuity?0:Math.max(delta,speed*.85)
  last=current
  const output=(op,extra={})=>({op,age:serial-front.serial,error:error(front),rate:speed,...extra})
  if(discontinuity||e>=1||y<.02&&delta>0){
   front=current;active=null;return output('full',{forced:discontinuity})
  }
  if(!n)return output('hold')
  if(active&&error(active)>.72)active=null
  if(!active){
   if(e<Math.max(.40,Math.min(.77,.89-speed*n)))return output('hold')
   if(speed*Math.ceil(n/4)>.44)return output('hold')
   active={...current,done:0}
  }
  const start=active.done
  // Avoid indefinite restarts. At most four neighboring rectangles per frame.
  const want=Math.ceil((n-start)*speed*1.04/Math.max(.01,Math.min(.966-e,.48-error(active))))
  if(want>4&&start===0){active=null;return output('hold')}
  const count=Math.min(n-start,Math.max(1,Math.min(4,want)))
  active.done+=count
  const swap=active.done===n
  if(swap){front=active;active=null}
  return output('tile',{start,count,swap,remaining:n-start-count})
 }
 return {decide}
}
export async function createS3Stream(d,options,n,info){
 const decision=scheduler3(n,[.25,.5,1].includes(+options.get('s3Error'))?+options.get('s3Error'):.5)
 let tex,depth,view,clear,step,backEpoch,backTime
 const block=new Float32Array(64),backSun={x:0,y:0,z:0}
 const cols=n===16?4:8,rows=n/cols
 if(n){
  const m=d.createShaderModule({label:'S3 tile clear',code:
    '@vertex fn vs(@builtin(vertex_index) k:u32)->@builtin(position) vec4f {return vec4f(select(-1.,3.,k==1u),select(-1.,3.,k==2u),1.,1.);}'})
  clear=await d.createRenderPipelineAsync({label:'S3 tile depth reset',layout:'auto',vertex:{module:m,entryPoint:'vs'},depthStencil:{format:'depth32float',depthCompare:'always',depthWriteEnabled:true}})
  view=d.createBuffer({label:'S3 frozen camera',size:256,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
 }
 function begin(stage,inner,sun,cam,h,reset,revision,time,radius){
  const side=stage.size
  if(tex&&tex.width!==side){tex.destroy();tex=depth=null}
  const m=inner.block,{x,y,z}=cam.position
  const r=Math.max(Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12]),Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13]))
  const distance=Math.max(100,(.85-r)/Math.max(m[51],1.e-8))
  const screen=h*.5*Math.abs(cam.projectionMatrix.elements[5])/distance
  step=decision.decide({sun,dx:2*radius/side,screen,reset,revision,time,side})
  info.s3Step=step
  if(step.op==='tile'&&!step.start){
   if(!tex){
    tex=d.createTexture({label:'S3 unfinished',size:[side,side],format:'depth32float',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_SRC})
    depth=tex.createView()
   }
   backTime=time;backSun.x=sun.x;backSun.y=sun.y;backSun.z=sun.z
  }
  info.s3BackBytes=tex?4*side*side:0
  info.shadowBytesTotal=info.shadowBytes+info.s3BackBytes
  return step
 }
 function freeze(epoch){
  d.queue.writeBuffer(view,0,block);backEpoch=epoch
 }
 function render(enc,stage,ground,trees){
  if(step.op!=='tile')return
  const side=stage.size,w=side/cols,h=side/rows
  const pass=enc.beginRenderPass({label:'S3 partial',colorAttachments:[],depthStencilAttachment:{view:depth,depthLoadOp:'load',depthStoreOp:'store'}})
  let draws=0,triangles=0,boards=0
  for(let j=step.start;j<step.start+step.count;j++){
   const x=j%cols*w,y=Math.floor(j/cols)*h
   pass.setScissorRect(x,y,w,h);pass.setPipeline(clear);pass.draw(3)
   const land=ground.shadowTile3(pass,view,block,x,y,w,h,side,j===0)
   draws+=land.calls;triangles+=land.triangles
   boards+=trees.drawTile3(pass,view,block,x,y,w,h,side,j===0)
  }
  pass.end()
  Object.assign(step,{draws,triangles,boards})
  if(step.swap){
   // The last tile precedes all lighting passes in this command buffer.
   // Publish both parts before prepare() resolves its light bindings.
   const old=stage.tex,prev=stage.depth.view
   stage.tex=tex;stage.depth.view=depth;tex=old;depth=prev
   stage.block.set(block);d.queue.writeBuffer(stage.view,0,block)
   stage.when=backTime;stage.sun.copy(backSun);info.shadowEpochs[3]=backEpoch
  }
 }
 return {begin,freeze,render,block}
}
