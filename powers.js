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
  resetFinale();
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
  updateFinale(dt,paused);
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

// ---- Night 24 finale (levels.json "finale": true) ----
// Santa's Palace fills the middle of the island. In its courtyard the Snow Giant throws little
// snowmen at Santa. Each one lands, then chases him nose-first until it melts. A touch sends Santa
// to the sleigh. Hiding (cover, the cloak) makes them lose track, and the pause gift freezes them.
// All positions are world units from the island center, so the palace is the same size in world
// terms as the houses beside it (about four houses across).
const PALACE = {
  keep:{x0:-4.2,y0:-4.2,x1:-1,y1:-1,h:50},
  wings:[{x0:-4.6,y0:-1,x1:-3.8,y1:2.8,h:26},{x0:-1,y0:-4.6,x1:2.8,y1:-3.8,h:26}],
  towers:[{x:-4.2,y:-1,r:.78,h:66,roof:30},{x:-1,y:-4.2,r:.78,h:66,roof:30},{x:-4.2,y:3.1,r:.7,h:46,roof:24},{x:3.1,y:-4.2,r:.7,h:46,roof:24}],
  spire:{x:-2.6,y:-2.6,r:.85,h:112,roof:40},
  canes:[{x:3.7,y:-1.5},{x:-1.5,y:3.7}],
  giant:{x:.7,y:.7}, courtyard:{x:.5,y:.5,r:3.2}, pond:1.3,
  clear:7.2 // houses and trees keep this far from the island center
};
// Grow the whole layout together: footprints by PALACE_SIZE, heights a little less so it stays squat.
const PALACE_SIZE = 1.35;
(function grow(o){for(const k in o){const v=o[k];if(typeof v==='object')grow(v);else if(['x','y','x0','y0','x1','y1','r'].includes(k))o[k]=v*PALACE_SIZE;else if(k==='h'||k==='roof')o[k]=v*1.25}})(PALACE);
PALACE.clear *= PALACE_SIZE;
const MINI = {speed:1.55, life:9, max:3, every:3.2, range:10, firstAt:4, windup:.65, flight:1.05};
let finale = null;

