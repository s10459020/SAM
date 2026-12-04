"""Build deterministic SAM-03 synthetic Core candidates and release manifests."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
TEMPLATE = ROOT / "src" / "core" / "synthetic-core-template.js"
BOOTSTRAP = ROOT / "src" / "bootstrap" / "sam-bootstrap.js"
OUTPUT_ROOT = ROOT / "artifacts" / "sam-03"
CANDIDATES = (
    {"directory": "test-v1", "version": "0.1.0", "increment": 1, "label": "Synthetic V1"},
    {"directory": "test-v2", "version": "0.2.0", "increment": 5, "label": "Synthetic V2"},
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--build-commit", required=True, help="40-character source Commit SHA")
    return parser.parse_args()


def render_candidate(template: str, candidate: dict[str, object]) -> bytes:
    rendered = (
        template.replace("__SAM_VERSION__", str(candidate["version"]))
        .replace("__SAM_INCREMENT__", str(candidate["increment"]))
        .replace("__SAM_LABEL__", str(candidate["label"]))
    )
    if "__SAM_" in rendered:
        raise ValueError("unresolved template token")
    return rendered.replace("\r\n", "\n").encode("utf-8")


def main() -> int:
    args = parse_args()
    if not re.fullmatch(r"[0-9a-f]{40}", args.build_commit):
        raise SystemExit("--build-commit must be a lowercase 40-character SHA")

    template = TEMPLATE.read_text(encoding="utf-8")
    bootstrap_bytes = BOOTSTRAP.read_text(encoding="utf-8").replace("\r\n", "\n").encode("utf-8")
    bootstrap_path = OUTPUT_ROOT / "sam-bootstrap.js"
    bootstrap_path.parent.mkdir(parents=True, exist_ok=True)
    bootstrap_path.write_bytes(bootstrap_bytes)
    candidates: list[dict[str, object]] = []
    for candidate in CANDIDATES:
        output_directory = OUTPUT_ROOT / str(candidate["directory"])
        output_directory.mkdir(parents=True, exist_ok=True)
        core_bytes = render_candidate(template, candidate)
        digest = hashlib.sha256(core_bytes).hexdigest()
        core_path = output_directory / "sam-core-test.js"
        manifest_path = output_directory / "sam-core-test.manifest.json"
        core_path.write_bytes(core_bytes)
        manifest = {
            "schema": "sam-core-release/v1",
            "channel": "test",
            "version": candidate["version"],
            "dataSchema": 1,
            "entry": "module.exports.run",
            "bootstrap": {"min": "1.0.0", "maxExclusive": "2.0.0"},
            "releaseTag": f"sam-core-test-v{candidate['version']}",
            "buildCommit": args.build_commit,
            "asset": {
                "name": "sam-core-test.js",
                "bytes": len(core_bytes),
                "sha256": digest,
            },
            "publication": {
                "releaseKind": "prerelease",
                "repositoryId": 1483096369,
                "thirdPartyCode": False,
                "binaryAssets": False,
                "licenseApproval": "required-before-publication",
            },
        }
        manifest_bytes = (json.dumps(manifest, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
        manifest_path.write_bytes(manifest_bytes)
        candidates.append(
            {
                "directory": str(output_directory.relative_to(ROOT)).replace("\\", "/"),
                "version": candidate["version"],
                "coreBytes": len(core_bytes),
                "coreSha256": digest,
                "manifestBytes": len(manifest_bytes),
                "manifestSha256": hashlib.sha256(manifest_bytes).hexdigest(),
            }
        )

    summary = {
        "buildCommit": args.build_commit,
        "bootstrap": {
            "path": "artifacts/sam-03/sam-bootstrap.js",
            "bytes": len(bootstrap_bytes),
            "sha256": hashlib.sha256(bootstrap_bytes).hexdigest(),
        },
        "candidates": candidates,
    }
    summary_path = OUTPUT_ROOT / "candidate-summary.json"
    summary_path.parent.mkdir(parents=True, exist_ok=True)
    summary_path.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
