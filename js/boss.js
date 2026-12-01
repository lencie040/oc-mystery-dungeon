// ボス戦: 最上階(と10F以上のダンジョンの中間階)に専用アリーナ。
// ボスは「ため」で攻撃範囲を赤く予告 → 次の行動で発動。柱の陰や範囲外へ逃げて避けるのが攻略の基本。
// ボスを指定したいときは BOSS_OVERRIDE に {ダンジョンID: "キャラ番号", "ダンジョンID:mid": "キャラ番号"} を書く。
const BOSS_OVERRIDE = {};
const BOSS_LINES = {
  intro: ["ここまで来たんだね。でも、ここから先へは行かせないよ！", "待ってたよ。さあ、かかってきなさい！", "ふうん…なかなかやるじゃない。でも、ここで終わり！", "この先に進みたいなら、私を倒してからにして！"],
  phase2: ["…ちょっと本気、出しちゃおうかな。", "まだまだ！ここからが本番だよ！", "みんな、来て！"],
  phase3: ["もう手加減しないからね…！", "これで終わりにしてあげる！"],
  down: ["…強いね。認めてあげる。", "まさか、負けるなんて…", "参った…あなたたちの勝ちだよ。"],
};
function bossFloorInfo(R){
  const dg = DUNGEONS.find(d=>d.id===R.dg);
  if (R.floor===dg.floors) return {mid:false};
  if (dg.floors>=10 && R.floor===Math.floor(dg.floors/2)) return {mid:true};
  return null;
}
function bossFor(dgId, mid){
  const key = mid ? dgId+":mid" : dgId;
  if (BOSS_OVERRIDE[key] && CHARS[BOSS_OVERRIDE[key]]) return BOSS_OVERRIDE[key];
  const dg = DUNGEONS.find(d=>d.id===dgId);
  const oshi = SAVE?.oshi;
  let pool = CHAR_DATA.filter(c => c.id!==oshi && (!dg.types || c.types.some(t=>dg.types.includes(t))));
  // ダンジョンの順番に合った強さ帯から選ぶ(後半ほど強いキャラ)
  const idx = DUNGEONS.findIndex(d=>d.id===dgId);
  const target = (mid ? 540 : 570) + idx*30;
  const tot = c => c.st.reduce((a,b)=>a+b,0);
  const band = pool.filter(c => Math.abs(tot(c)-target) <= 45);
  if (band.length >= 4) pool = band;
  const score = c => (c.img?100:0) + c.ex.length*25 + (c.ab?.[2]?20:0) - Math.abs(tot(c)-target)*0.5;
  pool.sort((a,b)=>score(b)-score(a));
  // ダンジョンごとに被らないよう、前のダンジョンのボスは避ける
  const used = new Set();
  for (const d of DUNGEONS){ if (d.id===dgId) break; for (const m of [false,true]){ const k = m?d.id+":mid":d.id; if (BOSS_CACHE[k]) used.add(BOSS_CACHE[k]); } }
  if (!mid && BOSS_CACHE[dgId+":mid"]) used.add(BOSS_CACHE[dgId+":mid"]);
  const cand = pool.filter(c=>!used.has(c.id));
  const pickFrom = cand.length ? cand : pool;
  const c = mid ? pickFrom[Math.min(pickFrom.length-1, 3 + (hashStr(dgId)%4))] : pickFrom[0];
  return BOSS_CACHE[key] = c.id;
}
const BOSS_CACHE = {};
// 全ダンジョンのボスを順に決めておく(被り防止のため)
function initBosses(){ for (const d of DUNGEONS){ if (d.floors>=10) bossFor(d.id, true); bossFor(d.id, false); } }

