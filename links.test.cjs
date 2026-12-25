'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {checkLink,checkBatch}=require('./links.js');

test('link checks settle promptly when the caller cancels a fetcher that ignores AbortSignal',async()=>{
 const controller=new AbortController();let requestSignal;
 const pending=new Promise(()=>{});
 const checked=checkLink('https://books.google.com/books?id=123',(_url,options)=>{requestSignal=options.signal;return pending;},controller.signal);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(requestSignal.aborted,false);
 controller.abort();
 assert.equal(await checked,'unverified');
 assert.equal(requestSignal.aborted,true);
});

test('batch cancellation releases workers and does not publish or start more URLs',async()=>{
 const controller=new AbortController(),started=[],updates=[];
 const links=Array.from({length:8},(_,i)=>({url:'https://books.google.com/books?id='+i}));
 const batch=checkBatch(links,{
  signal:controller.signal,
  fetcher:(url)=>{started.push(url);return new Promise(()=>{});},
  onUpdate:(url,status)=>updates.push({url,status})
 });
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(started.length,3,'only the configured concurrency is in flight');
 controller.abort();
 await batch;
 assert.equal(started.length,3,'cancelled workers must not consume remaining URLs');
 assert.deepEqual(updates,[],'cancelled checks must not publish stale results');
});

const {classifyResponse,approvedUrl}=require('./links.js');

test('link response classification stays conservative for access-control and transient failures',()=>{
 assert.equal(classifyResponse({type:'basic',status:200,redirected:false}),'responded');
 assert.equal(classifyResponse({type:'basic',status:204,redirected:false}),'responded');
 assert.equal(classifyResponse({type:'basic',status:404,redirected:false}),'not found');
 assert.equal(classifyResponse({type:'basic',status:410,redirected:false}),'not found');
 for(const status of [0,301,302,401,403,429,500,503]){
  assert.equal(classifyResponse({type:'basic',status,redirected:false}),'unverified',String(status));
 }
});

test('opaque, redirected and malformed responses never become positive link checks',()=>{
 assert.equal(classifyResponse({type:'opaque',status:0,redirected:false}),'unverified');
 assert.equal(classifyResponse({type:'opaqueredirect',status:0,redirected:false}),'unverified');
 assert.equal(classifyResponse({type:'basic',status:200,redirected:true}),'unverified');
 assert.equal(classifyResponse(null),'unverified');
});

test('link checker allowlist rejects non-HTTPS, credentialed and unapproved hosts',()=>{
 assert.equal(approvedUrl('http://books.google.com/books?id=1'),'');
 assert.equal(approvedUrl('https://user:pass@books.google.com/books?id=1'),'');
 assert.equal(approvedUrl('https://books.google.com:8443/books?id=1'),'');
 assert.equal(approvedUrl('https://example.com/book'),'');
 assert.equal(approvedUrl('https://books.google.com/books?id=1'),'https://books.google.com/books?id=1');
});
