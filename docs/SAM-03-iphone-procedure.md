# SAM-03 shortest iPhone verification procedure

Status for this delivery: `NOT_RUN`. This is a procedure for SAM-04 after separate publication approval and real public Pre-release assets exist.

## Prerequisites

- Record the approved Bootstrap file SHA-256 and import that Bootstrap into Scriptable once.
- Make both approved test Pre-releases available first; record their Release IDs, Asset IDs, manifest/Core byte counts, and SHA-256 values after remote readback.
- Do not import any diagnostic script. The remotely installed synthetic Test Core contains a Test-only diagnostics menu. Only Bootstrap is manually imported.
- Do not use real scripts or data. Do not select Official during synthetic tests.

## Procedure

1. Run the same imported Bootstrap. Record the Bootstrap SHA-256 shown in its first screen and confirm it matches the approved value.
2. Select Test. With no Core installed, confirm the screen offers exact candidate details and never falls back from Official automatically. Cancel once and confirm no Core appears.
3. Repeat, explicitly select V1 from the eligible Test candidates, approve its exact asset, and confirm staging. Rerun the unchanged Bootstrap, choose Test, then Run to confirm module loading; choose Run counter. Confirm Synthetic V1, version `0.1.0`, increment `+1`, and count `1`; rerun and choose Run counter, confirm count `2`.
4. From the same Bootstrap choose Test, then Rescue; explicitly select V2. Confirm its exact Release/Asset IDs, bytes, and SHA-256. Stage, rerun, choose Run and Run counter, and confirm Synthetic V2, version `0.2.0`, increment `+5`, and persistent count `7`.
5. From Bootstrap choose Test → Run; in the remotely delivered Test Core choose Make Test Core missing and confirm. This operation does not increment the counter. Run the unchanged Bootstrap, choose Test, verify Core is not executed, then use rescue to reinstall the exact approved candidate. Rerun and confirm the count remains compatible.
6. After reinstall and fresh load, choose Corrupt Test Core in the same Test Core menu and confirm. This operation does not increment the counter. Repeat the same rescue check. Confirm no manual JavaScript re-import is needed.
7. Exercise offline and cancel paths by disabling network or cancelling exact approval. Confirm the existing valid Core/data remains usable and a safe stop is not recorded as a successful rescue. A wrong-digest network fault remains a controlled desktop injection unless a separately approved invalid remote fixture is available; never alter approved release assets to induce a failure.
8. Capture diagnostics: Bootstrap SHA-256, visible Core version/behavior/count, Release and Asset IDs, displayed SHA-256/bytes, transaction/recovery status, errors, and screenshots.
9. After evidence capture, from the confirmed Test Core menu choose Delete entire Test root and explicitly confirm. There is no diagnostic backup version library; reinstall from the approved remote source if necessary. Confirm the Official root was never touched.

If Bootstrap itself must be replaced or re-imported, stop and report the exact reason; that is outside the normal Core rescue claim.
