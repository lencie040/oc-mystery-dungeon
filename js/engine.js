// ダンジョン生成・戦闘・AI
const CHARS = {}; for (const c of CHAR_DATA) CHARS[c.id] = c;
const LEARNSETS = {}; function learnset(id){ return LEARNSETS[id] ||= buildLearnset(CHARS[id]); }
const DIRS = [[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]];
const rnd = n => Math.floor(Math.random()*n);
const chance = p => Math.random()*100 < p;
const pick = a => a[rnd(a.length)];
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const T_WALL=0, T_FLOOR=1, T_WATER=2;

let RUN = null; // 現在の冒険
let UIH = { log(){}, onEvent(){}, ask(){} }; // UIフック

// ---------- ステータス ----------
function calcStats(cid, lv, mul=1){
  const [H,A,B,C,D,S] = CHARS[cid].st;
  const f = x => Math.floor(((2*x+31)*lv/100 + 5) * mul);
  return {maxhp: Math.floor(((2*H+31)*lv/100 + lv + 10) * mul), a:f(A), b:f(B), c:f(C), d:f(D), s:f(S)};
}
const expFor = lv => Math.floor(lv*lv*lv*0.8);
function pickAbilSlot(cid, side){
  const slots = abilSlots(cid);
  if (!slots.length) return null;
  if (side==="enemy"){ const n = slots.filter(i=>i<2); return n.length ? pick(n) : null; }
  let sel = SAVE?.abilSel?.[cid] ?? slots[0];
  if (sel===2 && !dreamUnlocked(cid)) sel = slots[0];
  return slots.includes(sel) ? sel : slots[0];
}
function makeUnit(cid, lv, side, mul=1, slot){
  const st = calcStats(cid, lv, mul);
  const aslot = slot!==undefined ? slot : pickAbilSlot(cid, side);
  const hpm = (aslot!==null && abilOf(cid,aslot)?.fx.statMul?.hp) || 1;
  st.maxhp = Math.max(1, Math.round(st.maxhp*hpm));
  if (side!=="enemy") st.maxhp += 10; // 味方ボーナス(ポケダンの主人公補正相当)
  const ls = learnset(cid).filter(l => l.lv <= lv).slice(-4);
  return {uid: Math.random().toString(36).slice(2,9), cid, side, lv, exp: expFor(lv), mul, ...st, hp: st.maxhp,
    stg:{a:0,b:0,c:0,d:0,spd:0,acc:0,eva:0,mot:0}, status:{}, x:0, y:0, dir:4,
    moves: ls.map(l => ({name:l.name, pp:MOVES[l.name].pp, max:MOVES[l.name].pp, on:true})),
    tactic:"follow", lastMove:null, boost:0, abil: aslot===null ? null : {slot:aslot}, af:{}, shield:0};
}
const unitName = u => CHARS[u.cid].name;
// 相方(名前指定)が同じ陣営にいるか
function hasPartner(u, name){ if (!RUN) return false; const list = u.side==="enemy" ? RUN.units.filter(x=>x.side==="enemy"&&x.hp>0) : RUN.party; return list.some(x=>x!==u && x.hp>0 && CHARS[x.cid].name.includes(name)); }
function stageMul(s){ return s>=0 ? (2+s)/2 : 2/(2-s); }
function accMul(s){ return s>=0 ? (3+s)/3 : 3/(3-s); }
function abilStatMul(u, k){
  const f = afx(u); let m = 1;
  if (f.statMul && f.statMul[k]) m *= f.statMul[k];
  if (f.weatherCond && f.weatherCond.statMul && RUN?.weather===f.weatherCond.w) m *= f.weatherCond.statMul[k] || 1;
  if (f.marvel && k==="b" && Object.keys(u.status).some(s=>STATUS_NAME[s])) m *= 1.5;
  if (f.hpAbove && k==="c" && u.hp >= u.maxhp*f.hpAbove.th) m *= f.hpAbove.c;
  if (f.partner && hasPartner(u, f.partner.name)) m *= f.partner.statMul[k] || 1;
  if (u.af?.stack && u.af.stack[k]) m *= u.af.stack[k];
  if (f.allyBoost && RUN && (k==="a"||k==="c"||k==="s")){ const mate = RUN.party[1]; if (mate && mate!==u && u.side!=="enemy") return m * (1 + f.allyBoost * mate[k]/Math.max(1,u[k])); }
  return m;
}
function effStat(u, k, ignoreStages){
  const sk = ignoreStages ? 0 : u.stg[k], mk = ignoreStages ? 0 : u.stg.mot;
  let v = u[k] * stageMul(sk) * (1 + 0.1*mk) * abilStatMul(u, k);
  if ((k==="a"||k==="c") && u.boost) v *= 1 + 0.25*u.boost;
  if (k==="a" && u.status.burn) v *= 0.5;
  return Math.max(1, v);
}
function speedActs(u, turn){
  const f = afx(u);
  let s = u.stg.spd + (u.status.quick?1:0) - (u.status.slow?1:0) - (u.status.para?1:0) + (f.weatherCond?.spd && RUN?.weather===f.weatherCond.w ? 1 : 0);
  s = clamp(s, -1, 2);
  if (s < 0) return turn%2 ? 0 : 1;
  return s+1;
}

