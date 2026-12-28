'use strict';
const assert=require('node:assert/strict');
global.window=global;
require('../app/data.js');
const tone=require('../app/pitch.js');
const {Trainer}=require('../app/engine.js');
const W=KotobaData.words;
const w=id=>W.find(x=>x.id===id);
const pass=x=>tone.phrases(x.pitch);
const m=id=>pass(w(id))[0];
const types={};
let kanji=0;
for(const word of W){
  const p=word.pitch;
  types[p.source]=(types[p.source]||0)+1;
  assert.ok(p.reading);
  const groups=pass(word);
  assert.equal(groups.flatMap(p=>p.beats).join(''),groups.length?p.reading:'');
  assert.equal(Boolean(groups.length),!['context','unconfirmed'].includes(p.source));
  if(/[一-鿿]/.test(word.jp)){
    const ruby=tone.ruby(word.jp,word.kana);
    assert(ruby.includes('<ruby>'),word.id);
    assert.equal(ruby.replace(/<rt>.*?<\/rt>/g,'').replace(/<\/?ruby>/g,''),word.jp);
    kanji++;
  }
  const chart=tone.graph(word,true);
  for(const group of groups){
    assert.ok(group.beats.length);
    assert(tone.describe(group).length);
    const contour=group.beats.map((_,i)=>tone.high(i,group.drop));
    if(group.drop!==0)assert(contour[group.drop-1]);
    assert.equal(contour.filter((isHigh,i)=>isHigh&&!contour[i+1]&&i<contour.length-1).length,
      group.drop>0&&group.drop<group.beats.length?1:0);
  }
  assert.equal((chart.match(/ fall"/g)||[]).length,groups.filter(g=>g.drop).length);
  if(!groups.length)assert(!chart.includes('⓪'));
}
assert.deepEqual(tone.split('きょうじゅっぷん'),['きょ','う','じゅ','っ','ぷ','ん']);
assert.deepEqual(tone.split('パーティー'),['パ','ー','ティ','ー']);
assert.equal(m('26-01').drop,2);
assert.deepEqual(m('26-01').beats,['み','ま','す']);
assert.equal(tone.label(2,m('07-11').drop),'头高型'); // はし 箸
assert.equal(tone.label(2,m('23-19').drop),'尾高型'); // 橋
assert.equal(tone.label(4,m('01-09').drop),'平板型');
assert.equal(tone.label(6,m('26-10').drop),'中高型');
assert.equal(pass(w('26-08')).length,2);
const g=new Trainer(KotobaData),old=g.snapshot();delete old.opts.pitch;
g.load(old);assert(g.opts.pitch);
g.opts.pitch=false;g.load(g.snapshot());assert(!g.opts.pitch);
console.log('PASS pitch shapes, kana, morae, markup, save compatibility',kanji,types);
