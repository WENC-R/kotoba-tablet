"""Full interaction smoke test. Run with Python Playwright, Chromium and the local HTTP server."""
from pathlib import Path
import tempfile,os,shutil,json
from playwright.sync_api import sync_playwright
base=os.environ.get('KOTOBA_URL','http://127.0.0.1:8765/')
out=Path(os.environ.get('KOTOBA_SHOTS',tempfile.mkdtemp()))
out.mkdir(exist_ok=True,parents=True)
errors=[]
def check(f):
    m=f.evaluate('''() => ({diff:document.documentElement.scrollWidth-innerWidth, width:innerWidth, height:innerHeight,
      dialogs:[...document.querySelectorAll('dialog[open] .sheetBody')].map(e=>e.scrollWidth-e.clientWidth)})''')
    assert m['diff']<=1 and not any(x>1 for x in m['dialogs']),m
def shot(name):
    page.wait_for_timeout(410);page.screenshot(path=str(out/(name+'.png')))
def click(a,v=None,f=None):
    f=f or page
    q='[data-do="'+a+'"]'+('' if v is None else '[data-val="'+str(v)+'"]')
    f.locator(q).first.click(timeout=3600)
def state(f):
    return f.evaluate('Kotoba.getState()')
def current(f):
    s=state(f);return s['runs'][s['last']]
def sound(f,part):
    f.wait_for_function('part=>{let a=document.getElementById("sound");return a.currentSrc.includes(part)&&a.currentTime>0&&!a.error}',arg=part,timeout=4400)
def fast(f):
    rounds=f.evaluate('''()=>{
      let n=0;
      while(document.querySelector('.quizBody')&&n<80){
        const s=Kotoba.getState(),r=s.runs[s.last];
        if(!r.answer)document.querySelector('.answer[data-val="'+r.queue[0].id+'"]').click();
        document.querySelector('[data-do=next]').click();n++;
      }
      return n;
    }''')
    assert 0<rounds<80
def resize(w,h):
    page.set_viewport_size(dict(width=w,height=h));page.wait_for_timeout(80);check(page)