// ---------- マップ生成 ----------
function genFloor(){
  const R = RUN, D = DIFFS[R.diff];
  const bi = bossFloorInfo(R);
  if (bi) return genBossFloor(bi);
  R.boss = null;
  const W = 52, H = 34;
  R.stairs = {x:0,y:0}; R.leaderActs = 1; R.itemsKnown = false; R.floorReady = false;
  { const dgid = R.dg, r0 = Math.random(); const bias = {beach:"sun",forest:"rain",hill:"storm",trench:"rain",sanctum:"sun",kitchen:"sun",void:"storm",end:"snow"}[dgid];
    R.weather = r0<0.5 ? null : r0<0.7 && bias ? bias : pick(["sun","rain","snow","storm"]); }
  for (const p of R.party){ p.af = {}; p.shield = 0; }
  const t = new Array(W*H).fill(T_WALL), room = new Array(W*H).fill(-1);
  const rooms = [];
  const fl = R.floor;
  let kind = "normal";
  const r = Math.random();
  if (fl>1 && r < D.maze) kind = "maze";
  else if (fl>2 && r < D.maze + 0.06) kind = "big";
  if(kind==="normal" && fl>1 && chance(40)){
    kind=pick(D.mhChance && fl>2 ? Object.keys(FLOOR_NAMES) : ["line","cross","ring"]);
  }
  const dark = fl>1 && Math.random() < D.dark;
  const set = (x,y,v) => { if (x>0&&y>0&&x<W-1&&y<H-1) t[y*W+x] = v; };
  if(FLOOR_NAMES[kind]) carveLayout(kind,rooms,set);
  else if (kind === "big"){
    const rm = {x:3,y:3,w:W-6,h:H-6,id:0}; rooms.push(rm);
  } else {
    const cols = kind==="maze" ? 5 : 4, rows = kind==="maze" ? 3 : 3;
    const cw = Math.floor((W-2)/cols), chh = Math.floor((H-2)/rows);
    const cells = [];
    for (let j=0;j<rows;j++) for (let i=0;i<cols;i++){
      const isRoom = kind==="maze" ? Math.random()<0.35 : Math.random()<0.82;
      const cx0 = 1+i*cw, cy0 = 1+j*chh;
      if (isRoom){
        const w = 4 + rnd(Math.max(1,cw-7)), h = 3 + rnd(Math.max(1,chh-6));
        const x = cx0 + 1 + rnd(Math.max(1,cw-w-2)), y = cy0 + 1 + rnd(Math.max(1,chh-h-2));
        const rm = {x,y,w,h,id:rooms.length}; rooms.push(rm); cells.push({i,j,room:rm, px:x+rnd(w), py:y+rnd(h)});
      } else {
        cells.push({i,j,room:null, px:cx0+2+rnd(Math.max(1,cw-4)), py:cy0+2+rnd(Math.max(1,chh-4))});
      }
    }
    if (rooms.length < 2){ const c = cells[0]; c.room = {x:c.px-2,y:c.py-1,w:4,h:3,id:rooms.length}; rooms.push(c.room); const c2 = cells[cells.length-1]; c2.room={x:c2.px-2,y:c2.py-1,w:4,h:3,id:rooms.length}; rooms.push(c2.room); }
    // 全域木 + 追加ループ
    const idx = (i,j) => j*cols+i, conn = new Set(), visited = new Set([0]);
    const edges = [];
    const addEdge = (a,b) => { const k = a<b?a+"-"+b:b+"-"+a; if (!conn.has(k)){ conn.add(k); edges.push([a,b]); } };
    while (visited.size < cells.length){
      const from = pick([...visited]); const c = cells[from];
      const nb = [[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dy])=>[c.i+dx,c.j+dy]).filter(([i,j])=>i>=0&&j>=0&&i<cols&&j<rows).map(([i,j])=>idx(i,j)).filter(n=>!visited.has(n));
      if (!nb.length) continue;
      const n = pick(nb); visited.add(n); addEdge(from,n);
    }
    const loops = kind==="maze" ? 6 : 2 + rnd(3);
    for (let k=0;k<loops;k++){ const a = rnd(cells.length); const c = cells[a]; const [dx,dy] = pick([[1,0],[0,1]]); if (c.i+dx<cols && c.j+dy<rows) addEdge(a, idx(c.i+dx,c.j+dy)); }
    for (const rm of rooms) for (let y=rm.y;y<rm.y+rm.h;y++) for (let x=rm.x;x<rm.x+rm.w;x++) set(x,y,T_FLOOR);
    for (const [a,b] of edges){
      const A = cells[a], B = cells[b];
      let x = A.px, y = A.py; const tx = B.px, ty = B.py;
      const horizFirst = Math.random()<0.5;
      const mid = horizFirst ? Math.floor((x+tx)/2) : Math.floor((y+ty)/2);
      if (horizFirst){ while (x!==mid){ set(x,y,T_FLOOR); x+=Math.sign(mid-x);} while (y!==ty){ set(x,y,T_FLOOR); y+=Math.sign(ty-y);} while (x!==tx){ set(x,y,T_FLOOR); x+=Math.sign(tx-x);} }
      else { while (y!==mid){ set(x,y,T_FLOOR); y+=Math.sign(mid-y);} while (x!==tx){ set(x,y,T_FLOOR); x+=Math.sign(tx-x);} while (y!==ty){ set(x,y,T_FLOOR); y+=Math.sign(ty-y);} }
      set(tx,ty,T_FLOOR);
    }
    // 行き止まりの通路(迷路階は多め)
    const dead = kind==="maze" ? 8 : 2;
    for (let k=0;k<dead;k++){
      let x = 2+rnd(W-4), y = 2+rnd(H-4), tries=0;
      while (t[y*W+x]!==T_FLOOR && tries++<200){ x = 2+rnd(W-4); y = 2+rnd(H-4); }
      const [dx,dy] = pick([[1,0],[-1,0],[0,1],[0,-1]]);
      for (let s=0;s<4+rnd(8);s++){ x+=dx; y+=dy; if (x<2||y<2||x>W-3||y>H-3) break; set(x,y,T_FLOOR); }
    }
  }
  for (const rm of rooms) for (let y=rm.y;y<rm.y+rm.h;y++) for (let x=rm.x;x<rm.x+rm.w;x++){ t[y*W+x] = T_FLOOR; room[y*W+x] = rm.id; }
  const map = {W,H,t,room,rooms,seen:new Array(W*H).fill(0),kind,dark};
  // 水たまり(部屋の内側のみ・連結性を壊さない)
  if (Math.random() < 0.35) for (const rm of rooms){
    if (rm.w<6||rm.h<5||Math.random()<0.5) continue;
    const wx = rm.x+1+rnd(rm.w-3), wy = rm.y+1+rnd(rm.h-3), ww = 1+rnd(Math.min(4,rm.w-wx+rm.x-1)), wh = 1+rnd(Math.min(3,rm.h-wy+rm.y-1));
    const backup = t.slice();
    for (let y=wy;y<wy+wh;y++) for (let x=wx;x<wx+ww;x++) t[y*W+x] = T_WATER;
    if (!connected(map)) for (let i=0;i<t.length;i++) t[i] = backup[i];
  }
  R.map = map; R.items = []; R.traps = []; R.floorTurn = 0; R.mhTriggered = false;
  const used = new Set();
  const randFloor = (inRoom=true, avoid=true) => {
    for (let k=0;k<500;k++){
      const rm = pick(rooms); const x = rm.x+rnd(rm.w), y = rm.y+rnd(rm.h);
      if (!inRoom){ /* 通路も可 */ }
      if (t[y*W+x]!==T_FLOOR) continue;
      if (avoid && used.has(x+","+y)) continue;
      used.add(x+","+y); return [x,y];
    }
    return [rooms[0].x, rooms[0].y];
  };
  [R.stairs.x, R.stairs.y] = randFloor();
  // 味方配置
  const party = R.party;
  const [sx,sy] = randFloor();
  const lead = party[0]; lead.x = sx; lead.y = sy;
  R.units = [];
  for (const u of party){
    if (u !== lead){ const p = freeNear(sx,sy,true); if (!p) continue; u.x = p[0]; u.y = p[1]; }
    used.add(u.x+","+u.y); R.units.push(u);
  }
  // 敵
  const nEnemy = 3 + rnd(3) + Math.floor(fl/6);
  for (let i=0;i<nEnemy;i++){ const [x,y] = randFloor(); spawnEnemy(x,y); }
  // 道具
  const nItem = Math.round((3 + rnd(4)) * D.itemMul);
  for (let i=0;i<nItem;i++){ const [x,y] = randFloor(); R.items.push({x,y,...randomItem()}); }
  // ワナ
  const nTrap = Math.round((2 + rnd(3) + fl/5) * D.trapCount);
  for (let i=0;i<nTrap;i++){ const [x,y] = randFloor(); R.traps.push({x,y,k:pick(Object.keys(TRAPS)), vis:D.trapsVisible}); }
  // モンスターハウス
  R.mh = null;
  if (fl>1 && rooms.length>1 && Math.random() < D.mhChance){
    const cand = rooms.filter(rm => !(lead.x>=rm.x&&lead.x<rm.x+rm.w&&lead.y>=rm.y&&lead.y<rm.y+rm.h) && rm.w*rm.h>=16);
    if (cand.length) R.mh = pick(cand).id;
  }
  if(kind==="split") R.mh=1-roomAt(lead.x,lead.y);
  placeSites();
  if (D.autoMapStairs) map.stairsKnown = true;
  R.floorReady = true;
  for (const u of [...R.units]) onEnterAbility(u, true);
  updateSeen();
}
function connected(map){
  const {W,H,t} = map; let start=-1, total=0;
  for (let i=0;i<t.length;i++) if (t[i]===T_FLOOR){ total++; if (start<0) start=i; }
  const seen = new Uint8Array(W*H); const q=[start]; seen[start]=1; let c=0;
  while (q.length){ const i=q.pop(); c++; const x=i%W, y=(i/W)|0; for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const j=(y+dy)*W+x+dx; if (!seen[j] && t[j]===T_FLOOR){ seen[j]=1; q.push(j);} } }
  return c===total;
}
function randomItem(){
  const R = RUN;
  if (Math.random()<0.18) return {id:"gold", n: (10+rnd(40)) * (1+Math.floor(R.floor/3))};
  const pool = Object.entries(ITEMS); let tot = pool.reduce((s,[,v])=>s+v.w,0), r = Math.random()*tot;
  for (const [id,v] of pool){ r -= v.w; if (r<=0) return v.stack ? {id, n:3+rnd(6)} : {id}; }
  return {id:"apple"};
}
function enemyPool(){
  const R = RUN; if (R.pool) return R.pool;
  const dg = DUNGEONS.find(d=>d.id===R.dg);
  let pool = CHAR_DATA.filter(c => !dg.types || c.types.some(t => dg.types.includes(t)));
  if (pool.length < 15) pool = pool.concat(CHAR_DATA.filter(c=>!pool.includes(c)).sort(()=>Math.random()-0.5).slice(0, 15-pool.length));
  pool = pool.map(c => ({id:c.id, tot:c.st.reduce((a,b)=>a+b,0)})).sort((a,b)=>a.tot-b.tot);
  // ラン毎にランダムな部分集合を使い、遭遇を毎回変える
  const keep = pool.filter(()=>Math.random()<0.7);
  R.pool = (keep.length>=10 ? keep : pool).map(p=>p.id);
  return R.pool;
}
function spawnEnemy(x,y,opts={}){
  const R = RUN, D = DIFFS[R.diff], dg = DUNGEONS.find(d=>d.id===R.dg);
  const pool = enemyPool();
  const prog = (R.floor-1)/Math.max(1,dg.floors-1);
  const center = Math.floor(prog*(pool.length-1));
  const span = Math.max(4, Math.floor(pool.length*0.35));
  const i = clamp(center - Math.floor(span/2) + rnd(span), 0, pool.length-1);
  const lv = clamp(Math.round(dg.lv + (R.floor-1)*dg.step + D.enemyLv*Math.min(1,(R.floor-1)/3) + rnd(3)-1 + (opts.lvAdd||0)), 1, 100);
  const u = makeUnit(pool[i], lv, "enemy", D.enemyMul);
  u.x = x; u.y = y; u.dir = rnd(8);
  if (D.fastEnemy && Math.random()<D.fastEnemy) u.stg.spd = 1;
  if (opts.sleep) u.status.sleep = 999;
  R.units.push(u);
  if (R.floorReady && !opts.noAbil) onEnterAbility(u);
  return u;
}

// ---------- 位置・視界 ----------
const tileAt = (x,y) => { const m = RUN.map; return (x<0||y<0||x>=m.W||y>=m.H) ? T_WALL : m.t[y*m.W+x]; };
const roomAt = (x,y) => { const m = RUN.map; return (x<0||y<0||x>=m.W||y>=m.H) ? -1 : m.room[y*m.W+x]; };
const unitAt = (x,y) => RUN.units.find(u => u.x===x && u.y===y && u.hp>0);
function canWalk(u, x, y){
  const t = tileAt(x,y);
  if (t===T_WALL) return false;
  if (t===T_WATER) return CHARS[u.cid].types.some(tp => tp==="水"||tp==="飛");
  return true;
}
function canStep(u, dx, dy){
  const nx=u.x+dx, ny=u.y+dy;
  if (!canWalk(u,nx,ny)) return false;
  if (dx && dy && (tileAt(u.x+dx,u.y)===T_WALL || tileAt(u.x,u.y+dy)===T_WALL)) return false; // 角抜け不可
  return true;
}
function freeNear(x,y,walkOnly){
  for (let r=1;r<4;r++) for (let dy=-r;dy<=r;dy++) for (let dx=-r;dx<=r;dx++){
    const nx=x+dx, ny=y+dy; if (tileAt(nx,ny)!==T_FLOOR || unitAt(nx,ny)) continue; return [nx,ny];
  }
  return null;
}
function inSight(viewer, x, y){
  const m = RUN.map;
  const r = roomAt(viewer.x, viewer.y);
  const rad = m.dark ? 2 : 1;
  if (!m.dark && r>=0){
    const rm = m.rooms[r];
    if (x>=rm.x-1 && x<=rm.x+rm.w && y>=rm.y-1 && y<=rm.y+rm.h) return true;
  }
  return Math.abs(x-viewer.x)<=rad && Math.abs(y-viewer.y)<=rad;
}
function updateSeen(){
  const R = RUN, m = R.map, L = R.party[0];
  for (let y=L.y-3;y<=L.y+3;y++) for (let x=L.x-3;x<=L.x+3;x++) if (x>=0&&y>=0&&x<m.W&&y<m.H&&inSight(L,x,y)) m.seen[y*m.W+x]=1;
  const r = roomAt(L.x,L.y);
  if (r>=0 && !m.dark){ const rm=m.rooms[r]; for (let y=rm.y-1;y<=rm.y+rm.h;y++) for (let x=rm.x-1;x<=rm.x+rm.w;x++) if (x>=0&&y>=0&&x<m.W&&y<m.H) m.seen[y*m.W+x]=1; }
  if (m.seen[R.stairs.y*m.W+R.stairs.x]) m.stairsKnown = true;
  for (const t of R.traps) if (!t.vis && Math.abs(t.x-L.x)<=0 && Math.abs(t.y-L.y)<=0) t.vis = true;
}
const visibleToParty = (x,y) => inSight(RUN.party[0], x, y);

