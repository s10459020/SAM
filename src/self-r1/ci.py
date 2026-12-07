"""Read-only integration CI. Generate, exercise and verify the real v2 product."""
from pathlib import Path
import argparse,hashlib,json,shutil,subprocess,sys,tempfile,os
from product import build
root=Path(__file__).resolve().parent
q=argparse.ArgumentParser();q.add_argument('--commit',required=True);q.add_argument('--out',required=True,type=Path);a=q.parse_args();out=a.out.resolve();out.mkdir(parents=True,exist_ok=True);logs=out/'logs';logs.mkdir(exist_ok=True)
def run(label,args,cwd):
 print('START',label,flush=True)
 with (logs/(label+'.log')).open('w') as f:r=subprocess.run(args,cwd=cwd,stdout=f,stderr=subprocess.STDOUT,timeout=600)
 if r.returncode:print((logs/(label+'.log')).read_text()[-4000:]);raise SystemExit(r.returncode)
 print('PASS',label,flush=True)
def data(d):return {str(f.relative_to(d)):f.read_bytes() for f in d.rglob('*') if f.is_file()}
with tempfile.TemporaryDirectory() as td:
 w=Path(td);test=w/'test';shutil.copytree(root,test,ignore=shutil.ignore_patterns('*.log','__pycache__','manager-fixture.js','seed-fixture.js','next-fixture.js','official-fixture.js','SAM.js','gui-frames.json'))
 run('loader-build',[sys.executable,'build.py'],test/'loader');loader=(test/'loader/SAM.js').read_bytes();run('loader-rebuild',[sys.executable,'build.py'],test/'loader');assert (test/'loader/SAM.js').read_bytes()==loader
 run('manager-build',[sys.executable,'build.py'],test/'manager');run('manager-bundle',['node','test-bundle.js'],test/'manager');run('manager-tests',['node','test.js'],test/'manager');run('manager-browser',[sys.executable,'browser-test.py'],test/'manager')
 run('fixture-build',[sys.executable,'build-fixtures.py'],test/'loader');run('loader-pair',['node','test.js'],test/'loader');run('lifecycle',['node','c04-lifecycle.js'],test/'loader');run('transition',['node','c05-transition.js'],test/'loader');run('write-faults',['node','c04-fault.js'],test/'loader');run('process-crash',['node','c04-crash.js'],test/'loader')
 build(a.commit,out);repeat=w/'repeat';build(a.commit,repeat);assert all((out/k).read_bytes()==b for k,b in data(repeat).items());assert (out/'pages/SAM.js').read_bytes()==loader
 run('product-seed',['node','test-product-seed.js',str(out)],test/'loader')
 run('product-identity',[sys.executable,'test-product.py',str(out)],root)
 run('pages-browser',[sys.executable,str(root.parent/'l3/tests/pages.test.py'),str(out/'pages')],root)
(out/'sha256.json').write_text(json.dumps({str(f.relative_to(out)):{'bytes':f.stat().st_size,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()} for f in sorted(out.rglob('*')) if f.is_file()},indent=2)+'\n')
print('PASS reproducible real v2 seed, Loader, Pages and tested integration',flush=True)
