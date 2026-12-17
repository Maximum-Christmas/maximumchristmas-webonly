const BURROW_BASE = [{x:-.75,y:5.75},{x:12.75,y:3.25}];
const burrows = BURROW_BASE.map(hole=>({...hole}));
const zones = {
  exposed:'#ef6667', shove:'#efbb7a', ice:'#99def4', sticky:'#ee8cb8',
  windup:'#ffd271', freeze:'#a8ecff', marked:'#f6d78e', reverse:'#dda9ff',
  tailwind:'#9cebd7', gear:'#d3ac79', train:'#ee987f', breath:'#a3efff'
};
let nightTime, powerZones, ribbons, blackoutUntil, foxCopies, glide;

function resetPowers(){
  nightTime = 0;
  powerZones = [];
  ribbons = new Map();
  blackoutUntil = 0;
  foxCopies = [];
  glide = {x:0,y:0};
}

function nearestDoor(point, predicate = ()=>true){
  let nearest = -1, best = Infinity;
  level.deliveries.forEach(([x,y],i)=>{
    const gap = distance(point,{x:x+.8,y:y+.8});
    if(predicate(i) && gap<best){nearest=i;best=gap;}
  });
  return nearest;
}

function useBurrow(){
  if(!guards.some(g=>g.kind==='snow_hare')) return;
  const entrance = burrows.findIndex(hole=>distance(player,hole)<1);
  if(entrance===-1){
    showToast('Get beside a turquoise burrow to travel.');
    return;
  }
  Object.assign(player,burrows[1-entrance]);
  sfx.burrow();
  glide = {x:0,y:0};
  showToast('Santa takes the long way underground.');
}

function inZone(point, zone){
  if(!zone.end) return distance(point,zone)<zone.radius;
  const dx = zone.end.x-zone.x, dy = zone.end.y-zone.y;
  const length = dx*dx+dy*dy;
  const t = length ? Math.max(0,Math.min(1,((point.x-zone.x)*dx+(point.y-zone.y)*dy)/length)) : 0;
  return Math.hypot(point.x-zone.x-t*dx,point.y-zone.y-t*dy)<zone.radius;
}

function affected(point,type){
  return powerZones.some(zone=>zone.type===type && nightTime>=zone.activeAt && inZone(point,zone));
}

function addZone(point,type,radius=1.1,duration=3.5,delay=.45,end){
  powerZones.push({x:point.x,y:point.y,type,radius,activeAt:nightTime+delay,until:nightTime+delay+duration,end});
}

const creatureActions = {
  snow_hare(g){
    if(guards.filter(guard=>guard.kind===g.kind).length>=7) return;
    const hole = burrows[Math.floor(nightTime/8)%2];
    guards.push({...g,...hole,index:Math.floor(nightTime/8)%g.route.length,nextPower:Infinity});
  },
  lamp_imp(g){
    const door = nearestDoor(g);
    houseLightOverrides[door] = true;
  },
  reindeer(g){
    g.chargeTarget = {x:player.x,y:player.y};
    g.chargeUntil = nightTime+1.25;
  },
  chimney_cat(g){
    g.chimney = ((g.chimney ?? nearestDoor(g))+1)%level.deliveries.length;
    const [x,y] = level.deliveries[g.chimney];
    Object.assign(g,{x:x+.8,y:y+.8});
  },
  gift_gnome(g){
    const door = nearestDoor(g,index=>!doneGifts.has(index));
    if(door>=0) ribbons.set(door,nightTime+3.5);
  },
  frost_fox(g){
    foxCopies.push({...g,expires:nightTime+3});
  },
  train_elf(){
    const k = WORLD.scale, track = {x:WORLD.cx,y:WORLD.cy-6.8*k};
    addZone(track,'train',.46,.7,1.2,{x:WORLD.cx+6.75*k,y:WORLD.cy+4.2*k});
  },
  nutcracker(g){
    for(const other of guards){
      if(distance(g,other)<3.8 && other.sight>0) other.faceUntil = nightTime+1.3;
    }
  },
  mirror_wolf(g){
    g.x = 2*WORLD.cx-g.x;
    g.y = 2*WORLD.cy-g.y;
  },
  window_ghost(){
    blackoutUntil = nightTime+3.5;
  },
  winter_dragon(g){
    const angle = Math.atan2(player.y-g.y,player.x-g.x);
    const end = {x:g.x+Math.cos(angle)*9,y:g.y+Math.sin(angle)*9};
    addZone(g,'breath',.95,1.2,1.4,end);
  }
};

