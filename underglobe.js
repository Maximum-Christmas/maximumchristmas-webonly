// The Underglobe: a secret, silly side-scroller under night 24's palace.
// Walk Santa into the Snow Giant's frozen pond and the ice cracks. He falls through every layer of the
// globe's basement and lands in a cave of side quests: word-porridge elves, potato monsters who trade
// parachute pants, an arcade of pointless games, a waiting room, and an exit up the end credits.
// It runs on the same canvas as the game (cameraState 'underworld'), in the 800x470 layout, and night
// 24 waits, frozen, until Santa climbs back out. Nothing here counts toward delivering presents.
//
// Controls: left/right to walk, up/W/space to jump, E or Enter to talk or use (touch: the + pad, and
// the Deliver button, relabelled TALK). Quest progress is saved under maximumChristmasUnderglobe.

const UG_KEY = 'maximumChristmasUnderglobe';
const UG_SPRITE = 1.6; // characters are drawn this much bigger than in the globe
const UG_GROUND = 392, UG_GRAVITY = 1500, UG_JUMP = 580, UG_SPEED = 200, UG_END = 3920;
const UG_QUESTS = [
  {id:'porridge', name:'Taste the word porridge'},
  {id:'pants', name:'Trade pants with the potatoes'},
  {id:'scroll', name:'Scroll for your life'},
  {id:'mittens', name:'Click 100 mittens'},
  {id:'bar', name:'Watch the bar load'}
];
let ug = null;               // the Underglobe's state while Santa is down there
let santaPants = 'velvet';   // 'parachute' after the trade; drawn in the globe too
const ugSaved = (()=>{try{const s=JSON.parse(localStorage.getItem(UG_KEY)||'{}');return{done:Array.isArray(s.done)?s.done:[],pants:s.pants==='parachute'}}catch{return{done:[],pants:false}}})();
if(ugSaved.pants) santaPants = 'parachute';
function ugStore(){try{localStorage.setItem(UG_KEY,JSON.stringify({done:ugSaved.done,pants:santaPants==='parachute'}))}catch{}}

// Word porridge: sentences stirred together from parts that do not belong together.
const PORRIDGE = {
  who:['Gravy','The moon','A spoon','Your left boot','Tuesday','The concept of soup','A very small horse','Tinsel','The number nine','My cousin Doug','A damp trumpet','Every sock you lost'],
  does:['is legally a','remembers being a','dreams of becoming a','was replaced by a','is secretly a','sings lullabies to a','owes money to a','has never once seen a'],
  what:['hat','sandwich','lighthouse','tax form','cloud with opinions','ladder','second porridge','paperclip of destiny','haunted spatula','sensible cardigan'],
  end:[', probably.','. Stir clockwise.','. This is canon now.','! Hot hot hot.','. Do not tell the ladle.','. Allegedly.','. Blow on it first.']
};
const pickOne = list => list[Math.floor(Math.random()*list.length)];
function porridgeSentence(){return `${pickOne(PORRIDGE.who)} ${pickOne(PORRIDGE.does)} ${pickOne(PORRIDGE.what)}${pickOne(PORRIDGE.end)}`}

const FALL_LAYERS = ['THE ICE','LAYER OF LOST MITTENS','A PUDDLE THAT USED TO BE A SNOWMAN','THE GLOBE’S BASEMENT (UNFINISHED)','UNDERGROUND SODA LAKE (FLAT)','STORAGE: SPARE SNOWFLAKES','LOADING…','STILL LOADING…','THE UNDERGLOBE'];

// The places along the cave floor, left to right. x is the middle of each thing.
const UG_SPOTS = [
  {id:'sign', x:150},
  {id:'elf1', x:470, name:'Elf Ladle'}, {id:'cauldron', x:610}, {id:'elf2', x:750, name:'Elf Oats'}, {id:'elf3', x:880, name:'Elf Syntax'},
  {id:'potatoes', x:1330, name:'The Potato Committee'},
  {id:'scroll', x:1900, name:'SCROLL FOR YOUR LIFE'}, {id:'mittens', x:2100, name:'MITTEN CLICKER'}, {id:'bar', x:2300, name:'WATCH THE BAR'},
  {id:'clerk', x:2800, name:'Clerk Vixenhoff'}, {id:'ticket', x:2960},
  {id:'credits', x:3600}
];

function enterUnderglobe(){
  poofMinis();
  ug = {mode:'fall', t:0, x:110, y:UG_GROUND, vy:0, ground:true, face:1, cam:0, walk:0,
        dialog:null, toastText:'', toastUntil:0, stirs:0, bubbles:[], mittens:0, mittenPops:[], bar:0, barMsgUntil:0,
        ticket:0, serving:3, run:null, lastAct:0, credits:makeCredits(), shake:0, prevX:110};
  sfx.crack();
  setCameraState('underworld');
  $('#touchDeliver').textContent = 'TALK';
  document.body.classList.add('in-underglobe');
  $('#statusText').textContent = 'Santa fell through the pond. Where… is this?';
  setTimeout(()=>{ if(ug && ug.mode==='fall') sfx.fall(); }, 200);
}
// Called by setCameraState whenever the game leaves the Underglobe (climbing out, or Exit / another night).
function ugCleanup(){
  ug = null;
  $('#touchDeliver').textContent = 'DELIVER';
  document.body.classList.remove('in-underglobe');
}
function leaveUnderglobe(){
  const g = palaceAt(PALACE.giant);
  Object.assign(player,{x:g.x+2.6,y:g.y+2.6});
  glide = {x:0,y:0};
  if(finale){ finale.nextThrow = nightTime+5; finale.pondArmed = false; }
  setCameraState('playing');
  sfx.pop();
  const done = ugSaved.done.length;
  showToast(santaPants==='parachute' ? 'Santa climbs out of the pond. Something is different. (The pants.)' : `Santa climbs out of the pond. Side quests: ${done} / ${UG_QUESTS.length}`);
  $('#statusText').textContent = 'Back in Santa’s Palace. The presents are still waiting.';
}
function ugQuest(id){
  if(ugSaved.done.includes(id)) return;
  ugSaved.done.push(id); ugStore();
  sfx.quest();
  ugToast(`SIDE QUEST COMPLETE: ${UG_QUESTS.find(q=>q.id===id).name.toUpperCase()}`);
}
function ugToast(text, seconds=2.6){ ug.toastText = text; ug.toastUntil = ug.t+seconds; }
function ugSay(name, lines, onDone){ ug.dialog = {name, lines:[].concat(lines), i:0, shown:0, onDone}; sfx.blip(); }

