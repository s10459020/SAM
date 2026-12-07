from pathlib import Path
import tempfile, zipfile, hashlib, subprocess, sys, shutil
p=Path(__file__).parent
z=p/'SAM-L10-C02-manager-engineering.zip'
assert hashlib.sha256(z.read_bytes()).hexdigest()=='cd1800b60c5ab75803d89b0eed9ef4c28101383f4758f6e9ef25f2ea8c63fdeb'
with tempfile.TemporaryDirectory() as tmp:
    with zipfile.ZipFile(z) as f:
        assert f.testzip() is None
        f.extractall(tmp)
    for out,ch,v,h in [('seed-fixture.js','test','0.0.1','1'),('next-fixture.js','test','0.0.3','3'),('official-fixture.js','official','0.0.1','4')]:
        subprocess.run([sys.executable,'build.py',ch,v,h*40],cwd=tmp,check=True)
        data=(Path(tmp)/'manager-fixture.js').read_bytes()
        assert data==(p/out).read_bytes(),out
        print('PASS',out,hashlib.sha256(data).hexdigest())
