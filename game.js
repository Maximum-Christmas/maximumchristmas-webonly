const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
// Draw at the screen's real resolution (capped at 2x) so the game is sharp on phones and retina screens.
// Everything still draws in the 800x470 layout; draw() applies the DPR scale each frame.
const DPR = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
canvas.width = Math.round(W*DPR); canvas.height = Math.round(H*DPR);
// On a narrow display (phones) the play camera zooms in further so Santa stays thumb-sized.
// viewZoom is 1 whenever the canvas is shown 640px wide or more, so desktop play is unchanged.
let viewZoom = 1;
new ResizeObserver(()=>{const w=canvas.clientWidth;if(w)viewZoom=Math.min(1.5,Math.max(1,640/w))}).observe(canvas);
const ORB = { x: 400, y: 222, r: 203 };
const WORLD = { cx: 6, cy: 4.5, radius: 10, sx: 12, sy: 7.2, ox: 382, oy: 209.4, scale: 1 };
// Bigger worlds: from night 12 each night adds a house (night 12 has 4, night 24 has 16) and the
// island holds more ground. The globe stays the same size on screen, so everything inside is drawn
// smaller. WORLD.scale is that growth factor: 1 up to night 11, about 2 by night 24.
const BIG_WORLD_FROM = 12, HOUSE_GROWTH = .08;
function nightHouseCount(night){return night.day>=BIG_WORLD_FROM?Math.max(night.deliveries.length,3+night.day-BIG_WORLD_FROM+1):night.deliveries.length}
function setWorldScale(k){WORLD.scale=k;WORLD.radius=10*k;WORLD.sx=12/k;WORLD.sy=7.2/k;WORLD.ox=400-(WORLD.cx-WORLD.cy)*WORLD.sx;WORLD.oy=285-(WORLD.cx+WORLD.cy)*WORLD.sy;burrows.forEach((hole,i)=>{hole.x=WORLD.cx+(BURROW_BASE[i].x-WORLD.cx)*k;hole.y=WORLD.cy+(BURROW_BASE[i].y-WORLD.cy)*k})}
function prepareNight(night){
  if(night._scale)return;
  const houses=nightHouseCount(night),k=night.day>=BIG_WORLD_FROM?1+HOUSE_GROWTH*(houses-3):1;
  const spread=([x,y])=>[WORLD.cx+(x-WORLD.cx)*k,WORLD.cy+(y-WORLD.cy)*k];
  night.deliveries=night.deliveries.map(spread);
  night.hiding=night.hiding.map(spread);
  night.patrols=night.patrols.map(p=>({...p,route:p.route.map(spread)}));
  night.hazards=(night.hazards||[]).map(h=>({...h,at:spread(h.at)}));
  const [sx,sy]=spread([1,7.7]);night._spawn={x:sx,y:sy};
  const radius=10*k,rand=seeded(night.seed+4242),mat=([x,y])=>({x:x+.8,y:y+.8});
  const nearRoute=pt=>night.patrols.some(p=>p.route.some(([x,y])=>distance(pt,{x,y})<1.2));
  for(let tries=0,gap=3.2;night.deliveries.length<houses&&tries<6000;tries++){
    if(tries&&tries%1500===0)gap-=.4;
    const a=rand()*Math.PI*2,r=Math.sqrt(rand())*(radius-2.2),g=[WORLD.cx+Math.cos(a)*r-.8,WORLD.cy+Math.sin(a)*r-.5],door=mat(g);
    if(night.deliveries.some(h=>distance(door,mat(h))<gap))continue;
    if(distance(door,night._spawn)<2.6||nearRoute(door))continue;
    if(night.finale&&distance(door,{x:WORLD.cx,y:WORLD.cy})<PALACE.clear)continue;
    if(night.hiding.some(([x,y])=>distance(door,{x,y})<1.4)||night.hazards.some(h=>distance(door,{x:h.at[0],y:h.at[1]})<1.6))continue;
    night.deliveries.push(g);
  }
  night._scale=k;
}
const playScale=()=>PLAY_SCALE*Math.sqrt(WORLD.scale)*viewZoom;
function drawAt(at,draw){const k=WORLD.scale;if(k===1){draw();return}const p=iso(at.x,at.y);ctx.save();ctx.translate(p.x,p.y);ctx.scale(1/k,1/k);ctx.translate(-p.x,-p.y);draw();ctx.restore()}
const palettes = {
  pine: ['#315344','#3b624d','#426c52','#28483d','#a8c2a5'],
  copper: ['#534b3c','#65543f','#786347','#403d34','#c6a979'],
  blue: ['#344f60','#3d5e6d','#466e7b','#2c4656','#a9c7d1'],
  violet: ['#48485d','#56536c','#66617a','#393c52','#b8adc9'],
  ice: ['#47717a','#54858a','#659397','#3d626e','#c4e0df'],
  gold: ['#626044','#756947','#85784d','#4b4d3e','#d8c78f'],
  candy: ['#644b4a','#755451','#88645a','#504044','#d8b69b'],
  aurora: ['#295454','#35655a','#426f5e','#24454c','#a5d5bf']
};
const $ = s => document.querySelector(s);
const calendar = $('#calendar');
const safeStore = { get(){ try{return JSON.parse(localStorage.getItem('maximumChristmasSave'))||{unlocked:1,done:[]}}catch{return {unlocked:1,done:[]}} }, set(v){try{localStorage.setItem('maximumChristmasSave',JSON.stringify(v))}catch{}} };
// Release rules: night n opens on December n, 2026, in the player's local time.
// PREVIEW_MODE is on everywhere except the production domain (staging, localhost). It shows the
// "Preview any night" picker. In preview, ?date=2026-12-05 pretends it is that day and ?preview=0 shows production behavior.
const SEASON_START = Date.UTC(2026, 11, 1);
const PRODUCTION_HOSTS = ['maximumchristmas.com', 'www.maximumchristmas.com', 'christmas.airshipgames.com'];
const urlParams = new URLSearchParams(location.search);
const PREVIEW_MODE = !PRODUCTION_HOSTS.includes(location.hostname) && urlParams.get('preview') !== '0';
function seasonToday(){const fake=urlParams.get('date');if(PREVIEW_MODE&&/^\d{4}-\d{2}-\d{2}$/.test(fake||'')){const [y,m,d]=fake.split('-').map(Number);return Date.UTC(y,m-1,d)}const n=new Date();return Date.UTC(n.getFullYear(),n.getMonth(),n.getDate())}
function nightsOpen(){return Math.max(1,Math.min(24,Math.floor((seasonToday()-SEASON_START)/864e5)+1))}
let openNights = nightsOpen();
const tutorialStore = { seen(){try{return localStorage.getItem('maximumChristmasHowTo')==='1'}catch{return false}}, mark(){try{localStorage.setItem('maximumChristmasHowTo','1')}catch{}} };
let touchMode = false; // on after the first touch on the page; turns on the on-screen controls
let howOpen = false, howShownAt = 0, howSeenNow = false, coachStage = -1;
const COACH = [`Use WASD or the arrow keys to move`,`Follow the glowing doorstep`,`Nice! Deliver the rest without being seen`];
function setCoach(n){if(selectedDay!==1||n<=coachStage||n>2)return;coachStage=n;$('#statusText').textContent=n===0&&touchMode?'Drag on the left side of the screen to move':COACH[n]}
let save = safeStore.get(), levels = [], level, selectedDay = 1, doneGifts = new Set();
let player = {x:1,y:7.7,spawnX:1,spawnY:7.7}, keys = {}, guards = [], snow = [], decor = [], particles = [], houseLightOverrides = {};
let lastFrame = 0, toastTimer, alertTotal = 0, missionWon = false, globeRotation = 0, worldTime = 0;
let cameraState = 'outside', sequenceTime = 0, snowActive = false, canes = [];
// The finale (night 24) shakes harder and longer, and its zoom-in stops to show Santa's Palace first.
const shakeSeconds = () => level?.finale ? 1.75 : 1.08, zoomInSeconds = () => level?.finale ? 4.2 : 1.8;
const iso = (x,y) => ({x:WORLD.ox+(x-y)*WORLD.sx, y:WORLD.oy+(x+y)*WORLD.sy});
const islandCenter = iso(WORLD.cx, WORLD.cy);
const islandWidth = Math.SQRT2 * WORLD.radius * WORLD.sx;
const islandDepth = Math.SQRT2 * WORLD.radius * WORLD.sy;
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const sleighShelter = 1.25;
const DELIVER_KEY_LABEL = 'E or Enter', DELIVER_RANGE = 1.15, PLAY_SCALE = 4.45;
const isSheltered = () => Math.hypot(player.x-player.spawnX,player.y-player.spawnY)<sleighShelter
  || nightTime<player.shelteredUntil;

