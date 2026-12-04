# SAM — Scriptable Application Manager

SAM is an application manager for [Scriptable](https://scriptable.app/). This repository is currently limited to engineering-environment initialization; product work for SAM-03 has not started.

## Architecture baseline

- A fixed Bootstrap loads a dynamically updateable Core.
- A phone imports only the Bootstrap during first-time setup.
- Development remains modular; publication produces a single JavaScript file.
- Standard and developer modes share the same overwrite-based update mechanism.
- Production and test environments remain isolated.
- MoneyWidget is maintained in a separate repository and is outside this repository's scope.

## Repository layout

```text
docs/           Project documentation
scripts/        Build and engineering utilities
src/bootstrap/  Fixed Scriptable bootstrap source
src/core/       Dynamic core modules
tests/          Automated tests
dist/           Generated single-file publication output (ignored)
```

## Current status

SAM-03 local candidate work is in progress. Source, tests, and candidate artifacts remain local pending a separate publication approval. No Release or phone operation has been performed.

## Local verification

The Bootstrap regression suite uses an injected in-memory platform and the actual Bootstrap JavaScript. Candidate builds are deterministic for a supplied source Commit:

```text
python scripts/build_candidates.py --build-commit <40-character-source-commit>
node tests/bootstrap.test.js
node tests/candidates.test.js
```

See `docs/SAM-03-architecture.md`, `docs/SAM-03-iphone-procedure.md`, and `docs/SAM-03-publication-review.md` for the contract, phone procedure, and publication blockers. The generated `artifacts/sam-03/candidate-summary.json` records exact bytes and hashes; Issue #2 contains the test result.

## Collaboration

GitHub Issues are the primary two-way coordination channel. Persistent working rules and message requirements are defined in `AGENTS.md`.
