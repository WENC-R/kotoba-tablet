(() => {
'use strict';
const $=q=>document.querySelector(q), $$=q=>Array.from(document.querySelectorAll(q));
const view=$('#app'),modal=$('#modal'),sound=$('#sound'),notice=$('#notice');
const {Trainer,dayKey}=KotobaEngine;
const tone=window.KotobaPitch;
const miniReading=w=>g.opts.pitch?tone.graph(w):w.jp!==w.kana?esc(w.kana):'';
const params=new URLSearchParams(location.search);
const player=(params.get('player')||'default').replace(/[^a-zA-Z0-9._-]/g,'').slice(0,80)||'default';
const embedded=window.parent!==window&&params.has('embed');
const storeKey='kotoba.community.v1.'+player;
const g=new Trainer(KotobaData,{book:Number(params.get('book'))===1?1:2});
const esc=s=>String(s??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=window.icon, pad=n=>String(n).padStart(2,'0');
const cat=(m='')=>'<img alt="" class="cat '+m+'" src="assets/cat.svg">';
let page='home',sheet='',result,toastTimer,delayTimer,playSeq=0,ctx,volume=1,paused=false,warning='',external=false,waiting=false;
let stageStart=0,libraryBook,lesson=0,keyword='',notebook='favorite',examplesLesson,hideCn=false,flip,index=0,flipped=false,exampleLoop=false,changing;
let lastFocused=null;
function notify(msg,ms=2100){
  clearTimeout(toastTimer);
  const el=modal.open?$('#dialogNotice'):notice;
  if(!el)return;
  el.textContent=msg;el.classList.add('visible');
  toastTimer=setTimeout(()=>el.classList.remove('visible'),ms);
}
function emit(type,data={}){
  const payload={channel:'kotoba-v1',player,type,data};
  if(embedded)parent.postMessage(payload,location.protocol==='file:'?'*':location.origin);
  window.dispatchEvent(new CustomEvent('kotoba:'+type,{detail:payload}));
}
function save(){
  if(!external)try{localStorage.setItem(storeKey,JSON.stringify(g.state))}catch{warning='本机无法自动保存，请在设置里导出进度'}
  emit('save',{state:g.snapshot()});
}
function restore(){
  try{const state=localStorage.getItem(storeKey);if(state)g.load(state)}catch{warning='无法读取本机进度，请检查设置或重新导入存档'}
}
function readDelay(t){
  if(t<=0)return '现在';
  if(t<3600000)return Math.ceil(t/60000)+' 分钟后';
  if(t<86400000)return Math.ceil(t/3600000)+' 小时后';
  return Math.ceil(t/86400000)+' 天后';
}
function nextDue(book=g.book){
  let due=Infinity;
  for(const w of g.books[book]){const r=g.state.records[w.id];if(r&&r.due<due)due=r.due}
  return due;
}
function unlock(){
  if(!g.opts.effects||paused)return;
  try{
    ctx??=new (window.AudioContext||window.webkitAudioContext)();
    if(ctx.state==='suspended')ctx.resume().catch(()=>{});
  }catch{}
}
// Very short synthesized UI pops. No music, network requests or autoplay dependencies.
function cue(kind){
  if(paused)return;
  const pattern={right:14,wrong:[22,48,18],clear:[18,35,28],mark:10}[kind];
  if(pattern&&g.opts.vibrate&&navigator.vibrate)try{navigator.vibrate(pattern)}catch{}
  if(!g.opts.effects||!ctx||volume<=0)return;
  function pop(f,to,d,amp,delay=0,wave='sine'){
    const osc=ctx.createOscillator(),vg=ctx.createGain(),t=ctx.currentTime+delay;
    osc.type=wave;osc.frequency.setValueAtTime(f,t);osc.frequency.exponentialRampToValueAtTime(to,t+d);
    vg.gain.setValueAtTime(.0001,t);vg.gain.exponentialRampToValueAtTime(amp*volume,t+.009);vg.gain.exponentialRampToValueAtTime(.0001,t+d);
    osc.connect(vg);vg.connect(ctx.destination);osc.start(t);osc.stop(t+d+.02);
  }
  if(kind==='right'){pop(650,1150,.2,.13);pop(1310,1980,.18,.042,.016)}
  if(kind==='wrong'){pop(255,136,.17,.1,0,'triangle');pop(196,127,.135,.075,.09,'triangle')}
  if(kind==='mark')pop(520,890,.11,.08);
  if(kind==='clear'){pop(440,1550,.45,.12);pop(1200,2300,.38,.04,.14);pop(1650,2620,.42,.045,.22)}
  if(kind==='tap')pop(385,290,.06,.045);
}
function stop(){
  playSeq++;exampleLoop=false;sound.onended=sound.onerror=null;
  sound.pause();delete sound.dataset.src;
  $$('.playing').forEach(e=>e.classList.remove('playing'));
}
function pronounce(kind,id,after,force=false){
  if(paused)return;
  const obj=kind==='words'?g.byId[id]:g.sent[id];
  if(!obj)return;
  const same=sound.dataset.src===kind+id&&!sound.paused;
  const looping=exampleLoop;stop();
  if(same&&!force&&kind==='examples')return;
  if(after)exampleLoop=looping;
  const seq=playSeq;
  sound.dataset.src=kind+id;
  sound.src='media/'+kind+'/'+id+'.mp3';
  sound.playbackRate=g.opts.rate;sound.volume=volume;
  const lights=$$('[data-audio="'+id+'"]');
  lights.forEach(el=>el.classList.add('playing'));
  const end=()=>{if(seq!==playSeq)return;lights.forEach(el=>el.classList.remove('playing'));if(after)after()};
  const bad=()=>{
    if(seq!==playSeq)return;
    stop();notify('音频未能播放，请再点一次发音按钮');
    if(page==='quiz'&&g.active?.queue[0]?.type==='sound'&&!g.active.answer){
      g.active.queue[0].type='jp';save();render();notify('音频不可用，已切换为看词选义');
    }
    const l=$('[data-do="loop"]');if(l)l.innerHTML=icon('play',17,true)+'连播';
  };
  sound.onended=end;sound.onerror=bad;sound.play().catch(bad);
}
function sayLater(kind,id,ms=100,force=false){
  if(!force&&!g.opts.voice)return;
  const seq=playSeq;setTimeout(()=>{if(seq===playSeq&&!paused&&!modal.open)pronounce(kind,id,null,true)},ms);
}
function suspend(){if(waiting)return;paused=true;clearTimeout(delayTimer);stop();if(ctx)ctx.suspend().catch(()=>{});save()}
function resume(){paused=false;if(ctx)ctx.resume().catch(()=>{});if(page==='quiz'&&g.active&&!g.active.answer&&g.active.queue[0].type==='sound'&&g.active.preview===g.active.ids.length)sayLater('words',g.active.queue[0].id,80,true)}
function iconBtn(action,key,label,size=21,extra='',value=''){
  return '<button class="iconBtn '+extra+'" data-do="'+action+'" data-val="'+esc(value)+'" title="'+esc(label)+'" aria-label="'+esc(label)+'">'+icon(key,size)+'</button>';
}
const audioBtn=(id,example=false,extra='')=>'<button class="audioBtn '+extra+'" data-do="'+(example?'sentence':'speak')+'" data-val="'+id+'" data-audio="'+id+'" aria-label="播放'+(example?'例句':'单词')+'" title="播放'+(example?'例句':'单词')+'">'+icon('volume',21)+'</button>';
function starBtn(id){
  const set=!!g.state.favorites[id];
  return '<button class="iconBtn favorite '+(set?'on':'')+'" data-do="fav" data-val="'+id+'" aria-label="'+(set?'取消收藏':'加入生词本')+'" aria-pressed="'+set+'" title="'+(set?'取消收藏':'加入生词本')+'">'+icon('star',23,set)+'</button>';
}
const stars=n=>'<span class="stars" aria-label="'+n+' 星">'+[1,2,3].map(i=>'<i class="'+(i>n?'empty':'')+'">'+icon('star',16,true)+'</i>').join('')+'</span>';
function header(){
  const tabs=[['home','home','学习'],['library','books','词库'],['notebook','bookmark','生词本'],['stats','chart','学习记录']];
  return '<header><div class="wrap head">'+
    '<button data-do="home" class="brand">'+cat()+'<span>词岛日语</span></button>'+
    '<nav>'+tabs.map(([v,k,t])=>'<button data-do="nav" data-val="'+v+'" class="'+(page===v?'active':'')+'">'+icon(k,19)+t+'</button>').join('')+'</nav>'+
    '<div class="tools">'+
    '<button class="goal" data-do="goal" title="今日目标">'+icon('target',19)+'<span>今日</span> '+g.today().level+' / '+g.opts.goal+' 关</button>'+
    iconBtn('voice',g.opts.voice?'volume':'mute',g.opts.voice?'关闭自动发音':'开启自动发音',21)+iconBtn('settings','gear','设置')+
    (embedded||params.has('native')?iconBtn('quit','exit','返回游戏'):'')+'</div></div></header>';
}
const band=b=>b===1?'初级上册':'初级下册';
const bookTitle=b=>'大家的日语 '+b;
const lessonTitle=b=>b===1?'第 1–25 课':'第 26–50 课';
const firstLesson=b=>b===1?1:26;
const bookBtn=(b,action='book')=>'<button class="bookSwitch" data-do="'+action+'">'+bookTitle(b)+icon('down',16)+'</button>';
const practiceIcons={flip:'cards',listen:'headphones',examples:'chat'};
function card(action,title,sub){
  return '<button class="shortcut '+action+'" data-do="'+action+'"><img src="assets/'+practiceIcons[action]+'.svg" alt=""><span><b>'+title+'</b><small>'+sub+'</small></span>'+icon('right',19)+'</button>';
}
const levelCount=()=>innerWidth<510?4:innerWidth<810?6:8;
function home(){
  const p=g.progress(),b=g.book,st=g.stage,cur=g.current;
  const continuing=cur&&cur.level===st.n;
  const next=continuing?'继续闯关':g.stars(st.n)?'再次闯关':'开始闯关';
  let count=levelCount(),total=p.total;
  if(!(stageStart>=0&&stageStart<total))stageStart=0;
  let ls=g.levels[b].slice(stageStart,stageStart+count);
  const progress=p.completed/total*100;
  const due=p.due;
  return '<section class="hero">'+
    '<div class="heroBody"><div class="eyebrow">'+icon('book',17)+band(b)+'<i></i>'+lessonTitle(b)+'<i></i>'+p.count.toLocaleString('en-US')+' 词</div>'+
    '<div class="heroTitle"><h1>'+bookTitle(b)+'</h1><button data-do="book" class="switch">'+icon('swap',16)+'切换词书</button></div>'+
    '<div class="progress"><div class="track"><i style="width:'+progress+'%"></i></div><span><b>'+p.completed+'</b> / '+total+' 关</span></div>'+
    '<div class="heroActions"><button class="primary" data-do="start">'+icon('play',19,true)+next+'</button>'+
    '<button class="secondary" data-do="review">'+icon('replay',20)+'复习<span class="count">'+due+'</span></button></div></div></section>'+
    '<section class="journey panel"><div class="line"><h2><i class="flag">'+icon('flag',20,true)+'</i>闯关路线</h2>'+
    '<div class="routeNav"><button class="textBtn" data-do="levels">'+icon('grid',17)+'全部关卡</button><em></em>'+
    '<button class="step" data-do="route" data-val="-1" aria-label="上一组关卡" '+(stageStart===0?'disabled':'')+'>'+icon('left',17)+'</button>'+
    '<span>'+Math.floor(stageStart/count+1)+' / '+Math.ceil(total/count)+'</span>'+
    '<button class="step" data-do="route" data-val="1" aria-label="下一组关卡" '+(stageStart+count>=total?'disabled':'')+'>'+icon('right',17)+'</button></div></div>'+
    '<div class="route" style="--cols:'+count+'">'+ls.map((x,i)=>{
      const is=x.n===p.level,done=g.stars(x.n);
      return '<button data-do="stage" data-val="'+x.n+'" title="第 '+x.n+' 关，教材第 '+x.lesson+' 课" class="stage '+(done?'done ':'')+(is?'current':'')+'">'+
        (i!==ls.length-1?'<i class="dash"></i>':'')+'<span class="coin">'+(is?'<span class="pointer"></span>':'')+pad(x.n)+'</span>'+
        (done?stars(done):'<small>'+(is?'当前关卡':x.ids.length+' 词')+'</small>')+'</button>';
    }).join('')+'</div></section>'+
    '<div class="shortcuts">'+card('flip','闪卡速记','翻卡巩固记忆')+card('listen','听音辨义','听日语，选释义')+card('examples','例句跟读','分课听读练习')+'</div>';
}
function showDialog(title,body,wide=false){
  stop();clearTimeout(delayTimer);
  if(!modal.open)lastFocused=document.activeElement;
  modal.className=wide?'wide':'';
  modal.innerHTML='<div class="sheetHead line"><h2>'+title+'</h2>'+iconBtn('dismiss','close','关闭')+'</div><div class="sheetBody">'+body+'</div><div id="dialogNotice" role="status"></div>';
  if(!modal.open)modal.showModal();
  modal.querySelector('.sheetBody').scrollTop=0;
}
function closeDialog(){
  sheet='';stop();modal.close();modal.innerHTML='';
  if(lastFocused?.isConnected)lastFocused.focus({preventScroll:true});
  lastFocused=null;
}
function go(name,reset=true){
  if(modal.open)closeDialog();stop();clearTimeout(delayTimer);page=name;
  if(reset){
    if(name==='home')stageStart=Math.floor((g.level-1)/levelCount())*levelCount();
    if(name==='library'){libraryBook=g.book;lesson=0;keyword='';collectedOnly=false;shown=60}
    if(name==='notebook'){notebook='favorite';keyword=''}
    if(name==='examples')examplesLesson=g.stage.lesson;
    window.scrollTo(0,0);
  }
  render();
}
function render(){
  document.body.classList.toggle('still',!g.opts.motion);
  const main={home,library,notebook:bookmarks,stats,examples,quiz,flip:flash,results:summary,review};
  const immersive=['quiz','flip','results'].includes(page);
  view.innerHTML=(immersive?'':header())+'<main class="wrap '+page+'">'+(warning?'<p class="warning">'+esc(warning)+'</p>':'')+main[page]()+'</main>';
}
function bookDialog(){
  sheet='books';
  showDialog('切换词书','<div class="chooseBooks">'+[1,2].map(b=>{
    const p=g.progress(b);
    return '<button class="chooseBook '+(g.book===b?'checked':'')+'" data-do="chooseBook" data-val="'+b+'"><div class="cover b'+b+'"><b>日本語</b><span>'+b+'</span></div><div><h3>'+bookTitle(b)+'</h3><p>'+band(b)+'　'+lessonTitle(b)+'</p><p>'+p.count+' 词　已过 '+p.completed+' / '+p.total+' 关</p></div>'+(b===g.book?icon('check'):'')+'</button>'
  }).join('')+'</div>');
}
function allLevels(){
  sheet='all';
  const levels=g.levels[g.book];
  const html='<p class="soft">可从任意关开始。同一课的单词按顺序分组。</p><div class="levelMap">'+
    Array.from({length:25},(_,j)=>{
      const lesson=firstLesson(g.book)+j;
      return '<div><b>第 '+lesson+' 课</b>'+levels.filter(x=>x.lesson===lesson).map(x=>'<button class="'+(g.stars(x.n)?'cleared ':'')+(x.n===g.level?'selected':'')+'" data-do="stage" data-val="'+x.n+'"><span>'+x.n+' 关</span>'+(g.stars(x.n)?stars(g.stars(x.n)):'<small>'+x.ids.length+' 词</small>')+'</button>').join('')+'</div>';
    }).join('')+'</div>';
  showDialog(bookTitle(g.book)+' · 全部关卡',html,true);
  modal.querySelector('.selected')?.scrollIntoView({block:'center'});
}
function stageDialog(n){
  const s=g.levels[g.book][n-1];if(!s)return;
  sheet='stage';
  const active=g.current?.level===n;
  showDialog('第 '+n+' 关　<span class="soft">第 '+s.lesson+' 课 · '+s.ids.length+' 词</span>',
    '<div class="insetList">'+rows(s.ids.map(id=>g.byId[id]),true)+'</div><div class="dialogActions"><button class="secondary" data-do="setStart" data-val="'+n+'">设为起点</button><button class="primary" data-do="enter" data-val="'+n+'">'+icon('play',17,true)+(active?'继续':'开始')+'闯关</button></div>');
}
function wordDetail(id){
  const w=g.byId[id];if(!w)return;sheet='word';
  const r=g.state.records[id];
  showDialog(bookTitle(w.book)+' · 第 '+w.lesson+' 课',wordCard(w)+
    '<div class="detailNote">'+(r?'答错 '+r.misses+' 次 　下次复习　'+readDelay(r.due-g.now()):'还没有练习记录')+'</div>'+
    '<button class="secondary full" data-do="wordLevel" data-val="'+id+'">查看第 '+w.level+' 关'+icon('right',18)+'</button>');
  if(g.opts.voice)pronounce('words',id);
}
function dialogConfirm(title,line,label,fn){
  changing=fn;sheet='confirm';
  showDialog(title,'<p class="confirmText">'+esc(line)+'</p><div class="dialogActions"><button class="ghost" data-do="dismiss">取消</button><button class="primary" data-do="confirm">'+esc(label)+'</button></div>');
}
function rows(words,compact=false){
  if(!words.length)return '<p class="empty">没有找到匹配的词，换个关键词试试。</p>';
  return words.map(w=>{
    const r=g.state.records[w.id];
    const label=compact?'':'<small>第 '+w.lesson+' 课</small>';
    const due=page==='notebook'&&notebook==='due'&&r?'<small class="timing">'+readDelay(r.due-g.now())+'</small>':'';
    return '<div class="wordRow">'+audioBtn(w.id)+'<button class="wordLink" data-do="'+(compact?'speak':'word')+'" data-val="'+w.id+'"><div lang="ja"><b>'+esc(w.jp)+'</b>'+((w.jp!==w.kana||g.opts.pitch)?'<small>'+miniReading(w)+'</small>':'')+'</div><div>'+esc(w.cn)+due+'</div>'+label+'</button>'+starBtn(w.id)+'</div>';
  }).join('');
}
function lessonPicker(selected,all=true){
  return '<select aria-label="选择课程" id="lesson">'+(all?'<option value="0">全部课程</option>':'')+
    Array.from({length:25},(_,j)=>j+firstLesson(page==='library'?libraryBook:g.book)).map(i=>'<option value="'+i+'" '+(selected===i?'selected':'')+'>第 '+i+' 课</option>').join('')+'</select>';
}
function search(){return '<label class="search">'+icon('search',19)+'<input type="search" id="search" aria-label="搜索词条" placeholder="搜日语、假名或中文" value="'+esc(keyword)+'"></label>'}
function filtered(){
  const q=keyword.trim().normalize('NFKC').replace(/\s/g,'').toLowerCase();
  const data=page==='library'?g.books[libraryBook].filter(w=>(!lesson||w.lesson===lesson)&&(!collectedOnly||g.state.records[w.id]?.learned)):noted();
  return q?data.filter(w=>[w.jp,w.cn,w.kana].some(s=>s.normalize('NFKC').toLowerCase().includes(q))):data;
}
let shown=60,collectedOnly=false;
function wordList(){
  const data=filtered();
  const toggle=page==='library'?'<button class="collectionFilter '+(collectedOnly?'on':'')+'" data-do="filterCollected" aria-pressed="'+collectedOnly+'">'+icon(collectedOnly?'check':'layers',15)+'已收集 '+g.progress(libraryBook).learned+'</button>':'<span>点词条查看详情</span>';
  const header='<div class="listMeta"><span>共 '+data.length+' 个词条</span>'+toggle+'</div>';
  if(!data.length&&page==='library'&&collectedOnly&&!g.progress(libraryBook).learned)return header+'<p class="empty">通过测试后，这里就会收集到新词。找一个关卡试试吧！</p>';
  return header+rows(data.slice(0,shown))+(data.length>shown?'<button class="textBtn more" data-do="more">加载更多'+icon('down',16)+'</button>':'');
}
function library(){
  return '<div class="pageHeading"><h1>词库</h1><div class="seg">'+[1,2].map(b=>'<button class="'+(b===libraryBook?'selected':'')+'" data-do="libraryBook" data-val="'+b+'">'+band(b)+'</button>').join('')+'</div></div>'+
    '<section class="panel section"><div class="filters">'+search()+lessonPicker(lesson)+'</div><div id="list">'+wordList()+'</div></section>';
}
function noted(type=notebook){
  const r=g.state.records;
  if(type==='favorite')return g.books[g.book].filter(w=>g.state.favorites[w.id]);
  if(type==='wrong')return g.books[g.book].filter(w=>r[w.id]?.weak).sort((a,b)=>r[b.id].misses-r[a.id].misses);
  return g.books[g.book].filter(w=>r[w.id]).sort((a,b)=>r[a.id].due-r[b.id].due);
}
function empty(text,label,to){
  return '<div class="blank">'+cat()+'<h3>'+text+'</h3><button data-do="'+to+'" class="secondary">'+label+icon('right',17)+'</button></div>';
}
function bookmarks(){
  const data=noted();
  return '<div class="pageHeading"><h1>生词本</h1>'+bookBtn(g.book)+'</div><section class="panel section"><div class="filters">'+
    '<div class="seg note">'+[['favorite','已收藏'],['wrong','待巩固'],['due','复习计划']].map(([key,title])=>'<button data-do="tab" class="'+(key===notebook?'selected':'')+'" data-val="'+key+'">'+title+' '+noted(key).length+'</button>').join('')+'</div>'+
    (data.length?'<button class="primary sm" data-do="notePractice">'+icon('play',15,true)+'练习'+(data.length>15?'一组':'')+'</button>':'')+'</div>'+
    (data.length?search()+'<div id="list">'+wordList()+'</div>':empty({favorite:'点单词旁的星星，把它收进生词本',wrong:'待巩固的错词会出现在这里',due:'学过的词会自动安排复习'}[notebook],notebook==='favorite'?'去词库':'去闯关',notebook==='favorite'?'library':'start'))+'</section>';
}
function subHead(title,extra=''){
  return '<div class="pageHeading"><div class="cluster">'+iconBtn('home','back','返回学习')+'<h1>'+title+'</h1></div>'+extra+'</div>';
}
function review(){
  const due=g.due(),pending=g.state.runs[g.slot('review')],wrong=noted('wrong'),all=noted('due');
  const dueText=pending?labels[pending.mode]+'进行中，还剩 '+pending.queue.length+' 题':due.length?'按到期时间排序，每组最多 15 词':all.length?'下一次复习在 '+readDelay(nextDue()-g.now()):'完成闯关后，这里会提醒你复习';
  return subHead('智能复习',bookBtn(g.book))+
  '<section class="reviewLead panel"><div><div class="soft">现在待复习</div><h1>'+due.length+' <small>词</small></h1><p>'+dueText+'</p></div>'+
  '<button class="primary" data-do="'+(pending?'resumeReview':due.length?'dueRun':all.length?'early':'start')+'">'+icon('play',18,true)+(pending?'继续练习':due.length?'开始复习':all.length?'提前复习':'去学新词')+'</button></section>'+
  '<div class="reviewStrip"><button class="panel line" data-do="wrong"><span>'+icon('target')+'错词巩固</span>'+wrong.length+' 词 '+icon('right',17)+'</button><button class="panel line" data-do="favorite"><span>'+icon('star')+'收藏练习</span>'+noted('favorite').length+' 词 '+icon('right',17)+'</button></div>'+
  '<section class="section panel"><div class="line"><h2>复习计划</h2><button class="textBtn" data-do="schedule">查看全部'+icon('right',16)+'</button></div>'+
  '<p class="soft explain">初次答对后隔天再练，之后间隔 2、4、7、15、30 天。答错的词会在本轮重练，10 分钟后再复习。</p>'+
  all.slice(0,6).map(w=>'<button class="dueRow line" data-do="word" data-val="'+w.id+'"><b lang="ja">'+esc(w.jp)+'</b><span>'+readDelay(g.state.records[w.id].due-g.now())+icon('right',17)+'</span></button>').join('')+'</section>';
}
function stats(){
  const t=g.today(),data=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()+i-6);const key=dayKey(+d);return [key.slice(5).replace('-','/'),g.state.days[key]?.total||0]});
  const max=Math.max(1,...data.map(x=>x[1]));
  const learned=Object.values(g.state.records).filter(x=>x.learned).length;
  return '<div class="pageHeading"><h1>学习记录</h1><button class="bookSwitch" data-do="goal">'+icon('target',18)+'今日目标 '+g.opts.goal+' 关'+icon('edit',15)+'</button></div>'+
    '<div class="statTiles">'+[['今日通关',t.level+' 关'],['今日新学',t.learn+' 词'],['今日复习',t.review+' 次'],['答题正确率',t.total?Math.round(t.right/t.total*100)+'%':'—']].map(([a,b])=>'<div class="panel"><span>'+a+'</span><h2>'+b+'</h2></div>').join('')+'</div>'+
    '<div class="statPair"><section class="section panel"><h2>近 7 天答题次数</h2><div class="chart">'+data.map(([d,n],i)=>'<div><b>'+n+'</b><i style="height:'+(3+100*n/max)+'px"></i><small>'+(i===6?'今天':d)+'</small></div>').join('')+'</div></section>'+
    '<section class="section panel"><h2>累计收集 '+learned+' 词</h2>'+[1,2].map(b=>{const p=g.progress(b);return '<button class="bookStat" data-do="collectedBook" data-val="'+b+'"><span class="line"><b>'+bookTitle(b)+'</b><span>'+p.learned+' / '+p.count+' 词 '+icon('right',17)+'</span></span><span class="track"><i style="width:'+100*p.learned/p.count+'%"></i></span></button>'}).join('')+'</section></div>';
}
function exampleRows(data,hide){
  return data.map((x,j)=>'<div class="exampleRow" data-audio="'+x.id+'"><span>'+pad(j+1)+'</span><button data-do="sentence" data-val="'+x.id+'"><b lang="ja">'+esc(x.jp)+'</b>'+(hide?'':'<small>'+esc(x.cn)+'</small>')+'</button>'+audioBtn(x.id,true)+'</div>').join('');
}
function examples(){
  const data=g.examples.filter(x=>x.lesson===examplesLesson);
  return subHead('例句跟读',bookBtn(g.book))+'<div class="section panel"><div class="filters exFilters">'+lessonPicker(examplesLesson,false)+'<div class="cluster"><button data-do="hideCn" class="ghost sm">'+(hideCn?'显示':'隐藏')+'译文</button><button data-do="loop" class="primary sm">'+icon('play',17,true)+'连播</button></div></div>'+
    '<div class="listMeta">共 '+data.length+' 组 · 日语合成朗读</div>'+exampleRows(data,hideCn)+'</div>';
}
function loopAudio(){
  const btn=$('[data-do="loop"]'),list=g.examples.filter(e=>e.lesson===examplesLesson);
  const end=()=>{stop();btn.innerHTML=icon('play',17,true)+'连播'};
  if(exampleLoop){end();return}
  stop();exampleLoop=true;
  btn.innerHTML=icon('stop',15,true)+'停止';
  const play=i=>{
    if(!exampleLoop||page!=='examples')return;
    if(i===list.length){end();return}
    const row=$('.exampleRow[data-audio="'+list[i].id+'"]');
    if(row.getBoundingClientRect().bottom>innerHeight-30||row.getBoundingClientRect().top<80)row.scrollIntoView({block:'center',behavior:g.opts.motion?'smooth':'instant'});
    pronounce('examples',list[i].id,()=>setTimeout(()=>play(i+1),650),true);
  };
  play(0);
}
function exCard(w){
  const x=g.sent[w.example];
  if(!x)return ['quiz','flip'].includes(page)?'<button class="textBtn lessonLink" data-do="lessonExamples" data-val="'+w.lesson+'">'+icon('ear',18)+'听第 '+w.lesson+' 课例句'+icon('right',16)+'</button>':'';
  return '<div class="example"><div><span lang="ja">'+esc(x.jp)+'</span><small>'+esc(x.cn)+'</small></div>'+audioBtn(x.id,true)+'</div>';
}
function wordCard(w,covered=false){
  const marked=g.opts.pitch&&w.pitch;
  const title=marked?tone.ruby(w.jp,w.kana):esc(w.jp);
  const reading=marked?tone.graph(w,true):miniReading(w);
  const hasVariants=marked&&w.kana!==w.jp&&/[（［、／]/.test(w.kana)&&w.pitch.phrases.length;
  return '<div class="face">'+starBtn(w.id)+'<h2 class="ja '+(w.jp.length>10?'long':'')+'" lang="ja">'+title+'</h2>'+
    (hasVariants?'<span class="otherReading" lang="ja">'+esc(w.kana)+'</span>':'')+
    '<div class="reading '+(marked?'tonal':'')+'" lang="ja">'+reading+audioBtn(w.id)+'</div>'+
    (marked?tone.explanation(w):'')+
    (covered?'<button class="reveal" data-do="reveal">'+icon('eye',18)+'点此查看释义</button>':'<div class="meaning">'+esc(w.cn)+'</div>'+exCard(w))+'</div>';
}
const labels={level:'闯关',listen:'听音辨义',wrong:'错词巩固',favorite:'收藏练习',practice:'巩固练习',review:'智能复习'};
const prompts={jp:'选出正确的中文释义',cn:'选出对应的日语',sound:'听发音，选出中文释义',kana:'选出正确的假名读音'};
function practiceHeader(title,now,total,combo=0){
  return '<div class="practiceHead">'+iconBtn('leave','left','退出练习',22)+'<b>'+title+'</b><div class="track"><i style="width:'+Math.min(100,100*now/total)+'%"></i></div><b class="tally">'+now+' / '+total+'</b>'+
    (combo?'<span class="combo">'+icon('fire',17,true)+combo+' 连击</span>':'')+iconBtn('settings','gear','练习设置',20)+'</div>';
}
function flash(){
  const w=g.byId[flip[index]];
  return practiceHeader('闪卡速记',index+1,flip.length)+'<section class="study panel"><div class="kicker">第 '+w.lesson+' 课 · 第 '+w.level+' 关</div>'+
    wordCard(w,!flipped)+'<div class="studyFoot"><button class="ghost" data-do="prevCard" '+(!index?'disabled':'')+'>'+icon('left',17)+'上一词</button><button class="primary" data-do="'+(flipped?'nextCard':'reveal')+'">'+(flipped?(index===flip.length-1?'完成速记':'下一词'):'翻卡')+icon('right',17)+'</button></div></section>';
}
function preview(r){
  const w=g.byId[r.ids[r.preview]],end=r.preview===r.ids.length-1;
  return practiceHeader('第 '+r.level+' 关',r.preview+1,r.ids.length)+'<section class="study panel">'+
    '<div class="line studyLead"><div class="kicker">'+icon('layers',17)+'新词学习　·　第 '+w.lesson+' 课</div><button class="textBtn" data-do="skip">直接闯关'+icon('right',17)+'</button></div>'+
    wordCard(w)+'<div class="studyFoot"><button class="ghost" data-do="prevLearn" '+(r.preview===0?'disabled':'')+'>'+icon('left',18)+'上一词</button><button class="primary" data-do="learnNext">'+(end?'开始测试':'记住了，下一个')+icon('right',18)+'</button></div></section>';
}
const getAnswer=(x,t)=>t==='cn'?x.jp:t==='kana'?x.kana:x.cn;
function quiz(){
  const r=g.active;
  if(r.preview<r.ids.length)return preview(r);
  const q=r.queue[0],w=g.byId[q.id],checked=r.answer!==null,good=checked&&r.answer===q.id;
  const lead=r.mode==='level'?'第 '+r.level+' 关':labels[r.mode];
  const prompt=q.type==='cn'?w.cn:w.jp;
  const pos=r.size-r.queue.length+(good?1:0);
  let title=q.type==='sound'?'<button class="bigAudio" data-do="speak" data-audio="'+w.id+'" data-val="'+w.id+'" aria-label="重听发音">'+icon('volume',30)+'<i></i><i></i><i></i><i></i><i></i><i></i><i></i></button>':
    '<div class="questionTerm"><h2 class="ja '+(prompt.length>9?'long':'')+'" lang="'+(q.type==='cn'?'zh':'ja')+'">'+esc(prompt)+'</h2>'+(q.type==='jp'?audioBtn(w.id):'')+'</div>'+
    (q.type==='jp'&&g.opts.showKana&&(g.opts.pitch||w.jp!==w.kana)?'<div class="soft" lang="ja">'+miniReading(w)+'</div>':'');
  let answers=q.choices.map((id,i)=>{
    const choice=g.byId[id],yes=checked&&w.id===id,no=checked&&id===r.answer&&!good;
    return '<button class="answer '+(yes?'correct':no?'incorrect':checked?'dim':'')+'" data-do="answer" data-val="'+id+'" '+(checked?'disabled':'')+'><i>'+(yes?icon('check',19):no?icon('close',19):String.fromCharCode(i+65))+'</i><span lang="'+(['cn','kana'].includes(q.type)?'ja':'zh')+'">'+esc(getAnswer(choice,q.type))+'</span></button>';
  }).join('');
  return practiceHeader(lead,pos,r.size,r.combo)+
    '<section class="quizBody panel"><div class="qTop"><span class="qLabel">'+(r.wrong.includes(w.id)&&!checked?'再来一次':'第 '+w.lesson+' 课')+'</span><strong>'+prompts[q.type]+'</strong>'+starBtn(w.id)+'</div>'+
    '<div class="qMain">'+title+'</div><div class="answerGrid">'+answers+'</div>'+
    (checked?feedback(r,q,w,good):'<div class="noIdea"><button data-do="answer" data-val="?">不认识，查看答案</button></div>')+'</section>';
}
function feedback(r,q,w,good){
  const final=good&&r.queue.length===1;
  const fixed=r.wrong.includes(w.id);
  const combo=good&&r.combo>=3&&r.combo%3===0;
  const praise=good?(fixed?'这次答对了！':combo?r.combo+' 连击！':['答对了！','真不错！','正解！'][(r.combo-1)%3]):r.answer==='?'?'一起记一下':'分清这两个词';
  const corr=r.answer!=='?'&&!good?g.byId[r.answer]:null;
  const retry=r.queue.length>=3?'隔两题再练':r.queue.length===2?'隔一题再练':'下一题再试';
  const rec=g.state.records[w.id];
  const due=rec?.due>g.now()?readDelay(rec.due-g.now())+'复习':'已到复习时间';
  const collected=good&&r.collected.includes(q.id);
  const reminder=collected?'<span class="earned">'+icon('layers',15)+'新词已收集</span>':icon('clock',14);
  const wording=x=>'<span lang="ja">'+esc(x.jp)+'</span> '+(g.opts.pitch?tone.graph(x):x.jp===x.kana?'':'（'+esc(x.kana)+'）')+'　'+esc(x.cn);
  const line=(x,text,klass)=>'<div class="compare '+klass+'"><span class="compareLabel">'+text+'</span><div>'+wording(x)+'</div>'+audioBtn(x.id)+'</div>';
  const content=good?
    '<div><b>'+praise+'</b><div class="correction">'+wording(w)+'</div>'+
    (!r.queue.slice(1).some(x=>x.id===q.id)&&rec?'<small class="remind">'+reminder+due+'</small>':'')+'</div>'+audioBtn(w.id):
    '<div><div class="compareTop"><b>'+praise+'</b><small>'+retry+' · '+due+'</small></div>'+
      line(w,'正确','targetWord')+(corr?line(corr,'误选','missWord'):'')+'</div>';
  return '<div role="status" aria-live="polite" class="feedback '+(good?'yes':'no')+'">'+
    '<div class="reaction">'+cat(good?'happy':'think')+content+'</div>'+
    '<button class="primary sm" data-do="next">'+(final?'查看成绩':'下一题')+icon('forward',18)+'</button></div>';
}
function sparkle(full){
  if(!g.opts.motion||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const box=document.createElement('div');box.className='sparkles'+(full?' fullFx':'');
  const r=(full?$('.winStars'):$('.correct'))?.getBoundingClientRect();if(!r)return;
  box.style.left=(r.left+r.width/2)+'px';box.style.top=(r.top+r.height/2)+'px';
  for(let n=0;n<(full?56:15);n++){
    const dot=document.createElement('i'),a=Math.random()*Math.PI*2,l=full?130+Math.random()*240:40+Math.random()*80;
    dot.style.cssText='--x:'+Math.cos(a)*l+'px;--y:'+(Math.sin(a)*l+(full?70:5))+'px;--angle:'+Math.random()*420+'deg;--delay:'+Math.random()*120+'ms;background:'+['#ffb82e','#54daa5','#ff8d71','#57bafd','#bb99ff'][n%5];
    box.append(dot);
  }
  document.body.append(box);setTimeout(()=>box.remove(),1600);
}
function summary(){
  const r=result,level=r.mode==='level';
  const next=level&&g.progress().completed<g.levels[g.book].length;
  const hasMiss=r.wrong.length>0;
  return '<section class="panel victory"><div class="winStars">'+stars(r.stars)+'</div><h1>'+(level?'第 '+r.level+' 关'+(r.stars===3?'满星':'')+'通关！':'练习完成！')+'</h1>'+
    '<div class="scoreRow">'+[['练习词数',r.ids.length],['正确率',r.score+'%'],['最高连击',r.best]].map(([label,n])=>'<span><b>'+n+'</b>'+label+'</span>').join('')+'</div>'+
    '<div class="prizes">'+(r.collected.length?'<button class="newCards" data-do="newCards">'+icon('layers',18)+'新收集 '+r.collected.length+' 词'+icon('right',15)+'</button>':'')+
    (level&&r.firstClear&&g.today().level===g.opts.goal?'<div class="goalWon">'+icon('cup',19)+'今日目标达成 · '+g.opts.goal+' 关</div>':'')+'</div>'+
    '<p class="soft">'+(hasMiss?'本轮 '+r.wrong.length+' 个错词都已重新答对，可在生词本继续巩固。':(level&&r.firstClear?'这一关全部答对，明天再来巩固吧！':'本轮没有错词，继续保持！'))+'</p>'+
    '<div class="endBtns"><button class="ghost" data-do="home">回到首页</button>'+(hasMiss?'<button class="secondary" data-do="replayWrong">再练错词</button>':'')+
    '<button data-do="'+(next?'start':'review')+'" class="primary">'+(next?'下一关':'查看复习')+icon('forward',18)+'</button></div>'+
    (hasMiss?'<div class="wrongList">'+rows(r.wrong.map(id=>g.byId[id]))+'</div>':'')+'</section>';
}
function settings(){
  sheet='settings';
  const sw=(key,label)=>'<button class="toggleRow" data-do="toggle" role="switch" aria-checked="'+g.opts[key]+'" data-val="'+key+'">'+label+'<i></i></button>';
  showDialog('练习设置',
    '<div class="settingList">'+sw('voice','自动朗读单词')+sw('effects','答题音效')+sw('vibrate','答题震动（需设备支持）')+sw('motion','动画反馈')+
    sw('listening','闯关包含听音题（下一轮生效）')+sw('pitch','显示汉字注音和声调线')+sw('showKana','日译中显示假名')+sw('autoNext','答对后自动下一题')+
    '<div class="line"><span>朗读速度</span><div class="seg">'+[.75,1,1.25].map(n=>'<button class="'+(g.opts.rate===n?'selected':'')+'" data-do="rate" data-val="'+n+'">'+n+'×</button>').join('')+'</div></div></div>'+
    '<div class="dialogActions"><button class="ghost" data-do="export">'+icon('download',17)+'导出进度</button><button class="ghost" data-do="import">'+icon('upload',17)+'导入进度</button></div>'+
    '<p class="soft fine">'+(external?'游戏存档':'本机存档')+' · 单词和例句使用合成发音，读音请以教材为准。<button data-do="credits" class="inline">资料说明</button></p>');
}
function goalDialog(){
  sheet='goal';
  showDialog('每日目标','<p class="soft">每日首次通过几关？重复通关不会重复计数。</p><div class="goalList">'+[1,2,3,5,10].map(n=>'<button class="'+(g.opts.goal===n?'selected':'')+'" data-do="chooseGoal" data-val="'+n+'">'+n+' 关</button>').join('')+'</div>');
}
function enterQuiz(){
  save();go('quiz');readQuestion();
}
function readQuestion(){
  const r=g.active;
  if(!r)return;
  if(r.preview<r.ids.length)sayLater('words',r.ids[r.preview]);
  else if(r.answer===null&&['jp','sound'].includes(r.queue[0].type))sayLater('words',r.queue[0].id,130,r.queue[0].type==='sound');
}
function begin(n=g.level){
  const run=g.current;
  const launch=()=>{
    g.select(g.book,n);
    if(run&&run.level===n)g.state.last=g.slot('level');else g.start();
    enterQuiz();
  };
  if(run&&run.level!==n)dialogConfirm('换一关练习？','第 '+run.level+' 关还没完成。换关会替换这次未完成的题目，已记录的单词和已过关卡会保留。','换到第 '+n+' 关',launch);
  else launch();
}
function startSet(mode,items){
  if(!items.length){notify('还没有可练习的词');return}
  const run=g.state.runs[g.slot('review')];
  const launch=()=>{
    const batch=mode==='favorite'?items.slice().sort((a,b)=>(g.state.records[a.id]?.due??0)-(g.state.records[b.id]?.due??0)):items;
    g.start(mode,(mode==='listen'?batch:batch.slice(0,15)).map(w=>w.id));enterQuiz();
  };
  if(run)dialogConfirm('开始新一组练习？','将替换未完成的复习或听力练习，闯关进度不受影响。','开始新练习',launch);
  else launch();
}
function answer(id){
  const r=g.active;if(!g.answer(id))return;
  clearTimeout(delayTimer);stop();save();render();
  const q=r.queue[0],right=id===q.id;
  cue(right?'right':'wrong');
  if(right)sparkle(false);
  sayLater('words',q.id,260);
  const el=$('.feedback');
  if(el.getBoundingClientRect().bottom>innerHeight-8)el.scrollIntoView({block:'end',behavior:g.opts.motion?'smooth':'instant'});
  emit('answer',{wordId:q.id,book:g.book,lesson:g.byId[q.id].lesson,mode:r.mode,correct:right,combo:r.combo,
    collected:right&&r.collected.includes(q.id),nextReview:g.state.records[q.id]?.due??null});
  if(g.opts.autoNext&&right){
    // Leave room for full pronunciation, including slow, multi-word readings.
    const whenQuiet=()=>{
      if(paused||page!=='quiz'||modal.open||g.active!==r||r.answer===null)return;
      if(!sound.paused&&!sound.ended)delayTimer=setTimeout(whenQuiet,200);
      else advance();
    };
    delayTimer=setTimeout(whenQuiet,g.opts.voice?2100:1300);
  }
}
function advance(){
  if(!g.active||g.active.answer===null)return;
  clearTimeout(delayTimer);stop();result=g.next();save();
  if(!result){go('quiz');readQuestion();return}
  go('results');sparkle(true);cue('clear');
  emit('complete',{...result,rewardKey:result.firstClear?'jp-community-v1:'+player+':'+result.book+':'+result.level:null});
}
function leave(){
  if(page==='quiz'){
    const run=g.active;
    if(!run){go('home');return}
    const level=run.mode==='level';
    g.state.last=null;save();go(level?'home':'review');
    notify(level?'进度已保留，点击「继续闯关」可接着练':'已保留进度，可在复习页继续');
  }else go('home');
}
function back(){
  if(modal.open)closeDialog();
  else if(page==='home')quit();
  else leave();
}
function quit(){suspend();emit('close',{state:g.snapshot()});if(!embedded&&!params.has('native'))resume()}
function download(){
  const blob=new Blob([JSON.stringify(g.snapshot())],{type:'application/json'});
  const a=document.createElement('a');a.download='kotoba-'+dayKey()+'.json';a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
$('#importer').addEventListener('change',async ev=>{
  const f=ev.target.files[0];ev.target.value='';if(!f)return;
  try{
    if(f.size>8000000)throw Error();
    const raw=await f.text();
    const tmp=new Trainer(KotobaData);tmp.load(raw);
    dialogConfirm('导入学习进度？','当前进度将被这个存档替换，包含两个分册的记录和设置。','确认导入',()=>{g.load(raw);save();go('home');notify('已导入进度')});
  }catch{notify('未能识别存档，原进度已保留')}
});
function chooseBook(b){
  closeDialog();
  if(b===g.book)return;
  g.select(b);save();go(['notebook','review','examples'].includes(page)?page:'home');
}
function switchVoice(){
  g.opts.voice=!g.opts.voice;if(!g.opts.voice)stop();save();render();
  notify(g.opts.voice?'已开启自动发音':'已关闭自动发音，听音题仍可播放');
}
function refreshList(){
  const el=$('#list');
  if(el)el.innerHTML=wordList();
}
function toggleFavorite(id){
  g.favorite(id);save();
  $$('[data-do="fav"][data-val="'+id+'"]').forEach(el=>{el.outerHTML=starBtn(id)});
  if(g.state.favorites[id])cue('mark');
  if(page==='notebook'&&notebook==='favorite')render();
  notify(g.state.favorites[id]?'已加入生词本':'已取消收藏',1250);
}
function playOne(id){
  if(page==='examples'){
    const btn=$('[data-do="loop"]');if(btn)btn.innerHTML=icon('play',17,true)+'连播';
  }
  pronounce('examples',id);
}
function action(a,v){
  if(paused)return;
  const n=Number(v);
  unlock();
  const r=g.active;
  switch(a){
    case 'nav':shown=60;go(v);break;
    case 'home':case 'review':case 'examples':case 'library':go(a);break;
    case 'dismiss':closeDialog();break;
    case 'quit':quit();break;
    case 'leave':leave();break;
    case 'confirm':{const fn=changing;changing=null;closeDialog();fn?.();break}
    case 'voice':switchVoice();break;
    case 'book':bookDialog();break;
    case 'chooseBook':chooseBook(n);break;
    case 'levels':allLevels();break;
    case 'stage':stageDialog(n);break;
    case 'setStart':g.select(g.book,n);save();go('home');notify('已选中第 '+n+' 关');break;
    case 'wordLevel':{
      const w=g.byId[v];if(w.book!==g.book){g.select(w.book);save();go('home')}stageDialog(w.level);break
    }
    case 'route':stageStart=Math.max(0,Math.min(Math.floor((g.levels[g.book].length-1)/levelCount())*levelCount(),stageStart+n*levelCount()));cue('tap');render();break;
    case 'libraryBook':libraryBook=n;lesson=0;keyword='';shown=60;render();break;
    case 'word':wordDetail(v);break;
    case 'more':shown+=80;refreshList();break;
    case 'filterCollected':collectedOnly=!collectedOnly;shown=60;refreshList();break;
    case 'collectedBook':go('library');libraryBook=n;collectedOnly=true;render();break;
    case 'newCards':showDialog('本轮新收集 · '+result.collected.length+' 词','<div class="insetList">'+rows(result.collected.map(id=>g.byId[id]),true)+'</div>');break;
    case 'fav':toggleFavorite(v);break;
    case 'speak':pronounce('words',v);clearTimeout(delayTimer);break;
    case 'sentence':playOne(v);break;
    case 'lessonExamples':{
      const data=g.examples.filter(x=>x.lesson===n);
      showDialog('第 '+n+' 课 · 例句跟读','<p class="soft">本课例句按语法点整理，不一定含有当前词。</p>'+exampleRows(data,false),true);break
    }
    case 'hideCn':hideCn=!hideCn;stop();render();break;
    case 'loop':loopAudio();break;
    case 'goal':goalDialog();break;
    case 'chooseGoal':g.opts.goal=n;save();closeDialog();render();notify('每日目标已设为 '+n+' 关');break;
    case 'settings':settings();break;
    case 'credits':showDialog('资料说明','<div class="credits"><p>学习用社区版。词条按照 k1ng440 的 minna-no-nihongo-anki 牌组筛选、排序并补充中文释义，关卡按课重新划分。请配合正版教材非商业自学。</p><p>单词配音取自 k1ng440 的学习资料及 Kokoro 合成补读。分课例句取自 wang1zhen 的学习卡片，另有部分自编例句。例句中的括号内容和替换说法可能略读。</p><p>请配合正版教材个人学习。课程内容的公开发行或商用需另行确认授权。标调参考 Kanjium（Uros O.，CC BY-SA 4.0）及 Open JTalk 推定结果，部分词缀需按搭配判断。完整出处见随包资料说明。</p></div>');break;
    case 'toggle':{
      g.opts[v]=!g.opts[v];save();document.body.classList.toggle('still',!g.opts.motion);
      const el=$('[data-do="toggle"][data-val="'+v+'"]');el?.setAttribute('aria-checked',String(g.opts[v]));
      if(v==='effects'&&g.opts.effects){unlock();cue('right')}
      if(v==='vibrate'&&g.opts.vibrate&&navigator.vibrate)try{navigator.vibrate(15)}catch{}
      render();break
    }
    case 'rate':g.opts.rate=n;save();settings();break;
    case 'export':download();break;
    case 'import':$('#importer').click();break;
    case 'schedule':go('notebook');notebook='due';render();break;
    case 'tab':notebook=v;keyword='';shown=60;render();break;
    case 'notePractice':startSet(notebook==='due'?'practice':notebook,filtered());break;
    case 'start':begin();break;
    case 'enter':begin(n);break;
    case 'listen':startSet('listen',g.stage.ids.map(id=>g.byId[id]));break;
    case 'dueRun':startSet('review',g.due());break;
    case 'resumeReview':g.state.last=g.slot('review');enterQuiz();break;
    case 'early':startSet('practice',noted('due'));break;
    case 'wrong':case 'favorite':
      if(noted(a).length)startSet(a,noted(a));else {go('notebook');notebook=a;render()}break;
    case 'replayWrong':startSet('wrong',result.wrong.map(id=>g.byId[id]));break;
    case 'flip':flip=g.stage.ids;index=0;flipped=false;go('flip');sayLater('words',flip[0]);break;
    case 'reveal':flipped=true;cue('tap');render();break;
    case 'prevCard':case 'nextCard':{
      index+=a==='nextCard'?1:-1;
      if(index===flip.length){go('home');notify('已浏览本关 '+flip.length+' 个词，可以开始闯关了');break}
      index=Math.max(0,index);flipped=false;stop();render();sayLater('words',flip[index]);break
    }
    case 'skip':case 'prevLearn':case 'learnNext':
      if(!r||r.preview>=r.ids.length)return;
      r.preview=a==='skip'?r.ids.length:Math.max(0,r.preview+(a==='prevLearn'?-1:1));
      cue('tap');enterQuiz();break;
    case 'answer':answer(v);break;
    case 'next':advance();break;
  }
}
document.addEventListener('click',ev=>{
  const btn=ev.target.closest('button[data-do]');
  if(btn&&!btn.disabled&&(!modal.open||modal.contains(btn))){
    action(btn.dataset.do,btn.dataset.val);return;
  }
  if(ev.target===modal){const r=modal.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)closeDialog()}
});
modal.addEventListener('cancel',e=>{e.preventDefault();closeDialog()});
document.addEventListener('input',e=>{if(e.target.id==='search'){keyword=e.target.value;shown=60;refreshList()}});
document.addEventListener('change',e=>{
  if(e.target.id!=='lesson')return;
  const v=Number(e.target.value);stop();
  if(page==='library'){lesson=v;shown=60;refreshList()}else if(page==='examples'){examplesLesson=v;render()}
});
document.addEventListener('keydown',e=>{
  if(e.repeat||paused||waiting||modal.open||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||e.target.matches('input,select,textarea'))return;
  if(e.key==='Escape'){e.preventDefault();back();return}
  if(!['quiz','flip'].includes(page))return;
  let key=e.key.toLowerCase(),to;
  if(/^[1-4a-d]$/.test(key)){
    const i='abcd'.indexOf(key);to=$$('.answer')[i<0?Number(key)-1:i];
  }else if(key===' '||key==='enter'||key==='arrowright'){
    if(e.target.closest('button')&&key!=='arrowright'&&e.target.matches(':focus-visible'))return;
    to=$('[data-do="learnNext"],[data-do="reveal"],[data-do="nextCard"],[data-do="next"]');
  }else if(key==='r')to=$('[data-do="speak"]');
  if(to&&!to.disabled){e.preventDefault();to.click()}
});
let oldColumns=levelCount();
window.addEventListener('resize',()=>{if(oldColumns!==levelCount()&&page==='home'){stageStart=Math.floor(stageStart/levelCount())*levelCount();render()}oldColumns=levelCount()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();clearTimeout(delayTimer)}});
window.addEventListener('pagehide',stop);
setInterval(()=>{
  if(!waiting&&!paused&&!modal.open&&!document.hidden&&['home','review'].includes(page)&&!document.activeElement?.matches('button'))render();
},60000);
function init(payload={}){
  if(payload.external||params.get('storage')==='host')external=true;
  if(payload.state!=null)g.load(payload.state);
  else if(external)g.state=new Trainer(KotobaData,{book:payload.book}).state;
  if([1,2].includes(payload.book))g.select(payload.book,payload.level);
  if(Number.isFinite(payload.volume))volume=Math.max(0,Math.min(1,payload.volume));
  waiting=false;go('home');
}
const API=window.Kotoba={
  version:1,
  getState:()=>g.snapshot(),
  load(state){g.load(state);save();go('home')},
  progress:()=>[g.progress(1),g.progress(2)],
  pause:suspend,resume,back,
  select(book,level){g.select(book,level);save();go('home')},
  setVolume(v){if(Number.isFinite(v)){volume=Math.max(0,Math.min(1,v));sound.volume=volume}}
};
window.addEventListener('message',e=>{
  if((waiting&&e.data?.type!=='init')||!embedded||e.source!==parent||e.origin!==location.origin||e.data?.channel!=='kotoba-v1'||e.data.player!==player)return;
  const {type,data}=e.data;
  try{
    switch(type){
      case 'init':if(waiting){init(data);emit('ready',{progress:API.progress()})}break;
      case 'getState':emit('state',{state:g.snapshot()});break;
      case 'load':API.load(data.state);break;
      case 'back':back();break;
      case 'pause':suspend();break;
      case 'resume':resume();break;
      case 'select':API.select(data.book,data.level);break;
      case 'volume':API.setVolume(data.volume);break;
    }
  }catch{emit('error',{message:'无法载入存档，检查版本或字段后重试。'});if(waiting)view.textContent='存档无法读取，已停止加载。'}
});
if(embedded&&params.get('bridge')==='1'){
  waiting=true;if(params.get('storage')!=='host')restore();
  emit('connected');
}else{restore();init();emit('ready',{progress:API.progress()})}
})();
