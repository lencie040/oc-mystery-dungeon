// three.js による3D描画。キャラは2Dイラストを板(ビルボード)として立たせる。
// タイル(x,y) → ワールド(x, 0, y)。カメラは南側上空から北を見下ろす(画面上=北)。
const THEMES = {
 beach:  {floor:["sand","#d6bf88"], wall:["rock","#ab7956"], top:"#97ca76", wallH:0.9, sky:["#8fd3f4","#e9f6ff"], fog:"#cfeaf7", hemi:["#ffffff","#c8b890",1.0], sun:["#fff3dd",1.1], deco:"palm", motes:["#ffffff",0.35], water:"#3fa9d8"},
 forest: {floor:["grass","#86b56b"], wall:["leaf","#3c6b34"], top:"#2f5a28", wallH:1.1, sky:["#a6d39a","#eaf6dd"], fog:"#b8d8a8", hemi:["#e8ffe0","#5a7a40",0.95], sun:["#fff6d0",1.0], deco:"tree", motes:["#c8f080",0.5], water:"#3f8fb8"},
 hill:   {floor:["grass","#d4cd8a"], wall:["rock","#8f8744"], top:"#b5ad55", wallH:1.0, sky:["#f5e08a","#fff8d8"], fog:"#f2e9b8", hemi:["#fffbe0","#8a8050",1.0], sun:["#fff0b0",1.15], deco:"rock", motes:["#fff36a",0.6], water:"#4aa0d0"},
 ruins:  {floor:["brick","#bba98a"], wall:["brick","#6e5c45"], top:"#8a7656", wallH:1.4, sky:["#e8a86a","#f8dcb8"], fog:"#d8b890", hemi:["#ffe8d0","#5a4630",0.85], sun:["#ffc890",1.0], deco:"pillar", motes:["#e8d0a0",0.4], water:"#4a8aa0"},
 kitchen:{floor:["checker","#efe0c6"], wall:["wood","#7a4024"], top:"#a65a34", wallH:1.0, sky:["#f4c9a0","#fff0e0"], fog:"#f0d4b8", hemi:["#fff0e0","#80503a",1.0], sun:["#fff0d8",1.0], deco:"none", motes:["#ffffff",0.3], water:"#c07040"},
 trench: {floor:["stone","#57779a"], wall:["rock","#1d2c48"], top:"#2a4066", wallH:1.3, sky:["#061428","#163860"], fog:"#0c2240", hemi:["#80b0ff","#0a1428",0.55], sun:["#a0c8ff",0.5], deco:"crystal", crystal:"#5ff0ff", motes:["#a0e8ff",0.7], water:"#1c5a9a"},
 sanctum:{floor:["marble","#eef2fa"], wall:["cloud","#c4d0ea"], top:"#ffffff", wallH:0.8, sky:["#b8d4ff","#ffffff"], fog:"#e4eeff", hemi:["#ffffff","#a0b0d0",1.1], sun:["#fffbe8",1.1], deco:"gold", motes:["#fff6b0",0.8], water:"#80b8ff"},
 void:   {floor:["grid","#5e4f86"], wall:["rock","#251a3c"], top:"#3a2a5a", wallH:1.6, sky:["#05020c","#2a1648"], fog:"#140a26", hemi:["#c0a0ff","#100820",0.6], sun:["#d0b0ff",0.55], deco:"crystal", crystal:"#c070ff", motes:["#d090ff",0.8], water:"#5030a0"},
 end:    {floor:["stone","#9a9a9a"], wall:["rock","#2c2c2c"], top:"#444444", wallH:1.5, sky:["#202020","#5a5a5a"], fog:"#3a3a3a", hemi:["#ffffff","#202020",0.7], sun:["#ffffff",0.7], deco:"rock", motes:["#bbbbbb",0.5], water:"#405060"},
};

