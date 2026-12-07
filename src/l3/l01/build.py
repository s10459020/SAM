from pathlib import Path
import hashlib,json
root=Path(__file__).resolve().parent
names=['hash','source','loader','native']
modules=[]
for name in names:
    modules.append(json.dumps(name)+':function(module,exports,require){\n'+(root/'src'/f'{name}.js').read_text()+'\n}')
code='"use strict";\nawait (function(outer){const modules={'+','.join(modules)+'};const cache={};function req(id){id=id.replace(/^\\.\\//, "");if(cache[id])return cache[id].exports;if(!modules[id])throw Error("MODULE_NOT_FOUND");const m={exports:{},filename:outer.filename};cache[id]=m;modules[id](m,m.exports,req);return m.exports;}\nreturn req("native").main(outer.filename).catch(async e=>{console.error(String(e));const a=new Alert();a.title="SAM SAFE_STOP";a.message=(e.message==="NETWORK_TIMEOUT"?"NETWORK_TIMEOUT：網路未能及時回應，未切換版本，請重試。":String(e.message))+"\\n保留原件，不清鎖；必要時由官方安裝管道處理。";a.addAction("OK");await a.presentAlert()}).finally(()=>Script.complete());\n})(module);\n'
(root/'build').mkdir(exist_ok=True)
(root/'build'/'SAM.js').write_bytes(code.encode())
print('SAM.js',len(code.encode()),hashlib.sha256(code.encode()).hexdigest())
