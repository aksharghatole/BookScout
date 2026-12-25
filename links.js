'use strict';
function approvedUrl(value){
 try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port)return '';if(!['gutenberg.org','www.gutenberg.org','books.google.com','play.google.com','books.googleusercontent.com','archive.org','en.wikisource.org','directory.doabooks.org','library.oapen.org'].includes(u.hostname))return '';u.hash='';return u.href;}catch{return '';}
}
function collectLinks(books){
 const out=[],seen=new Set();for(const b of books||[]){if(!b||!Array.isArray(b.accessLinks))continue;for(const a of b.accessLinks){if(!a||!['read','pdf','epub','txt','mobi'].includes(a.kind))continue;const url=approvedUrl(a.url);if(!url)continue;const key=JSON.stringify([url,a.kind]);if(seen.has(key))continue;seen.add(key);out.push({title:String(b.title||''),author:String(b.author||''),source:String(b.source||''),isbn:String(b.isbn||''),alternativeEdition:!!b.alternativeEdition,kind:a.kind,url});if(out.length>=500)return out;}}return out;
}
function csvCell(value){let s=String(value??'');if(/^[\s\u0000-\u001f]*[=+\-@]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
function exportCsv(links){return ['title,author,source,isbn,alternative_edition,format,url',...links.map(x=>[x.title,x.author,x.source,x.isbn,x.alternativeEdition?'yes':'no',x.kind,x.url].map(csvCell).join(','))].join('\r\n')+'\r\n';}
function classifyResponse(response){
 if(!response||response.type==='opaque'||response.type==='opaqueredirect'||response.redirected)return 'unverified';
 if(response.status===404||response.status===410)return 'not found';
 if(response.status>=200&&response.status<300)return 'responded';
 return 'unverified';
}
async function checkLink(url,fetcher,signal){
 if(!approvedUrl(url)||signal?.aborted)return 'unverified';
 const local=new AbortController(),stop=()=>local.abort();let resolveAbort;
 const aborted=new Promise(resolve=>{resolveAbort=resolve;});
 const onAbort=()=>resolveAbort('unverified');
 local.signal.addEventListener('abort',onAbort,{once:true});
 if(signal){signal.addEventListener('abort',stop,{once:true});if(signal.aborted)stop();}
 const timer=setTimeout(stop,8000);
 try{
  const request=Promise.resolve().then(()=>fetcher(url,{method:'HEAD',mode:'cors',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:local.signal})).then(classifyResponse,()=> 'unverified');
  return await Promise.race([request,aborted]);
 }finally{
  clearTimeout(timer);signal?.removeEventListener('abort',stop);local.signal.removeEventListener('abort',onAbort);
 }
}
function uniqueLinkUrls(links){return [...new Set(links.map(x=>approvedUrl(x.url)).filter(Boolean))];}
function pendingLinks(links,statuses){return uniqueLinkUrls(links).filter(url=>!statuses.has(url)).map(url=>({url}));}
async function checkBatch(links,{fetcher,signal,onUpdate=()=>{}}){const unique=uniqueLinkUrls(links).slice(0,12);let cursor=0;await Promise.all(Array.from({length:Math.min(3,unique.length)},async()=>{while(cursor<unique.length&&!signal?.aborted){const url=unique[cursor++],status=await checkLink(url,fetcher,signal);if(!signal?.aborted)onUpdate(url,status);}}));}
function cleanShelfLinks(value){
 if(!Array.isArray(value))return [];
 const result=[],seen=new Set();for(const x of value.slice(0,40)){
  if(!x||typeof x.url!=='string'||x.url.length>2048||!['read','pdf','epub','txt','mobi'].includes(x.kind)||!['IN','US','GB'].includes(x.region)||typeof x.source!=='string'||!x.source.trim()||x.source.length>100||typeof x.savedAt!=='string'||x.savedAt.length>40||!Number.isFinite(Date.parse(x.savedAt)))continue;
  const url=approvedUrl(x.url);if(!url)continue;const key=JSON.stringify([url,x.kind,x.region]);if(seen.has(key))continue;seen.add(key);result.push({url,kind:x.kind,source:x.source,region:x.region,savedAt:x.savedAt});
 }return result;
}
function captureShelfLinks(book,region,at){return cleanShelfLinks(collectLinks([book]).map(x=>({url:x.url,kind:x.kind,source:x.source,region,savedAt:at})));}
function readingProgress(value){return Number.isInteger(value)&&value>=0&&value<=100?value:0;}
const links={approvedUrl,collectLinks,exportCsv,classifyResponse,checkLink,checkBatch,uniqueLinkUrls,pendingLinks,cleanShelfLinks,captureShelfLinks,readingProgress};if(typeof module==='object'&&module.exports)module.exports=links;else globalThis.BookScoutLinks=links;
