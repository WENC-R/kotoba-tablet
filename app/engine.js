/* Kotoba • offline word trainer. CommonJS + classic script, no DOM dependency. */
(function(root,factory){
  if (typeof module !== 'undefined' && module.exports) module.exports=factory();
  else root.KotobaEngine=factory();
})(globalThis,()=>{
  'use strict';
  const DAY=86400000, STEPS=[10*60000,DAY,2*DAY,4*DAY,7*DAY,15*DAY,30*DAY];
  const options={voice:true,rate:1,listening:true,goal:1,autoNext:false,pitch:true,showKana:false,effects:true,vibrate:true,motion:true};
  const dayKey=(t=Date.now())=>{const d=new Date(t);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
  function shuffle(arr,random=Math.random){
    const a=arr.slice(); for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a;
  }
  // Divide each lesson separately. Minimize variance in level size without splitting a word across levels.
  function divide(lessons,total){
    const parts=lessons.map(()=>1);
    for(let n=lessons.length;n<total;n++){
      const benefit=lessons.map((a,i)=>a.length**2/(parts[i]*(parts[i]+1)));
      parts[benefit.indexOf(Math.max(...benefit))]++;
    }
    const result=[];
    lessons.forEach((ls,i)=>{
      let k=0;
      for(let j=0;j<parts[i];j++){
        let len=Math.floor(ls.length/parts[i])+(j<ls.length%parts[i]?1:0);
        const words=ls.slice(k,k+len);
        const row={n:result.length+1,lesson:words[0].lesson,ids:words.map(x=>x.id)};
        result.push(row);words.forEach(x=>x.level=row.n);k+=len;
      }
    });
    return result;
  }
  const fresh=(book=2)=>({version:1,edition:"community-v1",book,pos:{1:1,2:1},opts:{...options},records:{},stars:{},favorites:{},days:{},runs:{},last:null});
  const clone=v=>JSON.parse(JSON.stringify(v));
  const mapObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const number=(x,max=1e9)=>Number.isInteger(x)&&x>=0&&x<=max;
  const stat=()=>({learn:0,review:0,level:0,total:0,right:0});
  const cleanText=x=>x.replace(/[\s～－。［］（）、／…]/g,'');
  const sameSense=(a,b)=>a.cn.split('／').some(t=>b.cn.split('／').includes(t))||cleanText(a.read)===cleanText(b.read)||a.jp.split('［')[0]===b.jp.split('［')[0];
  const BOOKS=[1,2];
  class Trainer{
    constructor(data,{book=2,now=()=>Date.now(),random=Math.random}={}){
      this.now=now;this.random=random;
      this.words=data.words.map(w=>({...w,book:w.lesson>25?2:1}));
      this.byId=Object.fromEntries(this.words.map(w=>[w.id,w]));
      this.examples=data.examples;this.sent=Object.fromEntries(this.examples.map(x=>[x.id,x]));
      this.lessons=Array.from({length:50},(_,i)=>this.words.filter(w=>w.lesson===i+1));
      this.books={1:this.lessons.slice(0,25).flat(),2:this.lessons.slice(25).flat()};
      this.levels={1:divide(this.lessons.slice(0,25),81),2:divide(this.lessons.slice(25),88)};
      this.state=fresh(book===1?1:2);
    }
    // Only serializable learner state is stored. Content is never taken from an imported save.
    snapshot(){return clone(this.state)}
    load(input){
      const o=typeof input==='string'?JSON.parse(input):clone(input);
      const ok=b=>{if(!b)throw Error('存档格式不匹配或文件已损坏')};
      ok(mapObj(o)&&o.version===1&&o.edition==="community-v1"&&BOOKS.includes(o.book)&&mapObj(o.pos)&&mapObj(o.opts));
      const s=fresh(o.book);
      for(const b of BOOKS){ok(this.levels[b][o.pos[b]-1]&&number(o.pos[b]));s.pos[b]=o.pos[b]}
      for(const [k,v] of Object.entries(options)){
        const x=o.opts[k]??v;
        ok(typeof x===typeof v&&(k!=='rate'||[0.75,1,1.25].includes(x))&&(k!=='goal'||[1,2,3,5,10].includes(x)));
        s.opts[k]=x;
      }
      for(const name of ['stars','favorites','days','runs','records'])ok(mapObj(o[name]));
      const valid=id=>typeof id==='string'&&Object.hasOwn(this.byId,id);
      for(const [k,v] of Object.entries(o.favorites)){ok(valid(k)&&v===true);s.favorites[k]=true}
      for(const [k,v] of Object.entries(o.stars)){
        const [b,l]=k.split(':').map(Number);
        ok(BOOKS.includes(b)&&k===b+':'+l&&this.levels[b][l-1]&&number(v,3)&&v>0);s.stars[k]=v;
      }
      for(const [k,d] of Object.entries(o.days)){
        ok(/^\d{4}-\d{2}-\d{2}$/.test(k)&&mapObj(d));s.days[k]=stat();
        for(const key of Object.keys(stat())){ok(number(d[key]));s.days[k][key]=d[key]}
      }
      for(const [id,r] of Object.entries(o.records)){
        ok(valid(id)&&mapObj(r)&&number(r.misses)&&number(r.step,STEPS.length-1)&&number(r.due,8e15)&&typeof r.weak==='boolean'&&typeof r.learned==='boolean');
        s.records[id]={misses:r.misses,step:r.step,due:r.due,weak:r.weak,learned:r.learned};
      }
      for(const [key,r] of Object.entries(o.runs)){
        ok(mapObj(r)&&BOOKS.includes(r.book)&&['level','review','listen','favorite','wrong','practice'].includes(r.mode));
        ok(key===this.slot(r.mode,r.book)&&number(r.level)&&this.levels[r.book][r.level-1]);
        ok(Array.isArray(r.ids)&&r.ids.length&&r.ids.length<=50&&r.ids.every(id=>valid(id)&&this.byId[id].book===r.book));
        if(r.mode==='level')ok(r.ids.join()===this.levels[r.book][r.level-1].ids.join());
        ok(new Set(r.ids).size===r.ids.length);
        ok(Array.isArray(r.queue)&&r.queue.length>0&&r.queue.length<=100&&r.queue.every(q=>mapObj(q)&&r.ids.includes(q.id)&&['jp','cn','sound','kana'].includes(q.type)&&Array.isArray(q.choices)&&q.choices.length===4&&new Set(q.choices).size===4&&q.choices.includes(q.id)&&q.choices.every(valid)));
        ok(Array.isArray(r.wrong)&&r.wrong.every(id=>r.ids.includes(id)));
        r.collected??=[];
        ok(Array.isArray(r.collected)&&new Set(r.collected).size===r.collected.length&&r.collected.every(id=>r.ids.includes(id)&&s.records[id]?.learned));
        ok(number(r.preview,r.ids.length)&&number(r.combo)&&number(r.best)&&number(r.trials)&&number(r.size,100)&&r.size>=r.queue.length);
        ok(r.answer===null||r.answer==='?'||r.queue[0].choices.includes(r.answer));
        ok(r.size===r.ids.length*(r.mode==='level'?2:1)&&(r.mode==='level'||r.preview===r.ids.length));
        ok(r.answer===null||(r.preview===r.ids.length&&r.trials>0));
        s.runs[key]=r;
      }
      if(typeof o.last==='string'&&Object.hasOwn(s.runs,o.last)&&s.runs[o.last].book===s.book)s.last=o.last;
      this.state=s;
    }
    get book(){return this.state.book}
    get opts(){return this.state.opts}
    get level(){return this.state.pos[this.book]}
    get stage(){return this.levels[this.book][this.level-1]}
    get active(){return this.state.runs[this.state.last]||null}
    get current(){return this.state.runs[this.book+':level']}
    slot(mode,b=this.book){return b+':'+(mode==='level'?'level':'review')}
    stars(n,b=this.book){return this.state.stars[b+':'+n]||0}
    progress(b=this.book){
      const words=this.books[b],levels=this.levels[b],completed=levels.filter(x=>this.stars(x.n,b)).length;
      return {book:b,completed,total:levels.length,count:words.length,learned:words.filter(w=>this.state.records[w.id]?.learned).length,due:this.due(b).length,level:this.state.pos[b]};
    }
    select(book,level){
      if(!BOOKS.includes(book))return;
      this.state.book=book;
      if(number(level)&&this.levels[book][level-1])this.state.pos[book]=level;
      this.state.last=null;
    }
    favorite(id){if(!Object.hasOwn(this.byId,id))return;const f=this.state.favorites;if(f[id])delete f[id];else f[id]=true}
    due(book=this.book){
      const now=this.now(),r=this.state.records;
      return this.books[book].filter(w=>r[w.id]?.due<=now).sort((a,b)=>r[a.id].due-r[b.id].due);
    }
    today(){return this.state.days[dayKey(this.now())]||stat()}
    recordDay(){return this.state.days[dayKey(this.now())]??=stat()}
    generate(id,type){
      const w=this.byId[id],pool=this.lessons[w.lesson-1];
      if(type==='kana'&&w.jp===w.kana)type='cn';
      if(type==='sound'&&!this.opts.listening)type='cn';
      const choices=[w];
      const pick=ws=>{
        for(const x of shuffle(ws,this.random)){
          if(choices.every(y=>!sameSense(x,y)&&x.kana!==y.kana))choices.push(x);
          if(choices.length===4)break;
        }
      };
      pick(pool);if(choices.length<4)pick(this.books[w.book]);
      return {id,type,choices:shuffle(choices.map(x=>x.id),this.random)};
    }
    start(mode='level',ids=null,quick=false){
      const level=this.level,book=this.book,slot=this.slot(mode),isLevel=mode==='level';
      if(isLevel)ids=this.stage.ids;
      ids=[...new Set(ids||[])].filter(id=>this.byId[id]?.book===book).slice(0,50);
      if(!ids.length)return null;
      const mix=['sound','cn','kana'];
      const makeRound=(types,offset=0)=>shuffle(ids,this.random).map((id,i)=>this.generate(id,types[(i+offset)%types.length]));
      let queue;
      if(isLevel)queue=[...makeRound(['jp']),...makeRound(mix)];
      else if(mode==='listen')queue=shuffle(ids,this.random).map(id=>({...this.generate(id,'jp'),type:'sound'}));
      else queue=makeRound(['jp','cn','sound','kana'],Math.floor(this.random()*4));
      // Avoid showing the same word twice at the boundary of the two rounds.
      if(isLevel&&ids.length>1&&queue[ids.length-1].id===queue[ids.length].id)queue.push(queue.splice(ids.length,1)[0]);
      const run={mode,ids,level,book,preview:isLevel&&!quick?0:ids.length,queue,size:queue.length,answer:null,combo:0,best:0,trials:0,wrong:[],collected:[]};
      this.state.last=slot;this.state.runs[slot]=run;return run;
    }
    answer(id){
      const r=this.active;
      if(!r||r.preview<r.ids.length||r.answer!==null)return false;
      const q=r.queue[0];
      if(id!=='?'&&!q.choices.includes(id))return false;
      const good=q.id===id,t=this.now(),day=this.recordDay();
      r.answer=id;r.trials++;day.total++;
      r.combo=good?r.combo+1:0;r.best=Math.max(r.best,r.combo);
      const lastTest=!r.queue.slice(1).some(x=>x.id===q.id);
      if(good&&!lastTest){day.right++;return true}
      const rec=this.state.records[q.id]??={step:0,due:t,misses:0,weak:false,learned:false};
      if(!good){
        if(!r.wrong.includes(q.id))r.wrong.push(q.id);
        rec.weak=true;rec.misses++;rec.step=0;rec.due=t+STEPS[0];
      }else{
        day.right++;
        if(!rec.learned){rec.learned=true;day.learn++;r.collected.push(q.id)}else day.review++;
        // A separate early drill may clear the weak flag but never postpone a review.
        if(!r.wrong.includes(q.id)){
          if(rec.due<=t){rec.step=Math.min(rec.step+1,STEPS.length-1);rec.due=t+STEPS[rec.step]}
          rec.weak=false;
        }
      }
      return true;
    }
    next(){
      const r=this.active;
      if(!r||r.answer===null)return null;
      const q=r.queue.shift();
      if(r.answer!==q.id){
        // A later round can already contain this word. Keep the two intervening questions different.
        const duplicate=r.queue.findIndex(x=>x.id===q.id);
        if(duplicate>=0&&duplicate<=2)r.queue.push(r.queue.splice(duplicate,1)[0]);
        r.queue.splice(Math.min(2,r.queue.length),0,this.generate(q.id,q.type));
      }
      r.answer=null;
      if(r.queue.length)return null;
      const score=Math.round(100*r.size/r.trials);
      const stars=r.size===r.trials?3:(score>=75?2:1);
      const result={mode:r.mode,book:r.book,level:r.level,ids:r.ids,wrong:r.wrong,collected:r.collected,best:r.best,score,stars,firstClear:false,attempts:r.trials,correct:r.size};
      if(r.mode==='level'){
        const key=r.book+':'+r.level,old=this.stars(r.level);
        result.firstClear=!old;
        this.state.stars[key]=Math.max(old,stars);
        if(!old)this.recordDay().level++;
        const ls=this.levels[r.book],after=ls.find(x=>x.n>r.level&&!this.stars(x.n))||ls.find(x=>!this.stars(x.n));
        this.state.pos[r.book]=after?.n||r.level;
      }
      delete this.state.runs[this.state.last];this.state.last=null;
      return result;
    }
  }
  return {Trainer,dayKey,STEPS};
});
