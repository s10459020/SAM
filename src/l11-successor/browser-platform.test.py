from pathlib import Path
from playwright.sync_api import sync_playwright
import json
p=Path(__file__).parent
bundle=(p/'built/SAM-native-integration.js').read_text()
managers={v:(p/f'built/manager-async-{v}.js').read_text() for v in ('1.0.0','2.0.0')}
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,args=['--no-sandbox'])
    context=browser.new_context()
    origin='https://sam-l11-storage.invalid/'
    context.route('https://sam-l11-storage.invalid/**',lambda route:route.fulfill(status=200,content_type='text/html',body='<title>isolated successor fixture</title>'))
    page=context.new_page();page.goto(origin)
    result=page.evaluate('''async ({bundle,managers})=>{
      const assert=(v,m)=>{if(!v)throw Error(m)},equal=(a,b,m)=>assert(JSON.stringify(a)===JSON.stringify(b),m+': '+JSON.stringify([a,b]));
      const mod=code=>{const m={exports:{}};new Function('module',code)(m);return m.exports};const S=mod(bundle);
      const enc=s=>Array.from(new TextEncoder().encode(s)),dec=b=>new TextDecoder().decode(Uint8Array.from(b));
      const Data={fromString:s=>({getBytes:()=>enc(s)}),fromBytes:b=>({toRawString:()=>dec(b)})};const net=S.adapters.transport({Request:class{},Data});
      class View{async loadHTML(html,base){assert(this.shouldAllowRequest({url:base}),'ALLOW');assert(!this.shouldAllowRequest({url:'https://other.invalid/'}),'DENY');this.frame=document.createElement('iframe');const done=new Promise(r=>this.frame.onload=r);this.frame.src=base;document.body.append(this.frame);await done}async evaluateJavaScript(code,callback){assert(callback===false,'PRIMITIVE_ONLY');const v=this.frame.contentWindow.eval(code);assert(['string','boolean','number'].includes(typeof v),'RESULT_TYPE');return v}}
      const schedule=(ms,fn)=>{const t=setTimeout(fn,ms);return ()=>clearTimeout(t)};
      const newRPC=()=>S.probeRPC.createNativeRPC(View,S.probeRPC.NAMESPACE,{schedule});const newPlatform=async()=>S.platform.createAsyncPlatform({rpc:await newRPC(),channel:'test',hash:net.hash,encodeText:enc});
      const a=await newPlatform(),b=await newPlatform(),raw=await newRPC();let seq=0;const nonce=()=>String(++seq),cases=[];
      const target=(component,version,code)=>({component,packageId:component==='manager'?'sam':'moneywidget',channel:'test',abi:component==='manager'?'sam-loader/v3-candidate':'sam-app/v2-candidate',version,buildCommit:'a'.repeat(40),sha256:net.hash(enc(code))});
      const pkg=(component,version,code)=>({target:target(component,version,code),bytes:enc(code)});
      const m1=pkg('manager','1.0.0',managers['1.0.0']),m2=pkg('manager','2.0.0',managers['2.0.0']);
      const ap=v=>{const d={component:'app',packageId:'moneywidget',channel:'test',abi:'sam-app/v2-candidate',version:v,buildCommit:'a'.repeat(40)};return pkg('app',v,'module.exports={describe:()=>('+JSON.stringify(d)+'),run:async({data})=>{const b=await data.read();return await data.commit(b,{synthetic:(b.data?.synthetic||0)+1},"app-run-"+b.revision)}}')};
      const load=async s=>mod(dec(await a.readProgram(s)));let closed=false,results=[];const ui={requiresRenderWitness:true,isOpen:()=>!closed,menu:async(s,ready)=>{if(closed)return 'exit';await ready();return 'exit'},result:async s=>results.push(s),progress:async()=>{}};
      const boot=S.bootstrap.createBootstrap({platform:a,loadProgram:load,seedSource:async()=>m1,ui,transport:{},nonce});
      equal(await boot.start(),'EXIT','seed');equal((await a.inspect()).state.manager.confirmed.target.version,'1.0.0','confirmed');cases.push('actual built seed and ready');
      let m=await a.openManager(),other=await b.openManager();const ap1=ap('1.0.0'),rev=(await m.status()).revision;
      const race=await Promise.all([m.changeApp(rev,'moneywidget','INSTALL',ap1.target,ap1.bytes,nonce()),other.changeApp(rev,'moneywidget','INSTALL',ap1.target,ap1.bytes,nonce())]);equal(race.map(x=>x.status).sort(),['COMMITTED','CONFLICT'],'install CAS');cases.push('two actual IDB connections install CAS');
      const entry=S.appEntry.createAppEntry({platform:a,loadProgram:load,appId:'moneywidget'});equal((await entry.start()).status,'COMMITTED','app run');const app=await b.openApp('moneywidget');equal((await app.data.read()).data,{synthetic:1},'app value');cases.push('independent built App Entry and data');
      const old=await a.inspect();try{await raw({kind:'commit',expected:old.revision,raw:'abort',blobs:[{store:'appdata',key:'synthetic-abort',raw:'not-committed'}],abort:true});throw Error('ABORT_ACCEPTED')}catch(e){assert(String(e).includes('TX_ABORTED'),'ABORT '+e)}equal((await b.inspect()).revision,old.revision,'abort head');equal(await raw({kind:'blob',store:'appdata',key:'synthetic-abort'}),null,'abort blob');cases.push('real multi-store abort');
      equal((await m.adopt((await m.status()).revision,m2.target,m2.bytes,nonce())).status,'COMMITTED','adopt');closed=true;const pending=await a.inspect();equal(await boot.start(),'DEFERRED','close before ready');equal(await a.inspect(),pending,'pending preserved');closed=false;equal(await boot.start(),'EXIT','confirm after reopen');equal((await a.inspect()).state.manager.confirmed.target.version,'2.0.0','new version');equal(results,[],'no restore prompt');cases.push('close/reopen and real IDB confirmation');
      m=await a.openManager();const ap2=ap('2.0.0');equal((await m.changeApp((await m.status()).revision,'moneywidget','UPDATE',ap2.target,ap2.bytes,nonce())).status,'COMMITTED','app update');try{await app.data.read();throw Error('STALE_ACCEPTED')}catch(e){assert(String(e).includes('STALE_APP'),'STALE '+e)}equal((await entry.start()).status,'COMMITTED','updated app run');equal((await (await b.openApp('moneywidget')).data.read()).data,{synthetic:2},'preserved');cases.push('App version fence and retained data');
      const c=await newPlatform();equal((await c.openManager().then(m=>m.status())).identity.version,'2.0.0','fresh view manager');equal((await (await c.openApp('moneywidget')).data.read()).data,{synthetic:2},'fresh view data');cases.push('new view reads committed version and data');
      return {cases,revision:(await c.inspect()).revision};
    }''',{'bundle':bundle,'managers':managers})
    assert len(result['cases'])==7,result
    for case in result['cases']: print('PASS '+case)
    print('7/7 actual Chromium successor integration; not Scriptable runtime')
    browser.close()
