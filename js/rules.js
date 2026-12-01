// 難易度・ダンジョン・道具・ワナの定義
const DIFFS = [
 null,
 {lv:1, dmgIn:0.6, name:"Lv1 はじめて", desc:"ポケダンより甘い初心者向け。倒れても何も失わない。階段の場所が最初から分かる。ワナは見えている。",
  enemyMul:0.7, enemyLv:-2, hunger:0.05, regen:2, trapsVisible:true, trapCount:0.5, mhChance:0, wind:0, ident:false,
  penalty:"none", recruit:1.6, bag:48, maxParty:4, bring:true, dark:0, itemMul:1.4, maze:0, autoMapStairs:true, expMul:1.3, startItems:{orange:3,revive:1,apple:2}},
 {lv:2, dmgIn:0.8, name:"Lv2 ふつう", desc:"ポケダンくらい。倒れると所持金と道具の半分を失う。",
  enemyMul:0.85, enemyLv:0, hunger:0.1, regen:1.3, trapsVisible:false, trapCount:1, mhChance:0.06, wind:1200, ident:false,
  penalty:"half", recruit:1.2, bag:48, maxParty:4, bring:true, dark:0, itemMul:1.15, maze:0.05, expMul:1.1, startItems:{}},
 {lv:3, dmgIn:1, name:"Lv3 標準", desc:"倒れるとバッグの道具と所持金をすべて失う。モンスターハウスあり。",
  enemyMul:1.0, enemyLv:1, hunger:0.1, regen:1, trapsVisible:false, trapCount:1.3, mhChance:0.12, wind:1000, ident:false,
  penalty:"all", recruit:1, bag:40, maxParty:4, bring:true, dark:0.05, itemMul:1, maze:0.1, expMul:1, startItems:{}},
 {lv:4, dmgIn:1.1, name:"Lv4 シレン級", desc:"種と玉は未識別。暗い階・迷路の階あり。持ち帰った仲間以外はクリアまで登録されない。",
  enemyMul:1.15, enemyLv:2, hunger:0.12, regen:0.9, trapsVisible:false, trapCount:1.7, mhChance:0.18, wind:800, ident:true,
  penalty:"all", recruit:0.8, bag:32, maxParty:3, bring:true, dark:0.15, itemMul:0.9, maze:0.15, expMul:1, startItems:{}},
 {lv:5, dmgIn:1.2, name:"Lv5 シレン級+", desc:"Lv4に加え、敵が強く倍速の敵が混ざる。ワナとモンスターハウスがさらに増える。",
  enemyMul:1.3, enemyLv:4, hunger:0.14, regen:0.8, trapsVisible:false, trapCount:2.2, mhChance:0.25, wind:700, ident:true,
  penalty:"all", recruit:0.6, bag:28, maxParty:3, bring:true, dark:0.25, itemMul:0.8, maze:0.2, fastEnemy:0.12, expMul:1, startItems:{}},
 {lv:6, dmgIn:1.35, name:"Lv6 ガチでやばい", desc:"道具持ち込み不可・一人旅・未識別・満腹度が厳しい・敵は凶悪。一度の判断ミスが命取り。",
  enemyMul:1.55, enemyLv:7, hunger:0.18, regen:0.6, trapsVisible:false, trapCount:2.8, mhChance:0.33, wind:600, ident:true,
  penalty:"all", recruit:0.4, bag:24, maxParty:1, bring:false, dark:0.4, itemMul:0.7, maze:0.25, fastEnemy:0.25, expMul:0.9, startItems:{}},
];

