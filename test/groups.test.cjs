const test=require('node:test'),assert=require('node:assert/strict'),{groupBooks,orderGroups}=require('../groups.js'),fs=require('node:fs');
const a={title:'Pride and Prejudice',author:'Jane Austen',source:'Google Books',isbn:'9780306406157',retailPrice:{amount:299}},b={title:'PRIDE AND PREJUDICE!',author:'Jane Austen',source:'Project Gutenberg',free:true,accessLinks:[{kind:'epub',url:'https://www.gutenberg.org/ebooks/1'}]},c={title:'Pride and Prejudice',author:'Different Author',source:'Open Library'},d={title:'Pride and Prejudice',author:'',source:'Wikisource'};
test('unknown ISBN work matches retain source objects without contaminating exact editions',()=>{const unknown={...a,isbn:undefined};const gs=groupBooks([a,unknown,b,c,d]);assert.equal(gs.length,4);assert.deepEqual(gs[0].records,[a]);assert.equal(gs[0].minimum,299);assert.equal(gs[0].free,false);assert.deepEqual(gs[1].records,[unknown,b]);assert.deepEqual(gs[1].providers,['Google Books','Project Gutenberg']);assert.deepEqual(gs[1].formats,['epub']);assert.equal(gs[1].minimum,0);assert.equal(gs[1].records[0].retailPrice.amount,299);assert.equal(gs[1].records[0].accessLinks,undefined);});
test('ISBN matching and unknown author isolation',()=>{assert.equal(groupBooks([a,{title:'Other title',author:'',isbn:a.isbn,source:'Other'}]).length,1);assert.equal(groupBooks([d,{...d,source:'Other'}]).length,2);assert.equal(groupBooks([a,c]).length,2);});
test('group ordering does not mutate relevance order',()=>{const gs=groupBooks([a,c,b]);assert.equal(orderGroups(gs,'free')[0].free,true);assert.equal(orderGroups(gs,'price')[0].minimum,0);assert.equal(gs[0].representative,a);});
test('format grouping respects supplied filtered records',()=>{assert.deepEqual(groupBooks([a])[0].formats,[]);assert.deepEqual(groupBooks([b])[0].formats,['epub']);});
test('offline module and group toggle present',()=>{assert.ok(fs.readFileSync('sw.js','utf8').includes("'./groups.js'"));assert.ok(fs.readFileSync('index.html','utf8').includes('id="groupMatches"'));});

test('explicit language and edition format conflicts remain separate',()=>{const base={...a,language:'en',format:'paperback'};const gs=groupBooks([base,{...base,language:'fr',free:true},{...base,format:'hardcover',free:true},{...base,language:'EN',source:'Other'}]);assert.equal(gs.length,3);assert.equal(gs[0].records.length,2);assert.equal(gs[0].free,false);});
test('unknown edition metadata does not inherit explicit edition availability',()=>{const base={...a,isbn:undefined,language:'en',format:'paperback'};assert.equal(groupBooks([base,{...base,language:undefined,free:true}]).length,2);});

test('equivalent edition format labels group without combining distinct formats',()=>{const base={...a,format:'hardcover'};const gs=groupBooks([base,{...base,format:'Hard Back'},{...base,format:'paperback'},{...base,format:'audio book'}]);assert.equal(gs.length,3);assert.equal(gs[0].records.length,2);});

test('unrecognized format names never resolve inherited object properties',()=>{const base={...a,format:'constructor'};const gs=groupBooks([base,{...base,format:'toString'},{...base,format:'constructor',source:'Other'},{...base,format:undefined}]);assert.equal(gs.length,3);assert.equal(gs[0].records.length,2);});

test('language aliases group equivalent editions without erasing regional or unknown distinctions',()=>{const base={...a,language:'en'};const gs=groupBooks([base,{...base,language:'eng'},{...base,language:'English'},{...base,language:'en-US'},{...base,language:'fr',free:true},{...base,language:undefined,free:true}]);assert.equal(gs.length,4);assert.equal(gs[0].records.length,3);assert.equal(gs[0].free,false);});

test('edition number and abridged status isolate records even when ISBN is shared',()=>{
 const base={...a,language:'en',format:'paperback',edition:'First Edition',abridged:false};
 const same={...base,edition:'first edition',source:'Other catalog'};
 const second={...base,edition:'Second Edition'};
 const abridged={...base,abridged:true};
 const audio={...base,format:'audiobook'};
 const gs=groupBooks([base,same,second,abridged,audio]);
 assert.equal(gs.length,4);
 assert.deepEqual(gs[0].records,[base,same]);
 assert.deepEqual(gs.slice(1).map(g=>g.records[0]),[second,abridged,audio]);
});
test('missing edition and abridged metadata never inherits a declared edition',()=>{
 const base={...a,isbn:undefined,language:'en',format:'ebook'};
 const revised={...base,edition:'Revised Edition'};
 const explicitlyUnabridged={...base,isAbridged:false};
 const explicitlyAbridged={...base,isAbridged:true};
 const gs=groupBooks([base,revised,explicitlyUnabridged,explicitlyAbridged]);
 assert.equal(gs.length,4);
 assert.deepEqual(gs.map(g=>g.records.length),[1,1,1,1]);
});
test('edition and media aliases remain conservative and normalized',()=>{
 const base={...a,editionNumber:' 2nd  Edition ',format:'audio book'};
 const same={...base,editionNumber:'2nd Edition',format:'audiobook',source:'Other'};
 const print={...base,format:'paperback'};
 const gs=groupBooks([base,same,print]);
 assert.equal(gs.length,2);
 assert.deepEqual(gs[0].records,[base,same]);
});
