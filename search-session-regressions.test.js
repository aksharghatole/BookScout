'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createSearchSession}=require('./search-session.js');

test('a failed provider does not discard successful results from another provider',async()=>{
 const updates=[];
 const book={title:'Pride and Prejudice',source:'Catalog A'};
 const session=createSearchSession([{name:'Catalog A'},{name:'Catalog B'}],{
  active:()=>true,
  load:async source=>{
   if(source.name==='Catalog A')return [book];
   throw Object.assign(new Error('HTTP 503 unavailable'),{});
  },
  onUpdate:(statuses,books)=>updates.push({statuses,books})
 });
 await session.start();
 const final=updates.at(-1);
 assert.deepEqual(final.books,[book]);
 assert.deepEqual(final.statuses.map(s=>s.status),['done','failed']);
 assert.equal(final.statuses[1].count,0);
 assert.match(final.statuses[1].error,/server error/i);
});

test('results arriving after a search becomes inactive are not published',async()=>{
 let active=true,resolveLoad;
 const updates=[];
 const pending=new Promise(resolve=>{resolveLoad=resolve});
 const session=createSearchSession([{name:'Slow catalog'}],{
  active:()=>active,
  load:()=>pending,
  onUpdate:(statuses,books)=>updates.push({statuses,books})
 });
 const started=session.start();
 assert.equal(updates.length,1);
 active=false;
 resolveLoad([{title:'Late result'}]);
 await started;
 assert.equal(updates.length,1);
 assert.deepEqual(updates[0].books,[]);
});
