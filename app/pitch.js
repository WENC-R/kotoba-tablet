/* Tokyo pitch accent. Each phrase stores [moraCount, mainDownstep, ...variants].
   A downstep of zero denotes heiban, never an unknown reading. */
(function(root, factory){
  const tools=factory();
  if(typeof module!=='undefined'&&module.exports)module.exports=tools;
  else root.KotobaPitch=tools;
})(globalThis,()=>{
  'use strict';
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const split=text=>text.match(/.[ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ]|./gu)||[];
  const label=(n,d)=>!d?'平板型':d===1?'头高型':d===n?'尾高型':'中高型';
  const unit=d=>d===0?'⓪':d<=20?String.fromCodePoint(0x245f+d):String(d);
  const high=(i,d)=>d===1?i===0:i>=1&&(d===0||i<d);
  function describe(part){
    const {beats,drop}=part;
    if(drop===0)return '无降调，后接助词时仍读高音';
    return '第 '+drop+' 拍「'+beats[drop-1]+'」后下降'+(drop===beats.length?'，后接助词读低音':'');
  }
  function phrases(pitch){
    if(!pitch?.phrases?.length)return [];
    const kana=split(pitch.reading);
    const out=[];
    let k=0;
    for(const [n,d,...more] of pitch.phrases){
      if(!Number.isInteger(n)||n<1||![d,...more].every(x=>Number.isInteger(x)&&x>=0&&x<=n))return [];
      out.push({beats:kana.slice(k,k+n),drop:d,more});k+=n;
    }
    return k===kana.length?out:[];
  }
  function plot(part,full){
    const {beats,drop}=part;
    const notes=beats.map((beat,i)=>{
      const cls=high(i,drop)?'high':'low';
      const rise=i===1&&drop!==1?' rise':'';
      const fall=i+1===drop?' fall':'';
      return '<span class="mora '+cls+rise+fall+'">'+(rise?'<i class="pitchRise"></i>':'')+escape(beat)+'</span>';
    }).join('');
    const hint=beats.join('')+'，'+drop+' 型，'+describe(part);
    return '<span class="toneGroup" title="'+escape(hint)+'" role="img" aria-label="'+escape(hint)+'">'+
      '<span class="contour" lang="ja" aria-hidden="true">'+notes+'</span>'+
      '<span class="toneBadge" lang="zh-CN" aria-hidden="true">'+unit(drop)+(full?' '+label(beats.length,drop):'')+'</span></span>';
  }
  function graph(w,full=false){
    const p=w.pitch;
    if(!p)return escape(w.kana);
    const parts=phrases(p);
    if(!parts.length){
      const hint=p.source==='context'?'随搭配变化':'声调待核';
      return '<span class="pitch neutral"><span lang="ja">'+escape(w.kana)+'</span><span class="toneBadge" lang="zh-CN">'+hint+'</span></span>';
    }
    return '<span class="pitch '+(full?'pitchMain':'pitchMini')+'">'+parts.map(x=>plot(x,full)).join('')+'</span>';
  }
  function explanation(w){
    const p=w.pitch;
    if(!p)return '';
    const parts=phrases(p);
    const mark=p.source==='context'?'词缀或句型需连同前后词一起判断。':p.source==='unconfirmed'?'还没有核实这个读法的固定声调。':'';
    const title=mark||(parts.length===1?describe(parts[0]):'分成 '+parts.length+' 个音组，分别标调');
    const source=p.source==='kanjium'?'Kanjium 词典':p.source==='openjtalk'?'Open JTalk 推定':'分词读法参考';
    const extra=parts.map(part=>{
      const others=part.more.map(d=>'<span class="variant">另读 '+plot({...part,drop:d},false)+'</span>').join('');
      return (parts.length>1?'<span class="rule">'+escape(part.beats.join(''))+'　'+escape(describe(part))+'</span>':'')+others;
    }).join('');
    const note=p.source==='openjtalk'?' · 推定':'';
    return '<details class="toneHelp"><summary>'+escape(title)+note+' <span aria-hidden="true">?</span></summary>'+
      '<div class="toneGuide">'+extra+
      '<span>蓝线高低表示音高，橙色竖线表示降调。圈内数字标出降调前的最后一拍，⓪ 表示平板型。</span>'+
      '<span>「きょ」合为一拍，「っ」「ん」「ー」各占一拍。词条有多种读法时，图示跟随主读音。</span>'+
      (parts.length?'<span>东京式声调参考 · '+source+'。合成朗读的音高可能略有差异。</span>':'')+'</div></details>';
  }
  // Only add ruby when the kana boundaries of the kanji runs are unambiguous.
  function ruby(jp,kana){
    if(jp===kana||!/[一-鿿々]/u.test(jp))return escape(jp);
    if(kana.includes('（')&&!jp.includes('（'))return ruby(jp,kana.split('（')[0]);
    if(/^[０-９]+(?:日|人)$/u.test(jp)&&/^[ぁ-ゖ]+$/u.test(kana))
      return '<ruby>'+escape(jp)+'<rt>'+escape(kana)+'</rt></ruby>';
    if(jp==='４分の１（１／４）'&&kana.startsWith('よんぶんのいち'))return '<ruby>４分の１<rt>よんぶんのいち</rt></ruby>（１／４）';
    if(jp.includes('［')&&!jp.startsWith('［')&&kana.includes('［')){
      const cut=jp.indexOf('［'),k=kana.indexOf('［');
      if(k>0)return ruby(jp.slice(0,cut),kana.slice(0,k))+ruby(jp.slice(cut),kana.slice(k));
    }
    if(jp.includes('、')&&!kana.includes('、')&&!jp.includes('［'))return jp.split('、').map(x=>ruby(x,kana)).join('、');
    const chunks=jp.split(/([一-鿿々]+)/u);
    let pos=0,html='';
    for(let i=0;i<chunks.length;i++){
      const text=chunks[i];
      if(i%2===0){
        if(!kana.startsWith(text,pos))return escape(jp);
        html+=escape(text);pos+=text.length;
      }else{
        const following=chunks[i+1];
        const end=following?kana.indexOf(following,pos+1):kana.length;
        const yomi=kana.slice(pos,end);
        if(end<=pos||!/^([ぁ-ゖァ-ヶー]+)$/u.test(yomi))return escape(jp);
        if(following&&kana.indexOf(following,end+1)>=0&&i+2<chunks.length)return escape(jp);
        html+='<ruby>'+escape(text)+'<rt>'+escape(yomi)+'</rt></ruby>';pos=end;
      }
    }
    return pos===kana.length?html:escape(jp);
  }
  return {phrases,split,high,label,describe,graph,explanation,ruby};
});
