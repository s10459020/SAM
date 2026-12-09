from pathlib import Path
import json,hashlib,sys,os,re
p=Path(__file__).parent; out=Path(os.environ.get('SAM_BUILD_OUT',p/'built-minimal'));out.mkdir(parents=True,exist_ok=True)
# R5 test candidate; a build identity does not imply release or native qualification.
identity={'version':sys.argv[1] if len(sys.argv)>1 else '0.0.0','channel':'test'}
assert re.fullmatch(r'(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)',identity['version'])
def build(root,names,entry,file):
 code='const modules={'+','.join(json.dumps('./'+n)+':(module,exports,require)=>{\n'+(p/root/(n+'.js')).read_text()+'\n}' for n in names)+'};\nconst cache={};function require(k){if(!cache[k]){const m={exports:{}};cache[k]=m;modules[k](m,m.exports,require)}return cache[k].exports}\n'+entry+'\n'
 marker='const SAM_ENTRY_ID="'+('0'*64)+'";\n'
 code=marker+code
 token=hashlib.sha256(code.encode('utf-8')).hexdigest()
 (out/file).write_text(code.replace('0'*64,token,1))
common='const env={module,FileManager,Data,Request,Alert,WebView,Timer,Safari,Script,config,entryId:SAM_ENTRY_ID};'
end='.catch(async e=>{const a=new Alert();a.title="安全停止";a.message=String(e.message);a.addAction("關閉");await a.presentAlert()}).finally(()=>Script.complete());'
build('sam',['sha256','source','script-body','deploy','runtime','temporary-installer','ui','installer'],common+'await require("./installer").install(env,"test")'+end,'Installer.js')
build('sam',['sha256','source','script-body','deploy','runtime','main-minimal'],common+'await require("./main-minimal").manage(env,'+json.dumps(identity)+')'+end,'SAM.js')
# Candidate manifests intentionally no Git commit/version tag until actual release.
for n in ['Installer.js','SAM.js']:
 b=(out/n).read_bytes();print(n,len(b),hashlib.sha256(b).hexdigest())
