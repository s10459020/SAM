import pathlib,json,hashlib,base64,sys,os,re
p=pathlib.Path(__file__).parent; out=pathlib.Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
# Build from explicit Git commit in CI; local build identity is synthetic and not a release target.
files=['baseline.js','transaction.js','remote.js','queue.js','manager-engine.js','manager-runtime.js','native-anchor.js']
sourceid=hashlib.sha256(b''.join((p/f).read_bytes() for f in files)).hexdigest();build=os.environ.get("U02_BUILD_COMMIT",sourceid[:40]);assert re.fullmatch(r"[a-f0-9]{40}",build)
def bundle(names,tail):
 chunks=[]
 for n in names:
  s=(p/(n+'.js')).read_text();s=s.replace('if(typeof Script!=="undefined")main().then(()=>Script.complete()).catch(e=>{console.error(e);Script.complete()});','')
  chunks.append(json.dumps(n)+':function(module,exports,require){\n'+s+'\n}')
 return '"use strict";\n(function(outer){const defs={'+','.join(chunks)+'};const cache={};function req(id){id=id.replace(/^\\.\\//, "").replace(/\\.js$/, "");if(cache[id])return cache[id].exports;if(!defs[id])throw Error("MODULE_NOT_FOUND");const m={filename:outer.filename,exports:{}};cache[id]=m;defs[id](m,m.exports,req);return m.exports;}\n'+tail+'\n})(module);\n'
seed={}; meta={}
for ch in ['official','test']:
 for v in ['0.1.5','0.1.6']:
  identity=dict(component='manager',packageId='sam',channel=ch,version=v,buildCommit=build,api=1)
  s=bundle(['baseline','transaction','queue','manager-engine','manager-runtime'],'outer.exports=req("manager-runtime").manager('+json.dumps(identity)+');')
  b=s.encode();name=f'manager-{ch}-{v}.js';(out/name).write_bytes(b);t={**identity,'asset':{'name':f'sam-manager-{ch}.js','bytes':len(b),'sha256':hashlib.sha256(b).hexdigest()}}
  meta[name]=t
  manifest={**identity,'schema':'sam-manager-release/v1','releaseTag':f'sam-manager-{ch}-v{v}','anchorApi':{'min':1,'maxExclusive':2},'appUpdaterApi':1,'platform':'scriptable-ios','asset':t['asset']}
  (out/(name[:-3]+'.manifest.json')).write_text(json.dumps(manifest,indent=2)+'\n')
  if v=='0.1.5':seed[ch]={'target':t,'base64':base64.b64encode(b).decode()}
s=bundle(['baseline','transaction','remote','queue','native-anchor'],'req("native-anchor").main('+json.dumps(seed,separators=(',',':'))+').catch(async e=>{console.error(String(e));const a=new Alert();a.title="SAM SAFE_STOP";a.message=String(e.message);a.addAction("OK");await a.presentAlert()}).finally(()=>Script.complete());');(out/'SAM.js').write_text(s)
(out/'candidate.json').write_text(json.dumps({'status':'UNPUBLISHED_NOT_RELEASE','sourceSha256':sourceid,'buildIdentity':build,'identityKind':'git-commit' if 'U02_BUILD_COMMIT' in os.environ else 'local-synthetic','manager':meta},indent=2)+'\n')
