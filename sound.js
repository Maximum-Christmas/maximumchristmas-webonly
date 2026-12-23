// Sound. Everything is synthesized with the Web Audio API: no audio files to load or license.
// The audio context starts on the player's first tap or key press (browsers block sound before that).
// Mute is remembered in localStorage under maximumChristmasSound ('off' = muted). M toggles it.
//
// sfx.* are interface and Santa sounds. creatureVoice(g, why) plays a creature's own call, quieter
// and panned left or right the farther it is from Santa, and not at all when it is out of earshot.

const SOUND_KEY = 'maximumChristmasSound';
let soundOn = (()=>{try{return localStorage.getItem(SOUND_KEY)!=='off'}catch{return true}})();
let audioCtx = null, audioOut = null, noiseBuffer = null;
let soundGain = 1, soundPan = 0; // set around a creature voice so every note in it is quieter and panned

function audioReady(){
  if(!soundOn) return null;
  if(!audioCtx){
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return null;
    try{ audioCtx = new AC(); }catch{ return null; }
    const comp = audioCtx.createDynamicsCompressor();
    audioOut = audioCtx.createGain();
    audioOut.gain.value = .9;
    audioOut.connect(comp).connect(audioCtx.destination);
    noiseBuffer = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for(let i=0;i<data.length;i++) data[i] = Math.random()*2-1;
  }
  if(audioCtx.state==='suspended') audioCtx.resume().catch(()=>{});
  return audioCtx;
}

// Send a source through an envelope (and pan, for creature voices) to the output.
function envelope(c, src, t, d, vol, attack){
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol*soundGain, t+attack);
  g.gain.exponentialRampToValueAtTime(.0001, t+d);
  src.connect(g);
  if(soundPan && c.createStereoPanner){
    const p = c.createStereoPanner();
    p.pan.value = soundPan;
    g.connect(p).connect(audioOut);
  }else g.connect(audioOut);
}

function tone(f, d, {type='sine', vol=.2, to=0, at=0, attack=.006, vib=0, vibRate=6, filter=null}={}){
  const c = audioReady(); if(!c) return;
  const t = c.currentTime+at, o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if(to) o.frequency.exponentialRampToValueAtTime(to, t+d);
  if(vib){
    const lfo = c.createOscillator(), depth = c.createGain();
    lfo.frequency.value = vibRate; depth.gain.value = vib;
    lfo.connect(depth).connect(o.frequency);
    lfo.start(t); lfo.stop(t+d+.05);
  }
  let src = o;
  if(filter){
    const fl = c.createBiquadFilter();
    fl.type = filter.type || 'lowpass';
    fl.frequency.setValueAtTime(filter.f, t);
    if(filter.to) fl.frequency.exponentialRampToValueAtTime(filter.to, t+d);
    fl.Q.value = filter.q ?? 1;
    o.connect(fl); src = fl;
  }
  envelope(c, src, t, d, vol, attack);
  o.start(t); o.stop(t+d+.05);
}

function noise(d, {vol=.15, at=0, type='bandpass', f=1200, to=0, q=1, attack=.004}={}){
  const c = audioReady(); if(!c) return;
  const t = c.currentTime+at, s = c.createBufferSource(), fl = c.createBiquadFilter();
  s.buffer = noiseBuffer; s.loop = true;
  fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(f, t);
  if(to) fl.frequency.exponentialRampToValueAtTime(to, t+d);
  s.connect(fl);
  envelope(c, fl, t, d, vol, attack);
  s.start(t, Math.random()*.5); s.stop(t+d+.05);
}

