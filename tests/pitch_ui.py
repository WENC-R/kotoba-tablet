"""Mobile and landscape checks for the locally served learning module."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from tempfile import mkdtemp
import os,shutil
base=os.environ.get('KOTOBA_URL','http://127.0.0.1:8765/')
shots=Path(os.environ.get('KOTOBA_SHOTS',mkdtemp()))
shots.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM',shutil.which('chromium')))
    p=b.new_page(viewport={'width':390,'height':780},has_touch=True)
    issues=[]
    p.on('pageerror',lambda e:issues.append(str(e)))
    p.set_default_timeout(5300)
    p.goto(base+'app/')
    def tap(name):
        p.locator('[data-do="'+name+'"]').first.tap()
    def screenshot(label):
        p.wait_for_timeout(240);p.screenshot(path=str(shots/(label+'.png')))
    def nooverflow():
        sizes=p.evaluate('''() => [document.documentElement.scrollWidth-innerWidth,
            ...Array.from(document.querySelectorAll(".sheetBody,.face,.pitchMain,.feedback")).map(el=>el.scrollWidth-el.clientWidth)]''')
        assert max(sizes)<2,sizes
    tap('start');nooverflow()
    assert p.locator('rt').all_text_contents()==['み','み']
    assert p.locator('.mora.fall').inner_text()=='ま'
    assert p.locator('.mora.high .pitchRise').count()==1
    screenshot('accent-mobile')
    p.locator('.toneHelp summary').tap();assert p.locator('.toneGuide').is_visible()
    p.locator('.toneHelp summary').tap()
    p.set_viewport_size({'width':960,'height':650});nooverflow();screenshot('accent-tablet')
    tap('settings');p.locator('[data-val=pitch]').tap();tap('dismiss')
    assert not p.locator('.pitch,rt').count()
    tap('settings');p.locator('[data-val=pitch]').tap();tap('dismiss')
    tap('skip')
    assert not p.locator('.quizBody .pitch').count()
    p.evaluate("""()=>{const s=Kotoba.getState(),q=s.runs[s.last].queue[0];document.querySelector('.answer[data-val="'+q.choices.find(x=>x!==q.id)+'"]').click()}""")
    assert p.locator('.compare .pitch').count()==2
    p.set_viewport_size({'width':320,'height':676});nooverflow()
    tap('leave')
    p.locator('nav [data-val=library]').tap();nooverflow()
    for i in [26,40,1,2,17,23,43,46,47]:
        p.locator('[data-do=libraryBook][data-val="%d"]'%(1 if i<26 else 2)).tap()
        p.select_option('#lesson',str(i));nooverflow()
    p.locator('[data-do=libraryBook][data-val="2"]').tap()
    p.select_option('#lesson','26')
    p.locator('[data-do=word][data-val="26-08"]').tap();nooverflow()
    assert p.locator('#modal .toneGroup').count()==2
    tap('dismiss')
    p.locator('[data-do=word][data-val="26-19"]').tap();nooverflow()
    assert '随搭配变化' in p.locator('#modal .toneBadge').inner_text()
    tap('dismiss')
    assert not issues,issues
    print('PASS iPhone-size ruby and accent steps, hide/reveal, both answers, long terms, context and multi-phrases')
    b.close()
