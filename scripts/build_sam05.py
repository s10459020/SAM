from pathlib import Path
import hashlib,json,subprocess
root=Path(__file__).resolve().parent.parent
engine=(root/'src/core/sam14-update-template.js').read_text()
marker='// SAM synthetic Core candidate.'
assert engine.count(marker)==1
engine=engine.split(marker,1)[0]
assert 'async function manageUpdate(' in engine and 'const SAMUpdate =' in engine
source=(root/'src/probe/sam05-probe-template.js').read_text()
commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip()
for version,manager,mversion in [('0.5.0','M1','1.0.0'),('0.6.0','M2','1.1.0'),('0.7.0','M3','1.2.0')]:
    p=root/'artifacts'/'sam-05'/version
    p.mkdir(parents=True,exist_ok=True)
    raw=(engine+source.replace('__PROBE_VERSION__',version).replace('__MANAGER__',manager).replace('__MANAGER_VERSION__',mversion)).encode()
    assert len(raw)<512*1024
    (p/'sam-core-test.js').write_bytes(raw)
    manifest={'schema':'sam-core-release/v1','channel':'test','version':version,'asset':{'name':'sam-core-test.js','bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest()},'entry':'module.exports.run','dataSchema':1,'bootstrap':{'min':'1.0.0','maxExclusive':'2.0.0'},'releaseTag':'sam-core-test-v'+version,'buildCommit':commit}
    data=(json.dumps(manifest,indent=2)+'\n').encode()
    (p/'sam-core-test.manifest.json').write_bytes(data)
    print(version,manager,len(raw),hashlib.sha256(raw).hexdigest(),len(data),hashlib.sha256(data).hexdigest())
