from pathlib import Path
import hashlib,json,subprocess
root=Path(__file__).resolve().parent.parent
source=(root/'src/core/sam14-update-template.js').read_text()
commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip()
for version,inc in [('0.3.0',3),('0.4.0',7)]:
    p=root/'artifacts'/'sam-14'/version
    p.mkdir(parents=True,exist_ok=True)
    raw=source.replace('__VERSION__',version).replace('__INCREMENT__',str(inc)).encode()
    assert len(raw)<512*1024
    (p/'sam-core-test.js').write_bytes(raw)
    manifest={'schema':'sam-core-release/v1','channel':'test','version':version,'asset':{'name':'sam-core-test.js','bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest()},'entry':'module.exports.run','dataSchema':1,'bootstrap':{'min':'1.0.0','maxExclusive':'2.0.0'},'releaseTag':'sam-core-test-v'+version,'buildCommit':commit}
    data=(json.dumps(manifest,indent=2)+'\n').encode()
    (p/'sam-core-test.manifest.json').write_bytes(data)
    print(version,len(raw),hashlib.sha256(raw).hexdigest(),len(data),hashlib.sha256(data).hexdigest())
