'use strict';
const assert=require('node:assert/strict');
global.window=global;
require('../app/data.js');
const {Trainer,STEPS}=require('../app/engine.js');
const data=global.KotobaData;
let clock=1782316800000,seed=571;
function rng(){seed=seed*16807%2147483647;return seed/2147483647}
const game=()=>new Trainer(data,{now:()=>clock,random:rng});
function right(g){
  assert(g.answer(g.active.queue[0].id));
  return g.next();
}
function finish(g){
  let r;
  while(g.active)r=right(g);
  return r;
}
const g=game();
assert.deepEqual(g.progress(),{book:2,count:786,total:88,due:0,level:1,completed:0,learned:0});
assert.equal(data.words.length,1569);
assert.equal(data.examples.length,840);
for(const n of [1,26,40])assert(g.lessons[n-1].every(w=>g.sent[w.example]?.lesson===n));
let questions=0;
const seen=new Set(),modes=new Set();
for(const b of [1,2]){
  g.select(b);
  assert.deepEqual(g.levels[b].flatMap(x=>x.ids),g.books[b].map(w=>w.id));
  for(const s of g.levels[b]){
    assert.equal(g.level,s.n);
    assert(s.ids.length>=7&&s.ids.length<=18);
    s.ids.forEach(id=>{assert(!seen.has(id));seen.add(id);assert.equal(g.byId[id].lesson,s.lesson)});
    const r=g.start('level',null,true);
    assert.notEqual(r.queue[s.ids.length-1].id,r.queue[s.ids.length].id);
    assert.equal(r.queue.length,2*s.ids.length);
    for(const q of r.queue){
      modes.add(q.type);
      const texts=q.choices.map(id=>g.byId[id][q.type==='cn'?'jp':q.type==='kana'?'kana':'cn']);
      assert(q.choices.includes(q.id));
      assert.equal(new Set(texts).size,4);
      questions++;
    }
    const result=finish(g);
    assert.equal(result.stars,3);
    assert.equal(result.score,100);
    assert.deepEqual(result.collected.slice().sort(),s.ids.slice().sort());
    assert.equal(result.firstClear,true);
    assert.equal(result.best,r.size);
    assert.equal(g.stars(s.n),3);
  }
  assert.equal(g.progress().learned,g.books[b].length);
  assert.equal(g.progress().completed,g.progress().total);
}
assert.equal(g.today().level,169);assert.equal(seen.size,1569);assert.equal(questions,3138);assert.equal(modes.size,4);
assert.equal(g.today().learn,1569);assert.equal(g.today().right,3138);
assert.equal(g.due().length,0);
const reload=game();reload.load(g.snapshot());assert.deepEqual(reload.snapshot(),g.snapshot());
reload.select(2,1);reload.start('level',null,true);reload.answer('?');reload.next();
assert.equal(finish(reload).firstClear,false);assert.equal(reload.stars(1),3);assert.equal(reload.today().level,169);
console.log('PASS 50 lessons, 169 levels, 1569 word IDs, 3138 prompts, 4 distinct choices, stars and first clears');

let t=game(),r=t.start();
assert(!t.answer('?'));r.preview=r.ids.length;
const q=r.queue[0],id=q.id;
assert(!t.answer('not-an-option'));
assert(t.answer(q.choices.find(a=>a!==id)));assert(!t.answer(id));
const miss=clock;
assert.equal(t.state.records[id].due,miss+600000);
let state=t.snapshot();
t=game();t.load(JSON.stringify(state));assert.deepEqual(t.snapshot(),state);
t.next();assert.equal(t.active.queue[2].id,id);right(t);right(t);right(t);
const result=finish(t);
assert.equal(result.score,95);assert.equal(result.stars,2);assert.equal(t.today().learn,9);
assert.equal(t.state.records[id].weak,true);assert.equal(t.due().length,0);
clock+=60000;t.start('wrong',[id]);finish(t);
assert.equal(t.state.records[id].weak,false);assert.equal(t.state.records[id].due,miss+600000);
clock+=539999;assert.equal(t.due().length,0);clock++;
assert.deepEqual(t.due().map(x=>x.id),[id]);
for(const step of [1,2,3,4,5,6,6]){
  t.start('review',[id]);finish(t);const rec=t.state.records[id];
  assert.equal(rec.step,step);assert.equal(rec.due,clock+STEPS[step]);
  clock=rec.due;
}
t.start('review',[id]);t.answer('?');t.next();
assert.equal(t.state.records[id].step,0);assert.equal(t.active.queue.length,1);
finish(t);assert.equal(t.state.records[id].due,clock+STEPS[0]);
console.log('PASS retry after two, duplicate input, early practice, 10 minutes and all spaced review intervals');
t=game();t.opts.listening=false;
r=t.start('level',null,true);assert(!r.queue.some(q=>q.type==='sound'));
right(t);assert.equal(t.due().length,0);
t.start('listen',r.ids);assert(t.active.queue.every(q=>q.type==='sound'));assert(t.current);
t.favorite(id);t.select(1,8);t.start();t.select(2);
assert.equal(t.current.level,1);
state=t.snapshot();
for(const damage of [
 s=>s.edition='other',s=>s.version=2,s=>s.opts.goal='1',s=>s.pos[1]=-2,s=>s.runs['2:level'].queue[0].choices.fill(id),
 s=>s.runs['2:level'].mode='foo',s=>s.runs['2:review'].answer='x',
 s=>s.favorites={other:true},s=>s.records[1]={},s=>s.stars['x']=1
]){
  const copy=t.snapshot();damage(copy);assert.throws(()=>t.load(copy));assert.deepEqual(state,t.snapshot());
}
const u=game();u.load(state);assert.deepEqual(u.snapshot(),state);
console.log('PASS dual-book resume, separate practice, listening toggle, favorites, invalid save rejection');
