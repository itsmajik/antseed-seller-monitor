import test from 'node:test';
import assert from 'node:assert/strict';
import metrics from './metrics.js';
import {transition} from './watch.mjs';
const {listing,address,compare,mergeLogs}=metrics;
const seller='0x'+'a'.repeat(40);
const now=Date.now();
const market={status:'live',updatedAt:now,totals:{activeOfferings:1},offerings:[{sellerAddress:seller,service:'test'}]};
test('observations must be recent and negatives must be complete',()=>{
  assert.equal(address(seller.slice(2)),seller);
  assert.equal(address('no address'),'');
  assert.equal(listing(market,seller,now).state,'Listed');
  assert.equal(listing(market,seller,now+3600000).state,'Unknown');
  const absent='0x'+'b'.repeat(40);
  assert.equal(listing(market,absent,now).state,'Not listed');
  assert.equal(listing({...market,offerings:[]},absent,now).state,'Unknown');
  assert.equal(listing({...market,totals:{activeOfferings:5001}},absent,now).state,'Unknown');
});
test('noise, repeated polls and recovery',()=>{
  const initial={poll:0,misses:0,down:false};
  const first=transition(initial,{poll:1,state:'Not listed'});
  assert.equal(first.down,false);
  assert.equal(transition(first,{poll:1,state:'Not listed'}),first);
  assert.equal(transition(first,{poll:2,state:'Unknown'}),first);
  const second=transition(first,{poll:3,state:'Not listed'});
  assert.equal(second.down,true);
  assert.equal(transition(second,{poll:4,state:'Listed'}).down,false);
});
test('one contribution per competing seller and no free rates',()=>{
  const offers=[['a',9],['b',1],['b',3],['c',4],['d',0]].map(([key,price])=>({
    sellerAddress:'0x'+key.repeat(40),service:'test',inputUsdPerMillion:price
  }));
  const [p]=compare([offers[0]],offers);
  assert.equal(p.peers,3);
  assert.deepEqual(p.benchmarks,[3,null,null]);
});
test('parse duplicate pages, discard extra fields and recognize failures',()=>{
  const page={entries:[{id:'one',at:now,statusCode:503,buyer:'private',error:'private'},
    {id:'two',at:now/1000,statusCode:200},{invalid:true}],next:'cursor'};
  const r=mergeLogs([page,page]);
  assert.equal(r.requests.length,2);
  assert.equal(r.requests.filter(entry=>entry.failed).length,1);
  assert.ok(!JSON.stringify(r).includes('private'));
  assert.throws(()=>mergeLogs([{unknown:true}]));
});
