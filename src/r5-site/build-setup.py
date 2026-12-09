from pathlib import Path
import hashlib,json,sys
root=Path(__file__).resolve().parent.parent/'r5-test'/'sam'
out=Path(sys.argv[1]);out.parent.mkdir(parents=True,exist_ok=True)
names=['sha256','source','script-body','deploy','runtime','temporary-installer','setup-reset','setup']
code='const SAM_ENTRY_ID="'+('0'*64)+'";\nconst modules={'+','.join(json.dumps('./'+n)+':(module,exports,require)=>{\n'+(root/(n+'.js')).read_text()+'\n}' for n in names)+'};\nconst cache={};function require(k){if(!cache[k]){const m={exports:{}};cache[k]=m;modules[k](m,m.exports,require)}return cache[k].exports}\nconst e={module,FileManager,Data,Request,Alert,Script,Safari,config,args,entryId:SAM_ENTRY_ID};try{await require("./setup").main(e)}catch(err){const a=new Alert();a.title="Setup 停止";a.message=String(err.message||err)+"\\n請核對現況後再執行；未驗證成功不主動刪除 Setup。";a.addAction("關閉");await a.presentAlert()}finally{Script.complete()}\n'
out.write_text(code.replace('0'*64,hashlib.sha256(code.encode()).hexdigest(),1))
