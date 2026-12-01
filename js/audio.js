// WebAudioで合成する効果音とBGM(外部ファイルなし)
const SND = {
  ctx:null, master:null, sfxGain:null, bgmGain:null, bgm:null, lastHit:0,
  ensure(){
    if (this.ctx) { if (this.ctx.state==="suspended") this.ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.connect(c.destination);
    const comp = c.createDynamicsCompressor(); comp.connect(this.master);
    this.sfxGain = c.createGain(); this.sfxGain.connect(comp);
    this.bgmGain = c.createGain(); this.bgmGain.connect(comp);
    // 簡易リバーブ
    const len = c.sampleRate*1.6, buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch=0; ch<2; ch++){ const d = buf.getChannelData(ch); for (let i=0;i<len;i++) d[i] = (Math.random()*2-1)*Math.pow(1-i/len, 3); }
    this.verb = c.createConvolver(); this.verb.buffer = buf; const vg = c.createGain(); vg.gain.value = 0.25; this.verb.connect(vg); vg.connect(comp);
    this.applyVolume();
    return true;
  },
  applyVolume(){ if (!this.ctx || !SAVE) return; const s = SAVE.settings; this.sfxGain.gain.value = (s.sfx ?? 0.7) * 0.6; this.bgmGain.gain.value = (s.bgm ?? 0.5) * 0.35; },
  tone({f=440, f2, type="sine", t=0, d=0.15, v=0.3, a=0.005, verb=0, dest}={}){
    const c = this.ctx; if (!c) return;
    const now = c.currentTime + t, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, now); if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20,f2), now+d);
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(v, now+a); g.gain.exponentialRampToValueAtTime(0.0001, now+d);
    o.connect(g); g.connect(dest || this.sfxGain); if (verb){ const s = c.createGain(); s.gain.value = verb; g.connect(s); s.connect(this.verb); }
    o.start(now); o.stop(now+d+0.05);
  },
  noise({t=0, d=0.15, v=0.3, f=1200, q=1, type="bandpass", f2}={}){
    const c = this.ctx; if (!c) return;
    const now = c.currentTime + t, len = Math.ceil(c.sampleRate*d), b = c.createBuffer(1, len, c.sampleRate), dd = b.getChannelData(0);
    for (let i=0;i<len;i++) dd[i] = Math.random()*2-1;
    const s = c.createBufferSource(); s.buffer = b;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, now); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, now+d); fl.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(v, now); g.gain.exponentialRampToValueAtTime(0.0001, now+d);
    s.connect(fl); fl.connect(g); g.connect(this.sfxGain); s.start(now);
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
      while (next < this.ctx.currentTime + 0.4){
        const t = next - this.ctx.currentTime;
        const bar = Math.floor(i/8)%4, chordRoot = prog[bar];
        if (i%8===0){ for (const k of [0,2,4]) this.tone({f:n(deg(chordRoot+k)-12), type:st.pad, t, d:step*8, v:0.05, a:0.3, verb:0.6, dest:this.bgmGain}); }
        if (st.bass && i%4===0) this.tone({f:n(deg(chordRoot)-24), type:"triangle", t, d:step*3.5, v:0.12, dest:this.bgmGain});
        const m = melody[i%32]; if (m!==null && i%2===0) this.tone({f:n(deg(m)), type:st.lead, t, d:step*1.8, v:st.lead==="square"?0.035:0.06, verb:0.4, dest:this.bgmGain});
        if (i%2===1 && st.bpm>=96) this.noise({t, d:0.04, v:0.025, f:8000, q:1, type:"highpass"});
        i++; next += step;
      }
    };
    b.timer = setInterval(sched, 120); sched();
  },
};
// 最初のユーザー操作で音を有効化
["pointerdown","keydown"].forEach(ev => window.addEventListener(ev, () => { if (SND.ensure() && SND.bgmKey && !SND.bgm){ const k = SND.bgmKey; SND.bgmKey = null; SND.startBgm(k); } }, {capture:true}));
