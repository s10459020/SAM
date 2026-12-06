"""Exercise real Chromium clipboard with secure localhost; failure never reports success."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
import threading,sys,os,hashlib
root=Path(sys.argv[1]).resolve(); exact=(root/'SAM.js').read_bytes();page_bytes=(root/'index.html').read_bytes()
class Handler(SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path=='/corrupt.html':
   # Alter the embedded data, not the asserted digest or byte count.
   import re
   data=re.sub(rb'(encoded=")([A-Za-z0-9+/])',lambda m:m[1]+(b'B' if m[2]==b'A' else b'A'),page_bytes,count=1);assert data!=page_bytes
   self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.end_headers();self.wfile.write(data);return
  super().do_GET()
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('SAM_CHROMIUM') or None,headless=True,args=['--no-sandbox']);c=b.new_context(viewport={'width':390,'height':844},permissions=['clipboard-read','clipboard-write']);pg=c.new_page();pg.goto(url+'/index.html');pg.wait_for_function("!document.querySelector('#copy').disabled");assert '完整原件已驗證' in pg.locator('#status').inner_text();assert pg.locator('body').evaluate('(b)=>b.scrollWidth<=innerWidth');print('PASS 1 full byte/hash verification and mobile width')
  pg.locator('#copy').click();pg.wait_for_function("document.querySelector('#status').textContent.includes('已複製完整')");assert pg.evaluate('navigator.clipboard.readText()').encode()==exact;print('PASS 2 actual clipboard exact bytes')
  with pg.expect_download() as d: pg.locator('#download').click()
  assert Path(d.value.path()).read_bytes()==exact;print('PASS 3 exact downloadable SAM.js')
  pg.evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(Error('blocked'))}})");pg.locator('#copy').click();pg.wait_for_function("!document.querySelector('#code').hidden");assert pg.locator('#code').input_value().encode()==exact;assert '未宣稱複製成功' in pg.locator('#status').inner_text();print('PASS 4 clipboard rejection + full manual fallback')
  pg.goto(url+'/corrupt.html');pg.wait_for_function("document.querySelector('#status').textContent.includes('驗證失敗')");assert pg.locator('#copy').is_disabled() and pg.locator('#download').get_attribute('href') is None;print('PASS 5 corrupt code fails closed');b.close()
finally:server.shutdown()
