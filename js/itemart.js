// ===== 道具アイコン(Canvasで手描き) =====
// 3Dの床・投げた時・2Dマップ・メニューすべてで同じ絵を使う。

const ITEM_ART = {
  apple:     {shape:"apple", c:"#e8343c"},
  bigapple:  {shape:"apple", c:"#e8343c", big:true},
  hugeapple: {shape:"apple", c:"#f2c230", big:true, shine:true},
  orange:    {shape:"berry", c:"#3f7fe8", calyx:"#3a9a3a"},
  sitrus:    {shape:"berry", c:"#f0c838", calyx:"#4f9a2a", dots:true, big:true},
  lum:       {shape:"berry", c:"#5cc850", calyx:"#2e7a2e", stripes:true},
  pecha:     {shape:"heart", c:"#f489b4", calyx:"#3a9a3a"},
  leppa:     {shape:"berry", c:"#e04040", calyx:"#3a8a3a", oval:true},
  elixir:    {shape:"bottle", c:"#c070f0"},
  revive:    {shape:"seed", c:"#8ad050", glyph:"sprout", glow:"#fff6a0"},
  blast:     {shape:"seed", c:"#f06a28", glyph:"burst"},
  sleepseed: {shape:"seed", c:"#5a78d8", glyph:"z"},
  warpseed:  {shape:"seed", c:"#38b8b0", glyph:"spiral"},
  quickseed: {shape:"seed", c:"#f0d038", glyph:"bolt"},
  slowseed:  {shape:"seed", c:"#9a8a70", glyph:"shell"},
  blindseed: {shape:"seed", c:"#4a3c5a", glyph:"eyex"},
  powerseed: {shape:"seed", c:"#d0304a", glyph:"star"},
  escape:    {shape:"orb", c:"#8a5ae0", glyph:"up"},
  warporb:   {shape:"orb", c:"#c050d0", glyph:"spiral"},
  stiffen:   {shape:"orb", c:"#60c8e8", glyph:"flake"},
  thunder:   {shape:"orb", c:"#2a3a80", glyph:"bolt"},
  sleeporb:  {shape:"orb", c:"#3a58b8", glyph:"moon"},
  slowerorb: {shape:"orb", c:"#9a7a50", glyph:"shell"},
  mapper:    {shape:"orb", c:"#3aa060", glyph:"map"},
  trapsee:   {shape:"orb", c:"#e08a30", glyph:"eye"},
  healorb:   {shape:"orb", c:"#40c878", glyph:"cross"},
  stone:     {shape:"stone", c:"#9a948c"},
  spike:     {shape:"spike", c:"#a8b0bc"},
  gold:      {shape:"gold", c:"#f2c230"},
};
// 未識別の見た目(名前の色に合わせる)
const UNIDENT_SEED_COLOR = {あかい種:"#e04848",あおい種:"#4878e0",きいろの種:"#e8c838",みどりの種:"#58b848",しろい種:"#eeeee6",くろい種:"#3a3440",むらさきの種:"#9050c0",ちゃいろの種:"#a06838",ももいろの種:"#f08ab0",はいいろの種:"#9a9aa0"};
const UNIDENT_ORB_COLOR = {ルビーの玉:"#d81f3c",サファイアの玉:"#2a5ad8",トパーズの玉:"#f0a830",エメラルドの玉:"#20b070",パールの玉:"#efe8dc",オニキスの玉:"#2c2a34",アメジストの玉:"#9a50d0",ガーネットの玉:"#8a1a2a",オパールの玉:"#bcd8f0",ジェードの玉:"#50a878"};

