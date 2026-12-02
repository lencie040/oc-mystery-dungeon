// セーブ・セーブコード
const SAVE_KEY = "ocdungeon_save_v1", RUN_KEY = "ocdungeon_run_v1";
let SAVE = null;
function newSave(oshi){
  return {v:1, oshi, roster:[oshi], storage:{apple:3, orange:3}, gold:500,
    cleared:{}, settings:{autoPick:true, tile:0, stairsConfirm:true, animSpeed:1},
    stats:{runs:0, clears:0, faints:0, kills:0}, created:Date.now()};
}
function loadSave(){
  try { const s = localStorage.getItem(SAVE_KEY); SAVE = s ? JSON.parse(s) : null; } catch(e){ SAVE = null; }
  if (SAVE) SAVE.settings = Object.assign({autoPick:true, tile:0, stairsConfirm:true, animSpeed:1}, SAVE.settings);
  return SAVE;
}
function writeSave(){ try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch(e){} }
function addToRoster(cid){ if (!SAVE.roster.includes(cid)) { SAVE.roster.push(cid); writeSave(); } }
function saveRun(){ try { if (RUN) localStorage.setItem(RUN_KEY, JSON.stringify(RUN)); } catch(e){} }
// JSONではpartyとunitsの共有参照が失われる。戦闘側のHPと生存状態を採用。
function restoreParty(run){
  const members = new Map(run.units.filter(u=>u.side==="party" && !u.temp).map(u=>[u.uid,u]));
  run.party = run.party.map((saved,i)=>{
    const unit = members.get(saved.uid);
    if (i===0 && (!unit || unit.hp<=0)){
      // 旧版では倒れたリーダーがunitsから取り除かれることがあった。
      const leader = unit || saved;
      leader.hp = 0;
      if (!run.over) run.over = "faint";
      return leader;
    }
    return unit && unit.hp>0 ? unit : null;
  }).filter(Boolean);
  delete run.finishing; // 結果画面のタイマーは再読み込みで消える
  return run;
}
function loadRun(){ try { const s = localStorage.getItem(RUN_KEY); return s ? restoreParty(JSON.parse(s)) : null; } catch(e){ return null; } }
function clearRun(){ try { localStorage.removeItem(RUN_KEY); } catch(e){} }

function b64e(str){ const u = new TextEncoder().encode(str); let s = ""; for (let i=0;i<u.length;i+=8192) s += String.fromCharCode.apply(null, u.subarray(i,i+8192)); return btoa(s).replace(/=+$/,""); }
function b64d(s){ s = s.replace(/\s+/g,""); const bin = atob(s); return new TextDecoder().decode(Uint8Array.from(bin, c=>c.charCodeAt(0))); }
function checksum(s){ return (hashStr(s) % 46656).toString(36).padStart(3,"0"); }
function exportCode(includeRun){
  const data = {s:SAVE}; if (includeRun){ const r = loadRun(); if (r) data.r = r; }
  const body = b64e(JSON.stringify(data));
  return "OCD1-" + checksum(body) + "-" + body;
}
function importCode(code){
  code = code.trim();
  const m = code.match(/^OCD1-([0-9a-z]{3})-([\s\S]+)$/);
  if (!m) throw new Error("セーブコードの形式が正しくありません");
  const body = m[2].replace(/\s+/g,"");
  if (checksum(body) !== m[1]) throw new Error("セーブコードが壊れています(一部が欠けているかもしれません)");
  const data = JSON.parse(b64d(body));
  if (!data.s || !data.s.roster) throw new Error("中身が読み取れませんでした");
  SAVE = data.s; writeSave();
  if (data.r) localStorage.setItem(RUN_KEY, JSON.stringify(data.r)); else clearRun();
  return SAVE;
}
