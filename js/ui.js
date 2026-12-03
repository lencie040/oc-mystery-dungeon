// 画面・描画・入力
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const IMG_BASE = "https://raw.githubusercontent.com/lencie040/oc_zukan/main/illust/";
const imgCache = {};
function charImg(cid){
  const c = CHARS[cid]; if (!c.img) return null;
  if (!imgCache[cid]){ const im = new Image(); im.src = IMG_BASE + encodeURIComponent(c.img); imgCache[cid] = im; im.onload = () => draw(); }
  const im = imgCache[cid]; return im.complete && im.naturalWidth ? im : null;
}
function typeBadges(types){ return types.map(t=>`<span class="type" style="background:${TYPE_COLOR[t]||"#888"}">${t}</span>`).join(""); }
function avatarHTML(cid, size=40){
  const c = CHARS[cid]; const col = c.col[0] && c.col[0]!=="rainbow" ? c.col[0] : "#ccc";
  if (c.img) return `<span class="av" style="width:${size}px;height:${size}px;border-color:${col}"><img loading="lazy" src="${IMG_BASE+encodeURIComponent(c.img)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('b'),{textContent:'${esc(c.kanji)}'}))"></span>`;
  return `<span class="av" style="width:${size}px;height:${size}px;border-color:${col};background:${col}"><b style="font-size:${size*0.5}px;color:${textOn(col)}">${esc(c.kanji)}</b></span>`;
}
function textOn(hex){ if (!hex || hex[0]!=="#") return "#000"; const n = parseInt(hex.slice(1),16); return ((n>>16)*0.3+((n>>8)&255)*0.59+(n&255)*0.11) > 150 ? "#222" : "#fff"; }
function show(id){ document.querySelectorAll(".screen").forEach(s=>s.hidden = s.id!==id); document.body.dataset.screen = id; }
function toast(msg){ const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(()=>t.classList.remove("on"), 2200); }

const use3D = () => SAVE?.settings?.view !== "2d" && R3D.init();
function bgShow(){
  const host = $("#bg3d");
  if (!R3D.init()) { host.classList.add("flat"); return; }
  const pool = (SAVE ? SAVE.roster : []).concat(CHAR_DATA.filter(c=>c.img).map(c=>c.id).sort(()=>Math.random()-0.5)).filter((v,i,a)=>a.indexOf(v)===i);
  R3D.showcase(host, pool.slice(0,7)); R3D.resize();
}
// ================= タイトル =================
function titleScreen(){
  show("title"); if (R3D.mode) R3D.stop(); window.scrollTo(0,0); SND.startBgm("title");
  const has = !!loadSave(), run = loadRun();
  $("#title-buttons").innerHTML = `
    ${run ? `<button class="big primary" id="t-resume">冒険を再開する<small>${esc(DUNGEONS.find(d=>d.id===run.dg)?.name)} ${run.floor}F / ${DIFFS[run.diff].name}</small></button>` : ""}
    ${has ? `<button class="big ${run?"":"primary"}" id="t-continue">拠点から続ける</button>` : ""}
    <button class="big" id="t-new">${has?"最初から始める":"はじめる"}</button>
    <button class="big" id="t-import">セーブコードを読み込む</button>`;
  $("#t-resume") && ($("#t-resume").onclick = () => {
    if (run.over==="faint" && !confirm("リーダーはすでに倒れています。この難易度の敗北ペナルティを適用して冒険を終了しますか？")) return;
    RUN = run; enterDungeonScreen();
  });
  $("#t-continue") && ($("#t-continue").onclick = () => townScreen());
  $("#t-new").onclick = () => { if (has && !confirm("新しい相棒を確定すると今のセーブデータは消えます。本当に最初から始めますか？\n(先にセーブコードを控えておくと安心です)")) return; oshiScreen(); };
  $("#t-import").onclick = () => importDialog(() => titleScreen());
}
function importDialog(after){
  modal(`<h3>セーブコードを読み込む</h3><p class="dim">他の端末で「記録・セーブ」から発行したコードを貼り付けてください。今の端末のデータは上書きされます。</p>
    <textarea id="imp" rows="6" placeholder="OCD1-..."></textarea>
    <div class="row"><button class="primary" id="imp-ok">読み込む</button><button id="imp-x">やめる</button></div>`);
  $("#imp-x").onclick = closeModal;
  $("#imp-ok").onclick = () => { try { importCode($("#imp").value); closeModal(); toast("読み込みました！"); after(); } catch(e){ alert(e.message); } };
}

// ================= 推しキャラ選択 =================
function charGrid(container, list, onPick, opts={}){
  const render = () => {
    const q = (container.querySelector(".search")?.value || "").trim();
    const tf = container.querySelector(".tfilter")?.value || "";
    const normalize = value => String(value || "").normalize("NFKC").toLowerCase().replace(/[ァ-ヶ]/g, k => String.fromCharCode(k.charCodeAt(0)-96));
    const term = normalize(q);
    const items = list.filter(c => (!tf || c.types.includes(tf)) &&
      (!term || [c.name,c.kana,c.id,c.group].some(v => normalize(v).includes(term))));
    const order = container.querySelector(".order")?.value;
    if (order === "name") items.sort((a,b)=>a.kana.localeCompare(b.kana,"ja"));
    if (order === "stats") {
      const total = c => c.st.reduce((a,b)=>a+b,0);
      items.sort((a,b)=>total(b)-total(a));
    }
    const lucky = container.querySelector(".lucky");
    if (lucky) {
      lucky.disabled = !items.length;
      lucky.onclick = () => onPick(items[Math.floor(Math.random()*items.length)]);
    }
    container.querySelector(".grid").innerHTML = items.slice(0, opts.limit||600).map(c => `
      <button class="card ${opts.mark&&opts.mark(c)||""}" data-id="${c.id}">${avatarHTML(c.id,48)}
        <span class="cn">${esc(c.name)}</span><span class="ct">${typeBadges(c.types)}</span>
        <span class="cs">合計${c.st.reduce((a,b)=>a+b,0)}</span></button>`).join("") || `<p class="dim">見つかりません</p>`;
    container.querySelector(".count").textContent = `${items.length}体`;
  };
  container.innerHTML = `<div class="filters"><input type="search" aria-label="キャラ検索" class="search" placeholder="名前・読み・番号・族で検索"><select aria-label="タイプ" class="tfilter"><option value="">全タイプ</option>${TYPES.map(t=>`<option>${t}</option>`).join("")}</select>${container.id==="oshi-grid" ? '<select class="order" aria-label="並べ替え"><option>標準順</option><option value="name">読み順</option><option value="stats">能力合計順</option></select><button class="lucky">✦ おまかせ</button>' : ""}<span aria-live="polite" class="count dim"></span></div><div class="grid"></div>`;
  container.querySelector(".search").oninput = render;
  container.querySelector(".filters").onchange = e => { if (e.target.matches("select")) render(); };
  container.querySelector(".grid").onclick = e => { const b = e.target.closest(".card"); if (b) onPick(CHARS[b.dataset.id]); };
  render();
}
function charDetailHTML(c, lv){
  const s = c.st, names = ["HP","こうげき","ぼうぎょ","とくこう","とくぼう","すばやさ"];
  const ls = learnset(c.id);
  return `<div class="detail"><div class="dh">${avatarHTML(c.id,72)}<div><h3>${esc(c.name)} <small class="dim">No.${c.id}</small></h3>${typeBadges(c.types)}<div class="dim">${esc(c.group||"")} ${esc(c.faction||"")}</div></div></div>
   <table class="stats">${s.map((v,i)=>`<tr><th>${names[i]}</th><td>${v}</td><td><span class="bar" style="width:${Math.min(100,v/1.8)}%"></span></td></tr>`).join("")}</table>
   ${abilSectionHTML(c.id, !!(SAVE && SAVE.roster.includes(c.id)) && !RUN)}
   <h4>覚える技</h4><table class="moves">${ls.map(l=>moveRowHTML(MOVES[l.name], `Lv${l.lv}`)).join("")}</table></div>`;
}
function abilSectionHTML(cid, selectable){
  const slots = abilSlots(cid); if (!slots.length) return "";
  const cur = SAVE?.abilSel?.[cid] ?? slots[0];
  return `<h4>特性 ${selectable?'<small class="dim">(冒険で使う特性を選べます)</small>':""}</h4>` + slots.map(i => {
    const a = abilOf(cid, i), locked = i===2 && !dreamUnlocked(cid);
    return `<div class="abilbox ${selectable && cur===i && !locked ? "on":""}"><b>${["通常特性1","通常特性2","夢特性"][i]}: ${esc(a.name)}</b>
      ${selectable && !locked ? `<button class="small" data-abil="${i}" ${cur===i?"disabled":""}>${cur===i?"使用中":"これにする"}</button>`:""}
      ${locked ? `<div class="warn" style="font-size:12px">🔒 Lv4以上の難易度でダンジョンをクリアすると解放${CHARS[cid].abUnlock?`(原作の解禁条件: ${esc(CHARS[cid].abUnlock)})`:""}</div>`:""}
      <div class="orig">${esc(a.desc)}</div><div class="eff">ダンジョンでの効果: ${esc(a.text)}</div></div>`; }).join("");
}
function bindAbilSelect(cid, rerender){
  document.querySelectorAll("[data-abil]").forEach(b => b.onclick = () => { SAVE.abilSel = SAVE.abilSel || {}; SAVE.abilSel[cid] = +b.dataset.abil; writeSave(); SND.play("select"); rerender(); });
}
function unitAbilHTML(u){ if (!u.abil) return ""; const a = abilOf(u.cid, u.abil.slot); return `<div class="abilbox"><b>特性: ${esc(a.name)}</b><div class="eff">${esc(a.text)}</div></div>`; }
function moveRowHTML(mv, pre="", extra=""){
  const pw = mv.cat==="虚空" ? `虚${mv.pow}` : mv.cat==="変化" ? "—" : mv.pow;
  return `<tr title="${esc(mv.desc||"")}"><td class="dim">${pre}</td><td><b>${esc(mv.name)}</b>${mv.src==="sheet"?" <small class=\"tag\">OC</small>":mv.src==="guess"?" <small class=\"tag\">推定</small>":""}</td><td>${mv.type?`<span class="type" style="background:${TYPE_COLOR[mv.type]}">${mv.type}</span>`:""}</td><td>${mv.cat}</td><td>威力${pw}</td><td>命中${mv.acc||"—"}</td><td>PP${mv.pp}</td><td>${RANGE_NAME[mv.range]}</td>${extra}</tr>`;
}
function oshiScreen(){
  show("oshi"); bgShow();
  charGrid($("#oshi-grid"), CHAR_DATA, c => {
    modal(`${charDetailHTML(c)}<p>このキャラを<b>推し</b>にしますか？ 推しは最初から仲間にいて、いつでも冒険に連れて行けます。他のキャラはダンジョンで仲間にしよう。</p>
      <div class="row"><button class="primary" id="o-ok">${esc(c.name)}に決めた！</button><button id="o-x">選びなおす</button></div>`);
    $("#o-x").onclick = closeModal;
    $("#o-ok").onclick = () => { clearRun(); RUN = null; townTab = "dungeon"; window.scrollTo(0,0); SAVE = newSave(c.id); writeSave(); closeModal(); townScreen(); toast(`${c.name}と冒険を始めよう！`); };
  });
}