const DUNGEONS = [
 {id:"beach", name:"はじまりの浜辺", floors:5, lv:1, step:0.5, types:["水","無"], color:"#e8d9a8", wall:"#7a6a45", req:null},
 {id:"forest", name:"ささやきの森", floors:8, lv:1, step:0.7, types:["草","虫","花","妖"], color:"#9bc48a", wall:"#2f5a2a", req:"beach"},
 {id:"hill", name:"いなずまの丘", floors:10, lv:2, step:0.8, types:["電","飛"], color:"#d9d39a", wall:"#6a6430", req:"forest"},
 {id:"ruins", name:"古代遺跡", floors:12, lv:2, step:0.9, types:["古","岩","地","鋼"], color:"#c4b49a", wall:"#5a4a36", req:"hill"},
 {id:"kitchen", name:"食卓の迷宮", floors:14, lv:3, step:0.9, types:["食","炎","毒"], color:"#e6c3a0", wall:"#7a3e22", req:"ruins"},
 {id:"trench", name:"深淵の海溝", floors:18, lv:3, step:1.0, types:["水","闇","霊","氷"], color:"#6f8fb0", wall:"#1b2a44", req:"kitchen"},
 {id:"sanctum", name:"天空の聖域", floors:20, lv:4, step:1.0, types:["光","月","虹","竜","飛"], color:"#d8e4f4", wall:"#6a7fa8", req:"trench"},
 {id:"void", name:"虚空の塔", floors:25, lv:5, step:1.0, types:["虚","超","賢","反","埃"], color:"#a89cc0", wall:"#2a2040", req:"sanctum"},
 {id:"end", name:"全界の果て", floors:40, lv:5, step:1.1, types:null, color:"#b8b8b8", wall:"#202020", req:"void"},
];

// 道具: cat food/berry/seed/orb/throw/special
const ITEMS = {
 apple:{name:"りんご", cat:"food", icon:"🍎", price:50, desc:"満腹度を50回復する。", w:10},
 bigapple:{name:"大きなりんご", cat:"food", icon:"🍏", price:150, desc:"満腹度を100回復する。", w:3},
 hugeapple:{name:"巨大なりんご", cat:"food", icon:"🍈", price:500, desc:"満腹度を全回復し、最大満腹度を+10する(最大150)。", w:1},
 orange:{name:"オレンのみ", cat:"berry", icon:"🔵", price:40, desc:"HPを最大HPの40%回復する。", w:12},
 sitrus:{name:"オボンのみ", cat:"berry", icon:"🟡", price:200, desc:"HPを全回復する。", w:3},
 lum:{name:"ラムのみ", cat:"berry", icon:"🟢", price:120, desc:"状態異常をすべて治す。", w:4},
 pecha:{name:"モモンのみ", cat:"berry", icon:"🩷", price:40, desc:"どく・もうどく・瘴気を治す。", w:4},
 leppa:{name:"ヒメリのみ", cat:"berry", icon:"🔴", price:150, desc:"すべての技のPPを10回復する。", w:4},
 elixir:{name:"ピーピーマックス", cat:"berry", icon:"🧪", price:400, desc:"すべての技のPPを全回復する。", w:1},
 revive:{name:"ふっかつのタネ", cat:"seed", icon:"🌱", price:600, desc:"倒れた時に自動で使われ、HP全快で復活する。", w:2, autoRevive:true},
 blast:{name:"ばくれつのタネ", cat:"seed", icon:"💥", price:80, desc:"食べると正面の敵に炎の大ダメージ。投げると当たった敵に大ダメージ。", w:5},
 sleepseed:{name:"ねむりのタネ", cat:"seed", icon:"💤", price:60, desc:"食べると眠ってしまう。投げると当たった相手を眠らせる。", w:4},
 warpseed:{name:"ワープのタネ", cat:"seed", icon:"🌀", price:60, desc:"食べると同じ階のどこかへワープ。投げると相手をワープさせる。", w:4},
 quickseed:{name:"かそくのタネ", cat:"seed", icon:"⚡", price:120, desc:"しばらくすばやさが1段階上がる(倍速)。投げると相手を倍速にしてしまう。", w:3},
 slowseed:{name:"どんそくのタネ", cat:"seed", icon:"🐢", price:40, desc:"食べると鈍足になる。投げると相手を鈍足にする。", w:3},
 blindseed:{name:"めつぶしのタネ", cat:"seed", icon:"🕶", price:40, desc:"食べると命中率が大きく下がる。投げると相手の命中率を下げる。", w:3},
 powerseed:{name:"ちからのタネ", cat:"seed", icon:"💪", price:300, desc:"このダンジョンの間、こうげきととくこうが上がる(+2段階相当の永続)。", w:1},
 escape:{name:"あなぬけのたま", cat:"orb", icon:"🔮", price:300, desc:"ダンジョンから脱出する。道具とお金は持ち帰れる(クリア扱いにはならない)。", w:2},
 warporb:{name:"ワープだま", cat:"orb", icon:"🟣", price:80, desc:"自分を同じ階のランダムな場所へワープさせる。", w:3},
 stiffen:{name:"すくみだま", cat:"orb", icon:"🧊", price:200, desc:"部屋の敵全員を数ターン硬直させる。", w:3},
 thunder:{name:"いかずちだま", cat:"orb", icon:"🌩", price:250, desc:"部屋の敵全員に最大HPの30%のダメージ。", w:3},
 sleeporb:{name:"ねむりだま", cat:"orb", icon:"😴", price:180, desc:"部屋の敵全員を眠らせる。", w:3},
 slowerorb:{name:"どんそくだま", cat:"orb", icon:"🐌", price:120, desc:"部屋の敵全員を鈍足にする。", w:3},
 mapper:{name:"せんりがんだま", cat:"orb", icon:"🗺", price:150, desc:"フロアの地形・道具・階段がすべて分かる。", w:3},
 trapsee:{name:"わなみえだま", cat:"orb", icon:"👁", price:80, desc:"フロアのワナがすべて見えるようになる。", w:3},
 healorb:{name:"かいふくだま", cat:"orb", icon:"💚", price:300, desc:"部屋の味方全員のHPを50%回復し、状態異常を治す。", w:2},
 stone:{name:"こいし", cat:"throw", icon:"🪨", price:5, desc:"投げると直線上の敵に小ダメージ。まとめて持てる。", w:6, stack:true, power:10},
 spike:{name:"てつのトゲ", cat:"throw", icon:"📌", price:15, desc:"投げると直線上の敵にダメージ。まとめて持てる。", w:4, stack:true, power:20},
};
const UNIDENT_SEED = ["あかい種","あおい種","きいろの種","みどりの種","しろい種","くろい種","むらさきの種","ちゃいろの種","ももいろの種","はいいろの種"];
const UNIDENT_ORB = ["ルビーの玉","サファイアの玉","トパーズの玉","エメラルドの玉","パールの玉","オニキスの玉","アメジストの玉","ガーネットの玉","オパールの玉","ジェードの玉"];