// ---------- 経路探索 ----------
function bfsStep(u, tx, ty, maxD=60, ignoreUnits=false){
  const m = RUN.map, W = m.W;
  const start = u.y*W+u.x, goal = ty*W+tx;
  if (start===goal) return null;
  const prev = new Int32Array(W*m.H).fill(-1); prev[start]=start;
  const q=[start]; let head=0, found=false;
  while (head<q.length){
    const i=q[head++]; if (i===goal){ found=true; break; }
    const x=i%W, y=(i/W)|0;
    for (const [dx,dy] of DIRS){
      const nx=x+dx, ny=y+dy, j=ny*W+nx;
      if (prev[j]!==-1) continue;
      if (!canWalk(u,nx,ny)) continue;
      if (dx&&dy&&(tileAt(x+dx,y)===T_WALL||tileAt(x,y+dy)===T_WALL)) continue;
      if (!ignoreUnits && j!==goal){ const o = unitAt(nx,ny); if (o && o!==u) continue; }
      prev[j]=i; q.push(j);
    }
  }
  if (!found) return null;
  let c = goal; while (prev[c]!==start) c = prev[c];
  return [c%W - u.x, ((c/W)|0) - u.y];
}

// ---------- 技の範囲 ----------
function moveTiles(u, mv, dir=u.dir){
  const [dx,dy] = DIRS[dir], out = [];
  const diagBlocked = (x,y,ddx,ddy) => ddx&&ddy&&(tileAt(x+ddx,y)===T_WALL||tileAt(x,y+ddy)===T_WALL);
  const line = (n, pierce) => {
    let x=u.x, y=u.y;
    for (let i=0;i<n;i++){
      if (diagBlocked(x,y,dx,dy)) break;
      x+=dx; y+=dy; if (tileAt(x,y)===T_WALL) break;
      out.push([x,y]);
      if (!pierce && unitAt(x,y)) break;
    }
  };
  switch (mv.range){
    case "F": line(1); break;
    case "F2": line(2); break;
    case "L": line(10); break;
    case "P": line(10,true); break;
    case "W": for (const d of [dir,(dir+1)%8,(dir+7)%8]){ const [ex,ey]=DIRS[d]; if (!diagBlocked(u.x,u.y,ex,ey) && tileAt(u.x+ex,u.y+ey)!==T_WALL) out.push([u.x+ex,u.y+ey]); } break;
    case "A": for (const [ex,ey] of DIRS) if (tileAt(u.x+ex,u.y+ey)!==T_WALL) out.push([u.x+ex,u.y+ey]); break;
    case "R": case "T": {
      const r = roomAt(u.x,u.y);
      if (r>=0 && !RUN.map.dark){ const rm = RUN.map.rooms[r]; for (let y=rm.y-1;y<=rm.y+rm.h;y++) for (let x=rm.x-1;x<=rm.x+rm.w;x++) if (tileAt(x,y)!==T_WALL) out.push([x,y]); }
      else for (let y=u.y-2;y<=u.y+2;y++) for (let x=u.x-2;x<=u.x+2;x++) if (tileAt(x,y)!==T_WALL) out.push([x,y]);
      break; }
    case "S": out.push([u.x,u.y]); break;
  }
  return out;
}
const isFoe = (a,b) => (a.side==="enemy") !== (b.side==="enemy");
function moveTargets(u, mv, dir=u.dir){
  const tiles = moveTiles(u, mv, dir);
  if (mv.range==="S") return [u];
  const res = [];
  for (const [x,y] of tiles){
    const o = unitAt(x,y); if (!o) continue;
    if (mv.range==="T"){ if (!isFoe(u,o)) res.push(o); }
    else if (isFoe(u,o)) res.push(o);
  }
  if (mv.range==="T" && !res.includes(u)) res.push(u);
  return res;
}

// ---------- ダメージ ----------
function refStat(lv){ return Math.floor((2*80+31)*lv/100+5); }
function moveType(u, mv){ const f = afx(u); return (f.skin && mv.type==="無") ? f.skin.to : mv.type; }
const isContact = mv => mv.contact || (mv.cat==="物理" && (mv.range==="F"||mv.range==="W")) || mv.name==="通常攻撃";
function calcDamage(u, t, mv, opts={}){
  const lvf = 2*u.lv/5 + 2;
  const fu = afx(u), ft = afx(t);
  const ign = !!fu.ignoreStages;
  const mtype = moveType(u, mv);
  let A, Dv, pow = mv.pow;
  switch (mv.cat){
    case "物理": A = effStat(u,"a"); Dv = effStat(t,"b",ign); break;
    case "特殊": A = effStat(u,"c"); Dv = effStat(t,"d",ign); break;
    case "虚空": A = Math.max(effStat(u,"a"),effStat(u,"c")); Dv = refStat(t.lv) * (1 + 0.25*Math.max(0,t.stg.mot)) / (t.mul||1) * 1.0; pow = mv.pow*38; break;
    case "反質": A = Math.max(effStat(u,"a"),effStat(u,"c")); Dv = Math.max(effStat(t,"b"),effStat(t,"d")); break;
    case "封印": A = Math.max(effStat(u,"a"),effStat(u,"c")); Dv = effStat(t,"s"); break;
    default: A = effStat(u,"a"); Dv = effStat(t,"b");
  }
  if (mv.name==="通常攻撃"||mv.name==="わるあがき"){ A = Math.max(effStat(u,"a"),effStat(u,"c")*0.8); }
  // --- 特性: 威力補正 ---
  if (fu.skin && mv.type==="無") pow *= fu.skin.m;
  if (fu.flatPow && mv.name!=="通常攻撃") pow += fu.flatPow;
  if (fu.rhythm && !opts.noCrit && mv.name!=="通常攻撃") pow += 5 + rnd(3)*5;
  let dmg = (lvf*pow*A/Dv)/50 + 2;
  const types = t.addType ? [...CHARS[t.cid].types, t.addType] : CHARS[t.cid].types;
  let tm = typeMul(mtype, types);
  if (tm===0 && fu.noImmune) tm = 0.7;
  const stab = mtype && (CHARS[u.cid].types.includes(mtype) || u.addType===mtype) ? (fu.stab || 1.5) : 1;
  dmg *= tm * stab;
  let am = 1;
  if (fu.typePow && fu.typePow[mtype]) am *= fu.typePow[mtype];
  if (fu.catPow && fu.catPow[mv.cat]) am *= fu.catPow[mv.cat];
  if (fu.superMul && tm>1) am *= fu.superMul;
  if (fu.effPow && (mv.eff.st||mv.eff.tgt||mv.eff.flinch)) am *= fu.effPow;
  if (fu.recoilPow && mv.eff.recoil) am *= fu.recoilPow;
  if (fu.vsStatus && (t.status.psn||t.status.tox)) am *= fu.vsStatus.m;
  if (fu.vsLowerLv && t.lv < u.lv) am *= fu.vsLowerLv;
  if (fu.lowHp?.pow && u.hp <= u.maxhp*fu.lowHp.th && (!fu.lowHp.types || fu.lowHp.types.includes(mtype))) am *= fu.lowHp.pow;
  if (fu.dealtMul) am *= fu.dealtMul;
  if (fu.untilHit && (u.af.hitsTaken||0) < fu.untilHit.hits && (!fu.untilHit.cat || mv.cat===fu.untilHit.cat)) am *= fu.untilHit.m;
  if (fu.revenge && u.af.revenge) am *= fu.revenge;
  if (mtype==="妖" && t.af?.fairyWeak >= RUN.turn) am *= 2;
  if (u.af.boost3) am *= 3;
  // 天気
  const W = RUN?.weather;
  if (W==="rain"){ if (mtype==="水") am *= 1.2; if (mtype==="炎") am *= 0.8; }
  if (W==="sun"){ if (mtype==="炎") am *= 1.2; if (mtype==="水") am *= 0.8; }
  if (W==="snow" && mtype==="氷") am *= 1.2;
  if (W==="storm" && mtype==="電") am *= 1.2;
  // 受け手の特性
  if (!fu.pierce){
    if (ft.resist && ft.resist.types.includes(mtype)) am *= ft.resist.m;
    if (ft.takenMul) am *= ft.takenMul;
    if (ft.fullHpHalf && t.hp>=t.maxhp) am *= 0.5;
    if (ft.untilActHalf && !t.af.acted) am *= 0.5;
    if (ft.physTaken && mv.cat==="物理") am *= ft.physTaken;
    if (ft.specTaken && mv.cat==="特殊") am *= ft.specTaken;
    if (ft.contactTaken && isContact(mv)) am *= ft.contactTaken;
    if (ft.weakFire && mtype==="炎") am *= ft.weakFire;
    if (ft.superTaken && tm>1) am *= ft.superTaken;
  }
  if (mv.range==="R" || mv.range==="A" || mv.range==="W") am *= 0.75; // 範囲技の分散補正
  if (u.boss) am *= 0.8; // ボスは手数が多いぶん一撃は控えめ
  dmg *= am;
  let crate = (mv.eff.crit ? 0.25 : 0.0625) * (fu.critMul||1) + (fu.konshin||0)/100;
  if (fu.partner?.crit && hasPartner(u, fu.partner.name)) crate = Math.max(crate, fu.partner.crit);
  if ((fu.firstKonshin && !u.af.firstHitDone) || u.af.konshinAll) crate = 1;
  const crit = !opts.noCrit && Math.random() < crate;
  if (crit) dmg *= (fu.konshin || fu.firstKonshin || u.af.konshinAll) ? 2 : 1.5;
  dmg *= opts.fixedRand ? 0.925 : 0.85 + Math.random()*0.15;
  if (u.side!=="enemy" && RUN.diff===1) dmg *= 1.1;
  if (u.side==="enemy" && t.side!=="enemy") dmg *= DIFFS[RUN.diff].dmgIn;
  if (!fu.pierce && ft.immuneTypes && ft.immuneTypes.includes(mtype)) tm = 0;
  if (fu.cantHit && types.includes(fu.cantHit)) tm = 0;
  return {dmg: tm===0 ? 0 : Math.max(1, Math.floor(dmg)), tm, crit};
}
function estDamage(u, t, mv){ return calcDamage(u,t,mv,{noCrit:true,fixedRand:true}); }

