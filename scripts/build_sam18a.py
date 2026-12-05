from pathlib import Path
import hashlib, json, subprocess
root=Path(__file__).resolve().parent.parent
base="65f6330e63bf50978fcb640e120d5fd60a814b2b"
fixed=subprocess.check_output(["git","show",base+":src/bootstrap/sam-bootstrap.js"],cwd=root)
assert hashlib.sha256(fixed).hexdigest()=="046737f9e5398bcaa0bdf9fbb2ba1a4ee58243c8ecd8c0b328c78e3a673a2e94"
old=fixed.decode()
# Extract the unchanged SHA constants/functions only (not the previous update engine).
constants=old[old.index("  const SHA256_K ="):old.index("  class SAMError")]
hashcode=old[old.index("  function rotr("):old.index("  function parseVersion(")]
assert "function sha256Hex" in hashcode
commit=subprocess.check_output(["git","rev-parse","HEAD"],cwd=root,text=True).strip()
assert len(commit)==40
src=root/"src/three-layer"
out=root/"artifacts/sam-18/round-a"
out.mkdir(parents=True,exist_ok=True)
raw=(src/"updater-a.js").read_text().replace("__BUILD_COMMIT__",commit).encode()
assert b"__BUILD_COMMIT__" not in raw
manifest={"schema":"sam-updater-release/v1","component":"updater","channel":"test","version":"0.1.0","buildCommit":commit,"api":1,"bootstrapApi":{"min":1,"maxExclusive":2},"releaseTag":"sam-updater-test-v0.1.0","asset":{"name":"sam-updater-test.js","bytes":len(raw),"sha256":hashlib.sha256(raw).hexdigest()}}
data=(json.dumps(manifest,indent=2)+"\n").encode()
template=(src/"bootstrap-a.template.js").read_text()
assert template.count("  // __HASH_IMPLEMENTATION__")==1
assert "const ANCHOR = null;" in template
template=template.replace("  // __HASH_IMPLEMENTATION__ is injected at build time from the fixed, tested baseline.",constants+hashcode)
for name,content in [("sam-updater-test.js",raw),("sam-updater-test.manifest.json",data),("sam-bootstrap-a.UNBOUND.js",template.encode())]:
    (out/name).write_bytes(content)
    print("SAM18_A",name,len(content),hashlib.sha256(content).hexdigest())