function seeded(seed){let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}}
function showToast(text){const el=$('#toast');el.textContent=text;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),1700)}
function initCalendar(){calendar.innerHTML='';for(const dow of ['S','M','T','W','T','F','S']){const h=document.createElement('span');h.className='cal-dow';h.textContent=dow;calendar.appendChild(h)}const lead=new Date(SEASON_START).getUTCDay();for(let i=0;i<lead;i++){const blank=document.createElement('span');blank.className='cal-blank';calendar.appendChild(blank)}for(let d=1;d<=24;d++){const b=document.createElement('button');b.className='cal-day';b.type='button';b.dataset.day=d;b.textContent=d;b.addEventListener('click',()=>loadDay(d));calendar.appendChild(b)}const xmas=document.createElement('span');xmas.className='cal-xmas';xmas.title='Christmas Day';xmas.innerHTML='25<span class="tiny-star">★</span>';calendar.appendChild(xmas);updateCalendar()}
function updateCalendar(){calendar.querySelectorAll('.cal-day').forEach(b=>{const d=Number(b.dataset.day),played=save.done.includes(d),locked=d>openNights;b.className='cal-day'+(d===selectedDay?' current':played?' done':locked?' locked':'')+(d===openNights&&!locked?' today':'');b.disabled=locked;b.innerHTML=d+(played?'<span class="tiny-star">✓</span>':'');b.setAttribute('aria-label',`December ${d}${played?', delivered':locked?', opens on December '+d:', open'}`)});if(PREVIEW_MODE)$('#nightPreview').value=selectedDay}
function setCameraState(state){if(cameraState==='underworld'&&state!=='underworld')ugCleanup();if(state!==cameraState){if(state==='shaking')level.finale?sfx.bigShake():sfx.shake();else if(state==='zoom-in')level.finale?sfx.palace():sfx.zoomIn();else if(state==='zoom-out')sfx.zoomOut()}cameraState=state;sequenceTime=0;updatePlayFull();$('#startCard').hidden=state!=='outside';$('#completeCard').hidden=state!=='complete';document.querySelector('.canvas-frame').classList.toggle('in-world',state==='playing');if(typeof feedbackPanel!=='undefined')feedbackPanel.setVisible(state!=='playing'&&state!=='underworld')}
const creatureById = new Map(creatures.map(creature=>[creature.id,creature]));

function buildPatrols(night){
  const debut = creatures[night.day-1];
  const available = creatures.slice(0,night.day);
  const patrols = night.patrols.filter(patrol=>available.includes(creatureById.get(patrol.kind || 'watchman')));
  const rand = seeded(night.seed + 17);
  const strength = (night.day-1) / (creatures.length-1);

  function addPatrol(creature, radius){
    const angle = rand() * Math.PI * 2;
    const route = Array.from({length:4},(_,index)=>{
      const heading = angle + index * Math.PI / 2;
      return [WORLD.cx + Math.cos(heading)*radius, WORLD.cy + Math.sin(heading)*radius];
    });
    patrols.push({kind:creature.id,route,speed:.72,sight:1.65});
  }

  if(!patrols.some(patrol=>(patrol.kind || 'watchman')===debut.id)) addPatrol(debut,3.6*WORLD.scale);
  if(night.day===24) addPatrol(creatures[0],5.5*WORLD.scale);
  const minimum = night.day === 24 ? 5 : night.day >= 10 ? 4 : night.day >= 5 ? 2 : 1;
  while(patrols.length < minimum){
    const returning = available.slice(1,-1).filter(creature=>!patrols.some(patrol=>(patrol.kind || 'watchman')===creature.id));
    addPatrol(returning[Math.floor(rand()*returning.length)],(5.5 + rand()*1.5)*WORLD.scale);
  }

  return patrols.map(patrol=>{
    const route = patrol.route.map(([x,y])=>({x,y}));
    const creature = creatureById.get(patrol.kind || 'watchman');
    return {
      ...route[0], route, creature, kind:creature.id,
      index:1, dx:0, dy:0, nextPower:creaturePowers[creature.id].every ?? 0, phase:(route[0].x+route[0].y)*.7,
      speed:patrol.speed*(1+strength*.32),
      sight:creature.behavior==='skittish' ? 0 : patrol.sight*(1+strength*.25)
    };
  });
}

function updateCreatureRoster(){
  const debut = creatures[selectedDay-1];
  const present = new Set(guards.map(guard=>guard.creature));
  function entry(creature){
    const item = document.createElement('li');
    item.className = 'creature-entry';
    item.innerHTML = `<span class="creature-icon" aria-hidden="true">${creature.icon}</span><div>
      <strong>${creature.name}</strong>${creature===debut?'<span class="creature-new">NEW TONIGHT</span>':''}
      <p>${creaturePowers[creature.id].hint}</p></div>`;
    return item;
  }
  $('#creatureRoster').replaceChildren(...[debut,...[...present].filter(creature=>creature!==debut)].map(entry));
  const archive = creatures.slice(0,openNights).filter(creature=>!present.has(creature));
  $('#pastCreatures').hidden = archive.length===0;
  $('#creatureArchive').replaceChildren(...archive.map(entry));
}

