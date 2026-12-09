from pathlib import Path
import json,hashlib,sys,os
src=Path(sys.argv[1]);legacy=Path(sys.argv[2]);out=Path(sys.argv[3]);commit=sys.argv[4]
old=(legacy/'test/module.js').read_bytes();assert len(old)==283155 and hashlib.sha256(old).hexdigest()=='4a2c33dbb80824089ebe54a5004ac8539f60347c0d3c53916b64ab936c2b27ca'
oldmanifest=json.loads((legacy/'test/module-manifest.json').read_bytes());assert oldmanifest['version']==13 and oldmanifest['sha256']==hashlib.sha256(old).hexdigest()
mods={n:(src/'sam'/f'{n}.js').read_text() for n in ['sha256','source','deploy']};mods['transition']=(Path(__file__).parent/'transition.js').read_text()
bundle='const modules={'+','.join(json.dumps('./'+n)+':(module,exports,require)=>{\n'+s+'\n}' for n,s in mods.items())+'};\nconst cache={};function require(k){if(!cache[k]){const m={exports:{}};cache[k]=m;modules[k](m,m.exports,require)}return cache[k].exports}\n'
prefix='// R5 one-time normal Test transition. v13 acceptance is preserved byte-for-byte.\nif(args?.queryParameters?.r5===\'product\'){\nif(args?.queryParameters?.r4!==undefined)throw Error(\'AMBIGUOUS_ENTRY\');\n'+bundle+'return await require("./transition").transition({FileManager,Data,module,config,Alert,Request});\n}else{\n'
carrier=prefix.encode()+old+b'\n}\n';assert len(carrier)<=1048576
(out/'test').mkdir(parents=True,exist_ok=True);(out/'test/module.js').write_bytes(carrier)
m={**oldmanifest,'version':14,'sourceCommit':commit,'bytes':len(carrier),'sha256':hashlib.sha256(carrier).hexdigest()};(out/'test/module-manifest.json').write_text(json.dumps(m,indent=2)+'\n');print('TRANSITION CARRIER',m)
