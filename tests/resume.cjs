const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(__dirname+"/../js/save.js","utf8"),ctx);
const leader = {uid:"a",side:"party",hp:10}, ally = {...leader,uid:"b"};
const load = units => {
  ctx.localStorage = {getItem:()=>JSON.stringify({party:[leader,ally],units})};
  return ctx.loadRun();
};
const run = load([ally,{...leader,hp:3}]);
assert.equal(run.party[0],run.units[1]);
assert.equal(run.party[1],run.units[0]);
assert.equal(run.party[0].hp,3);
assert.equal(load([leader]).party.length,1);
for(const units of [[],[ally],[{...leader,hp:0}]]){
  const ended = load(units);
  assert.equal(ended.over,"faint");
  assert.equal(ended.party[0].hp,0);
}
