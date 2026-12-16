'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(process.argv[2]||require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const timer=vm.runInNewContext(src.slice(src.indexOf('function hkSupportTimer('),src.indexOf('function hkSetupDonation('))+';hkSupportTimer');
const day=86400000,now=1797440000000,at=now-2*day,hash='b'.repeat(64);
const data=new Map(),storage={
 get length(){return data.size},key(i){return [...data.keys()][i]},
 getItem(k){return data.get(k)??null},setItem(k,v){data.set(k,String(v))},removeItem(k){data.delete(k)}
};
const marked='hk.support.marked.v1.',first='hk.support.reminder.v1.',receipt='hk.support.receipt.v1.',verified='hk.support.verified.v2.';
storage.setItem(first+'A',now-5*day);
storage.setItem(marked+'A',at+1);
storage.setItem(marked+'B',at);
storage.setItem(receipt+hash,at);
storage.setItem('opaque.other.setting','unchanged');
assert.equal(timer(storage,'A',now).hidden,false);
assert.equal(storage.getItem(marked+'A'),null);
assert.equal(timer(storage,'A',now).next,now+25*day);
assert.equal(storage.getItem(marked+'B'),String(at));
assert.equal(timer(storage,'B',now).next,at+30*day);
assert.equal(timer(storage,'B',now).hidden,true);
assert.equal(storage.getItem(verified+'B'),at+'.'+hash);
assert.equal(timer(storage,'B',at+30*day-1).hidden,true);
assert.equal(timer(storage,'B',at+30*day).due,true);
assert.equal(timer(storage,'B',at+30*day).hidden,false);
storage.setItem(marked+'B',now-1000);
assert.equal(timer(storage,'B',now).next,at+30*day);
assert.equal(timer(storage,'C',now).hidden,false);
assert.throws(()=>timer(storage,'C',now,true),/Receipt/);
assert.throws(()=>timer(storage,'C',now,hash),/Receipt/);
const fresh='a'.repeat(64);
storage.setItem(receipt+fresh,now);
assert.equal(timer(storage,'C',now,fresh).hidden,true);
assert.equal(timer(storage,'C',now+day).next,now+30*day);
assert.equal(storage.getItem(receipt+hash),String(at));
assert.equal(storage.getItem('opaque.other.setting'),'unchanged');
assert.equal(timer(storage,'',now),null);
console.log('Manual reset, legacy OCR, new receipt, isolation and expiry OK');
