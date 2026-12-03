// 『空の探検隊』の Line / Cross / Ring と『風来のシレン』の二分割。
const FLOOR_NAMES = {line:"横一列", cross:"十字型", ring:"環状通路", split:"二分割"};
function carveLayout(kind, rooms, set){
  const room = (x,y,w,h)=>rooms.push({id:rooms.length,x:x-Math.floor(w/2),y:y-Math.floor(h/2),w,h});
  const horizontal = (y,left,right)=>{ for(let x=left;x<=right;x++) set(x,y,T_FLOOR); };
  const vertical = (x,top,bottom)=>{ for(let y=top;y<=bottom;y++) set(x,y,T_FLOOR); };
  if(kind==="ring"){
    for(const y of [11,23]){
      horizontal(y,13,39);
      const edge=y===11?5:29;
      for(const x of [13,26,39]){
        room(x,edge,6+rnd(4),5);
        vertical(x,Math.min(y,edge),Math.max(y,edge));
      }
    }
    for(const x of [13,39]) vertical(x,11,23);
    room(6,17,7,7); room(46,17,7,7);
    horizontal(17,6,13); horizontal(17,39,46);
    return;
  }
  horizontal(17,7,45);
  if(kind==="line"){
    for(const x of [7,16,26,36,45]) room(x,17,5+rnd(3),6+rnd(5));
  }else if(kind==="cross"){
    vertical(26,6,28);
    for(const [x,y] of [[7,17],[26,17],[45,17],[26,6],[26,28]]) room(x,y,8+rnd(3),6+rnd(3));
  }else{
    room(13,17,20,22); room(39,17,20,22);
  }
}

const SITES = {
  shop:{name:"店",color:"#ffc458"},
  bazaar:{name:"ひみつのバザー",color:"#d8a1ff"},
  wonder:{name:"ふしぎなゆか",color:"#65ffe5"}
};
const siteAt = (x,y)=>RUN.map.sites?.find(site=>site.x===x && site.y===y);
function emptyRoomTiles(){
  const {map,units,items,traps,stairs}=RUN;
  const used=new Set([...units,...items,...traps,stairs,...(map.sites||[])].map(p=>p.y*map.W+p.x));
  const tiles=[];
  map.t.forEach((tile,i)=>{
    if(tile===T_FLOOR && map.room[i]>=0 && !used.has(i))
      tiles.push({x:i%map.W,y:Math.floor(i/map.W)});
  });
  return tiles;
}
function placeSites(){
  const R=RUN, sites=R.map.sites=[];
  const tiles=emptyRoomTiles().filter(p=>roomAt(p.x,p.y)!==R.mh);
  function place(kind,extra={}){
    if(!tiles.length) return;
    const pos=tiles.splice(rnd(tiles.length),1)[0];
    sites.push({...pos,kind,...extra});
  }
  if(R.floor===2 && !tiles.length){
    const {x,y}=R.party[0];
    tiles.push({x,y});
    log("足元に店がある！","good");
  }
  if(R.floor===2 || chance(24)){
    const pool=SHOP_ITEMS.filter(id=>!ITEMS[id].stack && id!=="apple");
    const stock=["apple"];
    while(stock.length<6) stock.push(pool.splice(rnd(pool.length),1)[0]);
    place("shop",{stock});
  }
  if(chance(28)) place("bazaar",{hidden:true});
  for(let i=rnd(4);i>0;i--) place("wonder");
}
function stepOnSite(site){
  if(site.kind==="wonder"){
    const stats=RUN.party[0].stg;
    for(const key of Object.keys(stats)) stats[key]=0;
    log("ふしぎなゆかで能力の変化が元に戻った！","buff");
    return;
  }
  if(site.hidden){
    site.hidden=false;
    log("隠し階段を見つけた！","good");
  }
  UIH.ask({type:"site",site});
}