// A sung or spoken syllable: a buzzy source shaped by two vowel formants that glide from one vowel to the next.
const VOWELS = {a:[800,1200], e:[500,1900], i:[300,2300], o:[480,850], u:[320,800], ow:[650,1000]};
function voice(pitch, d, {to=0, from='a', into=from, vol=.22, at=0, vib=0, vibRate=5.5, attack=.03}={}){
  const c = audioReady(); if(!c) return;
  const t = c.currentTime+at, o = c.createOscillator(), mix = c.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(pitch, t);
  if(to) o.frequency.exponentialRampToValueAtTime(to, t+d);
  if(vib){
    const lfo = c.createOscillator(), depth = c.createGain();
    lfo.frequency.value = vibRate; depth.gain.value = vib;
    lfo.connect(depth).connect(o.frequency);
    lfo.start(t); lfo.stop(t+d+.05);
  }
  VOWELS[from].forEach((f,i)=>{
    const fl = c.createBiquadFilter();
    fl.type = 'bandpass'; fl.Q.value = i ? 9 : 6;
    fl.frequency.setValueAtTime(f, t);
    fl.frequency.linearRampToValueAtTime(VOWELS[into][i], t+d*.8);
    o.connect(fl).connect(mix);
  });
  mix.gain.value = 3.2;
  envelope(c, mix, t, d, vol, attack);
  o.start(t); o.stop(t+d+.05);
}

const pick = list => list[Math.floor(Math.random()*list.length)];
function sleighBells(at=0, count=5, vol=.06){
  for(let i=0;i<count;i++){
    const when = at+i*.055+Math.random()*.02;
    noise(.09,{type:'highpass', f:6500, q:.7, vol:vol*1.3, at:when});
    tone(2600+Math.random()*1800,.16,{type:'triangle', vol, at:when});
  }
}

const sfx = {
  shake(){ for(let i=0;i<7;i++) noise(.07,{f:3500+Math.random()*3000, q:3, vol:.12, at:i*.13}); for(let i=0;i<6;i++) tone(1700+Math.random()*1900,.6,{vol:.045, at:.12+i*.14}); },
  zoomIn(){ noise(1.5,{f:250, to:2600, q:.7, vol:.11, attack:.7}); tone(392,1.5,{to:784, type:'triangle', vol:.035, attack:.7}); sleighBells(1.2,4,.04); },
  zoomOut(){ noise(1.4,{f:2600, to:250, q:.7, vol:.2, attack:.25}); },
  deliver(){ [1047,1319,1568].forEach((f,i)=>tone(f,.4,{type:'triangle', vol:.14, at:i*.07})); sleighBells(.05,4,.05); },
  win(){ [523,659,784,1047].forEach((f,i)=>tone(f,.5,{type:'triangle', vol:.14, at:i*.11})); tone(1319,.9,{type:'triangle', vol:.12, at:.48, vib:6}); tone(659,.9,{type:'sine', vol:.08, at:.48}); sleighBells(.2,10,.05); },
  tooFar(){ tone(190,.14,{to:150, vol:.12}); },
  ribboned(){ tone(520,.3,{type:'triangle', to:300, vol:.1, vib:35, vibRate:22}); },
  spotted(){ tone(392,.16,{type:'square', vol:.07, filter:{f:1600}}); tone(277,.34,{type:'square', vol:.07, at:.15, filter:{f:1600}}); },
  stolen(){ noise(.12,{f:900, q:.8, vol:.16}); noise(.1,{f:700, q:.8, vol:.14, at:.13}); tone(400,.3,{to:200, type:'triangle', vol:.08, at:.25}); },
  pickup(){ [880,1175,1568,2093].forEach((f,i)=>tone(f,.2,{type:'triangle', vol:.08, at:i*.05})); },
  unwrap(){ noise(.28,{f:2200, to:6500, q:.6, vol:.14}); tone(600,.18,{to:1500, type:'triangle', vol:.09, at:.24}); },
  burrow(){ tone(950,.32,{to:140, vol:.13}); tone(140,.32,{to:950, vol:.13, at:.42}); },
  light(){ noise(.03,{f:3200, q:2, vol:.4}); tone(2400,.04,{type:'square', vol:.03, at:.01}); },
  step(){ noise(.08,{f:600+Math.random()*500, q:.9, vol:.09}); },
  toggle(){ tone(1200,.06,{type:'triangle', vol:.06}); },
  // The Underglobe (underglobe.js)
  crack(){ noise(.25,{f:3000, q:2, vol:.3}); tone(220,.4,{to:60, type:'triangle', vol:.12, at:.05}); noise(.6,{type:'lowpass', f:800, to:200, vol:.2, at:.15}); },
  fall(){ tone(1400,3,{to:180, type:'sine', vol:.07, attack:.1}); noise(3,{f:500, to:1800, q:.6, vol:.08, attack:.5}); },
  thud(){ tone(110,.3,{to:45, vol:.3}); noise(.2,{type:'lowpass', f:500, vol:.25}); },
  jump(){ tone(380,.14,{to:760, type:'square', vol:.04, filter:{f:2200}}); },
  blip(){ voice(300+Math.random()*200,.07,{from:pick(['a','e','o','u']), vol:.1}); },
  stir(){ noise(.35,{type:'lowpass', f:500, to:900, vol:.2}); for(let i=0;i<4;i++) tone(300+Math.random()*400,.08,{to:900, vol:.05, at:.1+i*.07}); },
  click(){ tone(1600,.03,{type:'square', vol:.04, filter:{f:3000}}); },
  bonk(){ tone(240,.18,{to:120, type:'square', vol:.08, filter:{f:1400}}); noise(.08,{f:900, vol:.15}); },
  quest(){ [784,988,1175,1568].forEach((f,i)=>tone(f,.3,{type:'square', vol:.05, at:i*.08, filter:{f:3000}})); sleighBells(.3,6,.04); },
  pants(){ noise(.5,{f:1500, to:5000, q:.5, vol:.2}); [523,659,784,1047,1319].forEach((f,i)=>tone(f,.18,{type:'square', vol:.05, at:.2+i*.06, filter:{f:2600}})); },
  pop(){ tone(300,.2,{to:900, vol:.14}); noise(.15,{f:2500, vol:.12}); },
  // Night 24: a longer, bigger shake, then a fanfare as Santa's Palace comes into view.
  bigShake(){ sfx.shake(); for(let i=0;i<6;i++) noise(.08,{f:2500+Math.random()*3500, q:3, vol:.13, at:.85+i*.12}); tone(98,1.5,{type:'triangle', vol:.07, attack:.3, vib:3}); },
  palace(){ noise(1.6,{f:250, to:2600, q:.7, vol:.1, attack:.7});
    [[523,0],[659,.18],[784,.36],[1047,.6],[784,.95],[1047,1.15],[1319,1.35]].forEach(([f,at])=>{ tone(f,.55,{type:'triangle', vol:.09, at:.9+at}); tone(f/2,.55,{vol:.05, at:.9+at}); });
    sleighBells(1.2,10,.05); sleighBells(2.4,8,.045); },
};