const R3D = {
  ok:false, inited:false,
  init(){
    if (this.inited) return this.ok;
    this.inited = true;
    try {
      if (typeof THREE === "undefined") throw new Error("three.js not loaded");
      const r = this.renderer = new THREE.WebGLRenderer({antialias:true, alpha:false, powerPreference:"high-performance"});
      r.outputEncoding = THREE.sRGBEncoding;
      r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.92;
      r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
      this.canvas = r.domElement; this.canvas.id = "cv3";
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
      this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); this.scene.add(this.hemi);
      const sun = this.sun = new THREE.DirectionalLight(0xffffff, 1);
      sun.castShadow = true; sun.shadow.mapSize.set(2048,2048);
      Object.assign(sun.shadow.camera, {left:-14,right:14,top:14,bottom:-14,near:1,far:60});
      sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
      this.scene.add(sun, sun.target);
      this.lamp = new THREE.PointLight(0xfff0d0, 0, 7, 1.6); this.scene.add(this.lamp);
      this.world = new THREE.Group(); this.scene.add(this.world);
      this.fxGroup = new THREE.Group(); this.scene.add(this.fxGroup);
      this.units = new Map(); this.itemObjs = new Map(); this.trapObjs = new Map();
      this.fx = []; this.texCache = {}; this.charTex = {};
      this.camTarget = new THREE.Vector3(); this.shakeT = 0; this.zoom = 1.1;
      this.layer = document.createElement("div"); this.layer.id = "fx-layer";
      this.mode = null; this.clock = performance.now();
      const loop = () => { requestAnimationFrame(loop); this.frame(); };
      requestAnimationFrame(loop);
      this.ok = true;
    } catch(e){ console.warn("3D無効:", e); this.ok = false; }
    return this.ok;
  },
  setQuality(q){
    if (!this.ok) return;
    this.renderer.setPixelRatio(q==="low" ? 1 : Math.min(2, window.devicePixelRatio||1));
    this.renderer.shadowMap.enabled = q!=="low";
    this.sun.castShadow = q!=="low";
    this.quality = q;
    this.resize();
  },
  mount(container, mode){
    if (!this.init()) return false;
    this.container = container; this.mode = mode;
    container.prepend(this.canvas);
    if (mode==="game") container.appendChild(this.layer);
    this.setQuality(SAVE?.settings?.quality || "high");
    return true;
  },
  resize(){
    if (!this.ok || !this.container) return;
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w+"px"; this.canvas.style.height = h+"px";
    this.camera.aspect = w/h; this.camera.updateProjectionMatrix();
  },

  // ---------- テクスチャ ----------
  tiles: new Map(),
  tile(kind,base){
    const key = kind+base;
    if(this.tiles.has(key)) return this.tiles.get(key);
    const N = 128, c = document.createElement("canvas"); c.width = c.height = N;
    const g = c.getContext("2d"), rgb = [1,3,5].map(i=>parseInt(base.slice(i,i+2),16));
    const shade = k => 'rgb('+rgb.map(v=>Math.round(v*k)).join(',')+')';
    g.fillStyle = base; g.fillRect(0,0,N,N);
    const rand = seededRand(hashStr(key));
    const speck = (n, a, b, s=2) => { for (let i=0;i<n;i++){ g.fillStyle = shade(a + rand()*(b-a)); g.fillRect(rand()*N, rand()*N, s, s); } };
    switch (kind){
      case "sand": speck(900,0.88,1.08,2); break;
      case "grass": speck(500,0.8,1.15,2); for (let i=0;i<120;i++){ g.strokeStyle = shade(0.75+rand()*0.4); g.beginPath(); const x=rand()*N,y=rand()*N; g.moveTo(x,y); g.lineTo(x+rand()*3-1.5,y-4-rand()*4); g.stroke(); } break;
      case "leaf": speck(400,0.7,1.2,4); for (let i=0;i<60;i++){ g.fillStyle = shade(0.8+rand()*0.5); g.beginPath(); g.ellipse(rand()*N,rand()*N,5,3,rand()*3,0,7); g.fill(); } break;
      case "rock": speck(600,0.78,1.12,3); for (let i=0;i<8;i++){ g.strokeStyle = shade(0.65); g.lineWidth = 1.5; g.beginPath(); let x=rand()*N,y=rand()*N; g.moveTo(x,y); for (let k=0;k<4;k++){ x+=rand()*24-12; y+=rand()*24-12; g.lineTo(x,y);} g.stroke(); } break;
      case "brick": speck(400,0.85,1.1,2); g.strokeStyle = shade(0.6); g.lineWidth = 3; for (let r=0;r<4;r++){ g.beginPath(); g.moveTo(0,r*32); g.lineTo(N,r*32); g.stroke(); for (let k=0;k<3;k++){ const x = (k*48 + (r%2)*24)%N; g.beginPath(); g.moveTo(x,r*32); g.lineTo(x,r*32+32); g.stroke(); } } break;
      case "checker": for (let y=0;y<2;y++) for (let x=0;x<2;x++){ g.fillStyle = (x+y)%2 ? "#c9604a" : base; g.fillRect(x*64,y*64,64,64); } speck(300,0.92,1.06,2); break;
      case "wood": for (let i=0;i<N;i+=4){ g.fillStyle = shade(0.82+rand()*0.3); g.fillRect(0,i,N,4); } g.strokeStyle = shade(0.55); for (let i=0;i<N;i+=32){ g.beginPath(); g.moveTo(0,i); g.lineTo(N,i); g.stroke(); } break;
      case "stone": speck(700,0.8,1.12,3); g.strokeStyle = shade(0.7); g.lineWidth = 2; g.strokeRect(1,1,N-2,N-2); break;
      case "marble": speck(200,0.95,1.03,3); for (let i=0;i<5;i++){ g.strokeStyle = "rgba(160,170,200,.45)"; g.lineWidth = 1; g.beginPath(); let x=rand()*N,y=0; g.moveTo(x,y); while (y<N){ x+=rand()*16-8; y+=10; g.lineTo(x,y);} g.stroke(); } g.strokeStyle="rgba(200,170,80,.6)"; g.lineWidth=2; g.strokeRect(1,1,N-2,N-2); break;
      case "cloud": g.fillStyle = base; g.fillRect(0,0,N,N); for (let i=0;i<40;i++){ g.fillStyle = `rgba(255,255,255,${0.2+rand()*0.4})`; g.beginPath(); g.arc(rand()*N,rand()*N,6+rand()*14,0,7); g.fill(); } break;
      case "grid": speck(300,0.85,1.15,2); g.strokeStyle = "rgba(200,150,255,.55)"; g.lineWidth = 2; g.strokeRect(2,2,N-4,N-4); g.strokeStyle="rgba(200,150,255,.2)"; g.beginPath(); g.moveTo(N/2,0); g.lineTo(N/2,N); g.moveTo(0,N/2); g.lineTo(N,N/2); g.stroke(); break;
      case "water":
        for(let j=0;j<5;j++){
          g.beginPath();
          for(let x=0;x<=128;x+=4) g.lineTo(x,12+j*25+Math.sin(x*Math.PI/64+j*2)*8);
          g.strokeStyle="#07345d44"; g.lineWidth=7; g.stroke();
          g.strokeStyle="#d1fffc99"; g.lineWidth=2; g.stroke();
        }
        break;
    }
    if(kind==="rock" || kind==="stone" || kind==="leaf"){
      for(let i=0;i<32;i++){
        const x=rand()*N,y=rand()*N,r=8+rand()*32;
        g.beginPath();g.moveTo(x-r,y);g.lineTo(x+r,y-r*.7);g.lineTo(x+4,y+r*.55);
        g.fillStyle=i%2?"#fffad31c":"#14244721";g.fill();
      }
    }
    if(kind==="sand" || kind==="grass"){
      for(let i=0;i<12;i++){
        const x=rand()*N,y=rand()*N;
        g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+9,y+4,x+23,y-3);
        g.strokeStyle=i%2?"#fffac845":"#75463123";g.lineWidth=2;g.stroke();
      }
    }
    if(kind!=="water"){
      const light=g.createLinearGradient(0,0,0,N);
      const raised=["rock","leaf","brick","wood"].includes(kind);
      light.addColorStop(0,raised?"#fff4bc72":"#fff5bf33");
      light.addColorStop(.12,"#fff4bc00"); light.addColorStop(.72,"#101a3800");
      light.addColorStop(1,raised?"#101a3877":"#101a381b");
      g.fillStyle=light;g.fillRect(0,0,N,N);
      g.strokeStyle=raised?"#12233355":"#16213824";g.lineWidth=3;g.strokeRect(0,0,N,N);
    }
    this.tiles.set(key,c);return c;
  },
  tex(kind,base,rep=1){
    const key=kind+base+rep;
    if(this.texCache[key]) return this.texCache[key];
    const c=this.tile(kind,base);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep,rep);
    return this.texCache[key] = t;
  },
  itemTex(key){
    const ck = "item:"+key;
    if (this.texCache[ck]) return this.texCache[ck];
    const t = new THREE.CanvasTexture(ItemArt.canvas(key, 128)); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return this.texCache[ck] = t;
  },
  emojiTex(ch, size=96){
    const key = "emoji"+ch;
    if (this.texCache[key]) return this.texCache[key];
    const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d");
    g.font = `${size*0.78}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g.textAlign="center"; g.textBaseline="middle";
    g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = 6; g.fillText(ch, size/2, size/2+4);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
    return this.texCache[key] = t;
  },
  // キャラのイラストを読み込み、透明部分をトリミングして足元を揃える
  charTexture(cid, cb){
    const c = CHARS[cid];
    if (this.charTex[cid]){ const e = this.charTex[cid]; if (e.tex) cb(e); else e.cbs.push(cb); return; }
    const entry = this.charTex[cid] = {tex:null, aspect:1, cbs:[cb]};
    const fallback = () => {
      const S = 256, cv = document.createElement("canvas"); cv.width = cv.height = S; const g = cv.getContext("2d");
      const cols = c.col.filter(x=>x&&x!=="rainbow"); const c1 = cols[0]||"#ddd", c2 = cols[1]||"#fff";
      const grd = g.createRadialGradient(S/2,S*0.4,10,S/2,S/2,S/2); grd.addColorStop(0,c2); grd.addColorStop(1,c1);
      g.fillStyle = grd; g.beginPath(); g.arc(S/2,S/2,S/2-8,0,7); g.fill();
      g.lineWidth = 10; g.strokeStyle = "rgba(0,0,0,.55)"; g.stroke();
      g.lineWidth=6;g.strokeStyle="#ffda83";g.beginPath();g.arc(128,128,105,0,7);g.stroke();
      g.fillStyle="#142c42";g.beginPath();g.arc(128,128,91,0,7);g.fill();
      g.fillStyle = "#fff5d9"; g.font = `bold ${S*0.5}px "M PLUS Rounded 1c",sans-serif`; g.textAlign="center"; g.textBaseline="middle"; g.fillText(c.kanji || c.name.slice(0,1), S/2, S/2+6,145);
      done(cv, 1, true);
    };
    const done = (cv, aspect, small) => { entry.small = small;
      const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
      entry.tex = t; entry.aspect = aspect; entry.cbs.forEach(f=>f(entry)); entry.cbs = [];
    };
    if (!c.img) return fallback();
    const im = new Image(); im.crossOrigin = "anonymous";
    im.onload = () => {
      try {
        const w = im.naturalWidth, h = im.naturalHeight, sc = Math.min(1, 512/Math.max(w,h));
        const cw = Math.round(w*sc), ch = Math.round(h*sc);
        const tmp = document.createElement("canvas"); tmp.width = cw; tmp.height = ch; const g = tmp.getContext("2d");
        g.drawImage(im, 0, 0, cw, ch);
        const d = g.getImageData(0,0,cw,ch).data;
        let x0=cw, y0=ch, x1=0, y1=0;
        for (let y=0;y<ch;y++) for (let x=0;x<cw;x++) if (d[(y*cw+x)*4+3] > 20){ if (x<x0)x0=x; if (x>x1)x1=x; if (y<y0)y0=y; if (y>y1)y1=y; }
        if (x1<=x0){ x0=0;y0=0;x1=cw-1;y1=ch-1; }
        const bw = x1-x0+1, bh = y1-y0+1;
        // 縁取り(白フチ)を付けて背景に埋もれないようにする
        const pad = 6, out = document.createElement("canvas"); out.width = bw+pad*2; out.height = bh+pad*2; const o = out.getContext("2d");
        o.shadowColor = "rgba(255,255,255,0.95)"; o.shadowBlur = 0;
        for (const [dx,dy] of [[-3,0],[3,0],[0,-3],[0,3],[-2,-2],[2,2],[-2,2],[2,-2]]) o.drawImage(tmp, x0, y0, bw, bh, pad+dx, pad+dy, bw, bh);
        o.globalCompositeOperation = "source-in"; o.fillStyle = "#fff"; o.fillRect(0,0,out.width,out.height);
        o.globalCompositeOperation = "source-over"; o.drawImage(tmp, x0, y0, bw, bh, pad, pad, bw, bh);
        done(out, out.width/out.height);
      } catch(e){ fallback(); }
    };
    im.onerror = fallback;
    im.src = IMG_BASE + encodeURIComponent(c.img);
  },

  // ---------- 環境 ----------
  applyTheme(th){
    this.theme = th;
    const s = this.scene;
    const c=document.createElement("canvas"); c.width=768;c.height=512;
    const g=c.getContext("2d"), rand=seededRand(hashStr(th.top));
    const sea=th===THEMES.beach || th===THEMES.trench;
    const grd=g.createRadialGradient(330,200,20,384,256,480);
    grd.addColorStop(0,th===THEMES.beach?"#47d4bf":th.sky[1]);
    grd.addColorStop(.65,th===THEMES.beach?"#127597":th.sky[0]);
    grd.addColorStop(1,"#102440"); g.fillStyle=grd;g.fillRect(0,0,768,512);
    for(let i=0;i<550;i++){
      const x=rand()*768,y=rand()*512,r=2+rand()*22;
      if(sea){
        g.strokeStyle=i%2?"#b7ffff49":"#03285426";
        g.beginPath();g.moveTo(x-r,y);g.quadraticCurveTo(x,y+5,x+r,y-1);g.stroke();
      }else{
        g.fillStyle=i%2?"#ffffff07":"#16294807";g.beginPath();g.arc(x,y,r*2,0,7);g.fill();
      }
      if(i%16===0){g.fillStyle="#fff9ceaa";g.fillRect(x-3,y,7,1);g.fillRect(x,y-4,1,9);}
    }
    s.background?.dispose?.();
    const bg = new THREE.CanvasTexture(c); bg.encoding = THREE.sRGBEncoding; s.background = bg;
    s.fog = new THREE.Fog(th.fog, 20, 42);
    this.hemi.color.set(th.hemi[0]); this.hemi.groundColor.set(th.hemi[1]); this.hemi.intensity = th.hemi[2]*0.55;
    this.sun.color.set(th.sun[0]); this.sun.intensity = th.sun[1]*0.6;
  },
  clearGroup(g){ while (g.children.length){ const o = g.children.pop(); o.traverse?.(n => { if (n.geometry) n.geometry.dispose(); if (n.material && !n.material._shared) (Array.isArray(n.material)?n.material:[n.material]).forEach(m=>m.dispose()); }); } },

  // インスタンスごとの透明度(aFade)を使えるようにマテリアルを改造
  fadeMat(mat){
    mat.transparent = true;
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aFade;\nvarying float vFade;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvFade = aFade;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vFade;").replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragColor.a *= vFade;\nif (gl_FragColor.a < 0.01) discard;");
    };
    return mat;
  },
  addFade(mesh){ const a = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count), 1); a.setUsage(THREE.DynamicDrawUsage); mesh.geometry.setAttribute("aFade", a); return a; },
  // マップ(map: {W,H,t}) から地形メッシュを作る
  buildTerrain(map, th, opts={}){
    this.clearGroup(this.world);
    for (const [,o] of this.units) this.fxGroup.remove(o.group); this.units.clear();
    this.itemObjs.clear(); this.trapObjs.clear();
    const {W,H,t} = map;
    const floors=[], walls=[], waters=[];
    const isWallVisible = (x,y) => { for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++){ const xx=x+dx, yy=y+dy; if (xx>=0&&yy>=0&&xx<W&&yy<H&&t[yy*W+xx]!==T_WALL) return true; } return false; };
    for (let y=0;y<H;y++) for (let x=0;x<W;x++){ const v = t[y*W+x]; if (v===T_FLOOR) floors.push([x,y]); else if (v===T_WATER){ waters.push([x,y]); floors.push([x,y,1]); } else if (isWallVisible(x,y)) walls.push([x,y]); }
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    // 床
    const fg = new THREE.PlaneGeometry(1,1); fg.rotateX(-Math.PI/2);
    const fm = this.fadeMat(new THREE.MeshLambertMaterial({map:this.tex(th.floor[0], th.floor[1])}));
    const fl = new THREE.InstancedMesh(fg, fm, floors.length); fl.receiveShadow = true;
    floors.forEach(([x,y,isW],i) => { m4.makeTranslation(x, isW?-0.35:0, y); fl.setMatrixAt(i,m4); });
    this.world.add(fl);
    // 水
    let wm = null;
    if (waters.length){
      const wg = new THREE.PlaneGeometry(1,1); wg.rotateX(-Math.PI/2);
      const wt = this.tex("water", th.water);
      const wmat = this.fadeMat(new THREE.MeshPhongMaterial({map:wt, transparent:true, opacity:0.85, shininess:90, specular:0x99ccff}));
      wm = new THREE.InstancedMesh(wg, wmat, waters.length);
      waters.forEach(([x,y],i) => { m4.makeTranslation(x, -0.12, y); wm.setMatrixAt(i,m4); });
      this.world.add(wm); this.waterTex = wt;
    } else this.waterTex = null;
    // 壁
    const h = th.wallH;
    const wgeo = new THREE.BoxGeometry(1, h, 1); wgeo.translate(0, h/2, 0);
    const side = this.fadeMat(new THREE.MeshLambertMaterial({map:this.tex(th.wall[0], th.wall[1])}));
    const top = this.fadeMat(new THREE.MeshLambertMaterial({map:this.tex(th.wall[0], th.top)}));
    const wl = new THREE.InstancedMesh(wgeo, [side,side,top,side,side,side], walls.length);
    wl.castShadow = true; wl.receiveShadow = true;
    const rnd2 = seededRand(W*H + walls.length);
    walls.forEach(([x,y],i) => { m4.makeScale(1, 0.85+rnd2()*0.3, 1); m4.setPosition(x,0,y); wl.setMatrixAt(i,m4); });
    this.world.add(wl);
    // 装飾
    const decoPos = walls.filter(()=>rnd2()<0.35);
    const addInst = (geo, mat, list, f) => { this.fadeMat(mat); const im = new THREE.InstancedMesh(geo, mat, list.length); im.castShadow = true; list.forEach((p,i)=>{ f(p,m4); im.setMatrixAt(i,m4); }); this.world.add(im); return im; };
    const decoMeshes = [];
    if (th.deco==="tree"||th.deco==="palm"){
      const trunk = new THREE.CylinderGeometry(0.07,0.1,0.7,6); trunk.translate(0,0.35,0);
      // Folded palm fronds and layered conifers share one instanced crown.
      const verts=[], crown=new THREE.BufferGeometry();
      for(let i=0;i<9;i++){
        const a=i*Math.PI*2/9;
        const pt=(r,y,da=0)=>[Math.cos(a+da)*r,y,Math.sin(a+da)*r];
        if(th.deco==="palm"){
          const root=pt(0,.65), mid=pt(.32,.89+i%2*.09), tip=pt(.63,.52+i%2*.2);
          for(const sign of [-1,1]){
            const edge=pt(.35,mid[1]-.08,sign*.33);
            verts.push(...root,...mid,...edge,...edge,...mid,...tip);
          }
        }else for(let j=0;j<3;j++){
          const r=.46-j*.09,y=.44+j*.28;
          verts.push(...pt(r,y),...pt(0,y+.61),...pt(r,y,2*Math.PI/9));
        }
      }
      crown.setAttribute("position",new THREE.Float32BufferAttribute(verts,3));
      crown.computeVertexNormals();
      const heights=new Map(walls.map((p,i)=>[p,h*wl.instanceMatrix.array[i*16+5]]));
      const f=(p,m)=>{
        const [x,y]=p, scale=.82+((x*7+y*13)%11)*.035;
        m.makeRotationY(x+y*3).scale(new THREE.Vector3(scale,scale,scale));
        m.setPosition(x,heights.get(p)-.02,y);
      };
      decoMeshes.push([addInst(trunk, new THREE.MeshLambertMaterial({color:"#6a4a2a"}), decoPos, f), decoPos]);
      decoMeshes.push([addInst(crown, new THREE.MeshLambertMaterial({color: th.deco==="tree"?"#287959":"#248842", side:THREE.DoubleSide, flatShading:true}), decoPos, f), decoPos]);
    } else if (th.deco==="rock"){
      const g = new THREE.DodecahedronGeometry(0.28,0);
      decoMeshes.push([addInst(g, new THREE.MeshLambertMaterial({color:th.wall[1], flatShading:true}), decoPos, ([x,y],m)=>{ const s=0.6+rnd2()*0.8; m.makeScale(s,s*0.8,s); m.setPosition(x+(rnd2()-0.5)*0.4,h+0.1,y+(rnd2()-0.5)*0.4); }), decoPos]);
    } else if (th.deco==="pillar"){
      const g = new THREE.CylinderGeometry(0.18,0.2,1.2,8); g.translate(0,0.6,0);
      const ps = decoPos.filter(()=>rnd2()<0.4);
      decoMeshes.push([addInst(g, new THREE.MeshLambertMaterial({color:"#c8b898"}), ps, ([x,y],m)=>{ m.makeScale(1,0.6+rnd2(),1); m.setPosition(x,h,y); }), ps]);
    } else if (th.deco==="crystal"||th.deco==="gold"){
      const g = new THREE.OctahedronGeometry(0.22,0); g.scale(1,2.2,1); g.translate(0,0.4,0);
      const color = th.deco==="gold" ? "#ffd860" : th.crystal;
      decoMeshes.push([addInst(g, new THREE.MeshStandardMaterial({color, emissive:color, emissiveIntensity:0.8, roughness:0.2, metalness:0.1, transparent:true, opacity:0.9}), decoPos, ([x,y],m)=>{ const s=0.5+rnd2()*0.8; m.makeRotationY(rnd2()*3); m.scale(new THREE.Vector3(s,s,s)); m.setPosition(x+(rnd2()-0.5)*0.4,h,y+(rnd2()-0.5)*0.4); }), decoPos]);
    }
    const wallDecoN = decoMeshes.length;
    // 壁際の接地影(奥行き感)
    { const c = document.createElement("canvas"); c.width = 4; c.height = 64; const g = c.getContext("2d"); const gr = g.createLinearGradient(0,0,0,64); gr.addColorStop(0,"rgba(0,0,0,.42)"); gr.addColorStop(1,"rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0,0,4,64);
      const at = new THREE.CanvasTexture(c); const edges = [];
      for (const [x,y,isW] of floors){ if (isW) continue; for (const [dx,dy,rot] of [[0,-1,0],[1,0,-Math.PI/2],[0,1,Math.PI],[-1,0,Math.PI/2]]) if (t[(y+dy)*W+x+dx]===T_WALL) edges.push([x,y,rot]); }
      if (edges.length){ const eg = new THREE.PlaneGeometry(1,0.45); eg.rotateX(-Math.PI/2); eg.translate(0,0.006,-0.275);
        const em = this.fadeMat(new THREE.MeshBasicMaterial({map:at, transparent:true, depthWrite:false}));
        const im = new THREE.InstancedMesh(eg, em, edges.length);
        edges.forEach(([x,y,rot],i)=>{ m4.makeRotationY(rot); m4.setPosition(x,0,y); im.setMatrixAt(i,m4); });
        this.world.add(im); decoMeshes.push([im, edges]); } }
    // 床の小物(見た目だけ)
    const tufts = floors.filter(f=>!f[2] && rnd2()<0.08);
    if (tufts.length && th.deco!=="none"){
      const g = new THREE.ConeGeometry(0.05,0.18,4); g.translate(0,0.09,0);
      const tm = addInst(g, new THREE.MeshLambertMaterial({color: new THREE.Color(th.floor[1]).multiplyScalar(0.7)}), tufts, ([x,y],m)=>{ m.makeScale(1,0.6+rnd2(),1); m.setPosition(x+(rnd2()-0.5)*0.8,0,y+(rnd2()-0.5)*0.8); });
      tm.castShadow = false; decoMeshes.push([tm, tufts]);
    }
    this.terrain = {map, floors, walls, waters, fl, wl, wm, decoMeshes, wallH:h, decoSet:new Set(decoMeshes.slice(0, wallDecoN).map(d=>d[0]))};
    this.fogSig = "";
    // 範囲プレビュー用
    const pg = new THREE.PlaneGeometry(0.94,0.94); pg.rotateX(-Math.PI/2);
    this.prevMesh = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({color:"#ffe14a", transparent:true, opacity:0.38, depthWrite:false}), 400);
    this.prevMesh.count = 0; this.prevMesh.renderOrder = 2; this.world.add(this.prevMesh);
    const rg = new THREE.RingGeometry(0.36,0.48,24); rg.rotateX(-Math.PI/2);
    this.tgtMesh = new THREE.InstancedMesh(rg, new THREE.MeshBasicMaterial({color:"#fff36a", transparent:true, opacity:0.95, depthWrite:false}), 40);
    this.tgtMesh.count = 0; this.world.add(this.tgtMesh);
    this.dangerMesh = new THREE.InstancedMesh(pg.clone(), new THREE.MeshBasicMaterial({color:"#ff2a2a", transparent:true, opacity:0.45, depthWrite:false, blending:THREE.AdditiveBlending}), 700);
    this.dangerMesh.count = 0; this.dangerMesh.renderOrder = 2; this.world.add(this.dangerMesh);
    // 階段
    if (!opts.noStairs) this.stairs = this.makeStairs(th);
    // 漂う粒子
    this.makeMotes(th);
    this.makeMarkers(); this.weatherKind = undefined;
  },
  makeStairs(th){
    const g = new THREE.Group();
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.9,0.9).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({color:"#140a24"}));
    hole.position.y = 0.01; g.add(hole);
    for(let i=0;i<5;i++){
      const step=new THREE.Mesh(new THREE.BoxGeometry(.72-i*.065,.035,.115),
        new THREE.MeshBasicMaterial({color:["#fff0ba","#84e8dc","#4ba3af","#326183","#253956"][i]}));
      step.position.set(0,.09-i*.015,.31-i*.14); g.add(step);
    }
    const beacon=new THREE.Mesh(new THREE.OctahedronGeometry(.145),new THREE.MeshLambertMaterial({color:0xffcd67,emissive:0x834400}));
    beacon.scale.y=1.65; beacon.position.y=.86; g.add(beacon); g.userData.beacon=beacon;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.42,1.6,20,1,true), new THREE.MeshBasicMaterial({color:"#38ebdb", transparent:true, opacity:0.12, side:THREE.DoubleSide, depthWrite:false}));
    beam.position.y = 0.8; g.add(beam); g.userData.beam = beam;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.4,0.5,32).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({color:"#ffda81", transparent:true, opacity:0.8, depthWrite:false}));
    ring.position.y = 0.02; g.add(ring); g.userData.ring = ring;
    this.world.add(g); return g;
  },
  makeMotes(th){
    const n = 160, pos = new Float32Array(n*3);
    for (let i=0;i<n;i++){ pos[i*3] = (Math.random()-0.5)*24; pos[i*3+1] = Math.random()*4; pos[i*3+2] = (Math.random()-0.5)*20; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos,3));
    const m = new THREE.PointsMaterial({color:th.motes[0], size:0.07, transparent:true, opacity:th.motes[1], depthWrite:false, blending:THREE.AdditiveBlending});
    this.motes = new THREE.Points(g, m); this.world.add(this.motes);
  },
  // 霧(未踏の場所は隠し、見えていない場所は暗く) — 目標値を決め、frameで滑らかに近づける
  updateFog(seenFn, visFn, cuts){
    const T = this.terrain; if (!T) return;
    if (!T.fade){
      T.fade = [];
      const reg = (mesh, list, isWall) => {
        const n = list.length, base = [];
        for (let i=0;i<n;i++){ const m = new THREE.Matrix4(); mesh.getMatrixAt(i,m); base.push(m); }
        const attr = this.addFade(mesh);
        const st = {mesh, list, base, attr, isWall, a:new Float32Array(n), ta:new Float32Array(n), b:new Float32Array(n).fill(0.42), tb:new Float32Array(n), h:new Float32Array(n).fill(1), th:new Float32Array(n).fill(1)};
        if (!mesh.instanceColor){ mesh.setColorAt(0, new THREE.Color(1,1,1)); }
        T.fade.push(st); return st;
      };
      reg(T.fl, T.floors); reg(T.wl, T.walls, true); if (T.wm) reg(T.wm, T.waters);
      for (const [dm, list] of T.decoMeshes) reg(dm, list, T.decoSet.has(dm) ? "deco" : false);
      this.fogDirty = true;
    }
    const cutSet = new Set();
    for (const c of (cuts||[])) for (let dy=1; dy<=c.r; dy++) for (let dx=-c.r-dy; dx<=c.r+dy; dx++) cutSet.add((c.x+dx)+","+(c.y+dy));
    for (const st of T.fade){
      st.list.forEach((p,i) => {
        const x = Math.round(p[0]), y = Math.round(p[1]);
        st.ta[i] = seenFn(x,y) ? 1 : 0;
        st.tb[i] = (visFn(x,y) ? 1 : 0.42) * (0.88 + ((x*37 ^ y*53) & 15)*0.012);
        if (st.isWall){ const cut = cutSet.has(x+","+y); if (st.isWall==="deco"){ if (cut) st.ta[i] = 0; } else st.th[i] = cut ? 0.16 : 1; }
      });
    }
    this.fogDirty = true;
  },
  animateFog(dt, instant){
    const T = this.terrain; if (!T || !T.fade || !this.fogDirty) return;
    const k = instant ? 1 : 1 - Math.pow(0.0005, dt); // 約0.35秒でなじむ
    const m4 = new THREE.Matrix4(), sc = new THREE.Matrix4(), col = new THREE.Color();
    let moving = false;
    for (const st of T.fade){
      let changed = false;
      for (let i=0;i<st.a.length;i++){
        const da = st.ta[i]-st.a[i], db = st.tb[i]-st.b[i], dh = st.th[i]-st.h[i];
        if (Math.abs(da)<0.003 && Math.abs(db)<0.003 && Math.abs(dh)<0.003){ if (da||db||dh){ st.a[i]=st.ta[i]; st.b[i]=st.tb[i]; st.h[i]=st.th[i]; changed = true; } else continue; }
        else { st.a[i] += da*k; st.b[i] += db*k; st.h[i] += dh*k; changed = true; moving = true; }
        st.attr.array[i] = st.a[i];
        col.setScalar(st.b[i]); st.mesh.setColorAt(i, col);
        // 出現時は少し下からせり上がる
        m4.copy(st.base[i]);
        if (st.h[i] !== 1 || st.a[i] < 1){ sc.makeScale(1, Math.max(0.001, st.h[i]), 1); m4.multiply(sc); m4.elements[13] -= (1-st.a[i])*0.35; }
        st.mesh.setMatrixAt(i, st.a[i] < 0.01 ? sc.makeScale(0,0,0) : m4);
      }
      if (changed){ st.attr.needsUpdate = true; st.mesh.instanceMatrix.needsUpdate = true; if (st.mesh.instanceColor) st.mesh.instanceColor.needsUpdate = true; }
    }
    this.fogDirty = moving;
  },

  // ---------- ユニット ----------
  makeUnit(u){
    const grp = new THREE.Group();
    const ringCol = u.side==="enemy" ? "#ff4a4a" : "#4ab8ff";
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.34,24).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({color:"#000", transparent:true, opacity:0.35, depthWrite:false}));
    shadow.position.y = 0.012; shadow.scale.set(1,1,0.75); grp.add(shadow);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.38,0.45,40).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({color:ringCol, transparent:true, opacity:0.85, depthWrite:false}));
    ring.position.y = 0.018; grp.add(ring);
    // 向き: 輪の外に大きめの矢印(縁取り付き)
    const shp = (s) => { const sh = new THREE.Shape(); sh.moveTo(0,0.78*s); sh.lineTo(0.2*s,0.5*s); sh.lineTo(0.08*s,0.5*s); sh.lineTo(0.08*s,0.44*s); sh.lineTo(-0.08*s,0.44*s); sh.lineTo(-0.08*s,0.5*s); sh.lineTo(-0.2*s,0.5*s); sh.lineTo(0,0.78*s); return sh; };
    const arrowOut = new THREE.Mesh(new THREE.ShapeGeometry(shp(1.12)).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({color:"#000", transparent:true, opacity:0.6, depthWrite:false}));
    const arrow = new THREE.Mesh(new THREE.ShapeGeometry(shp(1)).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({color:ringCol, depthWrite:false, transparent:true}));
    arrowOut.position.y = 0.02; arrow.position.y = 0.024; arrowOut.position.z = 0.02;
    const arrowPivot = new THREE.Group(); arrowPivot.add(arrowOut, arrow); grp.add(arrowPivot);
    const mat = new THREE.MeshBasicMaterial({transparent:true, alphaTest:0.3, side:THREE.DoubleSide, opacity:0});
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1,1), mat);
    board.renderOrder = 3;
    const boardPivot = new THREE.Group(); boardPivot.add(board); grp.add(boardPivot);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({transparent:true, depthTest:false, opacity:0}));
    label.renderOrder = 10; grp.add(label);
    const o = {u, group:grp, board, boardPivot, ring, arrow, arrowPivot, label, mat, shadow, x:u.x, y:u.y, fx:u.x, fy:u.y, t0:0, flip:1, phase:Math.random()*6, h:1, w:1, hit:0, lunge:null, labelKey:"", dying:0, alpha:0, vis:true, nextPart:0};
    this.charTexture(u.cid, e => {
      mat.map = e.tex; mat.needsUpdate = true;
      const H = e.small ? 0.7 : e.aspect>1.3 ? 0.9 : 1.08;
      o.w = Math.min(1.1, H*e.aspect); o.h = o.w/e.aspect;
    });
    if (u.boss){
      const aura = new THREE.Mesh(new THREE.RingGeometry(0.5,0.62,6).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({color:"#ff3a3a", transparent:true, opacity:0.8, depthWrite:false, blending:THREE.AdditiveBlending}));
      aura.position.y = 0.03; grp.add(aura); o.aura = aura;
      const glow = new THREE.PointLight("#ff4a3a", 1.4, 3.5); glow.position.y = 1.2; grp.add(glow); o.glow = glow;
      o.bossScale = 1.65; label.visible = false;
      ring.scale.setScalar(1.4); shadow.scale.set(1.5,1,1.1);
    }
    grp.position.set(u.x, 0, u.y);
    this.fxGroup.add(grp);
    return o;
  },
  ensureShield(o, on){
    if (on && !o.shieldMesh){ o.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(0.55,24,16), new THREE.MeshBasicMaterial({color:"#8fd8ff", transparent:true, opacity:0.22, depthWrite:false, blending:THREE.AdditiveBlending})); o.shieldMesh.position.y = 0.5; o.group.add(o.shieldMesh); }
    if (o.shieldMesh) o.shieldMesh.visible = !!on;
  },
  drawLabel(o){
    const u = o.u, lead = RUN && u===RUN.party[0];
    const st = Object.keys(u.status).map(k=>({psn:"☠",tox:"☠",burn:"🔥",para:"⚡",sleep:"💤",conf:"💫",frz:"❄",stiff:"⛔",slow:"🐢",quick:"💨",miasma:"☁",mummy:"🧻"}[k]||"")).join("");
    const key = `${u.hp}/${u.maxhp}/${u.lv}/${st}/${lead}`;
    if (key===o.labelKey) return; o.labelKey = key;
    const c = o.labelCanvas || (o.labelCanvas = document.createElement("canvas")); c.width = 256; c.height = 64;
    const g = c.getContext("2d"); g.clearRect(0,0,256,64);
    const k = u.hp/u.maxhp;
    g.fillStyle = "rgba(0,0,0,.65)"; roundRect(g, 40, 30, 176, 18, 9); g.fill();
    g.fillStyle = k>0.5?"#58e058":k>0.25?"#f0c838":"#f04848"; roundRect(g, 43, 33, Math.max(0,170*k), 12, 6); g.fill();
    g.font = "bold 24px 'M PLUS Rounded 1c',sans-serif"; g.textBaseline = "middle"; g.lineWidth = 5; g.strokeStyle = "#000";
    const lvt = "Lv"+u.lv; g.textAlign = "right"; g.strokeText(lvt, 36, 39); g.fillStyle = u.side==="enemy" ? levelColorRaw(u.lv) : lead ? "#ffd84a" : "#bfe6ff"; g.fillText(lvt, 36, 39);
    if (st){ g.textAlign = "left"; g.font = "22px sans-serif"; g.fillText(st, 220, 39); }
    if (!o.label.material.map){ o.label.material.map = new THREE.CanvasTexture(c); o.label.material.map.encoding = THREE.sRGBEncoding; }
    o.label.material.map.needsUpdate = true;
    o.label.scale.set(0.95, 0.24, 1);
  },
  syncUnits(list, visFn){
    const now = performance.now();
    const alive = new Set();
    for (const u of list){
      if (u.hp<=0) continue;
      alive.add(u.uid);
      let o = this.units.get(u.uid);
      if (!o){ o = this.makeUnit(u); this.units.set(u.uid, o); }
      o.u = u;
      if (o.x!==u.x || o.y!==u.y){
        const far = Math.max(Math.abs(u.x-o.x), Math.abs(u.y-o.y)) > 1;
        o.sx = far ? u.x : o.fx; o.sy = far ? u.y : o.fy; o.x = u.x; o.y = u.y; o.t0 = now;
        if (!far && o.vis) this.burst(o.sx, o.sy, "#d8d0c0", 3, 0.05, 0.25);
        if (far){ o.fx = u.x; o.fy = u.y; this.burst(u.x, u.y, "#c8a8ff", 14, 0.4); }
      }
      const [dx] = DIRS[u.dir]; if (dx) o.flip = dx<0 ? -1 : 1;
      o.arrowPivot.rotation.y = -Math.atan2(DIRS[u.dir][0], -DIRS[u.dir][1]);
      const lead = RUN && u===RUN.party[0];
      o.ring.material.color.set(u.side==="enemy" ? "#ff4a4a" : lead ? "#ffcf3a" : "#4ab8ff");
      o.arrow.material.color.copy(o.ring.material.color);
      o.vis = visFn(u);
      if (o.vis) o.group.visible = true;
      this.ensureShield(o, u.shield>0);
      this.drawLabel(o);
    }
    for (const [id,o] of this.units) if (!alive.has(id) && !o.dying){ o.dying = now; if (o.group.visible) this.burst(o.fx, o.fy, "#ffffff", 18, 0.5); }
  },
  unitObjAt(x,y){ for (const [,o] of this.units) if (!o.dying && o.x===x && o.y===y) return o; return null; },

  // ---------- 道具・ワナ ----------
  syncItems(items, visFn){
    const keep = new Set();
    for (const it of items){
      keep.add(it);
      let o = this.itemObjs.get(it);
      if (!o){
        const s = new THREE.Sprite(new THREE.SpriteMaterial({transparent:true}));
        s.scale.set(0.72,0.72,1);
        const sh = new THREE.Mesh(new THREE.CircleGeometry(0.18,16).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({color:"#000", transparent:true, opacity:0.25, depthWrite:false}));
        sh.position.y = 0.012;
        const g = new THREE.Group(); g.add(s, sh); g.userData.sprite = s; g.position.set(it.x,0,it.y);
        this.world.add(g); o = g; this.itemObjs.set(it, g);
      }
      const k = ItemArt.key(it.id);
      if (o.userData.art!==k){ o.userData.art = k; o.userData.sprite.material.map = this.itemTex(k); o.userData.sprite.material.needsUpdate = true; }
      o.position.set(it.x,0,it.y);
      o.visible = visFn(it);
    }
    for (const [it,o] of this.itemObjs) if (!keep.has(it)){ this.world.remove(o); this.itemObjs.delete(it); }
  },
  syncTraps(traps, visFn){
    for (const t of traps){
      let o = this.trapObjs.get(t);
      if (!o){
        const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
        g.fillStyle = TRAPS[t.k].color; g.beginPath(); g.moveTo(32,4); g.lineTo(60,32); g.lineTo(32,60); g.lineTo(4,32); g.closePath(); g.fill();
        g.lineWidth = 4; g.strokeStyle = "rgba(0,0,0,.6)"; g.stroke(); g.fillStyle = "#fff"; g.font = "bold 26px sans-serif"; g.textAlign="center"; g.textBaseline="middle"; g.fillText("!",32,34);
        const tx = new THREE.CanvasTexture(c); tx.encoding = THREE.sRGBEncoding;
        o = new THREE.Mesh(new THREE.PlaneGeometry(0.7,0.7).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({map:tx, transparent:true, depthWrite:false}));
        o.position.set(t.x, 0.02, t.y); this.world.add(o); this.trapObjs.set(t, o);
      }
      o.visible = visFn(t);
    }
    for (const [t,o] of this.trapObjs) if (!traps.includes(t)){ this.world.remove(o); this.trapObjs.delete(t); }
  },

  // ---------- エフェクト ----------
  burst(x, y, color, n=16, h=0.5, speed=1){
    const pos = new Float32Array(n*3), vel = [];
    for (let i=0;i<n;i++){ pos[i*3]=x; pos[i*3+1]=h; pos[i*3+2]=y; const a = Math.random()*Math.PI*2, s = (0.8+Math.random()*1.6)*speed; vel.push([Math.cos(a)*s, 1+Math.random()*2.5, Math.sin(a)*s]); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos,3));
    const m = new THREE.PointsMaterial({color, size:0.14, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending});
    const p = new THREE.Points(g, m); this.fxGroup.add(p);
    this.fx.push({obj:p, life:600, t0:performance.now(), upd:(k,dt)=>{ const a = g.attributes.position.array; for (let i=0;i<n;i++){ a[i*3]+=vel[i][0]*dt; a[i*3+1]+=vel[i][1]*dt; a[i*3+2]+=vel[i][2]*dt; vel[i][1]-=6*dt; } g.attributes.position.needsUpdate = true; m.opacity = 1-k; }});
  },
  ringFx(x, y, color, r=2.5, life=500){
    const m = new THREE.MeshBasicMaterial({color, transparent:true, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending});
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.85,1,48).rotateX(-Math.PI/2), m);
    mesh.position.set(x,0.08,y); this.fxGroup.add(mesh);
    this.fx.push({obj:mesh, life, t0:performance.now(), upd:k=>{ const s = 0.2+k*r; mesh.scale.set(s,1,s); m.opacity = 1-k; }});
  },
  column(x, y, color, life=900){
    const m = new THREE.MeshBasicMaterial({color, transparent:true, opacity:0.5, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending});
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.4,0.5,3,24,1,true), m); mesh.position.set(x,1.5,y); this.fxGroup.add(mesh);
    this.fx.push({obj:mesh, life, t0:performance.now(), upd:k=>{ m.opacity = 0.55*(1-k); mesh.scale.set(1+k*0.3,1,1+k*0.3); mesh.rotation.y += 0.05; }});
  },
  projectile(from, to, color, life=180, sprite){
    const obj = sprite ? new THREE.Sprite(new THREE.SpriteMaterial({map:this.itemTex(sprite), transparent:true})) : new THREE.Mesh(new THREE.SphereGeometry(0.13,10,8), new THREE.MeshBasicMaterial({color}));
    if (sprite) obj.scale.set(0.45,0.45,1);
    this.fxGroup.add(obj);
    const glow = new THREE.PointLight(color, 1.2, 2.5); if (!sprite) obj.add(glow);
    this.fx.push({obj, life, t0:performance.now(), upd:k=>{ obj.position.set(from[0]+(to[0]-from[0])*k, 0.55+Math.sin(k*Math.PI)*0.25, from[1]+(to[1]-from[1])*k); if (sprite) obj.material.rotation = k*8; }, end:()=>{ if (!sprite) this.burst(to[0],to[1],color,10,0.55); }});
  },
  popText(x, y, text, color, big, cls){
    const d = document.createElement("div"); d.className = "pop" + (big?" big":"") + (cls?" "+cls:""); d.textContent = text; d.style.color = color;
    this.layer.appendChild(d);
    const t0 = performance.now(), life = big ? 1100 : 850;
    this.fx.push({dom:d, life, t0, upd:k=>{ const v = new THREE.Vector3(x, 1.25 + k*0.6, y).project(this.camera); const w = this.container.clientWidth, h = this.container.clientHeight; d.style.transform = `translate(${(v.x*0.5+0.5)*w}px, ${(-v.y*0.5+0.5)*h}px) translate(-50%,-50%) scale(${k<0.12?0.6+k*3.4:1})`; d.style.opacity = k>0.7 ? (1-k)/0.3 : 1; }});
  },
  zzz(o){
    const s = new THREE.Sprite(new THREE.SpriteMaterial({map:this.emojiTex("💤"), transparent:true, depthTest:false})); s.scale.set(0.35,0.35,1);
    this.fxGroup.add(s); const x0 = o.fx, z0 = o.fy, y0 = o.h*(this.vcomp||1)*0.8;
    this.fx.push({obj:s, life:1200, t0:performance.now(), upd:k=>{ s.position.set(x0+0.2+Math.sin(k*6)*0.1, y0+k*0.6, z0); s.material.opacity = 1-k; }});
  },
  makeMarkers(){
    const g = new THREE.PlaneGeometry(0.9,0.9).rotateX(-Math.PI/2);
    const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"); x.strokeStyle = "#fff"; x.lineWidth = 6; x.setLineDash([12,8]); x.strokeRect(5,5,54,54);
    const t = new THREE.CanvasTexture(c);
    this.front = new THREE.Mesh(g, new THREE.MeshBasicMaterial({map:t, color:"#ffd84a", transparent:true, depthWrite:false})); this.world.add(this.front);
    this.cursor = new THREE.Mesh(g.clone(), new THREE.MeshBasicMaterial({map:t, color:"#9fe0ff", transparent:true, opacity:0.55, depthWrite:false})); this.world.add(this.cursor);
  },
  makeWeather(w){
    if (this.weatherObj){ this.world.remove(this.weatherObj); this.weatherObj = null; }
    this.weatherKind = w;
    if (!w || w==="sun") return;
    const n = w==="snow" ? 500 : 700, pos = new Float32Array(n*3);
    for (let i=0;i<n;i++){ pos[i*3] = (Math.random()-0.5)*26; pos[i*3+1] = Math.random()*9; pos[i*3+2] = (Math.random()-0.5)*22; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos,3));
    const m = new THREE.PointsMaterial({color: w==="snow" ? "#ffffff" : "#a8c8ff", size: w==="snow" ? 0.11 : 0.06, transparent:true, opacity: w==="snow" ? 0.9 : 0.6, depthWrite:false});
    this.weatherObj = new THREE.Points(g, m); this.world.add(this.weatherObj);
  },
  weatherFrame(now, dt){
    const w = RUN?.weather;
    if (w !== this.weatherKind){ this.makeWeather(w); if (w==="sun"){ this.sun.intensity = (this.theme.sun[1]*0.6)*1.35; } else if (this.theme) this.sun.intensity = this.theme.sun[1]*0.6*(w==="rain"||w==="storm"?0.7:1); }
    if (this.weatherObj){
      const a = this.weatherObj.geometry.attributes.position.array, sp = this.weatherKind==="snow" ? 1.2 : 11;
      for (let i=0;i<a.length;i+=3){ a[i+1] -= sp*dt; if (this.weatherKind==="snow") a[i] += Math.sin(now/600+i)*dt*0.3; else a[i] -= dt*1.5; if (a[i+1] < 0){ a[i+1] = 9; } }
      this.weatherObj.geometry.attributes.position.needsUpdate = true;
      this.weatherObj.position.set(this.camTarget.x, 0, this.camTarget.z);
    }
    if (w==="storm" && Math.random() < dt*0.12){ this.flashT = now; SND.play("explode"); }
    const fk = (now - (this.flashT||0))/250; this.hemiBoost = fk<1 ? (1-fk)*1.6 : 0;
    if (this.theme && !RUN.map.dark) this.hemi.intensity = this.theme.hemi[2]*0.55*(w==="rain"||w==="storm"?0.8:1) + this.hemiBoost;
  },
  focusOn(x, y, ms){ this.focus = {x, y, until: performance.now()+ms}; },
  shake(ms=400, amp=0.25){ this.shakeT = performance.now()+ms; this.shakeAmp = amp; },
  event(e){
    if (!this.ok || this.mode!=="game") return;
    if (e.type==="pop"){
      const t = String(e.text);
      const neg = t.startsWith("-"), lv = t.startsWith("Lv");
      this.popText(e.x, e.y, t, neg ? "#fff" : e.color, lv || e.big);
      const o = this.unitObjAt(e.x, e.y);
      if (neg && o){ o.hit = performance.now(); this.burst(e.x, e.y, "#ffe0a0", 8, 0.6); if (o.u===RUN?.party[0]) this.shake(160, 0.08); }
      if (lv){ this.column(e.x, e.y, "#ffe25a"); this.burst(e.x, e.y, "#fff38a", 24, 0.3, 0.6); }
      if (t.startsWith("+")) this.burst(e.x, e.y, "#8aff9a", 10, 0.3, 0.5);
    } else if (e.type==="move"){
      const {u, mv, tiles} = e; const col = TYPE_COLOR[mv.type] || "#ffffff";
      const o = this.units.get(u.uid);
      const [dx,dy] = DIRS[u.dir];
      if (o && (mv.range==="F"||mv.range==="W"||mv.range==="F2") && mv.cat!=="変化") o.lunge = {t0:performance.now(), dx, dy};
      if (mv.range==="L"||mv.range==="P"||mv.range==="F2"){ const last = tiles[tiles.length-1]; if (last) this.projectile([u.x,u.y], last, col, 60+tiles.length*30); }
      else if (mv.range==="R"){ this.ringFx(u.x, u.y, col, 7, 650); }
      else if (mv.range==="A"){ this.ringFx(u.x, u.y, col, 1.8, 400); }
      else if (mv.range==="S"||mv.range==="T"){ this.column(u.x, u.y, col, 700); }
      for (const [x,y] of tiles) if (unitAt(x,y) && unitAt(x,y)!==u) this.burst(x, y, col, 14, 0.6);
      if (mv.cat==="虚空"){ for (const [x,y] of tiles) if (unitAt(x,y)) this.ringFx(x,y,"#38ebdb",1.2,500); }
    } else if (e.type==="throw"){ this.projectile(e.from, e.to, "#fff", 220, e.art); }
    else if (e.type==="shake"){ this.shake(500, 0.35); }
    else if (e.type==="abil"){ const o = this.units.get(e.u.uid); if (o){ this.popText(o.x, o.y, "✦"+e.name, "#ffe9a0", false, "abil"); this.ringFx(o.x, o.y, "#ffd860", 1.2, 450); } }
    else if (e.type==="summon"){ this.column(e.u.x, e.u.y, "#a0ffd0", 900); this.burst(e.u.x, e.u.y, "#a0ffd0", 20, 0.3, 0.7); }
    else if (e.type==="crit"){ this.punch = performance.now(); }
    else if (e.type==="charge"){ const o = this.units.get(e.u.uid); if (o){ this.column(o.x, o.y, "#ff3a3a", 900); this.ringFx(o.x, o.y, "#ff5a3a", 2.2, 600); } }
    else if (e.type==="blast"){
      const col = TYPE_COLOR[e.mv.type] || "#ff6a3a";
      const step = Math.max(1, Math.floor(e.tiles.length/40));
      e.tiles.forEach(([x,y],i) => { if (i%step===0) this.burst(x, y, col, 8, 0.2, 0.8); });
      for (const [x,y] of e.tiles) if (unitAt(x,y) && unitAt(x,y).side!=="enemy") this.column(x, y, col, 500);
      this.ringFx(e.u.x, e.u.y, col, 10, 700); this.shake(600, 0.45); this.flashT = performance.now();
    }
    else if (e.type==="phase"){ const o = this.units.get(e.u.uid); if (o){ this.column(o.x, o.y, "#ff2a2a", 1400); this.burst(o.x, o.y, "#ff6a3a", 40, 0.4, 1.2); this.ringFx(o.x, o.y, "#ff2a2a", 6, 800); } this.shake(700, 0.4); this.flashT = performance.now(); }
    else if (e.type==="bossIntro"){ const o = this.units.get(e.u.uid); if (o){ this.ringFx(o.x, o.y, "#ff3a3a", 4, 900); this.column(o.x, o.y, "#ff3a3a", 1500); } }
    else if (e.type==="bossDown"){ const x = e.u.x, y = e.u.y; this.column(x, y, "#ffe25a", 2000); for (let i=0;i<4;i++) setTimeout(()=>{ this.burst(x, y, ["#ffe25a","#ff8a3a","#ffffff","#ff5aa8"][i], 40, 0.5, 1.4); this.ringFx(x, y, "#ffe25a", 5+i*2, 700); }, i*220); this.shake(900, 0.5); this.focusOn(x, y, 1600); }
  },

  // ---------- フレーム ----------
  frame(){
    if (!this.ok || !this.mode) return;
    const now = performance.now(), dt = Math.min(0.05, (now-this.clock)/1000); this.clock = now;
    if (this.mode==="game") this.frameGame(now, dt); else if (this.mode==="show") this.frameShow(now, dt);
    // 汎用エフェクト
    this.fx = this.fx.filter(f => {
      const k = (now-f.t0)/f.life;
      if (k>=1){ f.end?.(); if (f.obj){ this.fxGroup.remove(f.obj); f.obj.traverse?.(n=>{ n.geometry?.dispose(); n.material?.dispose(); }); } if (f.dom) f.dom.remove(); return false; }
      f.upd(Math.max(0,k), dt); return true;
    });
    this.animateFog(dt);
    if (this.waterTex){ this.waterTex.offset.x = (now/9000)%1; this.waterTex.offset.y = (now/13000)%1; }
    if (this.motes){ const a = this.motes.geometry.attributes.position.array; for (let i=1;i<a.length;i+=3){ a[i] += dt*0.25; if (a[i]>4) a[i] = 0; } this.motes.geometry.attributes.position.needsUpdate = true; this.motes.position.set(this.camTarget.x, 0, this.camTarget.z); }
    if (this.stairs){ this.stairs.userData.beacon.rotation.y=now/900; this.stairs.userData.ring.scale.setScalar(1+Math.sin(now/300)*0.08); this.stairs.userData.beam.material.opacity = 0.1+Math.sin(now/400)*0.04; }
    for (const [,g] of this.itemObjs) g.userData.sprite.position.y = 0.38 + Math.sin(now/350 + g.position.x)*0.06;
    // ユニットのアニメーション
    const yaw = Math.atan2(this.camera.position.x - this.camTarget.x, this.camera.position.z - this.camTarget.z);
    for (const [id,o] of this.units){
      const k = Math.min(1, (now-o.t0)/135);
      if (k<1){ o.fx = o.sx + (o.x-o.sx)*k; o.fy = o.sy + (o.y-o.sy)*k; } else { o.fx = o.x; o.fy = o.y; }
      let ox = 0, oz = 0, oy = k<1 ? Math.sin(k*Math.PI)*0.12 : 0;
      if (o.lunge){ const lk = (now-o.lunge.t0)/180; if (lk>=1) o.lunge = null; else { const s = Math.sin(lk*Math.PI)*0.35; ox = o.lunge.dx*s; oz = o.lunge.dy*s; } }
      const hk = (now-o.hit)/260;
      if (hk<1){ ox += Math.sin(hk*40)*0.06*(1-hk); o.mat.color.setRGB(1, 0.45+hk*0.55, 0.45+hk*0.55); } else o.mat.color.setRGB(1,1,1);
      const asleep = o.u.status && (o.u.status.sleep || o.u.status.frz || o.u.status.stiff);
      const bob = asleep ? 0 : Math.sin(now/420 + o.phase)*0.025;
      o.group.position.set(o.fx+ox, 0, o.fy+oz);
      // 板は垂直に立て(壁にめり込まない)、カメラの俯角ぶん縦に伸ばして見た目を元の絵に近づける
      o.boardPivot.rotation.set(0, yaw, asleep ? 0.25 : 0);
      const comp = this.vcomp || 1;
      const bs = o.bossScale || 1;
      o.board.scale.set(o.w * o.flip * bs, o.h * comp * bs, 1); o.board.position.y = o.h*comp*bs/2;
      if (o.aura){ o.aura.rotation.y += dt*1.5; o.aura.scale.setScalar(1 + Math.sin(now/300)*0.08); if (now > (o.nextAura||0)){ o.nextAura = now + 220; this.burst(o.fx, o.fy, "#ff5a3a", 3, 0.2, 0.25); } }
      // フェード
      o.alpha += ((o.vis ? 1 : 0) - o.alpha) * Math.min(1, dt*8);
      if (!o.vis && o.alpha < 0.02){ o.group.visible = false; }
      o.mat.opacity = o.alpha; o.label.material.opacity = o.alpha; o.ring.material.opacity = 0.85*o.alpha; o.shadow.material.opacity = 0.35*o.alpha; o.arrow.material.opacity = o.alpha; o.arrowPivot.children[0].material.opacity = 0.6*o.alpha;
      if (o.shieldMesh) o.shieldMesh.material.opacity = (0.18 + Math.sin(now/200)*0.05) * o.alpha;
      // 向き矢印の脈動
      const ps = 1 + Math.sin(now/220 + o.phase)*0.06; o.arrowPivot.scale.set(ps,1,ps);
      // 状態異常の粒子
      if (o.vis && now > o.nextPart && o.u.status){ const st = o.u.status; o.nextPart = now + 700;
        if (st.sleep) this.zzz(o); else if (st.psn||st.tox||st.miasma) this.burst(o.fx, o.fy, "#c060ff", 4, 0.6, 0.15); else if (st.burn) this.burst(o.fx, o.fy, "#ff7a2a", 5, 0.4, 0.2); else if (st.para) this.burst(o.fx, o.fy, "#ffe94a", 4, 0.7, 0.4); else if (st.conf) this.burst(o.fx, o.fy, "#ffffff", 3, 1.1, 0.3); }
      o.board.scale.x = Math.abs(o.board.scale.x) * o.flip;
      o.boardPivot.position.y = oy + bob;
      if (o.u.status?.frz) o.mat.color.setRGB(0.6,0.85,1);
      o.label.position.y = o.h*(this.vcomp||1)*0.62 + 0.42 + oy;
      if (o.dying){ const dk = (now-o.dying)/450; if (dk>=1){ this.fxGroup.remove(o.group); this.units.delete(id); continue; } o.boardPivot.rotation.y += dk*10; o.group.scale.setScalar(1-dk); }
    }
    this.renderer.render(this.scene, this.camera);
  },
  frameGame(now, dt){
    if (!RUN || !RUN.map) return;
    const L = RUN.party[0], lo = this.units.get(L.uid);
    const tx = lo ? lo.fx : L.x, tz = lo ? lo.fy : L.y;
    const menuUp = !$("#modal").hidden && $("#modal").classList.contains("clear");
    const focusing = this.focus && now < this.focus.until;
    const want = focusing ? new THREE.Vector3(this.focus.x, 0, this.focus.y + 0.6) : new THREE.Vector3(tx, 0, tz + (menuUp ? 1.6 : 0));
    this.camTarget.lerp(want, 1 - Math.pow(0.001, dt));
    const pk = (now - (this.punch||0))/260; const punchZ = pk<1 ? 1 - Math.sin(pk*Math.PI)*0.07 : 1;
    const z = (focusing ? 0.7 : 1) * punchZ * this.zoom * (SAVE.settings.camDist || 1) * (this.camera.aspect < 0.8 ? 1.3 : 1);
    const off = new THREE.Vector3(0, 9.2*z, 6.4*z);
    this.camera.position.copy(this.camTarget).add(off);
    if (now < this.shakeT){ const a = this.shakeAmp * (this.shakeT-now)/500; this.camera.position.x += (Math.random()-0.5)*a; this.camera.position.y += (Math.random()-0.5)*a; }
    this.camera.lookAt(this.camTarget.x, 0.3, this.camTarget.z - 0.2);
    { const dy = this.camera.position.y - 0.5, dz = this.camera.position.z - this.camTarget.z; const pitch = Math.atan2(dy, Math.max(0.1,dz)); this.vcomp = Math.min(1.9, 1/Math.max(0.5, Math.cos(pitch))) ; }
    this.sun.position.set(this.camTarget.x - 6, 14, this.camTarget.z + 4); this.sun.target.position.copy(this.camTarget);
    this.lamp.position.set(tx, 1.6, tz);
    if (this.front){ const [dx,dy] = DIRS[L.dir]; this.front.position.set(tx+dx, 0.03, tz+dy); this.front.material.opacity = 0.35 + Math.sin(now/250)*0.12; this.front.visible = !preview; }
    if (this.cursor){ this.cursor.visible = !!this.hoverTile && !preview; if (this.hoverTile) this.cursor.position.set(this.hoverTile[0], 0.035, this.hoverTile[1]); }
    this.weatherFrame(now, dt);
    const lowHp = L.hp/L.maxhp; document.getElementById("map-wrap").classList.toggle("danger", lowHp <= 0.25);
    // プレビュー
    const m4 = new THREE.Matrix4();
    if (preview){ let i=0; for (const [x,y] of preview.tiles){ if (i>=400) break; m4.makeTranslation(x,0.03,y); this.prevMesh.setMatrixAt(i++,m4); } this.prevMesh.count = i; this.prevMesh.instanceMatrix.needsUpdate = true;
      let j=0; for (const t of preview.targets){ if (j>=40) break; m4.makeTranslation(t.x,0.05,t.y); this.tgtMesh.setMatrixAt(j++,m4); } this.tgtMesh.count = j; this.tgtMesh.instanceMatrix.needsUpdate = true; this.prevMesh.material.opacity = 0.3+Math.sin(now/180)*0.08; }
    else if (this.prevMesh){ this.prevMesh.count = 0; this.tgtMesh.count = 0; }
    if (this.dangerMesh){
      if (dangerTiles){ let i=0; for (const [x,y] of dangerTiles){ if (i>=700) break; m4.makeTranslation(x,0.04,y); this.dangerMesh.setMatrixAt(i++,m4); } this.dangerMesh.count = i; this.dangerMesh.instanceMatrix.needsUpdate = true; this.dangerMesh.material.opacity = 0.35 + Math.sin(now/110)*0.2; }
      else this.dangerMesh.count = 0;
    }
  },
  // ダンジョンの状態をシーンへ反映(ターン毎に呼ぶ)
  syncGame(){
    if (!this.ok || this.mode!=="game" || !RUN || !RUN.map) return;
    const R = RUN, m = R.map, L = R.party[0];
    if (this.mapRef !== m){
      this.mapRef = m;
      const th = THEMES[R.dg] || THEMES.beach;
      this.applyTheme(th);
      this.buildTerrain(m, th);
      this.siteMeshes=(m.sites||[]).map(site=>{
        const key="site-"+site.kind;
        if(!this.texCache[key]){
          const tex=new THREE.CanvasTexture(siteImage(site.kind));
          tex.encoding=THREE.sRGBEncoding;
          tex.magFilter=THREE.NearestFilter;
          this.texCache[key]=tex;
        }
        const mat=new THREE.MeshBasicMaterial({map:this.texCache[key],alphaTest:.5});
        const mesh=new THREE.Mesh(new THREE.PlaneGeometry(.98,.98),mat);
        mesh.rotation.x=-Math.PI/2;
        mesh.position.set(site.x,.009,site.y);
        this.world.add(mesh);
        return {site,mesh};
      });
      this.camTarget.set(L.x, 0, L.y);
      if (m.dark){ this.hemi.intensity *= 0.22; this.sun.intensity *= 0.15; this.lamp.intensity = 2.2; this.scene.fog.near = 9; this.scene.fog.far = 17; this.scene.fog.color.set("#05050a"); }
      else this.lamp.intensity = 0.35;
    }
    const sig = R.turn+":"+L.x+","+L.y+":"+m.seen.reduce?.length;
    const cuts = [{x:L.x, y:L.y, r:3}];
    for (const u of R.units) if (u!==L && u.hp>0 && (u.side!=="enemy" || inSight(L,u.x,u.y))) cuts.push({x:u.x, y:u.y, r:1});
    this.updateFog((x,y)=>m.seen[y*m.W+x], (x,y)=>inSight(L,x,y), cuts);
    for(const {site,mesh} of this.siteMeshes){
      mesh.visible=!site.hidden && !!m.seen[site.y*m.W+site.x];
      mesh.material.color.setScalar(inSight(L,site.x,site.y)?1:.46);
    }
    this.stairs.position.set(R.stairs.x, 0, R.stairs.y);
    this.stairs.visible = !!(m.seen[R.stairs.y*m.W+R.stairs.x] || m.stairsKnown);
    this.syncUnits(R.units, u => u.side!=="enemy" || inSight(L,u.x,u.y));
    this.syncItems(R.items, it => R.itemsKnown || (m.seen[it.y*m.W+it.x] && inSight(L,it.x,it.y)));
    this.syncTraps(R.traps, t => t.vis && m.seen[t.y*m.W+t.x]);
  },
  pickTile(ev){
    const r = this.canvas.getBoundingClientRect();
    const v = new THREE.Vector2(((ev.clientX-r.left)/r.width)*2-1, -((ev.clientY-r.top)/r.height)*2+1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(v, this.camera);
    // キャラの板を優先
    const boards = [...this.units.values()].filter(o=>o.group.visible).map(o=>o.board);
    const hit = ray.intersectObjects(boards, false)[0];
    if (hit){ for (const [,o] of this.units) if (o.board===hit.object) return [o.x, o.y]; }
    const p = new THREE.Vector3(); ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0), 0), p);
    return [Math.round(p.x), Math.round(p.z)];
  },

  // ---------- タイトル・拠点の背景 ----------
  showcase(container, ids){
    if (!this.mount(container, "show")) return;
    const W = 15, H = 11, t = new Array(W*H).fill(T_WALL);
    for (let y=2;y<H-2;y++) for (let x=2;x<W-2;x++) t[y*W+x] = T_FLOOR;
    t[5*W+4] = T_WATER; t[5*W+5] = T_WATER; t[6*W+4] = T_WATER;
    for (let x=0;x<W;x++){ t[5*W+x] = t[5*W+x]===T_WALL && (x<2||x>W-3) ? T_FLOOR : t[5*W+x]; }
    const keys = Object.keys(THEMES); const th = THEMES[keys[Math.floor(Math.random()*7)]];
    this.mapRef = null;
    this.applyTheme(th); this.scene.fog.near = 12; this.scene.fog.far = 30;
    this.buildTerrain({W,H,t}, th, {noStairs:true});
    this.stairs = null; this.front.visible = false; this.cursor.visible = false;
    this.updateFog(()=>true, ()=>true); this.animateFog(0, true);
    this.lamp.intensity = 0;
    const fake = ids.slice(0,7).map((cid,i)=>({uid:"show"+i, cid, side:i%3===2?"enemy":"party", x:3+((i*3)%9), y:3+((i*2)%5), dir:4, hp:1, maxhp:1, lv:1, status:{}}));
    for (const [,o] of this.units) this.fxGroup.remove(o.group); this.units.clear();
    for (const u of fake){ const o = this.makeUnit(u); o.label.visible = false; o.arrowPivot.visible = false; this.units.set(u.uid, o); }
    this.showT0 = performance.now(); this.camTarget.set(W/2-0.5, 0, H/2-0.5);
  },
  frameShow(now, dt){
    const a = (now-this.showT0)/14000;
    const r = 9;
    this.camera.position.set(this.camTarget.x + Math.sin(a)*r, 5.2, this.camTarget.z + Math.cos(a)*r);
    this.camera.lookAt(this.camTarget.x, 0.6, this.camTarget.z);
    this.vcomp = 1.35;
    this.sun.position.set(this.camTarget.x-6, 14, this.camTarget.z+4); this.sun.target.position.copy(this.camTarget);
    // ときどき跳ねる
    for (const [,o] of this.units){ if (Math.random()<0.004) o.t0 = now, o.sx = o.x, o.sy = o.y; o.flip = Math.sin(a*3+o.phase)>0?1:-1; }
  },
  stop(){ this.mode = null; if (this.layer) this.layer.innerHTML = ""; this.fx = []; this.clearGroup(this.fxGroup); this.units.clear(); },
};
function roundRect(g, x, y, w, h, r){ g.beginPath(); g.moveTo(x+r,y); g.arcTo(x+w,y,x+w,y+h,r); g.arcTo(x+w,y+h,x,y+h,r); g.arcTo(x,y+h,x,y,r); g.arcTo(x,y,x+w,y,r); g.closePath(); }
function levelColorRaw(lv){ if (!RUN) return "#fff"; const d = lv - RUN.party[0].lv; return d>=5?"#ff5a5a":d>=2?"#ffb04a":d<=-5?"#9ab8ff":"#ffffff"; }