// ---------- 行動実行 ----------
function log(msg, cls){ UIH.log(msg, cls); }
function fx(x,y,text,color){ UIH.onEvent({type:"pop",x,y,text,color}); }
function setStage(t, k, d, byFoe){
  const f = afx(t);
  if (d<0 && byFoe && f.noDrop && f.noDrop.includes(k)){ abilLog(t, `${STAT_NAME[k]}は下がらない！`); return; }
  if (f.stageBoost) d = d>0 ? d+ (d>=1 && chance(30) ? 1 : 0) : d;
  const cap = f.stageCap || (k==="mot"?4:6);
  const before = t.stg[k]; t.stg[k] = clamp(before+d, -cap, cap);
  if (d<0 && byFoe && f.defiant && t.stg[k]!==before){ abilLog(t, "負けん気でこうげきが上がった！"); t.stg.a = clamp(t.stg.a+f.defiant,-6,6); }
  if (d>0 && t.stg[k]!==before && RUN) for (const o of RUN.units){ if (o!==t && o.hp>0 && isFoe(o,t) && afx(o).copyBuff && inSight(o,t.x,t.y) && o.stg[k]!==undefined){ o.stg[k] = clamp(o.stg[k]+d,-6,6); abilLog(o, `${STAT_NAME[k]}を真似して上げた！`); } }
  if (t.stg[k]===before){ log(`${unitName(t)}の${STAT_NAME[k]}はもう変わらない！`); return; }
  log(`${unitName(t)}の${STAT_NAME[k]}が${Math.abs(d)>1?"ぐーんと":""}${d>0?"上がった":"下がった"}！`, d>0?"buff":"debuff");
}
function inflict(t, st){
  if (t.hp<=0) return;
  if (st==="flinch"){ t.status.flinch = 1; return; }
  if (t.status[st]) return;
  if (t.boss && ["sleep","frz","stiff","flinch","conf","slow"].includes(st)){ if (st==="flinch" || chance(60)){ log(`${unitName(t)}には効かなかった！`,"dim"); return; } }
  const fi = afx(t);
  if (fi.immuneStatus && fi.immuneStatus.includes(st)){ abilLog(t, `${STATUS_NAME[st]||st}にならない！`); return; }
  if (fi.weatherCond?.cure && RUN?.weather===fi.weatherCond.w && STATUS_NAME[st]) return;
  const types = CHARS[t.cid].types;
  if ((st==="psn"||st==="tox") && types.some(x=>x==="毒"||x==="鋼")) return;
  if (st==="burn" && types.includes("炎")) return;
  if (st==="frz" && types.includes("氷")) return;
  if (st==="para" && types.includes("電")) return;
  const dur = {psn:20,tox:20,burn:15,para:12,sleep:3+rnd(4),conf:5+rnd(3),frz:8,stiff:3,miasma:12,mummy:3,slow:10,quick:12}[st] || 8;
  t.status[st] = t.boss ? Math.max(1, Math.ceil(dur/2)) : dur; if (st==="tox") t.toxN = 1;
  log(`${unitName(t)}は${STATUS_NAME[st]||st}状態になった！`, "debuff");
}
function abilLog(u, msg){ if (!u.abil) return; const a = abilOf(u.cid, u.abil.slot); if (!RUN || (u.side==="enemy" && !visibleToParty(u.x,u.y))) return; log(`[${a.name}] ${unitName(u)}: ${msg}`, "abil"); UIH.onEvent({type:"abil", u, name:a.name}); }
function hpChange(t, d, src){
  if (d<0 && t.shield>0){ const used = Math.min(t.shield, -d); t.shield -= used; d += used; fx(t.x, t.y, "🛡"+used, "#9df"); if (t.shield<=0) log(`${unitName(t)}のシールドが割れた！`,"dim"); if (d===0) return; }
  if (d<0 && t.hp + d <= 0 && t.hp>0){
    const f = afx(t);
    if (f.sturdy && t.hp>=t.maxhp){ d = -(t.hp-1); abilLog(t, "こらえた！"); }
    else if (f.endure && !t.af.endured){ t.af.endured = true; d = -(t.hp-1); abilLog(t, "HP1で踏みとどまった！"); }
  }
  t.hp = clamp(t.hp + d, 0, t.maxhp);
  if (t.boss && t.hp>0 && d<0) bossPhaseCheck(t);
  fx(t.x, t.y, (d>0?"+":"")+d, d>0?"#6f6":"#fff");
  if (t.hp<=0) onFaint(t, src);
}
function useMove(u, mv, slot){
  const R = RUN;
  if (slot){ slot.pp--; }
  u.lastMove = mv.name;
  log(`${unitName(u)}の${mv.name}！`, u.side==="enemy"?"enemy":"ally");
  UIH.onEvent({type:"move", u, mv, tiles:moveTiles(u,mv)});
  u.af.acted = true;
  const targets = moveTargets(u, mv);
  if (!targets.length){ log("しかし、だれにも当たらなかった。","dim"); return; }
  u.af.missedAll = true;
  for (const t of targets) applyMoveTo(u, t, mv);
  const fu = afx(u);
  if (mv.cat!=="変化"){
    if (u.af.missedAll && fu.missAgain && !u.af.againUsed){ u.af.againUsed = true; u.af.extraAct = 1; abilLog(u, "もう一度行動できる！"); }
    if (u.af.missedAll && fu.onMiss) for (const [k,v] of Object.entries(fu.onMiss)) setStage(u,k,v);
    u.af.revenge = false; u.af.boost3 = false; u.af.firstHitDone = true;
    if (fu.afterCat && fu.afterCat.cat===mv.cat) for (const [k,v] of Object.entries(fu.afterCat.self)) setStage(u,k,v);
    if (fu.healOnAtkType && fu.healOnAtkType.types.includes(moveType(u,mv))) hpChange(u, Math.floor(u.maxhp*fu.healOnAtkType.r));
  }
  if (mv.eff.self && u.hp>0) for (const [k,v] of Object.entries(mv.eff.self)){
    if (k==="conf") inflict(u,"conf"); else if (!mv.eff.sp || chance(mv.eff.sp)) setStage(u,k,v);
  }
}
function applyMoveTo(u, t, mv){
  if (t.hp<=0) return;
  let lastTm = 1;
  const e = mv.eff;
  if (mv.cat==="変化"){
    if (t!==u && isFoe(u,t) && mv.acc && !afx(u).prankster && !chance(mv.acc*accMul(u.stg.acc)/accMul(t.stg.eva))){ log(`${unitName(t)}には当たらなかった！`,"dim"); return; }
    if (e.heal){ hpChange(t, Math.max(1,Math.floor(t.maxhp*e.heal))); log(`${unitName(t)}は回復した！`,"buff"); }
    if (e.cure){ t.status = {}; log(`${unitName(t)}の状態異常が治った！`,"buff"); }
    if (e.st && chance(e.st[1])) inflict(t, e.st[0]);
    if (e.tgt && t!==u) for (const [k,v] of Object.entries(e.tgt)) setStage(t,k,v,isFoe(u,t));
    if (e.reset){ for (const k in t.stg) if (t.stg[k]>0) t.stg[k]=0; log(`${unitName(t)}の能力上昇が元に戻った！`); }
    return;
  }
  const fu = afx(u);
  // 身代わり(隣の味方が守護神)
  if (isFoe(u,t)) for (const g of RUN.units){ const fg = afx(g); if (g!==t && g.hp>0 && fg.guardian && !isFoe(g,t) && Math.max(Math.abs(g.x-t.x),Math.abs(g.y-t.y))<=1 && (!fg.guardian.once || !g.af.guarded) && (mv.pow>50 || !fg.guardian.once)){ g.af.guarded = true; abilLog(g, `${unitName(t)}をかばった！`); t = g; break; } }
  let ft = afx(t);
  const mtype = moveType(u, mv);
  if (!fu.pierce && ft.absorb && ft.absorb.types.includes(mtype)){
    abilLog(t, `${mtype}タイプの技を吸収した！`);
    if (ft.absorb.heal) hpChange(t, Math.max(1, Math.floor(t.maxhp*ft.absorb.heal)));
    if (ft.absorb.stat) for (const [k,v] of Object.entries(ft.absorb.stat)) setStage(t,k,v);
    if (ft.absorb.power) t.af.boost3 = true;
    return;
  }
  if (t.af.feathers>0 && isFoe(u,t)){ t.af.feathers--; abilLog(t, "羽で攻撃を防いだ！"); return; }
  const evaBonus = (ft.evaFlat||0) + (ft.weatherCond?.eva && RUN.weather===ft.weatherCond.w ? 20 : 0);
  const accBase = (fu.sure ? 0 : mv.acc) * (fu.accMul||1);
  const accOk = e.sure || fu.sure || !mv.acc || (chance(accBase*accMul(u.stg.acc)/accMul(e.sure?0:t.stg.eva)) && !chance(evaBonus));
  if (!accOk){ log(`${unitName(t)}には当たらなかった！`,"dim"); fx(t.x,t.y,"MISS","#aaa"); if (ft.onMiss) for (const [k,v] of Object.entries(ft.onMiss)) setStage(t,k,v); return; }
  u.af.missedAll = false;
  if (!fu.pierce && ft.contactReflect && isContact(mv)){
    const {dmg} = calcDamage(u, t, mv);
    abilLog(t, "攻撃を跳ね返した！"); hpChange(u, -dmg, t);
    if (ft.contactReflect>=0.5) hpChange(t, Math.floor(dmg*ft.contactReflect));
    return;
  }
  if (e.ohko && chance(mv.cat==="封印"?12:30) && t.lv <= u.lv+3 && !t.boss && !(ft.sturdy && t.hp>=t.maxhp)){ log(`一撃必殺！`,"crit"); hpChange(t,-t.hp,u); return; }
  const hits = e.multi ? e.multi[0] + rnd(e.multi[1]-e.multi[0]+1) : 1;
  let total = 0;
  for (let h=0; h<hits && t.hp>0; h++){
    const {dmg, tm, crit} = calcDamage(u, t, mv);
    lastTm = tm;
    if (tm===0){ log(`${unitName(t)}には効果がないようだ…`,"dim"); return; }
    if (crit){ log("急所に当たった！","crit"); UIH.onEvent({type:"crit"}); }
    total += dmg;
    if (hits===1) log(`${unitName(t)}に${dmg}のダメージ！`, u.side==="enemy"?"hurt":"");
    else if (h===hits-1 || dmg>=t.hp) log(`${hits>1?(h+1)+"回当たった！ ":""}${unitName(t)}に合計${total}のダメージ！`, u.side==="enemy"?"hurt":"");
    if (lastTm>1 && h===0) log("効果はばつぐんだ！","good"); else if (lastTm<1 && h===0) log("効果はいまひとつのようだ…","dim");
    hpChange(t, -dmg, u);
    if (t.status.sleep && t.status.sleep < 900) {} // 寝ていても殴られた程度では起きない(ポケダン準拠)
    if (t.status.sleep >= 900) delete t.status.sleep; // モンスターハウスの眠りは起きる
    if (t.status.frz && mv.type==="炎") { delete t.status.frz; log(`${unitName(t)}の氷がとけた！`); }
  }
  // --- 特性: 攻撃後 ---
  if (total>0){
    t.af.hitsTaken = (t.af.hitsTaken||0)+1; { const tf = afx(t); if (!tf.revengeTypes || tf.revengeTypes.includes(mv.type)) t.af.revenge = true; if (tf.fairyMark && u.hp>0){ u.af.fairyWeak = RUN.turn+1; abilLog(t, `${unitName(u)}にりんぷんが付いた！`); } }
    if (fu.miasma && t.hp>0){ const m = Math.max(1, Math.floor(total*fu.miasma)); log(`瘴気が${unitName(t)}をむしばむ！(${m})`, "abil"); hpChange(t, -m, u); }
    if (fu.drain && u.hp>0) hpChange(u, Math.max(1, Math.floor(total*fu.drain)));
    if (fu.healOnAtk && u.hp>0) hpChange(u, Math.max(1, Math.floor(u.maxhp*fu.healOnAtk)));
    if (fu.stackAtk){ u.af.stack = u.af.stack||{}; for (const k of ["a","c"]) if (fu.stackAtk[k]>1) u.af.stack[k] = Math.min(2.5, (u.af.stack[k]||1)*fu.stackAtk[k]); }
    if (fu.atkSpeed && chance(15)) setStage(u,"spd",1);
    if (fu.atkStatus && t.hp>0 && chance(fu.atkStatus.p)) inflict(t, fu.atkStatus.st);
    if (fu.atkWarp && t.hp>0 && chance(fu.atkWarp)){ abilLog(u, `${unitName(t)}を吹き飛ばした！`); warpUnit(t); }
    if (fu.ppDrain && t.lastMove){ const sl = t.moves.find(m=>m.name===t.lastMove); if (sl && sl.pp>0) sl.pp--; }
    if (fu.extraHits && t.hp>0) for (const ty of fu.extraHits){ if (t.hp<=0) break; const r = calcDamage(u, t, {name:ty+"の追撃", type:ty, cat:"特殊", pow:10, eff:{}}); if (r.dmg) hpChange(t, -r.dmg, u); }
    if (fu.roomFixed && !u.af.trainUsedTurn){ u.af.trainUsedTurn = RUN.turn+1; const n = Math.max(2, Math.floor(fu.roomFixed*u.lv/120)); abilLog(u, "車両が走り抜けた！"); for (const o of moveTargets(u,{range:"R"})) if (o.hp>0 && isFoe(u,o)) hpChange(o, -n, u); }
    if (ft.onHit && t.hp>0) for (const [k,v] of Object.entries(ft.onHit)) setStage(t,k,v);
    if (ft.onResisted && lastTm<1 && t.hp>0) for (const [k,v] of Object.entries(ft.onResisted)) setStage(t,k,v);
    if (ft.contactStatus && isContact(mv) && u.hp>0 && chance(ft.contactStatus.p)){ abilLog(t, "触れた相手に影響を与えた！"); inflict(u, ft.contactStatus.st); }
    if (t.hp<=0 && fu.onKill) for (const [k,v] of Object.entries(fu.onKill)) setStage(u,k,v);
    if (fu.atkWarpSelf && chance(fu.atkWarpSelf) && u.hp>0){ abilLog(u, "影に潜った！"); warpUnit(u); }
    // 仲間の追撃
    if (t.hp>0) for (const o of RUN.units){ if (o!==u && o.hp>0 && !isFoe(o,u) && afx(o).followUp && Math.max(Math.abs(o.x-t.x),Math.abs(o.y-t.y))===1){ abilLog(o, "追撃！"); const r = calcDamage(o, t, BASIC_ATTACK); hpChange(t, -r.dmg, o); break; } }
  }
  if (t.hp>0){
    if (e.st && chance(Math.min(100, e.st[1]*(fu.paraBoost && e.st[0]==="para" ? 2 : 1)))) inflict(t, e.st[0]);
    if (e.flinch && chance(e.flinch)) inflict(t, "flinch");
    if (e.tgt && chance(e.tp??100)) for (const [k,v] of Object.entries(e.tgt)) setStage(t,k,v,true);
    if (e.reset){ for (const k in t.stg) if (t.stg[k]>0) t.stg[k]=0; }
  }
  if (e.drain && u.hp>0){ const h = Math.max(1,Math.floor(total*e.drain)); hpChange(u,h); log(`${unitName(u)}はHPを吸い取った！`); }
  if (e.recoil && u.hp>0){ const h = Math.max(1,Math.floor(total*e.recoil)); log(`${unitName(u)}は反動を受けた！`); hpChange(u,-h); }
}
function onFaint(t, src){
  const R = RUN;
  if (t.temp){ log(`${unitName(t)}は帰っていった…`,"dim"); R.units = R.units.filter(p=>p!==t); if (t.side==="enemy") R.stats.kills++; return; }
  if (t.side!=="enemy"){
    // ふっかつのタネ(バッグ)
    const i = R.bag.findIndex(b=>b.id==="revive");
    if (i>=0){ R.bag.splice(i,1); t.hp = t.maxhp; t.status={}; log(`${ident("revive")}の力で${unitName(t)}は復活した！`,"good"); return; }
    log(`${unitName(t)}はたおれた…`,"hurt");
    if (t===R.party[0]){ R.over = "faint"; UIH.onEvent({type:"gameover"}); return; }
    R.party = R.party.filter(p=>p!==t); R.units = R.units.filter(p=>p!==t);
    return;
  }
  if (!t.boss) log(`${unitName(t)}をたおした！`,"good");
  R.units = R.units.filter(p=>p!==t);
  if (t.boss){ const base = CHARS[t.cid].st.reduce((a,b)=>a+b,0)/8; const exp = Math.floor(base*t.lv/4*3*DIFFS[R.diff].expMul); for (const p of R.party) gainExp(p, exp); R.stats.kills++; onBossDown(t); return; }
  R.stats.kills++;
  // 経験値(パーティ全員)
  const base = CHARS[t.cid].st.reduce((a,b)=>a+b,0)/8;
  const exp = Math.max(1, Math.floor(base * t.lv / 4 * DIFFS[R.diff].expMul));
  for (const p of R.party) gainExp(p, Math.floor(exp * (afx(p).expMul||1)));
  // スカウト
  if (src && src.side!=="enemy" && !R.over) tryRecruit(t);
}
function gainExp(p, exp){
  p.exp += exp;
  while (p.lv < 100 && p.exp >= expFor(p.lv+1)){
    const old = calcStats(p.cid, p.lv); p.lv++;
    const nw = calcStats(p.cid, p.lv);
    for (const k of ["a","b","c","d","s"]) p[k] += nw[k]-old[k];
    const hpm = afx(p).statMul?.hp || 1, dh = Math.round((nw.maxhp-old.maxhp)*hpm);
    p.maxhp += dh; p.hp += dh;
    log(`${unitName(p)}はレベル${p.lv}に上がった！`,"lvup");
    fx(p.x,p.y,"LvUP!","#ff0");
    for (const l of learnset(p.cid)) if (l.lv===p.lv || (l.lv<=p.lv && l.lv>p.lv-1)){
      if (p.moves.some(m=>m.name===l.name)) continue;
      const mv = MOVES[l.name];
      if (p.moves.length < 4){ p.moves.push({name:l.name, pp:mv.pp, max:mv.pp, on:true}); log(`${unitName(p)}は${l.name}を覚えた！`,"lvup"); }
      else UIH.ask({type:"learn", unit:p, move:l.name});
    }
  }
}
function tryRecruit(t){
  const R = RUN, D = DIFFS[R.diff];
  if (SAVE.roster.includes(t.cid) || R.recruited.includes(t.cid) || R.party.some(p=>p.cid===t.cid)) return;
  const p = 6 * D.recruit + Math.max(0, (R.party[0].lv - t.lv)) * 0.5;
  if (!chance(p)) return;
  UIH.ask({type:"recruit", cid:t.cid, lv:t.lv});
}
function acceptRecruit(cid, lv){
  const R = RUN, D = DIFFS[R.diff];
  R.recruited.push(cid);
  if (R.diff<=3) addToRoster(cid);
  if (R.party.length < D.maxParty){
    const u = makeUnit(cid, Math.max(1, Math.floor(lv*0.8)), "party");
    const p = freeNear(R.party[0].x, R.party[0].y); if (p){ u.x=p[0]; u.y=p[1]; }
    R.party.push(u); R.units.push(u);
    log(`${CHARS[cid].name}が仲間になった！`,"good");
    onEnterAbility(u);
  } else log(`${CHARS[cid].name}が仲間になった！(パーティが満員なので拠点で待っている)`,"good");
}

