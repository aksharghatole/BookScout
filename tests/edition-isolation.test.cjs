const test=require('node:test');
const assert=require('node:assert/strict');
const {groupBooks}=require('../groups.js');
test('distinct ISBNs and unknown editions never share a group',()=>{
 const base={title:'Example Book',author:'Example Author'};
 const a={...base,isbn:'9780141439518'},b={...base,isbn:'9780141439600'},unknown={...base,free:true},same={...a,source:'Other catalog'};
 for(const records of [[a,unknown,b,same],[unknown,b,a,same]]){
 const groups=groupBooks(records);assert.equal(groups.length,3);
 const exact=groups.find(g=>g.records.includes(a));assert.deepEqual(exact.records,[a,same]);assert.equal(exact.free,false);
 assert.deepEqual(groups.find(g=>g.records.includes(unknown)).records,[unknown]);
 }
});