function resetFinale(){
  finale = level?.finale ? {nextThrow:MINI.firstAt, windupAt:-1, minis:[], puffs:[], face:1, pondArmed:true} : null;
}
const palaceAt = (p) => ({x:WORLD.cx+p.x, y:WORLD.cy+p.y});
function finaleBlocks(x,y){
  if(!finale) return false;
  const rx = x-WORLD.cx, ry = y-WORLD.cy, pad = .22;
  const inBox = b => rx>b.x0-pad && rx<b.x1+pad && ry>b.y0-pad && ry<b.y1+pad;
  if(inBox(PALACE.keep) || PALACE.wings.some(inBox)) return true;
  if(PALACE.towers.some(t=>Math.hypot(rx-t.x,ry-t.y)<t.r+pad)) return true;
  if(PALACE.canes.some(c=>Math.hypot(rx-c.x,ry-c.y)<.3)) return true;
  return Math.hypot(rx-PALACE.giant.x,ry-PALACE.giant.y)<.85;
}
function finaleHidden(){
  return isSheltered() || giftIsActive('cloak') || (inBush() && !affected(player,'exposed'));
}
function poofMinis(){
  if(!finale) return;
  for(const m of finale.minis) finale.puffs.push({x:m.land.x,y:m.land.y,...(m.state==='flying'?{}:{x:m.x,y:m.y}),t:0});
  finale.minis = [];
  finale.windupAt = -1;
  finale.nextThrow = nightTime+MINI.every;
}
function throwTarget(giant){
  const ang = Math.atan2(giant.y-player.y, giant.x-player.x);
  for(const [lead,turn] of [[2.2,0],[2.6,.5],[2.6,-.5],[1.6,1.2],[1.6,-1.2]]){
    const t = {x:player.x+Math.cos(ang+turn)*lead, y:player.y+Math.sin(ang+turn)*lead};
    if(Math.hypot(t.x-WORLD.cx,t.y-WORLD.cy)<WORLD.radius-.6 && !finaleBlocks(t.x,t.y)) return t;
  }
  return null;
}
function updateFinale(dt,paused){
  if(!finale) return;
  finale.puffs = finale.puffs.filter(p=>(p.t+=dt)<.6);
  if(paused) return;
  const giant = palaceAt(PALACE.giant), hidden = finaleHidden();
  // The Snow Giant stands in a frozen pond. Walk onto it and the ice gives way (see underglobe.js).
  const toGiant = distance(player,giant);
  if(toGiant>PALACE.pond+.9) finale.pondArmed = true;
  if(finale.pondArmed && toGiant<PALACE.pond){ enterUnderglobe(); return; }
  finale.face = player.x-player.y >= giant.x-giant.y ? 1 : -1;
  const live = finale.minis.filter(m=>m.state!=='melting').length;
  if(finale.windupAt<0 && nightTime>=finale.nextThrow && !hidden && live<MINI.max && distance(giant,player)<MINI.range){
    finale.windupAt = nightTime;
  }
  if(finale.windupAt>=0 && nightTime-finale.windupAt>=MINI.windup){
    finale.windupAt = -1;
    finale.nextThrow = nightTime+MINI.every;
    const land = hidden ? null : throwTarget(giant);
    if(land){
      finale.minis.push({state:'flying', from:giant, land, x:giant.x, y:giant.y, t:0, age:0, phase:Math.random()*6, heading:Math.random()*6.28, dir:1});
      creatureVoice({kind:'snow_giant',...giant});
    }
  }
  for(const m of finale.minis){
    if(m.state==='flying'){
      m.t += dt/MINI.flight;
      m.x = m.from.x+(m.land.x-m.from.x)*Math.min(1,m.t);
      m.y = m.from.y+(m.land.y-m.from.y)*Math.min(1,m.t);
      if(m.t>=1){ m.state='chasing'; m.age=0; finale.puffs.push({x:m.x,y:m.y,t:0}); creatureVoice({kind:'mini_snowman',x:m.x,y:m.y},'land'); }
      continue;
    }
    m.age += dt;
    if(m.state==='chasing' && m.age>=MINI.life){ m.state='melting'; m.age=0; continue; }
    if(m.state==='melting') continue;
    let hx, hy, speed = MINI.speed;
    if(hidden){ m.heading += Math.sin(worldTime*1.3+m.phase)*dt*2; hx=Math.cos(m.heading); hy=Math.sin(m.heading); speed = .55; }
    else { const d = distance(m,player)||1; hx=(player.x-m.x)/d; hy=(player.y-m.y)/d; m.heading=Math.atan2(hy,hx); }
    const step = speed*dt, ok = (x,y)=>!finaleBlocks(x,y) && Math.hypot(x-WORLD.cx,y-WORLD.cy)<WORLD.radius-.3 && Math.hypot(x-player.spawnX,y-player.spawnY)>sleighShelter+.25;
    if(ok(m.x+hx*step,m.y+hy*step)){ m.x+=hx*step; m.y+=hy*step; }
    else if(ok(m.x+Math.sign(hx)*step,m.y)) m.x+=Math.sign(hx)*step;
    else if(ok(m.x,m.y+Math.sign(hy)*step)) m.y+=Math.sign(hy)*step;
    else m.heading += 1.7;
    if(Math.abs(hx-hy)>.05) m.dir = hx-hy>0 ? 1 : -1;
    if(!hidden && m.age>.35 && distance(m,player)<.5){
      creatureVoice({kind:'mini_snowman',x:m.x,y:m.y},'spot');
      sendToSleigh('A little snowman bonked Santa with its carrot nose! Back to the sleigh.');
      return;
    }
  }
  finale.minis = finale.minis.filter(m=>!(m.state==='melting' && m.age>.9));
}

