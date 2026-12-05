from pathlib import Path
import hashlib,json,subprocess
root=Path(__file__).resolve().parent.parent
BASE='65f6330e63bf50978fcb640e120d5fd60a814b2b'
def fixed(path):
    return subprocess.check_output(['git','show',BASE+':'+path],cwd=root).decode()
engine=fixed('src/core/sam14-update-template.js').split('async function manageUpdate(platform, mode) {',1)[0]
assert engine.count('    confirmationText,\n  });')==1
engine=engine.replace('    confirmationText,\n  });','    confirmationText,\n    requestJson,\n    inspectRelease,\n    findAsset,\n    normalizeDigest,\n  });')
probe=fixed('src/probe/sam05-probe-template.js')
assert probe.count('async function run(context){')==1
probe=probe.split('async function run(context){',1)[0]
dashboard=(root/'src/probe/sam16-dashboard.js').read_text()
commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip()
assert hashlib.sha256((root/'src/bootstrap/sam-bootstrap.js').read_bytes()).hexdigest()=='046737f9e5398bcaa0bdf9fbb2ba1a4ee58243c8ecd8c0b328c78e3a673a2e94'
for version,manager,mversion in [('0.8.0','M1','1.0.0'),('0.9.0','M2','1.1.0'),('0.10.0','M3','1.2.0')]:
    p=root/'artifacts'/'sam-16'/version
    p.mkdir(parents=True,exist_ok=True)
    raw=(engine+probe.replace('__PROBE_VERSION__',version).replace('__MANAGER__',manager).replace('__MANAGER_VERSION__',mversion)+dashboard).encode()
    assert len(raw)<512*1024
    (p/'sam-core-test.js').write_bytes(raw)
    manifest={'schema':'sam-core-release/v1','channel':'test','version':version,'asset':{'name':'sam-core-test.js','bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest()},'entry':'module.exports.run','dataSchema':1,'bootstrap':{'min':'1.0.0','maxExclusive':'2.0.0'},'releaseTag':'sam-core-test-v'+version,'buildCommit':commit}
    data=(json.dumps(manifest,indent=2)+'\n').encode()
    (p/'sam-core-test.manifest.json').write_bytes(data)
    print(version,manager,len(raw),hashlib.sha256(raw).hexdigest(),len(data),hashlib.sha256(data).hexdigest())
# Repeat the actual old regression against the new variants (not changing source).
old=fixed('tests/sam05.test.js')
compat=old.replace('"sam-05"','"sam-16"').replace('"0.5.0"','"0.8.0"').replace('"0.6.0"','"0.9.0"').replace('"0.7.0"','"0.10.0"')
(root/'tests/.sam16-compat.generated.cjs').write_text(compat)
