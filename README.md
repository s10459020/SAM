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

Environment initialization only. No release, product feature, or phone operation is included in the initial commit.

## Collaboration

GitHub Issues are the primary two-way coordination channel. Persistent working rules and message requirements are defined in `AGENTS.md`.
