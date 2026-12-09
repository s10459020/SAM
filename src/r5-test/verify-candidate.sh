#!/usr/bin/env bash
# Shared local/CI verification for a coherent R5 Core candidate. No publishing.
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
commit=${1:?Supply the fixed source commit (fixture identity for local preflight)}
[[ $commit =~ ^[0-9a-f]{40}$ ]]
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
unset SAM_BUILD_OUT
python3 build.py
SAM_BUILD_OUT="$work/rebuild" python3 build.py
cmp built/SAM.js "$work/rebuild/SAM.js"
cmp built/Installer.js "$work/rebuild/Installer.js"
sha256sum built/*.js
node tests/r5-deployment.cjs | tee "$work/deploy.log"
grep -F '25/25 expected outcomes' "$work/deploy.log"
node tests/core-integration.cjs | tee "$work/core.log"
grep -F '29/29 passed' "$work/core.log"
SAM_TEST_CLOUD=1 node tests/core-integration.cjs | tee "$work/core-cloud.log"
grep -F '29/29 passed' "$work/core-cloud.log"
node tests/release-integration.cjs | tee "$work/release.log"
grep -F '3/3 passed' "$work/release.log"
python3 stage-release.py --sam-version 0.0.0 --installer-version 0.0.0 --commit "$commit" --out "$work/staged"
cmp built/SAM.js "$work/staged/sam/SAM.js"
cmp built/Installer.js "$work/staged/installer/Installer.js"
