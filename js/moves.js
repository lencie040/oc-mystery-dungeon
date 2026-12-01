// 技データ。範囲コード:
// F=正面1マス  F2=正面2マスまで  L=正面直線(最初に当たった1体, 10マス)  P=直線貫通
// W=正面3方向(正面+斜め前)  A=周囲8マス  R=部屋全体の敵  S=自分  T=部屋の味方全員(自分含む)
const RANGE_NAME = {F:"正面", F2:"2マス先まで", L:"直線(10マス)", P:"直線・貫通", W:"正面3方向", A:"周囲8マス", R:"部屋全体", S:"自分", T:"味方全体"};
// eff: st=[状態,確率] self={a:1..} tgt={b:-1..}(確率 tp) heal drain recoil multi flinch crit sure ohko
const PMD_MOVES = [
 // name,type,cat(P物理/S特殊/V変化),pow,acc,pp,range,eff
 ["たいあたり","無","P",40,100,25,"F",{}],
 ["ひっかく","無","P",40,100,25,"F",{}],
 ["はたく","無","P",40,100,25,"F",{}],
 ["でんこうせっか","無","P",40,100,20,"F2",{}],
 ["みだれづき","無","P",15,85,20,"F",{multi:[2,5]}],
 ["きりさく","無","P",70,100,15,"F",{crit:1}],
 ["のしかかり","無","P",85,100,15,"F",{st:["para",30]}],
 ["すてみタックル","無","P",120,100,12,"F",{recoil:1/3}],
 ["スピードスター","無","S",60,0,20,"L",{sure:1}],
 ["ハイパーボイス","無","S",90,100,12,"W",{}],
 ["はかいこうせん","無","S",150,90,5,"L",{}],
 ["なきごえ","無","V",0,100,20,"R",{tgt:{a:-1}}],
 ["にらみつける","無","V",0,100,20,"R",{tgt:{b:-1}}],
 ["うたう","無","V",0,55,12,"W",{st:["sleep",100]}],
 ["かげぶんしん","無","V",0,0,15,"S",{self:{eva:1}}],
 ["つるぎのまい","無","V",0,0,15,"S",{self:{a:2}}],
 ["こうそくいどう","無","V",0,0,15,"S",{self:{spd:1}}],
 ["じこさいせい","無","V",0,0,8,"S",{heal:0.5}],
 ["ひのこ","炎","S",40,100,25,"F",{st:["burn",10]}],
 ["かえんほうしゃ","炎","S",90,100,15,"F2",{st:["burn",10]}],
 ["ねっぷう","炎","S",95,90,10,"W",{st:["burn",10]}],
 ["だいもんじ","炎","S",110,85,5,"L",{st:["burn",10]}],
 ["ほのおのパンチ","炎","P",75,100,15,"F",{st:["burn",10]}],
 ["フレアドライブ","炎","P",120,100,10,"F",{recoil:1/3,st:["burn",10]}],
 ["おにび","炎","V",0,85,15,"F2",{st:["burn",100]}],
 ["みずでっぽう","水","S",40,100,25,"L",{}],
 ["アクアジェット","水","P",40,100,20,"F2",{}],
 ["たきのぼり","水","P",80,100,15,"F",{flinch:20}],
 ["ねっとう","水","S",80,100,15,"F",{st:["burn",30]}],
 ["なみのり","水","S",90,100,10,"R",{}],
 ["ハイドロポンプ","水","S",110,80,5,"L",{}],
 ["でんきショック","電","S",40,100,25,"F",{st:["para",10]}],
 ["10まんボルト","電","S",90,100,15,"L",{st:["para",10]}],
 ["ほうでん","電","S",80,100,15,"A",{st:["para",30]}],
 ["かみなり","電","S",110,70,8,"R",{st:["para",30]}],
 ["ワイルドボルト","電","P",90,100,12,"F",{recoil:1/4}],
 ["でんじは","電","V",0,90,15,"F2",{st:["para",100]}],
 ["はっぱカッター","草","P",55,95,20,"W",{crit:1}],
 ["タネマシンガン","草","P",25,100,20,"L",{multi:[2,5]}],
 ["ギガドレイン","草","S",75,100,12,"F",{drain:0.5}],
 ["エナジーボール","草","S",90,100,12,"L",{tgt:{d:-1},tp:10}],
 ["ソーラービーム","草","S",120,100,6,"P",{}],
 ["リーフストーム","草","S",130,90,5,"W",{self:{c:-2}}],
 ["ねむりごな","草","V",0,75,15,"F",{st:["sleep",100]}],
 ["こなゆき","氷","S",40,100,25,"W",{st:["frz",10]}],
 ["こおりのつぶて","氷","P",40,100,20,"F2",{}],
 ["つららばり","氷","P",25,100,15,"F",{multi:[2,5]}],
 ["れいとうビーム","氷","S",90,100,12,"L",{st:["frz",10]}],
 ["ふぶき","氷","S",110,70,5,"R",{st:["frz",10]}],
 ["からてチョップ","闘","P",50,100,25,"F",{crit:1}],
 ["かわらわり","闘","P",75,100,15,"F",{}],
 ["はどうだん","闘","S",80,0,15,"L",{sure:1}],
 ["インファイト","闘","P",120,100,5,"F",{self:{b:-1,d:-1}}],
 ["ばくれつパンチ","闘","P",100,50,5,"F",{st:["conf",100]}],
 ["ビルドアップ","闘","V",0,0,15,"S",{self:{a:1,b:1}}],
 ["どくばり","毒","P",15,100,25,"L",{st:["psn",30]}],
 ["ベノムショック","毒","S",65,100,15,"F",{}],
 ["ヘドロばくだん","毒","S",90,100,12,"F2",{st:["psn",30]}],
 ["ダストシュート","毒","P",120,80,5,"F",{st:["psn",30]}],
 ["どくどく","毒","V",0,90,10,"F",{st:["tox",100]}],
 ["どろかけ","地","S",20,100,15,"F2",{tgt:{acc:-1}}],
 ["マッドショット","地","S",55,95,15,"L",{tgt:{spd:-1},tp:100}],
 ["じならし","地","P",60,100,15,"A",{tgt:{spd:-1},tp:100}],
 ["じしん","地","P",100,100,8,"R",{}],
 ["つつく","飛","P",35,100,25,"F",{}],
 ["かぜおこし","飛","S",40,100,25,"F2",{}],
 ["つばさでうつ","飛","P",60,100,20,"F",{}],
 ["エアスラッシュ","飛","S",75,95,15,"F2",{flinch:30}],
 ["ブレイブバード","飛","P",120,100,8,"F",{recoil:1/3}],
 ["ぼうふう","飛","S",110,70,6,"R",{st:["conf",30]}],
 ["ねんりき","超","S",50,100,25,"F",{st:["conf",10]}],
 ["サイコカッター","超","P",70,100,20,"W",{crit:1}],
 ["サイコキネシス","超","S",90,100,10,"F2",{tgt:{d:-1},tp:10}],
 ["さいみんじゅつ","超","V",0,60,12,"F",{st:["sleep",100]}],
 ["めいそう","超","V",0,0,15,"S",{self:{c:1,d:1}}],
 ["むしくい","虫","P",60,100,20,"F",{}],
 ["シザークロス","虫","P",80,100,15,"F",{}],
 ["むしのさざめき","虫","S",90,100,10,"W",{tgt:{d:-1},tp:10}],
 ["いとをはく","虫","V",0,95,20,"R",{tgt:{spd:-1},tp:100}],
 ["いわおとし","岩","P",50,90,15,"F2",{}],
 ["ロックブラスト","岩","P",25,90,10,"L",{multi:[2,5]}],
 ["いわなだれ","岩","P",75,90,10,"W",{flinch:30}],
 ["ストーンエッジ","岩","P",100,80,5,"F",{crit:1}],
 ["したでなめる","霊","P",30,100,25,"F",{st:["para",30]}],
 ["シャドークロー","霊","P",70,100,15,"F",{crit:1}],
 ["シャドーボール","霊","S",80,100,15,"L",{tgt:{d:-1},tp:20}],
 ["あやしいひかり","霊","V",0,100,10,"F2",{st:["conf",100]}],
 ["りゅうのいぶき","竜","S",60,100,20,"F2",{st:["para",30]}],
 ["りゅうのはどう","竜","S",85,100,10,"L",{}],
 ["げきりん","竜","P",120,100,8,"F",{self:{conf:1}}],
 ["りゅうのまい","竜","V",0,0,15,"S",{self:{a:1,spd:1}}],
 ["かみつく","悪","P",60,100,25,"F",{flinch:30}],
 ["ふいうち","悪","P",70,100,10,"F",{}],
 ["かみくだく","悪","P",80,100,15,"F",{tgt:{b:-1},tp:20}],
 ["あくのはどう","悪","S",80,100,15,"A",{flinch:20}],
 ["わるだくみ","悪","V",0,0,15,"S",{self:{c:2}}],
 ["メタルクロー","鋼","P",50,95,25,"F",{self:{a:1},sp:10}],
 ["アイアンヘッド","鋼","P",80,100,15,"F",{flinch:30}],
 ["ラスターカノン","鋼","S",80,100,10,"L",{tgt:{d:-1},tp:10}],
 ["てっぺき","鋼","V",0,0,15,"S",{self:{b:2}}],
 ["ようせいのかぜ","妖","S",40,100,25,"F2",{}],
 ["じゃれつく","妖","P",90,90,10,"F",{tgt:{a:-1},tp:10}],
 ["ムーンフォース","妖","S",95,100,10,"F2",{tgt:{c:-1},tp:30}],
 ["マジカルシャイン","妖","S",80,100,10,"R",{}],
 ["いやしのすず","妖","V",0,0,8,"T",{cure:1}],
];
const STATUS_NAME = {psn:"どく",tox:"もうどく",burn:"やけど",para:"まひ",sleep:"ねむり",conf:"こんらん",frz:"こおり",stiff:"硬直",flinch:"ひるみ",miasma:"瘴気",mummy:"ミイラ"};
const STAT_NAME = {a:"こうげき",b:"ぼうぎょ",c:"とくこう",d:"とくぼう",spd:"すばやさ",acc:"命中率",eva:"回避率",mot:"モチベーション"};