const TRAPS = {
 poison:{name:"どくのワナ", color:"#a050c0"},
 sleep:{name:"ねむりのワナ", color:"#5070d0"},
 warp:{name:"ワープのワナ", color:"#40b0b0"},
 mine:{name:"地雷", color:"#d04030"},
 hunger:{name:"はらぺこのワナ", color:"#c09030"},
 slow:{name:"どんそくのワナ", color:"#808080"},
 summon:{name:"よびだしのワナ", color:"#e07020"},
 ppdown:{name:"PPへらしのワナ", color:"#d0a0d0"},
 pit:{name:"おとしあな", color:"#403020"},
 spin:{name:"こんらんのワナ", color:"#e0e040"},
};

const SHOP_ITEMS = ["apple","bigapple","orange","sitrus","lum","pecha","leppa","revive","blast","sleepseed","warpseed","quickseed","escape","stiffen","thunder","sleeporb","mapper","trapsee","stone","spike"];

// タイプ相性(ポケダン式に圧縮: ×2→×1.4, ×0.5→×0.7)
function typeMul(atk, defTypes){
  if (!atk) return 1;
  let m = 1;
  for (const t of defTypes){
    const v = (TYPE_CHART[atk]||{})[t];
    if (v===undefined) continue;
    m *= v>=2 ? 1.4 : v===0 ? 0 : v<1 ? 0.7 : v;
  }
  return m;
}
function effLabel(m){
  if (m===0) return {t:"×無効", c:"#888"};
  if (m>=1.9) return {t:"◎◎ばつぐん+", c:"#ff5050"};
  if (m>1) return {t:"◎ばつぐん", c:"#ff8040"};
  if (m<0.6) return {t:"▽▽いまひとつ-", c:"#6080c0"};
  if (m<1) return {t:"▽いまひとつ", c:"#80a0d0"};
  return {t:"○ふつう", c:"#ccc"};
}
const TYPE_COLOR = {無:"#a8a878",炎:"#f08030",水:"#6890f0",電:"#f8d030",草:"#78c850",氷:"#98d8d8",闘:"#c03028",毒:"#a040a0",地:"#e0c068",飛:"#a890f0",
 超:"#f85888",虫:"#a8b820",岩:"#b8a038",霊:"#705898",竜:"#7038f8",悪:"#705848",鋼:"#b8b8d0",妖:"#ee99ac",食:"#e8a060",古:"#a08860",闇:"#403850",
 虚:"#6a5acd",埃:"#b0a090",賢:"#4aa8a0",虹:"#e070e0",花:"#f0a0c0",反:"#50d0f0",光:"#f8e890",月:"#c0c8f0"};