// ================= 拠点 =================
let townTab = "dungeon";
function townScreen(tab){
  if (tab) townTab = tab;
  if ($("#town").hidden || R3D.mode!=="show") { show("town"); bgShow(); }
  SND.startBgm("town");
  $("#town-gold").textContent = `${SAVE.gold}G`;
  $("#town-oshi").innerHTML = avatarHTML(SAVE.oshi, 36) + `<span>${esc(CHARS[SAVE.oshi].name)}の拠点</span>`;
  document.querySelectorAll("#town-tabs button").forEach(b => { b.classList.toggle("on", b.dataset.tab===townTab); b.onclick = () => townScreen(b.dataset.tab); });
  const body = $("#town-body");
  ({dungeon:tabDungeon, party:tabParty, storage:tabStorage, shop:tabShop, record:tabRecord, help:tabHelp})[townTab](body);
}
const isUnlocked = dg => !dg.req || SAVE.cleared[dg.req];
function tabDungeon(body){
  body.innerHTML = `<div class="dlist">${DUNGEONS.map(dg => {
    const ok = isUnlocked(dg), cl = SAVE.cleared[dg.id] || {};
    return `<button class="dcard ${ok?"":"locked"}" data-id="${dg.id}" style="--c:${dg.color};--w:${dg.wall}">
      <b>${ok?esc(dg.name):"？？？"}</b><span>${dg.floors}F ・ 敵Lv${dg.lv}〜</span>
      <span class="types">${ok?(dg.types?typeBadges(dg.types):"全タイプ"):`「${esc(DUNGEONS.find(d=>d.id===dg.req).name)}」をクリアで解放`}</span>
      ${ok ? `<span class="dim" style="font-size:12px">ボス: ${SAVE.bossBeaten?.[dg.id] ? esc(CHARS[SAVE.bossBeaten[dg.id]].name) : "？？？"}${dg.floors>=10 ? ` / 中ボス(${Math.floor(dg.floors/2)}F): ${SAVE.bossBeaten?.[dg.id+":mid"] ? esc(CHARS[SAVE.bossBeaten[dg.id+":mid"]].name) : "？？？"}` : ""}</span>` : ""}
      <span class="stars">${[1,2,3,4,5,6].map(l=>`<i class="${cl[l]?"got":""}" title="Lv${l}">${l}</i>`).join("")}</span></button>`; }).join("")}</div>`;
  body.querySelectorAll(".dcard").forEach(b => b.onclick = () => { const dg = DUNGEONS.find(d=>d.id===b.dataset.id); if (!isUnlocked(dg)) return toast("まだ行けない"); prepScreen(dg); });
}
function prepScreen(dg){
  const st = {diff: SAVE.lastDiff || 1, leader: SAVE.lastLeader && SAVE.roster.includes(SAVE.lastLeader) ? SAVE.lastLeader : SAVE.oshi, partners: (SAVE.lastPartners||[]).filter(id=>SAVE.roster.includes(id)), bring:{}};
  const render = () => {
    const D = DIFFS[st.diff];
    st.partners = st.partners.filter(id=>id!==st.leader).slice(0, D.maxParty-1);
    if (!D.bring) st.bring = {};
    const bringN = Object.values(st.bring).reduce((a,b)=>a+b,0);
    const cl = SAVE.cleared[dg.id] || {};
    modal(`<h3>${esc(dg.name)} <small class="dim">${dg.floors}F</small></h3>
      <h4>難易度</h4><div class="diffs">${[1,2,3,4,5,6].map(l=>`<button class="diff d${l} ${st.diff===l?"on":""}" data-l="${l}">Lv${l}${cl[l]?" ★":""}</button>`).join("")}</div>
      <div class="diffdesc"><b>${D.name}</b><p>${D.desc}</p>
      <ul class="rules"><li>倒れたとき: ${({none:"何も失わない",half:"所持金とバッグの道具の半分を失う",all:"所持金とバッグの道具をすべて失う"})[D.penalty]}</li>
      <li>パーティ: 最大${D.maxParty}人 / バッグ: ${D.bag}個 / 道具の持ち込み: ${D.bring?"できる":"できない"}</li>
      <li>識別: ${D.ident?"種と玉は未識別":"すべて識別済み"} / ワナ: ${D.trapsVisible?"最初から見える":"踏むまで見えない"} / 風: ${D.wind?D.wind+"ターンで吹き飛ばされる":"なし"}</li>
      <li>仲間の登録: ${st.diff<=3?"仲間にした瞬間":"クリアまたは脱出したとき"}</li></ul></div>
      <h4>リーダー</h4><div class="pick-row" id="p-leader">${avatarHTML(st.leader,40)} <b>${esc(CHARS[st.leader].name)}</b> <button class="small" id="p-chl">変更</button></div>
      ${D.maxParty>1?`<h4>パートナー (${st.partners.length}/${D.maxParty-1})</h4><div class="pick-row">${st.partners.map(id=>`<span class="chip" data-id="${id}">${avatarHTML(id,28)}${esc(CHARS[id].name)} ✕</span>`).join("")} <button class="small" id="p-add" ${st.partners.length>=D.maxParty-1?"disabled":""}>追加</button></div>`:""}
      ${D.bring?`<h4>持ち込む道具 (${bringN}/${D.bag})</h4><div class="bring">${Object.entries(SAVE.storage).filter(([,n])=>n>0).map(([id,n])=>`<div class="bi"><span>${ItemArt.img(id,true)} ${ITEMS[id].name}</span><span class="dim">倉庫${n}</span><button class="small" data-m="${id}">−</button><b>${st.bring[id]||0}</b><button class="small" data-p="${id}">＋</button></div>`).join("") || '<p class="dim">倉庫は空です</p>'}</div>`:""}
      ${D.startItems && Object.keys(D.startItems).length ? `<p class="dim">この難易度ではおまけで ${Object.entries(D.startItems).map(([k,n])=>ITEMS[k].name+"×"+n).join("、")} を持って出発します。</p>`:""}
      <div class="row"><button class="primary big" id="p-go">出発！</button><button id="p-x">もどる</button></div>`);
    document.querySelectorAll(".diff").forEach(b => b.onclick = () => { st.diff = +b.dataset.l; render(); });
    $("#p-x").onclick = closeModal;
    $("#p-chl").onclick = () => pickMember(id => { st.leader = id; render(); }, render);
    $("#p-add") && ($("#p-add").onclick = () => pickMember(id => { if (id!==st.leader && !st.partners.includes(id)) st.partners.push(id); render(); }, render, [st.leader, ...st.partners]));
    document.querySelectorAll(".chip").forEach(c => c.onclick = () => { st.partners = st.partners.filter(i=>i!==c.dataset.id); render(); });
    document.querySelectorAll("[data-p]").forEach(b => b.onclick = () => { const id=b.dataset.p; if ((st.bring[id]||0) < SAVE.storage[id] && bringN < D.bag){ st.bring[id]=(st.bring[id]||0)+1; render(); } });
    document.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { const id=b.dataset.m; if (st.bring[id]>0){ st.bring[id]--; render(); } });
    $("#p-go").onclick = () => { SAVE.lastDiff = st.diff; SAVE.lastLeader = st.leader; SAVE.lastPartners = st.partners; closeModal(); startRun(dg, st.diff, [st.leader, ...st.partners], st.bring); };
  };
  render();
}
function pickMember(cb, back, exclude=[]){
  modal(`<h3>仲間を選ぶ</h3><div id="pm"></div><div class="row"><button id="pm-x">もどる</button></div>`, true);
  charGrid($("#pm"), SAVE.roster.map(id=>CHARS[id]).filter(c=>!exclude.includes(c.id)), c => cb(c.id));
  $("#pm-x").onclick = back;
}
function tabParty(body){
  body.innerHTML = `<p class="dim">仲間にしたキャラ: ${SAVE.roster.length} / ${CHAR_DATA.length}体。タップで詳細。</p><div id="roster"></div>`;
  const open = c => { modal(charDetailHTML(c) + `<div class="row"><button id="cd-x">閉じる</button></div>`); $("#cd-x").onclick = closeModal; bindAbilSelect(c.id, () => open(c)); };
  charGrid($("#roster"), SAVE.roster.map(id=>CHARS[id]), open, {mark:c=>c.id===SAVE.oshi?"oshi":""});
}
function tabStorage(body){
  const e = Object.entries(SAVE.storage).filter(([,n])=>n>0);
  body.innerHTML = `<h3>倉庫</h3>${e.length?`<table class="items">${e.map(([id,n])=>`<tr><td>${ItemArt.img(id,true)}</td><td>${ITEMS[id].name}</td><td>×${n}</td><td class="dim">${ITEMS[id].desc}</td></tr>`).join("")}</table>`:'<p class="dim">空っぽです。ダンジョンで拾った道具はクリアすると倉庫に入ります。</p>'}`;
}
function tabShop(body){
  body.innerHTML = `<h3>道具屋</h3><p class="dim">所持金 ${SAVE.gold}G</p><table class="items">${SHOP_ITEMS.map(id=>`<tr><td>${ItemArt.img(id,true)}</td><td>${ITEMS[id].name}</td><td>${ITEMS[id].price}G</td><td class="dim">${ITEMS[id].desc}</td><td>倉庫${SAVE.storage[id]||0}</td><td><button class="small" data-b="${id}">買う</button> <button class="small" data-s="${id}" ${SAVE.storage[id]?"":"disabled"}>売る</button></td></tr>`).join("")}</table>`;
  body.querySelectorAll("[data-b]").forEach(b => b.onclick = () => { const id = b.dataset.b; if (SAVE.gold < ITEMS[id].price) return toast("お金が足りない"); SAVE.gold -= ITEMS[id].price; SAVE.storage[id] = (SAVE.storage[id]||0)+1; writeSave(); townScreen(); });
  body.querySelectorAll("[data-s]").forEach(b => b.onclick = () => { const id = b.dataset.s; if (!SAVE.storage[id]) return; SAVE.storage[id]--; SAVE.gold += Math.floor(ITEMS[id].price/2); writeSave(); townScreen(); });
}
function tabRecord(body){
  const s = SAVE.stats;
  body.innerHTML = `<h3>記録</h3><p>冒険 ${s.runs}回 / クリア ${s.clears}回 / 倒れた ${s.faints}回 / 倒した敵 ${s.kills}体 / 仲間 ${SAVE.roster.length}体</p>
   <h3>セーブコード</h3><p class="dim">このコードを別の端末で「セーブコードを読み込む」に貼ると続きから遊べます。</p>
   <label><input type="checkbox" id="inc-run"> 冒険中のデータも含める(中断中の冒険があれば)</label>
   <textarea id="code" rows="5" readonly></textarea><div class="row"><button class="primary" id="c-copy">コピー</button><button id="c-imp">コードを読み込む</button></div>
   <h3>設定</h3>
   <label><input type="checkbox" id="s-auto" ${SAVE.settings.autoPick?"checked":""}> 道具を自動で拾う</label><br>
   <label><input type="checkbox" id="s-st" ${SAVE.settings.stairsConfirm?"checked":""}> 階段で確認する</label><br>
   <label>マスの大きさ(2D) <select id="s-tile"><option value="0">自動</option><option value="24">小</option><option value="32">中</option><option value="44">大</option></select></label>
   ${gfxSettingsHTML()}
   <h3>データ</h3><button id="s-reset" class="danger">セーブデータを消す</button>`;
  const upd = () => $("#code").value = exportCode($("#inc-run").checked);
  upd(); $("#inc-run").onchange = upd;
  $("#c-copy").onclick = () => { navigator.clipboard?.writeText($("#code").value).then(()=>toast("コピーしました"), ()=>{ $("#code").select(); document.execCommand("copy"); toast("コピーしました"); }); };
  $("#c-imp").onclick = () => importDialog(() => townScreen());
  $("#s-auto").onchange = e => { SAVE.settings.autoPick = e.target.checked; writeSave(); };
  $("#s-st").onchange = e => { SAVE.settings.stairsConfirm = e.target.checked; writeSave(); };
  $("#s-tile").value = SAVE.settings.tile; $("#s-tile").onchange = e => { SAVE.settings.tile = +e.target.value; writeSave(); };
  bindGfxSettings();
  $("#s-reset").onclick = () => { if (confirm("本当に全部消しますか？元に戻せません。")) { localStorage.removeItem(SAVE_KEY); clearRun(); SAVE=null; titleScreen(); } };
}
function tabHelp(body){ body.innerHTML = $("#help-template").innerHTML; }

