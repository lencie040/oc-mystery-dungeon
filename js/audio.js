// WebAudioで合成する効果音とBGM(外部ファイルなし)
const SND = {
  ctx:null, master:null, sfxGain:null, bgmGain:null, bgm:null, lastHit:0, lookahead:1.0,
  ensure(){
    if (this.ctx) { if (this.ctx.state==="suspended") this.ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    // "playback": バッファを大きめに取り、3D描画で重い時も音が途切れ(プチプチし)にくくする
    let c; try { c = new AC({latencyHint:"playback"}); } catch(e){ c = new AC(); }
    this.build(c);
    this.applyVolume();
    return true;
  },
  // 音の経路: 各音 → sfx/bgm → コンプ → 持ち上げ → リミッター → 出力(1.0を超えて割れないように)
  build(c){
    this.ctx = c;
    this.master = c.createGain(); this.master.connect(c.destination);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.25;
    const makeup = c.createGain(); makeup.gain.value = 2.0;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
    const out = c.createGain(); out.gain.value = 0.9;
    comp.connect(makeup); makeup.connect(lim); lim.connect(out); out.connect(this.master);
    this.sfxGain = c.createGain(); this.sfxGain.connect(comp);
    this.bgmGain = c.createGain(); this.bgmGain.connect(comp);
    // 簡易リバーブ(短めにして処理を軽く)
    const len = Math.floor(c.sampleRate*1.1), buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch=0; ch<2; ch++){ const d = buf.getChannelData(ch); for (let i=0;i<len;i++) d[i] = (Math.random()*2-1)*Math.pow(1-i/len, 3); }
    this.verb = c.createConvolver(); this.verb.buffer = buf; const vg = c.createGain(); vg.gain.value = 0.25; this.verb.connect(vg); vg.connect(comp);
  },
  muted:false,
  applyVolume(){
    if (!this.ctx) return;
    const s = SAVE?.settings || {};
    this.muted = !!s.mute;
    this.master.gain.value = this.muted ? 0 : 1;
    this.sfxGain.gain.value = (s.sfx ?? 0.8);
    this.bgmGain.gain.value = (s.bgm ?? 0.6) * 0.9;
  },
  // iPhone/iPad: 消音スイッチがONでも鳴るよう、無音の<audio>を再生してオーディオセッションを「再生」扱いにする
  unlockIOS(){
    if (this.htmlUnlocked) return; this.htmlUnlocked = true;
    try {
      const a = document.createElement("audio");
      a.setAttribute("x-webkit-airplay","deny"); a.preload = "auto"; a.loop = true; a.volume = 0.01;
      a.src = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQQAAAAAAAAA";
      a.play().catch(()=>{});
      this.htmlAudio = a;
    } catch(e){}
    // 1サンプルの無音バッファでWebAudioも起こす
    try { const c = this.ctx, b = c.createBuffer(1,1,22050), src = c.createBufferSource(); src.buffer = b; src.connect(c.destination); src.start(0); } catch(e){}
  },
  toggleMute(){ if (!SAVE) return; SAVE.settings.mute = !SAVE.settings.mute; writeSave(); this.ensure(); this.applyVolume(); updateSoundBtn(); if (!this.muted) this.play("select"); },
  tone({f=440, f2, type="sine", t=0, d=0.15, v=0.3, a=0.005, verb=0, dest}={}){
    const c = this.ctx; if (!c) return;
    const now = Math.max(c.currentTime + t, c.currentTime + 0.005), o = c.createOscillator(), g = c.createGain();
    a = Math.max(a, 0.006); d = Math.max(d, a + 0.02);
    o.type = type; o.frequency.setValueAtTime(f, now); if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20,f2), now+d);
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(v, now+a); g.gain.exponentialRampToValueAtTime(0.0001, now+d);
    o.connect(g); g.connect(dest || this.sfxGain); if (verb){ const s = c.createGain(); s.gain.value = verb; g.connect(s); s.connect(this.verb); }
    o.start(now); o.stop(now+d+0.05);
  },
  noise({t=0, d=0.15, v=0.3, f=1200, q=1, type="bandpass", f2, dest}={}){
    const c = this.ctx; if (!c) return;
    const now = Math.max(c.currentTime + t, c.currentTime + 0.005), len = Math.ceil(c.sampleRate*(d+0.02)), b = c.createBuffer(1, len, c.sampleRate), dd = b.getChannelData(0);
    for (let i=0;i<len;i++) dd[i] = Math.random()*2-1;
    const s = c.createBufferSource(); s.buffer = b;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, now); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, now+d); fl.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(v, now+0.004); g.gain.exponentialRampToValueAtTime(0.0001, now+d);
    s.connect(fl); fl.connect(g); g.connect(dest || this.sfxGain); s.start(now); s.stop(now+d+0.02);
  },
  play(name, opt={}){
    if (!this.ensure()) return;
    const n = (m) => 440*Math.pow(2,(m-69)/12);
    switch (name){
      case "step": this.noise({d:0.05, v:0.05, f:900, q:2}); break;
      case "hit": { const now = performance.now(); if (now-this.lastHit<40) return; this.lastHit = now; this.noise({d:0.12, v:0.35, f:2200, f2:400, q:0.8}); this.tone({f:180, f2:60, type:"square", d:0.12, v:0.15}); break; }
      case "crit": this.noise({d:0.2, v:0.45, f:4000, f2:300}); this.tone({f:900, f2:200, type:"sawtooth", d:0.2, v:0.15}); break;
      case "super": this.tone({f:n(84), type:"triangle", d:0.12, v:0.18}); this.tone({f:n(91), type:"triangle", t:0.06, d:0.16, v:0.18}); break;
      case "miss": this.noise({d:0.18, v:0.15, f:600, f2:3000, q:3}); break;
      case "move": { const f = opt.f || 600; this.tone({f, f2:f*2, type:"triangle", d:0.14, v:0.12}); this.noise({d:0.16, v:0.1, f:f*3, f2:f, q:2}); break; }
      case "buff": [72,76,79].forEach((m,i)=>this.tone({f:n(m), type:"sine", t:i*0.05, d:0.18, v:0.15, verb:0.5})); break;
      case "debuff": [76,72,67].forEach((m,i)=>this.tone({f:n(m), type:"square", t:i*0.05, d:0.14, v:0.07})); break;
      case "heal": [67,72,76,84].forEach((m,i)=>this.tone({f:n(m), type:"sine", t:i*0.06, d:0.3, v:0.13, verb:0.6})); break;
      case "pickup": this.tone({f:n(81), type:"square", d:0.06, v:0.08}); this.tone({f:n(88), type:"square", t:0.06, d:0.1, v:0.08}); break;
      case "levelup": [72,76,79,84,79,84].forEach((m,i)=>this.tone({f:n(m), type:i<4?"square":"triangle", t:i*0.09, d:i===5?0.5:0.12, v:0.1, verb:0.4})); break;
      case "stairs": [79,74,71,67,62].forEach((m,i)=>this.tone({f:n(m), type:"triangle", t:i*0.07, d:0.25, v:0.14, verb:0.6})); break;
      case "faint": this.tone({f:400, f2:60, type:"sawtooth", d:0.6, v:0.12}); break;
      case "enemyDown": this.tone({f:300, f2:900, type:"square", d:0.12, v:0.08}); this.noise({d:0.25, v:0.15, f:3000, f2:800}); break;
      case "alarm": for (let i=0;i<4;i++){ this.tone({f:880, type:"square", t:i*0.18, d:0.09, v:0.1}); this.tone({f:660, type:"square", t:i*0.18+0.09, d:0.09, v:0.1}); } break;
      case "trap": this.tone({f:200, f2:900, type:"sawtooth", d:0.2, v:0.12}); this.tone({f:900, f2:150, type:"sawtooth", t:0.2, d:0.25, v:0.12}); break;
      case "recruit": [67,71,74,79,83,86].forEach((m,i)=>this.tone({f:n(m), type:"sine", t:i*0.07, d:0.35, v:0.12, verb:0.7})); break;
      case "select": this.tone({f:n(84), type:"square", d:0.04, v:0.05}); break;
      case "open": this.tone({f:n(76), type:"triangle", d:0.06, v:0.08}); this.tone({f:n(83), type:"triangle", t:0.04, d:0.08, v:0.08}); break;
      case "clear": [60,64,67,72,67,72,76,79,84].forEach((m,i)=>this.tone({f:n(m), type:"triangle", t:i*0.12, d:0.4, v:0.12, verb:0.5})); break;
      case "gameover": [67,63,60,55].forEach((m,i)=>this.tone({f:n(m), type:"sine", t:i*0.35, d:0.6, v:0.14, verb:0.7})); break;
      case "warp": this.tone({f:200, f2:1600, type:"sine", d:0.35, v:0.12, verb:0.6}); break;
      case "charge": this.tone({f:120, f2:600, type:"sawtooth", d:0.6, v:0.12}); this.tone({f:240, f2:1200, type:"square", d:0.6, v:0.05}); break;
      case "phase": this.noise({d:0.6, v:0.4, f:300, f2:2000, type:"lowpass"}); [48,51,55,58].forEach((m,i)=>this.tone({f:n(m), type:"sawtooth", t:i*0.08, d:0.5, v:0.08, verb:0.5})); break;
      case "bossIntro": this.tone({f:55, f2:40, type:"sawtooth", d:1.4, v:0.2}); [45,52,57,60,64].forEach((m,i)=>this.tone({f:n(m), type:"square", t:0.2+i*0.12, d:0.8, v:0.06, verb:0.7})); this.noise({t:0, d:1.2, v:0.25, f:200, f2:3000, type:"bandpass"}); break;
      case "bossDown": this.noise({d:1.0, v:0.5, f:1500, f2:80, type:"lowpass"}); [60,64,67,72,76,79,84].forEach((m,i)=>this.tone({f:n(m), type:"triangle", t:0.5+i*0.09, d:0.6, v:0.12, verb:0.6})); break;
      case "explode": this.noise({d:0.5, v:0.5, f:800, f2:60, type:"lowpass"}); this.tone({f:90, f2:30, type:"sine", d:0.5, v:0.4}); break;
    }
  },
  // ---- BGM: テーマごとの音階・テンポで自動生成する短いループ ----
  BGM_STYLES: {
    title:  {root:60, scale:[0,2,4,7,9], bpm:84, pad:"sine", lead:"triangle", bass:true},
    town:   {root:62, scale:[0,2,4,7,9], bpm:96, pad:"sine", lead:"triangle", bass:true},
    beach:  {root:64, scale:[0,2,4,7,9], bpm:100, pad:"sine", lead:"triangle", bass:true},
    forest: {root:62, scale:[0,2,3,7,9], bpm:88, pad:"sine", lead:"sine", bass:true},
    hill:   {root:65, scale:[0,2,4,5,7,9], bpm:120, pad:"triangle", lead:"square", bass:true},
    ruins:  {root:57, scale:[0,1,5,7,8], bpm:76, pad:"sine", lead:"triangle", bass:true},
    kitchen:{root:67, scale:[0,2,4,5,7,9,11], bpm:128, pad:"triangle", lead:"square", bass:true},
    trench: {root:50, scale:[0,3,5,7,10], bpm:64, pad:"sine", lead:"sine", bass:true},
    sanctum:{root:69, scale:[0,2,4,7,11], bpm:80, pad:"sine", lead:"sine", bass:false},
    void:   {root:48, scale:[0,1,6,7,10], bpm:70, pad:"sawtooth", lead:"sine", bass:true},
    boss:   {root:45, scale:[0,1,3,5,7,8,10], bpm:150, pad:"sawtooth", lead:"square", bass:true},
    end:    {root:52, scale:[0,1,3,7,8], bpm:92, pad:"sawtooth", lead:"square", bass:true},
  },
  startBgm(key){
    if (this.bgmKey===key) return;
    this.bgmKey = key;
    if (this.bgm){ clearInterval(this.bgm.timer); this.bgm = null; }
    if (!this.ctx) return; // 初回操作後に再呼び出しされる
    const st = this.BGM_STYLES[key] || this.BGM_STYLES.title;
    const rnd = seededRand(hashStr(key));
    const n = (m) => 440*Math.pow(2,(m-69)/12);
    const deg = (d) => st.root + st.scale[((d%st.scale.length)+st.scale.length)%st.scale.length] + 12*Math.floor(d/st.scale.length);
    const prog = [0, 3, 4, 2].map(x => Math.floor(rnd()*st.scale.length) === 0 ? x : x); // 4小節の和声進行(度数)
    const melody = []; let cur = 7;
    for (let i=0;i<32;i++){ cur = clamp(cur + Math.floor(rnd()*5)-2, 3, 12); melody.push(rnd()<0.28 ? null : cur); }
    const step = 60/st.bpm/2; // 8分音符
    let i = 0, next = this.ctx.currentTime + 0.1;
    const b = this.bgm = {timer:null};
    const sched = () => {
      // 描画が重くてタイマーが遅れた時は、過ぎた拍を鳴らさず飛ばす(途中から急に鳴るとプチッとなる)
      while (next < this.ctx.currentTime + 0.02){ i++; next += step; }
      while (next < this.ctx.currentTime + this.lookahead){
        const t = next - this.ctx.currentTime;
        const bar = Math.floor(i/8)%4, chordRoot = prog[bar];
        if (i%8===0){ for (const k of [0,2,4]) this.tone({f:n(deg(chordRoot+k)-12), type:st.pad, t, d:step*8, v:0.05, a:0.3, verb:0.6, dest:this.bgmGain}); }
        if (st.bass && i%4===0) this.tone({f:n(deg(chordRoot)-24), type:"triangle", t, d:step*3.5, v:0.12, dest:this.bgmGain});
        const m = melody[i%32]; if (m!==null && i%2===0) this.tone({f:n(deg(m)), type:st.lead, t, d:step*1.8, v:st.lead==="square"?0.035:0.06, verb:0.4, dest:this.bgmGain});
        if (i%2===1 && st.bpm>=96) this.noise({t, d:0.07, v:0.018, f:6500, q:0.7, type:"bandpass", dest:this.bgmGain});
        i++; next += step;
      }
    };
    b.timer = setInterval(sched, 100); sched();
  },
};
// 最初のユーザー操作で音を有効化(iOSはtouchendでないと解除できない場合がある)
function audioUnlock(){
  if (!SND.ensure()) return;
  SND.unlockIOS();
  if (SND.ctx.state !== "running") SND.ctx.resume().then(updateSoundBtn);
  if (SND.bgmKey && !SND.bgm){ const k = SND.bgmKey; SND.bgmKey = null; SND.startBgm(k); }
  updateSoundBtn();
}
["pointerdown","touchend","keydown","click"].forEach(ev => window.addEventListener(ev, audioUnlock, {capture:true}));
// 別のタブに切り替えたら音を止め、戻ったら再開
document.addEventListener("visibilitychange", () => { if (!SND.ctx) return; if (document.hidden){ SND.ctx.suspend(); SND.htmlAudio?.pause(); } else { SND.ctx.resume(); SND.htmlAudio?.play().catch(()=>{}); } });
function updateSoundBtn(){
  const b = document.getElementById("snd-btn"); if (!b) return;
  const on = SND.ctx && SND.ctx.state==="running" && !SND.muted;
  b.textContent = SND.muted ? "🔇" : on ? "🔊" : "🔈";
  b.title = SND.muted ? "音を出す" : on ? "ミュート" : "タップで音が出ます";
  b.classList.toggle("off", !on);
}
