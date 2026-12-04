# SAM-03 shortest iPhone verification procedure

Status for this delivery: `NOT_RUN`. This is a procedure for SAM-04 after separate publication approval and real public Pre-release assets exist.

## Prerequisites

- Record the approved Bootstrap file SHA-256 and import that Bootstrap into Scriptable once.
- Make both approved test Pre-releases available first; record their Release IDs, Asset IDs, manifest/Core byte counts, and SHA-256 values after remote readback.
- Import `tests/scriptable/sam-03-phone-diagnostics.js` only as a test fixture. It is not part of normal operation and accesses only `SAM/test`.
- Do not use real scripts or data. Do not select Official during synthetic tests.

## Procedure

1. Run the same imported Bootstrap. Record the Bootstrap SHA-256 shown in its first screen and confirm it matches the approved value.
2. Select Test. With no Core installed, confirm the screen offers exact candidate details and never falls back from Official automatically. Cancel once and confirm no Core appears.
3. Repeat, explicitly select V1 from the eligible Test candidates, approve its exact asset, and confirm installation. Rerun the unchanged Bootstrap, choose Test, then Run. Confirm Synthetic V1, version `0.1.0`, increment `+1`, and count `1`; rerun and confirm count `2`.
4. From the same Bootstrap choose Test, then Rescue; explicitly select V2. Confirm its exact Release/Asset IDs, bytes, and SHA-256. Install, rerun, and confirm Synthetic V2, version `0.2.0`, increment `+5`, and persistent count `7`.
5. Run the diagnostic fixture and choose Make Test Core missing. Run the unchanged Bootstrap, choose Test, verify Core is not executed, then use rescue to reinstall the exact approved candidate. Rerun and confirm the count remains compatible.
6. Run the diagnostic fixture and choose Corrupt Test Core. Repeat the same rescue check. Confirm no manual JavaScript re-import is needed.
7. Exercise offline and cancel paths by disabling network or cancelling exact approval. Confirm the existing valid Core/data remains usable and a safe stop is not recorded as a successful rescue.
8. Capture diagnostics: Bootstrap SHA-256, visible Core version/behavior/count, Release and Asset IDs, displayed SHA-256/bytes, transaction/recovery status, errors, and screenshots.
9. Use the diagnostic fixture to restore its paired backup if needed, then choose Delete entire Test root after evidence capture. Confirm the Official root was never touched.

If Bootstrap itself must be replaced or re-imported, stop and report the exact reason; that is outside the normal Core rescue claim.