// Input: E / Enter (or the TALK button) talks, uses, advances dialog, and clicks mittens.
function ugAct(){
  if(!ug || ug.t-ug.lastAct<.06) return;
  ug.lastAct = ug.t;
  if(ug.mode==='runner'){ ugJump(); return; }
  if(ug.mode!=='walk') return;
  const d = ug.dialog;
  if(d){
    if(d.shown<d.lines[d.i].length){ d.shown = d.lines[d.i].length; return; }
    if(d.i<d.lines.length-1){ d.i++; d.shown=0; sfx.blip(); return; }
    ug.dialog = null;
    d.onDone?.();
    return;
  }
  const spot = ugNearest();
  if(!spot) return;
  UG_ACTIONS[spot.id]?.(spot);
}
function ugNearest(){
  let best=null, gap=78;
  for(const s of UG_SPOTS){ const g=Math.abs(s.x-ug.x); if(g<gap && UG_ACTIONS[s.id]){ best=s; gap=g; } }
  return best;
}
const UG_ACTIONS = {
  sign(){ ugSay('A sign', ['WELCOME TO THE UNDERGLOBE. Population: yes.','Please wipe your boots. Please do not wipe them on the elves.']); },
  elf1(s){ ugSay(s.name, ['Welcome, Santa! We make word porridge down here.',porridgeSentence(),'Stir the cauldron. Three good stirs. That is the recipe.']); },
  elf2(s){ ugSay(s.name, [porridgeSentence(), porridgeSentence(), 'Sorry. I had a big bowl.']); },
  elf3(s){ const words = porridgeSentence().replace(/[.,!]/g,'').split(' ').reverse().join(' '); ugSay(s.name, [words+'.', 'Elf Syntax ate the porridge backwards. Grammar he now speaks like this.']); },
  cauldron(){
    ug.stirs++;
    sfx.stir();
    for(let i=0;i<7;i++) ug.bubbles.push({x:610+(Math.random()-.5)*70, y:UG_GROUND-70, vy:-40-Math.random()*50, ch:'ABCDEFGHIJKLMNOPRSTUW'[Math.floor(Math.random()*21)], life:1.6});
    if(ug.stirs===3){ ugSay('The porridge says', [porridgeSentence(),'Elf Ladle hands Santa a spoonful of pure vowels. It tastes like “ooo”.'], ()=>ugQuest('porridge')); }
    else if(ug.stirs<3) ugToast(`Stir ${ug.stirs} of 3. It bubbles with loose letters.`,1.6);
    else ugSay('The porridge says', porridgeSentence());
  },
  potatoes(s){
    if(santaPants==='parachute'){ ugSay(s.name, ['The pants suit you. They suit everyone.','That is the curse of the parachute pants.']); return; }
    ugSay(s.name, ['Psst. Hey. Santa. Nice trousers.','Dark green? Very… sensible. Very… legs.','We will trade. Our pants have forty pockets and no reason.','Press E (or TALK) to trade. Walk away to keep your pants.'], ()=>{ ug.pantsOffer = ug.t+6; });
  },
  scroll(){ ugSay('SCROLL FOR YOUR LIFE', ['INSERT ONE COOKIE. (Santa always has a cookie.)','The screen scrolls. A wall of tinsel follows. Jump the clutter.','Survive 20 seconds. Press E to begin.'], ()=>startRunner()); },
  mittens(){
    ug.mittens++;
    sfx.click();
    ug.mittenPops.push({x:2100+(Math.random()-.5)*40,y:UG_GROUND-120,life:.8});
    const m = ug.mittens;
    const unlocks = {10:'UNLOCKED: Mitten Intern. It does nothing.',25:'UNLOCKED: Mitten Synergy. It also does nothing.',50:'UNLOCKED: The number 51.',75:'UNLOCKED: A sense of mild accomplishment.'};
    if(unlocks[m]) ugToast(unlocks[m],2);
    if(m===100){ ugToast('PRESTIGE! Start over with one extra thumb.',2.4); ugQuest('mittens'); }
  },
  bar(){ ugToast('Just watch. Don’t move. Don’t even think about moving.',2); },
  clerk(s){ ugSay(s.name, [`Welcome to the Department of Waiting. Now serving: number ${ug.serving}.`, ug.ticket?`Your number is ${ug.ticket.toLocaleString()}. Have you tried waiting harder?`:'Take a number from the machine. Then wait. Then wait about it.']); },
  ticket(){ ug.ticket = 8000000+Math.floor(Math.random()*900000); sfx.click(); ugToast(`Your number: ${ug.ticket.toLocaleString()}. Now serving: ${ug.serving}.`,2.4); },
  credits(){ ugToast('The end credits are rising. Jump on the names to climb out.',2.4); }
};

function makeCredits(){
  const lines = ['THANK YOU FOR PLAYING','Chief Creator ........ Matt Paulin','Lead Snowman ........ The Snow Giant','Pants Consultant ........ A Potato','Porridge Grammar ........ Elf Syntax','Thumbs ........ One Extra','Catering ........ Cold Porridge','Waiting ........ Clerk Vixenhoff','Falling ........ Santa (Stunt Double: Also Santa)','No reindeer were scrolled in the making of this cave'];
  return lines.map((text,i)=>({text, x:3480+((i%2)?150:0)+(i%3)*30, y:UG_GROUND-30-i*72, w:150}));
}