const MOVES = {};
for (const [name,type,cat,pow,acc,pp,range,eff] of PMD_MOVES)
  MOVES[name] = {name,type,cat:{P:"物理",S:"特殊",V:"変化"}[cat],pow,acc,pp,range,eff,src:"pmd",desc:""};

// ---- シート技の解析 ----
function guessRange(name, rangeCol, cat){
  if (/味方全|自編成/.test(rangeCol)) return "T";
  if (/^自分/.test(rangeCol)) return cat==="変化" ? "S" : "F";
  if (/敵全|全場/.test(rangeCol)) return "R";
  if (/崩落|嵐|波及|全土|世界|天変|地鳴|雨|雪崩|フィールド|空間|終焉|エコー|咆哮|ウェーブ|津波/.test(name)) return "R";
  if (/爆|周囲|旋風|渦|ボム|バースト|放電|散/.test(name)) return "A";
  if (/鉄砲|砲|ビーム|レーザー|光線|波動|ショット|弓|矢|ブレス|ライン|キャノン|スナイプ|線/.test(name)) return "L";
  if (/斬|薙|払|ウィング|翼|スラッシュ/.test(name)) return "W";
  if (/瞬き|突進|ダッシュ|飛び|跳/.test(name)) return "F2";
  return cat==="変化" ? "F2" : "F";
}
function parseEffect(t){
  const e = {}; if (!t) return e;
  const st = [["やけど","burn"],["もうどく","tox"],["どく","psn"],["まひ","para"],["ねむり","sleep"],["こんらん","conf"],["こおり","frz"],["硬直","stiff"],["瘴気","miasma"],["ミイラ","mummy"],["怯","flinch"],["ひるみ","flinch"]];
  let m = t.match(/(\d+)%[^。]*?(やけど|もうどく|どく|まひ|ねむり|こんらん|こおり|硬直|瘴気|怯|ひるみ)/);
  if (m){ const k = st.find(s=>m[2].startsWith(s[0]))[1]; if (k==="flinch") e.flinch=+m[1]; else e.st=[k,+m[1]]; }
  else for (const [jp,k] of st) if (t.includes(jp+"状態") || t.includes("「"+jp+"」")){ if(k==="flinch") e.flinch=100; else e.st=[k,100]; break; }
  if (/連続攻撃|連撃|連$/.test(t)){ m=t.match(/(\d)\s*[〜~]\s*(\d)/); e.multi = m?[+m[1],+m[2]]:[(t.match(/(\d)連/)||[0,3])[1]*1,(t.match(/(\d)連/)||[0,3])[1]*1]; }
  if (/反動/.test(t)) e.recoil = /半分|1\/2/.test(t)?0.5:/1\/3/.test(t)?1/3:0.25;
  m = t.match(/与えたダメージの(\d+)%分回復/); if (m) e.drain=+m[1]/100;
  m = t.match(/体力を(\d+)%回復|HPを(\d+)%/); if (m) e.heal=+(m[1]||m[2])/100;
  if (/状態異常をすべて治す/.test(t)) e.cure=1;
  if (/一撃必殺/.test(t)) e.ohko=1;
  const map = {A:"a",B:"b",C:"c",D:"d",S:"spd",避:"eva",命中:"acc",命:"acc"};
  m = t.match(/自([ABCDS避命中]+?)(\d)↑/); if (m) e.self={[map[m[1]]]:+m[2]};
  m = t.match(/自分の([ABCDS])が(\d)段階上/); if (m) e.self={[map[m[1]]]:+m[2]};
  if (/自身のモチベーションが(\d)段階上昇/.test(t)) e.self={mot:+RegExp.$1};
  if (/モチベーションを2段階上げ/.test(t)) e.self={mot:2};
  m = t.match(/敵の?(命中率|回避率|[ABCDS])を(\d)段階下げ/); if (m) e.tgt={[m[1]==="命中率"?"acc":m[1]==="回避率"?"eva":map[m[1]]]:-m[2]};
  m = t.match(/相手の(命中率|回避率|[ABCDS])を(\d)段階下げ/); if (m) e.tgt={[m[1]==="命中率"?"acc":m[1]==="回避率"?"eva":map[m[1]]]:-m[2]};
  m = t.match(/(\d+)%の確率で相手の素早さを下げ/); if (m){ e.tgt={spd:-1}; e.tp=+m[1]; }
  if (/相手のモチベーション1段階ダウン/.test(t)) e.tgt={mot:-1};
  if (/敵命中2↓/.test(t)) e.tgt={acc:-2};
  if (/敵B2↓避2↓/.test(t)) e.tgt={b:-2,eva:-2};
  if (/相手全員のDを1段階下げ/.test(t)) e.tgt={d:-1};
  if (/相手の能力上昇を戻す|全能力上昇をリセット|バフ.*リセット/.test(t)) e.reset=1;
  if (/相手の回避率の上昇ランクを無視|能力上昇を無視/.test(t)) e.sure=1;
  if (e.tgt && e.tp===undefined) e.tp=100;
  return e;
}
for (const m of SHEET_MOVES){
  const catMap = {"物理":"物理","特殊":"特殊","変化":"変化","虚空":"虚空","反質":"反質","封印":"封印"};
  const cat = catMap[m.cat] || "特殊";
  let pow = Math.abs(parseInt(m.pow)) || 0;
  const acc = parseInt(m.acc) || 0;
  let pp = parseInt(m.pp) || 5;
  pp = cat==="虚空" ? pp*3 : Math.max(5, pp*3);
  const mv = {name:m.name, type:TYPES.includes(m.type)?m.type:"無", cat, pow, acc, pp, range:guessRange(m.name,m.range,cat),
    eff:parseEffect(m.eff), src:"sheet", desc:m.desc || m.eff, effText:m.eff, ex:m.ex, prio:m.prio};
  if (/2連続不可/.test(m.cond.join())) mv.noRepeat = true;
  if (cat==="封印") mv.eff.ohko = mv.eff.ohko || 1;
  MOVES[m.name] = mv;
}
// 専用技でシートに無いもの → 名前から推定
function ensureMove(name, ch){
  if (MOVES[name]) return MOVES[name];
  const [A,,C] = ch.st.slice(1);
  const cat = A>=C ? "物理" : "特殊";
  const mv = {name, type:ch.types[0], cat, pow:90, acc:95, pp:10, range:guessRange(name,"",cat), eff:{}, src:"guess", desc:"（性能は名前から推定）"};
  MOVES[name] = mv; return mv;
}
const BASIC_ATTACK = {name:"通常攻撃", type:"", cat:"物理", pow:30, acc:95, pp:Infinity, range:"F", eff:{}, desc:"PPを使わない攻撃。タイプ一致・相性なし"};
const STRUGGLE = {name:"わるあがき", type:"", cat:"物理", pow:35, acc:100, pp:Infinity, range:"F", eff:{recoil:0.25}, desc:""};