// ================= 冒険開始・終了 =================
function startRun(dg, diff, ids, bring){
  const D = DIFFS[diff];
  const shuffle = a => a.map(v=>[Math.random(),v]).sort((x,y)=>x[0]-y[0]).map(x=>x[1]);
  const seeds = Object.keys(ITEMS).filter(k=>ITEMS[k].cat==="seed"), orbs = Object.keys(ITEMS).filter(k=>ITEMS[k].cat==="orb");
  const un = {}; shuffle(UNIDENT_SEED).forEach((n,i)=>{ if (seeds[i]) un[seeds[i]] = n; }); shuffle(UNIDENT_ORB).forEach((n,i)=>{ if (orbs[i]) un[orbs[i]] = n; });
  RUN = {dg:dg.id, diff, floor:1, party:[], units:[], bag:[], gold:0, belly:100, bellyMax:100, turn:0, known:[], unidentNames:un, recruited:[], stats:{kills:0}, over:null, logs:[]};
  for (const id of ids){ const u = makeUnit(id, 1, "party"); RUN.party.push(u); }
  for (const [id,n] of Object.entries(bring)){ for (let i=0;i<n;i++){ if (ITEMS[id].stack){ const s = RUN.bag.find(b=>b.id===id); if (s) s.n++; else RUN.bag.push({id,n:1}); } else RUN.bag.push({id}); } SAVE.storage[id] -= n; }
  // 持ち込んだ道具は識別済み
  for (const id of Object.keys(bring)) if (bring[id]>0) RUN.known.push(id);
  for (const [id,n] of Object.entries(D.startItems||{})){ for (let i=0;i<n;i++) RUN.bag.push({id}); RUN.known.push(id); }
  SAVE.stats.runs++; writeSave();
  genFloor();
  RUN.logs = [];
  enterDungeonScreen(true);
}
function finishRun(){
  const R = RUN, D = DIFFS[R.diff], dg = DUNGEONS.find(d=>d.id===R.dg);
  const res = R.over;
  const success = res==="clear" || res==="escape";
  let lost = [];
  if (success){
    for (const b of R.bag) SAVE.storage[b.id] = (SAVE.storage[b.id]||0) + (b.n||1);
    SAVE.gold += R.gold;
    for (const cid of R.recruited) addToRoster(cid);
    if (res==="clear" && R.diff>=4){ SAVE.dream = SAVE.dream || {}; for (const p of R.party){ if (!SAVE.dream[p.cid] && CHARS[p.cid].ab?.[2]){ SAVE.dream[p.cid] = true; lost.push(`${CHARS[p.cid].name}の夢特性「${abilOf(p.cid,2).name}」が解放された！`); } } }
    if (res==="clear"){ SAVE.cleared[dg.id] = SAVE.cleared[dg.id] || {}; const first = !SAVE.cleared[dg.id][R.diff]; SAVE.cleared[dg.id][R.diff] = true; SAVE.stats.clears++; const bonus = Math.floor(dg.floors*20*R.diff*(first?2:1)); SAVE.gold += bonus; lost.push(`クリアボーナス ${bonus}G${first?"(初回2倍)":""}`); }
  } else {
    SAVE.stats.faints++;
    if (D.penalty==="none"){ for (const b of R.bag) SAVE.storage[b.id] = (SAVE.storage[b.id]||0)+(b.n||1); SAVE.gold += R.gold; lost.push("何も失わなかった(Lv1の救済)"); }
    else if (D.penalty==="half"){ const keep = R.bag.filter(()=>Math.random()<0.5); for (const b of keep) SAVE.storage[b.id] = (SAVE.storage[b.id]||0)+(b.n||1); lost.push(`所持金${R.gold}Gと、道具${R.bag.length-keep.length}個を失った`); }
    else lost.push(`所持金${R.gold}Gとバッグの道具${R.bag.length}個をすべて失った`);
  }
  SAVE.stats.kills += R.stats.kills;
  writeSave(); clearRun();
  SND.play(success ? "clear" : "gameover");
  const title = {clear:"ダンジョンクリア！", escape:"脱出成功", faint:"たおれてしまった…", wind:"吹き飛ばされた…", giveup:"あきらめた…"}[res];
  const newMembers = R.recruited.filter(c=>SAVE.roster.includes(c));
  modal(`<h2>${title}</h2><p>${esc(dg.name)} ${R.floor}F / ${D.name}</p><p>ターン数 ${R.turn} / 倒した敵 ${R.stats.kills}</p>
    <ul>${lost.map(l=>`<li>${l}</li>`).join("")}</ul>
    ${newMembers.length?`<h4>新しい仲間</h4><div class="pick-row">${newMembers.map(c=>`<span class="chip">${avatarHTML(c,28)}${esc(CHARS[c].name)}</span>`).join("")}</div>`:""}
    ${!success && R.recruited.length && R.diff>=4 ? `<p class="dim">この難易度では、途中で仲間にしたキャラは登録されませんでした。</p>`:""}
    <div class="row"><button class="primary" id="r-ok">拠点へもどる</button></div>`);
  $("#r-ok").onclick = () => { closeModal(); RUN = null; townScreen("dungeon"); };
}

// ================= ダンジョン画面 =================
let dangerTiles = null;
function bigText(text, color){ const b = $("#bigtext"); b.textContent = text; b.style.color = color; b.classList.remove("on"); void b.offsetWidth; b.classList.add("on"); }
function bossIntro(u, mid){
  const c = CHARS[u.cid], el = $("#bossintro");
  el.innerHTML = `<div class="bi-in"><div class="bi-tag">${mid ? "MID BOSS" : "BOSS"}</div>${c.img ? `<img src="${IMG_BASE+encodeURIComponent(c.img)}" alt="">` : avatarHTML(u.cid, 160)}<div class="bi-name">${esc(c.name)}</div><div class="bi-sub">Lv${u.lv} ${typeBadges(c.types)}${u.abil ? ` ・ 特性「${esc(abilOf(u.cid,u.abil.slot).name)}」` : ""}</div></div>`;
  el.classList.add("on"); busy = true;
  SND.play("bossIntro"); SND.startBgm("boss");
  if (R3D.mode==="game") R3D.focusOn(u.x, u.y, 2200);
  setTimeout(() => { el.classList.remove("on"); busy = false; after(); }, 2300);
}
let cv, ctx, mm, mmctx, TS = 32, preview = null, pops = [], busy = false, askQ = [], dashing = false, turnMode = false, flash = null;
function enterDungeonScreen(fresh){
  for (const u of RUN.units.concat(RUN.party)){ u.af = u.af || {}; u.shield = u.shield || 0; if (u.abil===undefined){ const sl = pickAbilSlot(u.cid, u.side); u.abil = sl===null ? null : {slot:sl}; } }
  show("game");
  cv = $("#cv"); ctx = cv.getContext("2d"); mm = $("#minimap"); mmctx = mm.getContext("2d");
  if (use3D()){ R3D.stop(); R3D.mapRef = null; R3D.mount($("#map-wrap"), "game"); cv.hidden = true; } else { R3D.stop(); cv.hidden = false; R3D.canvas?.remove(); }
  SND.startBgm(RUN.boss && RUN.boss.awake && !RUN.boss.defeated ? "boss" : RUN.dg);
  dangerTiles = RUN.boss?.charge ? RUN.boss.charge.list : null;
  UIH = {log: addLog, onEvent, ask: a => { askQ.push(a); }};
  RUN.logs = RUN.logs || [];
  renderLog();
  resize();
  floorBanner();
  if (fresh && RUN.diff===1) addLog("ヒント: 1〜4キーで技、Mで技メニュー(範囲と相性を確認できる)、Iで道具。", "tip");
  saveRun();
  refresh();
}
function floorBanner(){
  const dg = DUNGEONS.find(d=>d.id===RUN.dg), m = RUN.map;
  const b = $("#banner"); b.innerHTML = `<b>${esc(dg.name)}</b><br>${RUN.floor}F${m.kind==="maze"?"<small>迷路の階</small>":m.kind==="big"?"<small>大部屋</small>":""}${m.dark?"<small>暗い階</small>":""}${m.kind==="boss"?`<small>${RUN.boss?.mid?"中ボスの間":"ボスの間"}</small>`:""}`;
  if(FLOOR_NAMES[m.kind]) b.innerHTML+="<small>"+FLOOR_NAMES[m.kind]+"</small>";
  b.classList.add("on"); setTimeout(()=>b.classList.remove("on"), 1300);
  const last = RUN.logs[RUN.logs.length-1]; if (!last || last[0]!==`―― ${RUN.floor}F ――`) addLog(`―― ${RUN.floor}F ――`, "floor");
}
function logSfx(msg, cls){
  if (/急所/.test(msg)) SND.play("crit");
  else if (/ばつぐん/.test(msg)) SND.play("super");
  else if (/外れた|当たらなかった/.test(msg)) SND.play("miss");
  else if (/レベル\d+に上がった/.test(msg)) SND.play("levelup");
  else if (/仲間になった/.test(msg)) SND.play("recruit");
  else if (/をたおした/.test(msg)) SND.play("enemyDown");
  else if (/はたおれた/.test(msg)) SND.play("faint");
  else if (/モンスターハウス/.test(msg)) SND.play("alarm");
  else if (/を踏んだ/.test(msg)) SND.play("trap");
  else if (/ワープ/.test(msg)) SND.play("warp");
  else if (/拾った/.test(msg)) SND.play("pickup");
  else if (/回復|治った|復活/.test(msg) && cls!=="dim") SND.play("heal");
  else if (cls==="buff") SND.play("buff");
  else if (cls==="debuff") SND.play("debuff");
}
function addLog(msg, cls=""){
  if (!RUN) return;
  logSfx(msg, cls);
  RUN.logs.push([msg, cls]); if (RUN.logs.length > 300) RUN.logs.splice(0, RUN.logs.length-300);
  const el = $("#log"); if (!el) return;
  const d = document.createElement("div"); d.className = cls; d.textContent = msg; el.appendChild(d);
  while (el.children.length > 80) el.firstChild.remove();
  el.scrollTop = el.scrollHeight;
  const ml = $("#mlog"); if (ml){ ml.innerHTML = RUN.logs.slice(-3).map(([m,c])=>`<div class="${c}">${esc(m)}</div>`).join(""); }
}
function renderLog(){ const el = $("#log"); el.innerHTML = RUN.logs.slice(-80).map(([m,c])=>`<div class="${c}">${esc(m)}</div>`).join(""); el.scrollTop = el.scrollHeight; }
function onEvent(e){
  if (R3D.mode==="game") R3D.event(e);
  if (e.type==="pop" && String(e.text).startsWith("-")) SND.play("hit");
  if (e.type==="move" && e.mv.name!=="通常攻撃") SND.play("move", {f: 300 + (TYPES.indexOf(e.mv.type)+1)*40});
  if (e.type==="bossIntro") bossIntro(e.u, e.mid);
  else if (e.type==="charge"){ dangerTiles = e.tiles; SND.play("charge"); toast(e.pat==="nova" ? "柱の陰に隠れろ！" : "赤いマスから離れろ！"); }
  else if (e.type==="blast"){ dangerTiles = null; SND.play("explode"); }
  else if (e.type==="phase"){ SND.play("phase"); bigText(e.phase===2 ? "本気モード！" : "怒り状態！", "#ff6a4a"); }
  else if (e.type==="bossDown"){ dangerTiles = null; SND.play("bossDown"); bigText(RUN.boss?.mid ? "中ボス撃破！" : "BOSS DEFEATED", "#ffd84a"); setTimeout(()=>SND.startBgm(RUN?.dg||"town"), 2500); }
  if (e.type==="pop") pops.push({...e, t:performance.now()});
  else if (e.type==="move"){ flash = {tiles:e.tiles, color: e.u.side==="enemy"?"rgba(255,60,60,.35)":"rgba(80,200,255,.35)", t:performance.now()}; }
  else if (e.type==="throw"){ flash = {tiles:[e.to], color:"rgba(255,255,255,.4)", t:performance.now()}; }
  else if (e.type==="shake"){ cv.classList.remove("shake"); void cv.offsetWidth; cv.classList.add("shake"); }
  else if (e.type==="nextfloor") askQ.unshift({type:"fall"});
}
function refresh(){
  if (!RUN) return;
  draw(); drawSide();
  if (RUN.over){ if (!RUN.finishing){ RUN.finishing = true; askQ = []; closeModal(); setTimeout(finishRun, 600); } return; }
  processAsk();
}
function processAsk(){
  if (isModalOpen() || !askQ.length) return;
  const a = askQ.shift();
  if(a.type==="site"){
    if(siteAt(RUN.party[0].x,RUN.party[0].y)===a.site) openSite(a.site);
    else processAsk();
    return;
  }
  if (a.type==="fall"){ nextFloor(); return; }
  if (a.type==="stairs"){
    if (!SAVE.settings.stairsConfirm){ nextFloor(); return; }
    menuModal("階段がある。進む？", [["進む", ()=>{ closeModal(); nextFloor(); }], ["やめる", ()=>{ closeModal(); refresh(); }]]);
  } else if (a.type==="recruit"){
    const c = CHARS[a.cid];
    modal(`<div class="dh">${avatarHTML(a.cid,64)}<div><h3>${a.boss ? `${esc(c.name)}「あなたたちについて行ってもいい？」` : `${esc(c.name)}が仲間になりたそうにこちらを見ている！`}</h3>${typeBadges(c.types)}</div></div><p>仲間にしますか？</p>
      <div class="row"><button class="primary" id="rc-y">仲間にする</button><button id="rc-n">やめておく</button></div>`);
    $("#rc-y").onclick = () => { closeModal(); acceptRecruit(a.cid, a.lv); refresh(); };
    $("#rc-n").onclick = () => { closeModal(); refresh(); };
    $("#rc-y").focus();
  } else if (a.type==="learn"){
    const u = a.unit, nm = MOVES[a.move];
    modal(`<h3>${esc(unitName(u))}は${esc(a.move)}を覚えたい！</h3><p>でも技は4つまで。忘れる技を選んでください。</p>
      <table class="moves sel">${moveRowHTML(nm,"新")}${u.moves.map((m,i)=>moveRowHTML(MOVES[m.name],"",`<td><button class="small" data-f="${i}">忘れる</button></td>`)).join("")}</table>
      <p class="dim">${esc(nm.desc||"")}</p><div class="row"><button id="ln-n">${esc(a.move)}を覚えない</button></div>`);
    document.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { const i = +b.dataset.f; const old = u.moves[i].name; u.moves[i] = {name:a.move, pp:nm.pp, max:nm.pp, on:true}; addLog(`${unitName(u)}は${old}を忘れて${a.move}を覚えた！`,"lvup"); closeModal(); refresh(); });
    $("#ln-n").onclick = () => { closeModal(); refresh(); };
  }
}
function nextFloor(){
  const dg = DUNGEONS.find(d=>d.id===RUN.dg);
  if (RUN.floor >= dg.floors){ RUN.over = "clear"; refresh(); return; }
  if (!nextFloor.fading){ nextFloor.fading = true; busy = true; $("#fade").classList.add("on"); SND.play("stairs"); setTimeout(() => { nextFloor.fading = false; busy = false; nextFloorNow(); setTimeout(()=>$("#fade").classList.remove("on"), 80); }, 280); return; }
}
function nextFloorNow(){
  RUN.floor++;
  for (const p of RUN.party){ p.stg = {a:0,b:0,c:0,d:0,spd:0,acc:0,eva:0,mot:0}; delete p.status.quick; }
  genFloor(); floorBanner(); saveRun(); refresh();
}

