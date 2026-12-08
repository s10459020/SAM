from pathlib import Path
import sys,hashlib
p=Path(__file__).parent
raw=Path(sys.argv[1]).read_bytes();expected='1d1ea57f257cd504fe1a1012dc99882eb1daa0f6c638c69e759d2cd3ad09b357'
assert hashlib.sha256(raw).hexdigest()==expected, 'unexpected Pages base'
anchor=b'</main>';section=(p/'page-section.html').read_bytes()
assert raw.count(anchor)==1 and b'id="r4-acceptance"' not in raw
out=raw.replace(anchor,section+anchor,1)
assert out.replace(section,b'',1)==raw
Path(sys.argv[2]).write_bytes(out)
print('Prepared exact additive page candidate, not published',hashlib.sha256(out).hexdigest())