// ---------- 特性: 登場時・毎ターン ----------
function roomFoesOf(u){ return RUN.units.filter(o => o.hp>0 && isFoe(u,o) && (inSight(u,o.x,o.y) || Math.max(Math.abs(o.x-u.x),Math.abs(o.y-u.y))<=3)); }
function alliesOf(u){ return RUN.units.filter(o => o.hp>0 && !isFoe(u,o)); }
function onEnterAbility(u, floorStart){
  const f = afx(u); if (f===NOFX) return;
  const e = f.onEnter;
  u.af.enterTurn = RUN.turn;
  if (f.weatherCtrl){ const t = CHARS[u.cid].types; const w = t.includes("水")?"rain":t.includes("炎")?"sun":t.includes("氷")?"snow":t.includes("電")?"storm":null; if (w && RUN.weather!==w){ RUN.weather = w; abilLog(u, `天気を${WEATHER_NAME[w]}にした！`); } }
  if (f.feather) u.af.feathers = 1;
  if (f.summon && f.summon.th>1) doSummon(u);
  if (!e) return;
  abilLog(u, "特性が発動した！");
  if (e.self) for (const [k,v] of Object.entries(e.self)) setStage(u,k,v);
  if (e.allies) for (const a of alliesOf(u)) for (const [k,v] of Object.entries(e.allies)) setStage(a,k,v);
  if (e.foes) for (const o of roomFoesOf(u)) for (const [k,v] of Object.entries(e.foes)) setStage(o,k,v,true);
  if (e.shield){ u.shield = Math.max(u.shield||0, Math.floor(u.maxhp*e.shield.h/250)); u.af.shieldUntil = e.shield.turns ? RUN.turn + e.shield.turns : 0; log(`${unitName(u)}はシールドを張った！`,"buff"); }
  if (e.weather){ RUN.weather = e.weather; log(`天気が${WEATHER_NAME[e.weather]}になった！`,"abil"); }
  if (e.foeStatus) for (const o of roomFoesOf(u)) inflict(o, e.foeStatus);
  if (e.foeStatus1){ const fs = roomFoesOf(u); if (fs.length && (e.foeStatus1!=="frz" || chance(40))) inflict(pick(fs), e.foeStatus1); }
  if (e.foeDmg) for (const o of roomFoesOf(u)) hpChange(o, -Math.max(1, Math.floor(o.maxhp*e.foeDmg)), u);
  if (e.selfStatus) inflict(u, e.selfStatus);
}
function doSummon(u){
  const f = afx(u), sm = f.summon; if (!sm || u.af.summoned) return;
  u.af.summoned = true;
  let pool = CHAR_DATA.filter(c => c.id!==u.cid && ((sm.group && c.group===sm.group) || (sm.faction && c.faction===sm.faction)));
  if (!pool.length) pool = CHAR_DATA.filter(c => c.types.some(t => CHARS[u.cid].types.includes(t)));
  const c = pick(pool); const p = freeNear(u.x,u.y); if (!p || !c) return;
  const lv = Math.max(1, Math.ceil(u.lv*sm.lv));
  const s = makeUnit(c.id, lv, u.side==="enemy"?"enemy":"party", u.mul||1, null);
  s.x = p[0]; s.y = p[1]; s.temp = true; s.dir = u.dir;
  RUN.units.push(s);
  abilLog(u, `${c.name}を呼び出した！`);
  UIH.onEvent({type:"summon", u:s});
}
function abilityTurn(u){
  const f = afx(u); if (f===NOFX || u.hp<=0) return;
  const R = RUN, since = R.turn - (u.af.enterTurn||0);
  if (f.regen && u.hp<u.maxhp && R.turn%3===0) hpChange(u, Math.max(1, Math.floor(u.maxhp*f.regen/2)));
  const wc = f.weatherCond;
  if (wc && R.weather===wc.w){ if (wc.regen && u.hp<u.maxhp && R.turn%4===0) hpChange(u, Math.max(1, Math.floor(u.maxhp*wc.regen))); if (wc.cure) for (const k in u.status) if (STATUS_NAME[k] && k!=="flinch") delete u.status[k]; }
  const foesNear = roomFoesOf(u).length > 0;
  if (f.everyTurn && foesNear && since>0 && since % f.everyTurn.every === 0){
    const e = f.everyTurn;
    if (e.self && (!e.chance || chance(e.chance))) for (const [k,v] of Object.entries(e.self)) setStage(u,k,v);
    if (e.self2 && chance(e.chance2)) for (const [k,v] of Object.entries(e.self2)) setStage(u,k,v);
    if (e.foes) for (const o of roomFoesOf(u)) for (const [k,v] of Object.entries(e.foes)) setStage(o,k,v,true);
    if (e.foeDmg){ abilLog(u, "攻撃した！"); for (const o of roomFoesOf(u)) hpChange(o, -Math.max(1, Math.floor(o.maxhp*e.foeDmg)), u); }
    if (e.heal) hpChange(u, Math.max(1, Math.floor(u.maxhp*e.heal)));
  }
  if (f.delayed && !u.af.delayedDone && since >= f.delayed.turn*4){ u.af.delayedDone = true; abilLog(u, "力が高まった！"); if (f.delayed.self) for (const [k,v] of Object.entries(f.delayed.self)) setStage(u,k,v); if (f.delayed.konshinAll) u.af.konshinAll = true; }
  if (f.cureAllies && chance(f.cureAllies)) for (const a of alliesOf(u)) if (Object.keys(a.status).some(k=>STATUS_NAME[k])){ for (const k in a.status) if (STATUS_NAME[k]) delete a.status[k]; abilLog(u, `${unitName(a)}の状態異常を治した！`); break; }
  if (f.lowHp?.stage && !u.af.lowDone && u.hp <= u.maxhp*f.lowHp.th){ u.af.lowDone = true; abilLog(u, "ピンチで力が湧いた！"); for (const [k,v] of Object.entries(f.lowHp.stage)) setStage(u,k,v); }
  if (f.summon && f.summon.th<=1 && u.hp <= u.maxhp*f.summon.th) doSummon(u);
  if (u.af.shieldUntil && R.turn >= u.af.shieldUntil && u.shield>0){ u.shield = 0; u.af.shieldUntil = 0; log(`${unitName(u)}のシールドが消えた。`,"dim"); }
  if (f.feather && R.turn%8===0 && (u.af.feathers||0) < 2) u.af.feathers = (u.af.feathers||0)+1;
  if (u.side!=="enemy"){
    if (f.pickup && R.turn%30===0 && chance(35) && R.bag.length < DIFFS[R.diff].bag){ const it = randomItem(); if (it.id!=="gold"){ R.bag.push(it.n?{id:it.id,n:it.n}:{id:it.id}); abilLog(u, `${itemName(it.id)}を拾ってきた！`); } }
    if (f.autoBerry && u.hp <= u.maxhp*0.5){ const i = R.bag.findIndex(b=>b.id==="orange"||b.id==="sitrus"); if (i>=0){ const id = R.bag[i].id; R.bag.splice(i,1); abilLog(u, `${ITEMS[id].name}を食べた！`); hpChange(u, id==="sitrus"?u.maxhp:Math.floor(u.maxhp*0.4)); } }
    if (f.regenMul && u.hp<u.maxhp && R.turn%5===0) hpChange(u, Math.max(1, Math.floor(u.maxhp/40)));
  }
}

