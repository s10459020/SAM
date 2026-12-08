"""Read-only integration CI. Generate, exercise and verify the real v2 product."""
from pathlib import Path
import argparse,base64,hashlib,json,shutil,subprocess,sys,tempfile,os,urllib.request
from product import build
root=Path(__file__).resolve().parent
q=argparse.ArgumentParser();q.add_argument('--commit',required=True);q.add_argument('--out',required=True,type=Path);a=q.parse_args();out=a.out.resolve();out.mkdir(parents=True,exist_ok=True);logs=out/'logs';logs.mkdir(exist_ok=True)
def run(label,args,cwd,env=None):
 print('START',label,flush=True)
 with (logs/(label+'.log')).open('w') as f:r=subprocess.run(args,cwd=cwd,stdout=f,stderr=subprocess.STDOUT,timeout=600,env={**os.environ,**(env or {})})
 if r.returncode:print((logs/(label+'.log')).read_text()[-4000:]);raise SystemExit(r.returncode)
 print('PASS',label,flush=True)
def data(d):return {str(f.relative_to(d)):f.read_bytes() for f in d.rglob('*') if f.is_file()}
with tempfile.TemporaryDirectory() as td:
 w=Path(td);test=w/'test';shutil.copytree(root,test,ignore=shutil.ignore_patterns('*.log','__pycache__','manager-fixture.js','seed-fixture.js','next-fixture.js','official-fixture.js','SAM.js','gui-frames.json'))
 run('loader-build',[sys.executable,'build.py'],test/'loader');loader=(test/'loader/SAM.js').read_bytes();run('loader-rebuild',[sys.executable,'build.py'],test/'loader');assert (test/'loader/SAM.js').read_bytes()==loader
 run('manager-build',[sys.executable,'build.py'],test/'manager');run('manager-bundle',['node','test-bundle.js'],test/'manager');run('manager-tests',['node','test.js'],test/'manager');run('recovery-plan',['node','recovery-plan.test.js'],test/'manager');run('manager-browser',[sys.executable,'browser-test.py'],test/'manager');run('manager-diagnostic',['node','diagnostic.test.js'],test/'manager');run('idb-probe',['node','idb-probe.test.js'],test/'manager')
 run('fixture-build',[sys.executable,'build-fixtures.py'],test/'loader');run('loader-pair',['node','test.js'],test/'loader');run('lifecycle',['node','c04-lifecycle.js'],test/'loader');run('transition',['node','c05-transition.js'],test/'loader');old=w/'r2-old';run('r2-reference-build',[sys.executable,'build.py',str(old)],root.parent/'u02',{'U02_BUILD_COMMIT':'12dfb9603100ff6193ac16cd625d720884966a9c'});run('r2-retirement',['node','c05-r2-retirement.js',str(old)],test/'loader');run('write-faults',['node','c04-fault.js'],test/'loader');run('process-crash',['node','c04-crash.js'],test/'loader')
 build(a.commit,out);repeat=w/'repeat';build(a.commit,repeat);assert all((out/k).read_bytes()==b for k,b in data(repeat).items());assert (out/'pages/SAM.js').read_bytes()==loader;assert hashlib.sha256(loader).hexdigest()=='aab1e16a30bc7d355cacf19377b900b0b31ce92834cc97af7e31ff597fb9d56c'
 run('product-seed',['node','test-product-seed.js',str(out)],test/'loader')
 # Exact previous deployed Loader blob and the existing pinned Manager; no new release.
 previous_loader=w/'previous-SAM.js'
 # Fetch the exact historical Pages commit using git, not the anonymous REST API.
 historical='3787d06404f48f1a908e32fbc71e8982db487dda'
 subprocess.run(['git','fetch','--no-tags','--depth=1','origin',historical],cwd=root,check=True,timeout=60)
 assert subprocess.check_output(['git','rev-parse',historical+':SAM.js'],cwd=root,text=True).strip()=='5be9a8ad31186dd3f17d52e8d078051fd6e9b777'
 previous_bytes=subprocess.check_output(['git','show',historical+':SAM.js'],cwd=root);assert hashlib.sha256(previous_bytes).hexdigest()=='f8b0e5952115a643bfeada8352c16ef1f62960d5c2b75ff87f1c255ecb3ac082';previous_loader.write_bytes(previous_bytes)
 pinned=w/'published-0.3.3';pinned.mkdir()
 for name,n,h in [('sam-manager-l3-v2-test.js',60540,'d5756725c855fc2a808b3a14633cf449f843a3a3be7cc7bfa889862c0a68d75f'),('sam-manager-l3-v2-test.manifest.json',469,'b0415ba854e338aec90943ecd26175e7377ae76fb98dedab3a4bfd6ee741f0f7')]:
  url='https://github.com/s10459020/SAM/releases/download/sam-manager-l3-v2-test-v0.3.3/'+name
  with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'SAM-SELF-R1-ci'}),timeout=40) as resp:payload=resp.read(n+1)
  assert len(payload)==n and hashlib.sha256(payload).hexdigest()==h;(pinned/name).write_bytes(payload)
  if json.loads((root/'release.json').read_text()).get('managerBuildCommit'):assert (out/'release'/name).read_bytes()==payload
 run('r2-uuid-proof',['node','r2-uuid-proof.test.js',str(old),str(previous_loader),str(pinned)],test/'loader');run('upgrade-0.3.3',['node','c05-v030-upgrade.js',str(pinned),str(out/'release'),'0.3.3','d47fbd8a5b2f6b9adea420f5c6a845c725311e9d'],test/'loader')
 prior34=w/'published-0.3.4';prior34.mkdir()
 for name,n,h in [('sam-manager-l3-v2-test.js',67110,'200e41590e187a9d8b19f996d681f9bb3e44e307b2625823c9add0d76478b6f7'),('sam-manager-l3-v2-test.manifest.json',469,'952623a89b9016ab4f94c0b0bff1b7ec1ce23aff027f9cd462eada3ac71d1b10')]:
  url='https://github.com/s10459020/SAM/releases/download/sam-manager-l3-v2-test-v0.3.4/'+name
  with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'SAM-SELF-R1-ci'}),timeout=40) as resp:payload=resp.read(n+1)
  assert len(payload)==n and hashlib.sha256(payload).hexdigest()==h;(prior34/name).write_bytes(payload)
 run('upgrade-0.3.4',['node','c05-v030-upgrade.js',str(prior34),str(out/'release'),'0.3.4','9b0db79f72ec77a3a6576be6ab815f82e5c9ff86'],test/'loader')
 prior35=w/'published-0.3.5';prior35.mkdir()
 for name,n,h in [('sam-manager-l3-v2-test.js',68088,'f02e10aa9345324420410751eb163ac2e96b388eb7f320b7e4ee05f4d0d14b85'),('sam-manager-l3-v2-test.manifest.json',469,'1e8f283cc9d40cf9c5b42175a46d0359e8ed1186b4c136ab3eff31f6695b18fc')]:
  url='https://github.com/s10459020/SAM/releases/download/sam-manager-l3-v2-test-v0.3.5/'+name
  with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'SAM-SELF-R1-ci'}),timeout=40) as resp:payload=resp.read(n+1)
  assert len(payload)==n and hashlib.sha256(payload).hexdigest()==h;(prior35/name).write_bytes(payload)
 run('upgrade-0.3.5',['node','c05-v030-upgrade.js',str(prior35),str(out/'release'),'0.3.5','e8eebd38fde13038ee1bfd2acb3b356f88f01ee5'],test/'loader')
 prior36=w/'published-0.3.6';prior36.mkdir()
 for name,n,h in [('sam-manager-l3-v2-test.js',69211,'ee7a6641d6db2b5daf6d2e3265c866b4c865ddd649d866f384e8f5f5b8e4b992'),('sam-manager-l3-v2-test.manifest.json',469,'35d692c402af150054be900aa5109200f2588b1f73c5ed4d84f4fd1e15d60821')]:
  url='https://github.com/s10459020/SAM/releases/download/sam-manager-l3-v2-test-v0.3.6/'+name
  with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'SAM-SELF-R1-ci'}),timeout=40) as resp:payload=resp.read(n+1)
  assert len(payload)==n and hashlib.sha256(payload).hexdigest()==h;(prior36/name).write_bytes(payload)
 run('upgrade-0.3.6',['node','c05-v030-upgrade.js',str(prior36),str(out/'release'),'0.3.6','2f091af74881c4ed0b13fde50b266f83785ca0cd'],test/'loader')
 # Real previously published Manager inputs, not freshly invented test releases.
 for v,commit,items in [('0.3.0','0b4ce8fff2fd93b1983736c513d3243ccfcba0a6',[(54524,'67508f6f275a036391a8b51f6e145faacf218a8ef65623be469d8678debaaea9'),(469,'7f81aa818a7f8a37f5235983bc5d29ea2b085b276903d65f338a4c6c920ec099')]),('0.3.1','18bc9a97683f799dacec14e8b1ca3a4c65a89023',[(54620,'ec6e187fe115d8d8c348f83397b3415ea304076a8ae93651ca29821f6946bc89'),(469,'7b23a6a0edc528031dce4028c0b72451cf076f683f069e130cb464868256eb67')]),('0.3.2','41903e8f6e99076f03417cd4333e1a93b7f93dca',[(56004,'a066184c45b2ac6e500286461a0dd5db4a6e3a30b4e93e9dc49292adf3b0b239'),(469,'557a59a731e5437014ff03e1fae6261b21f9d23eb61c02f7a85bce0bb1c91c23')])]:
  prev=w/v;prev.mkdir()
  for name,(n,h) in zip(['sam-manager-l3-v2-test.js','sam-manager-l3-v2-test.manifest.json'],items):
   url=f'https://github.com/s10459020/SAM/releases/download/sam-manager-l3-v2-test-v{v}/'+name
   with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'SAM-SELF-R1-ci'}),timeout=40) as resp:payload=resp.read(n+1)
   assert len(payload)==n and hashlib.sha256(payload).hexdigest()==h;(prev/name).write_bytes(payload)
  run('upgrade-'+v,['node','c05-v030-upgrade.js',str(prev),str(out/'release'),v,commit],test/'loader')
  if v=='0.3.1':run('app-entry-repair',['node','entry-repair.test.js',str(prev/'sam-manager-l3-v2-test.js')],test/'manager')
 run('product-identity',[sys.executable,'test-product.py',str(out)],root)
 run('pages-browser',[sys.executable,str(root.parent/'l3/tests/pages.test.py'),str(out/'pages')],root)
(out/'sha256.json').write_text(json.dumps({str(f.relative_to(out)):{'bytes':f.stat().st_size,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()} for f in sorted(out.rglob('*')) if f.is_file()},indent=2)+'\n')
print('PASS reproducible real v2 seed, Loader, Pages and tested integration',flush=True)
