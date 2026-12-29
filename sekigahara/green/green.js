// a3ed50f | Adapter only. The producer owns selection, pipelines and mesh draws.
// The host owns the GPUDevice, command encoder, attachments and temporal history.
export const viewWGSL = `struct ViewData {
 clip:mat4x4f,vp:mat4x4f,prior:mat4x4f,eye:vec4f,screen:vec4f,grid:vec4f,quality:vec4f,
}`;
const noop = () => {};
const off = Object.freeze({
  encode: noop, shadow: noop, draw: noop, commit: noop, destroy: noop,
  stats: Object.freeze({enabled:false})
});
function check(ok, message) { if (!ok) throw Error('green: '+message); }
function sync(value) { check(typeof value?.then !== 'function', 'async frame callback'); }

export async function createGreen(d, input, createVegetation) {
  if (createVegetation == null) return off;
  const {game,view,zView,groundData,ground,shadowSize,formats,options} = input;
  const {eng:E,troops:T,T3,U,world} = game;
  check(view && zView && view !== zView, 'missing separate view buffers');
  check(formats?.join('/') === (input.optic45?.sparse?'rgba8unorm/rgba16float/rg16float':input.optic45?'rgba8unorm/rgba16float/rg16float/r16float':'rgba8unorm/rgba16float/rgba16float'), 'MRT formats');
  check(groundData?.demBuf && groundData.levee && groundData.water &&
        groundData.sampler && groundData.mapScale>0, 'shared pose maps');
  const grass = E.scene.children.filter(m => {
    const u = m.material?.uniforms;
    return u?.uG && u.uGB && u.uKind;
  });
  const ctx = {
    game,E,T,U,T3,world,view,zView,viewWGSL,groundData,ground,shadowSize,formats,options,
    grass, get trees(){ return world.treeMesh; },
    get maps(){ return ground?.greenMaps; },
    demInfo:world.TU.uDemInfo.value, demHeight:world.TU.uDem.value.image.height,
    depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'greater-equal'},
    shadowDepthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'less',
                        depthBias:4,depthBiasSlopeScale:1.6}
  };
  const impl = await createVegetation(d,ctx);
  if (impl == null) return off;
  check(typeof impl.draw === 'function', 'missing draw(pass,frame)');
  const stats = {enabled:true, frames:0, epoch:0, resets:0, casts:!!impl.shadow,
                 grassMeshes:grass.length, treeUpdates:0, backend:impl.stats};
  // Borrowed objects live only during this frame. Do not hold them across submit.
  const f = {shadowSize,previousWind:{x:0,y:0}};
  let pending=false, rendered=false, shadowed=false;
  let lastTime=0, windX=0, windY=0, tree, treeTexture, treeVersion, clear;
  function encode(enc, {cam,params,zParams,epoch,reset,dt,still,outputW,outputH,shadowSize=f.shadowSize}) {
    check(!pending && epoch>stats.epoch && epoch===params[59] && epoch===zParams[59],
          'view epoch mismatch or frame not committed');
    check(cam.reversedDepth && params[54]===1 && zParams[54]===-1 &&
          zParams[52]===shadowSize && zParams[53]===shadowSize && params[55]===zParams[55],
          'view, shadow or screen mismatch');
    pending=true;
    rendered=shadowed=false;
    f.shadowSize=shadowSize;f.cam=cam; f.params=params; f.zParams=zParams; f.epoch=epoch; f.frame=params[55];
    f.width=params[52]; f.height=params[53]; f.outputW=outputW; f.outputH=outputH;
    f.upscale=f.width!==outputW || f.height!==outputH;
    f.dt=Math.max(0,dt??1/60); f.still=!!still; f.playing=!!game.play?.playing;
    f.reset=!!reset || !stats.frames || epoch!==stats.epoch+1;
    f.time=U.uTime.value; f.wind=U.uWind.value;
    f.previousTime=f.reset ? f.time : lastTime;
    f.previousWind.x=f.reset ? f.wind.x : windX;
    f.previousWind.y=f.reset ? f.wind.y : windY;
    f.wet=U.uWet.value; f.film=U.uFilm.value; f.sun=U.uSunDir.value;
    f.kusa=U.uKusa.value; f.clearing=world.clearing?.value ?? 0; f.veil=world.veil?.value;
    f.quality=E.Q.name; f.lod=E.Q.lod;
    f.treeLod=62+34*f.lod; f.shadowTreeLod=.6*f.treeLod;
    // glade edits the same Float32Array in-place, then sets tTree.needsUpdate.
    f.treeData=world.treeData; f.chunks=world.chunks; f.treeCount=world.treeCount;
    f.treeTexture=world.treeMesh?.[0]?.m.material.uniforms.tTree.value;
    f.treeVersion=f.treeTexture?.version;
    f.treeDataChanged=!stats.frames || tree!==f.treeData ||
      treeTexture!==f.treeTexture || treeVersion!==f.treeVersion;
    f.maps=ctx.maps;
    f.clearChanged=!stats.frames || clear!==f.maps?.clear;
    sync(impl.encode?.(enc,f));
  }
  function shadow(pass) {
    check(pending && !rendered && !shadowed, 'shadow order');
    shadowed=true;
    sync(impl.shadow?.(pass,f));
  }
  function draw(pass) {
    check(pending && !rendered && (!impl.shadow || shadowed), 'draw order');
    rendered=true;
    sync(impl.draw(pass,f));
  }
  function commit() {
    check(pending && rendered, 'submit order');
    sync(impl.commit?.(f));
    lastTime=f.time; windX=f.wind.x; windY=f.wind.y;
    tree=f.treeData; treeTexture=f.treeTexture; treeVersion=f.treeVersion; clear=f.maps?.clear;
    stats.epoch=f.epoch; stats.frames++; stats.resets+=+f.reset;
    stats.treeUpdates+=+f.treeDataChanged;
    pending=false;
  }
  return {encode,shadow,draw,commit,stats,destroy(){impl.destroy?.();}};
}
