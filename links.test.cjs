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
