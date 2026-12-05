from pathlib import Path
import hashlib, json, subprocess, re
root=Path(__file__).resolve().parent.parent
sha=lambda b:hashlib.sha256(b).hexdigest()
legacy_commit="c86847fe7375358953fd0e848cde6124d746b713"
legacy=subprocess.check_output(["git","show",legacy_commit+":src/three-layer/updater-a.js"],cwd=root).replace(b"__BUILD_COMMIT__",legacy_commit.encode())
assert len(legacy)==1110 and sha(legacy)=="79231b2b623853c9b149efcc6d63762c517a2661f5fc89f053addb86ef4eb3f3"
assert sha((root/"src/bootstrap/sam-bootstrap.js").read_bytes())=="046737f9e5398bcaa0bdf9fbb2ba1a4ee58243c8ecd8c0b328c78e3a673a2e94"
commit=subprocess.check_output(["git","rev-parse","HEAD"],cwd=root,text=True).strip();assert re.fullmatch("[0-9a-f]{40}",commit)
src=root/"src/three-layer"
raw=(src/"updater-repair.js").read_text().replace("__BUILD_COMMIT__",commit).encode();assert b"__BUILD_COMMIT__" not in raw
manifest={"schema":"sam-updater-release/v1","component":"updater","channel":"test","version":"0.1.1","buildCommit":commit,"api":1,"bootstrapApi":{"min":1,"maxExclusive":2},"releaseTag":"sam-updater-test-v0.1.1","asset":{"name":"sam-updater-test.js","bytes":len(raw),"sha256":sha(raw)}}
bootstrap=(src/"bootstrap-repair.template.js").read_bytes();assert bootstrap.count(b"const ANCHOR = null; // __REPAIR_ANCHOR__")==1
out=root/"artifacts/sam-20";out.mkdir(parents=True,exist_ok=True)
for n,b in [("sam-updater-test.js",raw),("sam-updater-test.manifest.json",(json.dumps(manifest,indent=2)+"\n").encode()),("sam-bootstrap-repair.UNBOUND.js",bootstrap),("fixture-legacy-0.1.0.js",legacy)]:
 (out/n).write_bytes(b);print("SAM20",n,len(b),sha(b))