function loadDay(day){selectedDay=day;coachStage=-1;howOpen=false;$('#howCard').hidden=true;level=levels.find(l=>l.day===day);if(!level)return;prepareNight(level);setWorldScale(level._scale);doneGifts=new Set();alertTotal=0;missionWon=false;snowActive=false;houseLightOverrides={};player={x:level._spawn.x,y:level._spawn.y,spawnX:level._spawn.x,spawnY:level._spawn.y};guards=buildPatrols(level);resetPowers();prepareGifts();updateCreatureRoster();$('#burrowChip').hidden=$('#touchBurrow').hidden=!guards.some(g=>g.kind==='snow_hare');$('#dayStamp').textContent=String(day).padStart(2,'0');$('#nightCount').textContent=String(day).padStart(2,'0');$('#missionName').textContent=level.name;$('#giftCount').textContent=$('#touchGifts').textContent=`0 / ${level.deliveries.length}`;$('#alertCount').textContent='0';$('#statusText').textContent=`Santa is inside ${level.globe}.`;$('#weatherChip').textContent=level.weather.toUpperCase();$('#noteCount').textContent=`${String(day).padStart(2,'0')} / 24`;$('#noteTitle').textContent=level.noteTitle;$('#noteText').textContent=level.note+(level.magicRule?' '+level.magicRule:'');$('#lightsChip').hidden=$('#touchLights').hidden=!level.lights&&!guards.some(g=>g.kind==='lamp_imp');$('#progressFill').style.width=`${day/24*100}%`;$('#completeText').textContent=`${level.deliveries.length} presents delivered in ${level.globe}.`;$('#startTitle').textContent=level.globe;$('#startCard .start-kicker').textContent=save.done.includes(day)?'ALREADY DELIVERED · PLAY AGAIN?':'A WORLD UNDER GLASS';if(save.done.includes(day))$('#statusText').textContent=day===openNights&&day<24?`Night ${day} is delivered. Night ${day+1} opens December ${day+1}.`:`You already delivered ${level.globe}.`;makeGlobe();setCameraState('outside');updateCalendar()}
function makeGlobe(){
  const rand = seeded(level.seed);
  snow = Array.from({length:78},()=>({x:ORB.x+(rand()*2-1)*ORB.r,y:ORB.y+(rand()*2-1)*ORB.r,r:rand()*1.8+.5,s:rand()*20+12,a:rand()*6.28}));
  const caneRand = seeded(level.seed + 2412);
  canes = level.finale ? Array.from({length:26},()=>({x:ORB.x+(caneRand()*2-1)*ORB.r,y:ORB.y+(caneRand()*2-1)*ORB.r,s:caneRand()*18+16,a:caneRand()*6.28,spin:(caneRand()-.5)*3,len:.8+caneRand()*.45})) : [];
  decor = [];
  for(let i=0,n=Math.round(80*WORLD.scale*WORLD.scale);i<n;i++){
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * (WORLD.radius - .9);
    const x = WORLD.cx + Math.cos(angle) * radius;
    const y = WORLD.cy + Math.sin(angle) * radius;
    if(!insideKeyZone(x,y)) decor.push({x,y,kind:rand()>.34?'tree':'shrub',scale:.75+rand()*.65,phase:rand()*6});
  }
}
function insideKeyZone(x,y){if(level.finale&&Math.hypot(x-WORLD.cx,y-WORLD.cy)<PALACE.clear-.8)return true;if(giftPickups.some(pickup=>distance({x,y},pickup)<1.6))return true;if(distance({x,y},player)<1.3)return true;return level.deliveries.some(([gx,gy])=>distance({x,y},{x:gx+.8,y:gy+.25})<1.5||(x+y>gx+gy+1.2&&distance({x,y},{x:gx+.8,y:gy+.8})<2.3))||guards.some(g=>g.route.some(point=>distance({x,y},point)<1.1))||level.hiding.some(([hx,hy])=>distance({x,y},{x:hx,y:hy})<.5)}
function drawDiamond(x,y,rx,ry,color,stroke,lineWidth=.7){ctx.beginPath();ctx.moveTo(x,y-ry);ctx.lineTo(x+rx,y);ctx.lineTo(x,y+ry);ctx.lineTo(x-rx,y);ctx.closePath();ctx.fillStyle=color;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lineWidth;ctx.stroke()}}
function drawBackdrop(){const grad=ctx.createLinearGradient(0,0,0,H);grad.addColorStop(0,'#182f35');grad.addColorStop(.57,'#284747');grad.addColorStop(1,'#172f2d');ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);for(let i=0;i<54;i++){let x=(i*137+39)%W,y=(i*71+20)%205;ctx.fillStyle=`rgba(225,239,218,${.16+(i%4)*.07})`;ctx.fillRect(x,y,1.5,1.5)}ctx.fillStyle='#102524';ctx.beginPath();ctx.ellipse(400,422,172,18,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#854b35';ctx.beginPath();ctx.moveTo(270,380);ctx.lineTo(530,380);ctx.lineTo(552,412);ctx.lineTo(248,412);ctx.closePath();ctx.fill();ctx.fillStyle='#b16e48';ctx.fillRect(270,377,260,8);ctx.fillStyle='#d6aa63';ctx.fillRect(287,395,226,2);ctx.fillStyle='#583a32';ctx.fillRect(390,411,20,15);ctx.fillStyle='#a96a49';ctx.fillRect(359,425,82,8);ctx.textAlign='center';ctx.font='500 9px \"DM Mono\",monospace';ctx.fillStyle='#f1d69a';ctx.fillText(`GLOBE ${String(selectedDay).padStart(2,'0')} · ${level.globe.toUpperCase()}`,400,400)}
function ellipse(cx,cy,rx,ry,color){ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()}
function drawGround(){
  const colors = palettes[level.palette] || palettes.pine;
  const {x,y} = islandCenter;
  const cliff = ctx.createLinearGradient(0,y,0,y+islandDepth+17);
  cliff.addColorStop(0,'#75694b');
  cliff.addColorStop(1,'#263b34');
  ellipse(x,y+15,islandWidth+3,islandDepth+3,cliff);
  ellipse(x,y,islandWidth+4,islandDepth+4,'#d6dfc6');

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x,y,islandWidth,islandDepth,0,0,Math.PI*2);
  ctx.clip();
  for(let row=Math.floor(WORLD.cy-WORLD.radius);row<WORLD.cy+WORLD.radius;row++){
    for(let col=Math.floor(WORLD.cx-WORLD.radius);col<WORLD.cx+WORLD.radius;col++){
      if(Math.hypot(col+.5-WORLD.cx,row+.5-WORLD.cy)>WORLD.radius+Math.SQRT1_2) continue;
      const tile = iso(col+.5,row+.5);
      const stripe = (col*7+row*11+level.seed)%13===0;
      const color = (col+row*2)%3===0 ? 0 : stripe ? 3 : 1+Math.abs((col+row)%2);
      drawDiamond(tile.x,tile.y,WORLD.sx,WORLD.sy,colors[color],'rgba(211,230,205,.055)',.7/WORLD.scale);
    }
  }
  ctx.restore();
}
function drawTree(item){const p=iso(item.x,item.y),sc=item.scale;ctx.fillStyle='rgba(11,24,24,.35)';drawDiamond(p.x+5,p.y+5,12*sc,5*sc,'rgba(8,24,23,.35)');ctx.fillStyle='#765541';ctx.fillRect(p.x-2*sc,p.y-4*sc,4*sc,11*sc);for(let j=0;j<3;j++){ctx.beginPath();ctx.moveTo(p.x,p.y-31*sc+j*7*sc);ctx.lineTo(p.x-11*sc+j*2*sc,p.y-10*sc+j*7*sc);ctx.lineTo(p.x+11*sc-j*2*sc,p.y-10*sc+j*7*sc);ctx.closePath();ctx.fillStyle=['#193c37','#235047','#2c5c48'][j];ctx.fill();ctx.strokeStyle='rgba(204,223,189,.23)';ctx.lineWidth=1;ctx.stroke()}ctx.fillStyle='#d5dcb7';ctx.fillRect(p.x-1,p.y-29*sc,2,2)}
function drawShrub(item){const p=iso(item.x,item.y);drawDiamond(p.x,p.y,13,7,'rgba(7,24,21,.4)');ctx.fillStyle='#285740';ctx.fillRect(p.x-8,p.y-12,16,9);ctx.fillStyle='#39734d';ctx.fillRect(p.x-6,p.y-16,12,8);ctx.fillStyle='#bfd1ae';ctx.fillRect(p.x-5,p.y-17,4,2);ctx.fillStyle='#b8443a';ctx.fillRect(p.x+4,p.y-14,3,3)}
function isHouseLit(index){if(nightTime<blackoutUntil)return false;if(Object.prototype.hasOwnProperty.call(houseLightOverrides,index))return houseLightOverrides[index];if(!level.lights)return true;const cfg=level.lights,cycle=cfg.cycleSeconds||8;return ((worldTime+index*(cfg.offsetSeconds||1.5))%cycle)<(cfg.litSeconds||4)}
function toggleNearbyHouseLight(){if(!level.lights&&!guards.some(g=>g.kind==='lamp_imp')){showToast('No switchable lights in this globe.');return}let best=-1,bestDist=Infinity;level.deliveries.forEach(([x,y],i)=>{const d=distance(player,{x:x+.8,y:y+.8});if(d<bestDist){best=i;bestDist=d}});if(best<0||bestDist>(level.lights?.toggleDistance||1.8)){showToast('Move beside a house to reach its light switch.');return}houseLightOverrides[best]=!isHouseLit(best);sfx.light();showToast(houseLightOverrides[best]?'The porch lights flare on.':'The house goes dark.')}
function drawHouse(g,index){const delivered=doneGifts.has(index),lit=isHouseLit(index),hx=.55,hy=.42,o=.09,H=14,R=11,u=1/WORLD.scale,cx=g[0]+.8,cy=g[1]+.16;const P=(dx,dy,z=0)=>{const q=iso(cx+dx,cy+dy);return{x:q.x,y:q.y-z*u}};const poly=(pts,fill,stroke)=>{ctx.beginPath();pts.forEach((q,k)=>k?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.8;ctx.stroke()}};const look=HOUSE_LOOKS[index%HOUSE_LOOKS.length],c=P(0,0);drawDiamond(c.x+2*u,c.y+3*u,(hx+hy)*WORLD.sx+4*u,(hx+hy)*WORLD.sy+2*u,'rgba(9,22,22,.38)');
poly([P(-hx-o,0,H+R),P(hx+o,0,H+R),P(hx+o,-hy-o,H-2),P(-hx-o,-hy-o,H-2)],look.roofShade);
const ch=P(-hx*.45,-hy*.45);ctx.fillStyle=look.trim;ctx.fillRect(ch.x-3*u,ch.y-(H+R+6)*u,6*u,(R+4)*u);ctx.fillStyle='#eef3ea';ctx.fillRect(ch.x-4*u,ch.y-(H+R+8)*u,8*u,3*u);
poly([P(-hx,hy),P(hx,hy),P(hx,hy,H),P(-hx,hy,H)],look.wall,'rgba(40,30,25,.35)');
poly([P(hx,hy),P(hx,-hy),P(hx,-hy,H),P(hx,0,H+R),P(hx,hy,H)],look.wallShade,'rgba(40,30,25,.35)');
poly([P(-hx-o,hy+o,H-2),P(hx+o,hy+o,H-2),P(hx+o,0,H+R),P(-hx-o,0,H+R)],look.roof);
poly([P(-hx-o,.13,H+R*.7),P(hx+o,.13,H+R*.7),P(hx+o,0,H+R+1),P(-hx-o,0,H+R+1)],'#eef3ea');
poly([P(-hx-o,hy+o,H-2),P(hx+o,hy+o,H-2),P(hx+o,hy+o,H),P(-hx-o,hy+o,H)],'#dfe9e0');
const win=(dx,dy,face)=>{const w=face==='x'?[P(hx,dy-.1,5),P(hx,dy+.1,5),P(hx,dy+.1,10),P(hx,dy-.1,10)]:[P(dx-.1,hy,5),P(dx+.1,hy,5),P(dx+.1,hy,10),P(dx-.1,hy,10)];poly(w,lit?'#f3d488':'#3f5356','#5c4434')};win(-.32,0,'y');win(0,-.05,'x');
poly([P(-.11,hy),P(.11,hy),P(.11,hy,10),P(-.11,hy,10)],look.door,'#3b2620');const k=P(.06,hy,5);ctx.fillStyle='#e7c86e';ctx.fillRect(k.x-.6*u,k.y-.6*u,1.4*u,1.4*u);
if(delivered){const d=P(0,hy,7.5);ctx.strokeStyle='#3f7a4a';ctx.lineWidth=1.8*u;ctx.beginPath();ctx.arc(d.x,d.y,2.4*u,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#c9433a';ctx.fillRect(d.x-u,d.y+1.6*u,2*u,1.6*u)}}
const HOUSE_LOOKS=[{wall:'#e4d3ad',wallShade:'#b9a47e',roof:'#b2473b',roofShade:'#7f3029',door:'#6b3a2c',trim:'#7a5246'},{wall:'#cfdde0',wallShade:'#a3b5ba',roof:'#3f6b55',roofShade:'#2b4d3d',door:'#8c3a33',trim:'#5e5a5a'},{wall:'#ecc9b8',wallShade:'#c19d8c',roof:'#4f5a78',roofShade:'#363f58',door:'#3f5a48',trim:'#6e4b40'}];
function drawVision(g){
  if(!g.sight) return;
  ctx.save();
  ctx.globalAlpha *= .18;
  const p = iso(g.x,g.y);
  if(g.creature.behavior==='aerial'){
    ellipse(p.x,p.y,Math.SQRT2*g.sight*WORLD.sx,Math.SQRT2*g.sight*WORLD.sy,g.creature.color);
  }else{
    const heading = Math.atan2(g.dy,g.dx);
    ctx.beginPath();
    ctx.moveTo(p.x,p.y);
    for(let i=0;i<=12;i++){
      const angle = heading + (i/6-1)*Math.PI/3;
      const edge = iso(g.x+Math.cos(angle)*g.sight,g.y+Math.sin(angle)*g.sight);
      ctx.lineTo(edge.x,edge.y);
    }
    ctx.closePath();
    ctx.fillStyle = g.creature.color;
    ctx.fill();
  }
  ctx.restore();
}
function drawSnowman(p){ctx.fillStyle='rgba(5,16,16,.48)';ctx.beginPath();ctx.ellipse(p.x,p.y+4,10,4,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#d6e5df';ctx.beginPath();ctx.arc(p.x,p.y-2,9,0,Math.PI*2);ctx.arc(p.x,p.y-13,7,0,Math.PI*2);ctx.arc(p.x,p.y-22,5.5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#161e20';ctx.fillRect(p.x-4,p.y-25,2,2);ctx.fillRect(p.x+2,p.y-25,2,2);ctx.fillStyle='#a84439';ctx.beginPath();ctx.moveTo(p.x-5,p.y-29);ctx.lineTo(p.x+6,p.y-29);ctx.lineTo(p.x+4,p.y-35);ctx.lineTo(p.x-3,p.y-35);ctx.fill();ctx.fillRect(p.x-7,p.y-30,14,3);ctx.strokeStyle='#6c4335';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(p.x-7,p.y-8);ctx.lineTo(p.x-13,p.y-13);ctx.moveTo(p.x+7,p.y-8);ctx.lineTo(p.x+13,p.y-14);ctx.stroke();ctx.fillStyle='#ba463b';ctx.fillRect(p.x-6,p.y-8,12,3);ctx.fillStyle='#bf5745';ctx.fillRect(p.x-1,p.y-3,2,2);ctx.fillRect(p.x-1,p.y+1,2,2)}
function drawSnowdog(p){ctx.fillStyle='rgba(5,16,16,.48)';ctx.beginPath();ctx.ellipse(p.x,p.y+4,11,4,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#d5ded9';ctx.fillRect(p.x-10,p.y-10,17,9);ctx.beginPath();ctx.arc(p.x+7,p.y-11,6,0,Math.PI*2);ctx.fill();ctx.fillStyle='#596c6c';ctx.beginPath();ctx.moveTo(p.x+4,p.y-14);ctx.lineTo(p.x+2,p.y-22);ctx.lineTo(p.x+9,p.y-16);ctx.fill();ctx.beginPath();ctx.moveTo(p.x+10,p.y-14);ctx.lineTo(p.x+15,p.y-20);ctx.lineTo(p.x+15,p.y-12);ctx.fill();ctx.fillStyle='#1d2528';ctx.fillRect(p.x+9,p.y-12,2,2);ctx.fillRect(p.x+13,p.y-9,3,2);ctx.fillStyle='#a9433a';ctx.fillRect(p.x-5,p.y-4,10,3);ctx.fillStyle='#ccd7d0';ctx.fillRect(p.x-7,p.y-2,3,7);ctx.fillRect(p.x+3,p.y-2,3,7)}
function drawJake(p,g){const jump=(Math.sin(worldTime*3.2+g.phase)*.5+.5)*14;ctx.fillStyle='rgba(5,16,16,.48)';ctx.beginPath();ctx.ellipse(p.x,p.y+5,12,4,0,0,Math.PI*2);ctx.fill();ctx.save();ctx.translate(p.x,p.y-jump);ctx.rotate(Math.sin(worldTime*4+g.phase)*.12);ctx.fillStyle='#d5b96f';ctx.fillRect(-12,3,24,4);ctx.fillStyle='#243b4b';ctx.fillRect(-6,-9,12,13);ctx.fillStyle='#bd463b';ctx.fillRect(-7,-7,14,4);ctx.fillStyle='#e5c9a5';ctx.fillRect(-4,-17,9,8);ctx.fillStyle='#365c6e';ctx.fillRect(-6,-20,12,4);ctx.fillRect(-1,-24,6,5);ctx.fillStyle='#f0e6cc';ctx.fillRect(2,-21,5,2);ctx.restore()}
function drawGuard(g){const p=iso(g.x,g.y);if(g.kind==='evil_snowman'){drawSnowman(p);return}if(g.kind==='snowdog'){drawSnowdog(p);return}if(g.kind==='jake'){drawJake(p,g);return}if(g.kind!=='watchman'){
  const lift = g.creature.behavior==='aerial' ? 18+Math.sin(worldTime*4+g.phase)*4 : 0;
  ellipse(p.x,p.y+4,10,4,'rgba(5,16,16,.42)');
  ellipse(p.x,p.y-9-lift,12,12,'#243d38');
  ctx.save();
  ctx.strokeStyle = g.creature.color;
  ctx.stroke();
  ctx.font = '17px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(g.creature.icon,p.x,p.y-9-lift);
  ctx.restore();
  return;
}ctx.fillStyle='#111b1b';ctx.beginPath();ctx.ellipse(p.x,p.y+3,7,3,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#d4b88a';ctx.fillRect(p.x-4,p.y-10,8,8);ctx.fillStyle='#38434a';ctx.fillRect(p.x-6,p.y-3,12,9);ctx.fillStyle='#a84b3c';ctx.fillRect(p.x-6,p.y-3,12,3);ctx.fillStyle='#323a39';ctx.fillRect(p.x-5,p.y+5,4,4);ctx.fillRect(p.x+1,p.y+5,4,4);ctx.fillStyle='#40484a';ctx.fillRect(p.x-5,p.y-12,10,4);ctx.fillRect(p.x-2,p.y-15,4,4)}
function drawSanta(){const p=iso(player.x,player.y);ctx.fillStyle='rgba(5,16,16,.55)';ctx.beginPath();ctx.ellipse(p.x,p.y+5,8,3,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#173c37';ctx.fillRect(p.x-7,p.y-8,14,13);ctx.fillStyle='#bb443a';ctx.fillRect(p.x-6,p.y-16,12,13);ctx.fillStyle='#e9d2b6';ctx.fillRect(p.x-5,p.y-22,10,9);ctx.fillStyle='#f5efe0';ctx.fillRect(p.x-5,p.y-15,10,5);ctx.fillRect(p.x-5,p.y-10,10,3);ctx.fillStyle='#d64038';ctx.fillRect(p.x-6,p.y-26,12,4);ctx.fillRect(p.x-2,p.y-31,8,6);ctx.fillStyle='#fff1d9';ctx.fillRect(p.x+5,p.y-31,4,4);ctx.fillStyle='#fff4df';ctx.fillRect(p.x-7,p.y-18,14,2);ctx.fillStyle='#f1d17c';ctx.fillRect(p.x+3,p.y-10,2,2);if(santaPants==='parachute'){const pg=ctx.createLinearGradient(p.x-7,0,p.x+7,0);pg.addColorStop(0,'#6b3fd0');pg.addColorStop(.5,'#38c6c0');pg.addColorStop(1,'#e04aa8');ctx.fillStyle=pg;ctx.fillRect(p.x-8,p.y-3,16,8);ctx.fillStyle='#ffe96b';ctx.fillRect(p.x-6,p.y,3,1.5);ctx.fillRect(p.x-1,p.y+1.5,3,1.5);ctx.fillRect(p.x+4,p.y,3,1.5)}}
function drawHazard(h,t){const p=iso(h.at[0],h.at[1]);if(h.type==='bell'){ctx.fillStyle='#dfc36f';ctx.fillRect(p.x-3,p.y-22,6,8);ctx.fillRect(p.x-5,p.y-15,10,3);ctx.fillStyle='#d8d3ba';ctx.fillRect(p.x-1,p.y-26,2,4)}else if(h.type==='ice'||h.type==='fountain'){drawDiamond(p.x,p.y,19,10,'rgba(160,221,229,.32)','rgba(190,236,238,.5)')}else{ctx.globalAlpha=.4+Math.sin(t*2+p.x)*.15;ctx.fillStyle='#efd36e';ctx.beginPath();ctx.arc(p.x,p.y-4,10,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;ctx.fillStyle='#efd36e';ctx.fillRect(p.x-2,p.y-17,4,14)}}
function drawWorld(){drawGround();
  const sleigh = iso(player.spawnX,player.spawnY);
  ctx.save();
  ctx.globalAlpha *= .42;
  ellipse(sleigh.x,sleigh.y,Math.SQRT2*sleighShelter*WORLD.sx,Math.SQRT2*sleighShelter*WORLD.sy,'#81ccc3');
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(islandCenter.x,islandCenter.y,islandWidth,islandDepth,0,0,Math.PI*2);
  ctx.clip();
  guards.forEach(drawVision);
  ctx.restore();
  drawFinaleGround();
  drawPowers();
  const entities=[];giftPickups.forEach(pickup=>entities.push({z:pickup.x+pickup.y,draw:()=>drawAt(pickup,()=>drawGift(pickup))}));decor.forEach(d=>entities.push({z:d.x+d.y,draw:()=>drawAt(d,()=>d.kind==='tree'?drawTree(d):drawShrub(d))}));level.hiding.forEach(([x,y])=>entities.push({z:x+y+.1,draw:()=>drawAt({x,y},()=>drawShrub({x,y}))}));level.deliveries.forEach((g,i)=>entities.push({z:g[0]+g[1]+.9,draw:()=>drawHouse(g,i)}));level.deliveries.forEach((g,i)=>{if(!doneGifts.has(i))entities.push({z:g[0]+g[1]+.91,draw:()=>drawAt({x:g[0]+.8,y:g[1]+.8},()=>drawDoormat(g))})});level.hazards.forEach(h=>entities.push({z:h.at[0]+h.at[1]+.6,draw:()=>drawAt({x:h.at[0],y:h.at[1]},()=>drawHazard(h,worldTime))}));guards.forEach(g=>entities.push({z:g.x+g.y+.15,draw:()=>drawAt(g,()=>drawGuard(g))}));entities.push({z:player.x+player.y+.2,draw:()=>{ctx.save();if(giftIsActive('cloak'))ctx.globalAlpha*=.48;drawAt(player,drawSanta);ctx.restore()}});finaleEntities(entities);entities.sort((a,b)=>a.z-b.z).forEach(e=>e.draw())}
function drawDoormat(g){const p=iso(g[0]+.8,g[1]+.8),pulse=.5+.5*Math.sin(worldTime*3);ctx.save();ctx.globalCompositeOperation='lighter';drawDiamond(p.x,p.y,17+pulse*3,9+pulse*1.5,`rgba(244,200,92,${.16+pulse*.14})`);ctx.restore();drawDiamond(p.x,p.y,12,6.4,`rgba(236,190,84,${.62+pulse*.3})`,`rgba(255,238,170,${.7+pulse*.3})`)}
function nearestUndeliveredDoor(){let best=null,bd=Infinity;level.deliveries.forEach(([x,y],i)=>{if(doneGifts.has(i))return;const d=distance(player,{x:x+.8,y:y+.8});if(d<bd){bd=d;best={i,x:x+.8,y:y+.8,d}}});return best}
function drawDoorGuides(){if(missionWon)return;const n=nearestUndeliveredDoor();if(!n)return;const s=iso(player.x,player.y),t=iso(n.x,n.y),sx=400+playScale()*(t.x-s.x),sy=229+playScale()*(t.y-s.y),m=34;ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';if(n.d<DELIVER_RANGE){if(!(ribbons.get(n.i)>nightTime)){const txt=touchMode?'Tap DELIVER':`Press ${DELIVER_KEY_LABEL} to deliver`;const fs=Math.round(12*Math.min(1.8,Math.max(1,W/(canvas.clientWidth||W)))),ph=fs+10,py=229-104*viewZoom/Math.sqrt(WORLD.scale)-ph;ctx.font=`700 ${fs}px 'DM Mono',monospace`;const w=ctx.measureText(txt).width+20;ctx.fillStyle='rgba(12,31,30,.82)';ctx.fillRect(400-w/2,py,w,ph);ctx.strokeStyle='#f1d184';ctx.lineWidth=1;ctx.strokeRect(400-w/2+.5,py+.5,w-1,ph-1);ctx.fillStyle='#fff0b4';ctx.fillText(txt,400,py+ph/2)}}else if(sx<m||sx>W-m||sy<m||sy>H-m){const dx=sx-400,dy=sy-229,k=Math.min((W/2-m)/Math.abs(dx||1e-6),(H/2-m)/Math.abs(dy||1e-6)),ax=400+dx*k,ay=229+dy*k,a=Math.atan2(dy,dx);ctx.translate(ax,ay);ctx.rotate(a);ctx.beginPath();ctx.moveTo(14,0);ctx.lineTo(-9,-10);ctx.lineTo(-4,0);ctx.lineTo(-9,10);ctx.closePath();ctx.fillStyle='#f1d184';ctx.strokeStyle='#102e28';ctx.lineWidth=2;ctx.stroke();ctx.fill()}ctx.restore()}
function drawSnow(scale=1){if(!snowActive)return;snow.forEach(f=>{ctx.fillStyle=`rgba(244,250,229,${.45+(f.r/4)})`;ctx.fillRect(f.x,f.y,f.r,f.r)});
  // Candy canes (finale only) shrink less than the world as the camera zooms, so they stay easy to see.
  const L=9/Math.pow(scale,.5);canes.forEach(c=>drawCandyCane(c.x,c.y,L*c.len,L*c.len*.2,c.a))}
function updateSnow(dt){if(!snowActive)return;snow.forEach(f=>{f.y+=f.s*dt;if(f.y>ORB.y+ORB.r)f.y=ORB.y-ORB.r;f.x+=Math.sin(worldTime*.8+f.a)*.12});canes.forEach(c=>{c.y+=c.s*dt;c.a+=c.spin*dt;if(c.y>ORB.y+ORB.r)c.y=ORB.y-ORB.r;c.x+=Math.sin(worldTime*.6+c.a)*.1})}
function drawGlass(){ctx.save();ctx.beginPath();ctx.arc(ORB.x,ORB.y,ORB.r,0,Math.PI*2);ctx.clip();const shine=ctx.createLinearGradient(ORB.x-ORB.r,ORB.y-ORB.r,ORB.x+ORB.r,ORB.y+ORB.r);shine.addColorStop(0,'rgba(230,247,244,.12)');shine.addColorStop(.22,'rgba(230,247,244,.025)');shine.addColorStop(.48,'rgba(255,255,255,0)');shine.addColorStop(.82,'rgba(191,231,230,.045)');shine.addColorStop(1,'rgba(203,236,230,.13)');ctx.fillStyle=shine;ctx.fillRect(ORB.x-ORB.r,ORB.y-ORB.r,ORB.r*2,ORB.r*2);ctx.strokeStyle='rgba(222,242,234,.18)';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(ORB.x-63,ORB.y-72,54,16,-.85,0,Math.PI*2);ctx.stroke();ctx.restore();ctx.beginPath();ctx.arc(ORB.x,ORB.y,ORB.r,0,Math.PI*2);ctx.strokeStyle='rgba(223,244,234,.68)';ctx.lineWidth=3;ctx.stroke();ctx.beginPath();ctx.arc(ORB.x,ORB.y,ORB.r-4,3.55,5.18);ctx.strokeStyle='rgba(255,255,255,.36)';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#d8b768';ctx.fillRect(ORB.x-9,ORB.y-ORB.r+8,18,3)}
function drawGlobe(){ctx.save();ctx.beginPath();ctx.arc(ORB.x,ORB.y,ORB.r,0,Math.PI*2);ctx.clip();drawWorld();drawSnow(1);drawGlass();ctx.restore();ctx.beginPath();ctx.arc(ORB.x,ORB.y,ORB.r,0,Math.PI*2);ctx.strokeStyle='rgba(223,244,234,.68)';ctx.lineWidth=3;ctx.stroke()}
function ease(t){return t*t*(3-2*t)}
function smoothRange(t,a,b){return ease(Math.max(0,Math.min(1,(t-a)/(b-a))))}
// The finale's zoom-in flies to the palace, holds there, then swoops over to Santa.
function finaleZoom(progress){const ps=playScale(),mid=2.5,santa=iso(player.x,player.y),pal=iso(WORLD.cx-1.4*PALACE_SIZE,WORLD.cy-1.4*PALACE_SIZE),palace={x:pal.x,y:pal.y-50/WORLD.scale};const a=smoothRange(progress,0,.4),b=smoothRange(progress,.66,1);return{scale:1+(mid-1)*a+(ps-mid)*b,focus:{x:ORB.x+(palace.x-ORB.x)*a+(santa.x-palace.x)*b,y:ORB.y+(palace.y-ORB.y)*a+(santa.y-palace.y)*b},mix:smoothRange(progress,.22,.4)}}
function renderGlobeZoom(progress,opening){const t=ease(progress),ps=playScale();let scale=opening?1+(ps-1)*t:ps-(ps-1)*t;const santa=iso(player.x,player.y),from=opening?{x:ORB.x,y:ORB.y}:santa,to=opening?santa:{x:ORB.x,y:ORB.y};let focus={x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t};let mix=opening?smoothRange(progress,.62,.98):1-smoothRange(progress,.08,.82);const center={x:400,y:229};
  if(opening&&level.finale&&cameraState==='zoom-in')({scale,focus,mix}=finaleZoom(progress));
  drawBackdrop();
  if(opening&&cameraState==='shaking'){const big=level.finale?1.9:1,shake=Math.max(0,1-sequenceTime/(shakeSeconds()-.03)),dx=Math.sin(sequenceTime*43)*5.5*shake*big,dy=level.finale?Math.sin(sequenceTime*29)*4*shake:0,rot=Math.sin(sequenceTime*33)*.017*shake*big;ctx.save();ctx.translate(ORB.x+dx,ORB.y+dy);ctx.rotate(rot);ctx.translate(-ORB.x,-ORB.y);drawGlobe();ctx.restore();return}
  ctx.save();ctx.translate(center.x-scale*focus.x,center.y-scale*focus.y);ctx.scale(scale,scale);ctx.globalAlpha=1-mix;ctx.save();ctx.beginPath();ctx.arc(ORB.x,ORB.y,ORB.r,0,Math.PI*2);ctx.clip();drawWorld();drawSnow(scale);ctx.restore();drawGlass();ctx.restore();
  if(mix>0){drawInterior(scale,focus,mix)}
}
function drawInteriorBackground(alpha=1){ctx.save();ctx.globalAlpha=alpha;const g=ctx.createRadialGradient(400,180,20,400,220,560);g.addColorStop(0,'#315454');g.addColorStop(.55,'#1d3c3d');g.addColorStop(1,'#102827');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);for(let i=0;i<48;i++){const x=(i*137+39)%W,y=(i*71+20)%H;ctx.fillStyle=`rgba(228,241,222,${.11+(i%4)*.04})`;ctx.fillRect(x,y,1.5,1.5)}const haze=ctx.createLinearGradient(0,H*.55,0,H);haze.addColorStop(0,'rgba(207,231,217,0)');haze.addColorStop(1,'rgba(171,211,195,.12)');ctx.fillStyle=haze;ctx.fillRect(0,0,W,H);ctx.restore()}
function drawInterior(scale,focus,alpha=1){drawInteriorBackground(alpha);ctx.save();ctx.translate(400-scale*focus.x,229-scale*focus.y);ctx.scale(scale,scale);ctx.globalAlpha=alpha;drawWorld();drawSnow(scale);ctx.restore()}
function draw(){ctx.setTransform(DPR,0,0,DPR,0,0);ctx.clearRect(0,0,W,H);if(cameraState==='underworld'){drawUnderglobe();return}if(cameraState==='outside'||cameraState==='complete'){drawBackdrop();drawGlobe();return}if(cameraState==='shaking'){renderGlobeZoom(0,true);return}if(cameraState==='zoom-in'){renderGlobeZoom(Math.min(1,sequenceTime/zoomInSeconds()),true);return}if(cameraState==='playing'){const focus=iso(player.x,player.y);drawInterior(playScale(),focus,1);drawDoorGuides();return}if(cameraState==='zoom-out'){renderGlobeZoom(Math.min(1,sequenceTime/1.8),false)}}
function moveGuards(dt){
  const hidden = inBush() || isSheltered() || giftIsActive('cloak');
  for(const g of guards){
    const behavior = g.creature.behavior;
    if(g.faceUntil>nightTime || g.pauseUntil>nightTime){
      const heading = g.faceUntil>nightTime ? Math.atan2(player.y-g.y,player.x-g.x) : nightTime*Math.PI*2/creaturePowers[g.kind].pause;
      g.dx=Math.cos(heading);
      g.dy=Math.sin(heading);
      continue;
    }
    const proximity = distance(g,player);
    if(behavior==='tracker'){
      g.chasing = !g.returningToPatrol && !hidden && proximity < g.sight * (g.chasing ? 2.2 : 1.35);
      if(g.kind==='snowdog' && g.chasing){
        g.trail = {x:player.x,y:player.y};
        g.trailUntil = nightTime+3;
      }
    }
    let pace = 1;
    if(g.chasing || g.returningToPatrol || (behavior==='skittish' && proximity<2)) pace = 1.75;
    if(behavior==='sprint') pace = Math.sin(worldTime*3.2+g.phase)>.3 ? 1.9 : .65;
    const charging = g.chargeUntil>nightTime;
    const followingTrail = g.trailUntil>nightTime && distance(g,g.trail)>.09;
    let target = g.route[g.index];
    if(followingTrail) target = g.trail;
    if(g.chasing) target = player;
    if(charging) target = g.chargeTarget;
    if(g.kind==='gingerbread' && doneGifts.size && nightTime>=g.nextPower){
      const door = nearestDoor(g,index=>doneGifts.has(index));
      const [x,y] = level.deliveries[door];
      target = {x:x+.8,y:y+.8};
    }
    if(charging) pace = 3.5;
    if(affected(g,'windup')) pace *= 2;
    const dx = target.x-g.x, dy = target.y-g.y, length = Math.hypot(dx,dy);
    if(length<.09){
      if(charging || g.chasing) continue;
      if(creaturePowers[g.kind].pause) g.pauseUntil = nightTime+creaturePowers[g.kind].pause;
      g.returningToPatrol = false;
      g.index = (g.index+1)%g.route.length;
      continue;
    }
    if(length===0) continue;
    g.dx = dx/length;
    g.dy = dy/length;
    const step = Math.min(length,g.speed*pace*dt);
    g.x += g.dx*step;
    g.y += g.dy*step;
  }
}
function inBush(){return level.hiding.some(([x,y])=>Math.hypot(player.x-x,player.y-y)<.78)}
function sendToSleigh(message){
  if(isSheltered()) return;
  if(touchMode) try{navigator.vibrate?.(120)}catch{}
  sfx.spotted();
  alertTotal++;
  $('#alertCount').textContent = String(alertTotal);
  player.x = player.spawnX;
  player.y = player.spawnY;
  player.shelteredUntil = nightTime + 2.5;
  poofMinis();
  for(const g of guards){
    if(g.creature.behavior!=='tracker') continue;
    g.chasing = false;
    g.trailUntil = 0;
    g.returningToPatrol = true;
    const sleigh = {x:player.spawnX,y:player.spawnY};
    let retreatDistance = Infinity;
    g.route.forEach((waypoint,index)=>{
      const gap = distance(g,waypoint);
      if(distance(sleigh,waypoint)>3 && gap<retreatDistance){
        g.index = index;
        retreatDistance = gap;
      }
    });
  }
  glide = {x:0,y:0};
  showToast(message);
}

function detect(){
  if(isSheltered() || giftIsActive('cloak') || giftIsActive('pause')) return;
  if(inBush() && !affected(player,'exposed')) return;
  const lit = (level.lights || guards.some(g=>g.kind==='lamp_imp')) &&
    level.deliveries.some(([x,y],i)=>isHouseLit(i) && distance(player,{x:x+.5,y:y+.5})<1.5);
  const lightBoost = lit ? (level.lights?.visionMultiplier || 1.35) : 1;
  const markBoost = affected(player,'marked') ? 1.45 : 1;
  for(const g of [...guards,...foxCopies]){
    const dx=player.x-g.x, dy=player.y-g.y, d=Math.hypot(dx,dy);
    const sight=g.sight*lightBoost*markBoost;
    if(sight>0 && d<sight && (d<.1 || g.creature.behavior==='aerial' || (dx*g.dx+dy*g.dy)/d>.5)){
      if(!isSheltered()) creatureVoice(g,'spot');
      sendToSleigh(`Spotted by ${g.creature.name}! Santa has a moment to regroup at the sleigh.`);
      return;
    }
  }
}

function updateGiftCount(){
  $('#giftCount').textContent = $('#touchGifts').textContent = `${doneGifts.size} / ${level.deliveries.length}`;
}
function deliver(){if(missionWon||cameraState!=='playing')return;for(let i=0;i<level.deliveries.length;i++){if(doneGifts.has(i))continue;const [x,y]=level.deliveries[i],door={x:x+.8,y:y+.8};if(distance(player,door)<DELIVER_RANGE){if(ribbons.get(i)>nightTime){sfx.ribboned();showToast('The Gift Gnome tied this door shut.');return}doneGifts.add(i);updateGiftCount();particles.push({x:door.x,y:door.y,life:1});showToast('Present delivered!');if(doneGifts.size===level.deliveries.length)sfx.win();else sfx.deliver();if(doneGifts.size<level.deliveries.length)setCoach(2);if(doneGifts.size===level.deliveries.length){missionWon=true;coachStage=3;if(selectedDay<=openNights){save.done=[...new Set([...save.done,selectedDay])];safeStore.set(save);updateCalendar();}$('#statusText').textContent='All presents safe. Santa is heading home.';const nextBtn=$('#nextDayBtn'),nextOpen=selectedDay<24&&selectedDay+1<=openNights;nextBtn.disabled=selectedDay===24||!(nextOpen||PREVIEW_MODE);nextBtn.textContent=selectedDay===24?'THE WHOLE WORLD IS DELIVERED':nextOpen?'ON TO THE NEXT NIGHT  →':PREVIEW_MODE?'PREVIEW NEXT NIGHT  →':`NIGHT ${String(selectedDay+1).padStart(2,'0')} OPENS DECEMBER ${selectedDay+1}`;setCameraState('zoom-out')}return}}sfx.tooFar();showToast('Get closer to a doorstep to deliver.')}
function movePlayer(dx,dy){
  let x = player.x + dx - WORLD.cx;
  let y = player.y + dy - WORLD.cy;
  const radius = Math.hypot(x,y);
  const edge = WORLD.radius - .25;
  if(radius > edge){
    x *= edge / radius;
    y *= edge / radius;
  }
  x += WORLD.cx;
  y += WORLD.cy;
  const blocked = (!giftIsActive('boots') && affected({x,y},'gear')) || level.deliveries.some(([hx,hy])=>Math.abs(x-hx-.8)<.62&&Math.abs(y-hy-.16)<.5) || finaleBlocks(x,y);
  if(!blocked){
    player.x = x;
    player.y = y;
  }
}
function update(dt){worldTime+=dt;updateSnow(dt);if(cameraState==='underworld'){updateUnderglobe(dt);return}if(cameraState==='shaking'){sequenceTime+=dt;if(sequenceTime>.36)snowActive=true;if(sequenceTime>shakeSeconds())setCameraState('zoom-in');return}if(cameraState==='zoom-in'){sequenceTime+=dt;if(sequenceTime>=zoomInSeconds()){setCameraState('playing');$('#statusText').textContent=level.finale?'Santa’s Palace! The Snow Giant is throwing little snowmen. Don’t let their carrot noses catch you.':`Santa is inside ${level.globe}. Stay out of sight.`;setCoach(0);if(level.finale)showToast('Watch out for the Snow Giant’s little snowmen!')}return}if(cameraState==='zoom-out'){sequenceTime+=dt;if(sequenceTime>=1.8){setCameraState('complete');$('#statusText').textContent='The globe is quiet again. Santa made it out safely.'}return}if(cameraState!=='playing')return;let mx=(keys.arrowright||keys.d?1:0)-(keys.arrowleft||keys.a?1:0),my=(keys.arrowdown||keys.s?1:0)-(keys.arrowup||keys.w?1:0);
  if(!mx&&!my){const m=stickMove();mx=m.x;my=m.y}
  // Keyboard diagonals normalize to full speed; a part-pushed stick walks slower.
  const n = Math.max(1, Math.hypot(mx,my));
  const boots = giftIsActive('boots');
  const direction = !boots && affected(player,'reverse') ? -1 : 1;
  let speed = 2.5;
  if(!boots){
    if(affected(player,'freeze')) speed = 0;
    else if(affected(player,'sticky')) speed = 1;
    else if(affected(player,'tailwind')) speed = 4;
  }
  if(giftIsActive('dash')) speed *= 1.65;
  if(mx || my || boots || !affected(player,'ice') || !speed){
    glide = {x:mx/n*speed*direction,y:my/n*speed*direction};
  }
  if(glide.x || glide.y) movePlayer(glide.x*dt,glide.y*dt);
  if(mx || my) setCoach(1);
  updateSound(dt, !!(glide.x || glide.y) && !(affected(player,'ice') && !mx && !my));
  const paused = giftIsActive('pause');
  if(!paused) moveGuards(dt);
  updatePowers(dt,paused);
  collectGift();
  if(activeGift && nightTime>=giftUntil){
    activeGift = null;
    updateGiftTimer();
  }else if(activeGift) updateGiftTimer();
  detect();
  particles=particles.filter(p=>p.life>0);particles.forEach(p=>p.life-=dt)}
function beginNight(){if(cameraState!=='outside'||howOpen)return;if(!howSeenNow&&!tutorialStore.seen()){howOpen=true;howShownAt=performance.now();$('#startCard').hidden=true;$('#howKey').textContent=DELIVER_KEY_LABEL;$('#howCard').hidden=false;$('#howGotIt').focus();return}setCameraState('shaking')}
let keyRepeating=false;
// ---- Touch controls (phones and tablets) ----
// Nothing here shows until the player touches the page, so mouse-and-keyboard play is unchanged.
// A drag on the left half of the game moves Santa (a floating thumb stick); buttons on the right deliver,
// unwrap the held gift, use a burrow and flip house lights. While a night is being played the game fills the screen.
const STICK_RADIUS = 46, STICK_DEAD = .12;
let stick = null; // {id, ox, oy, dx, dy} in CSS pixels while a finger is on the stick
function enableTouch(){if(touchMode)return;touchMode=true;document.body.classList.add('touch-mode');$('#canvasLabel').textContent='Drag on the left side to move Santa. Tap Deliver at a glowing doorstep.';updatePlayFull();updateGiftHud()}
window.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')enableTouch()},{capture:true,passive:true});
window.addEventListener('touchstart',enableTouch,{capture:true,passive:true,once:true});
function updatePlayFull(){const full=touchMode&&['shaking','zoom-in','playing','zoom-out','underworld'].includes(cameraState);document.querySelector('.canvas-frame').classList.toggle('play-full',full);document.body.classList.toggle('playing-full',full);if(!full)releaseStick()}
// The stick works in screen directions: push up and Santa walks up the screen. This turns a screen
// vector into island x/y using the isometric axes (screen x = x-y, screen y = x+y, squashed by sy/sx).
function stickMove(){if(!stick)return{x:0,y:0};const len=Math.hypot(stick.dx,stick.dy)/STICK_RADIUS;if(len<STICK_DEAD)return{x:0,y:0};const mag=Math.min(1,(len-STICK_DEAD)/(.7-STICK_DEAD)),sx=stick.dx/12,sy=stick.dy/7.2,wx=(sx+sy)/2,wy=(sy-sx)/2,wl=Math.hypot(wx,wy)||1;return{x:wx/wl*mag,y:wy/wl*mag}}
// The + pad on the left shows where to push. A touch on or near it anchors the stick at its center, so it
// works like a d-pad and lights the arms being pushed; a touch anywhere else on the left still floats a stick there.
function drawStick(){const base=$('#stickBase'),pad=$('#dpad');pad.classList.remove('up','down','left','right');if(!stick){base.hidden=true;pad.classList.remove('active','away');return}pad.classList.toggle('active',!!stick.onPad);pad.classList.toggle('away',!stick.onPad);base.classList.toggle('on-dpad',!!stick.onPad);const len=Math.hypot(stick.dx,stick.dy);if(stick.onPad&&len>STICK_RADIUS*STICK_DEAD){if(stick.dy<-.38*len)pad.classList.add('up');if(stick.dy>.38*len)pad.classList.add('down');if(stick.dx<-.38*len)pad.classList.add('left');if(stick.dx>.38*len)pad.classList.add('right')}base.hidden=false;base.style.left=stick.ox+'px';base.style.top=stick.oy+'px';const k=len>STICK_RADIUS?STICK_RADIUS/len:1;$('#stickKnob').style.transform=`translate(${stick.dx*k}px,${stick.dy*k}px)`}
function releaseStick(){stick=null;drawStick()}
(()=>{const zone=$('#stickZone');
  zone.addEventListener('pointerdown',e=>{if(stick||(cameraState!=='playing'&&cameraState!=='underworld'))return;e.preventDefault();const r=zone.getBoundingClientRect(),p=$('#dpad').getBoundingClientRect(),px=p.left+p.width/2,py=p.top+p.height/2,onPad=Math.hypot(e.clientX-px,e.clientY-py)<p.width*.75,ox=onPad?px-r.left:e.clientX-r.left,oy=onPad?py-r.top:e.clientY-r.top;stick={id:e.pointerId,ox,oy,dx:e.clientX-r.left-ox,dy:e.clientY-r.top-oy,onPad};try{zone.setPointerCapture(e.pointerId)}catch{}drawStick()});
  zone.addEventListener('pointermove',e=>{if(!stick||e.pointerId!==stick.id)return;const r=zone.getBoundingClientRect();stick.dx=e.clientX-r.left-stick.ox;stick.dy=e.clientY-r.top-stick.oy;drawStick()});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])zone.addEventListener(type,e=>{if(stick&&e.pointerId===stick.id)releaseStick()});
  const tap=(id,fn)=>$(id).addEventListener('pointerdown',e=>{e.preventDefault();if(cameraState==='playing')fn();else if(cameraState==='underworld'&&id==='#touchDeliver')ugPress()});
  tap('#touchDeliver',deliver);tap('#touchGift',useGift);tap('#touchBurrow',useBurrow);tap('#touchLights',toggleNearbyHouseLight);
  $('#touchExit').addEventListener('click',()=>{if(['playing','zoom-in','shaking','underworld'].includes(cameraState))loadDay(selectedDay)});
})();
function dismissHow(){if(!howOpen||keyRepeating||performance.now()-howShownAt<300)return;howOpen=false;howSeenNow=true;tutorialStore.mark();$('#howCard').hidden=true;document.activeElement?.blur?.();beginNight()}
function frame(t){const dt=Math.min((t-lastFrame)/1000||0,.04);lastFrame=t;if(level){update(dt);draw()}requestAnimationFrame(frame)}
window.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')keyRepeating=e.repeat;if(howOpen){if(e.key==='Enter'&&!e.target.closest?.('button')){e.preventDefault();dismissHow()}return;}if(e.target.closest?.('summary, select') || (e.target.closest?.('button') && ['Enter',' '].includes(e.key))) return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();keys[e.key.toLowerCase()]=true;if(cameraState==='outside'&&(e.key==='Enter'||e.key===' ')){beginNight();return}if(cameraState==='playing'&&e.key.toLowerCase()==='r'&&!e.repeat)useGift();if(cameraState==='playing'&&e.key.toLowerCase()==='q'&&!e.repeat)useBurrow();if(cameraState==='playing'&&e.key.toLowerCase()==='f')toggleNearbyHouseLight();if(cameraState==='playing'&&(e.key===' '||e.key.toLowerCase()==='e'||(e.key==='Enter'&&!e.repeat)))deliver()});window.addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false;if(e.key==='Enter'||e.key===' ')keyRepeating=false});window.addEventListener('blur',()=>keys={});$('#startButton').addEventListener('click',beginNight);$('#howGotIt').addEventListener('click',dismissHow);
$('#nightPreview').addEventListener('change',e=>loadDay(Number(e.target.value)));
$('#nextDayBtn').addEventListener('click',()=>{if(selectedDay<24&&(selectedDay+1<=openNights||PREVIEW_MODE))loadDay(selectedDay+1)});
// A page left open past midnight picks up the new night.
setInterval(()=>{const n=nightsOpen();if(n!==openNights){openNights=n;updateCalendar()}},60000);

fetch('levels.json').then(r=>{if(!r.ok)throw new Error('Could not load levels.json');return r.json()}).then(data=>{levels=data;save.done=Array.isArray(save.done)?save.done:[];if(PREVIEW_MODE)$('#nightPreview').replaceChildren(...levels.map(night=>new Option(`Night ${String(night.day).padStart(2,'0')} · ${night.name}`,night.day)));else $('.night-preview').remove();initCalendar();let resume=1;while(resume<openNights&&save.done.includes(resume))resume++;loadDay(resume);requestAnimationFrame(frame)}).catch(err=>{ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle='#f6f2e8';ctx.font='16px sans-serif';ctx.fillText('Open this folder with a local web server to load levels.json.',185,225);console.error(err)});
