"""Optional screenshot check with a fresh browser session."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from tempfile import mkdtemp
import os,shutil

art=Path(os.environ.get('KOTOBA_SHOTS',mkdtemp()))
art.mkdir(exist_ok=True,parents=True)
with sync_playwright() as p:
    path=os.environ.get('CHROMIUM',shutil.which('chromium'))
    b=p.chromium.launch(executable_path=path)
    page=b.new_page(viewport={'width':1180,'height':820},device_scale_factor=1)
    page.goto(os.environ.get('KOTOBA_URL','http://127.0.0.1:8765/')+'app/')
    def shot(s):
        page.wait_for_timeout(350)
        page.screenshot(path=str(art/(s+'.png')))
    shot('big')
    for w,h in [(840,560),(390,844),(1024,768)]:
        page.set_viewport_size(dict(width=w,height=h));shot(str(w))
    page.click('[data-do=start]');shot('learn')
    page.click('[data-do=skip]');shot('quiz')
    page.locator('.answer').first.click();shot('answered')
    page.set_viewport_size(dict(width=375,height=690));shot('smallquiz')
    b.close()
    print(art)
