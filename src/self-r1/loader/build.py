from pathlib import Path
import json
p=Path(__file__).parent
mods=','.join(json.dumps(f.stem)+':function(module,exports,require){\n'+f.read_text()+'\n}' for f in sorted((p/'src').glob('*.js')))
tail='''};const cache={};function req(id){id=id.replace(/^\\.\\//, "");if(cache[id])return cache[id].exports;if(!modules[id])throw Error("MODULE_NOT_FOUND");const m={exports:{},filename:outer.filename};cache[id]=m;modules[id](m,m.exports,req);return m.exports;}
return req("native").main(outer.filename).catch(async e=>{console.error(String(e));const a=new Alert();a.title="SAM SAFE_STOP";a.message=String(e.message)+"\\n保留原件，不清鎖；必要時由官方安裝管道處理。";a.addAction("OK");await a.presentAlert()}).finally(()=>Script.complete());})(module);\n'''
(p/'SAM.js').write_text('"use strict";\nawait (function(outer){const modules={'+mods+tail)
