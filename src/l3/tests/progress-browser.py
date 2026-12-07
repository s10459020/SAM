from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
html=subprocess.check_output(['node','-e',"process.stdout.write(require('./l01/src/native').progressHTML())"],cwd=root).decode()
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,args=['--no-sandbox'])
 for scheme in ['light','dark']:
  page=b.new_page(viewport={'width':390,'height':844},color_scheme=scheme)
  errors=[];network=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('request',lambda r:network.append(r.url))
  page.set_content(html)
  assert page.locator('h1').inner_text()=='SAM 安裝／更新'
  assert page.locator('#bar').get_attribute('value') is None
  keys=['SOURCE','MANIFEST','DOWNLOAD','HASH','COMMIT']
  for n,key in enumerate(keys):
   assert page.evaluate('(key)=>window.stage(key,"")',key) is True
   assert page.locator('#steps li').count()==5
   assert sum(s.startswith('✓ ') for s in page.locator('#steps li').all_text_contents())==n
   assert page.locator('#bar').get_attribute('value') is None
  assert page.evaluate('window.stage("DONE","SAM 已確認安裝")')
  assert page.locator('#bar').get_attribute('value')=='5'
  assert page.locator('#status').inner_text()=='SAM 已確認安裝'
  assert all(s.startswith('✓ ') for s in page.locator('#steps li').all_text_contents())
  assert page.locator('body').evaluate('(b)=>b.scrollWidth<=innerWidth')
  assert not network and not errors
  print('PASS',scheme,'all actual stages + indeterminate progress + done')
  page.close()
 page=b.new_page();page.set_content(html)
 page.evaluate('window.stage("ERROR","<img src=x> HASH")')
 assert page.locator('#status').inner_text()=='<img src=x> HASH' and page.locator('#status img').count()==0
 assert not page.locator('#bar').is_visible()
 print('PASS error displayed as text, no progress success')
 b.close()