function updatePowers(dt,paused=false){
  nightTime += dt;
  powerZones = powerZones.filter(zone=>zone.until>nightTime);
  foxCopies = foxCopies.filter(copy=>copy.expires>nightTime);
  if(paused){
    for(const g of guards){
      if(g.nextPower>0) g.nextPower += dt;
    }
  }
  for(const g of paused ? [] : guards){
    const power = creaturePowers[g.kind];
    if(power.every && nightTime>=g.nextPower){
      g.nextPower = nightTime+power.every;
      if(power.zone) addZone(g,power.zone,power.radius);
      creatureActions[g.kind]?.(g);
      creatureVoice(g);
    }
    if(g.kind==='gingerbread' && nightTime>=g.nextPower){
      const index = nearestDoor(g,index=>doneGifts.has(index));
      if(index>=0){
        const [x,y] = level.deliveries[index];
        if(distance(g,{x:x+.8,y:y+.8})<1){
          doneGifts.delete(index);
          updateGiftCount();
          g.nextPower = nightTime+6;
          sfx.stolen();
          creatureVoice(g,'steal');
          showToast('The Gingerbread Scout stole a present!');
        }
      }
    }
  }
  if(!giftIsActive('boots') && (affected(player,'train') || affected(player,'breath'))){
    sendToSleigh(affected(player,'train')?'The toy train caught Santa!':'The Winter Dragon caught Santa in its breath!');
  }
  const landing = powerZones.find(zone=>zone.type==='shove' && !zone.used && nightTime>=zone.activeAt && inZone(player,zone));
  if(landing && !giftIsActive('boots')){
    landing.used = true;
    const angle = Math.atan2(player.y-landing.y,player.x-landing.x);
    movePlayer(Math.cos(angle)*1.5,Math.sin(angle)*1.5);
  }
}

function drawPowers(){
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(islandCenter.x,islandCenter.y,islandWidth,islandDepth,0,0,Math.PI*2);
  ctx.clip();
  for(const zone of powerZones){
    const p = iso(zone.x,zone.y);
    ctx.save();
    ctx.globalAlpha *= nightTime<zone.activeAt ? .48 : .65;
    ctx.strokeStyle = zones[zone.type];
    if(nightTime<zone.activeAt) ctx.setLineDash([4,3]);
    ctx.beginPath();
    if(zone.end){
      const end = iso(zone.end.x,zone.end.y);
      ctx.lineWidth = zone.radius*20/WORLD.scale;
      ctx.moveTo(p.x,p.y);
      ctx.lineTo(end.x,end.y);
    }else{
      ctx.lineWidth = 1.5;
      ctx.ellipse(p.x,p.y,Math.SQRT2*zone.radius*WORLD.sx,Math.SQRT2*zone.radius*WORLD.sy,0,0,Math.PI*2);
    }
    ctx.stroke();
    ctx.restore();
  }
  if(guards.some(g=>g.kind==='snow_hare')){
    for(const hole of burrows){
      const p = iso(hole.x,hole.y);
      ellipse(p.x,p.y,13/WORLD.scale,7/WORLD.scale,'#65e4d6');
      ellipse(p.x,p.y,10/WORLD.scale,5/WORLD.scale,'#163631');
    }
  }
  for(const [index,until] of ribbons){
    if(until<=nightTime) continue;
    const [x,y] = level.deliveries[index];
    const p = iso(x+.8,y+.8);
    drawDiamond(p.x,p.y+8/WORLD.scale,15/WORLD.scale,8/WORLD.scale,'#bd4163','#ffd1db');
  }
  ctx.restore();
  for(const copy of foxCopies){
    ctx.save();
    ctx.globalAlpha *= .48;
    drawVision(copy);
    drawGuard(copy);
    ctx.restore();
  }
}
