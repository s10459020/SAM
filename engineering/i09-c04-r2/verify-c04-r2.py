#!/usr/bin/env python3
"""Isolated candidate verification; not a publish/install operation. --full for candidate CI."""
import argparse,hashlib,json,os,pathlib,re,shutil,subprocess,tempfile,zipfile,sys
P=pathlib.Path(__file__).resolve().parent
p=argparse.ArgumentParser();p.add_argument('--full',action='store_true');p.add_argument('--logs',default=str(P/'verification-logs'));a=p.parse_args();logs=pathlib.Path(a.logs).resolve();logs.mkdir(parents=True,exist_ok=True)
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
base=P/'SAM-I09-C04-isolated-regression-20261206.zip';assert sha(base)=='6f80d27b7aa8357062c4914476ee101e5e7e92a7f688fe8a872fc43f326e7cfd'
def run(args,cwd,log,timeout=2400):
 print('START',log,flush=True)
 with (logs/log).open('w',encoding='utf-8') as f:
  r=subprocess.run(args,cwd=cwd,stdout=f,stderr=subprocess.STDOUT,text=True,timeout=timeout)
 print('RESULT',log,r.returncode,flush=True)
 assert r.returncode==0,(log,r.returncode)
 return (logs/log).read_text()
def counts(log,n):
 for k,v in [('tests',n),('pass',n),('fail',0),('cancelled',0),('skipped',0)]:assert re.search(r'^# '+k+r' '+str(v)+r'$',log,re.M),(k,v)
with tempfile.TemporaryDirectory(prefix='sam-c04-r2-ci-') as td:
 w=pathlib.Path(td)/'base';w.mkdir()
 with zipfile.ZipFile(base) as z:
  assert z.testzip() is None;z.extractall(w)
 original=json.loads((w/'manifest.json').read_text());assert len(original)==243
 for f,v in original.items():assert (w/f).stat().st_size==v['bytes'] and sha(w/f)==v['sha256'],f
 print('RESULT parent CRC + manifest 243/243',flush=True)
 for f in (P/'supplement/tests').glob('*.test.cjs'):
  assert not (w/'tests'/f.name).exists();shutil.copy2(f,w/'tests'/f.name)
 buildhash={k:v['sha256'] for k,v in original.items() if k.startswith('build/')};assert len(buildhash)==5
 for i in range(2):
  run([sys.executable,'build.py'],w,f'build-{i+1}.log',60)
  for f,d in buildhash.items():assert sha(w/f)==d,f
 print('RESULT two clean rebuilds 5/5 each, match fixed candidate',flush=True)
 js=sorted((w/'src').glob('*.js'))+sorted((w/'build').glob('*.js'))+sorted((w/'tests').glob('c04-r2-*.test.cjs'))
 for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True,timeout=10)
 print('RESULT JS syntax',len(js),'/',len(js),flush=True)
 tests=sorted(str(f.relative_to(w)) for f in (w/'tests').glob('c04-r2-*.test.cjs'))
 l=run(['node','--test',*tests],w,'r2-tests.log',300);counts(l,46)
 if a.full:
  # Old N27/N34 were written for the Alert-only entry. Preserve original bytes and
  # remove exactly these two definitions in a disposable test copy; R2 tests above
  # contain the replacement assertions for the actual WebView entry.
  f=w/'tests/native-api2.test.cjs';s=f.read_text().splitlines(keepends=True);removed=[v for v in s if re.match(r"test\('N(?:27|34) ",v)];assert len(removed)==2
  (w/'tests/native-api2-current.test.cjs').write_text(''.join(v for v in s if v not in removed))
  for f,n in [('c03.test.cjs',18),('native-api2-current.test.cjs',82),('c04-fault.test.cjs',362),('c04-targeted.test.cjs',26),('c04-legacy-entry.test.cjs',7)]:
   l=run(['node','--test','tests/'+f],w,f+'.log');counts(l,n)
  # The original browser test hardcodes /usr/bin/chromium. For a CI runner with
  # Playwright-managed Chromium use its default executable in a disposable copy.
  f=w/'tests/c03-browser.py';s=f.read_text()
  if not pathlib.Path('/usr/bin/chromium').exists():
   old="executable_path='/usr/bin/chromium',";assert s.count(old)==1;s=s.replace(old,'')
  (w/'tests/c03-browser-current.py').write_text(s)
  l=run([sys.executable,'tests/c03-browser-current.py'],w,'browser.log',120)
  assert len(re.findall(r'^B0[1-7] ',l,re.M))==7
  print('RESULT full current candidate regression + desktop browser; original historical evidence remains separate',flush=True)
 print('RESULT PASS (local isolated verification; remote CI status requires actual run identity)',flush=True)