// ---------- 描画 ----------
function resize(){
  const wrap = $("#map-wrap");
  const w = wrap.clientWidth, h = wrap.clientHeight;
  TS = SAVE.settings.tile || (w < 600 ? 28 : 34);
  if (R3D.mode) R3D.resize();
  const dpr = window.devicePixelRatio || 1;
  cv.width = w*dpr; cv.height = h*dpr; cv.style.width = w+"px"; cv.style.height = h+"px";
  ctx.setTransform(dpr,0,0,dpr,0,0);
  draw();
}
function camera(){ const L = RUN.party[0]; const w = cv.clientWidth, h = cv.clientHeight; const up = !$("#modal").hidden && $("#modal").classList.contains("clear") ? 0.3 : 0.5; return [Math.round(w/2 - (L.x+0.5)*TS), Math.round(h*up - (L.y+0.5)*TS)]; }
function draw(){
  if (!RUN || !RUN.map || !ctx) return;
  if (R3D.mode==="game"){ R3D.syncGame(); drawMinimap(); return; }
  const R = RUN, m = R.map, dg = DUNGEONS.find(d=>d.id===R.dg), L = R.party[0];
  const w = cv.clientWidth, h = cv.clientHeight;
  ctx.fillStyle = "#0b0b10"; ctx.fillRect(0,0,w,h);
  const [ox,oy] = camera();
  const x0 = Math.max(0, Math.floor(-ox/TS)), y0 = Math.max(0, Math.floor(-oy/TS));
  const x1 = Math.min(m.W-1, Math.ceil((w-ox)/TS)), y1 = Math.min(m.H-1, Math.ceil((h-oy)/TS));
  for (let y=y0;y<=y1;y++) for (let x=x0;x<=x1;x++){
    const i = y*m.W+x; if (!m.seen[i]) continue;
    const t = m.t[i], vis = inSight(L,x,y);
    const px = ox+x*TS, py = oy+y*TS;
    const theme=THEMES[dg.id] || THEMES.beach;
    if(t===T_WALL){
      ctx.drawImage(R3D.tile(...theme.wall),px,py,TS,TS);
      ctx.drawImage(R3D.tile(theme.wall[0],theme.top),px,py,TS,Math.round(TS*.78));
    }else{
      const tile=t===T_WATER?R3D.tile("water",theme.water):R3D.tile(...theme.floor);
      ctx.drawImage(tile,px,py,TS,TS);
      ctx.fillStyle="rgba(13,26,47,"+((x*37 ^ y*53)&7)*.012+")";ctx.fillRect(px,py,TS,TS);
      if(m.t[i-m.W]===T_WALL){ctx.fillStyle="#14234336";ctx.fillRect(px,py,TS,TS*.16);}
    }
    if (!vis){ ctx.fillStyle = "rgba(0,0,10,.45)"; ctx.fillRect(px,py,TS,TS); }
  }
  // 階段
  if (m.seen[R.stairs.y*m.W+R.stairs.x] || m.stairsKnown){ const px=ox+R.stairs.x*TS, py=oy+R.stairs.y*TS; ctx.fillStyle="#103a52"; ctx.fillRect(px+2,py+2,TS-4,TS-4); ctx.strokeStyle="#ffda81";ctx.strokeRect(px+3,py+3,TS-6,TS-6);ctx.fillStyle="#84e8dc"; ctx.font=`bold ${TS*0.55}px sans-serif`; ctx.textAlign="center"; ctx.textBaseline="middle"; ctx.fillText("▼", px+TS/2, py+TS/2+1); }
  // ワナ
  for(const site of m.sites||[]){
    if(!site.hidden && m.seen[site.y*m.W+site.x])
      ctx.drawImage(siteImage(site.kind),ox+site.x*TS,oy+site.y*TS,TS,TS);
  }
  for (const t of R.traps){ if (!t.vis || !m.seen[t.y*m.W+t.x]) continue; const px=ox+t.x*TS, py=oy+t.y*TS; ctx.fillStyle = TRAPS[t.k].color; ctx.beginPath(); ctx.moveTo(px+TS/2,py+5); ctx.lineTo(px+TS-5,py+TS/2); ctx.lineTo(px+TS/2,py+TS-5); ctx.lineTo(px+5,py+TS/2); ctx.fill(); ctx.strokeStyle="#000"; ctx.stroke(); }
  // 道具
  ctx.font = `${TS*0.6}px sans-serif`; ctx.textAlign="center"; ctx.textBaseline="middle";
  for (const it of R.items){ if (!(inSight(L,it.x,it.y) || (R.itemsKnown))) continue; if (!m.seen[it.y*m.W+it.x] && !R.itemsKnown) continue; ctx.drawImage(ItemArt.canvas(ItemArt.key(it.id), 64), ox+it.x*TS+TS*0.1, oy+it.y*TS+TS*0.1, TS*0.8, TS*0.8); }
  // プレビュー
  if (preview){ for (const [x,y] of preview.tiles){ ctx.fillStyle = "rgba(255,230,80,.35)"; ctx.fillRect(ox+x*TS,oy+y*TS,TS,TS); } for (const t of preview.targets){ ctx.strokeStyle="#ff3"; ctx.lineWidth=3; ctx.strokeRect(ox+t.x*TS+1,oy+t.y*TS+1,TS-2,TS-2); ctx.lineWidth=1; } }
  if (dangerTiles){ ctx.fillStyle = `rgba(255,40,40,${0.3+Math.sin(performance.now()/150)*0.12})`; for (const [x,y] of dangerTiles) ctx.fillRect(ox+x*TS,oy+y*TS,TS,TS); requestAnimationFrame(draw); }
  if (flash && performance.now()-flash.t < 220){ ctx.fillStyle = flash.color; for (const [x,y] of flash.tiles) ctx.fillRect(ox+x*TS,oy+y*TS,TS,TS); }
  // ユニット
  for (const u of R.units){ if (u.hp<=0) continue; if (u.side==="enemy" && !inSight(L,u.x,u.y)) continue; drawUnit(u, ox+u.x*TS, oy+u.y*TS); }
  // ポップ
  const now = performance.now();
  pops = pops.filter(p => now-p.t < 800);
  for (const p of pops){ const k = (now-p.t)/800; ctx.globalAlpha = 1-k; ctx.font = `bold ${TS*0.45}px sans-serif`; ctx.fillStyle = "#000"; ctx.fillText(p.text, ox+p.x*TS+TS/2+1, oy+p.y*TS-k*TS*0.8+1); ctx.fillStyle = p.color; ctx.fillText(p.text, ox+p.x*TS+TS/2, oy+p.y*TS-k*TS*0.8); ctx.globalAlpha = 1; }
  if (pops.length || (flash && now-flash.t<220)) requestAnimationFrame(draw);
  drawMinimap();
}
function drawUnit(u, px, py){
  const c = CHARS[u.cid], cx = px+TS/2, cy = py+TS/2, r = TS*0.42;
  const col = c.col[0] && c.col[0]!=="rainbow" ? c.col[0] : "#ddd";
  const ring = u.side==="enemy" ? "#e33" : u===RUN.party[0] ? "#fc3" : "#3ae";
  ctx.save();
  ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.fillStyle = col; ctx.fill();
  const im = charImg(u.cid);
  if (im){ ctx.save(); ctx.clip(); const s = r*2; const ar = im.naturalWidth/im.naturalHeight; ctx.drawImage(im, cx - s*Math.max(1,ar)/2, cy - s*Math.max(1,1/ar)/2, s*Math.max(1,ar), s*Math.max(1,1/ar)); ctx.restore(); }
  else { ctx.fillStyle = textOn(col); ctx.font = `bold ${TS*0.42}px sans-serif`; ctx.textAlign="center"; ctx.textBaseline="middle"; ctx.fillText(c.kanji || c.name.slice(0,1), cx, cy+1, r*1.6); }
  ctx.lineWidth = 2.5; ctx.strokeStyle = ring; ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.stroke();
  // 向き
  const [dx,dy] = DIRS[u.dir]; const a = Math.atan2(dy,dx);
  ctx.fillStyle = ring; ctx.beginPath(); ctx.moveTo(cx+Math.cos(a)*(r+5), cy+Math.sin(a)*(r+5)); ctx.lineTo(cx+Math.cos(a+0.5)*(r-1), cy+Math.sin(a+0.5)*(r-1)); ctx.lineTo(cx+Math.cos(a-0.5)*(r-1), cy+Math.sin(a-0.5)*(r-1)); ctx.fill();
  // HP
  const hpw = TS-6; ctx.fillStyle="#000"; ctx.fillRect(px+3, py+TS-4, hpw, 4); const k = u.hp/u.maxhp; ctx.fillStyle = k>0.5?"#4d4":k>0.25?"#dc3":"#e33"; ctx.fillRect(px+3, py+TS-4, hpw*k, 4);
  // Lv & 状態
  ctx.font = `bold ${Math.max(9,TS*0.28)}px sans-serif`; ctx.textAlign="left"; ctx.textBaseline="top"; ctx.fillStyle="#000"; ctx.fillText(u.lv, px+1, py); ctx.fillStyle = u.side==="enemy" ? levelColor(u.lv) : "#fff"; ctx.fillText(u.lv, px, py-1);
  const st = Object.keys(u.status).filter(k=>STATUS_NAME[k]||k==="slow"||k==="quick");
  if (st.length || u.stg.spd>0){ ctx.font = `${TS*0.3}px sans-serif`; ctx.textAlign="right"; ctx.fillText(st.map(k=>({psn:"☠",tox:"☠",burn:"🔥",para:"⚡",sleep:"💤",conf:"💫",frz:"❄",stiff:"⛔",slow:"🐢",quick:"💨",miasma:"☁",mummy:"🧻",flinch:"!"}[k]||"")).join("")+(u.stg.spd>0&&!u.status.quick?"💨":""), px+TS, py-2); }
  ctx.restore();
}
function levelColor(lv){ const d = lv - RUN.party[0].lv; return d>=5?"#f44":d>=2?"#fa4":d<=-5?"#8af":"#fff"; }
function drawMinimap(){
  const R = RUN, m = R.map, s = Math.floor(Math.min(mm.width/m.W, mm.height/m.H)), L = R.party[0];
  mmctx.clearRect(0,0,mm.width,mm.height);
  for (let y=0;y<m.H;y++) for (let x=0;x<m.W;x++){ const i=y*m.W+x; if (!m.seen[i] || m.t[i]===T_WALL) continue; mmctx.fillStyle = m.t[i]===T_WATER?"#47c":"rgba(200,220,255,.55)"; mmctx.fillRect(x*s,y*s,s,s); }
  if (m.stairsKnown){ mmctx.fillStyle="#b6f"; mmctx.fillRect(R.stairs.x*s-1,R.stairs.y*s-1,s+2,s+2); }
  for (const it of R.items) if ((m.seen[it.y*m.W+it.x] && inSight(L,it.x,it.y)) || R.itemsKnown){ mmctx.fillStyle="#fd4"; mmctx.fillRect(it.x*s,it.y*s,s,s); }
  for(const site of m.sites||[]){
    if(site.hidden || !m.seen[site.y*m.W+site.x]) continue;
    mmctx.fillStyle=SITES[site.kind].color;
    mmctx.fillRect(site.x*s,site.y*s,s,s);
  }
  for (const t of R.traps) if (t.vis && m.seen[t.y*m.W+t.x]){ mmctx.fillStyle="#f6c"; mmctx.fillRect(t.x*s,t.y*s,s,s); }
  for (const u of R.units){ if (u.side==="enemy" && !inSight(L,u.x,u.y)) continue; mmctx.fillStyle = u.side==="enemy"?"#f33":u===L?"#fff":"#3cf"; mmctx.fillRect(u.x*s-1,u.y*s-1,s+1,s+1); }
}
function drawSide(){
  const R = RUN, D = DIFFS[R.diff], dg = DUNGEONS.find(d=>d.id===R.dg);
  $("#hud-top").innerHTML = `<b>${esc(dg.name)}</b> ${R.floor}/${dg.floors}F <span class="dim">${D.name}</span> ・ ${R.gold}G ・ T${R.turn}${R.weather?`<span class="weather">${({sun:"☀️晴れ",rain:"🌧雨",snow:"❄️雪",storm:"⛈雷雨"})[R.weather]}</span>`:""}${D.wind?` <span class="${D.wind-R.floorTurn<100?"warn":"dim"}">風${Math.max(0,D.wind-R.floorTurn)}</span>`:""}`;
  const bb = $("#bossbar"), bu = R.boss && R.boss.awake && !R.boss.defeated ? bossUnit() : null;
  if (bu){ const k = bu.hp/bu.maxhp; bb.hidden = false;
    bb.innerHTML = `<div class="bb-name">${R.boss.mid?"中ボス":"BOSS"} <b>${esc(unitName(bu))}</b> Lv${bu.lv} <span class="bb-ph">${"◆".repeat(R.boss.phase)}${"◇".repeat(Math.max(0,(R.boss.mid?2:R.diff>=3?3:2)-R.boss.phase))}</span>${bu.shield>0?` 🛡${bu.shield}`:""}${R.boss.charge?' <span class="warn">⚠ 力をためている</span>':""}</div><div class="bb-bar"><i class="trail" style="width:${(bb._trail ?? k)*100}%"></i><i class="fill" style="width:${k*100}%"></i><span>${bu.hp}/${bu.maxhp}</span></div>`;
    clearTimeout(bb._t); bb._t = setTimeout(()=>{ bb._trail = k; const tr = bb.querySelector(".trail"); if (tr) tr.style.width = k*100+"%"; }, 450);
  } else { bb.hidden = true; bb._trail = undefined; }
  const bk = R.belly/R.bellyMax;
  $("#party").innerHTML = R.party.map((u,i) => `<div class="pm ${i===0?"lead":""}">${avatarHTML(u.cid,30)}<div class="pmi"><div><b>${esc(unitName(u))}</b> Lv${u.lv} <span class="st">${Object.keys(u.status).map(k=>STATUS_NAME[k]||({slow:"鈍足",quick:"倍速"})[k]||"").filter(Boolean).join(" ")}</span></div>
    <div class="hpbar"><i style="width:${u.hp/u.maxhp*100}%;background:${u.hp/u.maxhp>0.5?"#4c4":u.hp/u.maxhp>0.25?"#db3":"#e33"}"></i><span>${u.hp}/${u.maxhp}</span></div>
    ${i===0?`<div class="hpbar belly"><i style="width:${bk*100}%"></i><span>満腹 ${Math.ceil(R.belly)}/${R.bellyMax}</span></div><div class="exp dim">次Lvまで ${Math.max(0,expFor(u.lv+1)-u.exp)}</div>`:""}</div></div>`).join("");
  const L = R.party[0];
  $("#quick-moves").innerHTML = L.moves.map((m,i)=>{ const mv = MOVES[m.name]; const t = bestTargetInfo(L, mv); return `<button class="qm ${m.pp<=0?"empty":""}" data-i="${i}" style="border-color:${TYPE_COLOR[mv.type]||"#888"}"><small>${i+1}</small> ${esc(m.name)}<span>${m.pp}/${m.max} ${t?`<em style="color:${t.c}">${t.t}</em>`:""}</span></button>`; }).join("");
  document.querySelectorAll(".qm").forEach(b => { b.onclick = () => { if (canInput()) { pUseMove(+b.dataset.i); after(); } }; b.onmouseenter = () => { preview = previewFor(L, MOVES[L.moves[+b.dataset.i].name]); draw(); }; b.onmouseleave = () => { preview = null; draw(); }; });
}
function bestTargetInfo(u, mv){
  if (mv.cat==="変化" && mv.range==="S") return null;
  const ts = moveTargets(u, mv);
  if (!ts.length) return mv.range==="S"||mv.range==="T" ? null : {t:"範囲外", c:"#777"};
  let best = 0; for (const t of ts) best = Math.max(best, typeMul(mv.type, CHARS[t.cid].types));
  return mv.cat==="変化" ? {t:"命中範囲", c:"#ccc"} : effLabel(best);
}
function effDesc(mv){
  const e = mv.eff, o = [];
  if (e.multi) o.push(`${e.multi[0]}〜${e.multi[1]}回連続で攻撃`);
  if (e.st) o.push(`${e.st[1]>=100?"":e.st[1]+"%で"}相手を${STATUS_NAME[e.st[0]]}にする`);
  if (e.flinch) o.push(`${e.flinch}%でひるませる`);
  if (e.tgt) o.push(`${e.tp&&e.tp<100?e.tp+"%で":""}相手の${Object.entries(e.tgt).map(([k,v])=>STAT_NAME[k]+(v>0?"+":"")+v).join("・")}`);
  if (e.self) o.push(`${e.sp?e.sp+"%で":""}自分の${Object.entries(e.self).map(([k,v])=>k==="conf"?"こんらん":STAT_NAME[k]+(v>0?"+":"")+v).join("・")}`);
  if (e.heal) o.push(`HPを${e.heal*100}%回復`);
  if (e.drain) o.push(`与えたダメージの${e.drain*100}%回復`);
  if (e.recoil) o.push(`与えたダメージの${Math.round(e.recoil*100)}%の反動`);
  if (e.crit) o.push("急所に当たりやすい");
  if (e.sure) o.push("必ず当たる");
  if (e.cure) o.push("状態異常を治す");
  return o.join("。") || "追加効果なし";
}
function previewFor(u, mv, dir=u.dir){ return {tiles: moveTiles(u, mv, dir), targets: moveTargets(u, mv, dir).filter(t=>t!==u)}; }

