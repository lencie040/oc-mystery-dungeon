// 特性: シートの説明文を解析してダンジョン用の効果(fx)に変換する。
// 「登場時」= フロア開始時・出現時。「ターン」系はダンジョンのターンに読み替え。
// 対戦専用の要素(交代・ダブルバトル・時刻・BGM等)はダンジョン向けに置換する。
const TYPE_WORDS = {ノーマル:"無",電気:"電",ほのお:"炎",みず:"水",でんき:"電",くさ:"草",こおり:"氷",かくとう:"闘",どく:"毒",じめん:"地",ひこう:"飛",エスパー:"超",むし:"虫",いわ:"岩",ゴースト:"霊",ドラゴン:"竜",あく:"悪",はがね:"鋼",フェアリー:"妖",もぐもぐ:"食",やみ:"闇"};
const STATUS_WORDS = {どく:"psn",もうどく:"tox",やけど:"burn",まひ:"para",ねむり:"sleep",こんらん:"conf",こおり:"frz",硬直:"stiff",瘴気:"miasma",ミイラ:"mummy",メロメロ:"conf",フローズン:"frz",オーブン:"burn"};
const WEATHER_NAME = {sun:"晴れ", rain:"雨", snow:"雪", storm:"雷雨"};
function typesIn(str){
  const out = [];
  for (const [w,t] of Object.entries(TYPE_WORDS)) if (str.includes(w)) out.push(t);
  const m = str.match(/([無炎水電草氷闘毒地飛超虫岩霊竜悪鋼妖食古闇虚埃賢虹花反光月]+)(?:タイプ)?(?:の)?技/);
  if (m) for (const ch of m[1]) if (TYPES.includes(ch) && !out.includes(ch)) out.push(ch);
  return out;
}
const STAT_LETTER = {H:"hp",A:"a",B:"b",C:"c",D:"d",S:"s"};
const STAGE_WORD = {A:"a",B:"b",C:"c",D:"d",S:"spd",攻撃:"a",こうげき:"a",防御:"b",ぼうぎょ:"b",特攻:"c",魔法攻撃:"c",とくこう:"c",特防:"d",素早さ:"spd",すばやさ:"spd",回避率:"eva",命中率:"acc",モチベーション:"mot",キレ:"mot",体力:"hp",H:"hp"};
function parseStages(str){
  const st = {};
  const re = /(モチベーション|キレ|回避率|命中率|攻撃|こうげき|防御|ぼうぎょ|特攻|魔法攻撃|とくこう|特防|素早さ|すばやさ|体力|[ABCDSH]+)(?:を|が)?(\d)段階(?:ずつ)?(アップ|上|ダウン|下)/g;
  let m;
  while ((m = re.exec(str))){
    const sign = /ダウン|下/.test(m[3]) ? -1 : 1;
    const keys = /^[ABCDSH]+$/.test(m[1]) ? [...m[1]].map(c=>STAGE_WORD[c]) : [STAGE_WORD[m[1]]];
    for (const k of keys) if (k && k!=="hp") st[k] = (st[k]||0) + sign*(+m[2]);
  }
  // 「AとBが1段階ずつ」
  const m2 = str.match(/([ABCDS])と([ABCDS])が(\d)段階ずつ/); if (m2){ st[STAGE_WORD[m2[1]]] = +m2[3]; st[STAGE_WORD[m2[2]]] = +m2[3]; }
  const m3 = str.match(/CとSが?(\d)段階ずつ|Cと素早さSが(\d)段階ずつ/); if (m3){ const v = +(m3[1]||m3[2]); st.c = v; st.spd = v; }
  return st;
}
function parseAbility(raw){
  if (!raw) return null;
  const m = raw.match(/^\s*「(.+?)」\s*([\s\S]*)$/);
  const name = m ? m[1] : raw.slice(0,12), desc = m ? m[2] : raw;
  const fx = {}, notes = [];
  const d = desc;
  // --- 個別対応(対戦専用・特殊なもの) ---
  const special = ABIL_SPECIAL[name];
  if (special){ Object.assign(fx, special.fx); notes.push(special.note); return {name, desc, fx, text: special.note}; }
  // --- 汎用解析 ---
  let mm;
  // 実数値倍率
  for (const r of d.matchAll(/([HABCDS]+)実数値(?:とS実数値)?([\d.]+)倍/g)){ fx.statMul = fx.statMul||{}; for (const c of r[1]) fx.statMul[STAT_LETTER[c]] = +r[2]; }
  if ((mm = d.match(/C実数値とS実数値([\d.]+)倍/))){ fx.statMul = {c:+mm[1], s:+mm[1]}; }
  if ((mm = d.match(/^常時([ABCDS])([\d.]+)倍/))) fx.statMul = {[STAT_LETTER[mm[1]]]:+mm[2]};
  if ((mm = d.match(/(?:こうげき|攻撃)が2倍/))) fx.statMul = {a:2};
  if ((mm = d.match(/([ABCDS]+)が2\.2倍/))){ fx.statMul = fx.statMul||{}; for (const c of mm[1].replace(/と/g,"")) if (STAT_LETTER[c]) fx.statMul[STAT_LETTER[c]] = 2.2; }
  if (/AとCが2\.2倍/.test(d)) fx.statMul = {a:2.2, c:2.2};
  if (/BD1\.5倍/.test(d) && fx.weatherCond===undefined) { fx.weatherCond = {w:"snow", statMul:{b:1.5,d:1.5}}; delete fx.statMul; }
  // タイプ威力
  if ((mm = d.match(/(?:技の?威力|技威力|の威力)[がを]?(?:少し上がる|([\d.]+)倍)/)) && !/受け|半減/.test(d.slice(0, d.indexOf(mm[0])))){
    const ts = typesIn(d.slice(0, d.indexOf(mm[0])+mm[0].length));
    const mul = mm[1] ? +mm[1] : 1.2;
    if (/虚空技/.test(d)) fx.catPow = {虚空:mul};
    else if (/反動でダメージを受ける技/.test(d)) fx.recoilPow = 1.2;
    else if (/物理技の威力/.test(d)) fx.catPow = {物理:mul};
    else if (/追加効果がある技/.test(d)) fx.effPow = mul;
    else if (/弱点をついた時/.test(d)) fx.superMul = mul;
    else if (/毒状態の相手/.test(d)) fx.vsStatus = {st:"psn", m:mul};
    else if (/自分とおなじタイプ/.test(d)) fx.stab = mul;
    else if (/HP1\/2以下|HPが減った|体力1\/4以下/.test(d)) fx.lowHp = {th:/1\/4/.test(d)?0.25:0.34, pow:mul, types:ts.length?ts:null};
    else if (ts.length) fx.typePow = Object.fromEntries(ts.map(t=>[t, mul]));
  }
  if ((mm = d.match(/技の威力が(\d)段階上がり/)) && /HP1\/2以下/.test(d)) fx.lowHp = {th:0.5, pow:1+0.5*mm[1]};
  // 攻撃時の追加威力
  if ((mm = d.match(/攻撃時(\d+)の威力追加/))) fx.flatPow = +mm[1];
  if ((mm = d.match(/^(.)無?技の威力([\d.]+)倍、攻撃時/))) {}
  // 瘴気
  if ((mm = d.match(/瘴気ダメージとしてさらに([\d.]+)倍/)) || (mm = d.match(/与えたダメージの([\d.]+)倍を瘴気/))) fx.miasma = +mm[1];
  if (/獄炎状態を付与/.test(d)) fx.atkStatus = {st:"burn", p:30};
  // 吸収・無効
  if ((mm = d.match(/(.+?)技を(?:味方含め)?受けた時、ダメージ(?:を受けず|を無効化)/)) || (mm = d.match(/(.+?)タイプの技(?:を受けると|のダメージを受けず)/)) || (mm = d.match(/(.+?)技を無効化/)) || (mm = d.match(/^(.+?)タイプの技を自分に寄せつけ/))){
    const ts = typesIn(mm[1]+"技");
    if (ts.length){ fx.absorb = {types:ts, heal:/回復/.test(d)?0.25:0, stat:parseStages(d.slice(d.indexOf(mm[0]))), power:/威力が3倍/.test(d)}; }
  }
  if (/地面から浮く/.test(d)) fx.immuneTypes = ["地"];
  if ((mm = d.match(/、(.+?)技無効/))) fx.immuneTypes = [...(fx.immuneTypes||[]), ...[...mm[1].replace(/,/g,"")].filter(c=>TYPES.includes(c))];
  if ((mm = d.match(/(?:^|」)(.+?)状態無効/))){ fx.immuneStatus = mm[1].split(/[,、]/).map(w=>STATUS_WORDS[w.trim()]).filter(Boolean); }
  if ((mm = d.match(/^(?:鈍感なので)?(.+?)(?:状態|やちょうはつ状態)にならない/))){ fx.immuneStatus = [STATUS_WORDS[mm[1].replace(/や.*$/,"")]].filter(Boolean); }
  if (/炎氷岩草電技半減/.test(d)) fx.resist = {types:["炎","氷","岩","草","電"], m:0.5};
  else if (/炎氷技半減/.test(d)) fx.resist = {types:["炎","氷"], m:0.5};
  // 被ダメージ
  if (/受けるダメージが1\.2倍になる代わりに、与えるダメージが1\.2倍/.test(d)){ fx.takenMul = 1.2; fx.dealtMul = 1.2; }
  if (/受けるダメージが1\.1倍/.test(d)){ fx.takenMul = 1.1; fx.expMul = 1.15; }
  if (/HPが満タンの時、受けるダメージを半減/.test(d)) fx.fullHpHalf = 1;
  if (/自分が行動するまで、受けるダメージを半減/.test(d)) fx.untilActHalf = 1;
  if (/物理技を受けた時、ダメージを3\/4/.test(d)) fx.physTaken = 0.75;
  if (/特殊技のダメージを常に25%軽減/.test(d)) fx.specTaken = 0.75;
  if (/接触する技のダメージを半減.*ほのお.*2倍/.test(d)){ fx.contactTaken = 0.5; fx.weakFire = 2; }
  if (/効果抜群の攻撃を受けた時、受けるダメージが更に4倍/.test(d)) fx.superTaken = 4;
  if ((mm = d.match(/自身より低いコストに対して与えるダメージ([\d.]+)倍/))) fx.vsLowerLv = +mm[1];
  // 命中・回避・急所
  if (/必ず攻撃が命中/.test(d)) fx.sure = 1;
  if (/常時回避率\+16%/.test(d)) fx.evaFlat = 16;
  if (/急所確率常時2倍/.test(d)) fx.critMul = 2;
  if ((mm = d.match(/渾身の一撃の確率\+(\d+)%/))) fx.konshin = +mm[1];
  if (/最初に与えるダメージは確定で渾身/.test(d)) fx.firstKonshin = 1;
  if (/命中率を下げられない/.test(d)) fx.noDrop = ["acc"];
  if (/防御を下げる効果を受けない/.test(d)) fx.noDrop = ["b"];
  if (/能力ランクが下がらない|ステータスが、相手の技や特性によって下げられなくなる/.test(d)) fx.noDrop = ["a","b","c","d","spd","acc","eva","mot"];
  if (/自分の攻撃が高くなるが命中率が下がる/.test(d)){ fx.statMul = {a:1.5}; fx.accMul = 0.8; }
  // 耐える
  if (/HPが0になる技を受けた時、一度だけHP1で耐える/.test(d)) fx.endure = 1;
  if (/HPが満タンのとき技を受けても一撃で倒されることがない/.test(d)) fx.sturdy = 1;
  if (/攻撃が外れた時、もう一度だけ行動/.test(d)) fx.missAgain = 1;
  if (/味方が受ける攻撃を一度だけ肩代わり/.test(d)) fx.guardian = {once:1};
  if (/味方が受ける攻撃をすべて肩代わり/.test(d)) fx.guardian = {once:0, half:1};
  // 攻撃時
  if ((mm = d.match(/一回攻撃するたびに(?:特攻と攻撃|攻撃力)([\d.]+)倍/))) fx.stackAtk = {a:+mm[1], c:/特攻/.test(d)?+mm[1]:1};
  if ((mm = d.match(/攻撃時、自身のCを([\d.]+)倍/))) fx.stackAtk = {a:1, c:+mm[1]};
  if ((mm = d.match(/攻撃時素早さ([\d.]+)倍/))) fx.atkSpeed = 1;
  if ((mm = d.match(/攻撃時HPを特大回復\(最大HPの1\/3/))) fx.healOnAtk = 1/3;
  if ((mm = d.match(/攻撃時HPを大回復\(最大HPの30%/))) fx.healOnAtk = 0.3;
  if ((mm = d.match(/与えたダメージの1\/3を回復/))) fx.drain = 1/3;
  if ((mm = d.match(/与えたダメージの(\d+)%を回復する効果/))) fx.drain = +mm[1]/100;
  if ((mm = d.match(/固定(\d+)ダメージ/)) && /車両/.test(d)) fx.roomFixed = +mm[1];
  if (/炎、水、地、電それぞれ威力10/.test(d)) fx.extraHits = ["炎","水","地","電"];
  if (/攻撃時(\d+)%の確率で相手の時間を1ターン戻す/.test(d)) fx.atkStatus = {st:"stiff", p:+RegExp.$1};
  if ((mm = d.match(/攻撃時、50%の確率で敵をフローズン/))) fx.atkStatus = {st:"frz", p:20};
  if (/50%の確率で相手のキャラを強制的に交代|相手を強制的に交代/.test(d)) fx.atkWarp = /50%/.test(d) ? 15 : 20;
  if (/物理攻撃の技を使った時、30%の確率で相手の行動順/.test(d)) fx.atkStatus = {st:"slow", p:30};
  if (/攻撃技を当てた時、相手が最後に使った技の残りPPを1減らす/.test(d)) fx.ppDrain = 1;
  if (/自身の技で相手を倒すと攻撃が1段階上がる/.test(d)) fx.onKill = {a:1};
  if (/麻痺にする確率2倍/.test(d)) fx.paraBoost = 1;
  // 被弾時
  if ((mm = d.match(/攻撃を受けた時、自身のA(\d)段階アップ/))) fx.onHit = {a:+mm[1]};
  if (/効果今ひとつの技を受けるたび自分のCとSが1段階/.test(d)) fx.onResisted = {c:1, spd:1};
  if (/接触技を受けた時、ダメージを受けず受けるはずだったダメージをそのまま相手に返/.test(d)) fx.contactReflect = /0\.5回復/.test(d) ? 0.5 : 0.01;
  if (/自分に触った相手をメロメロ/.test(d)) fx.contactStatus = {st:"conf", p:30};
  if (/接触攻撃を受けた時、30%の確率/.test(d)) fx.contactStatus = {st:"psn", p:30};
  if (/接触技を受けた時、相手のSを0\.5倍/.test(d)) fx.contactStatus = {st:"slow", p:100};
  if (/接触技を受けた時、相手フィールドにネバネバ/.test(d)) fx.contactStatus = {st:"slow", p:50};
  if (/相手に能力を下げられるとA2段階上昇/.test(d)) fx.defiant = 2;
  if (/相手の能力が上がった時、自身の同じ能力/.test(d)) fx.copyBuff = 1;
  if (/状態異常になると.*防御が上がる/.test(d)) fx.marvel = 1;
  if (/攻撃を受けた時、相手は次のターン、受けるフェアリー/.test(d)) fx.contactStatus = {st:"conf", p:20};
  // 毎ターン
  if ((mm = d.match(/毎ターン最大HPの1\/(\d+)回復/))) fx.regen = 1/+mm[1];
  if (/ターン終了時、たまに味方の状態異常を回復/.test(d)) fx.cureAllies = 15;
  if (/毎ターンSが1段階上昇|ターンが終わるたびに、自分のSが1段階上がる/.test(d)) fx.everyTurn = {every:6, self:{spd:1}};
  if ((mm = d.match(/毎ターン(\d+)%の確率で攻撃1段階アップ、(\d+)%の確率で魔法攻撃1段階ダウン/))) fx.everyTurn = {every:4, chance:+mm[1], self:{a:1}, chance2:+mm[2], self2:{c:-1}};
  if (/2ターンに一度、相手のモチベーションを1段階下げる|毎ターン相手のモチベーションを1段階下げる/.test(d)) fx.everyTurn = {every:/毎ターン/.test(d)?4:8, foes:{mot:-1}};
  if (/登場から2ターンのターンが終了時、自身のモチベーション3段階/.test(d)) fx.delayed = {turn:2, self:{mot:3}};
  if (/登場から1ターン経過で自身にバフ/.test(d)) fx.delayed = {turn:1, konshinAll:1};
  if ((mm = d.match(/登場後(\d+)ターン目終了時、このキャラクターは戦闘不能/)) || /3ターン後自身は戦闘不能/.test(d)){ fx.statMul = {a:1.3,c:1.3}; fx.note = "(戦闘不能になる代わりに、短期決戦型の能力上昇に置換)"; }
  // HP低下時
  if ((mm = d.match(/HP(\d)\/(\d)以下の時、全ての(.+?)の中からランダムで誰かを召喚/))) fx.summon = {th:+mm[1]/+mm[2], group:mm[3], lv:0.5};
  if ((mm = d.match(/^登場時、全ての(.+?)の中からランダムで誰かを召喚.*?(\d+)%/))) fx.summon = {th:1.01, group:mm[1], lv:+mm[2]/100};
  if ((mm = d.match(/体力が(\d)分の1以下になると(.+?)のキャラクターの中からランダムで一人呼び出す.*?レベル(\d+)/))) fx.summon = {th:1/+mm[1], faction:mm[2], lv:0.6};
  if (/HP1\/2以下の時、回避率が2段階上がり/.test(d)) fx.lowHp = {th:0.5, stage:{eva:2}};
  if (/HPが1\/2以下になった時、一度だけ自身のAとBが1段階/.test(d)) fx.lowHp = {th:0.5, stage:{a:1,b:1}};
  if (/HP1\/4以下で食べるきのみをHP1\/2以下で食べる/.test(d)) fx.autoBerry = 1;
  if (/HP95%以下で自身にハーブ/.test(d)) fx.lowHp = {th:0.95, stage:{spd:1}};
  if (/むしタイプの技で攻撃するときのこうげき・とくこうが1\.5倍/.test(d)) fx.lowHp = {th:0.34, pow:1.5, types:["虫"]};
  if (/攻撃を一度受けるまで攻撃と特攻4倍/.test(d)) fx.untilHit = {m:4, hits:1};
  if (/自身が攻撃を2回受けるまで特攻を3倍/.test(d)) fx.untilHit = {m:3, hits:2, cat:"特殊"};
  if (/HPが50%以上なら特攻3倍/.test(d)) fx.hpAbove = {th:0.5, c:3};
  if (/ダメージを受けた次のターン、自身が放つ技の威力が2倍/.test(d)) fx.revenge = 2;
  if (/悪技を受けた次のターン、威力が2倍/.test(d)){ fx.revenge = 2; fx.revengeTypes = ["悪"]; }
  // 登場時
  if (/^登場時|^場に出た時|^自分が場に出た時|^自身が場に出た時|^戦闘開始時/.test(d) || /登場時/.test(d)){
    const seg = d.split(/[。]/)[0];
    const onEnter = {};
    const st = parseStages(seg.replace(/相手.*$/,""));
    if (/相手全体の(\S)を1段階下げる/.test(d)) onEnter.foes = {[STAGE_WORD[RegExp.$1]||"d"]:-1};
    if (/相手全体の回避率を1段階下げる/.test(d)) onEnter.foes = {eva:-1};
    if (/敵のモチベーションを1段階ダウン/.test(d)) onEnter.foes = {mot:-1};
    if (/味方全体のモチベーションを1段階上げる|味方のモチベーションを1段階上げる/.test(d)) onEnter.allies = {mot:1};
    if (/味方全体の素早さを1\.5倍/.test(d)) onEnter.allies = {spd:1};
    if (Object.keys(st).length && !/相手/.test(seg.slice(0, seg.search(/段階/)))) onEnter.self = st;
    if ((mm = d.match(/シールド\(H(\d+)/)) || (mm = d.match(/紫シールド\(HP?(\d+)/)) || (mm = d.match(/緑シールド\(H(\d+)/))) onEnter.shield = {h:+mm[1], turns: (d.match(/(\d)ターン目開始時/)||[0,0])[1]*6 || 0};
    if (/18タイプを無効化するバリア/.test(d)) onEnter.shield = {h:150, turns:12};
    if (/天候を雨|天気を雨/.test(d)) onEnter.weather = "rain";
    if (/天気を雷雨/.test(d)) onEnter.weather = "storm";
    if (/敵全員に"オーブン状態"|敵全体に呪い状態/.test(d)) onEnter.foeStatus = /オーブン/.test(d) ? "burn" : "miasma";
    if (/ランダムな場にいる相手1人にやけど/.test(d)) onEnter.foeStatus1 = "burn";
    if (/相手のキャラを怯ませる/.test(d)) onEnter.foeStatus = "flinch";
    if (/30%の確率で相手をこおり状態/.test(d)) onEnter.foeStatus1 = "frz";
    if (/50%の確率で試合中1回だけ敵1人をフローズン/.test(d)) onEnter.foeStatus1 = "frz";
    if (/相手の体力を10%減少/.test(d)) onEnter.foeDmg = 0.1;
    if (/敵1人に氷タイプの威力100の攻撃/.test(d)) onEnter.foeDmg = 0.2;
    if (/消火器を噴射し敵全体に威力30/.test(d)) onEnter.foeDmg = 0.08;
    if (/自身のHPを1\.2倍/.test(d)) fx.statMul = {...(fx.statMul||{}), hp:1.2};
    if (/自身に悪タイプを追加/.test(d)) fx.addType = "悪";
    if (/自身に封印状態\(2ターン\)/.test(d)) onEnter.selfStatus = "stiff";
    if (/トリックルーム/.test(d)) onEnter.foes = {spd:-1};
    if ((mm = d.match(/自身の(.)タイプの(?:技)?威力を([\d.]+)倍/))) fx.typePow = {[mm[1]]:+mm[2]};
    if (/自身の反質攻撃の威力を3倍/.test(d)) fx.catPow = {反質:3};
    if (/場所を街中にし、自身の無タイプの技威力を1\.5倍/.test(d)) fx.typePow = {無:1.5};
    if (/H1段階下降|体力1段階ダウン/.test(d)) fx.statMul = {hp:0.9};
    if (Object.keys(onEnter).length) fx.onEnter = onEnter;
  }
  if (/場にいるすべてのキャラのフェアリー技の威力を1\.5倍/.test(d)) fx.typePow = {妖:1.5};
  if (/全てのタイプにダメージをあたえる/.test(d)) fx.noImmune = 1;
  if (/相手の能力の変化を無視して攻撃/.test(d)) fx.ignoreStages = 1;
  if (/相手の攻撃無効を必ず貫通|相手の特性に関係なく/.test(d)) fx.pierce = 1;
  if (/ノーマルタイプの技がフェアリータイプ/.test(d)) fx.skin = {to:"妖", m:1.2};
  if (/ノーマルタイプの技がでんきタイプ/.test(d)) fx.skin = {to:"電", m:1.2};
  if (/全てのノーマルタイプの技がアンチタイプ/.test(d)) fx.skin = {to:"反", m:1.2};
  if (/変化技の優先度が/.test(d)) fx.prankster = 1;
  if (/ひこうタイプの技を優先度\+2|悪タイプの技を優先度\+1/.test(d)) fx.typePow = {...(fx.typePow||{}), [/ひこう/.test(d)?"飛":"悪"]:1.2};
  // 天候
  if ((mm = d.match(/天候\[(.)\], 素早さ([\d.]+)倍/))) fx.weatherCond = {w:{雨:"rain",晴:"sun",雪:"snow"}[mm[1]], spd:1};
  if (/天候\[雪\], 敵の命中率0\.8倍/.test(d)) fx.weatherCond = {w:"snow", eva:1};
  if (/天気が雨のとき少しずつHPを回復|天気がゆきのときHPを少しずつ回復/.test(d)) fx.weatherCond = {w:/雨/.test(d)?"rain":"snow", regen:1/16};
  if (/天気が雨のとき状態異常が治る/.test(d)) fx.weatherCond = {w:"rain", cure:1};
  if (/すいすいEX/.test(name)) fx.weatherCond = {w:"rain", statMul:{c:2, s:2}, spd:1};
  if (/フィールドがエレキフィールドの時、自身の素早さ/.test(d)) fx.weatherCond = {w:"storm", spd:1};
  if (/天気を操る者/.test(name)) fx.weatherCtrl = 1;
  if (/ブーストエナジーを持たせるか天気が 晴れ/.test(d)) fx.weatherCond = {w:"sun", statMul:{a:1.3,c:1.3}};
  if (/月が1月の時、BD2段階/.test(d)) fx.weatherCond = {w:"snow", statMul:{b:1.5,d:1.5}};
  if (/ものひろい/.test(name)) fx.pickup = 1;
  if (/店の店主/.test(name)) fx.pickup = 1;
  if (/霧の力/.test(name)) fx.feather = 1;
  if (/野生のキャラから必ず逃げられる/.test(d)) fx.onEnter = {self:{spd:1}};
  if (/手持ちに(?:引っ込む|戻る)とHP/.test(d) || /手持ちに戻る時、HPを1\/4回復/.test(d)) fx.regenMul = 1.6;
  if (/性格補正が、上昇1\.3倍/.test(d)) fx.stageBoost = 1;
  if (/ステータスの補正が上下どちらも最大8段階/.test(d)) fx.stageCap = 8;
  if (/すてみ/.test(name)) fx.recoilPow = 1.2;
  // 置換が必要だったもの・何も読み取れなかったもの
  const text = abilText(fx);
  if (!text){ fx.fallback = 1; const best = "a"; fx.statMul = {a:1.1, c:1.1}; return {name, desc, fx, text:"こうげき・とくこう1.1倍(ダンジョン用に置換)"}; }
  return {name, desc, fx, text: text + (fx.note||"")};
}
// 対戦専用・特殊な特性の置換
const ABIL_SPECIAL = {

 "あめふらし": {fx:{onEnter:{weather:"rain"}}, note:"フロア開始時に天気を雨にする"},
 "あやかしのりんぷん": {fx:{fairyMark:1}, note:"攻撃を受けると、相手は次のターン妖技のダメージを2倍受ける"},
 "熟成アルコール": {fx:{vsStatus:{st:"psn", m:1.5}}, note:"毒状態の相手への攻撃1.5倍"},
 "不意打ちの一撃": {fx:{revenge:1.5}, note:"攻撃を受けた直後の技の威力1.5倍"},
 "シュガーハイ": {fx:{onMiss:{spd:2}}, note:"技を外す/攻撃をかわすと、すばやさ+2"},
 "ちくでん": {fx:{absorb:{types:["電"], heal:0.25}}, note:"電技を受けると無効化して回復"},
 "ちくでん＋": {fx:{absorb:{types:["電"], heal:0.4}}, note:"電技を受けると無効化して大きく回復"},
 "げきりゅう": {fx:{lowHp:{th:0.34, pow:1.5, types:["水"]}}, note:"HP1/3以下で水技1.5倍"},
 "かぜのり": {fx:{absorb:{types:["飛"], heal:0, stat:{a:1}}}, note:"飛技を受けると無効化してこうげき+1"},
 "いにしえのちから": {fx:{typePow:{古:1.1}}, note:"古技1.1倍"},
 "ようりょくそ": {fx:{weatherCond:{w:"sun", spd:1}}, note:"晴れのとき倍速"},
 "ちびっこチャージ": {fx:{immuneStatus:["para"], onEnter:{self:{c:1}}}, note:"まひにならない。フロア開始時とくこう+1"},
 "うのみ": {fx:{healOnAtkType:{types:["水"], r:0.25}}, note:"水技を使うとHPを25%回復"},
 "よんしょく": {fx:{typePow:{炎:1.2,水:1.2,草:1.2,電:1.2}}, note:"炎・水・草・電技1.2倍"},
 "なみのおと": {fx:{onHit:{a:1}}, note:"攻撃を受けるとこうげき+1"},
 "かんそうはだ": {fx:{absorb:{types:["水"], heal:0.25}, weakFire:1.25}, note:"水技を受けると回復、炎技は1.25倍受ける"},
 "ごしょく": {fx:{typePow:{炎:1.5,水:1.5,草:1.5,電:1.5,無:1.5}}, note:"炎・水・草・電・無技1.5倍"},
 "風界": {fx:{statMul:{s:1.2}, onEnter:{self:{spd:1}}}, note:"フロア開始時すばやさ+1"},
 "青銅の避雷針": {fx:{absorb:{types:["電"], heal:0, stat:{c:1}}, resist:{types:["炎"], m:0.75}}, note:"電技を無効化してとくこう+1。炎技0.75倍"},
 "オジリンメモリー": {fx:{fullHpHalf:1}, note:"HP満タンのとき被ダメージ半減"},
 "ゆきかき・改": {fx:{statMul:{s:2}, onEnter:{self:{spd:1}}}, note:"フロア開始時すばやさ+1(倍速)"},
 "音楽ゲーム": {fx:{rhythm:1}, note:"技を使うたびにリズム判定。ランダムで威力+5〜+15(ノーツの代わりに自動判定)"},
 "本気でこまるしてやるー！": {fx:{everyTurn:{every:5, foeDmg:0.1}}, note:"5ターンごとに部屋の敵全員に最大HPの10%ダメージ"},
 "ハァ〜イ": {fx:{everyTurn:{every:3, foeDmg:0.04, heal:0.04}}, note:"3ターンごとに近くの敵に小ダメージを与え、自分は少し回復"},
 "壊滅させてやるー！": {fx:{onEnter:{foeStatus:"stiff"}, statMul:{s:0.9}}, note:"フロア開始時、部屋の敵を硬直させる"},
 "ユッフー！": {fx:{healOnAtk:0.1}, note:"攻撃するたびにHPを10%回復"},
 "ｷﾞｬｯ": {fx:{evaFlat:20}, note:"ときどき空に逃げる(回避率+20%)"},
 "なのです！": {fx:{evaFlat:15, onEnter:{self:{c:1}}}, note:"空に浮いて回避率+15%。フロア開始時とくこう+1"},
 "ロックな攻ゲキ": {fx:{statMul:{a:1.3}}, note:"こうげき1.3倍(ロックな気分)"},
 "共鳴": {fx:{allyBoost:0.25}, note:"パーティの2番目の仲間のこうげき・とくこう・すばやさの一部を自分に加える"},
 "狂い堕ちた者": {fx:{onEnter:{foes:{mot:-1,a:-1}}}, note:"フロア開始時、部屋の敵のモチベーションとこうげきを下げる"},
 "わたしもやるのです！": {fx:{followUp:1}, note:"味方が攻撃した敵が隣にいれば、追撃(通常攻撃)する"},
 "シャドー・ダイブ": {fx:{atkWarpSelf:20}, note:"攻撃後20%で自分が影に潜り、近くの別の場所へワープ"},
 "甘受の泥濘": {fx:{lowHp:{th:0.5, stage:{eva:1}}, onEnter:{foes:{a:-1}}}, note:"フロア開始時に部屋の敵のこうげき-1。HP半分以下で回避+1"},
 "超獣(1.5th)": {fx:{immuneStatus:["frz","burn","sleep","para"], immuneTypes:["氷","電","草","無","炎","水"]}, note:"こおり・やけど・ねむり・まひ無効、氷電草無炎水技無効"},
 "虚空の統率者": {fx:{guardian:{once:0}, catPow:{虚空:1.2}}, note:"味方への攻撃を肩代わりする。虚空技1.2倍"},
 "テレパシー共鳴": {fx:{partner:{name:"ふーろ", statMul:{c:1.5,d:1.5}}}, note:"仲間に「ふーろ」がいる時、とくこう・とくぼう1.5倍"},
 "ドラゴン共鳴": {fx:{partner:{name:"はーろ", statMul:{a:1.5,b:1.5}, crit:0.5}}, note:"仲間に「はーろ」がいる時、こうげき・ぼうぎょ1.5倍、攻撃が50%で急所"},
 "はにょOS": {fx:{lowHp:{th:0.5, stage:{a:1,b:1}}}, note:"HP半分以下で一度だけこうげき・ぼうぎょ+1"},
 "あおい追撃": {fx:{followUp:1}, note:"味方が攻撃した敵が隣にいれば追撃する"},
 "ぴんくの援護": {fx:{followUp:1}, note:"味方が攻撃した敵が隣にいれば追撃する"},
 "二人のヴァンパイア": {fx:{onEnter:{self:{mot:1}}}, note:"フロア開始時モチベーション+1"},
 "レインボーチェリー": {fx:{onEnter:{self:{a:1,c:1}}}, note:"フロア開始時こうげき・とくこう+1"},
 "隊長の統率力": {fx:{onEnter:{allies:{mot:1}}}, note:"フロア開始時、仲間全員のモチベーション+1"},
 "ちびみみずく": {fx:{evaFlat:12}, note:"格上の攻撃をかわしやすい(回避率+12%)"},
 "よふかしクッション": {fx:{onEnter:{shield:{h:80, turns:0}}}, note:"フロア開始時にシールドを張る"},
 "風の便り": {fx:{pierce:1, onEnter:{self:{spd:1}}}, note:"フロア開始時すばやさ+1。攻撃がシールドを貫通"},
 "古代の魂": {fx:{typePow:{古:1.3}}, note:"古タイプの技1.3倍"},
 "はるのおとずれ": {fx:{onEnter:{weather:"sun"}, typePow:{草:1.2,花:1.2}}, note:"フロア開始時に天気を晴れにする。草・花技1.2倍"},
 "こおりのせかい": {fx:{onEnter:{weather:"snow"}}, note:"フロア開始時に天気を雪にする"},
 "夏界": {fx:{onEnter:{weather:"sun"}}, note:"フロア開始時に天気を晴れにする"},
 "アクトオブタイム": {fx:{onEnter:{foeStatus:"stiff"}}, note:"フロア開始時、部屋の敵の時間を止める(硬直)"},
 "スプラッシュトリック": {fx:{pickup:1}, note:"ときどき道具を拾ってくる"},
 "配布の心": {fx:{statMul:{s:1.5}, onEnter:{self:{spd:1}}}, note:"フロア開始時すばやさ+1"},
 "コイボシ": {fx:{pierce:1}, note:"相手の特性による無効を貫通する"},
 "にゃー？": {fx:{onEnter:{selfStatus:"stiff"}, statMul:{a:1.2,c:1.2}}, note:"フロア開始時少し固まる。こうげき・とくこう1.2倍"},
 "真・零峰": {fx:{catPow:{反質:1.5}, statMul:{c:1.3}}, note:"反質技1.5倍、とくこう1.3倍"},
 "オーバーチャージ・キャンディ": {fx:{statMul:{b:1.3,d:1.3}, catPow:{反質:1.5}}, note:"ぼうぎょ・とくぼう1.3倍、反質技1.5倍"},
 "天雷の裁き": {fx:{onEnter:{weather:"storm"}, ignoreStages:1}, note:"フロア開始時に天気を雷雨にする。相手の能力上昇を無視"},
 "加速する電解": {fx:{everyTurn:{every:6, self:{spd:1}}, typePow:{電:1.1}}, note:"6ターンごとにすばやさ+1"},
 "星屑と共に": {fx:{endure:1}, note:"一度だけHP1で耐える"},
 "知らんけど〜！": {fx:{takenMul:0.85}, note:"受けるダメージ0.85倍"},
 "堅牢な情熱": {fx:{konshin:10, typePow:{光:1.3}}, note:"渾身の一撃(急所)率+10%、光技1.3倍"},
 "鍵界": {fx:{onEnter:{self:{mot:1}}}, note:"フロア開始時モチベーション+1"},
 "スーパークリスタル": {fx:{onEnter:{foes:{spd:-1}}}, note:"フロア開始時、部屋の敵を鈍足にする"},
 "守護星": {fx:{guardian:{once:1}, onEnter:{foes:{spd:-1}}}, note:"フロア開始時、部屋の敵を鈍足に。味方への攻撃を一度肩代わり"},
 "明日への希望を抱きながら": {fx:{typePow:{月:1.3}}, note:"月技1.3倍"},
 "たのしみましょ！このなつを！": {fx:{onEnter:{weather:"sun"}, konshin:30}, note:"フロア開始時晴れにする。急所率大幅アップ"},
 "ナイト♢オブ♢ルチノー♢スペシャル": {fx:{onEnter:{self:{c:2,spd:1}}}, note:"フロア開始時とくこう+2、すばやさ+1"},
 "ナイト・オブ・ルチノー": {fx:{typePow:{闇:1.2}, onEnter:{self:{c:1}}, takenMul:0.8}, note:"闇技1.2倍、フロア開始時とくこう+1、被ダメージ0.8倍"},
 "めっちゃかくれんぼ2": {fx:{evaFlat:10}, note:"回避率+10%"},
 "黒界の主": {fx:{statMul:{hp:0.9, a:1.15, c:1.15}}, note:"HP0.9倍、こうげき・とくこう1.15倍"},
 "ワンダーエボリューション": {fx:{statMul:{hp:0.9, b:1.1, d:1.1}}, note:"HP0.9倍、ぼうぎょ・とくぼう1.1倍"},
 "サイコメイカー・改": {fx:{typePow:{超:1.5}}, note:"超技1.5倍"},
 "リミットシールド・改": {fx:{onEnter:{self:{a:1,c:1}}, typePow:{竜:1.5}}, note:"フロア開始時こうげき・とくこう+1、竜技1.5倍"},
 "早く帰りたいのです": {fx:{lowHp:{th:0.95, stage:{spd:1}}}, note:"一度だけ、HPが減ると倍速になる"},
 "かるわざ": {fx:{lowHp:{th:0.5, stage:{spd:1}}}, note:"HP半分以下で一度だけすばやさ+1"},
 "こだいかっせい": {fx:{weatherCond:{w:"sun", statMul:{a:1.3,c:1.3}}}, note:"晴れのとき、こうげき・とくこう1.3倍"},
 "共鳴する音": {fx:{statMul:{a:2}, cantHit:"霊"}, note:"こうげき2倍。ただし霊タイプには攻撃が当たらない"},
 "W23は来ない": {fx:{statMul:{a:1.25,c:1.25}}, note:"こうげき・とくこう1.25倍(短期決戦の置換)"},
 "ここにはえいえんにいられない": {fx:{statMul:{a:1.25,c:1.25,s:1.2}}, note:"こうげき・とくこう1.25倍(短期決戦の置換)"},
 "最高のお菓子作り": {fx:{onEnter:{foeStatus:"burn"}}, note:"フロア開始時、部屋の敵をやけど状態にする"},
 "すーぱーうるとられぼりゅーしょん！": {fx:{afterCat:{cat:"虚空", self:{c:1, mot:1}}}, note:"虚空技を使った後、とくこう・モチベーション+1"},
 "エレメンタルソード": {fx:{extraHits:["炎","水","地","電"]}, note:"攻撃時、炎・水・地・電の追加攻撃(威力10)"},
 "希望の車両": {fx:{roomFixed:100}, note:"攻撃時、部屋の敵全員に追加ダメージ"},
 "ポッポー！": {fx:{roomFixed:200}, note:"攻撃時、部屋の敵全員に大きな追加ダメージ"},
 "霧の力": {fx:{feather:1}, note:"8ターンごとに羽を得る(最大2枚)。攻撃を受けた時、羽を1枚使って無効化"},
 "店の店主": {fx:{pickup:1}, note:"ときどき道具を拾ってくる"},
 "くいしんぼう": {fx:{autoBerry:1}, note:"HP半分以下でバッグのオレンのみを自動で食べる"},
};
function abilText(fx){
  const o = [];
  const st = (s) => Object.entries(s).map(([k,v])=>`${STAT_NAME[k]||k}${v>0?"+":""}${v}`).join("・");
  const sm = {hp:"HP",a:"こうげき",b:"ぼうぎょ",c:"とくこう",d:"とくぼう",s:"すばやさ"};
  if (fx.statMul) o.push(Object.entries(fx.statMul).map(([k,v])=>`${sm[k]}${v}倍`).join("・"));
  if (fx.typePow) o.push(Object.entries(fx.typePow).map(([k,v])=>`${k}技${v}倍`).join("・"));
  if (fx.catPow) o.push(Object.entries(fx.catPow).map(([k,v])=>`${k}技${v}倍`).join("・"));
  if (fx.flatPow) o.push(`攻撃技の威力+${fx.flatPow}`);
  if (fx.stab) o.push(`タイプ一致${fx.stab}倍`);
  if (fx.superMul) o.push(`ばつぐんの時${fx.superMul}倍`);
  if (fx.effPow) o.push(`追加効果のある技${fx.effPow}倍`);
  if (fx.recoilPow) o.push(`反動技の威力アップ`);
  if (fx.vsStatus) o.push(`毒の相手に${fx.vsStatus.m}倍`);
  if (fx.vsLowerLv) o.push(`格下に${fx.vsLowerLv}倍`);
  if (fx.miasma) o.push(`与ダメージの${fx.miasma}倍の瘴気ダメージを追加`);
  if (fx.absorb) o.push(`${fx.absorb.types.join("")}技を受けると無効化${fx.absorb.heal?"して回復":""}${Object.keys(fx.absorb.stat||{}).length?"し"+st(fx.absorb.stat):""}${fx.absorb.power?"し次の技3倍":""}`);
  if (fx.immuneTypes) o.push(`${fx.immuneTypes.join("")}技無効`);
  if (fx.immuneStatus?.length) o.push(`${[...new Set(fx.immuneStatus)].map(s=>STATUS_NAME[s]||s).join("・")}にならない`);
  if (fx.resist) o.push(`${fx.resist.types.join("")}技半減`);
  if (fx.takenMul) o.push(`受けるダメージ${fx.takenMul}倍`);
  if (fx.dealtMul) o.push(`与えるダメージ${fx.dealtMul}倍`);
  if (fx.fullHpHalf) o.push("HP満タン時の被ダメージ半減");
  if (fx.untilActHalf) o.push("フロアで最初に行動するまで被ダメージ半減");
  if (fx.physTaken) o.push(`物理技の被ダメージ${fx.physTaken}倍`);
  if (fx.specTaken) o.push(`特殊技の被ダメージ${fx.specTaken}倍`);
  if (fx.contactTaken) o.push("接触技の被ダメージ半減(炎は2倍)");
  if (fx.superTaken) o.push("ばつぐんの被ダメージがさらに4倍");
  if (fx.sure) o.push("攻撃が必ず命中");
  if (fx.evaFlat) o.push(`回避率+${fx.evaFlat}%`);
  if (fx.accMul) o.push(`命中率${fx.accMul}倍`);
  if (fx.critMul) o.push(`急所率${fx.critMul}倍`);
  if (fx.konshin) o.push(`急所率+${fx.konshin}%`);
  if (fx.firstKonshin) o.push("各フロア最初の攻撃が必ず急所");
  if (fx.noDrop) o.push("能力を下げられない");
  if (fx.endure) o.push("フロアごとに一度だけHP1で耐える");
  if (fx.sturdy) o.push("HP満タンなら一撃で倒れない");
  if (fx.missAgain) o.push("攻撃が外れるともう一度行動");
  if (fx.guardian) o.push(fx.guardian.once ? "隣の味方への強い攻撃をフロアで一度肩代わり" : "隣の味方への攻撃を肩代わり");
  if (fx.stackAtk) o.push("攻撃するたびに攻撃力が少しずつ上がる(フロア内)");
  if (fx.atkSpeed) o.push("攻撃時ときどきすばやさ+1");
  if (fx.healOnAtk) o.push(`攻撃時HPを${Math.round(fx.healOnAtk*100)}%回復`);
  if (fx.drain) o.push(`与ダメージの${Math.round(fx.drain*100)}%回復`);
  if (fx.roomFixed) o.push("攻撃時、部屋の敵全員に追加ダメージ");
  if (fx.extraHits) o.push("攻撃時、追加で属性攻撃");
  if (fx.atkStatus) o.push(`攻撃時${fx.atkStatus.p}%で相手を${STATUS_NAME[fx.atkStatus.st]||({slow:"鈍足"})[fx.atkStatus.st]}に`);
  if (fx.atkWarp) o.push(`攻撃時${fx.atkWarp}%で相手を吹き飛ばす(ワープ)`);
  if (fx.ppDrain) o.push("攻撃した相手の技のPPを減らす");
  if (fx.onKill) o.push("敵を倒すとこうげき+1");
  if (fx.paraBoost) o.push("まひさせる確率2倍");
  if (fx.onHit) o.push(`攻撃を受けると${st(fx.onHit)}`);
  if (fx.onResisted) o.push("いまひとつの技を受けると とくこう・すばやさ+1");
  if (fx.contactReflect) o.push("接触技を跳ね返す");
  if (fx.contactStatus) o.push(`接触した相手を${fx.contactStatus.p}%で${STATUS_NAME[fx.contactStatus.st]||"鈍足"}に`);
  if (fx.defiant) o.push("能力を下げられるとこうげき+2");
  if (fx.copyBuff) o.push("相手の能力上昇を真似する");
  if (fx.marvel) o.push("状態異常のときぼうぎょ1.5倍");
  if (fx.regen) o.push(`毎ターンHPを1/${Math.round(1/fx.regen)}回復`);
  if (fx.cureAllies) o.push("ときどき仲間の状態異常を治す");
  if (fx.everyTurn) { const e = fx.everyTurn; o.push(`${e.every}ターンごとに${e.self?"自分の"+st(e.self):""}${e.foes?"敵の"+st(e.foes):""}${e.foeDmg?"敵にダメージ":""}${e.chance2?"(とくこうが下がることも)":""}`); }
  if (fx.delayed) o.push(`フロア開始から少しすると${fx.delayed.self?st(fx.delayed.self):"急所率アップ"}`);
  if (fx.summon) o.push(`${fx.summon.th>1?"フロア開始時":`HP${Math.round(fx.summon.th*100)}%以下で`}${fx.summon.group||fx.summon.faction}の仲間を呼ぶ(フロアに1回)`);
  if (fx.lowHp) o.push(`HP${Math.round(fx.lowHp.th*100)}%以下で${fx.lowHp.pow?`${fx.lowHp.types?fx.lowHp.types.join("")+"技":"技"}の威力${fx.lowHp.pow}倍`:""}${fx.lowHp.stage?"一度だけ"+st(fx.lowHp.stage):""}`);
  if (fx.untilHit) o.push(`攻撃を${fx.untilHit.hits}回受けるまで${fx.untilHit.cat==="特殊"?"特殊技":"攻撃"}の威力${fx.untilHit.m}倍`);
  if (fx.hpAbove) o.push(`HP半分以上でとくこう${fx.hpAbove.c}倍`);
  if (fx.revenge) o.push(`${fx.revengeTypes?fx.revengeTypes.join("")+"技を":"攻撃を"}受けた直後の技の威力${fx.revenge}倍`);
  if (fx.onEnter){ const e = fx.onEnter, p = [];
    if (e.self) p.push("自分の"+st(e.self)); if (e.allies) p.push("仲間の"+st(e.allies)); if (e.foes) p.push("部屋の敵の"+st(e.foes));
    if (e.shield) p.push("シールドを張る"); if (e.weather) p.push(`天気を${WEATHER_NAME[e.weather]}に`);
    if (e.foeStatus) p.push(`部屋の敵を${STATUS_NAME[e.foeStatus]}に`); if (e.foeStatus1) p.push(`近くの敵1体を${STATUS_NAME[e.foeStatus1]}に`);
    if (e.foeDmg) p.push("部屋の敵にダメージ"); if (e.selfStatus) p.push("少し固まる");
    if (p.length) o.push("フロア開始時: "+p.join("、")); }
  if (fx.weatherCond){ const w = fx.weatherCond; o.push(`${WEATHER_NAME[w.w]}のとき${w.spd?"倍速":""}${w.statMul?Object.entries(w.statMul).map(([k,v])=>`${sm[k]}${v}倍`).join("・"):""}${w.eva?"敵の命中率0.8倍":""}${w.regen?"HP回復":""}${w.cure?"状態異常回復":""}`); }
  if (fx.weatherCtrl) o.push("フロア開始時、自分に有利な天気にする");
  if (fx.noImmune) o.push("タイプ相性で無効にされない");
  if (fx.ignoreStages) o.push("相手の能力変化を無視");
  if (fx.pierce) o.push("相手の無効化特性を貫通");
  if (fx.skin) o.push(`無タイプ技が${fx.skin.to}タイプ・${fx.skin.m}倍に`);
  if (fx.prankster) o.push("変化技が必ず当たる");
  if (fx.pickup) o.push("ときどき道具を拾ってくる");
  if (fx.feather) o.push("羽で攻撃を無効化");
  if (fx.regenMul) o.push("自然回復が速い");
  if (fx.autoBerry) o.push("HP半分以下でオレンのみを自動で食べる");
  if (fx.stageBoost) o.push("能力変化の効果が大きい");
  if (fx.stageCap) o.push("能力変化の上限が8段階");
  if (fx.rhythm) o.push("技の威力にリズムボーナス");
  if (fx.allyBoost) o.push("仲間の力を一部借りる");
  if (fx.followUp) o.push("仲間の攻撃に追撃");
  if (fx.atkWarpSelf) o.push("攻撃後ときどき自分がワープ");
  if (fx.cantHit) o.push(`${fx.cantHit}タイプに攻撃が当たらない`);
  if (fx.addType) o.push(`${fx.addType}タイプを追加`);
  if (fx.afterCat) o.push(`${fx.afterCat.cat}技の後に${st(fx.afterCat.self)}`);
  return o.join("。");
}
const ABIL_CACHE = {};
function abilOf(cid, slot){
  const k = cid+":"+slot;
  if (k in ABIL_CACHE) return ABIL_CACHE[k];
  const c = CHARS[cid]; const raw = c.ab && c.ab[slot];
  return ABIL_CACHE[k] = raw ? parseAbility(raw) : null;
}
function abilSlots(cid){ return [0,1,2].filter(i => CHARS[cid].ab && CHARS[cid].ab[i]); }
function dreamUnlocked(cid){ return !!(SAVE && SAVE.dream && SAVE.dream[cid]); }
// ユニットの特性fx(なければ空)
const NOFX = {};
function afx(u){ return u.abil ? (abilOf(u.cid, u.abil.slot)?.fx || NOFX) : NOFX; }
// 専用技「X」が使用可能 → 習得表に入れる(Lv12)
function abilityMoves(cid){
  const out = [];
  for (const raw of (CHARS[cid].ab||[])){ const m = raw && raw.match(/専用技「(.+?)」が使用可能/); if (m && !out.includes(m[1])) out.push(m[1]); }
  return out;
}
