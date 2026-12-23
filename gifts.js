const giftPowers = [
  {id:'dash', name:'Emergency Eggnog', color:'#f2b65d', duration:7, hint:'Run faster for 7 seconds.'},
  {id:'cloak', name:'Coal of Anonymity', color:'#bba4ec', duration:7, hint:'Disappear from creature sight for 7 seconds.'},
  {id:'pause', name:'Out-of-Office Ornament', color:'#8cdfd7', duration:5, hint:'Freeze every creature for 5 seconds.'},
  {id:'boots', name:'Elf-Issued Nonsense Boots', color:'#f4a1ab', duration:9, hint:'Ignore ground effects for 9 seconds.'}
];
let giftPickups = [], equippedGift = null, activeGift = null, giftUntil = 0;

function prepareGifts(){
  equippedGift = activeGift = null;
  giftUntil = 0;
  const rand = seeded(level.seed + 811);
  const spawn = {x:player.spawnX,y:player.spawnY};
  const candidates = [];
  for(let x=Math.floor(WORLD.cx-WORLD.radius);x<=WORLD.cx+WORLD.radius;x++){
    for(let y=Math.floor(WORLD.cy-WORLD.radius);y<=WORLD.cy+WORLD.radius;y++){
      const point = {x,y};
      if(distance(point,{x:WORLD.cx,y:WORLD.cy})>WORLD.radius-1.7) continue;
      if(level.deliveries.some(([hx,hy])=>distance(point,{x:hx+.6,y:hy+.6})<2.2)) continue;
      if(level.finale && distance(point,{x:WORLD.cx,y:WORLD.cy})<PALACE.clear-1) continue;
      if(distance(point,spawn)<1.6 || burrows.some(hole=>distance(point,hole)<1.6)) continue;
      if(level.hiding.some(([hx,hy])=>distance(point,{x:hx,y:hy})<1.5)) continue;
      candidates.push(point);
    }
  }
  const near = candidates.filter(point=>distance(point,spawn)<4);
  const first = near[Math.floor(rand()*near.length)];
  const far = candidates.filter(point=>distance(point,first)>5 && distance(point,spawn)>6);
  giftPickups = [first,far[Math.floor(rand()*far.length)]].map((point,index)=>({
    ...point,
    power:giftPowers[(level.day-1+index)%giftPowers.length]
  }));
  updateGiftHud();
}

function updateGiftHud(){
  $('#heldGift').textContent = equippedGift ? `R · ${equippedGift.name}` : 'Gift slot empty';
  $('#giftHint').textContent = equippedGift?.hint || 'Walk over a ribboned box to pick it up.';
  const touchGift = $('#touchGift');
  touchGift.hidden = !equippedGift;
  touchGift.setAttribute('aria-label', equippedGift ? `Unwrap ${equippedGift.name}` : 'Unwrap gift');
  updateGiftTimer();
}

function updateGiftTimer(){
  const timeLeft = activeGift ? Math.max(0, Math.ceil(giftUntil-nightTime)) : 0;
  const timer = $('#activeGift');
  timer.hidden = timeLeft===0;
  if(timeLeft){
    const label = `${activeGift.name} · ${timeLeft}s`;
    if(timer.textContent!==label) timer.textContent = label;
  }
}

function giftIsActive(id){
  return activeGift?.id===id && nightTime<giftUntil;
}

function collectGift(){
  if(equippedGift) return;
  const index = giftPickups.findIndex(pickup=>distance(player,pickup)<.8);
  if(index<0) return;
  equippedGift = giftPickups.splice(index,1)[0].power;
  updateGiftHud();
  sfx.pickup();
  showToast(`${equippedGift.name} acquired. ${touchMode?'Tap it to unwrap.':'Press R to unwrap.'}`);
}

function useGift(){
  if(!equippedGift || nightTime<giftUntil) return;
  activeGift = equippedGift;
  equippedGift = null;
  giftUntil = nightTime+activeGift.duration;
  sfx.unwrap();
  updateGiftHud();
  showToast(activeGift.hint);
}

function drawGift(pickup){
  const p = iso(pickup.x,pickup.y);
  const bob = Math.sin(worldTime*4+pickup.x)*2;
  ellipse(p.x,p.y+3,10,5,'rgba(220,247,238,.48)');
  ctx.save();
  ctx.translate(p.x,p.y+bob);
  ctx.fillStyle = pickup.power.color;
  ctx.fillRect(-8,-13,16,12);
  ctx.fillStyle = '#263938';
  ctx.fillRect(-1,-13,3,12);
  ctx.fillStyle = '#fff4cb';
  ctx.fillRect(-9,-14,18,3);
  ctx.fillRect(-1,-14,3,5);
  ctx.strokeStyle = '#fff4cb';
  ctx.beginPath();
  ctx.moveTo(0,-14);
  ctx.quadraticCurveTo(-10,-22,-6,-15);
  ctx.lineTo(0,-14);
  ctx.quadraticCurveTo(10,-22,6,-15);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}