Object.assign(TRAPS,{
  arrow:{name:"木の矢の罠",color:"#bd8457"},
  poisonArrow:{name:"毒矢の罠",color:"#9164bb"},
  rockfall:{name:"落石の罠",color:"#957565"},
  boulder:{name:"大落石の罠",color:"#704e57"},
  multiply:{name:"罠増えの罠",color:"#be5266"},
  mud:{name:"どろのワナ",color:"#92633e"},
  trip:{name:"ころばせのワナ",color:"#c0a455"},
  gust:{name:"とっぷうのワナ",color:"#55b9be"},
  appleTrap:{name:"リンゴのワナ",color:"#dc5168"},
  monsterTrap:{name:"ポケモンのワナ",color:"#ac527d"}
});
function eventTrap(tr){
  const R=RUN,L=R.party[0];
  switch(tr.k){
    case "arrow": case "poisonArrow": case "rockfall": case "boulder":{
      const fraction={arrow:.1,poisonArrow:.1,rockfall:.22,boulder:.4}[tr.k];
      const damage=Math.ceil(L.maxhp*fraction*(R.diff===1 ? .5 : 1));
      log("罠から"+damage+"ダメージ！","hurt");
      hpChange(L,-damage);
      if(tr.k==="poisonArrow" && L.hp>0) setStage(L,"a",-1);
      break;
    }
    case "multiply":{
      const tiles=emptyRoomTiles(), keys=Object.keys(TRAPS).filter(k=>k!=="multiply");
      for(let i=0;i<5 && tiles.length;i++){
        const pos=tiles.splice(rnd(tiles.length),1)[0];
        R.traps.push({...pos,k:pick(keys),vis:DIFFS[R.diff].trapsVisible});
      }
      R.traps.splice(R.traps.indexOf(tr),1);
      log("フロアに罠が増えた！","warn");
      break;
    }
    case "mud": setStage(L,pick(["a","b","c","d"]),-2); break;
    case "trip":{
      const tiles=emptyRoomTiles().filter(p=>Math.max(Math.abs(p.x-L.x),Math.abs(p.y-L.y))<=1);
      if(!tiles.length || !R.bag.length) break;
      const item=R.bag.splice(rnd(R.bag.length),1)[0];
      R.items.push({...item,...pick(tiles)});
      log(itemLabel(item)+"を落とした！","warn");
      break;
    }
    case "gust":{
      const [dx,dy]=pick(DIRS);
      for(let i=0;i<10 && canStep(L,dx,dy) && !unitAt(L.x+dx,L.y+dy);i++){
        L.x+=dx; L.y+=dy;
      }
      updateSeen(); checkBoss();
      break;
    }
    case "appleTrap":{
      if(!R.bag.length) break;
      const i=rnd(R.bag.length);
      log(itemLabel(R.bag[i])+"がおおきなリンゴに変わった！","warn");
      R.bag[i]={id:"bigapple"};
      break;
    }
    case "monsterTrap":{
      const room=roomAt(L.x,L.y);
      for(const item of [...R.items]){
        if(room<0 || roomAt(item.x,item.y)!==room || unitAt(item.x,item.y)) continue;
        R.items.splice(R.items.indexOf(item),1);
        spawnEnemy(item.x,item.y);
        log("道具が敵に変わった！","warn");
      }
      break;
    }
  }
}

// 同じドット絵を2D、3D、取引画面で共有。
const siteArt = {};
function siteImage(kind){
  if(siteArt[kind]) return siteArt[kind];
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=48;
  const g=canvas.getContext("2d");
  const box=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
  const ink="#18233c", gold="#ffca62", cream="#fff1bb";
  box(2,2,44,44,ink); box(4,4,40,40,SITES[kind].color); box(6,6,36,36,ink);
  if(kind==="shop"){
    box(9,18,3,20,gold); box(36,18,3,20,gold);
    for(let i=0;i<7;i++){
      const x=3+i*6;
      box(x,9,6,11,i%2?cream:"#e45147");
      box(x+1,20,4,3,i%2?"#e5b572":"#ab354d");
    }
    box(8,33,32,6,"#98502c"); box(8,32,32,2,cream);
    box(18,23,12,9,gold); box(21,26,2,3,ink); box(26,26,2,3,ink);
  }else if(kind==="bazaar"){
    for(let i=0;i<4;i++) box(10+i*3,35-i*5,28-i*6,3,"#d8a1ff");
    box(23,8,2,11,gold); box(19,12,10,3,cream);
  }else{
    for(let i=-15;i<=15;i++){
      const w=Math.ceil(120/(Math.abs(i)+8))-4;
      box(24-w,24+i,2*w,1,Math.abs(i)<4?cream:"#65ffe5");
    }
  }
  return siteArt[kind]=canvas;
}