// ---------- 状態異常による行動判定 ----------
function blockedByStatus(u){
  const s = u.status;
  if (s.flinch){ delete s.flinch; log(`${unitName(u)}はひるんで動けない！`,"dim"); return true; }
  if (s.sleep){ return true; }
  if (s.frz){ if (chance(20)){ delete s.frz; log(`${unitName(u)}の氷がとけた！`); return false; } return true; }
  if (s.stiff) return true;
  if (s.para && chance(25)){ log(`${unitName(u)}は体がしびれて動けない！`,"dim"); return true; }
  return false;
}
function endOfTurnStatus(u){
  const s = u.status;
  if (s.psn && RUN.turn%2===0) hpChange(u, -Math.max(1,Math.floor(u.maxhp/16)));
  if (s.tox){ hpChange(u, -Math.max(1,Math.floor(u.maxhp*u.toxN/24))); u.toxN = Math.min(6,u.toxN+0.25); }
  if (s.burn && RUN.turn%3===0) hpChange(u, -Math.max(1,Math.floor(u.maxhp/16)));
  if (s.miasma && RUN.turn%2===0) hpChange(u, -Math.max(1,Math.floor(u.maxhp/8)));
  if (s.mummy){ hpChange(u, -Math.max(1,Math.floor(u.maxhp/8))); const m = u.moves.filter(m=>m.pp>0); if (m.length) pick(m).pp--; }
  if (u.hp<=0) return;
  for (const k in s){ if (s[k] < 900) s[k]--; if (s[k]<=0){ delete s[k]; if (u.side!=="enemy" || visibleToParty(u.x,u.y)) log(`${unitName(u)}の${STATUS_NAME[k]||({slow:"鈍足",quick:"倍速"})[k]||k}が治った。`,"dim"); } }
}

