const textures=new Map();
const palettes={
  magnet_rift:'#8ddfef',canyon_rush:'#f4b77a',pulse_stage:'#c49aea',orbit_flick:'#9dcaff',patch_bay:'#83e7df',
  crate_shift:'#edc987',crystal_sort:'#a8dfb2',dive_veil:'#8ddada',hex_bloom:'#eac38f',comet_relay:'#aaeaf2'
};
export function loadStageTexture(id,ready){
  if(!Object.hasOwn(palettes,id))return;
  const cached=textures.get(id);
  if(cached){
    if(cached.complete&&cached.naturalWidth)ready();
    else if(!cached.complete)cached.addEventListener('load',ready,{once:true});
    return;
  }
  const img=new Image();
  img.onload=ready;
  img.onerror=()=>textures.delete(id);
  img.src='/media/stage-'+id+'.webp';
  textures.set(id,img);
}
export function paintStage(ctx,id,input){
  const img=textures.get(id);
  if(input.detail&&input.scenery&&img?.complete&&img.naturalWidth){
    ctx.save();ctx.globalAlpha=input.contrast?.15:.37;
    ctx.drawImage(img,0,0,360,420);ctx.restore();
  }
}
export function frameStage(ctx,id,input){
  if(!Object.hasOwn(palettes,id))return;
  const ink=palettes[id];
  ctx.save();
  ctx.strokeStyle=ink+(input.contrast?'aa':'60');ctx.lineWidth=1;
  ctx.strokeRect(4.5,4.5,351,411);
  ctx.strokeStyle=ink+'be';ctx.lineWidth=2;
  for(const [x,y,dx,dy] of [[5,5,1,1],[355,5,-1,1],[5,415,1,-1],[355,415,-1,-1]]){
    ctx.beginPath();ctx.moveTo(x,y+dy*12);ctx.lineTo(x,y);ctx.lineTo(x+dx*12,y);ctx.stroke();
  }
  ctx.restore();
}
