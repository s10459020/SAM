from pathlib import Path
import hashlib,json,sys
p=Path(__file__).parent;out=p/'built';out.mkdir(exist_ok=True)
commit=sys.argv[1];assert len(commit)==40 and all(c in '0123456789abcdef' for c in commit)
sha=lambda b:hashlib.sha256(b).hexdigest()
def bundle(names,entry,root=p):
 return 'const modules={'+','.join(json.dumps('./'+n)+':(module,exports,require)=>{\n'+(root/(n+'.js')).read_text()+'\n}' for n in names)+'};\nconst cache={};function require(k){if(!cache[k]){const m={exports:{}};cache[k]=m;modules[k](m,m.exports,require)}return cache[k].exports}\n'+entry+'\n'
identity={'component':'manager','packageId':'sam','channel':'test','abi':'sam-loader/v3-candidate','version':'1.0.0','buildCommit':'cd703fcf578752bd3649517b0c6f5441a6403c58'}
code=bundle(['source-v3','manager-async'],'module.exports=require("./manager-async").createManager('+json.dumps(identity)+');')
packages={'manager':{'target':{**identity,'sha256':sha(code.encode()),'delivery':'bundled-synthetic-test','sourceRepository':'s10459020/SAM','sourceBase':'8101ba867f1c1eaf21b21ef7f95aae12c7d934cf'},'code':code}}
(out/'manager.js').write_text(code)
runtime=['core','platform','async-platform','bootstrap-async','app-entry-async','revision-rpc','sha256','native-ui','native-test-host']
entry=bundle(runtime+['independent-app'],'await require("./independent-app").launchApp({module,FileManager,Data,UUID,config,args,Alert,ListWidget,Script,WebView,Timer,Color,Font,Size,Rect,Point,Path,DrawContext}).catch(async e=>{if(config.runsInWidget){const w=new ListWidget();w.addText("MoneyWidget 安全停止");w.addText(String(e.message).slice(0,100));Script.setWidget(w)}else{const a=new Alert();a.title="MoneyWidget 安全停止";a.message=String(e.message);a.addAction("關閉");await a.presentAlert()}}).finally(()=>Script.complete());')
(out/'MoneyWidget.js').write_text(entry)
raw=bundle(runtime+['independent-entry','remote-app-source','remote-manager-host','manager-ui-v8','product-dispatch-v8'],'await require("./product-dispatch-v8").launch({module,FileManager,Data,UUID,config,args,Alert,ListWidget,Script,WebView,Timer,Safari,Request,samUpdate:typeof samUpdate==="function"?samUpdate:undefined},'+json.dumps(packages,ensure_ascii=False,separators=(',',':'))+','+json.dumps(entry,ensure_ascii=False,separators=(',',':'))+');').encode()
(out/'module.js').write_bytes(raw)
(out/'module-manifest.json').write_text(json.dumps({'schema':'sam-test-module/v1','scope':'synthetic-test-only','abi':'sam-test-loader/v1','version':8,'sourceCommit':commit,'bytes':len(raw),'sha256':sha(raw)},indent=2)+'\n')

# Build the stable startup entry with an exact v6 seed; retain v4 cached recovery.
seed=json.dumps({'m':json.loads((out/'module-manifest.json').read_text()),'code':raw.decode()},ensure_ascii=False,separators=(',',':'))
loader=(p/'fixed-loader-v2.js').read_text();hashsrc=(p/'sha256.js').read_text()
script='"use strict";\nconst hashModule={exports:{}};((module)=>{\n'+hashsrc+'\n})(hashModule);\nconst fixed={exports:{}};((module)=>{\n'+loader+'\n})(fixed);\nconst seed='+seed+';\nawait fixed.exports.launch({module,WebView,Timer,Request,Data,FileManager,UUID,importModule,config,Script,ListWidget,Pasteboard,Alert,Safari:typeof Safari==="undefined"?undefined:Safari,args:typeof args==="undefined"?undefined:args},hashModule.exports.sha256,seed).catch(async e=>{if(config.runsInWidget){const w=new ListWidget();w.addText("SAM 安全停止");w.addText(String(e.message).slice(0,100));Script.setWidget(w)}else{const a=new Alert();a.title="SAM 啟動／更新停止";a.message=String(e.message)+"\\n請使用專用恢復入口。";a.addAction("關閉");await a.presentAlert()}}).finally(()=>Script.complete());\n'
(out/'fixed-SAM.js').write_text(script)
b=(out/'fixed-SAM.js').read_bytes();(out/'fixed-SAM.manifest.json').write_text(json.dumps({'schema':'sam-l11-acceptance/v1','scope':'synthetic-test-only','sourceCommit':commit,'bytes':len(b),'sha256':sha(b)},indent=2)+'\n')
