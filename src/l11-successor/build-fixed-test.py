from pathlib import Path
import hashlib,json,sys
p=Path(__file__).parent; out=p/'built'
commit=sys.argv[1]; seed_commit=commit
# The exact existing synthetic acceptance artifact is supplied from a pinned R7 build.
source_code=(out/'SAM-acceptance.js').read_text()
for old,new in [('update:require("./test-update-assist").assist','update:undefined'),('.finally(()=>Script.complete());',';')]:
    assert source_code.count(old)==1, old
    source_code=source_code.replace(old,new)
raw=source_code.encode()
sha=lambda b:hashlib.sha256(b).hexdigest()
meta={'schema':'sam-test-module/v1','scope':'synthetic-test-only','abi':'sam-test-loader/v1','version':1,'sourceCommit':seed_commit,'bytes':len(raw),'sha256':sha(raw)}
(out/'module.js').write_bytes(raw);(out/'module-manifest.json').write_text(json.dumps(meta,indent=2)+'\n')
source=(p/'fixed-test-loader.js').read_text();hashsrc=(p/'sha256.js').read_text()
seed=json.dumps({'m':meta,'code':raw.decode()},ensure_ascii=False,separators=(',',':'))
script='"use strict";\nconst hashModule={exports:{}};((module)=>{\n'+hashsrc+'\n})(hashModule);\nconst fixed={exports:{}};((module)=>{\n'+source+'\n})(fixed);\nconst seed='+seed+';\nawait fixed.exports.launch({module,WebView,Timer,Request,Data,FileManager,UUID,importModule,config,Script,ListWidget,Pasteboard,Alert,Safari:typeof Safari==="undefined"?undefined:Safari,args:typeof args==="undefined"?undefined:args},hashModule.exports.sha256,seed).catch(async e=>{if(config.runsInWidget){const w=new ListWidget();w.addText("SAM Test stopped");w.addText(String(e.message).slice(0,100));Script.setWidget(w)}else{const a=new Alert();a.title="SAM Test 更新／啟動停止";a.message=String(e.message);a.addAction("關閉");await a.presentAlert()}}).finally(()=>Script.complete());\n'
(out/'fixed-SAM.js').write_text(script)
b=(out/'fixed-SAM.js').read_bytes();(out/'fixed-SAM.manifest.json').write_text(json.dumps({'schema':'sam-l11-acceptance/v1','scope':'synthetic-test-only','sourceCommit':commit,'bytes':len(b),'sha256':sha(b)},indent=2)+'\n')
