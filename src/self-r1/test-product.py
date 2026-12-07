from pathlib import Path
import base64,json,hashlib,subprocess,sys,tempfile
root=Path(sys.argv[1]);meta=json.loads((root/'pages/loader-manifest.json').read_text());b=(root/'pages/SAM.js').read_bytes();tag=meta['managerTag'];stem='sam-manager-l3-v2-test';m=json.loads((root/'release'/(stem+'.manifest.json')).read_text());payload=root/'release'/m['asset']['name'];sha=lambda b:hashlib.sha256(b).hexdigest()
assert sha(b)==meta['loaderSha256'] and len(b)==meta['loaderBytes'];assert sha(payload.read_bytes())==m['asset']['sha256']==meta['managerSha256'] and len(payload.read_bytes())==m['asset']['bytes'];assert m['buildCommit']==meta['managerCommit'] and meta['sourceCommit']==(root/'commit.txt').read_text().strip() and m['releaseTag']==tag and m['loaderAbi']=='sam-loader/v2'
subprocess.run(['node','--input-type=module','--check'],input=b,check=True)
subprocess.run(['node','-e',"const m=require(process.argv[1]);const d=m.describe(),h=m.health({...d,nonce:'probe',readOnly:true});if(d.loaderAbi!=='sam-loader/v2'||d.version!==process.argv[3]||d.buildCommit!==process.argv[2]||!h.healthy||!h.compatible)process.exit(1)",str(payload.resolve()),m['buildCommit'],m['version']],check=True)
page=(root/'pages/index.html').read_text();import re
assert base64.b64decode(re.search(r'encoded="([A-Za-z0-9+/=]+)"',page).group(1))==b
assert json.loads(re.search(r'const expected=(\{.*?\}),encoded=',page).group(1))==meta
print('PASS product identity, manifest, Loader syntax, installer embedded exact bytes')
