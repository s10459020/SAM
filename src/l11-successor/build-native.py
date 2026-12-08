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
(out/'SAM-native-integration.js').write_text(bundle(['core','platform','async-platform','bootstrap-async','app-entry-async','source-v3','idb-transaction','native-rpc','sha256','native-adapters','native-ui','native-candidate'],'module.exports={platform:require("./async-platform"),bootstrap:require("./bootstrap-async"),appEntry:require("./app-entry-async"),source:require("./source-v3"),adapters:require("./native-adapters"),probeRPC:require("./native-rpc"),candidate:require("./native-candidate")};\n'))