// Each creature's call. 'power' plays when it uses its power, 'idle' now and then for creatures
// without a power, and 'spot' when it catches Santa.
const creatureVoices = {
  snow_hare(){ tone(1900,.06,{to:2600, vol:.12}); tone(2100,.05,{to:2800, vol:.1, at:.09}); },
  watchman(why){ if(why==='spot') voice(190,.3,{to:250, from:'e', into:'i', vol:.2}); else { tone(420,.4,{to:390, type:'triangle', vol:.04, vib:4}); voice(110,.5,{from:'u', vol:.12, vib:3}); } },
  evil_snowman(){ // an off-key carol
    const tunes = [[392,440,392,329],[523,494,440,392],[330,349,392,370]];
    pick(tunes).forEach((f,i)=>voice(f*.985,.26,{from:pick(['o','a','u']), vol:.12, at:i*.24, vib:7, vibRate:6.5}));
  },
  snowdog(){ voice(520,.11,{to:330, from:'a', into:'u', vol:.2}); voice(560,.12,{to:340, from:'a', into:'u', vol:.2, at:.16}); },
  lamp_imp(){ for(let i=0;i<5;i++) voice(900+i*60,.07,{to:1100+i*60, from:'i', vol:.14, at:i*.07}); },
  jake(why){ // board scrape, a heavy landing, then something extremely chill
    noise(.45,{type:'highpass', f:2200, to:5200, q:.5, vol:.09});
    tone(95,.25,{to:42, vol:.28, at:.45}); noise(.2,{type:'lowpass', f:400, vol:.2, at:.45});
    if(why==='spot' || Math.random()<.6){
      const lines = [
        ()=>voice(165,.75,{to:205, from:'u', into:'u', vol:.2, at:.7, vib:4}),                     // duuude
        ()=>{voice(150,.35,{to:220, from:'u', into:'o', vol:.2, at:.7}); voice(220,.4,{to:180, from:'o', into:'a', vol:.18, at:1.05})}, // whoa-ah
        ()=>voice(260,.5,{to:420, from:'i', into:'u', vol:.18, at:.7}),                              // yeeew
        ()=>{voice(180,.2,{from:'a', vol:.18, at:.7}); voice(150,.55,{to:120, from:'a', into:'i', vol:.18, at:.92, vib:3})}, // ra-diii
      ];
      pick(lines)();
    }
  },
  reindeer(){ for(let i=0;i<6;i++) noise(.05,{type:'lowpass', f:500, vol:.4, at:i*.11+(i%3===2?.05:0)}); noise(.25,{f:900, to:400, q:2, vol:.25, at:.75}); },
  gull(){ voice(700,.18,{to:520, from:'a', into:'ow', vol:.16, vib:40, vibRate:28}); voice(650,.15,{to:500, from:'a', into:'ow', vol:.13, at:.24, vib:40, vibRate:28}); },
  gumdrop(){ tone(380,.25,{to:120, vol:.16, filter:{f:900, to:300, q:6}}); voice(240,.15,{to:300, from:'i', vol:.1, at:.22}); },
  toy_mouse(){ for(let i=0;i<8;i++) noise(.02,{f:3000+i*250, q:4, vol:.3, at:i*.06}); tone(1800,.12,{to:2600, vol:.09, at:.5}); },
  chimney_cat(){ voice(420,.55,{to:560, from:'i', into:'ow', vol:.17, vib:6}); },
  gift_gnome(){ noise(.3,{f:1500, to:4000, q:2, vol:.12}); voice(330,.12,{to:400, from:'u', into:'a', vol:.14, at:.32}); },
  frost_fox(){ [1568,1865,2349].forEach((f,i)=>tone(f,.7,{vol:.08, at:i*.08, vib:8, vibRate:7})); voice(600,.25,{to:900, from:'i', vol:.12}); },
  ice_sprite(){ for(let i=0;i<6;i++) tone(2500+Math.random()*2200,.25,{type:'triangle', vol:.09, at:i*.06}); },
  owl(){ voice(330,.3,{to:310, from:'u', vol:.17, vib:3}); voice(310,.5,{to:280, from:'u', vol:.16, at:.4, vib:3}); },
  train_elf(){ [[587,740],[587,740]].forEach(([a,b],i)=>{tone(a,.45,{type:'triangle', vol:.07, at:i*.55}); tone(b,.45,{type:'triangle', vol:.06, at:i*.55})}); for(let i=0;i<6;i++) noise(.08,{f:500, q:1.2, vol:.1, at:1.15+i*.14}); },
  aurora_moth(){ tone(523,1.1,{to:784, vol:.09, attack:.6, vib:5}); tone(659,1.1,{to:988, vol:.08, attack:.6}); },
  wind_wisp(){ noise(1.1,{f:400, to:1400, q:1.2, vol:.45, attack:.4}); },
  nutcracker(){ for(let i=0;i<7;i++) noise(.05,{f:2200, q:.8, vol:.12+(i===6?.08:0), at:i*.055}); tone(160,.15,{to:110, vol:.18, at:.38}); },
  mirror_wolf(){ voice(300,1.2,{to:520, from:'u', into:'ow', vol:.16, vib:5, attack:.25}); },
  clockwork_bear(){ for(let i=0;i<3;i++) tone(300+i*40,.08,{type:'square', vol:.05, filter:{f:2000}, at:i*.12}); voice(85,.6,{to:70, from:'o', vol:.2, at:.35, vib:12, vibRate:18}); },
  window_ghost(){ voice(420,1.3,{to:310, from:'o', into:'u', vol:.13, vib:9, vibRate:4, attack:.4}); },
  gingerbread(why){ if(why==='spot') voice(600,.15,{to:800, from:'e', vol:.14}); else { noise(.1,{f:1800, q:1, vol:.14}); noise(.1,{f:1600, q:1, vol:.13, at:.14}); voice(500,.15,{from:'o', into:'u', vol:.12, at:.3}); } },
  // The finale's Snow Giant grunts as it throws; its little snowmen squeak when they land and when they catch Santa.
  snow_giant(){ voice(78,.5,{to:62, from:'o', into:'u', vol:.24, vib:6, attack:.04}); noise(.5,{f:500, to:2400, q:.8, vol:.16, at:.25}); },
  mini_snowman(why){ if(why==='land'){ noise(.12,{type:'lowpass', f:700, vol:.24}); voice(880,.1,{to:1100, from:'i', vol:.08, at:.08}); } else { voice(950,.09,{to:1250, from:'i', into:'e', vol:.13}); voice(1150,.12,{to:900, from:'e', vol:.12, at:.1}); } },
  winter_dragon(){ voice(70,1.1,{to:55, from:'a', into:'o', vol:.24, vib:14, vibRate:21, attack:.1}); noise(1.2,{type:'lowpass', f:500, to:1800, vol:.18, attack:.2, at:.35}); },
};

