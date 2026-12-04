// Variables used by Scriptable.
// icon-color: deep-blue; icon-glyph: shield-alt;

const SAMUpdate = (() => {
  "use strict";

  const CONFIG = Object.freeze({
    bootstrapVersion: "1.0.0",
    repositoryId: 1483096369,
    repositoryFullName: "s10459020/SAM",
    apiBase: "https://api.github.com",
    apiVersion: "2026-03-10",
    maxJsonBytes: 128 * 1024,
    maxCoreBytes: 512 * 1024,
    requestTimeoutSeconds: 30,
    manifestSchema: "sam-core-release/v1",
    environments: Object.freeze({
      official: Object.freeze({
        label: "Official",
        releaseMode: "stable",
        assetName: "sam-core-official.js",
        manifestName: "sam-core-official.manifest.json",
      }),
      test: Object.freeze({
        label: "Test",
        releaseMode: "prerelease",
        assetName: "sam-core-test.js",
        manifestName: "sam-core-test.manifest.json",
      }),
    }),
  });

  const SHA256_K = Object.freeze([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
    0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
    0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
    0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
    0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5,
    0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  class SAMError extends Error {
    constructor(code, message, details) {
      super(message);
      this.name = "SAMError";
      this.code = code;
      this.details = details || null;
    }
  }

  function rotr(value, bits) {
    return (value >>> bits) | (value << (32 - bits));
  }

  function sha256Hex(inputBytes) {
    const bytes = Array.from(inputBytes, (value) => value & 0xff);
    const bitLength = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    const high = Math.floor(bitLength / 0x100000000);
    const low = bitLength >>> 0;
    for (let shift = 24; shift >= 0; shift -= 8) bytes.push((high >>> shift) & 0xff);
    for (let shift = 24; shift >= 0; shift -= 8) bytes.push((low >>> shift) & 0xff);

    const hash = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    const words = new Array(64);

    for (let offset = 0; offset < bytes.length; offset += 64) {
      for (let index = 0; index < 16; index += 1) {
        const start = offset + index * 4;
        words[index] = (
          (bytes[start] << 24) |
          (bytes[start + 1] << 16) |
          (bytes[start + 2] << 8) |
          bytes[start + 3]
        ) >>> 0;
      }
      for (let index = 16; index < 64; index += 1) {
        const x = words[index - 15];
        const y = words[index - 2];
        const s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3);
        const s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
        words[index] = (words[index - 16] + s0 + words[index - 7] + s1) >>> 0;
      }

      let [a, b, c, d, e, f, g, h] = hash;
      for (let index = 0; index < 64; index += 1) {
        const sum1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const choice = (e & f) ^ (~e & g);
        const temp1 = (h + sum1 + choice + SHA256_K[index] + words[index]) >>> 0;
        const sum0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const majority = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (sum0 + majority) >>> 0;
        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }

      hash[0] = (hash[0] + a) >>> 0;
      hash[1] = (hash[1] + b) >>> 0;
      hash[2] = (hash[2] + c) >>> 0;
      hash[3] = (hash[3] + d) >>> 0;
      hash[4] = (hash[4] + e) >>> 0;
      hash[5] = (hash[5] + f) >>> 0;
      hash[6] = (hash[6] + g) >>> 0;
      hash[7] = (hash[7] + h) >>> 0;
    }

    return hash.map((value) => value.toString(16).padStart(8, "0")).join("");
  }

  function parseVersion(value) {
    const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?$/.exec(value || "");
    if (!match) throw new SAMError("INVALID_VERSION", `Invalid semantic version: ${value}`);
    const parts = match.slice(1, 4).map(Number);
    ensure(parts.every(Number.isSafeInteger), "INVALID_VERSION", "Version component exceeds safe integer range.");
    return { major: parts[0], minor: parts[1], patch: parts[2], pre: match[4] || "" };
  }

  function compareVersions(left, right) {
    const a = parseVersion(left);
    const b = parseVersion(right);
    for (const key of ["major", "minor", "patch"]) {
      if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1;
    }
    if (a.pre === b.pre) return 0;
    if (!a.pre) return 1;
    if (!b.pre) return -1;
    return a.pre < b.pre ? -1 : 1;
  }

  function ensure(condition, code, message, details) {
    if (!condition) throw new SAMError(code, message, details);
  }

  function normalizeDigest(value) {
    const match = /^sha256:([0-9a-f]{64})$/i.exec(value || "");
    ensure(Boolean(match), "INVALID_DIGEST", "A GitHub SHA-256 asset digest is required.");
    return match[1].toLowerCase();
  }

  function isAllowedResponseUrl(value) {
    const match = /^https:\/\/([^/]+)(?:\/|$)/i.exec(value || "");
    if (!match) return false;
    const host = match[1].toLowerCase();
    return host === "api.github.com" ||
      host === "github.com" ||
      host === "objects.githubusercontent.com" ||
      host === "release-assets.githubusercontent.com";
  }

  function validateResponse(response, maximumBytes) {
    ensure(response && response.statusCode === 200, "HTTP_STATUS", `Expected HTTP 200, received ${response && response.statusCode}.`);
    ensure(isAllowedResponseUrl(response.finalUrl), "UNTRUSTED_REDIRECT", `Untrusted or unavailable final response URL: ${response && response.finalUrl}`);
    ensure(Array.isArray(response.bytes), "INVALID_RESPONSE", "Response did not contain bytes.");
    ensure(response.bytes.length <= maximumBytes, "DOWNLOAD_TOO_LARGE", `Response exceeded ${maximumBytes} bytes.`);
    return response;
  }

  function pathsFor(platform, environment) {
    ensure(Object.prototype.hasOwnProperty.call(CONFIG.environments, environment), "INVALID_ENVIRONMENT", "Unknown environment.");
    const root = platform.joinPath(platform.documentsDirectory(), "SAM");
    const environmentRoot = platform.joinPath(root, environment);
    return Object.freeze({
      root,
      environmentRoot,
      core: platform.joinPath(environmentRoot, "core.js"),
      metadata: platform.joinPath(environmentRoot, "current.json"),
      stage: platform.joinPath(environmentRoot, "core.next.js"),
      backup: platform.joinPath(environmentRoot, "core.recovery.js"),
      backupMetadata: platform.joinPath(environmentRoot, "current.recovery.json"),
      journal: platform.joinPath(environmentRoot, "transaction.json"),
      dataRoot: platform.joinPath(environmentRoot, "data"),
      counterData: platform.joinPath(platform.joinPath(environmentRoot, "data"), "counter.json"),
    });
  }

  function readJson(platform, path, code) {
    try {
      return JSON.parse(platform.readText(path));
    } catch (error) {
      throw new SAMError(code || "INVALID_JSON", `Invalid JSON at ${path}.`, String(error));
    }
  }

  function writeJsonAtomic(platform, path, value) {
    const temporary = `${path}.next`;
    if (platform.exists(temporary)) platform.remove(temporary);
    platform.writeText(temporary, `${JSON.stringify(value, null, 2)}\n`);
    if (platform.exists(path)) platform.remove(path);
    platform.move(temporary, path);
  }

  function verifyFile(platform, path, expectedBytes, expectedSha256) {
    ensure(platform.exists(path), "MISSING_FILE", `Missing required file: ${path}`);
    const bytes = platform.readBytes(path);
    ensure(bytes.length === expectedBytes, "SIZE_MISMATCH", `Byte count mismatch for ${path}.`);
    const actual = sha256Hex(bytes);
    ensure(actual === expectedSha256, "HASH_MISMATCH", `SHA-256 mismatch for ${path}.`, { expected: expectedSha256, actual });
    return bytes;
  }

  function compileOnly(platform, bytes) {
    const source = platform.decodeUtf8(bytes);
    ensure(typeof source === "string", "INVALID_UTF8", "Core asset is not valid UTF-8.");
    try {
      platform.compileModule(source);
    } catch (error) {
      throw new SAMError("CORE_SYNTAX", "Core asset cannot be compiled.", String(error));
    }
  }

  function validateManifest(manifest, environment) {
    const policy = CONFIG.environments[environment];
    ensure(manifest && manifest.schema === CONFIG.manifestSchema, "MANIFEST_SCHEMA", "Unsupported manifest schema.");
    ensure(manifest.channel === environment, "CHANNEL_MISMATCH", "Manifest channel does not match the selected environment.");
    parseVersion(manifest.version);
    ensure(manifest.asset && manifest.asset.name === policy.assetName, "ASSET_IDENTITY", "Manifest asset name is not the fixed channel asset name.");
    ensure(Number.isInteger(manifest.asset.bytes) && manifest.asset.bytes > 0 && manifest.asset.bytes <= CONFIG.maxCoreBytes, "ASSET_SIZE", "Manifest asset byte count is invalid.");
    ensure(/^[0-9a-f]{64}$/.test(manifest.asset.sha256 || ""), "ASSET_HASH", "Manifest SHA-256 is invalid.");
    ensure(manifest.entry === "module.exports.run", "ENTRY_CONTRACT", "Unsupported Core entry contract.");
    ensure(Number.isInteger(manifest.dataSchema) && manifest.dataSchema >= 1, "DATA_SCHEMA", "Invalid data schema.");
    ensure(manifest.bootstrap && typeof manifest.bootstrap.min === "string" && typeof manifest.bootstrap.maxExclusive === "string", "BOOTSTRAP_RANGE", "Missing Bootstrap compatibility range.");
    ensure(compareVersions(CONFIG.bootstrapVersion, manifest.bootstrap.min) >= 0, "BOOTSTRAP_INCOMPATIBLE", "Bootstrap is older than the candidate minimum.");
    ensure(compareVersions(CONFIG.bootstrapVersion, manifest.bootstrap.maxExclusive) < 0, "BOOTSTRAP_INCOMPATIBLE", "Bootstrap is outside the candidate range.");
    ensure(typeof manifest.releaseTag === "string" && manifest.releaseTag.length > 0, "RELEASE_TAG", "Manifest release tag is missing.");
    ensure(typeof manifest.buildCommit === "string" && /^[0-9a-f]{40}$/.test(manifest.buildCommit), "BUILD_COMMIT", "Manifest build Commit is invalid.");
    return manifest;
  }

  function inspectInstalled(platform, environment) {
    const paths = pathsFor(platform, environment);
    if (!platform.exists(paths.core) && !platform.exists(paths.metadata)) return { status: "missing", paths };
    try {
      ensure(platform.exists(paths.core) && platform.exists(paths.metadata), "INCOMPLETE_INSTALL", "Core and metadata must both exist.");
      const metadata = readJson(platform, paths.metadata, "INVALID_METADATA");
      ensure(metadata.schema === "sam-installed-core/v1" && metadata.channel === environment, "INVALID_METADATA", "Installed metadata is invalid.");
      parseVersion(metadata.version);
      ensure(Number.isInteger(metadata.bytes) && /^[0-9a-f]{64}$/.test(metadata.sha256 || ""), "INVALID_METADATA", "Installed metadata integrity fields are invalid.");
      const bytes = verifyFile(platform, paths.core, metadata.bytes, metadata.sha256);
      compileOnly(platform, bytes);
      if (platform.exists(paths.counterData)) {
        const data = readJson(platform, paths.counterData, "INVALID_DATA");
        ensure(data.schema === metadata.dataSchema, "DATA_SCHEMA_MISMATCH", "Installed Core data schema does not match persisted data.");
      }
      return { status: "valid", paths, metadata, bytes };
    } catch (error) {
      return { status: "invalid", paths, error };
    }
  }

  function removeIfExists(platform, path) {
    if (platform.exists(path)) platform.remove(path);
  }

  function metadataFromCandidate(candidate) {
    return {
      schema: "sam-installed-core/v1",
      channel: candidate.environment,
      version: candidate.manifest.version,
      dataSchema: candidate.manifest.dataSchema,
      bytes: candidate.bytes.length,
      sha256: candidate.sha256,
      repositoryId: CONFIG.repositoryId,
      releaseId: candidate.release.id,
      releaseTag: candidate.release.tag_name,
      assetId: candidate.asset.id,
      assetName: candidate.asset.name,
      installedAt: new Date().toISOString(),
    };
  }

  function cleanupTransaction(platform, paths) {
    removeIfExists(platform, paths.stage);
    removeIfExists(platform, paths.backup);
    removeIfExists(platform, paths.backupMetadata);
    removeIfExists(platform, `${paths.metadata}.next`);
    removeIfExists(platform, `${paths.journal}.next`);
    removeIfExists(platform, paths.journal);
  }

  function recoverInterrupted(platform, environment) {
    const paths = pathsFor(platform, environment);
    if (!platform.exists(paths.journal)) {
      // A remove-then-move journal write may be interrupted before promotion.
      // Preserve ambiguous transaction material; never run or overwrite the Core.
      const remnants = [`${paths.journal}.next`, paths.stage, paths.backup, paths.backupMetadata, `${paths.metadata}.next`];
      ensure(!remnants.some((path) => platform.exists(path)), "RECOVERY_REQUIRED", "Transaction journal is missing but recovery material remains. No Core was selected; recovery material was retained.");
      return { status: "none" };
    }
    const journal = readJson(platform, paths.journal, "CORRUPT_JOURNAL");
    ensure(journal.schema === "sam-core-transaction/v1" && journal.environment === environment, "CORRUPT_JOURNAL", "Transaction journal is invalid.");

    const expected = journal.candidate;
    try {
      const bytes = verifyFile(platform, paths.core, expected.bytes, expected.sha256);
      compileOnly(platform, bytes);
      writeJsonAtomic(platform, paths.metadata, journal.candidateMetadata);
      const installed = inspectInstalled(platform, environment);
      ensure(installed.status === "valid", "RECOVERY_CONFIRMATION", "Promoted Core could not be confirmed during recovery.");
      // Bytes and syntax are verified, but actual module load is not yet confirmed.
      return { status: "pending-load", installed };
    } catch (currentError) {
      const existing = inspectInstalled(platform, environment);
      if (journal.previous && existing.status === "valid" &&
          existing.metadata.sha256 === journal.previous.sha256 &&
          existing.metadata.version === journal.previous.version) {
        cleanupTransaction(platform, paths);
        return { status: "restored", installed: existing, cause: currentError };
      }
      if (journal.previous && platform.exists(paths.backup) && platform.exists(paths.backupMetadata)) {
        const previous = readJson(platform, paths.backupMetadata, "INVALID_RECOVERY_METADATA");
        const backupBytes = verifyFile(platform, paths.backup, previous.bytes, previous.sha256);
        compileOnly(platform, backupBytes);
        removeIfExists(platform, paths.core);
        platform.copy(paths.backup, paths.core);
        writeJsonAtomic(platform, paths.metadata, previous);
        const restored = inspectInstalled(platform, environment);
        ensure(restored.status === "valid", "RECOVERY_RESTORE_FAILED", "Previous Core could not be restored.");
        cleanupTransaction(platform, paths);
        return { status: "restored", installed: restored, cause: currentError };
      }

      if (!journal.previous && platform.exists(paths.stage)) {
        try {
          const stagedBytes = verifyFile(platform, paths.stage, expected.bytes, expected.sha256);
          compileOnly(platform, stagedBytes);
          removeIfExists(platform, paths.core);
          platform.move(paths.stage, paths.core);
          writeJsonAtomic(platform, paths.metadata, journal.candidateMetadata);
          const resumed = inspectInstalled(platform, environment);
          ensure(resumed.status === "valid", "RECOVERY_RESUME_FAILED", "First installation could not be resumed.");
          return { status: "pending-load", installed: resumed };
        } catch (stageError) {
          throw new SAMError("RECOVERY_REQUIRED", "Staged first installation is not usable. Recovery material was retained.", String(stageError));
        }
      }

      throw new SAMError("RECOVERY_REQUIRED", "No confirmed Core can be selected safely. Recovery material was retained.", String(currentError));
    }
  }

  function installCandidate(platform, candidate) {
    const environment = candidate.environment;
    const paths = pathsFor(platform, environment);
    platform.createDirectory(paths.environmentRoot, true);
    platform.createDirectory(paths.dataRoot, true);
    ensure(!platform.exists(paths.journal), "TRANSACTION_ACTIVE", "An earlier transaction must be confirmed or recovered before installation.");
    ensure(![paths.stage, paths.backup, paths.backupMetadata, `${paths.journal}.next`, `${paths.metadata}.next`].some(p => platform.exists(p)), "RECOVERY_REQUIRED", "Unresolved recovery material blocks replacement.");

    const current = inspectInstalled(platform, environment);
    if (current.status === "valid") {
      ensure(current.metadata.dataSchema === candidate.manifest.dataSchema, "DATA_SCHEMA_INCOMPATIBLE", "Candidate data schema differs from the installed Core.");
    }
    if (platform.exists(paths.counterData)) {
      const data = readJson(platform, paths.counterData, "INVALID_DATA");
      ensure(data.schema === candidate.manifest.dataSchema, "DATA_SCHEMA_INCOMPATIBLE", "Candidate is incompatible with persisted data.");
    }

    removeIfExists(platform, paths.stage);
    platform.writeBytes(paths.stage, candidate.bytes);
    verifyFile(platform, paths.stage, candidate.bytes.length, candidate.sha256);
    compileOnly(platform, candidate.bytes);

    const candidateMetadata = metadataFromCandidate(candidate);
    const journal = {
      schema: "sam-core-transaction/v1",
      environment,
      phase: "staged",
      candidate: { bytes: candidate.bytes.length, sha256: candidate.sha256 },
      candidateMetadata,
      previous: current.status === "valid" ? current.metadata : null,
      invalidPrevious: current.status === "invalid",
    };
    writeJsonAtomic(platform, paths.journal, journal);

    try {
      if (current.status === "valid") {
        removeIfExists(platform, paths.backup);
        removeIfExists(platform, paths.backupMetadata);
        platform.copy(paths.core, paths.backup);
        verifyFile(platform, paths.backup, current.metadata.bytes, current.metadata.sha256);
        platform.copy(paths.metadata, paths.backupMetadata);

      } else if (current.status === "invalid") {
        removeIfExists(platform, paths.backup);
        removeIfExists(platform, paths.backupMetadata);
        if (platform.exists(paths.core)) platform.copy(paths.core, paths.backup);
        if (platform.exists(paths.metadata)) platform.copy(paths.metadata, paths.backupMetadata);

      }

      removeIfExists(platform, paths.core);
      platform.move(paths.stage, paths.core);

      verifyFile(platform, paths.core, candidate.bytes.length, candidate.sha256);
      compileOnly(platform, candidate.bytes);

      writeJsonAtomic(platform, paths.metadata, candidateMetadata);

      const installed = inspectInstalled(platform, environment);
      ensure(installed.status === "valid", "INSTALL_CONFIRMATION", "Installed Core did not pass read-back confirmation.");

      // Keep the original journal and any verified prior Core until a fresh
      // invocation successfully imports the exact candidate and validates run().
      return installed;
    } catch (error) {
      try {
        recoverInterrupted(platform, environment);
      } catch (recoveryError) {
        throw new SAMError("INSTALL_AND_RECOVERY_FAILED", "Installation failed and no safe automatic recovery completed. Recovery material was retained.", {
          install: String(error),
          recovery: String(recoveryError),
        });
      }
      throw new SAMError("INSTALL_INTERRUPTED", "Installation was interrupted; reenter Bootstrap to verify or recover. No successful install is claimed.", String(error));
    }
  }

  function confirmPendingLoad(platform, environment) {
    const paths = pathsFor(platform, environment);
    const installed = inspectInstalled(platform, environment);
    ensure(installed.status === "valid", "CORE_UNAVAILABLE", "Core failed integrity or syntax verification.");
    const pending = platform.exists(paths.journal);
    if (pending) {
      const j = readJson(platform, paths.journal, "CORRUPT_JOURNAL");
      ensure(j.environment === environment && j.schema === "sam-core-transaction/v1" &&
        j.candidate.sha256 === installed.metadata.sha256 && j.candidate.bytes === installed.metadata.bytes,
        "RECOVERY_REQUIRED", "Pending transaction does not match installed Core.");
    }
    const core = platform.loadCore(paths.core);
    ensure(core && typeof core.run === "function", "CORE_ENTRY", "Installed Core does not export run().");
    if (pending) cleanupTransaction(platform, paths);
    return core;
  }

  function abandonPending(platform, environment) {
    const paths = pathsFor(platform, environment);
    if (!platform.exists(paths.journal)) return;
    const j = readJson(platform, paths.journal, "CORRUPT_JOURNAL");
    ensure(j.schema === "sam-core-transaction/v1" && j.environment === environment, "CORRUPT_JOURNAL", "Invalid pending transaction.");
    if (j.previous) {
      const m = readJson(platform, paths.backupMetadata, "INVALID_RECOVERY_METADATA");
      ensure(m.sha256 === j.previous.sha256 && m.version === j.previous.version, "RECOVERY_REQUIRED", "Prior metadata does not match journal.");
      compileOnly(platform, verifyFile(platform, paths.backup, m.bytes, m.sha256));
      if (platform.exists(paths.counterData)) ensure(readJson(platform, paths.counterData).schema === m.dataSchema, "DATA_SCHEMA_MISMATCH", "Prior Core is incompatible with persisted data.");
      removeIfExists(platform, paths.core);
      platform.copy(paths.backup, paths.core);
      writeJsonAtomic(platform, paths.metadata, m);
      ensure(inspectInstalled(platform, environment).status === "valid", "RECOVERY_RESTORE_FAILED", "Prior Core could not be restored.");
    } else {
      // No previously confirmed program exists. Remove only unconfirmed program
      // and metadata, never synthetic or user data.
      removeIfExists(platform, paths.core);
      removeIfExists(platform, paths.metadata);
    }
    cleanupTransaction(platform, paths);
  }

  async function requestJson(platform, url) {
    const response = validateResponse(await platform.request(url, {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": CONFIG.apiVersion,
    }), CONFIG.maxJsonBytes);
    try {
      return JSON.parse(platform.decodeUtf8(response.bytes));
    } catch (error) {
      throw new SAMError("REMOTE_JSON", `Invalid JSON from ${url}.`, String(error));
    }
  }

  function releaseListUrl(environment) {
    const base = `${CONFIG.apiBase}/repos/${CONFIG.repositoryFullName}/releases`;
    return environment === "official" ? `${base}/latest` : `${base}?per_page=20`;
  }

  function selectRelease(payload, environment) {
    if (environment === "official") {
      ensure(payload && !Array.isArray(payload), "RELEASE_RESPONSE", "Official release response is invalid.");
      ensure(payload.draft === false && payload.prerelease === false, "RELEASE_POLICY", "Official Core must use a published stable release.");
      return [payload];
    }
    ensure(Array.isArray(payload), "RELEASE_RESPONSE", "Test release response is invalid.");
    const releases = payload.filter((item) => item && item.draft === false && item.prerelease === true && /^sam-core-test-v/.test(item.tag_name || ""));
    ensure(releases.length > 0, "NO_ELIGIBLE_RELEASE", "No eligible SAM test Pre-release is available.");
    return releases;
  }

  function findAsset(release, name) {
    const matches = (release.assets || []).filter((asset) => asset && asset.name === name);
    ensure(matches.length === 1, "ASSET_IDENTITY", `Release must contain exactly one ${name} asset.`);
    const asset = matches[0];
    ensure(asset.state === "uploaded" && Number.isInteger(asset.id) && asset.id > 0, "ASSET_STATE", `Asset ${name} is not a complete uploaded asset.`);
    ensure(asset.url === `${CONFIG.apiBase}/repos/${CONFIG.repositoryFullName}/releases/assets/${asset.id}`, "ASSET_SOURCE", `Asset ${name} has an unexpected API source.`);
    return asset;
  }

  async function downloadAsset(platform, asset, maximumBytes) {
    const response = validateResponse(await platform.request(asset.url, {
      Accept: "application/octet-stream",
      "X-GitHub-Api-Version": CONFIG.apiVersion,
    }), maximumBytes);
    ensure(response.bytes.length === asset.size, "TRUNCATED_ASSET", `Downloaded bytes do not match GitHub metadata for ${asset.name}.`);
    const actual = sha256Hex(response.bytes);
    const githubDigest = normalizeDigest(asset.digest);
    ensure(actual === githubDigest, "GITHUB_DIGEST_MISMATCH", `Downloaded SHA-256 does not match GitHub metadata for ${asset.name}.`);
    return { bytes: response.bytes, sha256: actual, finalUrl: response.finalUrl };
  }

  async function discoverCandidate(platform, environment) {
    const policy = CONFIG.environments[environment];
    const repository = await requestJson(platform, `${CONFIG.apiBase}/repositories/${CONFIG.repositoryId}`);
    ensure(repository.id === CONFIG.repositoryId && repository.full_name === CONFIG.repositoryFullName, "REPOSITORY_IDENTITY", "Repository identity did not match the pinned policy.");
    ensure(repository.private === false, "PRIVATE_SOURCE", "The controlled source is not public; credential-free Scriptable discovery is unavailable.");

    const releases = selectRelease(await requestJson(platform, releaseListUrl(environment)), environment);
    const candidates = [];
    let firstError = null;
    for (const release of releases) {
      try {
        candidates.push(await inspectRelease(platform, environment, policy, repository, release));
      } catch (error) {
        if (!firstError) firstError = error;
      }
    }
    if (!candidates.length) throw firstError || new SAMError("NO_ELIGIBLE_RELEASE", "No compatible Core candidate was found.");
    if (environment === "official") return candidates[0];
    candidates.sort((a, b) => compareVersions(b.manifest.version, a.manifest.version));
    const chosen = await platform.selectTestCandidate(candidates);
    if (chosen === null) return null;
    ensure(Number.isInteger(chosen) && chosen >= 0 && chosen < candidates.length, "INVALID_SELECTION", "Selection is not an eligible candidate.");
    return candidates[chosen];
  }

  async function inspectRelease(platform, environment, policy, repository, release) {
    ensure(Number.isInteger(release.id) && release.id > 0 && typeof release.tag_name === "string", "RELEASE_IDENTITY", "Release identity is incomplete.");
    if (policy.releaseMode === "stable") {
      ensure(release.prerelease === false && release.draft === false, "CHANNEL_POLICY", "Official channel requires a published stable Release.");
      ensure(release.immutable === true, "IMMUTABILITY_REQUIRED", "The selected Official Release must itself be immutable.");
      ensure(typeof release.published_at === "string" && Number.isFinite(Date.parse(release.published_at)), "RELEASE_PUBLICATION", "Official Release has no valid publication time.");
      ensure(/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(release.tag_name), "RELEASE_TAG", "Official tag must be vX.Y.Z.");
    }
    if (policy.releaseMode === "prerelease") ensure(release.prerelease === true, "CHANNEL_POLICY", "Test channel requires a Pre-release.");

    const manifestAsset = findAsset(release, policy.manifestName);
    ensure(manifestAsset.size <= CONFIG.maxJsonBytes, "MANIFEST_SIZE", "Manifest asset is too large.");
    const manifestDownload = await downloadAsset(platform, manifestAsset, CONFIG.maxJsonBytes);
    let manifest;
    try {
      manifest = JSON.parse(platform.decodeUtf8(manifestDownload.bytes));
    } catch (error) {
      throw new SAMError("MANIFEST_JSON", "Release manifest is not valid JSON.", String(error));
    }
    validateManifest(manifest, environment);
    ensure(manifest.releaseTag === release.tag_name, "RELEASE_TAG_MISMATCH", "Manifest tag does not match the selected release.");
    if (environment === "official") {
      ensure(release.tag_name === `v${manifest.version}` && !parseVersion(manifest.version).pre, "RELEASE_VERSION_MISMATCH", "Official tag and stable manifest version must agree.");
    }

    const asset = findAsset(release, policy.assetName);
    ensure(asset.size === manifest.asset.bytes, "ASSET_SIZE_MISMATCH", "Manifest and GitHub asset sizes differ.");
    ensure(normalizeDigest(asset.digest) === manifest.asset.sha256, "ASSET_DIGEST_MISMATCH", "Manifest and GitHub asset digests differ.");
    return { environment, policy, repository, release, manifest, manifestAsset, asset, manifestDownload };
  }

  function confirmationText(discovery, current) {
    const currentDescription = current.status === "valid"
      ? `${current.metadata.version} / ${current.metadata.bytes} bytes / ${current.metadata.sha256}`
      : current.status;
    return [
      `Channel: ${discovery.environment}`,
      `Repository ID: ${CONFIG.repositoryId}`,
      `Release ID: ${discovery.release.id}`,
      `Tag: ${discovery.release.tag_name}`,
      `Asset ID: ${discovery.asset.id}`,
      `Asset: ${discovery.asset.name}`,
      `Version: ${discovery.manifest.version}`,
      `Bytes: ${discovery.manifest.asset.bytes}`,
      `SHA-256: ${discovery.manifest.asset.sha256}`,
      `Current: ${currentDescription}`,
      "",
      "The digest verifies bytes against GitHub metadata; it is not independent publisher authentication.",
    ].join("\n");
  }

  async function fetchAndInstall(platform, environment) {
    const current = inspectInstalled(platform, environment);
    const discovery = await discoverCandidate(platform, environment);
    if (!discovery) return { status: "cancelled" };
    if (environment === "official" && current.status === "valid") {
      const m = current.metadata;
      const order = compareVersions(discovery.manifest.version, m.version);
      ensure(order >= 0, "OFFICIAL_DOWNGRADE", "Official downgrade is not allowed.");
      if (order === 0) {
        ensure(m.repositoryId === CONFIG.repositoryId && m.releaseId === discovery.release.id &&
          m.releaseTag === discovery.release.tag_name && m.assetId === discovery.asset.id &&
          m.assetName === discovery.asset.name && m.bytes === discovery.manifest.asset.bytes &&
          m.sha256 === discovery.manifest.asset.sha256,
          "OFFICIAL_VERSION_CONFLICT", "Same Official version has a different identity or digest.");
        return { status: "unchanged", installed: current, discovery };
      }
    }
    const approved = await platform.confirm("Install exact Core candidate?", confirmationText(discovery, current));
    if (!approved) return { status: "cancelled" };

    const download = await downloadAsset(platform, discovery.asset, CONFIG.maxCoreBytes);
    ensure(download.sha256 === discovery.manifest.asset.sha256, "CORE_DIGEST_MISMATCH", "Core SHA-256 does not match the approved manifest.");
    compileOnly(platform, download.bytes);
    const candidate = {
      ...discovery,
      bytes: download.bytes,
      sha256: download.sha256,
    };
    const installed = installCandidate(platform, candidate);
    return { status: "installed", installed, discovery };
  }

  async function main(platform) {
    const selected = await platform.chooseEnvironment();
    if (!selected) return { status: "cancelled" };
    const environment = selected;

    try {
      const recovery = recoverInterrupted(platform, environment);
      if (recovery.status !== "none") await platform.notify("SAM recovery", `Interrupted transaction: ${recovery.status}.`);
    } catch (error) {
      await platform.notify("SAM stopped safely", `${error.code || error.name}: ${error.message}`);
      return { status: "safe-stop", error };
    }

    const current = inspectInstalled(platform, environment);
    if (current.status === "valid") {
      const action = await platform.chooseInstalledAction(current.metadata);
      if (action === "cancel") return { status: "cancelled" };
      if (action === "run") {
        try {
          const core = confirmPendingLoad(platform, environment);
          await platform.runCore(current.paths.core, {
            environment,
            environmentRoot: current.paths.environmentRoot,
            dataRoot: current.paths.dataRoot,
          }, core);
          return { status: "core-ran" };
        } catch (error) {
          const rescue = await platform.confirm("Core failed to load", `The installed Core failed before or during entry. Open rescue without another Core execution?\n\n${String(error)}`);
          if (!rescue) return { status: "safe-stop", error };
        }
      }
      try { abandonPending(platform, environment); }
      catch (error) {
        await platform.notify("SAM stopped safely", error.message);
        return { status: "safe-stop", error };
      }
    } else if (current.status === "invalid") {
      await platform.notify("Core unavailable", "The installed Core is missing, corrupt, incompatible, or unloadable. SAM will not execute it.");
    }

    try {
      const result = await fetchAndInstall(platform, environment);
      if (result.status === "unchanged") {
        await platform.notify("Core unchanged", "The exact latest Official Core is already installed.");
      }
      if (result.status === "installed") {
        await platform.notify("Core staged for confirmation", `Prepared ${result.installed.metadata.version}. Rerun Bootstrap and choose Run to verify module loading. Recovery material remains until that check passes.`);
      }
      return result;
    } catch (error) {
      await platform.notify("SAM stopped safely", `${error.code || error.name}: ${error.message}`);
      return { status: "safe-stop", error };
    }
  }

  function createScriptablePlatform() {
    const fm = FileManager.local();
    let bootstrapSha256 = "unavailable";
    try {
      bootstrapSha256 = sha256Hex(Data.fromFile(module.filename).getBytes());
    } catch (_) {
      bootstrapSha256 = "unavailable";
    }
    return {
      documentsDirectory: () => fm.documentsDirectory(),
      joinPath: (left, right) => fm.joinPath(left, right),
      exists: (path) => fm.fileExists(path),
      createDirectory: (path, intermediate) => fm.createDirectory(path, intermediate),
      readBytes: (path) => Data.fromFile(path).getBytes(),
      writeBytes: (path, bytes) => fm.write(path, Data.fromBytes(bytes)),
      readText: (path) => fm.readString(path),
      writeText: (path, text) => fm.writeString(path, text),
      copy: (source, destination) => fm.copy(source, destination),
      move: (source, destination) => fm.move(source, destination),
      remove: (path) => fm.remove(path),
      decodeUtf8: (bytes) => Data.fromBytes(bytes).toRawString("UTF-8"),
      compileModule: (source) => new Function("module", "exports", source),
      request: async (url, headers) => {
        const request = new Request(url);
        request.allowInsecureRequest = false;
        request.timeoutInterval = CONFIG.requestTimeoutSeconds;
        request.headers = { "User-Agent": "SAM-Bootstrap", ...headers };
        request.onRedirect = (redirectRequest) => isAllowedResponseUrl(redirectRequest.url) ? redirectRequest : null;
        const data = await request.load();
        return {
          statusCode: request.response.statusCode,
          finalUrl: request.response.url,
          bytes: data.getBytes(),
          headers: request.response.headers,
        };
      },
      chooseEnvironment: async () => {
        const alert = new Alert();
        alert.title = "SAM";
        alert.message = `Choose an isolated environment. Official is the default and never falls back to Test.\n\nBootstrap SHA-256: ${bootstrapSha256}`;
        alert.addAction("Official");
        alert.addAction("Test");
        alert.addCancelAction("Cancel");
        const index = await alert.presentAlert();
        return index === 0 ? "official" : index === 1 ? "test" : null;
      },
      chooseInstalledAction: async (metadata) => {
        const alert = new Alert();
        alert.title = `SAM ${metadata.channel}`;
        alert.message = `Installed Core ${metadata.version}. Running performs no remote update check.`;
        alert.addAction("Run installed Core");
        alert.addAction("Rescue / install exact candidate");
        alert.addCancelAction("Cancel");
        const index = await alert.presentAlert();
        return index === 0 ? "run" : index === 1 ? "rescue" : "cancel";
      },
      selectTestCandidate: async (candidates) => {
        if (candidates.length === 1) return 0;
        const alert = new Alert();
        alert.title = "Choose Test Core";
        alert.message = "Select one eligible remote candidate. Newest is first.";
        for (const item of candidates) alert.addAction(`${item.manifest.version} · ${item.release.tag_name} · #${item.release.id}`);
        alert.addCancelAction("Cancel");
        const index = await alert.presentSheet();
        return index >= 0 && index < candidates.length ? index : null;
      },
      confirm: async (title, message) => {
        const alert = new Alert();
        alert.title = title;
        alert.message = message;
        alert.addAction("Approve exact candidate");
        alert.addCancelAction("Cancel");
        return (await alert.presentAlert()) === 0;
      },
      notify: async (title, message) => {
        const alert = new Alert();
        alert.title = title;
        alert.message = message;
        alert.addAction("OK");
        await alert.presentAlert();
      },
      loadCore: (path) => importModule(path),
      runCore: async (path, context, core) => {
        ensure(core && typeof core.run === "function", "CORE_ENTRY", "Installed Core does not export run().");
        await core.run(context);
      },
    };
  }

  return Object.freeze({
    CONFIG,
    SAMError,
    sha256Hex,
    compareVersions,
    isAllowedResponseUrl,
    validateManifest,
    inspectInstalled,
    recoverInterrupted,
    confirmPendingLoad,
    abandonPending,
    installCandidate,
    discoverCandidate,
    fetchAndInstall,
    pathsFor,
    main,
    createScriptablePlatform,
    downloadAsset,
    compileOnly,
    confirmationText,
  });
})();


async function manageUpdate(platform, mode) {
  const env = "test";
  const current = SAMUpdate.inspectInstalled(platform, env);
  if (current.status !== "valid") throw new Error("Use Bootstrap rescue.");
  const p = current.paths;
  if ([p.journal,p.stage,p.backup,p.backupMetadata,p.journal+".next",p.metadata+".next"].some(x=>platform.exists(x))) throw new Error("Pending transaction; reenter Bootstrap.");
  if (!["update","select","reinstall"].includes(mode)) throw new Error("Unknown update operation.");
  const m = current.metadata;
  const identityMatches = item => m.repositoryId===SAMUpdate.CONFIG.repositoryId &&
    m.releaseId===item.release.id && m.releaseTag===item.release.tag_name &&
    m.assetId===item.asset.id && m.assetName===item.asset.name &&
    m.bytes===item.manifest.asset.bytes && m.sha256===item.manifest.asset.sha256;
  // Discovery is the pinned Bootstrap protocol; only the choice policy differs.
  const policyPlatform = {...platform, selectTestCandidate: async candidates => {
    const currentMatches = candidates.filter(x=>SAMUpdate.compareVersions(x.manifest.version,m.version)===0);
    if(currentMatches.some(x=>!identityMatches(x))) throw new Error("Same-version asset conflict.");
    if(mode==="reinstall"){
      const exact = candidates.findIndex(identityMatches);
      if(exact<0) throw new Error("Exact current asset is unavailable.");
      return exact;
    }
    if(mode==="update") return 0;
    return platform.selectTestCandidate(candidates);
  }};
  const chosen = await SAMUpdate.discoverCandidate(policyPlatform, env);
  if (!chosen) return {status:"cancelled"};
  const a = chosen.asset, v = chosen.manifest;
  const order = SAMUpdate.compareVersions(v.version,m.version);
  const exact = m.repositoryId===SAMUpdate.CONFIG.repositoryId && m.releaseId===chosen.release.id && m.releaseTag===chosen.release.tag_name && m.assetId===a.id && m.assetName===a.name && m.bytes===v.asset.bytes && m.sha256===v.asset.sha256;
  if (order===0 && !exact) throw new Error("Same-version asset conflict.");
  if (v.dataSchema!==m.dataSchema) throw new Error("Incompatible data schema.");
  if (mode==="update" && order<0) throw new Error("Use explicit version selection for downgrade.");
  if (mode==="reinstall" && (order!==0 || !exact)) throw new Error("Reinstall requires exact current asset.");
  if (order===0 && mode!=="reinstall") return {status:"unchanged"};
  if (!await platform.confirm("Approve exact Test Core?",SAMUpdate.confirmationText(chosen,current))) return {status:"cancelled"};
  const download=await SAMUpdate.downloadAsset(platform,a,SAMUpdate.CONFIG.maxCoreBytes);
  if(download.sha256!==v.asset.sha256) throw new Error("Manifest digest mismatch.");
  SAMUpdate.compileOnly(platform,download.bytes);
  const fresh=SAMUpdate.inspectInstalled(platform,env);
  if(fresh.status!=="valid" || JSON.stringify(fresh.metadata)!==JSON.stringify(m)) throw new Error("Current Core changed; restart.");
  const installed=SAMUpdate.installCandidate(platform,{...chosen,bytes:download.bytes,sha256:download.sha256});
  return {status:"installed",version:installed.metadata.version};
}

// SAM synthetic Core candidate. Generated values are replaced by scripts/build_candidates.py.
const SAM_CORE_INFO = Object.freeze({
  version: "__VERSION__",
  increment: __INCREMENT__,
  label: "Update Test __VERSION__",
});

function writeJsonSafely(fileManager, path, value) {
  const temporary = `${path}.next`;
  const recovery = `${path}.recovery`;
  if (fileManager.fileExists(temporary)) fileManager.remove(temporary);
  fileManager.writeString(temporary, `${JSON.stringify(value, null, 2)}\n`);
  if (fileManager.fileExists(recovery)) fileManager.remove(recovery);
  if (fileManager.fileExists(path)) fileManager.copy(path, recovery);
  if (fileManager.fileExists(path)) fileManager.remove(path);
  fileManager.move(temporary, path);
  validateCounter(JSON.parse(fileManager.readString(path)));
  if (fileManager.fileExists(recovery)) fileManager.remove(recovery);
}

function validateCounter(value) {
  if (!value || value.schema !== 1 || !Number.isSafeInteger(value.count)) {
    throw new Error("Synthetic counter data is incompatible or corrupt.");
  }
  return value;
}

function readJsonWithRecovery(fileManager, path) {
  const temporary = `${path}.next`;
  const recovery = `${path}.recovery`;
  if (fileManager.fileExists(path)) {
    try {
      const current = validateCounter(JSON.parse(fileManager.readString(path)));
      if (fileManager.fileExists(temporary)) fileManager.remove(temporary);
      if (fileManager.fileExists(recovery)) fileManager.remove(recovery);
      return current;
    } catch (currentError) {
      if (!fileManager.fileExists(recovery)) throw currentError;
      const previous = validateCounter(JSON.parse(fileManager.readString(recovery)));
      fileManager.remove(path);
      fileManager.copy(recovery, path);
      validateCounter(JSON.parse(fileManager.readString(path)));
      if (fileManager.fileExists(temporary)) fileManager.remove(temporary);
      fileManager.remove(recovery);
      return previous;
    }
  }
  if (fileManager.fileExists(temporary)) {
    const staged = validateCounter(JSON.parse(fileManager.readString(temporary)));
    fileManager.move(temporary, path);
    validateCounter(JSON.parse(fileManager.readString(path)));
    if (fileManager.fileExists(recovery)) fileManager.remove(recovery);
    return staged;
  }
  if (fileManager.fileExists(recovery)) {
    const previous = validateCounter(JSON.parse(fileManager.readString(recovery)));
    fileManager.copy(recovery, path);
    validateCounter(JSON.parse(fileManager.readString(path)));
    fileManager.remove(recovery);
    return previous;
  }
  return { schema: 1, count: 0 };
}

module.exports = Object.freeze({
  info: SAM_CORE_INFO,
  manageUpdate,
  updateEngine: SAMUpdate,
  run: async (context) => {
    if (!context || context.environment !== "test") {
      throw new Error("Synthetic test Core refuses to run outside the isolated test environment.");
    }
    const fileManager = FileManager.local();
    const expectedRoot = fileManager.joinPath(fileManager.joinPath(fileManager.documentsDirectory(), "SAM"), "test");
    if (context.environmentRoot !== expectedRoot) {
      throw new Error("Synthetic test Core root does not match the fixed test root.");
    }
    // Fault injection is available only inside this remotely delivered Test Core.
    const corePath = fileManager.joinPath(expectedRoot, "core.js");
    const metadataPath = fileManager.joinPath(expectedRoot, "current.json");
    const journalPath = fileManager.joinPath(expectedRoot, "transaction.json");
    const menu = new Alert();
    menu.title = `SAM ${SAM_CORE_INFO.label}`;
    menu.message = "Synthetic Test environment only. Check update selects the newest eligible candidate; explicit selection allows compatible downgrade. Reinstall downloads the exact current asset.";
    menu.addAction("Run counter");
    menu.addAction("Show Test status");
    menu.addAction("Make Test Core missing");
    menu.addAction("Corrupt Test Core");
    menu.addDestructiveAction("Delete entire Test root");
    menu.addAction("Check update");
    menu.addAction("Select remote version");
    menu.addAction("Reinstall exact current version");
    menu.addCancelAction("Cancel");
    const action = await menu.presentSheet();
    if (action === 1) {
      const status = new Alert();
      status.title = "SAM Test status";
      status.message = [corePath, metadataPath, journalPath, fileManager.joinPath(expectedRoot,"core.recovery.js"), fileManager.joinPath(expectedRoot,"current.recovery.json"), journalPath+".next"].map(p => p.split("/").pop()+": "+(fileManager.fileExists(p)?"present":"absent")).join("\n");
      status.addAction("OK");
      await status.presentAlert();
      return {status:"diagnostics"};
    }
    if ([2,3,4].includes(action)) {
      if (fileManager.fileExists(journalPath) || fileManager.fileExists(journalPath+".next")) throw new Error("Unresolved transaction; no diagnostic mutation.");
      const confirm = new Alert();
      confirm.title = "Test root only";
      confirm.message = action === 4 ? "Permanently delete the isolated Test root and synthetic counter." : "Intentionally damage only Test Core; synthetic data and metadata remain.";
      confirm.addDestructiveAction("Confirm");
      confirm.addCancelAction("Cancel");
      if (await confirm.presentAlert() !== 0) return {status:"cancelled"};
      if (action === 2 && fileManager.fileExists(corePath)) fileManager.remove(corePath);
      if (action === 3) fileManager.writeString(corePath,"// SAM deliberate corruption fixture\nthis is not valid JavaScript\n");
      if (action === 4 && fileManager.fileExists(expectedRoot)) fileManager.remove(expectedRoot);
      return {status:"fault-injected",action};
    }
    if ([5,6,7].includes(action)) {
      const platform=SAMUpdate.createScriptablePlatform();
      try {
        const result=await manageUpdate(platform,["update","select","reinstall"][action-5]);
        await platform.notify("SAM update",result.status==="installed"?"Staged "+result.version+". Rerun Bootstrap and Run installed Core.":result.status);
        return result;
      } catch(error) {
        await platform.notify("SAM stopped safely",String(error));
        return {status:"safe-stop",error:String(error)};
      }
    }
    if (action !== 0) return {status:"cancelled"};
    const dataRoot = fileManager.joinPath(expectedRoot, "data");
    fileManager.createDirectory(dataRoot, true);
    const counterPath = fileManager.joinPath(dataRoot, "counter.json");
    const state = readJsonWithRecovery(fileManager, counterPath);
    state.count += SAM_CORE_INFO.increment;
    writeJsonSafely(fileManager, counterPath, state);

    const alert = new Alert();
    alert.title = `SAM ${SAM_CORE_INFO.label}`;
    alert.message = `Version ${SAM_CORE_INFO.version}\nIncrement +${SAM_CORE_INFO.increment}\nPersistent test count: ${state.count}`;
    alert.addAction("OK");
    await alert.presentAlert();
    return { version: SAM_CORE_INFO.version, count: state.count };
  },
});