// ---------- AI ----------
function nearestFoe(u){
  let best=null, bd=1e9;
  for (const o of RUN.units){
    if (o.hp<=0 || !isFoe(u,o)) continue;
    const d = Math.max(Math.abs(o.x-u.x), Math.abs(o.y-u.y));
    const sees = inSight(u, o.x, o.y) || d<=2;
    if (!sees) continue;
    if (d<bd){ bd=d; best=o; }
  }
  return best;
}
function aiAct(u){
  if (u.boss) return bossAct(u);
  if (u.minion && RUN.boss && !RUN.boss.awake) return;
  const R = RUN;
  if (u.status.conf && chance(50)){ const d = rnd(8); const [dx,dy]=DIRS[d]; u.dir=d; if (canStep(u,dx,dy) && !unitAt(u.x+dx,u.y+dy)){ u.x+=dx; u.y+=dy; } return; }
  if (u.side!=="enemy" && u.tactic==="wait"){ const f = nearestFoe(u); if (f && Math.max(Math.abs(f.x-u.x),Math.abs(f.y-u.y))===1) return aiAttack(u,f); return; }
  const foe = nearestFoe(u);
  if (foe){
    if (u.side==="enemy") u.memory = {x:foe.x, y:foe.y};
    if (u.side!=="enemy" && u.tactic==="follow" && Math.max(Math.abs(foe.x-R.party[0].x),Math.abs(foe.y-R.party[0].y))>6) return followLeader(u);
    return aiAttack(u, foe);
  }
  if (u.side!=="enemy") return followLeader(u);
  // 敵: 記憶 or 徘徊
  let goal = u.memory;
  if (goal && goal.x===u.x && goal.y===u.y) goal = u.memory = null;
  if (!goal){ if (!u.wander || (u.wander.x===u.x&&u.wander.y===u.y) || Math.random()<0.02){ const rm = pick(R.map.rooms); u.wander = {x:rm.x+rnd(rm.w), y:rm.y+rnd(rm.h)}; } goal = u.wander; }
  stepToward(u, goal.x, goal.y);
}
function stepToward(u, x, y){
  const st = bfsStep(u, x, y) || bfsStep(u, x, y, 60, true);
  if (!st) return false;
  const [dx,dy] = st; u.dir = DIRS.findIndex(d=>d[0]===dx&&d[1]===dy);
  if (unitAt(u.x+dx,u.y+dy)) return false;
  u.x+=dx; u.y+=dy; return true;
}
function followLeader(u){
  const L = RUN.party[0];
  const d = Math.max(Math.abs(L.x-u.x), Math.abs(L.y-u.y));
  if (d<=1) return;
  const idx = RUN.party.indexOf(u);
  const tgt = idx>1 ? RUN.party[idx-1] : L;
  stepToward(u, tgt.x, tgt.y) || stepToward(u, L.x, L.y);
}
function aiAttack(u, foe){
  const D = DIFFS[RUN.diff];
  // 使える技の候補
  const opts = [];
  const ally = u.side!=="enemy";
  for (const slot of u.moves){
    if (slot.pp<=0 || (ally && !slot.on)) continue;
    const mv = MOVES[slot.name];
    if (mv.noRepeat && u.lastMove===mv.name) continue;
    if (u.boss && (mv.range==="R"||mv.range==="A") && RUN.turn - (u.af.roomMoveTurn||-99) < 3) continue;
    if (mv.cat==="変化"){
      if (mv.range==="S" && mv.eff.self && Object.entries(mv.eff.self).every(([k])=>u.stg[k]>=2)) continue;
      if (mv.eff.heal && u.hp > u.maxhp*0.5) continue;
      if (mv.eff.st && (mv.range==="F"||mv.range==="F2"||mv.range==="W") && STATUS_NAME[mv.eff.st[0]] && Object.keys(foe.status).some(k=>STATUS_NAME[k]&&k!=="flinch")) continue;
      if (mv.eff.tgt && Object.entries(mv.eff.tgt).every(([k,v])=>foe.stg[k]<=-3)) continue;
      if (u.lastMove===mv.name && chance(60)) continue;
      for (let d=0; d<8; d++){ if (moveTargets(u,mv,d).some(t=>t!==u && isFoe(u,t)) || mv.range==="S"||mv.range==="T"){ opts.push({slot,mv,d,score:mv.range==="S"?25:30}); break; } }
      continue;
    }
    for (let d=0; d<8; d++){
      const ts = moveTargets(u,mv,d);
      if (!ts.length) continue;
      let sc = 0; for (const t of ts) sc += estDamage(u,t,mv).dmg * (mv.acc?mv.acc/100:1) * (t.hp<=estDamage(u,t,mv).dmg?1.5:1);
      opts.push({slot,mv,d,score:sc});
    }
  }
  const adj = Math.max(Math.abs(foe.x-u.x),Math.abs(foe.y-u.y))===1;
  const fdir = DIRS.findIndex(d=>d[0]===Math.sign(foe.x-u.x)&&d[1]===Math.sign(foe.y-u.y));
  const basicOk = adj && canStep(u, DIRS[fdir][0], DIRS[fdir][1]);
  const basicScore = basicOk ? estDamage(u,foe,BASIC_ATTACK).dmg*0.95 : 0;
  opts.sort((a,b)=>b.score-a.score);
  const useRate = u.side==="enemy" ? (RUN.diff>=5?0.75:RUN.diff>=3?0.6:0.45) : 0.8;
  if (opts.length && (opts[0].score > basicScore || Math.random()<useRate) && Math.random() < (basicOk?useRate+0.15:0.9)){
    const o = (Math.random()<0.75 || opts.length===1) ? opts[0] : pick(opts);
    u.dir = o.d; if (o.mv.range==="R"||o.mv.range==="A") u.af.roomMoveTurn = RUN.turn; useMove(u, o.mv, o.slot); return;
  }
  if (basicOk){ u.dir = fdir; basicAttack(u); return; }
  stepToward(u, foe.x, foe.y);
}
function basicAttack(u){
  u.af.acted = true;
  const [dx,dy] = DIRS[u.dir];
  const t = unitAt(u.x+dx, u.y+dy);
  const hidden = siteAt(u.x+dx,u.y+dy);
  if(u===RUN.party[0] && hidden?.hidden){
    hidden.hidden=false;
    log("隠し階段を見つけた！","good");
  }
  const allOut = u.moves.length && u.moves.every(m=>m.pp<=0);
  const mv = BASIC_ATTACK;
  UIH.onEvent({type:"move", u, mv, tiles:[[u.x+dx,u.y+dy]]});
  if (!t || !isFoe(u,t) || !canStep(u,dx,dy) && tileAt(u.x+dx,u.y+dy)===T_WALL){ if (u.side!=="enemy") log(`${unitName(u)}は攻撃した。`,"dim"); return; }
  if (dx&&dy&&(tileAt(u.x+dx,u.y)===T_WALL||tileAt(u.x,u.y+dy)===T_WALL)){ log("壁の角が邪魔で攻撃できない！","dim"); return; }
  log(`${unitName(u)}の攻撃！`, u.side==="enemy"?"enemy":"ally");
  applyMoveTo(u, t, mv);
  u.af.revenge = false; u.af.firstHitDone = true;
}

// ---------- ターン進行 ----------
function endTurn(){
  const R = RUN, D = DIFFS[R.diff];
  if (R.over) return;
  R.turn++; R.floorTurn++;
  const L = R.party[0];
  // 他ユニットの行動
  const order = R.units.filter(u => u!==L);
  for (const u of order){
    if (R.over) break;
    const acts = speedActs(u, R.turn);
    for (let i=0;i<acts;i++){
      if (u.hp<=0 || R.over) break;
      if (blockedByStatus(u)) break;
      aiAct(u);
      if (u.af.extraAct && u.hp>0 && !R.over){ u.af.extraAct = 0; aiAct(u); }
      if (u.boss && R.diff>=4 && R.turn%3===0 && u.hp>0 && !R.over && !R.boss.charge) aiAct(u);
    }
  }
  if (R.over) return;
  // 毎ターン処理
  for (const u of [...R.units]){ if (u.hp>0) endOfTurnStatus(u); if (u.hp>0) abilityTurn(u); if (R.over) return; }
  // 満腹度・自然回復
  R.belly = Math.max(0, R.belly - D.hunger);
  if (R.belly<=0){ hpChange(L,-1); if (R.floorTurn%10===0) log("おなかがへって倒れそうだ…！","hurt"); }
  else for (const p of R.party){ if (p.hp<p.maxhp && !p.status.psn && !p.status.tox){ p.regen = (p.regen||0) + p.maxhp/200*D.regen*(1+p.lv/25); const g = Math.floor(p.regen); if (g>0){ p.hp = Math.min(p.maxhp, p.hp+g); p.regen -= g; } } }
  for (const u of R.units) if (u.side==="enemy" && u.hp<u.maxhp && R.turn%6===0) u.hp++;
  if (R.belly<=20 && !R.warnBelly20){ R.warnBelly20 = true; log("おなかがへってきた…(満腹度20)","warn"); }
  if (R.belly>20) R.warnBelly20 = false;
  // 敵の自然発生
  if (R.map.kind!=="boss" && R.turn % 36 === 0 && R.units.filter(u=>u.side==="enemy").length < 12){
    for (let k=0;k<30;k++){ const rm = pick(R.map.rooms); const x=rm.x+rnd(rm.w), y=rm.y+rnd(rm.h); if (tileAt(x,y)===T_FLOOR && !unitAt(x,y) && !visibleToParty(x,y)){ spawnEnemy(x,y); break; } }
  }
  // 風
  if (D.wind && R.map.kind!=="boss"){
    const left = D.wind - R.floorTurn;
    if ([250,100,30].includes(left)) log(left>=250?"どこからか風が吹いてきた…":left>=100?"風が強くなってきた！":"もうすぐ吹き飛ばされそうだ！！","warn");
    if (left<=0){ log("強い風に吹き飛ばされてしまった！","hurt"); R.over="wind"; UIH.onEvent({type:"gameover"}); return; }
  }
  R.leaderActs = speedActs(L, R.turn);
  checkMonsterHouse(); checkBoss();
  updateSeen();
}
function checkMonsterHouse(){
  const R = RUN, L = R.party[0];
  if (R.mh===null || R.mhTriggered || roomAt(L.x,L.y)!==R.mh) return;
  R.mhTriggered = true;
  const rm = R.map.rooms[R.mh];
  const n = 6 + rnd(5) + R.diff;
  let c = 0;
  for (let k=0;k<200 && c<n;k++){ const x=rm.x+rnd(rm.w), y=rm.y+rnd(rm.h); if (tileAt(x,y)===T_FLOOR && !unitAt(x,y) && Math.max(Math.abs(x-L.x),Math.abs(y-L.y))>1){ spawnEnemy(x,y); c++; } }
  for (let k=0;k<4;k++){ const x=rm.x+rnd(rm.w), y=rm.y+rnd(rm.h); if (tileAt(x,y)===T_FLOOR) R.items.push({x,y,...randomItem()}); }
  log("モンスターハウスだ！！","warn");
  UIH.onEvent({type:"shake"});
}
// プレイヤーの行動が1回分終わった
function playerDone(){
  const R = RUN;
  if (R.over) return;
  if (R.party[0].af.extraAct){ R.party[0].af.extraAct = 0; UIH.onEvent({type:"turn"}); return; }
  R.leaderActs--;
  if (R.leaderActs <= 0) endTurn();
  // プレイヤーが行動不能なら自動でターンを進める
  let guard = 0;
  while (!R.over && guard++ < 50 && R.party[0].hp>0 && blockedByStatus(R.party[0])){ endTurn(); }
  UIH.onEvent({type:"turn"});
}
// ---------- プレイヤー行動 ----------
function pMove(dir, opts={}){
  const R = RUN, L = R.party[0];
  if (L.status.conf && chance(50)) dir = rnd(8);
  L.dir = dir;
  const [dx,dy] = DIRS[dir];
  if (opts.turnOnly){ UIH.onEvent({type:"turn"}); return false; }
  const o = unitAt(L.x+dx, L.y+dy);
  if (o && isFoe(L,o)){ basicAttack(L); playerDone(); return false; }
  if (!canStep(L,dx,dy)){ UIH.onEvent({type:"turn"}); return false; }
  if (o){ // 味方と入れ替え
    o.x = L.x; o.y = L.y;
  }
  L.x += dx; L.y += dy;
  afterStep(opts);
  playerDone();
  return true;
}
function afterStep(opts={}){
  const R = RUN, L = R.party[0];
  updateSeen();
  checkBoss();
  // 道具
  const it = R.items.find(i=>i.x===L.x&&i.y===L.y);
  if (it){
    if (it.id==="gold"){ R.gold += it.n; R.items.splice(R.items.indexOf(it),1); log(`${it.n}G 拾った！`,"good"); }
    else if (SAVE.settings.autoPick && !opts.noPick) pickUp();
    else log(`${itemLabel(it)}の上に乗った。`);
  }
  // ワナ
  const tr = R.traps.find(t=>t.x===L.x&&t.y===L.y);
  if (tr && !opts.noTrap) triggerTrap(tr);
  const site=siteAt(L.x,L.y);
  if(site && !R.over) stepOnSite(site);
  if (L.x===R.stairs.x && L.y===R.stairs.y && !opts.noStairs) UIH.ask({type:"stairs"});
}
function pickUp(){
  const R = RUN, L = R.party[0];
  const it = R.items.find(i=>i.x===L.x&&i.y===L.y);
  if (!it) return false;
  if (ITEMS[it.id]?.stack){ const s = R.bag.find(b=>b.id===it.id); if (s){ s.n += it.n; R.items.splice(R.items.indexOf(it),1); log(`${itemLabel(it)}を拾った。`); return true; } }
  if (R.bag.length >= DIFFS[R.diff].bag){ log("バッグがいっぱいで拾えない！","warn"); return false; }
  R.items.splice(R.items.indexOf(it),1); const b = {id:it.id}; if (it.n) b.n = it.n; R.bag.push(b);
  log(`${itemLabel(it)}を拾った。`); return true;
}
function triggerTrap(tr){
  const R = RUN, L = R.party[0];
  tr.vis = true;
  log(`${TRAPS[tr.k].name}を踏んだ！`,"warn");
  switch (tr.k){
    default: eventTrap(tr); break;
    case "poison": inflict(L,"psn"); break;
    case "sleep": inflict(L,"sleep"); break;
    case "warp": warpUnit(L); break;
    case "mine": for (const u of [...R.units]) if (Math.max(Math.abs(u.x-L.x),Math.abs(u.y-L.y))<=1) hpChange(u, -Math.max(1,Math.floor(u.maxhp*(R.diff===1?0.1:0.25)))); R.items = R.items.filter(i=>Math.max(Math.abs(i.x-L.x),Math.abs(i.y-L.y))>1); break;
    case "hunger": R.belly = Math.max(0,R.belly-(R.diff===1?5:15)); log("おなかがへった…"); break;
    case "slow": inflict(L,"slow"); break;
    case "summon": { const n = R.diff===1?1:2+rnd(2); for (let i=0;i<n;i++){ const p = freeNear(L.x,L.y); if (p) spawnEnemy(p[0],p[1]); } log("敵が現れた！"); break; }
    case "ppdown": { const m = L.moves.filter(m=>m.pp>0); if (m.length){ const s = pick(m); s.pp = Math.max(0,s.pp-3); log(`${s.name}のPPが減った！`); } break; }
    case "pit": log("下の階に落ちた！"); hpChange(L,-Math.max(1,Math.floor(L.maxhp*0.1))); if (!R.over) UIH.onEvent({type:"nextfloor"}); break;
    case "spin": inflict(L,"conf"); break;
  }
  if (R.diff<=2 && R.traps.includes(tr) && Math.random()<0.5){ R.traps.splice(R.traps.indexOf(tr),1); }
}
function warpUnit(u){
  const R = RUN;
  if (u.boss || R.map.kind==="boss" && u.side==="enemy"){ log(`${unitName(u)}はその場に踏みとどまった！`,"dim"); return; }
  for (let k=0;k<300;k++){ const rm = pick(R.map.rooms); const x=rm.x+rnd(rm.w), y=rm.y+rnd(rm.h); if (tileAt(x,y)===T_FLOOR && !unitAt(x,y) && !(x===R.stairs.x&&y===R.stairs.y)){ u.x=x; u.y=y; break; } }
  log(`${unitName(u)}はワープした！`);
  if (u===R.party[0]) updateSeen();
}
function pUseMove(slotIdx){
  const R = RUN, L = R.party[0];
  const slot = L.moves[slotIdx]; if (!slot) return;
  if (L.moves.every(m=>m.pp<=0)){ useMove(L, STRUGGLE); playerDone(); return; }
  if (slot.pp<=0){ log("その技はもうPPがない！","warn"); UIH.onEvent({type:"turn"}); return; }
  const mv = MOVES[slot.name];
  if (mv.noRepeat && L.lastMove===mv.name){ log("この技は2回連続では使えない！","warn"); UIH.onEvent({type:"turn"}); return; }
  if (L.status.conf && chance(50)) L.dir = rnd(8);
  useMove(L, mv, slot);
  playerDone();
}
function pWait(){ RUN.party[0].lastMove=null; playerDone(); }