const voiceCooldown = {};
function creatureVoice(g, why='power'){
  if(!soundOn || typeof player==='undefined') return;
  const fn = creatureVoices[g.kind]; if(!fn) return;
  const hearing = 7*Math.sqrt(WORLD.scale), d = distance(g, player);
  if(why!=='spot' && d>hearing) return;
  const now = performance.now();
  if(why!=='spot' && now<(voiceCooldown[g.kind]||0)) return; // seven hares should not shout at once
  voiceCooldown[g.kind] = now+900;
  const a = iso(g.x,g.y), b = iso(player.x,player.y);
  soundGain = why==='spot' ? 1 : Math.max(.2, 1-d/hearing);
  soundPan = Math.max(-.8, Math.min(.8, (a.x-b.x)*playScale()/300));
  try{ fn(why); } finally { soundGain = 1; soundPan = 0; }
}

// Footsteps in the snow while Santa walks, and idle calls from creatures that have no power.
let stepClock = 0;
function updateSound(dt, moving){
  if(!soundOn || !audioCtx) return;
  if(moving){ stepClock -= dt; if(stepClock<=0){ sfx.step(); stepClock = .27; } } else stepClock = 0;
  for(const g of guards){
    if(creaturePowers[g.kind]?.every) continue;
    g.nextCall = (g.nextCall ?? 4+Math.random()*8) - dt;
    if(g.nextCall<=0){ g.nextCall = 7+Math.random()*8; creatureVoice(g,'idle'); }
  }
}

function setSound(on){
  soundOn = on;
  try{ localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); }catch{}
  if(audioOut) audioOut.gain.setTargetAtTime(on ? .9 : 0, audioCtx.currentTime, .02);
  if(on){ audioReady(); sfx.toggle(); }
  updateSoundButtons();
}
function updateSoundButtons(){
  const on = soundOn;
  for(const btn of document.querySelectorAll('[data-sound-toggle]')){
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? 'Sound on. Turn sound off' : 'Sound off. Turn sound on');
    btn.querySelector('.sound-icon').textContent = on ? '🔊' : '🔇';
    const label = btn.querySelector('.sound-label');
    if(label) label.textContent = on ? 'SOUND ON' : 'SOUND OFF';
  }
}
for(const btn of document.querySelectorAll('[data-sound-toggle]')) btn.addEventListener('click', ()=>setSound(!soundOn));
window.addEventListener('keydown', e=>{ if(e.key.toLowerCase()==='m' && !e.repeat && !e.target.closest?.('input, select, textarea')) setSound(!soundOn); });
// Browsers only allow audio after a gesture, so the context is made on the first tap or key.
for(const type of ['pointerdown','keydown']) window.addEventListener(type, ()=>audioReady(), {capture:true, passive:true});
updateSoundButtons();