// ---- Scroll for Your Life: an auto-scrolling runner on the cabinet ----
function startRunner(){
  ug.mode = 'runner';
  ug.run = {t:0, y:UG_GROUND, vy:0, ground:true, gap:230, next:1, obstacles:[], scroll:0, hits:0};
  sfx.toggle();
}
function ugJump(){
  const r = ug.mode==='runner' ? ug.run : ug;
  if(!r.ground) return;
  r.vy = -UG_JUMP; r.ground = false;
  sfx.jump();
}
function updateRunner(dt){
  const r = ug.run, speed = 260+r.t*6;
  r.t += dt; r.scroll += speed*dt;
  r.vy += UG_GRAVITY*dt; r.y += r.vy*dt;
  if(r.y>=UG_GROUND){ r.y=UG_GROUND; r.vy=0; r.ground=true; }
  if(ugJumpHeld()) ugJump();
  r.next -= dt;
  if(r.next<=0){
    r.next = .75+Math.random()*.8;
    r.obstacles.push({x:840, kind:pickOne(['gingerbread','fruitcake','paperwork','gingerbread']), hit:false});
  }
  for(const o of r.obstacles){
    o.x -= speed*dt;
    const h = o.kind==='paperwork' ? 44 : o.kind==='fruitcake' ? 26 : 34, w = o.kind==='fruitcake' ? 34 : 22;
    if(!o.hit && Math.abs(o.x-260)<(w/2+10) && r.y>UG_GROUND-h){ o.hit=true; r.gap -= 95; r.hits++; sfx.bonk(); }
  }
  r.obstacles = r.obstacles.filter(o=>o.x>-60);
  r.gap = Math.min(230, r.gap+9*dt);
  if(r.gap<=0){
    ug.mode = 'walk'; ug.run = null;
    sfx.spotted();
    ugSay('SCROLL FOR YOUR LIFE', ['The tinsel got you. You scrolled for your death.','The cabinet would like another cookie. Press E at the cabinet to try again.']);
    return;
  }
  if(r.t>=20){
    ug.mode = 'walk'; ug.run = null;
    ugSay('SCROLL FOR YOUR LIFE', ['YOU SURVIVED! Your prize: a commemorative scroll.','It says “I scrolled for my life and all I got was this scroll.”'], ()=>ugQuest('scroll'));
  }
}

function ugJumpHeld(){ return keys[' ']||keys.arrowup||keys.w||(stick && stick.dy<-STICK_RADIUS*.5); }
function ugMoveX(){
  let mx = (keys.arrowright||keys.d?1:0)-(keys.arrowleft||keys.a?1:0);
  if(!mx && stick && Math.abs(stick.dx)>STICK_RADIUS*STICK_DEAD) mx = Math.max(-1,Math.min(1,stick.dx/(STICK_RADIUS*.6)));
  return mx;
}

function updateUnderglobe(dt){
  if(!ug) return;
  ug.t += dt;
  ug.bubbles = ug.bubbles.filter(b=>(b.life-=dt)>0); ug.bubbles.forEach(b=>{b.y+=b.vy*dt;b.x+=Math.sin(ug.t*4+b.y)*.4});
  ug.mittenPops = ug.mittenPops.filter(p=>(p.life-=dt)>0); ug.mittenPops.forEach(p=>p.y-=50*dt);
  ug.shake = Math.max(0, ug.shake-dt*2);
  if(ug.mode==='fall'){
    if(ug.t>3.6){ ug.mode='walk'; ug.shake=1; sfx.thud(); ugToast('WELCOME TO THE UNDERGLOBE',2.2); }
    return;
  }
  if(ug.mode==='rise'){ if(ug.t-ug.riseAt>1) leaveUnderglobe(); return; }
  if(ug.mode==='runner'){ updateRunner(dt); return; }
  // walking
  if(ug.dialog){ const d=ug.dialog; d.shown=Math.min(d.lines[d.i].length,d.shown+dt*48); }
  const mx = ug.dialog ? 0 : ugMoveX();
  ug.prevX = ug.x;
  ug.x += mx*UG_SPEED*dt;
  if(mx) ug.face = mx>0?1:-1;
  ug.walk = mx ? ug.walk+dt*Math.abs(mx) : 0;
  if(!ug.dialog && ugJumpHeld()) ugJump();
  ug.vy += UG_GRAVITY*dt;
  const before = ug.y;
  ug.y += ug.vy*dt;
  ug.ground = false;
  // the credits rise and wrap; Santa can land on them from above
  for(const c of ug.credits){
    c.y -= 26*dt;
    if(c.y<-20) c.y += ug.credits.length*72;
    const onTop = ug.x>c.x-c.w/2-6 && ug.x<c.x+c.w/2+6;
    if(onTop && ug.vy>=0 && before<=c.y+1 && ug.y>=c.y-26*dt-1){ ug.y = c.y; ug.vy = 0; ug.ground = true; }
  }
  if(ug.y>=UG_GROUND){ ug.y=UG_GROUND; ug.vy=0; ug.ground=true; }
  ug.x = Math.max(30, Math.min(UG_END-40, ug.x));
  if(ug.x>3380 && ug.y<46){ ug.mode='rise'; ug.riseAt=ug.t; sfx.palace(); return; }
  if(ug.pantsOffer && (ug.t>ug.pantsOffer || Math.abs(ug.x-1330)>140)){ ug.pantsOffer=0; if(santaPants!=='parachute') ugToast('The potatoes sigh. The offer stands.',1.8); }
  // watch the bar: stand still in front of it
  if(Math.abs(ug.x-2300)<70 && !ug.dialog){
    if(mx || !ug.ground){ if(ug.bar>.05){ ug.bar=0; ugToast('You moved. The bar starts over.',1.4); } }
    else if(!ugSaved.done.includes('bar')){ ug.bar = Math.min(1, ug.bar+dt/8); if(ug.bar>=1){ ugToast('IT HAS LOADED.',2); ugQuest('bar'); } }
  }
  // the clerk serves one number every few seconds, forever
  if(Math.floor(ug.t/4)!==Math.floor((ug.t-dt)/4)) ug.serving++;
  const target = Math.max(0, Math.min(UG_END-800, ug.x-300));
  ug.cam += (target-ug.cam)*Math.min(1,dt*6);
  if(ug.walk && Math.floor(ug.walk/.3)!==Math.floor((ug.walk-dt)/.3)) sfx.step();
}
// The pants trade answers E while the offer is open.
const ugActBase = ugAct;
function ugPress(){
  if(ug && ug.mode==='walk' && !ug.dialog && ug.pantsOffer && Math.abs(ug.x-1330)<140 && santaPants!=='parachute'){
    ug.pantsOffer = 0; santaPants='parachute'; ugStore(); sfx.pants();
    ugSay('The Potato Committee', ['DEAL! A flash of nylon! A rustle of forty pockets!','Santa is now wearing parachute pants. The potatoes wear dark green trousers with great dignity.'], ()=>ugQuest('pants'));
    ugToast('ACHIEVEMENT: LEGALLY DISTINCT TROUSERS',2.6);
    return;
  }
  ugActBase();
}

