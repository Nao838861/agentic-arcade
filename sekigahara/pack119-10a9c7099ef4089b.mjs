import './kit71-8964c17b4ab4d63c.mjs';
const cfg119={"id":"sakon","length":5935624,"sizes":[21086064,4792944,7028688],"after":[70021,0.66,"#5d4a31",0.85,0.85,1.55]};
// One exact kit cursor on the opening shortcut. No additional
// worker, and no changes to authored geometry, poses, or the normal builder.
async function decode119(bytes,serial){
 const start=performance.now(),reader=new Response(bytes).body.pipeThrough(new DecompressionStream('gzip')).getReader();
 const arrays=[],sizes=cfg119.sizes,width=[72,4,24];
 let slot=0,plane=0,pos=0,prev=0,dst=null;
 for(;;){
  const {value,done}=await reader.read();
  if(done)break;
  for(let j=0;j<value.length;){
   if(slot>=3)throw Error('length');
   if(!dst){dst=new Uint8Array(sizes[slot]);arrays.push(dst.buffer)}
   const step=width[slot],end=Math.min(value.length,j+(dst.length-pos+plane)/step);
   while(j<end){prev=(prev+value[j++])&255;dst[pos]=prev;pos+=step}
   if(pos>=dst.length){
    prev=0;
    if(++plane===step){plane=0;slot++;dst=null}
    pos=plane;
   }
  }
 }
 if(slot!==3)throw Error('short');
 return {id:cfg119.id,packed119:true,serial,after:cfg119.after,
  arrays:[new Float32Array(arrays[0]),new Uint32Array(arrays[1]),new Int8Array(arrays[2])],ms:performance.now()-start};
}

const plain119=globalThis.onmessage;
globalThis.onmessage=async e=>{
 const {id,serial,packed119}=e.data;
 if(id===cfg119.id&&packed119?.byteLength===cfg119.length&&serial?.length===6&&
    [44801,1.5,'#c89a3e',1,1,1].every((v,i)=>Object.is(v,serial[i]))){
  try{
   const m=await decode119(packed119,serial);
   globalThis.postMessage(m,m.arrays.map(a=>a.buffer));return;
  }catch(_){}
 }
 return plain119(e)
};