// Drawing. Everything is drawn at house scale and shrinks with the world, like drawHouse.
function palaceBox(b,walls,shade,top){
  const u = 1/WORLD.scale, P=(x,y,z=0)=>{const q=iso(WORLD.cx+x,WORLD.cy+y);return{x:q.x,y:q.y-z*u}};
  const poly=(pts,fill)=>{ctx.beginPath();pts.forEach((q,k)=>k?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.closePath();ctx.fillStyle=fill;ctx.fill()};
  poly([P(b.x0,b.y1),P(b.x1,b.y1),P(b.x1,b.y1,b.h),P(b.x0,b.y1,b.h)],walls);
  poly([P(b.x1,b.y0),P(b.x1,b.y1),P(b.x1,b.y1,b.h),P(b.x1,b.y0,b.h)],shade);
  poly([P(b.x0,b.y0,b.h),P(b.x1,b.y0,b.h),P(b.x1,b.y1,b.h),P(b.x0,b.y1,b.h)],top);
  // crenellations along the two front edges, and a row of warm windows
  const n = Math.max(3,Math.round((b.x1-b.x0+b.y1-b.y0)*1.6));
  for(let i=0;i<n;i++){
    const f=(i+.5)/n, along=f*(b.x1-b.x0+b.y1-b.y0), onLeft=along<(b.x1-b.x0);
    const at = onLeft ? [b.x0+along,b.y1] : [b.x1,b.y1-(along-(b.x1-b.x0))];
    const q = P(at[0],at[1],b.h);
    ctx.fillStyle = onLeft ? walls : shade;
    ctx.fillRect(q.x-2.2*u,q.y-5*u,4.4*u,5*u);
    if(b.h>30 && i%2===0){
      const w = P(at[0],at[1],b.h*.55);
      ctx.fillStyle='#ffd77a';ctx.fillRect(w.x-1.8*u,w.y-5*u,3.6*u,7*u);
      ctx.fillStyle='#e9a94a';ctx.fillRect(w.x-1.8*u,w.y+1*u,3.6*u,1*u);
    }
  }
  ctx.fillStyle='rgba(255,255,255,.85)';
  const s1=P(b.x0,b.y1,b.h),s2=P(b.x1,b.y1,b.h),s3=P(b.x1,b.y0,b.h);
  ctx.beginPath();ctx.moveTo(s1.x,s1.y);ctx.lineTo(s2.x,s2.y);ctx.lineTo(s3.x,s3.y);ctx.lineTo(s3.x,s3.y+2.4*u);ctx.lineTo(s2.x,s2.y+2.4*u);ctx.lineTo(s1.x,s1.y+2.4*u);ctx.closePath();ctx.fill();
}
function palaceTower(t,striped){
  const u = 1/WORLD.scale, q = iso(WORLD.cx+t.x,WORLD.cy+t.y), rx = Math.SQRT2*t.r*WORLD.sx, ry = Math.SQRT2*t.r*WORLD.sy, top = q.y-t.h*u;
  ctx.save();
  ctx.beginPath();ctx.moveTo(q.x-rx,top);ctx.lineTo(q.x-rx,q.y);ctx.ellipse(q.x,q.y,rx,ry,0,Math.PI,0,true);ctx.lineTo(q.x+rx,top);ctx.closePath();
  const body = ctx.createLinearGradient(q.x-rx,0,q.x+rx,0);
  body.addColorStop(0,'#f4e9dc');body.addColorStop(.6,'#e4d3c2');body.addColorStop(1,'#bfa996');
  ctx.fillStyle=body;ctx.fill();
  if(striped){
    ctx.clip();ctx.fillStyle='#c8363d';
    for(let y=top-rx*2;y<q.y+ry;y+=9*u){ctx.beginPath();ctx.moveTo(q.x-rx,y);ctx.lineTo(q.x+rx,y-rx*.9);ctx.lineTo(q.x+rx,y-rx*.9+4*u);ctx.lineTo(q.x-rx,y+4*u);ctx.closePath();ctx.fill()}
  }
  ctx.restore();
  if(!striped){ for(let k=1;k<=2;k++){ const wy=top+t.h*u*k/3; ctx.fillStyle='#ffd77a'; ctx.fillRect(q.x-1.6*u,wy,3.2*u,6*u); } }
  ellipse(q.x,top,rx,ry,'#efe2d3');
  ctx.fillStyle='#e8c264';ctx.fillRect(q.x-rx*1.12,top-1.2*u,rx*2.24,2.4*u);
  ctx.beginPath();ctx.moveTo(q.x-rx*1.15,top);ctx.lineTo(q.x,top-t.roof*u);ctx.lineTo(q.x+rx*1.15,top);ctx.ellipse(q.x,top,rx*1.15,ry*1.15,0,0,Math.PI,false);ctx.closePath();
  const roof = ctx.createLinearGradient(q.x-rx,0,q.x+rx,0);roof.addColorStop(0,'#e0514f');roof.addColorStop(.55,'#b8313a');roof.addColorStop(1,'#7f1f2a');
  ctx.fillStyle=roof;ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.9)';ctx.beginPath();ctx.moveTo(q.x,top-t.roof*u);ctx.lineTo(q.x-rx*.35,top-t.roof*u*.62);ctx.lineTo(q.x+rx*.2,top-t.roof*u*.66);ctx.closePath();ctx.fill();
  const tip = top-t.roof*u;
  if(striped){
    const glow = .6+.4*Math.sin(worldTime*2.4);
    ctx.save();ctx.globalCompositeOperation='lighter';ellipse(q.x,tip-5*u,12*u,12*u,`rgba(255,214,110,${.18*glow})`);ctx.restore();
    ctx.fillStyle='#ffd65e';ctx.beginPath();
    for(let k=0;k<10;k++){const a=-Math.PI/2+k*Math.PI/5,r=(k%2?2.6:6.2)*u;ctx.lineTo(q.x+Math.cos(a)*r,tip-5*u+Math.sin(a)*r)}
    ctx.closePath();ctx.fill();
  }else{ ctx.fillStyle='#e8c264';ctx.fillRect(q.x-.6*u,tip-6*u,1.2*u,6*u);ctx.fillStyle='#c8363d';ctx.fillRect(q.x,tip-6*u,5*u,3*u); }
}
function palaceDoor(){
  // a big arched door on the keep's front-left face, facing the courtyard
  const u=1/WORLD.scale, k=PALACE.keep, q=iso(WORLD.cx+(k.x0+k.x1)/2+.5,WORLD.cy+k.y1);
  ctx.fillStyle='#6a2b2b';ctx.beginPath();ctx.moveTo(q.x-7*u,q.y+1*u);ctx.lineTo(q.x-7*u,q.y-14*u);ctx.arc(q.x,q.y-14*u,7*u,Math.PI,0);ctx.lineTo(q.x+7*u,q.y+1*u);ctx.closePath();ctx.fill();
  ctx.strokeStyle='#e8c264';ctx.lineWidth=1.4*u;ctx.stroke();
  ctx.fillStyle='#2e6b4c';ctx.beginPath();ctx.arc(q.x,q.y-24*u,4.5*u,0,Math.PI*2);ctx.fill();ctx.fillStyle='#c8363d';ctx.beginPath();ctx.arc(q.x,q.y-24*u,1.4*u,0,Math.PI*2);ctx.fill();
}
function drawCandyCane(x,y,len,width,rot=0){
  const r = len*.2;
  ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.lineCap='round';
  const path=()=>{ctx.beginPath();ctx.moveTo(0,len*.5);ctx.lineTo(0,-len*.5+r);ctx.arc(r,-len*.5+r,r,Math.PI,0,false);ctx.lineTo(r*2,-len*.5+r*1.7)};
  path();ctx.strokeStyle='#fbf6ee';ctx.lineWidth=width;ctx.stroke();
  path();ctx.strokeStyle='#d0333c';ctx.setLineDash([width*.9,width*.9]);ctx.stroke();
  ctx.restore();
}
function drawFinaleGround(){
  if(!finale) return;
  const c = PALACE.courtyard, q = iso(WORLD.cx+c.x,WORLD.cy+c.y), rx = Math.SQRT2*c.r*WORLD.sx, ry = Math.SQRT2*c.r*WORLD.sy;
  ellipse(q.x,q.y,rx,ry,'rgba(200,232,238,.5)');
  ctx.strokeStyle='rgba(232,194,100,.75)';ctx.lineWidth=1.6/WORLD.scale*2;ctx.beginPath();ctx.ellipse(q.x,q.y,rx,ry,0,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle='rgba(255,255,255,.45)';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(q.x,q.y,rx*.62,ry*.62,0,0,Math.PI*2);ctx.stroke();
  for(let i=0;i<8;i++){const a=i*Math.PI/4;ctx.beginPath();ctx.moveTo(q.x+Math.cos(a)*rx*.62,q.y+Math.sin(a)*ry*.62);ctx.lineTo(q.x+Math.cos(a)*rx,q.y+Math.sin(a)*ry);ctx.stroke()}
  // the giant's frozen pond, with cracks that glint to invite a closer look
  const gq = iso(WORLD.cx+PALACE.giant.x,WORLD.cy+PALACE.giant.y), prx = Math.SQRT2*PALACE.pond*WORLD.sx, pry = Math.SQRT2*PALACE.pond*WORLD.sy;
  ellipse(gq.x,gq.y,prx,pry,'rgba(150,214,236,.8)');
  ctx.strokeStyle='rgba(255,255,255,.75)';ctx.lineWidth=1.2/WORLD.scale*2;ctx.beginPath();ctx.ellipse(gq.x,gq.y,prx,pry,0,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle=`rgba(40,70,90,${.45+.25*Math.sin(worldTime*3)})`;ctx.lineWidth=.9/WORLD.scale*2;ctx.beginPath();
  for(const [a,l] of [[.3,.9],[1.9,.8],[2.9,.95],[4.4,.85],[5.5,.7]]){ctx.moveTo(gq.x+Math.cos(a)*prx*.45,gq.y+Math.sin(a)*pry*.45);ctx.lineTo(gq.x+Math.cos(a+.25)*prx*l*.75,gq.y+Math.sin(a+.25)*pry*l*.75);ctx.lineTo(gq.x+Math.cos(a)*prx*l,gq.y+Math.sin(a)*pry*l)}
  ctx.stroke();
  for(const m of finale.minis){
    if(m.state!=='flying') continue;
    const p = iso(m.land.x,m.land.y), pulse = .5+.5*Math.sin(worldTime*14);
    ctx.save();ctx.setLineDash([3,2]);ctx.strokeStyle=`rgba(239,102,103,${.55+pulse*.35})`;ctx.lineWidth=1.2;
    ctx.beginPath();ctx.ellipse(p.x,p.y,7*(1.4-m.t*.5)/WORLD.scale*2,3.6*(1.4-m.t*.5)/WORLD.scale*2,0,0,Math.PI*2);ctx.stroke();ctx.restore();
  }
}
function drawGiant(p){
  const winding = finale.windupAt>=0, wind = winding ? Math.min(1,(nightTime-finale.windupAt)/MINI.windup) : 0, d = finale.face;
  const bob = Math.sin(worldTime*2)*1.2;
  ctx.fillStyle='rgba(5,16,16,.42)';ctx.beginPath();ctx.ellipse(p.x,p.y+4,30,10,0,0,Math.PI*2);ctx.fill();
  ctx.save();ctx.translate(p.x,p.y);ctx.scale(d,1);
  const ball=(y,r)=>{const g=ctx.createRadialGradient(-r*.35,y-r*.4,r*.1,0,y,r);g.addColorStop(0,'#ffffff');g.addColorStop(.7,'#dfeeea');g.addColorStop(1,'#a9c4c0');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,y,r,0,Math.PI*2);ctx.fill()};
  ball(-19,21);ball(-50+bob*.4,16);
  // stick arms: the back one waves, the front one winds up over his head with a snowman in hand
  ctx.strokeStyle='#5b3b27';ctx.lineWidth=2.6;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(-13,-54);ctx.lineTo(-34,-62+Math.sin(worldTime*3)*4);ctx.lineTo(-40,-70+Math.sin(worldTime*3)*4);ctx.stroke();
  const arm = -0.5 - wind*2.1, hx = 13+Math.cos(arm)*30, hy = -56+Math.sin(arm)*30;
  ctx.beginPath();ctx.moveTo(13,-56);ctx.lineTo(hx,hy);ctx.stroke();
  if(winding) drawMiniBody(hx,hy-6,1,.8,0);
  ball(-76+bob,12.5);
  ctx.fillStyle='#c8363d';ctx.fillRect(-12,-66+bob,24,5);ctx.fillRect(4,-64+bob,6,14);ctx.fillStyle='#fbf6ee';ctx.fillRect(-6,-66+bob,4,5);ctx.fillRect(4,-56+bob,6,3);
  ctx.fillStyle='#1d2526';for(const y of [-45,-36,-26,-14])ctx.beginPath(),ctx.arc(1,y+(y<-30?bob*.4:0),2,0,Math.PI*2),ctx.fill();
  ctx.fillStyle='#1d2526';ctx.beginPath();ctx.arc(-3,-79+bob,1.9,0,Math.PI*2);ctx.arc(5,-79+bob,1.9,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#1d2526';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-6,-84+bob);ctx.lineTo(-1,-82+bob);ctx.moveTo(8,-84+bob);ctx.lineTo(3,-82+bob);ctx.stroke();
  for(let i=0;i<5;i++){ctx.beginPath();ctx.arc(-4+i*2.6,-71+bob+Math.sin(i/4*Math.PI)*2,1,0,Math.PI*2);ctx.fill()}
  ctx.fillStyle='#ee8a3a';ctx.beginPath();ctx.moveTo(1,-78+bob);ctx.lineTo(19,-75+bob);ctx.lineTo(1,-74+bob);ctx.closePath();ctx.fill();
  ctx.fillStyle='#1d2526';ctx.fillRect(-14,-89+bob,28,3.5);ctx.fillRect(-9,-108+bob,18,20);ctx.fillStyle='#c8363d';ctx.fillRect(-9,-93+bob,18,3.5);
  ctx.fillStyle='#2e6b4c';ctx.beginPath();ctx.ellipse(5,-93+bob,3,1.6,.5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#d0333c';ctx.beginPath();ctx.arc(3,-92+bob,1.4,0,Math.PI*2);ctx.fill();
  ctx.restore();
}
function drawMiniBody(x,y,dir,scale,hop){
  ctx.save();ctx.translate(x,y-hop);ctx.scale(dir*scale,scale);
  ctx.fillStyle='#f3faf7';ctx.beginPath();ctx.arc(0,-5,5.4,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(0,-13.5,4.2,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#5b3b27';ctx.lineWidth=1.1;ctx.lineCap='round';const flail=Math.sin(worldTime*16+x)*3;
  ctx.beginPath();ctx.moveTo(-4,-7);ctx.lineTo(-9,-11+flail);ctx.moveTo(4,-7);ctx.lineTo(9,-11-flail);ctx.stroke();
  ctx.fillStyle='#1d2526';ctx.beginPath();ctx.arc(.6,-15,.9,0,Math.PI*2);ctx.arc(3,-15,.9,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#ee8a3a';ctx.beginPath();ctx.moveTo(2.4,-14);ctx.lineTo(11,-12.6);ctx.lineTo(2.4,-12);ctx.closePath();ctx.fill();
  ctx.fillStyle='#c8363d';ctx.fillRect(-3.6,-10.4,7.2,1.8);
  ctx.restore();
}
function drawMini(m){
  const p = iso(m.x,m.y);
  if(m.state==='flying'){
    const t=Math.min(1,m.t), h=70*(1-t)+95*Math.sin(Math.PI*t);
    ctx.fillStyle=`rgba(5,16,16,${.15+.3*t})`;ctx.beginPath();ctx.ellipse(p.x,p.y+2,6*t+2,2.4*t+1,0,0,Math.PI*2);ctx.fill();
    ctx.save();ctx.translate(p.x,p.y-h);ctx.rotate(t*Math.PI*3);drawMiniBody(0,8,m.dir,1,0);ctx.restore();
    return;
  }
  ctx.fillStyle='rgba(5,16,16,.42)';ctx.beginPath();ctx.ellipse(p.x,p.y+1.5,6,2.4,0,0,Math.PI*2);ctx.fill();
  if(m.state==='melting'){
    const f = Math.min(1,m.age/.9);
    ellipse(p.x,p.y+1,6+f*4,2.4+f*1.4,'rgba(200,232,238,.7)');
    ctx.save();ctx.globalAlpha*=1-f;ctx.translate(p.x,p.y);ctx.scale(1,1-f*.8);drawMiniBody(0,0,m.dir,1,0);ctx.restore();
    return;
  }
  const blink = m.age>MINI.life-2 && Math.sin(m.age*20)>0;
  ctx.save();if(blink)ctx.globalAlpha*=.55;drawMiniBody(p.x,p.y,m.dir,1,Math.abs(Math.sin(worldTime*11+m.phase))*3);ctx.restore();
}
function drawPuff(f){
  const p = iso(f.x,f.y), k = f.t/.6;
  ctx.save();ctx.globalAlpha*=1-k;ctx.fillStyle='#f3faf7';
  for(let i=0;i<7;i++){const a=i/7*Math.PI*2;ctx.beginPath();ctx.arc(p.x+Math.cos(a)*(4+k*12),p.y-3+Math.sin(a)*(2+k*5),3*(1-k*.5),0,Math.PI*2);ctx.fill()}
  ctx.restore();
}
function finaleEntities(list){
  if(!finale) return;
  const at = (x,y)=>({x:WORLD.cx+x,y:WORLD.cy+y}), z = (x,y)=>WORLD.cx+WORLD.cy+x+y;
  const k = PALACE.keep;
  list.push({z:z((k.x0+k.x1)/2,(k.y0+k.y1)/2),draw:()=>{palaceBox(k,'#f2e6d8','#d6c1ad','#fbf3e8');palaceDoor()}});
  list.push({z:z(PALACE.spire.x,PALACE.spire.y)+.05,draw:()=>palaceTower(PALACE.spire,true)});
  PALACE.wings.forEach(w=>list.push({z:z((w.x0+w.x1)/2,(w.y0+w.y1)/2),draw:()=>palaceBox(w,'#ecdcca','#cfb8a3','#f8efe3')}));
  PALACE.towers.forEach(t=>list.push({z:z(t.x,t.y)+.02,draw:()=>palaceTower(t,false)}));
  PALACE.canes.forEach(c=>list.push({z:z(c.x,c.y),draw:()=>{const q=iso(WORLD.cx+c.x,WORLD.cy+c.y),u=1/WORLD.scale;drawCandyCane(q.x,q.y-24*u,48*u,6*u,0)}}));
  const g = at(PALACE.giant.x,PALACE.giant.y);
  list.push({z:g.x+g.y+.15,draw:()=>drawAt(g,()=>drawGiant(iso(g.x,g.y)))});
  for(const m of finale.minis) list.push({z:m.x+m.y+(m.state==='flying'?60:.15),draw:()=>drawAt(m,()=>drawMini(m))});
  for(const f of finale.puffs) list.push({z:f.x+f.y+.3,draw:()=>drawAt(f,()=>drawPuff(f))});
}
