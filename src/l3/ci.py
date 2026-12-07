from pathlib import Path
import argparse,hashlib,json,shutil,subprocess,os,sys,urllib.request,tempfile
p=argparse.ArgumentParser();p.add_argument('--commit',required=True);p.add_argument('--out',required=True,type=Path);p.add_argument('--fixtures',type=Path);a=p.parse_args();root=Path(__file__).resolve().parent;out=a.out.resolve();out.mkdir(parents=True,exist_ok=True);logs=out/'logs';logs.mkdir(exist_ok=True)
rel=json.loads((root/'release.json').read_text());assert rel['managerVersion']=='0.2.3' and rel['channel']=='test';version=rel['managerVersion'];manager_commit=rel.get('managerBuildCommit',a.commit)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def run(label,args,cwd=root,env=None):
 print('START',label,flush=True)
 with (logs/(label+'.log')).open('w') as f:r=subprocess.run(args,cwd=cwd,env={**os.environ,**(env or {})},stdout=f,stderr=subprocess.STDOUT)
 if r.returncode: print((logs/(label+'.log')).read_text()[-3000:]);raise SystemExit(r.returncode)
 print('PASS',label,flush=True)
for d in ('evidence','l01/evidence','tests/fixtures'):(root/d).mkdir(parents=True,exist_ok=True)
# Only existing public, immutable App releases, fetched by exact tag + expected bytes/SHA.
fixtures=[('0.1.0','mw010.js','sam-app-moneywidget-test.js',37814,'454ca160dfff33ee76a717f31857806d9194bb23d66931c6be3c551a87028cab'),('0.1.0','mw010.manifest.json','sam-app-moneywidget-test.manifest.json',566,'2a4fdeb1a1f77e800726d9ffccd19f42c2190314f3d02fba301484e39edc9912'),('0.1.1','mw011.js','sam-app-moneywidget-test.js',55065,'067a9f138884ad076d3cc9e7691b664d31fc6d95e42ab81bc9c2388440af4390'),('0.1.1','mw011.manifest.json','sam-app-moneywidget-test.manifest.json',566,'a252801d0103d674dfe29f42c80061bc66314e9826a44e46d5fba41437564b30')]
for v,name,asset,n,h in fixtures:
 f=root/'tests/fixtures'/name
 if a.fixtures:f.write_bytes((a.fixtures/name).read_bytes())
 else:
  url=f'https://github.com/s10459020/MoneyWidget/releases/download/sam-app-moneywidget-test-v{v}/{asset}';print('FETCH',url,flush=True)
  with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'SAM-L03-ci'}),timeout=40) as resp:f.write_bytes(resp.read(n+1))
 assert f.stat().st_size==n and sha(f)==h,(name,'FIXTURE_HASH')
print('PASS public fixture exact hashes 4/4',flush=True)
old_product=out/'old-product';old_product.mkdir(exist_ok=True)
for name,n,h in [('sam-manager-l3-test.js',40814,'7ab07bd8cdcd2ea7050c3c50c5c827eda003a6345e815279af3ebf840a37ea84'),('sam-manager-l3-test.manifest.json',463,'abc86cb06086f4e3ab69d83f29a6c03cecb3364e49731a0315435a9e4baa6762')]:
 f=old_product/name
 if a.fixtures:f.write_bytes((a.fixtures/'old-product'/name).read_bytes())
 else:
  url='https://github.com/s10459020/SAM/releases/download/sam-manager-l3-test-v0.2.0/'+name
  with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'SAM-L04-R2-ci'}),timeout=40) as resp:f.write_bytes(resp.read(n+1))
 assert f.stat().st_size==n and sha(f)==h,(name,'OLD_PRODUCT_HASH')
print('PASS old published Manager exact hashes 2/2',flush=True)
run('loader-build-a',[sys.executable,'build.py'],root/'l01');loader=root/'l01/build/SAM.js';loader_sha=sha(loader);assert loader.stat().st_size==24442 and loader_sha=='07d4edd58dff3da25a86ec19509627a29c86ba7ae4a0af269b304230c34dee71';fixed=loader.read_bytes();run('loader-build-b',[sys.executable,'build.py'],root/'l01');assert loader.read_bytes()==fixed
product=out/'release';product2=out/'repeat';prodargs=[sys.executable,'build.py','--channel','test','--version',version,'--commit',manager_commit];run('manager-build-a',prodargs+['--out',str(product)]);run('manager-build-b',prodargs+['--out',str(product2)]);assert all((product2/f.name).read_bytes()==f.read_bytes() for f in product.iterdir());shutil.rmtree(product2)
if 'managerBuildCommit' in rel:
 assert sha(product/'sam-manager-l3-test.js')==rel['managerSha256'] and sha(product/'sam-manager-l3-test.manifest.json')==rel['managerManifestSha256']
for v,letter,commit in [('0.0.1','a','1'*40),('0.0.2','b','2'*40)]:run('fixture-build-'+letter,[sys.executable,'build.py','--channel','test','--version',v,'--commit',commit,'--out',str(root/'build'/('fixture-'+letter))]+(['--gui-fixture-b'] if letter=='b' else []))
for f in list((root/'src').glob('*.js'))+list((root/'l01/src').glob('*.js'))+list(product.glob('*.js')) :subprocess.run(['node','--check',str(f)],check=True)
subprocess.run(['node','--input-type=module','--check'],input=loader.read_bytes(),check=True)
run('loader-regression',['node','--test','tests/loader.test.cjs','tests/native.test.cjs'],root/'l01')
run('manager-functional',['node','--test','tests/manager.test.cjs','tests/pair.test.cjs'],env={'SAM_PRODUCT_DIR':str(product),'SAM_OLD_PRODUCT_DIR':str(old_product)});
for k in ('INSTALL','UPDATE','REMOVE','ROLLBACK'):run('manager-fault-'+k.lower(),['node','--test','tests/fault.test.cjs'],env={'FAULT_KIND':k})
run('manager-browser',[sys.executable,'tests/browser.py']);run('gui-lab-browser',[sys.executable,'tests/gui-lab-browser.py']);run('progress-browser',[sys.executable,'tests/progress-browser.py']);run('product-identity',['node','--test','tests/product.test.cjs'],env={'SAM_PRODUCT_DIR':str(product),'SAM_BUILD_COMMIT':manager_commit})
run('pages-build',[sys.executable,'pages.py','--loader',str(loader),'--manager-manifest',str(product/'sam-manager-l3-test.manifest.json'),'--loader-commit',a.commit,'--loader-sha',loader_sha,'--out',str(out/'pages')]);run('pages-browser',[sys.executable,'tests/pages.test.py',str(out/'pages')]);
# Second Pages build proves exact fixed content, no timestamp.
with tempfile.TemporaryDirectory() as d:
 run('pages-build-repeat',[sys.executable,'pages.py','--loader',str(loader),'--manager-manifest',str(product/'sam-manager-l3-test.manifest.json'),'--loader-commit',a.commit,'--loader-sha',loader_sha,'--out',d]);assert all((Path(d)/f.name).read_bytes()==f.read_bytes() for f in (out/'pages').iterdir())
(out/'commit.txt').write_text(a.commit+'\n');(out/'sha256.json').write_text(json.dumps({str(f.relative_to(out)):{'bytes':f.stat().st_size,'sha256':sha(f)} for f in sorted(out.rglob('*')) if f.is_file()},indent=2)+'\n');print('PASS reproducible Loader/Manager/Pages, all integrated regression',flush=True)
