from pathlib import Path
import tempfile, hashlib, subprocess, sys, shutil
p=Path(__file__).parent
manager=p.parent/'manager'
# Rebuild from the tracked manager sources without a duplicate archive or changing tracked fixtures.
with tempfile.TemporaryDirectory() as tmp:
    dst=Path(tmp)
    shutil.copytree(manager/'src',dst/'src')
    for name in ('build.py','base.js'):
        shutil.copyfile(manager/name,dst/name)
    for out,ch,v,h in [('seed-fixture.js','test','0.0.1','1'),('next-fixture.js','test','0.0.3','3'),('official-fixture.js','official','0.0.1','4')]:
        subprocess.run([sys.executable,'build.py',ch,v,h*40],cwd=dst,check=True)
        data=(dst/'manager-fixture.js').read_bytes()
        assert data==(p/out).read_bytes(),out
        print('PASS',out,hashlib.sha256(data).hexdigest())