// ---------- モーダル ----------
function modal(html, wide){ const m = $("#modal"); if (m.hidden) SND.play("open"); m.classList.remove("clear"); m.querySelector(".box").innerHTML = html; m.querySelector(".box").classList.toggle("wide", !!wide); m.hidden = false; }
function closeModal(){ $("#modal").hidden = true; preview = null; modalKeys = null; }
const isModalOpen = () => !$("#modal").hidden;
let modalKeys = null;
function menuModal(title, opts){
  modal(`<h3>${title}</h3><div class="menu">${opts.map((o,i)=>`<button data-i="${i}" ${o[2]?"disabled":""}>${o[0]}</button>`).join("")}</div>`);
  const bs = [...document.querySelectorAll("#modal .menu button")];
  bs.forEach((b,i) => b.onclick = opts[i][1]);
  bs.find(b=>!b.disabled)?.focus();
  modalKeys = e => { const i = bs.indexOf(document.activeElement); if (e.key==="ArrowDown"||e.key==="s"){ bs[(i+1)%bs.length].focus(); return true; } if (e.key==="ArrowUp"||e.key==="w"){ bs[(i-1+bs.length)%bs.length].focus(); return true; } return false; };
}
const canInput = () => RUN && !RUN.over && !isModalOpen() && !busy;
function after(){ saveRun(); refresh(); }

