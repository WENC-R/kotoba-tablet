/* Same-origin game adapter. Load as a classic script inside the app directory. */
(function(root){
  'use strict';
  const base=document.currentScript?.src||document.baseURI;
  const channel='kotoba-v1';
  function mount(target,options={}){
    const box=typeof target==='string'?document.querySelector(target):target;
    if(!box||typeof box.append!=='function')throw new Error('找不到游戏平板容器');
    const {player='default',storage='local',state,book,level,volume}=options;
    const external=storage==='host';
    if(typeof player!=='string'||!/^[A-Za-z0-9._-]{1,80}$/.test(player))throw new Error('无效的玩家标识');
    if(!['local','host'].includes(storage))throw new Error('存档模式需要为 local 或 host');
    if(external&&typeof options.onSave!=='function')throw new Error('游戏管理存档时，请提供 onSave');
    const url=new URL(options.src||'index.html',options.src?document.baseURI:base);
    if(url.origin!==location.origin||url.protocol==='file:'||url.origin==='null')throw new Error('请从同源的 HTTP(S) 站点加载平板页面');
    Object.entries({embed:'1',bridge:'1',player,storage}).forEach(([k,v])=>url.searchParams.set(k,v));
    const frame=document.createElement('iframe');
    frame.title='词岛日语';
    frame.setAttribute('allow','autoplay');
    frame.style.cssText='display:block;width:100%;height:100%;border:0;background:#f4f8fc;';
    let closed=false,online=false,resolve,reject,failed=false;
    const ready=new Promise((yes,no)=>{resolve=yes;reject=no});
    ready.catch(()=>{}); // The host may use callbacks instead.
    const queue=[];
    const post=(type,data={})=>{
      if(closed||failed)return;
      if(type!=='init'&&!online){queue.push([type,data]);return}
      frame.contentWindow.postMessage({channel,player,type,data},url.origin);
    };
    const error=message=>{
      const err=new Error(message);
      if(!online){clearTimeout(timer);failed=true;reject(err)}
      options.onError?.(err);
    };
    const timer=setTimeout(()=>error('平板加载超时，请检查 app 路径和脚本'),15000);
    function receive(e){
      if(closed||failed||e.source!==frame.contentWindow||e.origin!==url.origin||
        e.data?.channel!==channel||e.data.player!==player)return;
      const {type,data}=e.data;
      if(type==='connected'){
        if(!online)post('init',{external,state,book,level,volume});
        return;
      }
      if(type==='error'){error(data.message);return}
      if(type==='ready'){
        clearTimeout(timer);online=true;
        for(const [cmd,payload] of queue.splice(0))post(cmd,payload);
        resolve(data.progress);options.onReady?.(data.progress);return;
      }
      if(!online)return;
      switch(type){
        case 'save':options.onSave?.(data.state);break;
        case 'answer':options.onAnswer?.(data);break;
        case 'complete':options.onComplete?.(data);break;
        case 'close':options.onClose?.(data.state);break;
      }
    }
    function getState(){
      if(!online||closed)throw new Error('请在平板就绪、尚未销毁时读取存档');
      return frame.contentWindow.Kotoba.getState();
    }
    function destroy(){
      if(closed)return;
      const last=online?frame.contentWindow?.Kotoba?.getState():undefined;
      closed=true;clearTimeout(timer);queue.length=0;
      if(!online)reject(new Error('平板在加载结束前被关闭'));
      window.removeEventListener('message',receive);
      frame.remove();
      return last;
    }
    window.addEventListener('message',receive);
    frame.src=url.href;
    box.append(frame);
    return {ready,frame,getState,destroy,
      progress:()=>online&&!closed?frame.contentWindow.Kotoba.progress():null,
      load:state=>post('load',{state}), select:(book,level)=>post('select',{book,level}),
      pause:()=>post('pause'),resume:()=>post('resume'),back:()=>post('back'),
      setVolume:volume=>post('volume',{volume})};
  }
  root.KotobaTablet=Object.freeze({version:1,mount});
})(window);
