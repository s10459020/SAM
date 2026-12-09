from pathlib import Path
import hashlib,json
p=Path(__file__).parent
core=(p/'reset-core.cjs').read_text();sha=(p/'sha256.js').read_text()
code='// SAM Reset v2.0.1 — one-time explicit maintenance only.\nconst hashModule={exports:{}};((module)=>{\n'+sha+'\n})(hashModule);\nconst resetModule={exports:{}};((module)=>{\n'+core+'\n})(resetModule);\ntry{await resetModule.exports.main({FileManager,module,config,Alert,Pasteboard,Safari},hashModule.exports.sha256)}catch(e){const a=new Alert();a.title="SAM Reset 停止";a.message=String(e.message||e);a.addAction("關閉");await a.presentAlert()}finally{Script.complete()}\n'
b=code.encode();(p/'SAM-Reset.js').write_bytes(b);meta={'version':'2.0.1','bytes':len(b),'sha256':hashlib.sha256(b).hexdigest(),'scope':'manual-sam-test-reset'};(p/'manifest.json').write_text(json.dumps(meta,indent=2)+'\n');print(meta)
