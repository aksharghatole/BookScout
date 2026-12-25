'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createSearchSession}=require('./search-session.js');

function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}

test('partial provider failure preserves successful results and reports each source',async()=>{
 const updates=[];
 const session=createSearchSession([{name:'Catalog A'},{name:'Catalog B'}],{
  active:()=>true,
  load:async source=>{if(source.name==='Catalog A')return [{title:'Known book'}];throw Object.assign(new Error('unavailable'),{status:503});},
  onUpdate:(states,books,index)=>updates.push({states,books,index})
 });
 const results=await session.start();
 assert.deepEqual(results,[true,false]);
 const last=updates.at(-1);
 assert.deepEqual(last.books,[{title:'Known book'}]);
 assert.deepEqual(last.states.map(s=>[s.name,s.status,s.count]),[['Catalog A','done',1],['Catalog B','failed',0]]);
 assert.match(last.states[1].error,/server error/i);
});

test('retry reruns only a failed provider and keeps successful results',async()=>{
 let firstCalls=0,secondCalls=0;
 const updates=[];
 const session=createSearchSession([{name:'A'},{name:'B'}],{
  active:()=>true,
  load:async source=>{
   if(source.name==='A'){firstCalls++;return [{title:'A result'}];}
   secondCalls++;if(secondCalls===1)throw new Error('HTTP 503');return [{title:'B result'}];
  },
  onUpdate:(states,books,index)=>updates.push({states,books,index})
 });
 await session.start();
 assert.equal(await session.retry(1),true);
 assert.equal(firstCalls,1);
 assert.equal(secondCalls,2);
 assert.deepEqual(updates.at(-1).books,[{title:'A result'},{title:'B result'}]);
 assert.deepEqual(updates.at(-1).states.map(s=>s.status),['done','done']);
 assert.equal(await session.retry(0),false,'successful providers are not retryable');
});

test('a superseded failed request cannot publish stale provider state',async()=>{
 const pending=deferred();let current=true;const updates=[];
 const session=createSearchSession([{name:'Slow'}],{
  active:()=>current,
  load:()=>pending.promise,
  onUpdate:(states,books,index)=>updates.push({states,books,index})
 });
 const started=session.start();
 current=false;
 pending.reject(Object.assign(new Error('HTTP 429'),{status:429}));
 assert.deepEqual(await started,[false]);
 assert.equal(updates.length,1,'only the initial pending state is published');
 assert.equal(updates[0].states[0].status,'pending');
});

test('starting a search twice does not duplicate provider requests',async()=>{
 let calls=0;
 const session=createSearchSession([{name:'A'}],{
  active:()=>true,
  load:async()=>{calls++;return [];},
  onUpdate:()=>{}
 });
 const first=session.start(),second=session.start();
 assert.deepEqual(await second,[]);
 assert.deepEqual(await first,[true]);
 assert.equal(calls,1);
});

async function classifiedError(error){
 let report;
 const session=createSearchSession([{name:'Provider'}],{
  active:()=>true,
  load:async()=>{throw error;},
  onUpdate:states=>{report=states[0];}
 });
 await session.start();
 return report.error;
}
test('invalid top-level status falls back to a valid nested HTTP status',async()=>{
 const error=Object.assign(new Error('request failed'),{status:'unknown',response:{status:503}});
 assert.match(await classifiedError(error),/server error/i);
});
test('statusCode and nested rate-limit status remain actionable fallbacks',async()=>{
 assert.match(await classifiedError({message:'failed',statusCode:408}),/timed out/i);
 assert.match(await classifiedError({message:'failed',status:'invalid',response:{status:429}}),/rate limited/i);
});

test('HTTP authorization and query failures give actionable provider guidance',async()=>{
 const cases=[
  [401,/requires authentication/i],
  [403,/denied browser access/i],
  [404,/endpoint was not found/i],
  [400,/try a title, author or exact ISBN/i]
 ];
 for(const [status,expected] of cases){
  assert.match(await classifiedError(Object.assign(new Error('request failed'),{status})),expected);
 }
});
