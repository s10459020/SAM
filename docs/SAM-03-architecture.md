# SAM-03 architecture and trust contract

## Scope

SAM-03 provides one manually imported Bootstrap, one effective Core per environment, a manual rescue path that does not first execute Core, two synthetic test candidates, and a local regression model. It does not provide Bootstrap self-update, full historical version management, background update checks, a backend, credentials, real data, or MoneyWidget integration.

## Fixed local layout

The Bootstrap always uses `FileManager.local()` and fixed paths under its local documents directory:

```text
SAM/
  official/
    core.js
    current.json
    data/
  test/
    core.js
    current.json
    data/counter.json
```

`core.next.js`, `core.recovery.js`, `current.recovery.json`, and `transaction.json` are temporary transaction material, not a local version library. Official and Test never share code, metadata, or data roots.

## User flow

1. Bootstrap shows Official first and Test second. There is no automatic Test fallback.
2. If the chosen environment has a valid installed Core, Bootstrap offers either normal execution or rescue. Normal execution makes no remote request.
3. Rescue is selected before `importModule`, so it remains available after a Core bug. Missing, corrupt, incompatible, and syntactically unloadable Core is not executed.
4. Test discovery lists eligible compatible remote candidates when more than one exists; newest is first, and the user can explicitly select another. Official remains latest only. The chosen candidate's exact repository, channel, Release ID/tag, Asset ID/name, version, byte count, SHA-256, and current state are presented before download approval.
5. A confirmed candidate is downloaded, checked, staged, promoted, read back, and only then confirmed. Bootstrap asks the user to rerun before execution, avoiding same-process module-cache assumptions.

Scriptable documents that `importModule` accepts an absolute file path and returns `module.exports`: <https://scriptable.app/docs/reference/importmodule/>.

## Controlled source and channel policy

The Bootstrap pins all of the following:

- GitHub Repository ID `1483096369` and full name `s10459020/SAM`.
- HTTPS GitHub API endpoints only.
- Official channel: published stable Release, fixed `sam-core-official.js` and manifest names, and the selected public Release itself must be immutable, published and bound to a stable vX.Y.Z manifest; no repository-admin endpoint is used. Installed valid Official versions cannot downgrade or change identity at the same version.
- Test channel: published Pre-release with `sam-core-test-v` tag prefix and fixed `sam-core-test.js` and manifest names.
- Release asset API URL derived from the pinned Repository and numeric Asset ID.
- Manifest schema, Bootstrap compatibility range, data schema, exact bytes, and SHA-256.

The v1 manifest contains only `schema`, `channel`, `version`, `dataSchema`, `entry`, `bootstrap.min`, `bootstrap.maxExclusive`, `releaseTag`, `buildCommit`, and `asset` (`name`, `bytes`, `sha256`). The Bootstrap validates every operational field; rights and publication decisions live in the separate publication review.

GitHub documents SHA-256 asset digests and binary download responses, including `200` or redirect behavior: <https://docs.github.com/en/rest/releases/assets>. GitHub immutable releases lock the associated tag and assets after publication: <https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases>.

The manifest asset and Core asset must each match GitHub's `sha256:` digest. The Core must also match the digest and byte count in the verified manifest. A digest detects byte changes relative to the metadata received over the same GitHub trust path; it is not independent publisher authentication or signature verification.

## Request and redirect handling

The Scriptable adapter uses `Request.load()` with a 30-second idle timeout, rejects insecure TLS, sets an explicit GitHub API version, restricts redirect requests with `onRedirect`, and validates the final `response.url`. Allowed final hosts are `api.github.com`, `github.com`, `objects.githubusercontent.com`, and `release-assets.githubusercontent.com`. Scriptable documents `onRedirect`, `response.url`, raw `Data` loading, and timeout behavior: <https://scriptable.app/docs/reference/request/>.

JSON eligibility is capped at 128 KiB and Core eligibility at 512 KiB. GitHub metadata size is checked before asset download; received bytes are checked again after loading. Scriptable exposes no streaming response or byte-limit abort in the documented `Request` API, so the in-memory network transfer cannot be hard-stopped at the byte boundary before `load()` resolves. The implementation therefore fails closed after receipt and only downloads pinned GitHub release assets whose declared sizes are already within policy. This residual memory-bound limitation requires phone validation and review; it is not represented as a proven hard transport bound.

## Replacement and recovery

The implementation does not assume `FileManager.move()` is atomic. Scriptable documents file copy, move, write, and remove operations but does not state an atomic replacement guarantee: <https://scriptable.app/docs/reference/filemanager/>.

The transaction is:

1. Write and read-back verify `core.next.js`.
2. Write `transaction.json` with the exact candidate and prior state.
3. Copy a valid prior Core and metadata to temporary recovery files. An invalid prior installation is quarantined but never treated as a usable rollback.
4. Promote the staged Core to fixed `core.js`.
5. Read back byte count, SHA-256, and JavaScript syntax.
6. Write fixed `current.json`, then re-inspect the complete installed state; this is pending confirmation, not a confirmed load.
7. On a fresh invocation, explicitly choose Run; import the verified module and check its run export before clearing recovery material. Rescue before import restores a verified prior Core or abandons the unconfirmed candidate without touching data.

On reentry, Bootstrap processes the journal before loading Core. It preserves a verified promoted or resumed candidate pending actual module-load confirmation, restores a verified prior Core, or stops with recovery material retained. The journal is written once, not replaced at intermediate phases; an orphaned journal staging file or other orphaned recovery material causes a safe stop. A safe stop is not successful rescue. Installation never modifies environment data. A candidate with a different data schema is rejected, preventing an older program from running against changed data.

## Known limits and unproven behavior

- `PHONE: NOT_RUN`. Desktop tests use actual Bootstrap JavaScript with injected filesystem, HTTP, and UI adapters; they do not prove Scriptable/iOS behavior.
- No real Release ID, Asset ID, redirect chain, asset download, immutable-release readback, or public credential-free request exists in this round.
- The repository is public and its identity was independently read back; real credential-free Scriptable release/asset retrieval still requires phone evidence.
- JavaScript compilation checks syntax only. Actual `importModule` and native API behavior require SAM-04 phone evidence.
- The embedded SHA-256 implementation passes desktop known-vector and transaction tests but has not run in Scriptable.
- No independent publisher signature or attestation verification is implemented.
