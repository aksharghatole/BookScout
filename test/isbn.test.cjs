const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{isbn,edition}=require('../isbn.js');
test('ISBN-10, 13 and invalid product barcode',()=>{assert.equal(isbn('0-306-40615-2'),'9780306406157');assert.equal(isbn('9780306406157'),'9780306406157');assert.equal(isbn('9780306406158'),'');assert.equal(isbn('4006381333931'),'');assert.equal(isbn('9791234567896'),'9791234567896');});
test('edition lookup preserves metadata and rejects mismatch',()=>{const key='9780306406157',entry={title:'Physics',authors:[{name:'Author'}],identifiers:{isbn_10:['0306406152']},url:'https://openlibrary.org/books/OL123M/Physics'};const result=edition({['ISBN:'+key]:entry},key);assert.equal(result[0].catalogUrl,'https://openlibrary.org/books/OL123M');assert.equal(result[0].isbn,key);assert.deepEqual(edition({['ISBN:'+key]:{...entry,identifiers:{isbn_13:['9780140328721']}}},key),[]);assert.deepEqual(edition({},key),[]);});
test('scanner script parses and assets are cached',()=>{new vm.Script(fs.readFileSync('scanner.js','utf8'));const sw=fs.readFileSync('sw.js','utf8');assert.ok(sw.includes("'./scanner.js'"));assert.ok(sw.includes("'./isbn.js'"));});


test('Open Library cover URLs are restricted to canonical cover images',()=>{
 const {coverUrl}=require('../isbn.js');
 assert.equal(coverUrl('http://covers.openlibrary.org/b/id/123-M.jpg'),'https://covers.openlibrary.org/b/id/123-M.jpg');
 for(const value of ['https://evil.example/track.jpg','https://covers.openlibrary.org.evil.test/b/id/123-M.jpg','https://user@covers.openlibrary.org/b/id/123-M.jpg','https://covers.openlibrary.org/b/id/123-M.jpg?track=1','data:image/png;base64,AAAA','https://covers.openlibrary.org/b/id/../123-M.jpg'])assert.equal(coverUrl(value),'');
});
test('edition metadata cannot turn an untrusted cover URL into a remote image request',()=>{
 const key='9780306406157',entry={title:'Physics',cover:{medium:'https://evil.example/pixel.png'}};
 assert.equal(edition({['ISBN:'+key]:entry},key)[0].cover,'');
});
