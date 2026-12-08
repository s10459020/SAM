from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]/'out'
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
    page=ctx.new_page(); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto((root/'site/index.html').as_uri(),timeout=8000); assert page.locator('section.card').count()==5;assert page.locator('.release').count()==10
    assert page.locator('a[href*="/releases/download/"]').count()==0
    assert page.locator('h1').inner_text()=='SAM 產品官網'; assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print('PASS real Chromium mobile viewport: five components, ten channels, unknown state, no false download or horizontal overflow')
    page.locator('#legacy summary').click(); assert page.locator('a[href="legacy.html#r4-acceptance"]').is_visible();assert page.locator('a[href="maintenance/reset.html"]').is_visible()
    print('PASS legacy/R4/Reset entry links discoverable, separated from normal catalog')
    page.goto((root/'browser-fixture/index.html').as_uri(),timeout=8000);button=page.locator('button[data-payload="copy-bootstrap-test"]');button.wait_for();page.wait_for_function('!document.querySelector("button[data-payload]").disabled');assert page.locator('a[href*="/releases/download/"]').count()==2 # artifact + manifest
    # Force actual clipboard failure path in browser, then verify exact copied source.
    page.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(Error('DENIED'))}})")
    button.click();area=page.locator('#copy-bootstrap-test-area');area.wait_for(state='visible');assert area.input_value()==(root/'SAM-Bootstrap.js').read_text();assert not errors
    print('PASS real browser SHA-256 gated copy and clipboard fallback exact bootstrap bytes')
    b.close()
finally:server.shutdown()
print('3/3 PASS; Chromium mobile viewport, not iOS Safari or Scriptable')
