from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import json
r=Path(__file__).resolve().parent.parent
frames=json.loads((r/'evidence/pair-frames.json').read_text())
local=next(f for f in frames if f['phase']=='LOCAL')
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':390,'height':844})
 errors=[];net=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('request',lambda q:net.append(q.url))
 page.set_content((r/'evidence/gui-a.html').read_text())
 page.evaluate('(f)=>window.render(f)',local)
 page.locator('#guiLab summary').click()
 expect(page.locator('#labStatic')).to_be_visible()
 page.locator('#labInput').fill('測試')
 expect(page.locator('#labEcho')).to_have_text('測試')
 page.locator('#labSelect').select_option(label='乙')
 assert page.locator('#labSelect').input_value()=='乙'
 page.locator('#labCheck').check()
 assert page.locator('#labCheck').is_checked()
 page.locator('#labIncrement').click()
 expect(page.locator('#labCount')).to_have_text('1')
 page.locator('#labAsync').click()
 expect(page.locator('#labStatus')).to_have_text('完成')
 assert page.locator('#labProgress').evaluate('(e)=>e.value')==3
 page.locator('#labEnd').scroll_into_view_if_needed()
 assert page.locator('#labEnd').evaluate('(e)=>e.parentElement.scrollTop')>0
 page.locator('[data-action=GUI_PROBE]').click()
 assert page.evaluate('window.takeEvent()')['action']=='GUI_PROBE'
 f=dict(local,labAck=1)
 page.evaluate('(f)=>window.render(f)',f)
 expect(page.locator('#labAck')).to_have_text('主機回應 1')
 expect(page.locator('#labCount')).to_have_text('1')
 assert not net and not errors
 page.set_content((r/'evidence/gui-a.html').read_text())
 page.evaluate('(f)=>window.render(f)',dict(local,manager=dict(local['manager'],channel='official'),actions=['REFRESH','EXIT']))
 assert page.locator('#guiLab').count()==0
 print('PASS GUI lab static/input/select/check/count/async/scroll/bridge/official isolation')
 b.close()
