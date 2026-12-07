"""Build the real SELF-R1 seed and fixed installer from one commit; no publication."""
from pathlib import Path
import argparse,base64,hashlib,json,html,shutil,subprocess,tempfile,sys,re
p=Path(__file__).resolve().parent
sha=lambda b:hashlib.sha256(b).hexdigest()
def build(commit,out):
 assert re.fullmatch('[a-f0-9]{40}',commit)
 rel=json.loads((p/'release.json').read_text());v=rel['version'];c=rel['channel'];stem='sam-manager-l3-v2-'+c;tag=stem+'-v'+v
 assert c=='test' and rel['releaseTag']==tag and rel['loaderAbi']=='sam-loader/v2'
 # Loader-only maintenance may pin an already published, byte-identical Manager.
 # A normal subsequent Manager release removes all three pin fields.
 pins={'managerBuildCommit','managerSha256','managerManifestSha256'};assert not pins.intersection(rel) or pins.issubset(rel)
 manager_commit=rel.get('managerBuildCommit',commit);assert re.fullmatch('[a-f0-9]{40}',manager_commit)
 with tempfile.TemporaryDirectory() as tmp:
  work=Path(tmp)
  for name in ['loader','manager']:
   d=work/name;d.mkdir();shutil.copytree(p/name/'src',d/'src');shutil.copyfile(p/name/'build.py',d/'build.py')
  shutil.copyfile(p/'manager/base.js',work/'manager/base.js')
  subprocess.run([sys.executable,'build.py'],cwd=work/'loader',check=True)
  subprocess.run([sys.executable,'build.py',c,v,manager_commit],cwd=work/'manager',check=True)
  b=(work/'loader/SAM.js').read_bytes();m=(work/'manager/manager-fixture.js').read_bytes()
 for directory in ['release','pages']:(out/directory).mkdir(parents=True,exist_ok=True)
 asset={'name':stem+'.js','bytes':len(m),'sha256':sha(m)}
 manifest=dict(schema='sam-manager-l3-release/v2',component='manager',packageId='sam',channel=c,version=v,buildCommit=manager_commit,releaseTag=tag,loaderAbi=rel['loaderAbi'],platform='scriptable-ios',asset=asset)
 (out/'release'/asset['name']).write_bytes(m);manifest_bytes=(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n').encode()
 if pins.issubset(rel):
  assert sha(m)==rel['managerSha256'] and sha(manifest_bytes)==rel['managerManifestSha256'],'pinned Manager bytes differ; not a Loader-only build'
 (out/'release'/(stem+'.manifest.json')).write_bytes(manifest_bytes)
 meta=dict(repository=rel['repository'],sourceCommit=commit,managerCommit=manager_commit,loaderAbi=rel['loaderAbi'],loaderBytes=len(b),loaderSha256=sha(b),managerTag=tag,managerSha256=sha(m),managerBytes=len(m),channel=c)
 page=(p/'pages-template.html').read_text()
 for k,val in dict(commit=commit,managerCommit=manager_commit,abi=rel['loaderAbi'],bytes=str(len(b)),sha=sha(b),tag=tag,managerSha=sha(m),data=base64.b64encode(b).decode(),expected=json.dumps(meta,separators=(',',':'))).items():page=page.replace('@@'+k+'@@',html.escape(val) if k not in ['data','expected'] else val)
 assert not re.search(r'@@[A-Za-z]+@@',page)
 (out/'pages/index.html').write_text(page);(out/'pages/SAM.js').write_bytes(b);(out/'pages/loader-manifest.json').write_text(json.dumps(meta,indent=2)+'\n')
 (out/'commit.txt').write_text(commit+'\n')
 for f in sorted(out.rglob('*')):
  if f.is_file():print(f.relative_to(out),f.stat().st_size,sha(f.read_bytes()))
if __name__=='__main__':
 a=argparse.ArgumentParser();a.add_argument('--commit',required=True);a.add_argument('--out',type=Path,required=True);q=a.parse_args();build(q.commit,q.out)
