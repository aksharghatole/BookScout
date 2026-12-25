const test=require('node:test'),assert=require('node:assert/strict'),{createSearchSession}=require('../search-session.js'),fs=require('node:fs');
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
test('fast results publish while slower providers remain pending',async()=>{const slow=deferred(),fast=deferred(),updates=[];const session=createSearchSession([{name:'Slow',p:slow.promise},{name:'Fast',p:fast.promise}],{active:()=>true,load:s=>s.p,onUpdate:(reports,books)=>updates.push({reports,books})});const done=session.start();fast.resolve([{title:'Fast book'}]);await fast.promise;await Promise.resolve();assert.equal(updates.at(-1).reports[0].status,'pending');assert.deepEqual(updates.at(-1).books,[{title:'Fast book'}]);slow.resolve([]);await done;assert.equal(updates.at(-1).reports[0].status,'done');});
test('retry only the failed source, retaining successful results',async()=>{let attempts=0,updates=[];const session=createSearchSession([{name:'Good'},{name:'Fail'}],{active:()=>true,load:async s=>{if(s.name==='Fail'&&++attempts===1)throw Error('down');return [s.name]},onUpdate:(reports,books)=>updates.push({reports,books})});await session.start();assert.equal(updates.at(-1).reports[1].status,'failed');assert.equal(await session.retry(0),false);await session.retry(1);assert.deepEqual(updates.at(-1).books,['Good','Fail']);assert.equal(attempts,2);});
test('superseded search ignores late completions and retry',async()=>{let active=true,updates=0;const d=deferred();const s=createSearchSession([{name:'A'}],{active:()=>active,load:()=>d.promise,onUpdate:()=>updates++});const done=s.start();active=false;d.resolve(['old']);await done;assert.equal(updates,1);assert.equal(await s.retry(0),false);});
test('invalid provider payload is a failure',async()=>{let status;const s=createSearchSession([{name:'A'}],{active:()=>true,load:async()=>null,onUpdate:r=>status=r[0].status});await s.start();assert.equal(status,'failed');});
test('offline shell includes search-session module',()=>assert.ok(fs.readFileSync('sw.js','utf8').includes("'./search-session.js'")));

test('provider failures expose actionable categories without losing source identity',async()=>{const cases=[[Error('HTTP 429'),'Rate limited'],[Error('HTTP 503'),'Provider server error'],[Error('HTTP 404'),'Provider rejected'],[new SyntaxError('bad JSON'),'Invalid response format'],[Object.assign(new Error('aborted'),{name:'AbortError'}),'Request was cancelled'],[new TypeError('Failed to fetch'),'Network or CORS blocked']];for(const [error,expected] of cases){let report;const session=createSearchSession([{name:'Catalog'}],{active:()=>true,load:async()=>{throw error},onUpdate:reports=>{report=reports[0]}});await session.start();assert.equal(report.status,'failed');assert.match(report.error,new RegExp(expected.replace(/[.*+?^${}()|[\\]\\\\]/g,'\\\\$&')));}});
test('retry clears a previous provider diagnostic while the request is pending',async()=>{let attempt=0,updates=[];const session=createSearchSession([{name:'Catalog'}],{active:()=>true,load:async()=>{if(++attempt===1)throw Error('HTTP 429');return []},onUpdate:reports=>updates.push(reports[0])});await session.start();assert.match(updates.at(-1).error,/Rate limited/);const retry=session.retry(0);assert.equal(updates.at(-1).status,'pending');assert.equal(updates.at(-1).error,'');await retry;assert.equal(updates.at(-1).status,'done');});

test('provider timeouts and user cancellations have distinct diagnostics',async()=>{const cases=[[Object.assign(new Error('deadline exceeded'),{name:'TimeoutError'}),'Provider timed out'],[Object.assign(new Error('socket timeout'),{code:'ETIMEDOUT'}),'Provider timed out'],[Object.assign(new Error('cancelled by user'),{name:'AbortError'}),'Request was cancelled']];for(const [error,expected] of cases){let report;const session=createSearchSession([{name:'Catalog'}],{active:()=>true,load:async()=>{throw error},onUpdate:reports=>{report=reports[0]}});await session.start();assert.match(report.error,new RegExp(expected));}});

test('ECONNABORTED is reported as a provider timeout, not cancellation',async()=>{let report;const session=createSearchSession([{name:'Catalog'}],{active:()=>true,load:async()=>{throw Object.assign(new Error('socket hang up'),{code:'ECONNABORTED'});},onUpdate:reports=>{report=reports[0];}});await session.start();assert.equal(report.status,'failed');assert.match(report.error,/Provider timed out/);});
test('HTTP 408 is classified as a provider timeout',async()=>{let report;const session=createSearchSession([{name:'Catalog'}],{active:()=>true,load:async()=>{throw Error('HTTP 408 Request Timeout')},onUpdate:reports=>{report=reports[0]}});await session.start();assert.equal(report.status,'failed');assert.match(report.error,/Provider timed out/);});

test('structured HTTP status values use the same actionable provider diagnostics',async()=>{
 const cases=[
  [Object.assign(new Error('request failed'),{status:429}),'Rate limited'],
  [Object.assign(new Error('request failed'),{statusCode:503}),'Provider server error'],
  [Object.assign(new Error('request failed'),{response:{status:408}}),'Provider timed out'],
  [Object.assign(new Error('request failed'),{status:404}),'Provider rejected the request']
 ];
 for(const [error,expected] of cases){
  let report;
  const session=createSearchSession([{name:'Catalog'}],{active:()=>true,load:async()=>{throw error},onUpdate:reports=>{report=reports[0]}});
  await session.start();
  assert.equal(report.status,'failed');
  assert.match(report.error,new RegExp(expected));
 }
});

test('invalid structured HTTP status does not mask the underlying error category',async()=>{
 let report;
 const error=Object.assign(new TypeError('Failed to fetch'),{status:0});
 const session=createSearchSession([{name:'Catalog'}],{active:()=>true,load:async()=>{throw error},onUpdate:reports=>{report=reports[0]}});
 await session.start();
 assert.match(report.error,/Network or CORS blocked/);
});

test('actual response status takes precedence over stale HTTP text in the error message',async()=>{
 const cases=[
  [Object.assign(new Error('HTTP 404 from a previous request'),{response:{status:503}}),'Provider server error'],
  [Object.assign(new Error('HTTP 503 from a previous request'),{status:429}),'Rate limited'],
  [Object.assign(new Error('HTTP 429 from a previous request'),{statusCode:404}),'Provider rejected the request']
 ];
 for(const [error,expected] of cases){
  let report;
  const session=createSearchSession([{name:'Catalog'}],{active:()=>true,load:async()=>{throw error},onUpdate:reports=>{report=reports[0]}});
  await session.start();
  assert.match(report.error,new RegExp(expected));
 }
});
