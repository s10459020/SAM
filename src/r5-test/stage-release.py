"""Build a bounded Test-only staging directory. Never creates a tag/release or updates Pages.
Caller must build from the exact supplied immutable source commit; the CI wrapper checks HEAD.
Version 0.0.0 in tests is a fixture identity, not a product version assignment.
"""
from pathlib import Path
import argparse, hashlib, json, os, re, subprocess, sys, tempfile
p=Path(__file__).resolve().parent
q=argparse.ArgumentParser();q.add_argument('--minimal',action='store_true');q.add_argument('--sam-version',required=True);q.add_argument('--installer-version',required=True);q.add_argument('--commit',required=True);q.add_argument('--out',type=Path,required=True);a=q.parse_args()
for v in [a.sam_version,a.installer_version]:
 assert re.fullmatch(r'(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)',v) and all(int(n)<=9007199254740991 for n in v.split('.'))
assert re.fullmatch('[a-f0-9]{40}',a.commit)
assert not a.out.exists(),'refuse overwrite existing staging directory'
with tempfile.TemporaryDirectory() as d:
 subprocess.run([sys.executable,str(p/('build-minimal.py' if a.minimal else 'build.py')),a.sam_version],env={**os.environ,'SAM_BUILD_OUT':d},check=True)
 for ident,name,ver,schema in [('sam','SAM.js',a.sam_version,'scriptable-script/v1'),('installer','Installer.js',a.installer_version,'sam-component-artifact/v1')]:
  b=(Path(d)/name).read_bytes();assert 0<len(b)<=262144
  target=a.out/ident;target.mkdir(parents=True)
  (target/name).write_bytes(b)
  manifest=dict(schema=schema,file=name,channel='test',version=ver,commit=a.commit,bytes=len(b),sha256=hashlib.sha256(b).hexdigest())
  if ident=='sam':manifest['appId']=ident
  else:manifest.update(componentId=ident,requires=['scriptable-script/v1'])
  (target/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('Test staging only; no tags, releases, or publication.')
