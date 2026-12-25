'use strict';
function providerError(error){
 const message=String(error?.message||'');
 const match=message.match(new RegExp('HTTP\\s+(\\d{3})','i'));
 // Prefer transport metadata: messages may contain stale or nested HTTP
 // codes that describe an earlier request rather than the thrown response.
 const candidates=[error?.response?.status,error?.status,error?.statusCode,match?.[1]];
 const code=candidates.map(value=>typeof value==='number'?value:Number(value)).find(value=>Number.isInteger(value)&&value>=100&&value<=599);
 if(code!==undefined){
  if(code===429)return 'Rate limited — wait before retrying.';
  if(code===408)return 'Provider timed out — retry or try another source.';
  if(code===401)return 'Provider requires authentication; try another catalog or open the provider website.';
  if(code===403)return 'Provider denied browser access (HTTP 403); try another catalog or open the provider website.';
  if(code===404)return 'Provider rejected the request: endpoint was not found; this catalog may be temporarily unavailable.';
  if(code===400)return 'Provider rejected the query; try a title, author or exact ISBN.';
  if(code>=500)return 'Provider server error — try again later.';
  if(code>=400)return `Provider rejected the request (HTTP ${code}).`;
 }
 if(error instanceof SyntaxError)return 'Invalid response format from provider.';
 if(error?.name==='TimeoutError'||['ETIMEDOUT','ECONNABORTED'].includes(error?.code))return 'Provider timed out — retry or try another source.';
 if(error?.name==='AbortError')return 'Request was cancelled.';
 if(error instanceof TypeError)return 'Network or CORS blocked — the browser cannot distinguish the cause.';
 return 'Request failed — retry or check the provider status.';
}

function createSearchSession(sources,{load,active,onUpdate}){
 const states=sources.map(s=>({name:s.name,status:'pending',books:[]}));
 function publish(index){if(active())onUpdate(states.map(s=>({name:s.name,status:s.status,count:s.books.length,error:s.error||''})),states.flatMap(s=>s.books),index);}
 async function run(index,retry=false){
  if(!active()||!states[index]||(retry&&states[index].status!=='failed'))return false;
  const state=states[index];state.status='pending';state.error='';state.books=[];if(retry)publish(index);
  try{const books=await load(sources[index]);if(!active())return false;if(!Array.isArray(books))throw Error('Invalid catalog response');state.books=books;state.status='done';}
  catch(error){if(!active())return false;state.status='failed';state.error=providerError(error);}
  publish(index);return state.status==='done';
 }
 let started=false;
 return {start(){if(started||!active())return Promise.resolve([]);started=true;publish(-1);return Promise.all(states.map((_,i)=>run(i)));},retry(index){if(!started)return Promise.resolve(false);return run(index,true);}};
}
if(typeof module==='object'&&module.exports)module.exports={createSearchSession};else globalThis.BookScoutSearch={createSearchSession};