// 技メニュー(向きを変えながら範囲・相性・予想ダメージを確認できる)
function moveMenu(sel=0){
  const L = RUN.party[0];
  if (!L.moves.length) return;
  const render = () => {
    const slot = L.moves[sel], mv = MOVES[slot.name];
    preview = previewFor(L, mv);
    const ts = preview.targets.filter(t=>isFoe(L,t));
    const info = ts.map(t => { const e = estDamage(L,t,mv); const lab = effLabel(e.tm); return `<li>${esc(unitName(t))} Lv${t.lv} HP${t.hp}/${t.maxhp} ${mv.cat!=="変化"?`→ 約${Math.floor(e.dmg*0.92)}〜${Math.ceil(e.dmg*1.08)}${mv.eff.multi?"×回数":""} <span style="color:${lab.c}">${lab.t}</span>${e.dmg>=t.hp?" <b class=\"warn\">倒せそう</b>":""}`:""}</li>`; }).join("");
    modal(`<h3>技 <small class="dim">←→↑↓/QWEADZXCで向き変更・Enterで使う・Escで閉じる</small></h3>
      <table class="moves sel">${L.moves.map((m,i)=>{ const mv2 = MOVES[m.name]; const bt = bestTargetInfo(L,mv2); return moveRowHTML(mv2, `${i+1}`, `<td class="${m.pp<=0?"warn":""}">${m.pp}/${m.max}</td><td>${bt?`<span style="color:${bt.c}">${bt.t}</span>`:""}</td>`).replace("<tr", `<tr data-i="${i}" class="${i===sel?"on":""}"`); }).join("")}</table>
      <div class="mdesc"><b>${esc(mv.name)}</b> ${esc(mv.desc||mv.effText||effDesc(mv))} ${mv.noRepeat?'<span class="warn">2回連続では使えない</span>':""}
      <br>範囲: ${RANGE_NAME[mv.range]} ${mv.cat==="虚空"?"/ 虚空技: 防御を無視し、AとCの高い方で攻撃":""}${mv.cat==="反質"?"/ 反質技: 互いのA・Cの高い方とB・Dの高い方で計算":""}${mv.cat==="封印"?"/ 封印技: 相手のすばやさで防御、一定確率で一撃必殺":""}
      <ul class="tgts">${info || '<li class="dim">今の向きでは敵に当たらない</li>'}</ul></div>
      <div class="row"><button class="primary" id="mv-use" ${slot.pp<=0?"disabled":""}>使う (Enter)</button><button id="mv-x">閉じる</button></div>`);
    $("#modal").classList.add("clear");
    draw();
    document.querySelectorAll("#modal tr[data-i]").forEach(tr => tr.onclick = () => { sel = +tr.dataset.i; render(); });
    $("#mv-use").onclick = () => { closeModal(); pUseMove(sel); after(); };
    $("#mv-x").onclick = () => { closeModal(); draw(); };
  };
  render();
  modalKeys = e => {
    const d = keyDir(e); if (d!==null){ L.dir = d; render(); return true; }
    if (e.key==="Enter"){ $("#mv-use").click(); return true; }
    if (/^[1-4]$/.test(e.key) && L.moves[+e.key-1]){ sel = +e.key-1; render(); return true; }
    if (e.key==="Tab"){ sel = (sel+1)%L.moves.length; render(); return true; }
    return false;
  };
}
function itemMenu(){
  const R = RUN;
  if (!R.bag.length){ toast("バッグは空っぽ"); return; }
  const render = () => {
    modal(`<h3>道具 <small class="dim">${R.bag.length}/${DIFFS[R.diff].bag}</small> <button class="small" id="it-sort">整理</button></h3>
      <div class="ilist">${R.bag.map((b,i)=>`<button class="it" data-i="${i}">${ItemArt.img(b.id)} ${esc(itemName(b.id))}${b.n?` ×${b.n}`:""}</button>`).join("")}</div>
      <div class="row"><button id="it-x">閉じる</button></div>`, true);
    $("#it-x").onclick = closeModal;
    $("#it-sort").onclick = () => { const order = Object.keys(ITEMS); R.bag.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id)); render(); };
    document.querySelectorAll(".it").forEach(b => b.onclick = () => itemActions(+b.dataset.i));
    document.querySelector(".it")?.focus();
  };
  render();
  modalKeys = e => { const bs=[...document.querySelectorAll(".it")]; const i = bs.indexOf(document.activeElement); const cols = Math.max(1, Math.round(document.querySelector(".ilist").clientWidth / (bs[0]?.offsetWidth||200))); const mv = {ArrowDown:cols,ArrowUp:-cols,ArrowRight:1,ArrowLeft:-1}[e.key]; if (mv && bs.length){ bs[clamp(i+mv,0,bs.length-1)].focus(); return true; } return false; };
}
function itemActions(i){
  const R = RUN, b = R.bag[i], it = ITEMS[b.id], L = R.party[0];
  const known = isIdentified(b.id);
  const verb = it.cat==="orb" ? "使う" : it.cat==="throw" ? null : "食べる";
  const opts = [];
  if (verb) opts.push([verb, () => { closeModal(); useItem(i); after(); }]);
  opts.push(["投げる", () => { closeModal(); throwItem(i); after(); }]);
  if (verb && it.cat!=="orb" && R.party.length>1) opts.push(["仲間に使う", () => {
    menuModal("だれに？", R.party.slice(1).map(p=>[`${esc(unitName(p))} HP${p.hp}/${p.maxhp}`, () => { closeModal(); useItem(i, p); after(); }]).concat([["もどる", () => itemActions(i)]]));
  }]);
  const under = siteAt(L.x,L.y) || R.items.find(x=>x.x===L.x&&x.y===L.y) || R.traps.find(t=>t.x===L.x&&t.y===L.y) || (R.stairs.x===L.x&&R.stairs.y===L.y);
  opts.push(["足元に置く", () => { if (under){ toast("ここには置けない"); return; } R.bag.splice(i,1); R.items.push({x:L.x,y:L.y,...b}); addLog(`${itemName(b.id)}を置いた。`); closeModal(); refresh(); }]);
  opts.push(["もどる", () => itemMenu()]);
  menuModal(`${ItemArt.img(b.id,false,"iicon big")} ${esc(itemName(b.id))}${b.n?` ×${b.n}`:""}<br><small class="dim">${known?esc(it.desc):"まだ正体が分からない。使うか投げると判明する。"}</small>`, opts);
}
function footMenu(){
  const R = RUN, L = R.party[0];
  const it = R.items.find(x=>x.x===L.x&&x.y===L.y);
  const tr = R.traps.find(t=>t.x===L.x&&t.y===L.y&&t.vis);
  const stairs = R.stairs.x===L.x&&R.stairs.y===L.y;
  const site=siteAt(L.x,L.y);
  if(site && !it){
    if(site.kind==="wonder") return toast("ふしぎなゆか：踏むと能力の変化が元に戻る");
    stepOnSite(site); after(); return;
  }
  if (stairs) return menuModal("階段がある。進む？", [["進む", ()=>{ closeModal(); nextFloor(); }], ["やめる", closeModal]]);
  if (it) return menuModal(`${ItemArt.img(it.id,false,"iicon big")} 足元: ${esc(itemLabel(it))}<br><small class="dim">${it.id!=="gold"&&isIdentified(it.id)?esc(ITEMS[it.id].desc):""}</small>`, [
    ["拾う", () => { closeModal(); if (pickUp()) playerDone(); after(); }],
    ...(R.bag.length ? [["バッグの道具と交換", () => { menuModal("どれと交換？", R.bag.map((b,j)=>[esc(itemName(b.id)), () => { const tmp = R.bag[j]; R.bag[j] = {id:it.id, ...(it.n?{n:it.n}:{})}; R.items.splice(R.items.indexOf(it),1); R.items.push({x:L.x,y:L.y,...tmp}); addLog(`${itemName(tmp.id)}と${itemName(it.id)}を交換した。`); closeModal(); playerDone(); after(); }]).concat([["やめる", closeModal]])); }]] : []),
    ["やめる", closeModal]]);
  if (tr) return menuModal(`足元: ${TRAPS[tr.k].name}`, [["わざと踏む", () => { closeModal(); triggerTrap(tr); playerDone(); after(); }], ["やめる", closeModal]]);
  toast("足元には何もない");
}
function partyMenu(){
  const R = RUN;
  modal(`<h3>仲間</h3>${R.party.map((u,i)=>`<div class="pdet">${avatarHTML(u.cid,44)}<div><b>${esc(unitName(u))}</b> Lv${u.lv} ${typeBadges(CHARS[u.cid].types)}<br>
    HP${u.hp}/${u.maxhp} こうげき${u.a} ぼうぎょ${u.b} とくこう${u.c} とくぼう${u.d} すばやさ${u.s}
    ${stgText(u)}${u.shield>0?` <span class="buff">🛡${u.shield}</span>`:""}
    ${unitAbilHTML(u)}
    <table class="moves">${u.moves.map((m,j)=>moveRowHTML(MOVES[m.name], i?`<input type="checkbox" data-u="${i}" data-m="${j}" ${m.on?"checked":""} title="AIが使うか">`:"", `<td>${m.pp}/${m.max}</td>`)).join("")}</table>
    ${i?`作戦: <select data-t="${i}"><option value="follow">リーダーについていく</option><option value="free">自由に戦う</option><option value="wait">その場で待つ</option></select>`:"(リーダー)"}</div></div>`).join("")}
    <p class="dim">チェックを外した技は仲間が使わなくなります(PP温存に)。</p><div class="row"><button id="pt-x">閉じる</button></div>`, true);
  document.querySelectorAll("[data-t]").forEach(s => { s.value = R.party[+s.dataset.t].tactic; s.onchange = () => R.party[+s.dataset.t].tactic = s.value; });
  document.querySelectorAll("input[data-u]").forEach(c => c.onchange = () => R.party[+c.dataset.u].moves[+c.dataset.m].on = c.checked);
  $("#pt-x").onclick = () => { closeModal(); saveRun(); };
}
function stgText(u){ const s = Object.entries(u.stg).filter(([,v])=>v).map(([k,v])=>`${STAT_NAME[k]}${v>0?"+":""}${v}`); return s.length?`<br><small>${s.join(" ")}</small>`:""; }
function inspect(u){
  const L = RUN.party[0], c = CHARS[u.cid];
  const rows = L.moves.map(m => { const mv = MOVES[m.name]; if (mv.cat==="変化") return ""; const e = estDamage(L,u,mv); const lab = effLabel(e.tm); return `<li>${esc(m.name)}: 約${e.dmg} <span style="color:${lab.c}">${lab.t}</span></li>`; }).join("");
  const thr = u.side==="enemy" ? u.moves.map(m=>{ const mv = MOVES[m.name]; return `<li>${esc(m.name)} (${mv.type||"—"}/${mv.cat}/${RANGE_NAME[mv.range]}) ${mv.cat!=="変化"?`→ ${esc(unitName(L))}に約${estDamage(u,L,mv).dmg}`:""}</li>`; }).join("") : "";
  modal(`<div class="dh">${avatarHTML(u.cid,64)}<div><h3>${esc(c.name)} Lv${u.lv}</h3>${typeBadges(c.types)}<div>HP ${u.hp}/${u.maxhp} ${Object.keys(u.status).map(k=>STATUS_NAME[k]||k).join(" ")}${stgText(u)}</div></div></div>
    ${unitAbilHTML(u)}
    ${u.side==="enemy"?`<h4>あなたの技の効き目</h4><ul>${rows}</ul><h4>この敵の技</h4><ul>${thr}</ul>`:""}<div class="row"><button id="in-x">閉じる</button></div>`);
  $("#in-x").onclick = closeModal;
}
function enemyList(){
  const L = RUN.party[0];
  const es = RUN.units.filter(u=>u.side==="enemy" && inSight(L,u.x,u.y));
  if (!es.length) return toast("見える範囲に敵はいない");
  menuModal("見えている敵", es.map(u=>[`${esc(unitName(u))} Lv${u.lv} HP${u.hp}/${u.maxhp}`, () => inspect(u)]).concat([["閉じる", closeModal]]));
}
function mainMenu(){
  menuModal("メニュー", [
    ["技 (M)", () => { closeModal(); moveMenu(); }],
    ["道具 (I)", () => { closeModal(); itemMenu(); }],
    ["足元 (G)", () => { closeModal(); footMenu(); }],
    ["仲間・作戦 (P)", () => { closeModal(); partyMenu(); }],
    ["見えている敵 (V)", () => { closeModal(); enemyList(); }],
    ["ログ全文 (L)", () => logFull()],
    ["操作方法", () => { modal($("#help-template").innerHTML + `<div class="row"><button onclick="closeModal()">閉じる</button></div>`, true); }],
    ["設定", () => settingsInGame()],
    ["中断してタイトルへ", () => { saveRun(); closeModal(); RUN = null; titleScreen(); }],
    ["あきらめる", () => { if (confirm("冒険をあきらめますか？ 倒れたときと同じペナルティを受けます。")) { closeModal(); RUN.over = "giveup"; refresh(); } }],
    ["閉じる", closeModal]]);
}
function settingsInGame(){
  modal(`<h3>設定</h3><label><input type="checkbox" id="g-auto" ${SAVE.settings.autoPick?"checked":""}> 道具を自動で拾う</label><br><label><input type="checkbox" id="g-st" ${SAVE.settings.stairsConfirm?"checked":""}> 階段で確認する</label><br>
    <label>マスの大きさ(2D) <select id="g-tile"><option value="0">自動</option><option value="24">小</option><option value="32">中</option><option value="44">大</option></select></label>${gfxSettingsHTML()}<div class="row"><button id="g-x">閉じる</button></div>`);
  bindGfxSettings(true);
  $("#g-auto").onchange = e => { SAVE.settings.autoPick = e.target.checked; writeSave(); };
  $("#g-st").onchange = e => { SAVE.settings.stairsConfirm = e.target.checked; writeSave(); };
  $("#g-tile").value = SAVE.settings.tile; $("#g-tile").onchange = e => { SAVE.settings.tile = +e.target.value; writeSave(); resize(); };
  $("#g-x").onclick = closeModal;
}
function gfxSettingsHTML(){
  const s = SAVE.settings;
  return `<h4>グラフィック・サウンド</h4>
   <label>表示 <select id="gs-view"><option value="3d">3D</option><option value="2d">2D(軽量)</option></select></label>
   <label>画質 <select id="gs-q"><option value="high">高(影あり)</option><option value="low">低(軽い)</option></select></label>
   <label>カメラ距離 <input type="range" id="gs-cam" min="0.6" max="1.6" step="0.05" value="${s.camDist||1}"></label><br>
   <label>BGM <input type="range" id="gs-bgm" min="0" max="1" step="0.05" value="${s.bgm??0.6}"></label>
   <label>効果音 <input type="range" id="gs-sfx" min="0" max="1" step="0.05" value="${s.sfx??0.8}"></label>
   <button class="small" id="gs-test">♪ 音のテスト</button>
   <p class="dim" style="font-size:12px">音が出ないとき: 画面右下の🔈をタップ / 端末の音量 / iPhoneは消音スイッチもONのままで鳴るようにしてあります</p>`;
}
function bindGfxSettings(inGame){
  const s = SAVE.settings;
  $("#gs-view").value = s.view||"3d"; $("#gs-q").value = s.quality||"high";
  $("#gs-view").onchange = e => { s.view = e.target.value; writeSave(); if (inGame){ closeModal(); enterDungeonScreen(); } };
  $("#gs-q").onchange = e => { s.quality = e.target.value; writeSave(); R3D.setQuality(s.quality); };
  $("#gs-cam").oninput = e => { s.camDist = +e.target.value; writeSave(); };
  $("#gs-bgm").oninput = e => { s.bgm = +e.target.value; writeSave(); SND.applyVolume(); };
  $("#gs-sfx").oninput = e => { s.sfx = +e.target.value; writeSave(); SND.applyVolume(); SND.play("select"); };
  $("#gs-test").onclick = () => { audioUnlock(); if (s.mute){ s.mute = false; writeSave(); SND.applyVolume(); updateSoundBtn(); } SND.play("levelup"); };
}
function logFull(){ modal(`<h3>ログ</h3><div class="logfull">${RUN.logs.map(([m,c])=>`<div class="${c}">${esc(m)}</div>`).join("")}</div><div class="row"><button onclick="closeModal()">閉じる</button></div>`, true); const l = document.querySelector(".logfull"); l.scrollTop = l.scrollHeight; }