// キャラごとの習得表(レベル→技)
const LEARN_LEVELS = [1,1,7,13,19,26,34,43,53];
function buildLearnset(ch){
  const list = [];
  const add = n => { if (n && !list.includes(n)) list.push(n); };
  const usable = Object.values(MOVES).filter(m => !m.ex && m.src!=="guess");
  const pick = (type, lo, hi, cat) => usable.filter(m => m.type===type && (cat?m.cat===cat:true)).map(m => ({m, p:m.cat==="虚空"?m.pow*60:m.cat==="変化"?60:m.pow})).filter(o=>o.p>=lo&&o.p<=hi);
  const r = seededRand(hashStr(ch.id));
  const choose = arr => arr.length ? arr[Math.floor(r()*arr.length)].m.name : null;
  const t1 = ch.types[0], t2 = ch.types[1] || ch.types[0];
  add(choose(pick(t1,1,55).filter(o=>o.m.cat!=="変化")) || choose(pick("無",1,45).filter(o=>o.m.cat!=="変化")));
  add(choose(pick(t1,1,999,"変化")) || choose(pick("無",1,999,"変化")));
  add(choose(pick(t2,40,80).filter(o=>o.m.cat!=="変化")));
  if (ch.ex[0]) add(ensureMove(ch.ex[0],ch).name);
  add(choose(pick(t1,60,95).filter(o=>o.m.cat!=="変化")));
  if (ch.ex[1]) add(ensureMove(ch.ex[1],ch).name);
  add(choose(pick(t2,85,200).filter(o=>o.m.cat!=="変化")));
  if (ch.ex[2]) add(ensureMove(ch.ex[2],ch).name);
  add(choose(pick(t1,95,999).filter(o=>o.m.cat!=="変化")));
  while (list.length < 4) add(choose(pick("無",1,999)));
  let res = list.slice(0, LEARN_LEVELS.length).map((n,i)=>({lv:LEARN_LEVELS[i], name:n}));
  // 特性で使えるようになる専用技はLv12で習得
  for (const n of (typeof abilityMoves==="function" ? abilityMoves(ch.id) : [])){
    if (res.some(l=>l.name===n)) continue;
    ensureMove(n, ch); res.push({lv:12, name:n, abil:true});
  }
  return res.sort((a,b)=>a.lv-b.lv);
}
function hashStr(s){ let h=2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h>>>0; }
function seededRand(seed){ let s = seed||1; return () => { s ^= s<<13; s ^= s>>>17; s ^= s<<5; return ((s>>>0)%100000)/100000; }; }
