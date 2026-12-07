from pathlib import Path
import tempfile, hashlib, subprocess, sys, shutil
p=Path(__file__).resolve().parent
manager=p.parent/'manager'
# Generated synthetic test assets are not published or tracked as extra source.
with tempfile.TemporaryDirectory() as tmp:
    dst=Path(tmp)
    shutil.copytree(manager/'src',dst/'src')
    for name in ('build.py','base.js'):
        shutil.copyfile(manager/name,dst/name)
    for out,ch,v,h in [('seed-fixture.js','test','0.0.1','1'),('next-fixture.js','test','0.0.3','3'),('official-fixture.js','official','0.0.1','4')]:
        args=[sys.executable,'build.py',ch,v,h*40]
        subprocess.run(args,cwd=dst,check=True)
        data=(dst/'manager-fixture.js').read_bytes()
        subprocess.run(args,cwd=dst,check=True)
        assert data==(dst/'manager-fixture.js').read_bytes(),out
        (p/out).write_bytes(data)
        print('PASS',out,hashlib.sha256(data).hexdigest())