with sync_playwright() as pw:
    path=os.environ.get('CHROMIUM',shutil.which('chromium'))
    b=pw.chromium.launch(executable_path=path,args=['--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':1024,'height':768})
    page.set_default_timeout(3700)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:errors.append(str(r.status)+' '+r.url) if r.status>=400 else None)
    page.goto(base+'app/');assert '786' in page.inner_text('.eyebrow');shot('front')
    for w,h in [(1280,828),(1024,600),(900,540),(810,560),(750,520),(680,425),(568,360),(390,844),(320,580)]:
        resize(w,h)
    click('levels');check(page);click('stage',56);check(page);click('setStart',56)
    assert '56' in page.inner_text('.current')
    click('book');click('chooseBook',1)
    assert '783' in page.inner_text('.eyebrow')
    click('book');click('chooseBook',2)
    assert '56' in page.inner_text('.current')
    click('levels');click('stage',1);click('setStart',1)
    click('flip');click('reveal');assert '看' in page.inner_text('.meaning');click('nextCard');click('leave')
    resize(1024,768)
    click('start');sound(page,'26-01.mp3');click('fav');assert state(page)['favorites']['26-01']
    click('sentence','26-01X');sound(page,'26-01X.mp3')
    click('learnNext');click('leave');page.reload();click('start')
    assert current(page)['preview']==1
    click('skip');r=current(page);assert len(r['queue'])==18
    q=r['queue'][0];bad=next(k for k in q['choices'] if k!=q['id'])
    click('answer',bad);assert page.locator('.incorrect').count()==1
    assert page.locator('.compare .audioBtn').count()==2
    assert '10 分钟' in page.inner_text('.feedback');shot('wrong')
    click('speak',bad);sound(page,bad+'.mp3')
    resize(375,710);shot('wrongSmall');resize(820,525);shot('wrongTablet')
    click('leave');page.reload();click('start');assert current(page)['answer']==bad
    click('next');assert current(page)['queue'][2]['id']==q['id']
    resize(1024,720)
    for i in range(3):
        q1=current(page)['queue'][0]
        if i==2:assert '再来一次' in page.inner_text('.qLabel')
        page.keyboard.press(str(q1['choices'].index(q1['id'])+1))
        assert page.locator('.correct').count()==1
        if i==2:
            assert '3 连击' in page.inner_text('.combo')
            assert '这次答对了' in page.inner_text('.feedback');shot('right')
        click('next')
    fast(page)
    assert '第 1 关' in page.inner_text('.victory') and '95%' in page.inner_text('.scoreRow')
    assert '今日目标达成' in page.inner_text('.goalWon')
    assert page.locator('.wrongList .wordRow').count()==1;shot('result')
    assert '9' in page.inner_text('.newCards')
    click('newCards');assert page.locator('#modal .wordRow').count()==9;click('dismiss')
    click('replayWrong');fast(page);assert page.locator('.newCards').count()==0;click('review')
    assert '10 分钟' in page.inner_text('.reviewLead')
    click('schedule');assert page.locator('.wordRow').count()==9
    click('tab','favorite');assert page.locator('.wordRow').count()==1
    click('nav','library');page.fill('#search','みます');assert page.locator('.wordRow').count()>0
    click('word','26-01');check(page);click('dismiss')
    page.select_option('select','26');page.fill('#search','');assert page.locator('.wordRow').count()>10
    click('nav','stats');assert '95%' in page.inner_text('.statTiles')
    click('collectedBook',2);assert page.locator('.wordRow').count()==9
    click('filterCollected');assert page.locator('.wordRow').count()==60
    click('home');click('listen');assert current(page)['queue'][0]['type']=='sound'
    sound(page,current(page)['queue'][0]['id']+'.mp3');click('answer','?');assert '一起记一下' in page.inner_text('.feedback')
    click('leave');click('resumeReview');assert current(page)['answer']=='?';fast(page)
    click('home');click('examples');page.select_option('#lesson','50')
    click('hideCn');assert page.locator('.exampleRow small').count()==0
    click('loop');sound(page,'50-');assert '停止' in page.inner_text('[data-do=loop]')
    click('loop');assert page.eval_on_selector('#sound','el=>el.paused')
    click('home');click('settings');click('toggle','autoNext');click('rate','0.75')
    with page.expect_download() as downloaded:click('export')
    backup=downloaded.value.path().read_bytes();assert json.loads(backup)['opts']['autoNext']
    page.locator('#importer').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':b'{}'})
    page.get_by_text('未能识别存档',exact=False).wait_for()
    page.locator('#importer').set_input_files({'name':'save.json','mimeType':'application/json','buffer':backup})
    click('confirm');assert state(page)['opts']['rate']==0.75
    click('start');click('skip');click('answer',current(page)['queue'][0]['id'])
    page.wait_for_function('()=>!document.querySelector(".feedback")',timeout=9000)
    click('answer','?');page.wait_for_timeout(2700);assert current(page)['answer']=='?'
    assert not errors,errors
    print('PASS home, stage selection, flip, native MP3 playback, replay, quiz, retry, review, settings, save export/import, auto advance',flush=True)
    page.goto(base+'app/example.html');resize(1160,820)
    page.wait_for_function('()=>document.querySelector("#status").innerText.includes("已连接")')
    frame=page.frames[1];check(frame);shot('tablet')
    click('start',f=frame);click('skip',f=frame);click('answer','?',frame)
    page.wait_for_function('()=>document.querySelector("#status").innerText.includes("重练")')
    assert frame.evaluate("localStorage.getItem('kotoba.community.v1.player1')")==None
    page.evaluate("tablet.pause()");page.wait_for_timeout(180)
    frame.evaluate("document.querySelector('[data-do=next]').click()");assert current(frame)['answer']=='?'
    page.evaluate('tablet.resume();tablet.setVolume(0.35)')
    frame.wait_for_function("()=>document.querySelector('#sound').volume===0.35")
    page.click('#leave');assert len(page.frames)==1
    page.click('#open');page.wait_for_function("()=>tablet.progress()!==null")
    frame=page.frames[1];click('start',f=frame);assert current(frame)['answer']=='?'
    fast(frame);page.wait_for_function("()=>document.querySelector('#total').innerText.includes('1')")
    page.evaluate('tablet.select(2,1)');click('start',f=frame);click('skip',f=frame)
    fast(frame);assert '满星' in frame.inner_text('.victory')
    page.evaluate('tablet.back()');click('quit',f=frame)
    page.wait_for_function('()=>!document.querySelector("iframe")')
    assert '1' in page.inner_text('#total')
    page.reload();page.wait_for_function("()=>tablet.progress()?.[1].completed===1")
    assert page.evaluate('tablet.getState().stars["2:1"]')==3
    assert page.evaluate('JSON.parse(localStorage.getItem("sample.player1.japanese.community.rewards")).length')==1
    assert not errors,errors
    print('PASS iframe, host save, pause, volume, close/reopen, first clear, reward de-duplication, reload')
    b.close()
