"""Run from repo root with python tests/drive.py after installing Playwright and Chromium."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import os
from playwright.sync_api import sync_playwright

# Inject only into the browser test response. Production has no test controls.
def instrument(route):
    script = route.fetch().text()
    assert 'function tick(t)' in script
    script = script.replace('function tick(t)', """
    window.runDrive = ({seconds, delay, start}) => {
      const advance = n => {for(let i=0;i<n*60;i++)update(1/60)}
      if(delay!=null){ reset(); advance(delay); autoSet(true) }
      if(start){
        reset();[px,pz,yaw,clock]=start;keys.add('go')
      }
      advance(seconds)
      return {px,pz,vel,contacts,inside,seen:roomSeen.size,visited:visited.size,awards:[...awards]}
    }
    function tick(t)""")
    route.fulfill(body=script,content_type='application/javascript')

with ThreadingHTTPServer(('127.0.0.1',0), SimpleHTTPRequestHandler) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
    page=browser.new_page()
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type=="error" and ("WebGL" in msg.text or "Shader" in msg.text) else None)
    if os.getenv('THREE_JS'):
        page.route('**/three.module.js',lambda r:r.fulfill(path=os.environ['THREE_JS'],content_type='application/javascript'))
    page.route('**/game-v10.js*',instrument)
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.wait_for_selector('#drive[data-engine=webgl]')
    def run(seconds=0,**params):
        return page.evaluate('args=>runDrive(args)',dict(seconds=seconds,**params))
    page.keyboard.down('s')
    assert run(1)['pz'] < -14
    page.keyboard.up('s')
    for delay in range(0,24,2):
        result=run(62,delay=delay)
        print(delay,result,flush=True)
        assert result['inside'] and result['contacts']==0 and result['visited']==6
        assert 'roundabout' in result['awards']
        page.locator('#drive-auto').dispatch_event('click')
        assert run(20)['seen']==4
        page.keyboard.press('e')
        assert not run()['inside']
    for start in [(1.7,45,0,12),(-1.7,67,3.14159,12),(-11,54.3,1.5708,0),(11,57.7,-1.5708,0)]:
        r=run(1.6,start=start)
        assert r['vel']==0 and r['contacts']==0
        assert min(abs(r['pz']-47.3),abs(r['pz']-64.7),abs(abs(r['px'])-8.5))<.1
    page.keyboard.press('r')
    assert run()["pz"] == -13
    for w,h in [(1280,720),(390,844)]:
        page.set_viewport_size(dict(width=w,height=h))
        page.wait_for_timeout(500)
        assert page.locator('.hud .help').count()==1
        if os.getenv('SHOT_DIR'):
            page.screenshot(path=f"{os.environ['SHOT_DIR']}/{w}.jpg")
    page.locator('#drive a[href="#standard"]').first.click()
    assert page.url.endswith('#standard')
    # Fresh mobile boot exercises the low-cost shader variant, not just a CSS resize.
    page.reload()
    page.wait_for_selector('#drive[data-engine=webgl]')
    page.wait_for_timeout(500)
    if os.getenv('SHOT_DIR'):
        page.screenshot(path=f"{os.environ['SHOT_DIR']}/mobile.jpg")
    assert not errors,errors
    browser.close()
