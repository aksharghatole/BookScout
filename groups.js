'use strict';
function canonical(value){return String(value??'').normalize('NFKC').toLowerCase().replace(/[\\s\\p{P}]+/gu,' ').trim();}
function editionFormat(value){const key=canonical(value);const aliases={'paper back':'paperback','softcover':'paperback','soft cover':'paperback','hard cover':'hardcover','hardback':'hardcover','hard back':'hardcover','e book':'ebook','audio book':'audiobook'};return Object.prototype.hasOwnProperty.call(aliases,key)?aliases[key]:key;}
function editionLanguage(value){const key=canonical(value);const aliases={eng:'en',english:'en',fra:'fr',fre:'fr',french:'fr',deu:'de',ger:'de',german:'de',spa:'es',spanish:'es',jpn:'ja',japanese:'ja',hin:'hi',hindi:'hi'};return Object.prototype.hasOwnProperty.call(aliases,key)?aliases[key]:key;}
function workKey(book){const t=canonical(book.title),a=canonical(book.author);return t&&a&&a!=='unknown'&&a!=='author unavailable'&&t!=='untitled'?JSON.stringify([t,a]):'';}
function editionKey(book){
 const editionValue=[book.edition,book.editionNumber,book.editionType].find(value=>value!==undefined&&value!==null&&String(value).trim()!=='');
 const edition=canonical(editionValue);
 const abridged=typeof book.abridged==='boolean'?String(book.abridged):typeof book.isAbridged==='boolean'?String(book.isAbridged):'';
 return JSON.stringify([edition,abridged]);
}
function groupBooks(books,normalizeIsbn=x=>x||''){
 const groups=[],byIsbn=new Map(),byWork=new Map();
 for(const book of books){
  const language=editionLanguage(book.language),format=editionFormat(book.format),edition=editionKey(book);
  const rawIsbn=normalizeIsbn(book.isbn),rawWork=workKey(book);
  const isbn=rawIsbn?JSON.stringify([rawIsbn,language,format,edition]):'',work=rawWork?JSON.stringify([rawWork,language,format,edition]):'';
  let group=(isbn&&byIsbn.get(isbn))||(!isbn&&work&&byWork.get(work));
  if(!group){group={records:[],representative:book};groups.push(group);}
  group.records.push(book);
  if(isbn&&!byIsbn.has(isbn))byIsbn.set(isbn,group);
  if(!isbn&&work&&!byWork.has(work))byWork.set(work,group);
 }
 return groups.map(g=>({...g,providers:[...new Set(g.records.map(b=>b.source).filter(Boolean))],free:g.records.some(b=>b.free),formats:[...new Set(g.records.flatMap(b=>(b.accessLinks||[]).map(a=>a.kind)))],minimum:Math.min(...g.records.map(b=>b.free?0:b.retailPrice?.amount??Infinity)),discount:Math.max(...g.records.map(b=>b.discountPct||0))}));
}
function orderGroups(groups,sort){const out=groups.slice();if(sort==='free')out.sort((a,b)=>Number(b.free)-Number(a.free));if(sort==='price')out.sort((a,b)=>a.minimum===b.minimum?0:a.minimum-b.minimum);if(sort==='discount')out.sort((a,b)=>b.discount-a.discount);return out;}
const groups={groupBooks,orderGroups};if(typeof module==='object'&&module.exports)module.exports=groups;else globalThis.BookScoutGroups=groups;
