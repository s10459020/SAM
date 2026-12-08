from pathlib import Path
import hashlib,json,sys
p=Path(__file__).parent
sha=lambda b:hashlib.sha256(b).hexdigest()
v9=(p/'v9-module.js').read_bytes();probe=(p/'SAM-R4-Check.js').read_bytes();hashsrc=(p/'sha256.js').read_text()
assert sha(v9)=='2471a888eec4f4728868714c5d00e4222d6064133b78761482243660017fac5c'
assert sha(probe)=='dc36bb026469c0b473eddefaeada4b9613de9cb3f34802cc119754b027dad75c'
pre=(p/'carrier-prefix.js').read_text().replace('/* HASH_IMPLEMENTATION */',hashsrc).replace('/* PROBE_DIGEST */',sha(probe)).replace('/* PROBE_LITERAL */',json.dumps(probe.decode(),ensure_ascii=False))
raw=pre.encode()+v9+b'}\n';assert raw[len(pre.encode()):-2]==v9
(p/'carrier-module.js').write_bytes(raw)
print('PASS exact v9 normal path preserved',len(v9),sha(v9))
print('PASS exact isolated probe preserved',len(probe),sha(probe))
print('carrier candidate',len(raw),sha(raw))
# Deliberately no live module-manifest/version issuance. This only builds a candidate.