// ---- Drawing ----
function ugText(text,x,y,{size=14,color='#f6f0dc',align='left',font='DM Mono, monospace',weight=''}={}){
  ctx.font = `${weight} ${size}px ${font}`; ctx.fillStyle=color; ctx.textAlign=align; ctx.textBaseline='alphabetic'; ctx.fillText(text,x,y);
}
function drawPants(x,y,style,face,walk){
  const swing = Math.sin(walk*14)*4;
  if(style==='parachute'){
    const g = ctx.createLinearGradient(x-9,0,x+9,0); g.addColorStop(0,'#6b3fd0'); g.addColorStop(.5,'#38c6c0'); g.addColorStop(1,'#e04aa8');
    ctx.fillStyle=g;
    ctx.beginPath();ctx.moveTo(x-9,y-16);ctx.quadraticCurveTo(x-14,y-6,x-8+swing,y);ctx.lineTo(x-1+swing,y);ctx.lineTo(x,y-8);ctx.lineTo(x+1-swing,y);ctx.lineTo(x+8-swing,y);ctx.quadraticCurveTo(x+14,y-6,x+9,y-16);ctx.closePath();ctx.fill();
    ctx.strokeStyle='#ffe96b';ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(x-10,y-12);ctx.lineTo(x-6,y-8);ctx.lineTo(x-2,y-12);ctx.lineTo(x+2,y-8);ctx.lineTo(x+6,y-12);ctx.lineTo(x+10,y-8);ctx.stroke();
  }else{
    ctx.fillStyle='#173c37';ctx.fillRect(x-8+swing*.5,y-16,7,16);ctx.fillRect(x+1-swing*.5,y-16,7,16);
  }
  ctx.fillStyle='#2a1c18';ctx.fillRect(x-10+swing,y-3,9,4);ctx.fillRect(x+1-swing,y-3,9,4);
}
function drawSideSanta(x,y,face,walk,pants,spin=0){
  ctx.save();ctx.translate(x,y);if(spin){ctx.translate(0,-24);ctx.rotate(spin);ctx.translate(0,24)}ctx.scale(face*UG_SPRITE,UG_SPRITE);
  ctx.fillStyle='rgba(0,0,0,.3)';if(!spin){ctx.beginPath();ctx.ellipse(0,1,14,3.5,0,0,Math.PI*2);ctx.fill()}
  drawPants(0,0,pants,face,walk);
  ctx.fillStyle='#bb443a';ctx.fillRect(-11,-38,22,24);
  ctx.fillStyle='#f5efe0';ctx.fillRect(-11,-17,22,4);ctx.fillRect(-1,-38,3,21);
  ctx.fillStyle='#2a1c18';ctx.fillRect(-11,-24,22,4);ctx.fillStyle='#f1d17c';ctx.fillRect(-3,-24,6,4);
  ctx.fillStyle='#e9d2b6';ctx.fillRect(-7,-50,15,13);
  ctx.fillStyle='#f5efe0';ctx.beginPath();ctx.moveTo(-6,-42);ctx.lineTo(10,-42);ctx.lineTo(4,-28);ctx.lineTo(-4,-30);ctx.closePath();ctx.fill();
  ctx.fillStyle='#1d2526';ctx.fillRect(3,-47,2,2);
  ctx.fillStyle='#d64038';ctx.beginPath();ctx.moveTo(-8,-50);ctx.lineTo(9,-50);ctx.lineTo(-10,-62);ctx.closePath();ctx.fill();
  ctx.fillStyle='#fff4df';ctx.fillRect(-9,-52,19,4);ctx.beginPath();ctx.arc(-11,-62,3,0,Math.PI*2);ctx.fill();
  const arm = Math.sin(walk*14)*5;
  ctx.fillStyle='#a63a32';ctx.fillRect(-3+arm*.3,-34,6,14);ctx.fillStyle='#2a1c18';ctx.fillRect(-3+arm*.3,-21,6,4);
  ctx.restore();
}
function drawElf(x,y,hat,t){
  ctx.save();ctx.translate(x,y);ctx.scale(UG_SPRITE,UG_SPRITE);ctx.translate(-x,-y);
  const b = Math.sin(t*3+x)*1.5;
  ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(x,y+1,10,3,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#2e6b4c';ctx.fillRect(x-8,y-26+b,16,22);ctx.fillStyle='#2a1c18';ctx.fillRect(x-8,y-4,6,4);ctx.fillRect(x+2,y-4,6,4);
  ctx.fillStyle='#f0d2b0';ctx.beginPath();ctx.arc(x,y-33+b,8,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.moveTo(x-8,y-35+b);ctx.lineTo(x-14,y-40+b);ctx.lineTo(x-7,y-31+b);ctx.fill();ctx.beginPath();ctx.moveTo(x+8,y-35+b);ctx.lineTo(x+14,y-40+b);ctx.lineTo(x+7,y-31+b);ctx.fill();
  ctx.fillStyle='#1d2526';ctx.fillRect(x-3,y-35+b,2,2);ctx.fillRect(x+2,y-35+b,2,2);
  ctx.fillStyle=hat;ctx.beginPath();ctx.moveTo(x-9,y-38+b);ctx.lineTo(x+9,y-38+b);ctx.lineTo(x+4+Math.sin(t*2)*4,y-58+b);ctx.closePath();ctx.fill();
  ctx.fillStyle='#ffd65e';ctx.beginPath();ctx.arc(x+4+Math.sin(t*2)*4,y-58+b,2.5,0,Math.PI*2);ctx.fill();
  ctx.restore();
}
function drawPotato(x,y,t,i,pants){
  ctx.save();ctx.translate(x,UG_GROUND);ctx.scale(UG_SPRITE,UG_SPRITE);ctx.translate(-x,-UG_GROUND);
  const dance = santaPants==='parachute' ? Math.abs(Math.sin(t*6+i))*10 : Math.abs(Math.sin(t*2+i))*3;
  y -= dance;
  ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(x,UG_GROUND+1,16,4,0,0,Math.PI*2);ctx.fill();
  drawPants(x,y,pants,1,santaPants==='parachute'?t*.4+i:0);
  ctx.fillStyle='#b88a52';ctx.beginPath();ctx.ellipse(x,y-34,17,22,Math.sin(t+i)*.1,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#8f6638';for(const [dx,dy] of [[-8,-44],[6,-26],[9,-46],[-5,-22]]){ctx.beginPath();ctx.arc(x+dx,y+dy,1.6,0,Math.PI*2);ctx.fill()}
  ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x-5,y-38,4.5,0,Math.PI*2);ctx.arc(x+6,y-37,3.6,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#1d2526';ctx.beginPath();ctx.arc(x-4,y-37,2,0,Math.PI*2);ctx.arc(x+6.5,y-36,1.7,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#1d2526';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(x,y-28,5,.2,Math.PI-.2);ctx.stroke();
  ctx.strokeStyle='#5a9b4a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+2,y-55);ctx.quadraticCurveTo(x+8,y-64,x+12,y-60);ctx.stroke();
  ctx.restore();
}
function drawCabinet(x,name,color,screen){
  const y = UG_GROUND;
  ctx.fillStyle='#231a3a';ctx.fillRect(x-42,y-150,84,150);
  ctx.fillStyle=color;ctx.fillRect(x-42,y-150,84,26);
  ctx.font='bold 10px DM Mono, monospace';const fit=Math.min(10,10*76/ctx.measureText(name).width);ugText(name,x,y-133,{size:fit,color:'#1d1530',align:'center',weight:'bold'});
  ctx.fillStyle='#0d0a18';ctx.fillRect(x-34,y-118,68,56);
  ctx.save();ctx.beginPath();ctx.rect(x-34,y-118,68,56);ctx.clip();screen(x-34,y-118,68,56);ctx.restore();
  ctx.fillStyle='#3a2d5c';ctx.fillRect(x-42,y-58,84,14);
  ctx.fillStyle='#e04a4a';ctx.beginPath();ctx.arc(x-14,y-51,4,0,Math.PI*2);ctx.fill();ctx.fillStyle='#4ad0e0';ctx.beginPath();ctx.arc(x+2,y-51,4,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#1d1530';ctx.fillRect(x-4,y-34,8,3);
}
function drawUnderglobe(){
  const t = ug.t;
  if(ug.mode==='fall'){ drawFall(t); return; }
  if(ug.mode==='runner'){ drawRunner(); drawUgHud(); return; }
  // cave backdrop with parallax
  const bg = ctx.createLinearGradient(0,0,0,H); bg.addColorStop(0,'#160f2a'); bg.addColorStop(.6,'#24193f'); bg.addColorStop(1,'#2d2148');
  ctx.fillStyle=bg; ctx.fillRect(0,0,W,H);
  ctx.save(); const sx = ug.shake ? Math.sin(t*60)*ug.shake*5 : 0; ctx.translate(sx,0);
  for(let i=0;i<40;i++){const x=((i*173-ug.cam*.2)%900+900)%900-50,y=(i*67)%300+20;ctx.fillStyle=`rgba(173,140,255,${.12+(i%3)*.06})`;ctx.beginPath();ctx.arc(x,y,1.5+(i%3),0,Math.PI*2);ctx.fill()}
  ctx.fillStyle='#1b1333';
  for(let i=0;i<24;i++){const x=((i*210-ug.cam*.5)%1260+1260)%1260-100;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+26,0);ctx.lineTo(x+13,46+(i%4)*18);ctx.closePath();ctx.fill()}
  ctx.save(); ctx.translate(-ug.cam,0);
  // floor, glowing mushrooms
  ctx.fillStyle='#3a2a5e';ctx.fillRect(ug.cam-20,UG_GROUND,W+40,H-UG_GROUND);
  ctx.fillStyle='#4a3a78';ctx.fillRect(ug.cam-20,UG_GROUND,W+40,5);
  for(let x=Math.floor(ug.cam/90)*90;x<ug.cam+W+90;x+=90){const k=(x/90)%5;if(k===1||k===3){ctx.fillStyle='#e8e0ff';ctx.fillRect(x+3,UG_GROUND-12,4,12);ctx.fillStyle=k===1?'#55e0c8':'#ff7ac8';ctx.beginPath();ctx.ellipse(x+5,UG_GROUND-12,10,6,0,Math.PI,0);ctx.fill()}}
  drawUgScenery(t);
  drawSideSanta(ug.x,ug.y,ug.face,ug.walk,santaPants);
  const near = !ug.dialog && ugNearest();
  if(near && UG_ACTIONS[near.id]){ ctx.fillStyle='rgba(255,214,94,.9)'; ctx.beginPath(); ctx.roundRect?.(near.x-24,UG_GROUND-236+Math.sin(t*4)*3,48,20,6); ctx.fill(); ugText(touchMode?'TALK':'E',near.x,UG_GROUND-221+Math.sin(t*4)*3,{size:11,color:'#2a1c18',align:'center',weight:'bold'}); }
  ctx.restore(); ctx.restore();
  drawUgHud();
}
function drawUgScenery(t){
  // the landing and the welcome sign
  ctx.fillStyle='#6b4a2e';ctx.fillRect(146,UG_GROUND-70,6,70);ctx.fillStyle='#e8d6b0';ctx.fillRect(90,UG_GROUND-104,120,40);
  ugText('THE UNDERGLOBE',150,UG_GROUND-88,{size:11,color:'#3a2a1e',align:'center',weight:'bold'});ugText('pop. yes',150,UG_GROUND-73,{size:9,color:'#3a2a1e',align:'center'});
  ctx.fillStyle='rgba(160,220,240,.25)';ctx.beginPath();ctx.ellipse(110,24,46,10,0,0,Math.PI*2);ctx.fill();
  for(let i=0;i<3;i++){const dy=((t*120+i*90)%320);ctx.fillStyle='rgba(170,225,245,.7)';ctx.fillRect(108+i*4,30+dy,2,6)}
  // porridge village
  ctx.fillStyle='#5a3f2a';ctx.fillRect(400,UG_GROUND-150,560,8);
  ugText('WORD PORRIDGE · EST. A WHILE AGO',680,UG_GROUND-158,{size:11,color:'#ffd65e',align:'center',weight:'bold'});
  drawElf(470,UG_GROUND,'#c8363d',t);drawElf(750,UG_GROUND,'#4a7ad0',t);drawElf(880,UG_GROUND,'#e0a030',t);
  ctx.fillStyle='#e87a3a';ctx.beginPath();ctx.ellipse(610,UG_GROUND-4,40,8,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#2a2238';ctx.beginPath();ctx.moveTo(566,UG_GROUND-60);ctx.lineTo(654,UG_GROUND-60);ctx.quadraticCurveTo(660,UG_GROUND-6,610,UG_GROUND-8);ctx.quadraticCurveTo(560,UG_GROUND-6,566,UG_GROUND-60);ctx.fill();
  ctx.fillStyle='#e8d6a0';ctx.beginPath();ctx.ellipse(610,UG_GROUND-60,44,9,0,0,Math.PI*2);ctx.fill();
  for(const b of ug.bubbles){ugText(b.ch,b.x,b.y,{size:16,color:`rgba(255,240,200,${Math.min(1,b.life)})`,align:'center',weight:'bold'})}
  if(Math.random()<.08) ug.bubbles.push({x:590+Math.random()*40,y:UG_GROUND-62,vy:-20,ch:'aeiou'[Math.floor(Math.random()*5)],life:1});
  // the pants exchange
  ctx.fillStyle='#e04aa8';ctx.fillRect(1170,UG_GROUND-200,320,30);ugText('PANTS EXCHANGE',1330,UG_GROUND-180,{size:15,color:'#fff4df',align:'center',weight:'bold'});
  ugText('NO REFUNDS · ONLY TRADES',1330,UG_GROUND-158,{size:9,color:'#ffd6ef',align:'center'});
  ctx.fillStyle='#6a3fd0';ctx.fillRect(1176,UG_GROUND-170,6,170);ctx.fillRect(1478,UG_GROUND-170,6,170);
  [1240,1330,1420].forEach((x,i)=>drawPotato(x,UG_GROUND,t,i,santaPants==='parachute'&&i===1?'velvet':'parachute'));
  if(ug.pantsOffer){ugText(touchMode?'TALK: TRADE PANTS':'E: TRADE PANTS',1330,UG_GROUND-214,{size:12,color:'#ffe96b',align:'center',weight:'bold'})}
  // the arcade of pointless games
  ugText('ARCADE OF POINTLESS GAMES',2100,UG_GROUND-196,{size:14,color:Math.sin(t*5)>0?'#55e0c8':'#ff7ac8',align:'center',weight:'bold'});
  drawCabinet(1900,'SCROLL FOR YOUR LIFE','#ffd65e',(x,y,w,h)=>{ctx.fillStyle='#c0c0c0';ctx.fillRect(x+((t*40)%w),y+h-12,8,10);ctx.fillStyle='#d64038';ctx.fillRect(x+20,y+h-22+Math.abs(Math.sin(t*6))*-8,10,12);ctx.fillStyle='#e8c264';for(let i=0;i<4;i++)ctx.fillRect(x+2,y+i*14+((t*30)%14),4,8)});
  drawCabinet(2100,'MITTEN CLICKER','#55e0c8',(x,y,w,h)=>{ugText('🧤',x+w/2,y+30,{size:22,align:'center',font:'sans-serif'});ugText(String(ug.mittens),x+w/2,y+50,{size:12,color:'#55e0c8',align:'center',weight:'bold'})});
  drawCabinet(2300,'WATCH THE BAR','#ff7ac8',(x,y,w,h)=>{const done=ugSaved.done.includes('bar');ctx.strokeStyle='#ff7ac8';ctx.strokeRect(x+6,y+22,w-12,12);ctx.fillStyle='#ff7ac8';ctx.fillRect(x+8,y+24,(w-16)*(done?1:ug.bar),8);ugText(done?'LOADED':`${Math.floor((done?1:ug.bar)*100)}%`,x+w/2,y+48,{size:10,color:'#ffd6ef',align:'center'})});
  for(const p of ug.mittenPops) ugText('+1 mitten',p.x,p.y,{size:11,color:`rgba(85,224,200,${p.life})`,align:'center',weight:'bold'});
  // the department of waiting
  ctx.fillStyle='#4a4060';ctx.fillRect(2680,UG_GROUND-200,360,200);ctx.fillStyle='#5a5074';ctx.fillRect(2680,UG_GROUND-200,360,26);
  ugText('DEPARTMENT OF WAITING',2860,UG_GROUND-182,{size:13,color:'#e8e0ff',align:'center',weight:'bold'});
  ctx.fillStyle='#1d1530';ctx.fillRect(2900,UG_GROUND-160,110,30);ugText(`NOW SERVING ${ug.serving}`,2955,UG_GROUND-140,{size:10,color:'#ff6b6b',align:'center',weight:'bold'});
  ctx.fillStyle='#8a6a40';ctx.fillRect(2740,UG_GROUND-46,120,46);
  // the clerk: a reindeer in a cardigan
  const cx=2800, cy=UG_GROUND-46;
  ctx.fillStyle='#7a9a6a';ctx.fillRect(cx-14,cy-34,28,34);ctx.fillStyle='#9b6a3e';ctx.beginPath();ctx.ellipse(cx,cy-46,11,13,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#5b3b27';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(cx-6,cy-56);ctx.lineTo(cx-14,cy-72);ctx.lineTo(cx-20,cy-70);ctx.moveTo(cx-12,cy-66);ctx.lineTo(cx-8,cy-74);ctx.moveTo(cx+6,cy-56);ctx.lineTo(cx+14,cy-72);ctx.lineTo(cx+20,cy-70);ctx.moveTo(cx+12,cy-66);ctx.lineTo(cx+8,cy-74);ctx.stroke();
  ctx.fillStyle='#1d2526';ctx.fillRect(cx-5,cy-49,2,2);ctx.fillRect(cx+3,cy-49,2,2);ctx.strokeStyle='#1d2526';ctx.lineWidth=1;ctx.strokeRect(cx-8,cy-51,6,5);ctx.strokeRect(cx+2,cy-51,6,5);
  ctx.fillStyle='#3a2a2a';ctx.beginPath();ctx.arc(cx,cy-40,3,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#c8363d';ctx.fillRect(2945,UG_GROUND-90,30,90);ctx.fillStyle='#fff4df';ctx.fillRect(2951,UG_GROUND-80,18,10);ugText('TAKE A #',2960,UG_GROUND-98,{size:9,color:'#e8e0ff',align:'center'});
  for(let i=0;i<4;i++){ctx.fillStyle='#3a3050';ctx.fillRect(3060+i*40,UG_GROUND-30,30,6);ctx.fillRect(3064+i*40,UG_GROUND-24,4,24);ctx.fillRect(3082+i*40,UG_GROUND-24,4,24)}
  // the credits shaft, out
  ctx.fillStyle='#0d0a18';ctx.fillRect(3380,0,UG_END-3380,UG_GROUND);
  const glow = ctx.createRadialGradient(3600,0,10,3600,0,240);glow.addColorStop(0,'rgba(190,236,255,.6)');glow.addColorStop(1,'rgba(190,236,255,0)');ctx.fillStyle=glow;ctx.fillRect(3380,0,UG_END-3380,260);
  ugText('↑ EXIT (VIA THE END CREDITS) ↑',3600,24,{size:12,color:'#d8f4ff',align:'center',weight:'bold'});
  for(const c of ug.credits){if(c.y>UG_GROUND-4)continue;ctx.fillStyle='rgba(255,255,255,.08)';ctx.fillRect(c.x-c.w/2,c.y,c.w,4);ugText(c.text,c.x,c.y-3,{size:9,color:'#f6f0dc',align:'center'})}
  ctx.fillStyle='#24193f';ctx.fillRect(UG_END-40,0,40,H);
}
function drawFall(t){
  const bg = ctx.createLinearGradient(0,0,0,H); bg.addColorStop(0,'#1a2a3a'); bg.addColorStop(1,'#120b22');
  ctx.fillStyle=bg; ctx.fillRect(0,0,W,H);
  const depth = t*620;
  ctx.fillStyle='#2a2040';ctx.fillRect(0,0,180,H);ctx.fillRect(620,0,180,H);
  for(let i=0;i<14;i++){const y=((i*90-depth)%1260+1260)%1260-60;ctx.fillStyle='#3a2d58';ctx.fillRect(170,y,14,40);ctx.fillRect(616,y+30,14,40)}
  FALL_LAYERS.forEach((label,i)=>{const y=520+i*300-depth;if(y>-30&&y<H+30){ctx.fillStyle='rgba(255,255,255,.08)';ctx.fillRect(180,y-18,440,26);ugText(label,400,y,{size:14,color:'#e8e0ff',align:'center',weight:'bold'})}});
  for(let i=0;i<30;i++){const y=((i*53-depth*1.4)%520+520)%520-20;ctx.fillStyle='rgba(220,240,255,.5)';ctx.fillRect(200+(i*97)%400,y,2,12)}
  drawSideSanta(400,250+Math.sin(t*3)*12,1,t,santaPants,t*5);
  if(t<.5){ctx.fillStyle=`rgba(220,245,255,${1-t*2})`;ctx.fillRect(0,0,W,H)}
}
function drawRunner(){
  const r = ug.run;
  const bg = ctx.createLinearGradient(0,0,0,H); bg.addColorStop(0,'#2a1050'); bg.addColorStop(1,'#a03a7a');
  ctx.fillStyle=bg; ctx.fillRect(0,0,W,H);
  ctx.fillStyle='#ffd65e';ctx.beginPath();ctx.arc(620,170,70,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#2a1050';for(let i=0;i<6;i++)ctx.fillRect(540,130+i*16,160,5);
  for(let i=0;i<12;i++){const x=((i*90-r.scroll*.4)%1080+1080)%1080-140;ctx.fillStyle='#3a1a6a';ctx.fillRect(x,UG_GROUND-90-(i%3)*40,70,90+(i%3)*40)}
  ctx.fillStyle='#1d0d3a';ctx.fillRect(0,UG_GROUND,W,H-UG_GROUND);
  ctx.strokeStyle='#ff7ac8';ctx.lineWidth=2;for(let x=-(r.scroll%40);x<W;x+=40){ctx.beginPath();ctx.moveTo(x,UG_GROUND);ctx.lineTo(x-60,H);ctx.stroke()}
  for(const o of r.obstacles){
    if(o.kind==='gingerbread'){ctx.fillStyle='#c98a4a';ctx.beginPath();ctx.arc(o.x,UG_GROUND-28,7,0,Math.PI*2);ctx.fill();ctx.fillRect(o.x-8,UG_GROUND-22,16,22);ctx.fillStyle='#fff';ctx.fillRect(o.x-6,UG_GROUND-14,12,2)}
    else if(o.kind==='fruitcake'){ctx.fillStyle='#6a3a2a';ctx.fillRect(o.x-17,UG_GROUND-26,34,26);ctx.fillStyle='#e04a4a';for(let i=0;i<4;i++)ctx.fillRect(o.x-12+i*7,UG_GROUND-20+(i%2)*8,3,3);ctx.fillStyle='#f6f0dc';ctx.fillRect(o.x-17,UG_GROUND-28,34,4)}
    else{ctx.fillStyle='#f6f0dc';for(let i=0;i<5;i++)ctx.fillRect(o.x-11+(i%2)*2,UG_GROUND-9-i*8,22,7);ugText('T&C',o.x,UG_GROUND-48,{size:9,color:'#ffd65e',align:'center',weight:'bold'})}
  }
  drawSideSanta(260,r.y,1,r.t*1.6,santaPants);
  // the wall of tinsel
  const wx = 260-r.gap-20;
  for(let i=0;i<30;i++){ctx.strokeStyle=['#ffd65e','#e04a4a','#55e0c8','#c0c0c0'][i%4];ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(wx-40,i*16);ctx.lineTo(wx+Math.sin(r.t*12+i)*8,i*16+8);ctx.stroke()}
  ctx.fillStyle='rgba(255,214,94,.15)';ctx.fillRect(0,0,Math.max(0,wx-40),H);
  ugText('SCROLL FOR YOUR LIFE',400,46,{size:26,color:'#ffd65e',align:'center',weight:'bold'});
  ctx.fillStyle='rgba(255,255,255,.2)';ctx.fillRect(250,60,300,8);ctx.fillStyle='#55e0c8';ctx.fillRect(250,60,300*Math.min(1,r.t/20),8);
  ugText(touchMode?'PUSH UP OR TAP TALK TO JUMP':'SPACE / UP TO JUMP',400,86,{size:11,color:'#ffd6ef',align:'center'});
}
function drawUgHud(){
  // side-quest checklist, top right (hidden while someone is talking: the dialog sits up there)
  if(!ug.dialog){ ctx.fillStyle='rgba(13,10,24,.72)';ctx.fillRect(W-214,10,204,24+UG_QUESTS.length*15);
  ugText(`SIDE QUESTS ${ugSaved.done.length} / ${UG_QUESTS.length}`,W-204,27,{size:10,color:'#ffd65e',weight:'bold'});
  UG_QUESTS.forEach((q,i)=>ugText(`${ugSaved.done.includes(q.id)?'✓':'·'} ${q.name}`,W-204,44+i*15,{size:9.5,color:ugSaved.done.includes(q.id)?'#55e0c8':'#cfc6e8'})); }
  if(ug.t<ug.toastUntil){
    ctx.font='bold 13px DM Mono, monospace';const w=Math.min(760,ctx.measureText(ug.toastText).width+36);
    ctx.fillStyle='rgba(255,214,94,.95)';ctx.fillRect(400-w/2,124,w,30);ugText(ug.toastText,400,144,{size:13,color:'#2a1c18',align:'center',weight:'bold'});
  }
  const d = ug.dialog;
  if(d){
    ctx.fillStyle='rgba(13,10,24,.9)';ctx.fillRect(20,14,760,96);ctx.strokeStyle='#ffd65e';ctx.lineWidth=2;ctx.strokeRect(20,14,760,96);
    ugText(d.name.toUpperCase(),36,38,{size:11,color:'#ffd65e',weight:'bold'});
    const text = d.lines[d.i].slice(0,Math.floor(d.shown));
    ctx.font='15px DM Sans, sans-serif';const words=text.split(' ');let line='',y=62;
    for(const w of words){const test=line+w+' ';if(ctx.measureText(test).width>720){ugText(line,36,y,{size:15,font:'DM Sans, sans-serif'});line=w+' ';y+=20}else line=test}
    ugText(line,36,y,{size:15,font:'DM Sans, sans-serif'});
    ugText(touchMode?'TALK ▸':'E ▸',764,100,{size:10,color:'#ffd65e',align:'right'});
  }
}

window.addEventListener('keydown',e=>{
  if(typeof cameraState==='undefined' || cameraState!=='underworld' || e.repeat) return;
  const k = e.key.toLowerCase();
  if(k==='e' || e.key==='Enter'){ e.preventDefault(); ugPress(); }
  else if(ug && ug.mode==='walk' && ug.dialog && (e.key===' ')){ e.preventDefault(); ugPress(); }
});