// ---------- 道具 ----------
function isIdentified(id){ const R = RUN; return !DIFFS[R.diff].ident || !["seed","orb"].includes(ITEMS[id].cat) || R.known.includes(id); }
function ident(id){ return itemName(id); }
function itemName(id){
  if (id==="gold") return "お金";
  const R = RUN; if (!R || isIdentified(id)) return ITEMS[id].name;
  return R.unidentNames[id] || "？？？";
}
function itemLabel(it){ return itemName(it.id) + (it.n && it.id!=="gold" ? `(${it.n})` : it.id==="gold" ? `${it.n}G` : ""); }
function identify(id){ const R = RUN; if (!isIdentified(id)){ const old = itemName(id); R.known.push(id); log(`${old}は${ITEMS[id].name}だった！`,"good"); } }
function useItem(idx, target){
  if (RUN.over) return;
  const R = RUN, L = R.party[0], b = R.bag[idx], it = ITEMS[b.id], tgt = target || L;
  const consume = () => { if (it.stack && b.n>1) b.n--; else R.bag.splice(idx,1); };
  if (it.cat==="throw"){ return throwItem(idx); }
  consume();
  const name = itemName(b.id);
  log(`${unitName(tgt)}は${name}を${it.cat==="orb"?"使った":"食べた"}。`);
  identify(b.id);
  const roomFoes = () => { const fake = {...L}; return moveTargets(L, {range:"R"}).filter(u=>u.side==="enemy"); };
  switch (b.id){
    case "apple": R.belly = Math.min(R.bellyMax, R.belly+50); log("満腹度が回復した！","buff"); break;
    case "bigapple": R.belly = Math.min(R.bellyMax, R.belly+100); log("満腹度が回復した！","buff"); break;
    case "hugeapple": R.bellyMax = Math.min(150, R.bellyMax+10); R.belly = R.bellyMax; log("おなかいっぱい！最大満腹度が上がった！","buff"); break;
    case "orange": hpChange(tgt, Math.max(5,Math.floor(tgt.maxhp*0.4))); break;
    case "sitrus": hpChange(tgt, tgt.maxhp); break;
    case "lum": tgt.status = {}; log("状態異常が治った！","buff"); break;
    case "pecha": delete tgt.status.psn; delete tgt.status.tox; delete tgt.status.miasma; log("毒が治った！","buff"); break;
    case "leppa": for (const m of tgt.moves) m.pp = Math.min(m.max, m.pp+10); log("PPが回復した！","buff"); break;
    case "elixir": for (const m of tgt.moves) m.pp = m.max; log("PPが全回復した！","buff"); break;
    case "revive": log("…何も起きなかった。(倒れたときに自動で使われる)"); break;
    case "blast": { const [dx,dy]=DIRS[tgt.dir]; const t = unitAt(tgt.x+dx,tgt.y+dy); if (t){ hpChange(t,-Math.max(10,Math.floor(25+R.floor*4)),tgt); log("炎をはきだした！"); } else log("炎をはいたが何もいなかった。"); R.belly = Math.max(0,R.belly-0); break; }
    case "sleepseed": inflict(tgt,"sleep"); break;
    case "warpseed": warpUnit(tgt); break;
    case "quickseed": tgt.status.quick = 12; log("すばやくなった！","buff"); break;
    case "slowseed": inflict(tgt,"slow"); break;
    case "blindseed": setStage(tgt,"acc",-3); break;
    case "powerseed": tgt.boost = (tgt.boost||0)+1; log(`${unitName(tgt)}の力がみなぎる！`,"buff"); break;
    case "escape": log("ダンジョンから脱出した！","good"); R.over = "escape"; UIH.onEvent({type:"gameover"}); return;
    case "warporb": warpUnit(L); break;
    case "stiffen": for (const e of roomFoes()) if (e.boss) inflict(e,"stiff"); else e.status.stiff = 6; log("部屋の敵がすくんで動けなくなった！","buff"); break;
    case "thunder": for (const e of roomFoes()) hpChange(e,-Math.max(1,Math.floor(e.maxhp*(e.boss?0.08:0.3))),L); break;
    case "sleeporb": for (const e of roomFoes()) inflict(e,"sleep"); break;
    case "slowerorb": for (const e of roomFoes()) inflict(e,"slow"); break;
    case "mapper": R.map.seen.fill(1); R.map.stairsKnown = true; R.itemsKnown = true; log("フロアの様子がわかった！","buff"); break;
    case "trapsee": for (const t of R.traps) t.vis = true; log("ワナが見えるようになった！","buff"); break;
    case "healorb": for (const p of R.party) if (inSight(L,p.x,p.y)){ hpChange(p, Math.floor(p.maxhp*0.5)); p.status={}; } break;
  }
  playerDone();
}
function throwItem(idx){
  const R = RUN, L = R.party[0], b = R.bag[idx], it = ITEMS[b.id];
  const id = b.id;
  if (it.stack && b.n>1) b.n--; else R.bag.splice(idx,1);
  const [dx,dy] = DIRS[L.dir];
  let x=L.x, y=L.y, hit=null;
  for (let i=0;i<10;i++){ if (dx&&dy&&(tileAt(x+dx,y)===T_WALL||tileAt(x,y+dy)===T_WALL)) break; const nx=x+dx, ny=y+dy; if (tileAt(nx,ny)===T_WALL) break; x=nx; y=ny; const u = unitAt(x,y); if (u && u!==L){ hit=u; break; } }
  log(`${itemName(id)}を投げた！`);
  UIH.onEvent({type:"throw", from:[L.x,L.y], to:[x,y], art:ItemArt.key(id)});
  if (!hit){ if (it.cat!=="throw" || true){ const p = (tileAt(x,y)===T_FLOOR && !R.items.some(i=>i.x===x&&i.y===y)) ? [x,y] : freeNear(x,y); if (p) R.items.push({x:p[0],y:p[1],id, ...(it.stack?{n:1}:{})}); } playerDone(); return; }
  if (it.cat==="throw"){ if (chance(90)){ const d = it.power + Math.floor(L.lv/2); log(`${unitName(hit)}に${d}のダメージ！`); hpChange(hit,-d,L); } else log("外れた！","dim"); }
  else if (it.cat==="seed"){
    identify(id);
    switch (id){
      case "blast": hpChange(hit,-Math.max(10,Math.floor(25+R.floor*4)),L); break;
      case "sleepseed": inflict(hit,"sleep"); break;
      case "warpseed": warpUnit(hit); break;
      case "quickseed": hit.status.quick=12; log(`${unitName(hit)}は倍速になった！`); break;
      case "slowseed": inflict(hit,"slow"); break;
      case "blindseed": setStage(hit,"acc",-3); break;
      default: hpChange(hit,-1,L);
    }
  } else if (b.id && ITEMS[id].cat==="berry" && !isFoe(L,hit)){ // 味方へのきのみ投げ
    if (id==="orange") hpChange(hit, Math.floor(hit.maxhp*0.4)); else if (id==="sitrus") hpChange(hit, hit.maxhp); else if (id==="lum") hit.status={}; log(`${unitName(hit)}が受け取って食べた！`);
  } else { hpChange(hit,-1,L); }
  playerDone();
}