const ItemArt = {
  canvases:{}, urls:{},
  // 表示に使うキー(未識別なら仮の名前で決まる)
  key(id, forceKnown){
    if (id==="gold") return "gold";
    if (!forceKnown && typeof RUN!=="undefined" && RUN && RUN.unidentNames && !isIdentified(id)) return "u:" + (RUN.unidentNames[id] || ITEMS[id].cat);
    return id;
  },
  spec(key){
    if (!key.startsWith("u:")) return ITEM_ART[key] || {shape:"stone", c:"#999"};
    const n = key.slice(2);
    if (UNIDENT_ORB_COLOR[n] || n==="orb") return {shape:"orb", c:UNIDENT_ORB_COLOR[n]||"#888", glyph:"q", gem:true};
    return {shape:"seed", c:UNIDENT_SEED_COLOR[n]||"#a08860", glyph:"q"};
  },
  canvas(key, size=128){
    const ck = key+"@"+size;
    if (this.canvases[ck]) return this.canvases[ck];
    const c = document.createElement("canvas"); c.width = c.height = size;
    const g = c.getContext("2d"); g.scale(size/128, size/128);
    g.lineJoin = "round"; g.lineCap = "round";
    try { this.draw(g, this.spec(key)); } catch(e){ console.warn(e); }
    return this.canvases[ck] = c;
  },
  url(key){ return this.urls[key] || (this.urls[key] = this.canvas(key, 96).toDataURL()); },
  img(id, forceKnown, cls="iicon"){ return `<img class="${cls}" src="${this.url(this.key(id, forceKnown))}" alt="" draggable="false">`; },

  // ---------- 描画 ----------
  draw(g, s){
    const f = this["d_"+s.shape]; f.call(this, g, s);
  },
  rgb(h){ h = h.replace("#",""); if (h.length===3) h = h.split("").map(x=>x+x).join(""); const n = parseInt(h,16); return [n>>16&255, n>>8&255, n&255]; },
  mix(a, b, t){ const A = this.rgb(a), B = this.rgb(b); return `rgb(${A.map((v,i)=>Math.round(v+(B[i]-v)*t)).join(",")})`; },
  lt(c, t){ return this.mix(c, "#ffffff", t); },
  dk(c, t){ return this.mix(c, "#000000", t); },
  OUT: "#231a26",
  outline(g, w=5){ g.lineWidth = w; g.strokeStyle = this.OUT; g.stroke(); },
  // 左上から光が当たった球面グラデーション
  ball(g, cx, cy, r, c){
    const gr = g.createRadialGradient(cx-r*0.35, cy-r*0.4, r*0.05, cx, cy, r*1.05);
    gr.addColorStop(0, this.lt(c, 0.55)); gr.addColorStop(0.35, c); gr.addColorStop(1, this.dk(c, 0.42));
    return gr;
  },
  shine(g, x, y, rx, ry, a=0.85, rot=-0.6){
    g.save(); g.translate(x,y); g.rotate(rot); g.fillStyle = `rgba(255,255,255,${a})`;
    g.beginPath(); g.ellipse(0,0,rx,ry,0,0,Math.PI*2); g.fill(); g.restore();
  },
  sparkle(g, x, y, r, c="#fff"){
    g.save(); g.fillStyle = c; g.beginPath();
    g.moveTo(x, y-r); g.quadraticCurveTo(x, y, x+r, y); g.quadraticCurveTo(x, y, x, y+r); g.quadraticCurveTo(x, y, x-r, y); g.quadraticCurveTo(x, y, x, y-r);
    g.fill(); g.restore();
  },
  leaf(g, x, y, len, ang, c="#4caf3a"){
    g.save(); g.translate(x,y); g.rotate(ang);
    g.beginPath(); g.moveTo(0,0); g.quadraticCurveTo(len*0.5, -len*0.42, len, 0); g.quadraticCurveTo(len*0.5, len*0.42, 0, 0); g.closePath();
    const gr = g.createLinearGradient(0,-len*0.4,0,len*0.4); gr.addColorStop(0, this.lt(c,0.3)); gr.addColorStop(1, this.dk(c,0.25));
    g.fillStyle = gr; g.fill(); this.outline(g, 4);
    g.beginPath(); g.moveTo(len*0.12,0); g.lineTo(len*0.8,0); g.lineWidth = 2; g.strokeStyle = this.dk(c,0.4); g.stroke();
    g.restore();
  },

  d_apple(g, s){
    const sc = s.big ? 1.1 : 0.94, cx = 64, cy = 72;
    g.save(); g.translate(cx, cy); g.scale(sc, sc);
    // 本体(上がくぼんだ形)
    g.beginPath();
    g.moveTo(0, -30);
    g.bezierCurveTo(16, -44, 46, -36, 44, -6);
    g.bezierCurveTo(43, 22, 24, 42, 10, 38);
    g.bezierCurveTo(4, 36, -4, 36, -10, 38);
    g.bezierCurveTo(-24, 42, -43, 22, -44, -6);
    g.bezierCurveTo(-46, -36, -16, -44, 0, -30);
    g.closePath();
    g.fillStyle = this.ball(g, 0, 0, 46, s.c); g.fill(); this.outline(g, 5.5/sc);
    // くぼみの影
    g.beginPath(); g.ellipse(0, -28, 9, 4, 0, 0, Math.PI*2); g.fillStyle = "rgba(0,0,0,.22)"; g.fill();
    this.shine(g, -22, -14, 9, 15, 0.75, 0.4);
    this.shine(g, -13, 6, 3, 5, 0.5, 0.4);
    // 軸と葉
    g.beginPath(); g.moveTo(0, -28); g.quadraticCurveTo(2, -42, 8, -50); g.lineWidth = 9; g.strokeStyle = this.OUT; g.stroke();
    g.lineWidth = 4.5; g.strokeStyle = "#7a4a22"; g.stroke();
    this.leaf(g, 5, -42, 30, -0.45);
    if (s.big) this.leaf(g, 0, -40, 22, -2.6, "#62b84a");
    g.restore();
    if (s.shine){ this.sparkle(g, 102, 30, 12); this.sparkle(g, 24, 100, 8); this.sparkle(g, 108, 96, 6, "#fff6b0"); }
  },

  d_berry(g, s){
    const r = s.big ? 40 : 34, cx = 64, cy = 70;
    g.beginPath();
    if (s.oval) g.ellipse(cx, cy, r*0.86, r*1.06, 0, 0, Math.PI*2); else g.ellipse(cx, cy, r, r*0.94, 0, 0, Math.PI*2);
    g.fillStyle = this.ball(g, cx, cy, r, s.c); g.fill(); this.outline(g);
    g.save(); g.clip();
    if (s.stripes){ g.strokeStyle = this.dk(s.c, 0.25); g.lineWidth = 4; for (const k of [-0.5, 0, 0.5]){ g.beginPath(); g.ellipse(cx, cy, r*Math.abs(k)*1.3+2, r, 0, 0, Math.PI*2); g.stroke(); } }
    if (s.dots){ g.fillStyle = this.dk(s.c, 0.18); for (let i=0;i<14;i++){ const a = i*2.39, d = r*0.25 + (i%4)*r*0.17; g.beginPath(); g.arc(cx+Math.cos(a)*d, cy+Math.sin(a)*d, 2.2, 0, Math.PI*2); g.fill(); } }
    g.restore();
    this.shine(g, cx-r*0.4, cy-r*0.35, r*0.2, r*0.32, 0.8, 0.7);
    this.calyx(g, cx, cy - r*(s.oval?1.02:0.9), s.calyx);
  },
  calyx(g, x, y, c){
    g.save(); g.translate(x, y);
    g.beginPath();
    for (let i=0;i<5;i++){ const a = -Math.PI/2 + i*Math.PI*2/5, a2 = a + Math.PI/5; g.lineTo(Math.cos(a)*16, Math.sin(a)*9); g.lineTo(Math.cos(a2)*6, Math.sin(a2)*4); }
    g.closePath(); g.fillStyle = c; g.fill(); this.outline(g, 3.5);
    g.beginPath(); g.moveTo(0,-2); g.quadraticCurveTo(3,-14, 10,-20); g.lineWidth = 7; g.strokeStyle = this.OUT; g.stroke(); g.lineWidth = 3.5; g.strokeStyle = this.dk(c,0.15); g.stroke();
    g.restore();
  },

  d_heart(g, s){
    const cx = 64, cy = 70;
    g.beginPath();
    g.moveTo(cx, cy+38);
    g.bezierCurveTo(cx-52, cy+6, cx-40, cy-40, cx, cy-22);
    g.bezierCurveTo(cx+40, cy-40, cx+52, cy+6, cx, cy+38);
    g.closePath();
    g.fillStyle = this.ball(g, cx, cy, 42, s.c); g.fill(); this.outline(g);
    this.shine(g, cx-20, cy-12, 7, 12, 0.8, 0.6);
    this.calyx(g, cx, cy-24, s.calyx);
  },

  d_bottle(g, s){
    const cx = 64;
    g.beginPath();
    g.moveTo(cx-10, 26); g.lineTo(cx-10, 48);
    g.bezierCurveTo(cx-40, 56, cx-42, 108, cx-22, 112);
    g.lineTo(cx+22, 112);
    g.bezierCurveTo(cx+42, 108, cx+40, 56, cx+10, 48);
    g.lineTo(cx+10, 26); g.closePath();
    g.fillStyle = "rgba(220,235,255,.55)"; g.fill();
    // 中身
    g.save(); g.clip();
    const lg = g.createLinearGradient(0, 64, 0, 112); lg.addColorStop(0, this.lt(s.c,0.25)); lg.addColorStop(1, this.dk(s.c,0.35));
    g.fillStyle = lg; g.beginPath(); g.moveTo(0, 68); g.quadraticCurveTo(cx, 60, 128, 68); g.lineTo(128,128); g.lineTo(0,128); g.fill();
    g.fillStyle = "rgba(255,255,255,.55)"; for (const [x,y,r] of [[cx-8,92,4],[cx+10,82,3],[cx+2,102,2.5]]){ g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fill(); }
    g.restore();
    g.beginPath();
    g.moveTo(cx-10, 26); g.lineTo(cx-10, 48); g.bezierCurveTo(cx-40, 56, cx-42, 108, cx-22, 112); g.lineTo(cx+22, 112); g.bezierCurveTo(cx+42, 108, cx+40, 56, cx+10, 48); g.lineTo(cx+10, 26);
    this.outline(g, 5);
    this.shine(g, cx-20, 76, 4, 14, 0.75, 0.25);
    // コルク
    g.beginPath(); g.roundRect ? g.roundRect(cx-13, 14, 26, 16, 4) : g.rect(cx-13, 14, 26, 16);
    g.fillStyle = "#b07a48"; g.fill(); this.outline(g, 4);
    this.sparkle(g, 100, 40, 9);
  },

  // ---------- タネ ----------
  d_seed(g, s){
    const cx = 64;
    if (s.glow){ const gr = g.createRadialGradient(cx, 70, 10, cx, 70, 60); gr.addColorStop(0, "rgba(255,250,180,.7)"); gr.addColorStop(1, "rgba(255,250,180,0)"); g.fillStyle = gr; g.fillRect(0,0,128,128); }
    g.beginPath();
    g.moveTo(cx, 16);
    g.bezierCurveTo(cx+24, 36, cx+40, 62, cx+38, 82);
    g.bezierCurveTo(cx+36, 104, cx+18, 114, cx, 114);
    g.bezierCurveTo(cx-18, 114, cx-36, 104, cx-38, 82);
    g.bezierCurveTo(cx-40, 62, cx-24, 36, cx, 16);
    g.closePath();
    g.fillStyle = this.ball(g, cx, 76, 42, s.c); g.fill(); this.outline(g, 5.5);
    // 種の筋
    g.beginPath(); g.moveTo(cx, 22); g.quadraticCurveTo(cx+8, 64, cx+2, 108); g.lineWidth = 2.5; g.strokeStyle = this.dk(s.c, 0.25); g.stroke();
    this.shine(g, cx-17, 58, 6, 15, 0.7, 0.35);
    this.glyph(g, s.glyph, cx+2, 80, 22, s.c);
  },

  // ---------- 玉 ----------
  d_orb(g, s){
    const cx = 64, cy = 64, r = 46;
    // 外側のにじみ
    const halo = g.createRadialGradient(cx, cy, r*0.8, cx, cy, r*1.3); halo.addColorStop(0, this.mix(s.c,"#ffffff",0.3).replace("rgb","rgba").replace(")",",.45)")); halo.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = halo; g.beginPath(); g.arc(cx, cy, r*1.3, 0, Math.PI*2); g.fill();
    // ガラス球
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI*2);
    const gr = g.createRadialGradient(cx+r*0.15, cy+r*0.25, r*0.1, cx, cy, r);
    gr.addColorStop(0, this.lt(s.c, 0.55)); gr.addColorStop(0.55, s.c); gr.addColorStop(0.9, this.dk(s.c, 0.45)); gr.addColorStop(1, this.dk(s.c, 0.6));
    g.fillStyle = gr; g.fill();
    if (s.gem){ // 宝石らしいカット面
      g.save(); g.clip(); g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 2;
      for (let i=0;i<8;i++){ const a = i*Math.PI/4; g.beginPath(); g.moveTo(cx+Math.cos(a)*r*0.45, cy+Math.sin(a)*r*0.45); g.lineTo(cx+Math.cos(a)*r, cy+Math.sin(a)*r); g.stroke(); }
      g.beginPath(); for (let i=0;i<8;i++){ const a = i*Math.PI/4; g.lineTo(cx+Math.cos(a)*r*0.45, cy+Math.sin(a)*r*0.45); } g.closePath(); g.stroke(); g.restore();
    }
    // 下側の反射光
    g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI*2); g.clip();
    g.fillStyle = "rgba(255,255,255,.16)"; g.beginPath(); g.ellipse(cx+6, cy+r*0.78, r*0.7, r*0.3, 0, 0, Math.PI*2); g.fill(); g.restore();
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI*2); this.outline(g, 5.5);
    this.glyph(g, s.glyph, cx, cy+2, 24, s.c, true);
    this.shine(g, cx-20, cy-22, 15, 8, 0.85, -0.7);
    this.shine(g, cx+22, cy+26, 4, 2.5, 0.5, -0.7);
  },

  // 模様(タネ・玉の中に描く)
  glyph(g, name, x, y, r, base, glow){
    if (!name) return;
    g.save(); g.translate(x, y);
    const light = this.rgb(base).reduce((a,b)=>a+b,0) > 560;
    const ink = light ? "rgba(40,30,50,.85)" : "#ffffff";
    if (glow && !light){ g.shadowColor = this.lt(base, 0.6); g.shadowBlur = 12; }
    g.fillStyle = ink; g.strokeStyle = ink; g.lineWidth = r*0.24;
    const P = (pts) => { g.beginPath(); pts.forEach(([a,b],i)=> i?g.lineTo(a*r,b*r):g.moveTo(a*r,b*r)); };
    switch (name){
      case "q": g.font = `900 ${r*1.9}px "M PLUS Rounded 1c",sans-serif`; g.textAlign="center"; g.textBaseline="middle"; g.globalAlpha = 0.85; g.fillText("?", 0, r*0.1); break;
      case "sprout":
        g.lineWidth = r*0.2; g.beginPath(); g.moveTo(0, r*0.8); g.lineTo(0, -r*0.2); g.stroke();
        g.shadowBlur = 0; this.leaf(g, 0, -r*0.1, r*1.1, -0.6, "#3a9a3a"); this.leaf(g, 0, 0, r*0.9, -2.6, "#4caf3a"); break;
      case "burst":
        g.beginPath(); for (let i=0;i<16;i++){ const a = i*Math.PI/8, d = i%2 ? r*0.45 : r; g.lineTo(Math.cos(a)*d, Math.sin(a)*d); } g.closePath(); g.fillStyle = "#fff4b0"; g.fill();
        g.beginPath(); g.arc(0,0,r*0.3,0,Math.PI*2); g.fillStyle = "#ffffff"; g.fill(); break;
      case "z": g.font = `900 ${r*1.35}px sans-serif`; g.textAlign="center"; g.textBaseline="middle"; g.fillText("Z", -r*0.15, r*0.15); g.font = `900 ${r*0.8}px sans-serif`; g.fillText("z", r*0.65, -r*0.55); break;
      case "spiral":
        g.beginPath(); for (let t=0;t<=1;t+=0.02){ const a = t*Math.PI*4.2, d = r*0.05 + t*r*0.95; g.lineTo(Math.cos(a)*d, Math.sin(a)*d); } g.lineWidth = r*0.2; g.stroke(); break;
      case "bolt": P([[0.25,-1],[-0.45,0.12],[0,0.12],[-0.25,1],[0.5,-0.22],[0.05,-0.22]]); g.closePath(); g.fillStyle = light ? ink : "#ffe24a"; g.fill(); g.lineWidth = r*0.1; g.strokeStyle = "rgba(0,0,0,.45)"; g.stroke(); break;
      case "shell":
        g.beginPath(); for (let t=0;t<=1;t+=0.02){ const a = -t*Math.PI*3.4, d = r*0.9 - t*r*0.8; g.lineTo(Math.cos(a)*d, Math.sin(a)*d*0.9); } g.lineWidth = r*0.18; g.stroke(); break;
      case "eye": case "eyex":
        g.beginPath(); g.moveTo(-r, 0); g.quadraticCurveTo(0, -r*0.95, r, 0); g.quadraticCurveTo(0, r*0.95, -r, 0); g.closePath(); g.lineWidth = r*0.16; g.stroke();
        g.beginPath(); g.arc(0, 0, r*0.32, 0, Math.PI*2); g.fill();
        if (name==="eyex"){ g.strokeStyle = "#ff5a5a"; g.lineWidth = r*0.2; P([[-0.9,-0.8],[0.9,0.8]]); g.stroke(); } break;
      case "star":
        g.beginPath(); for (let i=0;i<10;i++){ const a = -Math.PI/2 + i*Math.PI/5, d = i%2 ? r*0.45 : r; g.lineTo(Math.cos(a)*d, Math.sin(a)*d); } g.closePath(); g.fill(); break;
      case "up": P([[0,-0.95],[0.85,0.05],[0.32,0.05],[0.32,0.85],[-0.32,0.85],[-0.32,0.05],[-0.85,0.05]]); g.closePath(); g.fill(); break;
      case "flake":
        g.lineWidth = r*0.14;
        for (let i=0;i<6;i++){ g.save(); g.rotate(i*Math.PI/3); P([[0,0],[0,-1]]); g.stroke(); P([[-0.3,-0.75],[0,-0.5],[0.3,-0.75]]); g.stroke(); g.restore(); } break;
      case "moon":
        { const m = document.createElement("canvas"), S = Math.ceil(r*2.4); m.width = m.height = S; const h = m.getContext("2d");
          h.fillStyle = "#fff6c0"; h.beginPath(); h.arc(S/2, S/2, r*0.85, 0, Math.PI*2); h.fill();
          h.globalCompositeOperation = "destination-out"; h.beginPath(); h.arc(S/2+r*0.42, S/2-r*0.3, r*0.72, 0, Math.PI*2); h.fill();
          g.drawImage(m, -S/2, -S/2); } break;
      case "map":
        g.lineWidth = r*0.12; g.beginPath(); g.rect(-r*0.85, -r*0.7, r*1.7, r*1.4); g.stroke();
        P([[-0.85,-0.1],[0.85,-0.1]]); g.stroke(); P([[-0.2,-0.7],[-0.2,0.7]]); g.stroke(); P([[0.35,-0.1],[0.35,0.7]]); g.stroke();
        g.beginPath(); g.arc(r*0.6, -r*0.42, r*0.14, 0, Math.PI*2); g.fillStyle = "#ffe24a"; g.fill(); break;
      case "cross": P([[-0.3,-0.9],[0.3,-0.9],[0.3,-0.3],[0.9,-0.3],[0.9,0.3],[0.3,0.3],[0.3,0.9],[-0.3,0.9],[-0.3,0.3],[-0.9,0.3],[-0.9,-0.3],[-0.3,-0.3]]); g.closePath(); g.fill(); break;
    }
    g.restore();
  },

  d_stone(g, s){
    const pts = [[22,74],[32,44],[62,32],[94,40],[110,66],[104,94],[78,110],[42,108],[24,92]];
    g.beginPath(); pts.forEach(([x,y],i)=> i?g.lineTo(x,y):g.moveTo(x,y)); g.closePath();
    g.fillStyle = this.ball(g, 66, 72, 48, s.c); g.fill(); this.outline(g, 5.5);
    g.save(); g.clip(); g.fillStyle = this.dk(s.c, 0.3);
    for (const [x,y,r] of [[54,80,3],[78,64,2.5],[70,90,2],[86,82,3],[48,62,2]]){ g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fill(); }
    g.restore();
    this.shine(g, 46, 54, 13, 6, 0.55, -0.4);
  },

  d_spike(g, s){
    // 鉄のトゲを3本、扇状に束ねた形
    const nail = (ang) => {
      g.save(); g.translate(64, 108); g.rotate(ang);
      g.beginPath(); g.moveTo(0, -92); g.lineTo(8, -26); g.lineTo(8, -8); g.lineTo(-8, -8); g.lineTo(-8, -26); g.closePath();
      const lg = g.createLinearGradient(-8, 0, 8, 0); lg.addColorStop(0, this.dk(s.c,0.4)); lg.addColorStop(0.35, this.lt(s.c,0.65)); lg.addColorStop(1, this.dk(s.c,0.35));
      g.fillStyle = lg; g.fill(); this.outline(g, 4.5);
      g.beginPath(); g.ellipse(0, -8, 13, 5, 0, 0, Math.PI*2); g.fillStyle = this.dk(s.c,0.15); g.fill(); this.outline(g, 4);
      g.restore();
    };
    nail(-0.42); nail(0.42); nail(0);
    // 束ねる帯
    g.beginPath(); g.roundRect ? g.roundRect(46, 80, 36, 12, 4) : g.rect(46, 80, 36, 12); g.fillStyle = "#8a5a32"; g.fill(); this.outline(g, 4);
    this.sparkle(g, 66, 26, 8);
  },

  d_gold(g, s){
    const coin = (x, y, rx, face) => {
      const ry = face ? rx : rx*0.38;
      g.beginPath(); g.ellipse(x, y+ (face?0:5), rx, ry, 0, 0, Math.PI*2); g.fillStyle = this.dk(s.c, 0.35); g.fill(); this.outline(g, 4);
      g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI*2); g.fillStyle = this.ball(g, x, y, rx, s.c); g.fill(); this.outline(g, 4);
      if (face){
        g.beginPath(); g.arc(x, y, rx*0.74, 0, Math.PI*2); g.lineWidth = 3; g.strokeStyle = this.dk(s.c, 0.25); g.stroke();
        g.fillStyle = this.dk(s.c, 0.4); g.font = `900 ${rx*1.05}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("G", x, y+2);
        this.shine(g, x-rx*0.45, y-rx*0.45, rx*0.18, rx*0.1, 0.8, -0.7);
      }
    };
    for (let i=0;i<4;i++) coin(46, 104 - i*11, 26, false);
    for (let i=0;i<2;i++) coin(84, 106 - i*11, 22, false);
    coin(74, 54, 30, true);
    this.sparkle(g, 108, 28, 10); this.sparkle(g, 22, 40, 6);
  },
};
