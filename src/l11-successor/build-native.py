from pathlib import Path
import json
p=Path(__file__).parent
out=p/'built';out.mkdir(exist_ok=True)
def bundle(names,entry):
 return 'const modules={'+','.join(json.dumps('./'+n)+':(module,exports,require)=>{\n'+(p/(n+'.js')).read_text()+'\n}' for n in names)+'};\nconst cache={};function require(k){if(!cache[k]){const m={exports:{}};cache[k]=m;modules[k](m,m.exports,require)}return cache[k].exports}\n'+entry
for version in ['1.0.0','2.0.0']:
 identity={'component':'manager','packageId':'sam','channel':'test','abi':'sam-loader/v3-candidate','version':version,'buildCommit':'a'*40}
 (out/('manager-async-'+version+'.js')).write_text(bundle(['source-v3','manager-async'],'module.exports=require("./manager-async").createManager('+json.dumps(identity)+');\n'))
# This exports the product integration only. It intentionally cannot launch or enable an unqualified DB.
(out/'SAM-native-integration.js').write_text(bundle(['core','platform','async-platform','bootstrap-async','app-entry-async','source-v3','idb-transaction','native-rpc','sha256','native-adapters','native-ui','native-candidate','legacy-inventory','acceptance-batch','acceptance-entry'],'module.exports={platform:require("./async-platform"),bootstrap:require("./bootstrap-async"),appEntry:require("./app-entry-async"),source:require("./source-v3"),adapters:require("./native-adapters"),probeRPC:require("./native-rpc"),candidate:require("./native-candidate"),acceptance:require("./acceptance-entry"),batch:require("./acceptance-batch"),legacy:require("./legacy-inventory")};\n'))

# A separately installable, synthetic-only acceptance Loader. Never auto-promote.
import hashlib,sys
commit=sys.argv[1] if len(sys.argv)>1 else 'a'*40
def package(component,version,source):
    raw=source.encode()
    return {'target':{'component':component,'packageId':'sam' if component=='manager' else 'moneywidget','channel':'test','abi':'sam-loader/v3-candidate' if component=='manager' else 'sam-app/v2-candidate','version':version,'buildCommit':commit,'sha256':hashlib.sha256(raw).hexdigest()},'bytes':list(raw)}
pkgs={}
for i,v in enumerate(('1.0.0','2.0.0'),1):
    identity={'component':'manager','packageId':'sam','channel':'test','abi':'sam-loader/v3-candidate','version':v,'buildCommit':commit}
    source=bundle(['source-v3','manager-async'],'module.exports=require("./manager-async").createManager('+json.dumps(identity)+');\n')
    pkgs['manager'+str(i)]=package('manager',v,source)
    identity={'component':'app','packageId':'moneywidget','channel':'test','abi':'sam-app/v2-candidate','version':v,'buildCommit':commit}
    source='module.exports={describe:()=>('+json.dumps(identity)+'),run:async({data,fixtureOnly,run,phase})=>{if(fixtureOnly!==true)throw Error("FIXTURE_ONLY");const b=await data.read();return data.commit(b,{run,phase,counter:(b.data?.counter||0)+1},run+":"+phase)}};\n'
    pkgs['app'+str(i)]=package('app',v,source)
names=['core','platform','async-platform','bootstrap-async','app-entry-async','source-v3','idb-transaction','native-rpc','sha256','native-adapters','native-ui','legacy-inventory','acceptance-batch','acceptance-entry','shared-file-probe','shared-session','shared-entry','shared-dispatch','test-update-assist','native-race','native-race-entry']
launch='return require("./shared-dispatch").dispatch({entry:outer.filename,packages:'+json.dumps(pkgs,separators=(',',':'))+',WebView,Timer,Request,Data,FileManager,UUID,importModule,config,Script,ListWidget,Pasteboard,Alert,Safari:typeof Safari==="undefined"?undefined:Safari,args:typeof args==="undefined"?undefined:args},{legacy:require("./acceptance-entry").main,probe:require("./shared-entry").main,hash:require("./sha256").sha256,update:require("./test-update-assist").assist,race:require("./native-race-entry").main,currentCommit:'+json.dumps(commit)+'});'
script='"use strict";\nawait (async function(outer){'+bundle(names,launch)+'})(module).catch(async e=>{if(config.runsInWidget){const w=new ListWidget();w.addText("SAM UNQUALIFIED");w.addText(String(e.message).slice(0,100));Script.setWidget(w)}else{const a=new Alert();a.title="SAM 驗收停止";a.message=String(e.message);a.addAction("關閉");await a.presentAlert()}}).finally(()=>Script.complete());\n'
(out/'SAM-acceptance.js').write_text(script)
(out/'acceptance-packages.json').write_text(json.dumps(pkgs,separators=(',',':')))
(out/'SAM-acceptance.manifest.json').write_text(json.dumps({'schema':'sam-l11-acceptance/v1','scope':'synthetic-test-only','sourceCommit':commit,'bytes':len(script.encode()),'sha256':hashlib.sha256(script.encode()).hexdigest()},indent=2)+'\n')
