from pathlib import Path
import hashlib,json,sys
p=Path(__file__).parent;out=p/'built';out.mkdir(exist_ok=True)
commit=sys.argv[1];assert len(commit)==40 and all(c in '0123456789abcdef' for c in commit)
# Active module deliberately omits the legacy acceptance GUI, updater, and standalone wake recorder.
mods=['sha256','native-race','native-batch','native-batch-entry']
# Only common publication primitives from the old probe are needed; remove retired entry-only helpers
# from the active bundle without rewriting the pinned historical source.
source=(p/'native-race.js').read_text();a=source.index(' // Immutable diagnostic events;');z=source.index('\nmodule.exports=',a)
source=source[:a]+' return {prepare,stage,ready,publish,observe,audit};\n}'+source[z:]
def code(n): return source if n=='native-race' else (p/(n+'.js')).read_text()
script='"use strict";\nconst modules={'+','.join(json.dumps('./'+n)+':(module,exports,require)=>{\n'+code(n)+'\n}' for n in mods)+'};\nconst cache={};function require(k){if(!cache[k]){const m={exports:{}};cache[k]=m;modules[k](m,m.exports,require)}return cache[k].exports}\nawait require("./native-batch-entry").main({FileManager,Data,UUID,config,args,Alert,ListWidget,Script,Pasteboard,Timer,hash:require("./sha256").sha256});\n'
raw=script.encode();(out/'module.js').write_bytes(raw)
m={'schema':'sam-test-module/v1','scope':'synthetic-test-only','abi':'sam-test-loader/v1','version':2,'sourceCommit':commit,'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest()}
(out/'module-manifest.json').write_text(json.dumps(m,indent=2)+'\n')
