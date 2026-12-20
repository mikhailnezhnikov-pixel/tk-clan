const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const s=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
function fn(name){
 const i=s.indexOf('function '+name+'(');assert(i>=0,name);
 const start=s.indexOf('){',i)+1;let braces=1;
 for(let j=start+1;j<s.length;j++){
  if(s[j]==='{')braces++;
  if(s[j]==='}'&&--braces===0)return s.slice(i,j+1);
 }
}
const c=vm.createContext({GROWTH_HAMSTER_BUDGET_ID:'cur_nut',GROWTH_ACTION_SAFETY:5000,growthStaticHamsters:()=>[],growthCopyLotId:()=> 'A',either:s=>s,locale:()=> 'ru-RU',paymentLabel:s=>s});
vm.runInContext('shopKnownCount growthLiveMaximum growthHamsterMaxLevel growthAccountHamsterMaxLevel growthLevelAction growthHamsterLevelCostSafe growthHamsterCostSafe growthCanAfford growthBudgetAllows growthNutCost growthSafeCost growthCombinedCost growthMultiplyCost growthResource costParts growthHamsterById growthArray growthContainers growthStaticHamsterMeta growthCostText gladRoster gladPrice gladAffordable gladDebit gladRemaining gladRarity gladBest gladPlan dailyListPlan'.split(' ').map(fn).join('\n'),c);
const price=(quantity,id='cur_nut')=>({currencies:[{id,quantity}]});
const one={diff:80,costs:price(10)},ten={level_multiple:10,targetLevel:170,diff:900,costs:price(100)};
const row={hamster_id:'g',level:160,quantity:0,class_id:'gladiator_p3',nextLevelUp:one,levelUpOptions:[ten]};
const state={currencies:[...price(1000).currencies,...price(40,'cur_cap').currencies],items:[],shop_lot_limits:[],playerHamsters:[row]};
const max=(x)=>c.growthLiveMaximum({...row,...x});
assert.equal(max({availableMaxLvl:'180'}),180);
assert.equal(max({maxLevelUp:{targetLevel:194}}),194);
assert.equal(max({levelUpOptions:[{to_max:true,targetLevel:190}]}),190);
assert.equal(max({availableMaxLvl:120}),null);
assert.equal(c.growthAccountHamsterMaxLevel(state),'—');
const action=r=>c.growthLevelAction(r,state,{limit:1000,spent:0});
assert.equal(action(row).target,170);
assert.equal(action({...row,availableMaxLvl:164}).target,161);
assert.equal(action({...row,availableMaxLvl:160}),null);
assert.equal(action({...row,nextLevelUp:null}),null);
const budget={cur_nut:100,cur_cap:40};
assert.equal(c.gladBest(['g'],state,budget).step,10);
assert.equal(c.gladBest(['g'],state,{...budget,cur_nut:10}).step,1);
assert.equal(c.gladBest(['g'],state,{...budget,cur_nut:9}),null);
for(const id of ['cur_prem','cur_hard','cur_gold','cur_winter'])assert(!c.gladPrice(price(1,id),true));
assert(!c.gladPrice({currencies:[{id:'cur_nut',quantity:-1}]}));
assert(!c.gladPrice({...price(1),clan_currency_cost:[{id:'cur_prem',quantity:1}]}));
assert.equal(c.gladRoster({playerHamsters:[row,{...row,hamster_id:'g2',is_general:true},{...row,hamster_id:'g3',faction_id:'lap'},{...row,hamster_id:'g4',class_id:'idol'}]},new Set()).join(), 'g');
assert.equal(c.gladRoster(state,new Set(['g'])).length,0);
row.nextUpgrade={shardsQuantity:2,costs:price(2,'cur_cap')};
const lot={id:'A',cost:price(2,'cur_cap'),limit:[{type:'PLAYER',limit:2}],lot_view:{type:'hamsters_collection'}};
const shop={shop_lots:[lot]},plan=(caps=100,buy=true)=>c.gladPlan(['g'],state,shop,{gladBuy:buy,gladNuts:10,gladCaps:caps});
assert.equal(plan().rarity.length,1);assert.equal(plan(10).rarity.length,0);assert.equal(plan(100,false).rarity.length,0);
state.shop_lot_limits.push({shop_lot_id:'A',number_of_purchase:1});
assert.equal(plan().rarity.length,0);
c.dailyMaxQuantity=(r,chosen)=>Math.min(r.row.remaining,5-chosen.reduce((n,x)=>n+x.count,0));c.dailyPlanProblems=()=>[];
const lots=[{id:'a',count:'max'},{id:'b',count:3},{id:'c',count:1},{id:'d',count:12},{id:'missing',count:1}];
const result=c.dailyListPlan(lots,lots.slice(0,4).map(({id})=>({id,label:id,available:true,row:{remaining:7},kind:'purchase'})),new Set(['c']));
assert.equal(result.chosen.map(x=>x.id+x.count).join(),'b3,a2');assert.equal(result.skipped.length,3);
console.log('PASS MAX, unknowns, caps, budget, price guards, +1/+10, roster, copy limits, fixed before MAX, hidden and missing lots')