function openSite(site,selling=false){
  const R=RUN,L=R.party[0];
  if(R.over || siteAt(L.x,L.y)!==site) return;
  const shop=site.kind==="shop", capacity=DIFFS[R.diff].bag;
  modal(`<div class="trade"><header><img alt="" src="${siteImage(site.kind).toDataURL()}">
    <div><b>${SITES[site.kind].name}</b><small>${R.floor}F ・ バッグ ${R.bag.length}/${capacity}</small></div>
    <strong>${R.gold} G</strong></header>
    ${shop?'<nav><button id="buy-tab">買う</button><button id="sell-tab">売る</button></nav>':""}
    <div class="offers"></div><button id="leave-site">冒険に戻る</button></div>`);
  $("#leave-site").onclick=()=>{closeModal();refresh();};
  const offers=$(".offers");
  function offer(name,desc,icon,price,needsSpace,act){
    const btn=document.createElement("button");
    const full=needsSpace && R.bag.length>=capacity;
    btn.disabled=full || (!selling && R.gold<price);
    btn.innerHTML=icon+`<span>${esc(name)}<small>${esc(desc)}</small></span><b>${full?"満杯":price+" G"}</b>`;
    btn.onclick=()=>{
      if(!btn.isConnected || btn.disabled) return;
      if(!confirm(name+"を"+price+"Gで"+(selling?"売ります":shop?"買います":"利用します")+"か？")) return;
      R.gold+=selling?price:-price;
      act();
      after();
      if(!R.over) openSite(site,selling);
    };
    offers.append(btn);
  }
  if(shop){
    $(selling?"#sell-tab":"#buy-tab").classList.add("primary");
    $("#buy-tab").onclick=()=>openSite(site);
    $("#sell-tab").onclick=()=>openSite(site,true);
    const list=selling?R.bag:site.stock.map(id=>({id}));
    if(!list.length) offers.textContent=selling?"バッグは空です。":"売り切れです。";
    list.forEach((item,i)=>{
      const id=item.id, data=ITEMS[id], price=selling?Math.floor(data.price*(item.n||1)/2):data.price;
      const name=itemLabel(item);
      offer(name,isIdentified(id)?data.desc:"未識別",ItemArt.img(id,false,"iicon big"),price,!selling,()=>{
        if(selling) R.bag.splice(i,1);
        else {site.stock.splice(i,1);R.bag.push(item);}
        log(name+(selling?"を売った。":"を買った。"),"good");
      });
    });
  }else{
    offer("回復","全員のHP・状態異常と満腹度を回復","♥",100,false,()=>{
      for(const u of R.party){u.hp=u.maxhp;u.status={};}
      R.belly=R.bellyMax;
      log("みんな元気になった！","good");
    });
    offer("福袋","中身は開けてのお楽しみ","◆",100,true,()=>{
      const id=chance(50)?"orange":pick(SHOP_ITEMS.filter(id=>id!=="orange" && !ITEMS[id].stack));
      R.bag.push({id}); log("福袋から"+itemName(id)+"が出た！","good");toast(itemName(id)+"を入手");
    });
    offer("脱出","道具と所持金を持ち帰り、冒険を終了","↗",100,false,()=>{R.over="escape";});
  }
}