function genBossFloor(info){
  const R = RUN, D = DIFFS[R.diff], dg = DUNGEONS.find(d=>d.id===R.dg);
  const W = 52, H = 34;
  const t = new Array(W*H).fill(T_WALL), room = new Array(W*H).fill(-1);
  const arena = {x:12, y:3, w:28, h:16, id:0}, start = {x:21, y:25, w:10, h:5, id:1};
  for (const rm of [arena, start]) for (let y=rm.y;y<rm.y+rm.h;y++) for (let x=rm.x;x<rm.x+rm.w;x++){ t[y*W+x] = T_FLOOR; room[y*W+x] = rm.id; }
  for (let y=arena.y+arena.h; y<start.y; y++) t[y*W+26] = T_FLOOR;
  // 柱(大技の陰に隠れられる)
  const pillars = info.mid ? [[18,9],[32,9]] : [[17,7],[33,7],[17,13],[33,13],[25,10]];
  for (const [px,py] of pillars) for (let dy=0;dy<2;dy++) for (let dx=0;dx<2;dx++){ t[(py+dy)*W+px+dx] = T_WALL; room[(py+dy)*W+px+dx] = -1; }
  const map = {W, H, t, room, rooms:[arena, start], seen:new Array(W*H).fill(0), kind:"boss", dark:false, pillars};
  R.map = map; R.items = []; R.traps = []; R.floorTurn = 0; R.mh = null; R.mhTriggered = true;
  R.stairs = {x:-1, y:-1}; R.leaderActs = 1; R.itemsKnown = false; R.floorReady = false;
  R.weather = null;
  for (const p of R.party){ p.af = {}; p.shield = 0; }
  // 味方は南の控え室に
  R.units = [];
  const L = R.party[0]; L.x = 26; L.y = 27; L.dir = 0;
  for (const u of R.party){ if (u!==L){ const p = freeNear(L.x, L.y); if (p){ u.x = p[0]; u.y = p[1]; u.dir = 0; } } R.units.push(u); }
  // 控え室に回復の道具
  const gifts = R.diff<=3 ? ["orange","orange"] : ["orange"];
  gifts.forEach((id,i) => R.items.push({x:22+i*8, y:26, id}));
  // ボス
  for (const k in BOSS_CACHE) delete BOSS_CACHE[k]; initBosses();
  const cid = bossFor(R.dg, info.mid);
  const lvBase = dg.lv + (R.floor-1)*dg.step + D.enemyLv;
  const lv = clamp(Math.round(lvBase + (info.mid ? 0 : 2)), 2, 100);
  const slots = abilSlots(cid);
  const slot = slots.includes(2) ? 2 : slots.length ? slots[0] : null;
  const total = CHARS[cid].st.reduce((a,b)=>a+b,0);
  const norm = clamp((560 + DUNGEONS.findIndex(d=>d.id===R.dg)*30) / total, 0.85, 1.1);
  const b = makeUnit(cid, lv, "enemy", D.enemyMul*norm, slot);
  const hpMul = info.mid ? [0,1.5,1.6,1.8,2.1,2.4,2.8][R.diff] : [0,2.3,2.5,2.8,3.2,3.7,4.3][R.diff];
  b.maxhp = Math.round(b.maxhp*hpMul); b.hp = b.maxhp;
  b.boss = true; b.x = 26; b.y = 6; b.dir = 4;
  // 技は覚えられる中で強いものを優先
  const ls = learnset(cid).filter(l => l.lv <= lv+12).map(l=>l.name);
  const power = n => { const m = MOVES[n]; return m.cat==="変化" ? 10 : m.cat==="虚空" ? m.pow*60 : m.pow; };
  const best = [...new Set(ls)].sort((x,y)=>power(y)-power(x)).slice(0,4);
  if (best.length) b.moves = best.map(n => ({name:n, pp:MOVES[n].pp*2, max:MOVES[n].pp*2, on:true}));
  R.units.push(b);
  // 取り巻き
  const nMin = info.mid ? 1 : 2;
  for (let i=0;i<nMin;i++){ const m = spawnEnemy(22+i*8, 8, {noAbil:true, lvAdd:-2}); m.minion = true; }
  const exName = CHARS[cid].ex[0] && MOVES[CHARS[cid].ex[0]] ? CHARS[cid].ex[0] : best[0] || "必殺技";
  R.boss = {uid:b.uid, cid, mid:!!info.mid, phase:1, awake:false, charge:null, lastCharge:0, special:exName};
  R.floorReady = true;
  for (const u of R.party) onEnterAbility(u, true);
  updateSeen();
  log(info.mid ? "強い気配がする…この先に中ボスがいる！" : "ただならぬ気配がする…ボスが待ち構えている！", "warn");
}
const bossUnit = () => RUN.boss && RUN.units.find(u => u.uid===RUN.boss.uid && u.hp>0);

