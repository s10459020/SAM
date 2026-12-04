# SAM-03 local test evidence

- Instruction: `SAM-03-REQ-20261204-002`
- Source/build Commit: `eeea991bf9520728050285616c9dd7b3f7ec316d`
- Execution environment: Windows desktop, Python 3.15.2, portable official Node.js 24.22.3 LTS
- Node executable SHA-256 verification: `86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6` matched the Node.js published Windows x64 binary hash
- Phone: `NOT_RUN`
- Real GitHub Release/Asset: `NOT_RUN`

## Reproducible commands

```powershell
py scripts/build_candidates.py --build-commit eeea991bf9520728050285616c9dd7b3f7ec316d
& "$env:LOCALAPPDATA\SAM-Tools\node-v24.22.3\node.exe" tests/bootstrap.test.js
& "$env:LOCALAPPDATA\SAM-Tools\node-v24.22.3\node.exe" tests/candidates.test.js
git diff --check
```

## Raw result summary

```text
bootstrap.test.js: RESULT 23/23 passed
candidates.test.js: RESULT 5/5 passed
deterministic second build: PASS (all artifact SHA-256 values unchanged)
Python build script compilation: PASS
git diff --check: PASS
phone: NOT_RUN
real GitHub API Release/Asset/download/readback: NOT_RUN
```

## Regression matrix

| Scenario | Result | Evidence type |
|---|---:|---|
| SHA-256 known vector | PASS | Actual Bootstrap JavaScript on Node |
| First install | PASS | Injected filesystem |
| Valid Core normal load without remote request | PASS | Injected filesystem/HTTP counter |
| Manual rescue before Core execution | PASS | Injected UI/HTTP |
| Missing Core | PASS safe stop offline | Injected filesystem/HTTP |
| Corrupt Core not executed | PASS | Injected filesystem |
| Corrupt Core quarantined and replaced | PASS | Injected filesystem/HTTP |
| Compatible V1 to V2 with unchanged Bootstrap | PASS | Actual Bootstrap JavaScript |
| Persistent synthetic count V1 +1 and V2 +5 | PASS | Actual generated candidate JavaScript |
| Candidate synthetic data interrupted write recovery | PASS | Actual generated candidate JavaScript with injected filesystem |
| Cancel before Core download | PASS | Injected UI/HTTP request log |
| Offline | PASS safe stop | Injected HTTP failure |
| Wrong digest | PASS rejected | Injected HTTP bytes |
| Truncated asset | PASS rejected | Injected HTTP bytes |
| Wrong source | PASS rejected | Injected GitHub metadata |
| Path escape name | PASS rejected | Injected manifest |
| Incompatible Bootstrap range | PASS rejected | Injected manifest |
| Untrusted redirect | PASS rejected | Injected final URL |
| Private source | PASS rejected | Injected repository metadata; matches current deployment limitation |
| Interrupted first installation | PASS resumed verified stage | Injected transaction state |
| Interrupted replacement | PASS restored verified prior Core | Injected transaction state |
| Interrupted confirmation | PASS completed verified promoted Core | Injected transaction state |
| Unrecoverable reentry | PASS retained material and stopped | Injected transaction state |
| Incompatible persisted data | PASS rejected and preserved | Injected filesystem |
| Safe cleanup | PASS after confirmed transaction | Injected filesystem |
| Official immutable Release policy | CODED, NOT_RUN remotely | Static policy inspection only |
| Scriptable `Request`, `FileManager`, `importModule` behavior | NOT_RUN | Requires SAM-04 iPhone evidence |

Safe stop cases are recorded as rejection/safe-stop evidence, not successful rescue. Successful rescue requires a confirmed installed Core.

## Candidate artifact evidence

The authoritative generated list is `artifacts/sam-03/candidate-summary.json`.

- Bootstrap: 32,475 bytes; SHA-256 `289e89b36c0427479591957c27ed4e51c63f8e3e396b107054276bd68e678b92`
- Test V1 Core `0.1.0`: 3,904 bytes; SHA-256 `99a3d156e1b83c3c8a04b277a85f00d5b6a65b2f19e8630bdab825986fa112b5`
- Test V1 manifest: 652 bytes; SHA-256 `95d974c48cc6c648fcf9e1fbdfe3713ae6905ac3ba677c5c22be158a2aab8fab`
- Test V2 Core `0.2.0`: 3,904 bytes; SHA-256 `4f1100149f254848fc188b20b64be0dda7b7121773d0274883a30d4df6b7d762`
- Test V2 manifest: 652 bytes; SHA-256 `ab646ec9df352e891bc404924c701421ad1e3cffb780c1c7d2903d4b5a41c2d7`

Release IDs, Asset IDs, remote URLs, GitHub download/readback digests, and phone results do not exist yet and are intentionally not fabricated.