// ---------- 入力 ----------
const held = new Set();
const DIR_KEYS = {q:7,w:0,e:1,a:6,d:2,z:5,x:4,c:3, home:7,pageup:1,end:5,pagedown:3};
const NUMPAD = {Numpad8:0,Numpad9:1,Numpad6:2,Numpad3:3,Numpad2:4,Numpad1:5,Numpad4:6,Numpad7:7};
let lastLetterDir = null, gpDash = false;
function keyDir(e){
  const k = e.key;
  if (e.code && NUMPAD[e.code]!==undefined) return NUMPAD[e.code];
  if (k.startsWith("Arrow")) return heldArrowDir();
  const lk = k.length===1 ? k.toLowerCase() : k.toLowerCase();
  return lk in DIR_KEYS ? DIR_KEYS[lk] : null;
}
function heldArrowDir(){
  const u = held.has("ArrowUp"), dn = held.has("ArrowDown"), l = held.has("ArrowLeft"), r = held.has("ArrowRight");
  if (u&&r) return 1; if (dn&&r) return 3; if (dn&&l) return 5; if (u&&l) return 7;
  if (u) return 0; if (r) return 2; if (dn) return 4; if (l) return 6; return null;
}
// 押しっぱなしの方向(矢印キーは同時押しで斜め、文字キーは最後に押したもの)
function heldDir(){
  const a = heldArrowDir(); if (a!==null) return a;
  for (const code of Object.keys(NUMPAD)) if (held.has(code)) return NUMPAD[code];
  if (lastLetterDir && held.has(lastLetterDir)) return DIR_KEYS[lastLetterDir];
  for (const k of held){ const lk = k.toLowerCase(); if (lk in DIR_KEYS) return DIR_KEYS[lk]; }
  return null;
}
// ---- 押しっぱなし歩行 ----
let walkTimer = null, walkEnemyCount = 0, walkFirstPending = false;
function visibleEnemyCount(){ const L = RUN.party[0]; return RUN.units.filter(u=>u.side==="enemy" && u.hp>0 && inSight(L,u.x,u.y)).length; }
function startWalk(first, firstDir){
  clearTimeout(walkTimer);
  walkEnemyCount = RUN ? visibleEnemyCount() : 0;
  const step = (isFirst) => {
    walkTimer = null; walkFirstPending = false;
    let d = heldDir();
    if (isFirst && first!=="arrow" && d===null) d = firstDir;
    if (isFirst && first==="arrow" && d===null) d = firstDir;
    if (d===null || d===undefined || !RUN || $("#game").hidden) return;
    if (!isFirst && !canInput()) { walkTimer = setTimeout(()=>step(false), 60); return; }
    if (!isFirst && visibleEnemyCount() > walkEnemyCount){ toast("敵が見えたので止まった"); return; } // 安全停止(押し直せば進む)
    if (isFirst && (held.has("Shift") || gpDash)) return doDir(d, true);
    doDir(d, false);
    walkTimer = setTimeout(()=>step(false), 150);
  };
  walkFirstPending = true;
  walkTimer = setTimeout(()=>step(true), first==="arrow" ? 40 : 0);
}
document.addEventListener("keyup", e => {
  held.delete(e.key); if (e.code) held.delete(e.code);
  if (e.key==="r"||e.key==="R"){ turnMode = false; $("#btn-turn")?.classList.remove("on"); }
  if (heldDir()===null && !walkFirstPending){ clearTimeout(walkTimer); walkTimer = null; }
});
window.addEventListener("blur", () => { held.clear(); clearTimeout(walkTimer); });
document.addEventListener("keydown", e => {
  if (e.target?.matches?.("input,textarea,select")) return;
  held.add(e.key); if (e.code && NUMPAD[e.code]!==undefined) held.add(e.code);
  if ($("#game").hidden) return;
  if (isModalOpen()){
    if (e.key==="Escape" && RUN?.over){ e.preventDefault(); return; }
    if (e.key==="Escape"){ closeModal(); draw(); refresh(); e.preventDefault(); return; }
    if (modalKeys && modalKeys(e)) { e.preventDefault(); return; }
    if (e.key==="Enter" && document.activeElement?.tagName==="BUTTON" && !e.isTrusted){ document.activeElement.click(); return; }
    // 汎用: 上下キーでボタン間を移動
    if (/^Arrow(Up|Down)$/.test(e.key)){ const bs = [...document.querySelectorAll("#modal button:not([disabled])")]; if (bs.length){ const i = bs.indexOf(document.activeElement); bs[(i + (e.key==="ArrowDown"?1:-1) + bs.length) % bs.length].focus(); e.preventDefault(); } }
    return;
  }
  if (e.repeat) { if (keyDir(e)!==null) e.preventDefault(); return; }
  if (!canInput()){ if (dashing){ dashing = false; } return; }
  if (e.key==="r"||e.key==="R"){ turnMode = true; return; }
  const d = keyDir(e);
  if (d!==null){
    e.preventDefault();
    if (e.key.length===1) lastLetterDir = e.key.toLowerCase();
    if (turnMode){ setTimeout(()=>{ const hd = heldDir(); if (hd!==null){ RUN.party[0].dir = hd; draw(); drawSide(); } }, e.key.startsWith("Arrow")?40:0); return; }
    startWalk(e.key.startsWith("Arrow") ? "arrow" : "key", d);
    return;
  }
  const k = e.key.toLowerCase();
  if (/^[1-4]$/.test(k)){ if (RUN.party[0].moves[+k-1]){ pUseMove(+k-1); after(); } }
  else if (k==="f"||k==="enter"||k===" "){ e.preventDefault(); doAttack(); }
  else if (k==="s"||e.code==="Numpad5"||k==="."){ pWait(); after(); }
  else if (k==="y") faceNearest();
  else if (k==="m") moveMenu();
  else if (k==="i") itemMenu();
  else if (k==="g") footMenu();
  else if (k==="p") partyMenu();
  else if (k==="v") enemyList();
  else if (k==="l") logFull();
  else if (k==="t") autoStairs();
  else if (k==="tab"){ e.preventDefault(); $("#minimap").classList.toggle("big"); }
  else if (k==="escape") mainMenu();
});
function doAttack(){ if (!canInput()) return; basicAttack(RUN.party[0]); playerDone(); after(); }
function faceNearest(){
  const L = RUN.party[0]; let best = null, bd = 99;
  for (const u of RUN.units){ if (u.side!=="enemy" || u.hp<=0 || !inSight(L,u.x,u.y)) continue; const dd = Math.max(Math.abs(u.x-L.x),Math.abs(u.y-L.y)); if (dd<bd){ bd = dd; best = u; } }
  if (!best) return toast("近くに敵はいない");
  L.dir = DIRS.findIndex(q=>q[0]===Math.sign(best.x-L.x)&&q[1]===Math.sign(best.y-L.y)); draw(); drawSide();
}
function doDir(d, dash){
  if (!canInput() || d===null || d===undefined) return;
  if (turnMode){ RUN.party[0].dir = d; draw(); drawSide(); return; }
  if (dash) return dashMove(d);
  if (pMove(d)) SND.play("step");
  after();
}
function stopCond(prevEnemies, prevRoom, prevHp){
  const R = RUN, L = R.party[0];
  if (R.over || isModalOpen() || askQ.length) return true;
  const es = R.units.filter(u=>u.side==="enemy" && inSight(L,u.x,u.y)).length;
  if (es > prevEnemies || (es && R.units.some(u=>u.side==="enemy"&&Math.max(Math.abs(u.x-L.x),Math.abs(u.y-L.y))<=2))) return true;
  if (L.hp < prevHp) return true;
  if (R.items.some(i=>i.x===L.x&&i.y===L.y)) return true;
  return false;
}
async function dashMove(d){
  const R = RUN, L = R.party[0];
  dashing = true; busy = true;
  let n = 0;
  while (dashing && n++ < 60){
    const es = R.units.filter(u=>u.side==="enemy" && inSight(L,u.x,u.y)).length, hp = L.hp, rm = roomAt(L.x,L.y);
    const [dx,dy] = DIRS[d];
    if (!canStep(L,dx,dy) || unitAt(L.x+dx,L.y+dy)) break;
    if (R.traps.some(t=>t.vis&&t.x===L.x+dx&&t.y===L.y+dy)) break;
    pMove(d); SND.play("step");
    draw(); drawSide();
    if (stopCond(es, rm, hp)) break;
    const nr = roomAt(L.x,L.y); if (nr!==rm) break;
    if (nr<0){ const exits = DIRS.filter(([ex,ey],i)=>i%2===0 && tileAt(L.x+ex,L.y+ey)!==T_WALL).length; if (exits>2) break;
      if (!canStep(L,dx,dy)){ const opts = [0,2,4,6].filter(i=>i!==(d+4)%8 && canStep(L,...DIRS[i])); if (opts.length===1) d = opts[0]; else break; } }
    await new Promise(r=>setTimeout(r, 70));
  }
  busy = false; dashing = false; after();
}
// 指定マスまで自動で歩く(階段・クリック移動)
async function walkTo(tx, ty, label){
  const R = RUN, L = R.party[0];
  if (visibleEnemyCount()) { toast("敵が見えているので自動移動できない"); return; }
  busy = true; dashing = true;
  for (let n=0; n<200 && dashing; n++){
    if (L.x===tx && L.y===ty) break;
    const st = bfsStep(L, tx, ty, 200, true); if (!st) { toast("そこへは行けない"); break; }
    const d = DIRS.findIndex(x=>x[0]===st[0]&&x[1]===st[1]);
    const es = visibleEnemyCount(), hp = L.hp;
    if (R.traps.some(t=>t.vis&&t.x===L.x+st[0]&&t.y===L.y+st[1])) { toast("ワナがあるので止まった"); break; }
    if (unitAt(L.x+st[0], L.y+st[1]) && unitAt(L.x+st[0], L.y+st[1]).side==="enemy") break;
    if (!pMove(d)) break;
    SND.play("step"); draw(); drawSide();
    if (stopCond(es, 0, hp)) break;
    await new Promise(r=>setTimeout(r, 75));
  }
  busy = false; dashing = false; after();
}
function autoStairs(){
  const R = RUN;
  if (!R.map.stairsKnown) return toast("まだ階段の場所が分からない");
  return walkTo(R.stairs.x, R.stairs.y);
}
// クリック/タップ
function canvasTile(ev){ const r = cv.getBoundingClientRect(); const [ox,oy] = camera(); return [Math.floor((ev.clientX-r.left-ox)/TS), Math.floor((ev.clientY-r.top-oy)/TS)]; }
function tileFromEvent(ev){ return R3D.mode==="game" ? R3D.pickTile(ev) : canvasTile(ev); }
function setupGameUI(){
  const mw = $("#map-wrap");
  mw.addEventListener("wheel", ev => { if (R3D.mode!=="game") return; ev.preventDefault(); R3D.zoom = clamp(R3D.zoom * (ev.deltaY>0?1.08:0.93), 0.55, 1.7); }, {passive:false});
  mw.addEventListener("mousemove", ev => { if (R3D.mode!=="game" || !RUN?.map) return; const [x,y] = R3D.pickTile(ev); const m = RUN.map; R3D.hoverTile = (x>=0&&y>=0&&x<m.W&&y<m.H&&m.seen[y*m.W+x]&&tileAt(x,y)!==T_WALL) ? [x,y] : null; });
  mw.addEventListener("mouseleave", () => R3D.hoverTile = null);
  mw.addEventListener("click", ev => {
    if (ev.target.closest("#zoom")) return;
    if (!canInput()) return;
    const [x,y] = tileFromEvent(ev); const L = RUN.party[0], m = RUN.map;
    const u = unitAt(x,y);
    if (u && u!==L && (u.side!=="enemy"||inSight(L,x,y))) return inspect(u);
    if (u===L) return footMenu();
    const dist = Math.max(Math.abs(x-L.x),Math.abs(y-L.y));
    if (dist===1){ const d = DIRS.findIndex(q=>q[0]===x-L.x&&q[1]===y-L.y); if (pMove(d)) SND.play("step"); after(); return; }
    if (x>=0&&y>=0&&x<m.W&&y<m.H && m.seen[y*m.W+x] && tileAt(x,y)!==T_WALL) walkTo(x,y);
  });
  // 右クリック: その方向を向く
  mw.addEventListener("contextmenu", ev => { ev.preventDefault(); if (!canInput()) return; const [x,y] = tileFromEvent(ev); const L = RUN.party[0]; const dx = Math.sign(x-L.x), dy = Math.sign(y-L.y); if (dx||dy){ L.dir = DIRS.findIndex(q=>q[0]===dx&&q[1]===dy); draw(); drawSide(); } });
  // 方向パッド: 長押しで歩き続ける
  document.querySelectorAll("#dpad [data-d]").forEach(b => {
    let t = null;
    const go = () => { doDir(+b.dataset.d, $("#btn-dash").classList.contains("on")); };
    b.addEventListener("pointerdown", ev => { ev.preventDefault(); go(); clearInterval(t); t = setInterval(() => { if (canInput()) go(); }, 170); });
    const stop = () => { clearInterval(t); t = null; };
    b.addEventListener("pointerup", stop); b.addEventListener("pointerleave", stop); b.addEventListener("pointercancel", stop);
  });
  $("#z-in").onclick = e => { e.stopPropagation(); R3D.zoom = clamp(R3D.zoom*0.85, 0.55, 1.7); };
  $("#z-out").onclick = e => { e.stopPropagation(); R3D.zoom = clamp(R3D.zoom*1.15, 0.55, 1.7); };
  $("#btn-dash").onclick = () => $("#btn-dash").classList.toggle("on");
  $("#btn-turn").onclick = () => { turnMode = !turnMode; $("#btn-turn").classList.toggle("on", turnMode); };
  $("#btn-face").onclick = () => canInput() && faceNearest();
  $("#btn-wait").onclick = () => { if (canInput()){ pWait(); after(); } };
  $("#btn-atk").onclick = () => doAttack();
  $("#btn-moves").onclick = () => canInput() && moveMenu();
  $("#btn-items").onclick = () => canInput() && itemMenu();
  $("#btn-foot").onclick = () => canInput() && footMenu();
  $("#btn-party").onclick = () => canInput() && partyMenu();
  $("#btn-stairs").onclick = () => canInput() && autoStairs();
  $("#btn-menu").onclick = () => canInput() && mainMenu();
  $("#minimap").onclick = () => $("#minimap").classList.toggle("big");
  $("#modal").addEventListener("click", e => { if (e.target.id==="modal" && !RUN?.over) { closeModal(); refresh(); } });
  window.addEventListener("resize", () => { if (!$("#game").hidden) resize(); });
  pollGamepad();
  $("#snd-btn").onclick = e => { e.stopPropagation(); if (SND.ctx && SND.ctx.state==="running") SND.toggleMute(); else { audioUnlock(); SND.play("select"); } };
  setTimeout(updateSoundBtn, 300);
}
// ---- ゲームパッド(標準配置) ----
const GP_MAP = {0:"f", 1:"Escape", 2:"m", 3:"i", 4:"r", 8:"Tab", 9:"Escape", 6:"s", 7:"t", 12:"ArrowUp", 13:"ArrowDown", 14:"ArrowLeft", 15:"ArrowRight"};
const gpPrev = {};
function synth(type, key){ document.dispatchEvent(new KeyboardEvent(type, {key, bubbles:true})); }
function pollGamepad(){
  requestAnimationFrame(pollGamepad);
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = [...pads].find(p=>p); if (!gp) return;
  const st = {};
  gp.buttons.forEach((b,i) => st[i] = b.pressed);
  // 左スティックを十字キー扱い
  const [ax, ay] = [gp.axes[0]||0, gp.axes[1]||0];
  if (ay < -0.5) st[12] = true; if (ay > 0.5) st[13] = true; if (ax < -0.5) st[14] = true; if (ax > 0.5) st[15] = true;
  gpDash = !!st[5];
  for (const [i, key] of Object.entries(GP_MAP)){
    if (st[i] && !gpPrev[i]){ let k = key; if (isModalOpen() && i==="0") k = "Enter"; synth("keydown", k); }
    if (!st[i] && gpPrev[i]) synth("keyup", key);
    gpPrev[i] = st[i];
  }
}
window.addEventListener("load", () => { setupGameUI(); titleScreen(); });