// 控え室からアリーナに入ったら目覚める
function checkBoss(){
  const R = RUN, B = R.boss; if (!B || B.awake || B.defeated) return;
  const L = R.party[0];
  if (roomAt(L.x, L.y)!==0 && !(L.y < R.map.rooms[0].y + R.map.rooms[0].h + 2 && L.x===26)) return;
  B.awake = true; B.lastCharge = R.turn - 2;
  const rm = R.map.rooms[0], m = R.map;
  for (let y=rm.y-1;y<=rm.y+rm.h;y++) for (let x=rm.x-1;x<=rm.x+rm.w;x++) m.seen[y*m.W+x] = 1;
  const b = bossUnit(); if (!b) return;
  log(`${unitName(b)}「${pick(BOSS_LINES.intro)}」`, "boss");
  UIH.onEvent({type:"bossIntro", u:b, mid:B.mid});
  onEnterAbility(b);
  for (const u of R.units) if (u.minion) onEnterAbility(u);
}
function bossAct(u){
  const R = RUN, B = R.boss;
  if (!B || !B.awake) return;
  if (B.charge){
    // 予告した次のターン以降にだけ発動(同じターン内の連続行動では撃たない)
    if (R.turn >= B.charge.fireTurn) executeCharge(u);
    else log(`${unitName(u)}は力をためている…`, "dim");
    return;
  }
  const foes = R.units.filter(o => o.hp>0 && o.side!=="enemy" && roomAt(o.x,o.y)===0);
  const every = B.mid ? 6 : [0,6,5,5,4,4,3][R.diff] - (B.phase>=3 ? 1 : 0);
  if (foes.length && R.turn - B.lastCharge >= every){ startCharge(u, foes); return; }
  const foe = nearestFoe(u) || foes[0];
  if (foe) aiAttack(u, foe);
  else { const L = R.party[0]; stepToward(u, L.x, L.y); }
}
function arenaTiles(fn){
  const rm = RUN.map.rooms[0], out = [];
  for (let y=rm.y;y<rm.y+rm.h;y++) for (let x=rm.x;x<rm.x+rm.w;x++) if (tileAt(x,y)!==T_WALL && fn(x,y)) out.push([x,y]);
  return out;
}
// ボスから見て柱に遮られているか(柱の陰は安全)
function blockedFrom(bx, by, x, y){
  let dx = Math.abs(x-bx), dy = Math.abs(y-by), sx = bx<x?1:-1, sy = by<y?1:-1, err = dx-dy, cx = bx, cy = by;
  while (!(cx===x && cy===y)){ const e2 = 2*err; if (e2>-dy){ err-=dy; cx+=sx; } if (e2<dx){ err+=dx; cy+=sy; } if (cx===x && cy===y) break; if (tileAt(cx,cy)===T_WALL) return true; }
  return false;
}
function startCharge(u, foes){
  const R = RUN, B = R.boss;
  const pats = B.mid ? ["target","ring"] : B.phase>=2 ? ["target","cross","ring","nova","nova"] : ["target","cross","ring"];
  const pat = pick(pats);
  let tiles;
  // どの予告も「1歩」で範囲外へ出られる形にしている(大技novaだけは2ターン猶予)
  if (pat==="target"){ const set = new Set(); for (const f of foes) for (const [dx,dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) set.add((f.x+dx)+","+(f.y+dy)); tiles = arenaTiles((x,y)=>set.has(x+","+y)); }
  else if (pat==="cross") tiles = arenaTiles((x,y)=> (x===u.x || y===u.y || (R.diff>=4 && Math.abs(x-u.x)===Math.abs(y-u.y))) && !(x===u.x&&y===u.y));
  else if (pat==="ring"){ const r = R.diff>=4 ? 2 : 1; tiles = arenaTiles((x,y)=>{ const d = Math.max(Math.abs(x-u.x),Math.abs(y-u.y)); return d===r || (d===r+1 && R.diff>=6); }); }
  else tiles = arenaTiles((x,y)=> !(x===u.x&&y===u.y) && !blockedFrom(u.x,u.y,x,y));
  const wait = pat==="nova" ? (R.diff<=3 ? 3 : 2) : 1;
  B.charge = {tiles: tiles.map(([x,y])=>x+","+y), list: tiles, pat, fireTurn: R.turn + wait};
  B.lastCharge = R.turn;
  const hint = {target:"足元が狙われている！", cross:"縦横に攻撃が来る！", ring:"ボスの周りが危ない！", nova:"部屋全体に攻撃が来る！柱の陰に隠れろ！"}[pat];
  log(`${unitName(u)}は力をためている！ ${hint}`, "warn");
  UIH.onEvent({type:"charge", u, tiles, pat});
}
function executeCharge(u){
  const R = RUN, B = R.boss, c = B.charge; B.charge = null;
  const set = new Set(c.tiles);
  // 能力変化は無視した素の力で撃つ(積み技からの即死を防ぐ)
  const u0 = {...u, stg:{a:0,b:0,c:0,d:0,spd:0,acc:0,eva:0,mot:0}};
  const A = effStat(u0,"a"), C = effStat(u0,"c");
  const scale = [0,0.7,0.85,1,1.1,1.2,1.35][R.diff];
  const mv = {name:B.special, type:CHARS[u.cid].types[0], cat: A>=C ? "物理" : "特殊", pow: Math.round((B.mid ? 60 : 70 + 10*B.phase) * scale), acc:0, pp:1, range:"R", eff:{}, desc:""};
  log(`${unitName(u)}の${B.special}！`, "boss");
  UIH.onEvent({type:"blast", u, tiles:c.list, mv});
  let hit = 0;
  for (const t of [...R.units]){
    if (t.hp<=0 || !isFoe(u,t) || !set.has(t.x+","+t.y)) continue;
    const {dmg, tm} = calcDamage(u0, t, mv);
    hit++;
    if (tm===0){ log(`${unitName(t)}には効果がないようだ…`,"dim"); continue; }
    log(`${unitName(t)}に${dmg}のダメージ！`, "hurt");
    hpChange(t, -dmg, u);
  }
  if (!hit) log("うまくかわした！", "good");
  B.lastCharge = R.turn;
}
function bossPhaseCheck(u){
  const R = RUN, B = R.boss; if (!B || B.uid!==u.uid || u.hp<=0) return;
  if (B.phase===1 && u.hp <= u.maxhp*0.5){
    B.phase = 2;
    log(`${unitName(u)}「${pick(BOSS_LINES.phase2)}」`, "boss");
    UIH.onEvent({type:"phase", u, phase:2});
    setStage(u,"a",1); setStage(u,"c",1);
    const n = B.mid ? 1 : 2;
    for (let i=0;i<n;i++){ const p = freeNear(u.x, u.y); if (p){ const m = spawnEnemy(p[0], p[1], {lvAdd:-2}); m.minion = true; UIH.onEvent({type:"summon", u:m}); } }
    B.lastCharge = R.turn - 99; // すぐに大技
  } else if (B.phase===2 && !B.mid && R.diff>=3 && u.hp <= u.maxhp*0.25){
    B.phase = 3;
    log(`${unitName(u)}「${pick(BOSS_LINES.phase3)}」`, "boss");
    UIH.onEvent({type:"phase", u, phase:3});
    setStage(u,"spd",1); setStage(u,"mot",1);
  }
}
function onBossDown(t){
  const R = RUN, B = R.boss;
  B.defeated = true; B.charge = null;
  log(`${unitName(t)}「${pick(BOSS_LINES.down)}」`, "boss");
  log(`${B.mid ? "中ボス" : "ボス"}の${unitName(t)}をたおした！`, "good");
  // 取り巻きは逃げ出す
  for (const u of [...R.units]) if (u.side==="enemy" && u!==t){ R.units = R.units.filter(x=>x!==u); }
  log("残りの敵は逃げていった。", "dim");
  R.stairs = {x:t.x, y:t.y}; R.map.stairsKnown = true;
  log(B.mid ? "先へ進む階段が現れた！" : "出口が現れた！", "good");
  SAVE.bossBeaten = SAVE.bossBeaten || {}; SAVE.bossBeaten[R.dg + (B.mid?":mid":"")] = t.cid; writeSave();
  R.stats.bosses = (R.stats.bosses||0) + 1;
  UIH.onEvent({type:"bossDown", u:t});
  if (!SAVE.roster.includes(t.cid) && !R.recruited.includes(t.cid)) UIH.ask({type:"recruit", cid:t.cid, lv:Math.ceil((R.party[0].lv+1)/0.8), boss:true});
}
