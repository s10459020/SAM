"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");

async function loadBootstrap() {
  const source = fs.readFileSync(path.join(ROOT, "src", "bootstrap", "sam-bootstrap.js"), "utf8");
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  return new AsyncFunction(`${source}\nreturn SAMBootstrap;`)();
}

function utf8(value) {
  return Array.from(Buffer.from(value, "utf8"));
}

function fakePlatform(options = {}) {
  const files = new Map();
  const requests = new Map();
  const requestLog = [];
  const notifications = [];
  let runCount = 0;
  const platform = {
    files,
    requests,
    requestLog,
    notifications,
    get runCount() { return runCount; },
    documentsDirectory: () => "/documents",
    joinPath: (left, right) => `${left.replace(/\/$/, "")}/${right.replace(/^\//, "")}`,
    exists: (target) => files.has(target),
    createDirectory: () => {},
    readBytes: (target) => Array.from(files.get(target)),
    writeBytes: (target, bytes) => files.set(target, Array.from(bytes)),
    readText: (target) => Buffer.from(files.get(target)).toString("utf8"),
    writeText: (target, text) => files.set(target, utf8(text)),
    copy: (source, destination) => files.set(destination, Array.from(files.get(source))),
    move: (source, destination) => {
      files.set(destination, Array.from(files.get(source)));
      files.delete(source);
    },
    remove: (target) => files.delete(target),
    decodeUtf8: (bytes) => Buffer.from(bytes).toString("utf8"),
    compileModule: (source) => new Function("module", "exports", source),
    request: async (url) => {
      requestLog.push(url);
      if (!requests.has(url)) throw new Error(`offline/unmapped: ${url}`);
      const response = requests.get(url);
      if (response instanceof Error) throw response;
      return { ...response, bytes: Array.from(response.bytes) };
    },
    chooseEnvironment: async () => options.environment || "test",
    chooseInstalledAction: async () => options.installedAction || "run",
    selectTestCandidate: async (candidates) => options.selectTestCandidate ? options.selectTestCandidate(candidates) : 0,
    confirm: async () => options.confirm !== false,
    notify: async (title, message) => notifications.push({ title, message }),
    loadCore: (path) => {
      if (options.loadError) throw options.loadError;
      const module = {exports:{}};
      new Function("module","exports",Buffer.from(files.get(path)).toString("utf8"))(module,module.exports);
      return module.exports;
    },
    runCore: async () => { runCount += 1; if (options.runError) throw options.runError; },
  };
  return platform;
}

function candidate(api, version, marker = "one") {
  const source = `module.exports = { info: ${JSON.stringify({ version })}, run: async () => ${JSON.stringify(marker)} };\n`;
  const bytes = utf8(source);
  return {
    environment: "test",
    bytes,
    sha256: api.sha256Hex(bytes),
    manifest: {
      schema: "sam-core-release/v1",
      channel: "test",
      version,
      dataSchema: 1,
      entry: "module.exports.run",
      bootstrap: { min: "1.0.0", maxExclusive: "2.0.0" },
      releaseTag: `sam-core-test-v${version}`,
      buildCommit: "a".repeat(40),
      asset: { name: "sam-core-test.js", bytes: bytes.length, sha256: api.sha256Hex(bytes) },
    },
    release: { id: version === "0.1.0" ? 101 : 102, tag_name: `sam-core-test-v${version}`, prerelease: true },
    asset: { id: version === "0.1.0" ? 201 : 202, name: "sam-core-test.js" },
  };
}

function response(bytes, finalUrl = "https://api.github.com/result") {
  return { statusCode: 200, finalUrl, bytes: Array.from(bytes), headers: {} };
}

function configureRemote(api, platform, overrides = {}) {
  const version = overrides.version || "0.1.0";
  const offset = version === "0.1.0" ? 0 : 100;
  const core = overrides.coreBytes || candidate(api, version).bytes;
  const coreDigest = api.sha256Hex(core);
  const manifest = {
    schema: "sam-core-release/v1",
    channel: "test",
    version,
    dataSchema: 1,
    entry: "module.exports.run",
    bootstrap: { min: "1.0.0", maxExclusive: "2.0.0" },
    releaseTag: `sam-core-test-v${version}`,
    buildCommit: "a".repeat(40),
    asset: { name: "sam-core-test.js", bytes: core.length, sha256: coreDigest },
    ...(overrides.manifest || {}),
  };
  if (overrides.manifestAsset) Object.assign(manifest.asset, overrides.manifestAsset);
  const manifestBytes = utf8(`${JSON.stringify(manifest)}\n`);
  const manifestDigest = api.sha256Hex(manifestBytes);
  const manifestUrl = `https://api.github.com/repos/s10459020/SAM/releases/assets/${301 + offset}`;
  const coreUrl = overrides.coreUrl || `https://api.github.com/repos/s10459020/SAM/releases/assets/${302 + offset}`;
  const release = {
    id: 401 + offset,
    tag_name: `sam-core-test-v${version}`,
    draft: false,
    prerelease: true,
    assets: [
      { id: 301 + offset, name: "sam-core-test.manifest.json", state: "uploaded", url: manifestUrl, size: manifestBytes.length, digest: `sha256:${manifestDigest}` },
      { id: 302 + offset, name: "sam-core-test.js", state: "uploaded", url: coreUrl, size: core.length, digest: `sha256:${coreDigest}` },
    ],
  };
  const repositoryUrl = "https://api.github.com/repositories/1483096369";
  const releasesUrl = "https://api.github.com/repos/s10459020/SAM/releases?per_page=20";
  platform.requests.set(repositoryUrl, response(utf8(JSON.stringify({
    id: 1483096369,
    full_name: "s10459020/SAM",
    private: overrides.privateRepository === true,
  }))));
  const existing = overrides.appendRelease && platform.requests.has(releasesUrl)
    ? JSON.parse(Buffer.from(platform.requests.get(releasesUrl).bytes).toString("utf8")) : [];
  platform.requests.set(releasesUrl, response(utf8(JSON.stringify([release, ...existing]))));
  platform.requests.set(manifestUrl, response(overrides.manifestDownloadBytes || manifestBytes, overrides.manifestFinalUrl));
  platform.requests.set(coreUrl, response(overrides.coreDownloadBytes || core, overrides.coreFinalUrl));
  return { manifest, manifestBytes, core, coreUrl, manifestUrl, release };
}

function writeJournal(api, platform, cand, previous) {
  const paths = api.pathsFor(platform, "test");
  const metadata = {
    schema: "sam-installed-core/v1",
    channel: "test",
    version: cand.manifest.version,
    dataSchema: 1,
    bytes: cand.bytes.length,
    sha256: cand.sha256,
    repositoryId: 1483096369,
    releaseId: cand.release.id,
    releaseTag: cand.release.tag_name,
    assetId: cand.asset.id,
    assetName: cand.asset.name,
    installedAt: "2026-12-04T00:00:00.000Z",
  };
  platform.writeText(paths.journal, `${JSON.stringify({
    schema: "sam-core-transaction/v1",
    environment: "test",
    phase: "staged",
    candidate: { bytes: cand.bytes.length, sha256: cand.sha256 },
    candidateMetadata: metadata,
    previous: previous || null,
  })}\n`);
  return { paths, metadata };
}

const tests = [];
function test(name, body) { tests.push({ name, body }); }

(async () => {
  const api = await loadBootstrap();
  function installConfirmed(platform,cand) {
    const installed = api.installCandidate(platform,cand);
    api.confirmPendingLoad(platform,cand.environment);
    return installed;
  }

  test("SHA-256 known vector", () => {
    assert.equal(api.sha256Hex(utf8("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  test("first install creates one confirmed effective Core", () => {
    const platform = fakePlatform();
    const installed = installConfirmed(platform, candidate(api, "0.1.0"));
    assert.equal(installed.status, "valid");
    assert.equal(installed.metadata.version, "0.1.0");
    assert.equal(platform.exists(installed.paths.journal), false);
    assert.equal(platform.exists(installed.paths.backup), false);
  });

  test("valid Core normal load makes no remote request", async () => {
    const platform = fakePlatform({ installedAction: "run" });
    installConfirmed(platform, candidate(api, "0.1.0"));
    const result = await api.main(platform);
    assert.equal(result.status, "core-ran");
    assert.equal(platform.runCount, 1);
    assert.equal(platform.requests.size, 0);
  });

  test("manual rescue skips Core execution", async () => {
    const platform = fakePlatform({ installedAction: "rescue" });
    installConfirmed(platform, candidate(api, "0.1.0"));
    const result = await api.main(platform);
    assert.equal(result.status, "safe-stop");
    assert.equal(platform.runCount, 0);
  });

  test("missing Core enters discovery and stops safely offline", async () => {
    const platform = fakePlatform();
    const result = await api.main(platform);
    assert.equal(result.status, "safe-stop");
    assert.equal(platform.runCount, 0);
  });

  test("corrupt Core is never executed", async () => {
    const platform = fakePlatform();
    const installed = installConfirmed(platform, candidate(api, "0.1.0"));
    platform.writeText(installed.paths.core, "corrupt");
    const result = await api.main(platform);
    assert.equal(result.status, "safe-stop");
    assert.equal(platform.runCount, 0);
  });

  test("corrupt Core is quarantined and rescued by an exact candidate", async () => {
    const platform = fakePlatform();
    const installed = installConfirmed(platform, candidate(api, "0.1.0"));
    platform.writeText(installed.paths.core, "corrupt");
    configureRemote(api, platform);
    const result = await api.main(platform);
    assert.equal(result.status, "installed");
    assert.equal(platform.runCount, 0);
    assert.equal(api.inspectInstalled(platform, "test").status, "valid");
    assert.equal(platform.exists(installed.paths.backup), true);
    api.confirmPendingLoad(platform,"test");
    assert.equal(platform.exists(installed.paths.backup), false);
  });

  test("unchanged Bootstrap replaces V1 with compatible V2 and preserves data", () => {
    const platform = fakePlatform();
    const first = installConfirmed(platform, candidate(api, "0.1.0"));
    platform.writeText(first.paths.counterData, '{"schema":1,"count":7}\n');
    const second = installConfirmed(platform, candidate(api, "0.2.0", "five"));
    assert.equal(second.metadata.version, "0.2.0");
    assert.equal(platform.readText(second.paths.counterData), '{"schema":1,"count":7}\n');
  });

  test("simultaneous remote V1/V2: choose V1 then rescue to V2 with unchanged Bootstrap", async () => {
    let selection = 1;
    const platform = fakePlatform({ installedAction: "rescue", selectTestCandidate: () => selection });
    configureRemote(api, platform, { version: "0.1.0" });
    configureRemote(api, platform, { version: "0.2.0", appendRelease: true });
    const first = await api.main(platform);
    assert.equal(first.status, "installed");
    assert.equal(first.installed.metadata.version, "0.1.0");
    api.confirmPendingLoad(platform,"test");
    platform.writeText(first.installed.paths.counterData, '{"schema":1,"count":2}\n');
    selection = 0;
    const second = await api.main(platform);
    assert.equal(second.status, "installed");
    assert.equal(second.installed.metadata.version, "0.2.0");
    assert.equal(second.installed.paths.core, first.installed.paths.core);
    assert.equal(platform.readText(second.installed.paths.counterData), '{"schema":1,"count":2}\n');
    assert.equal(platform.runCount, 0);
    assert.equal(platform.exists(second.installed.paths.journal), true);
    api.confirmPendingLoad(platform,"test");
    assert.equal(platform.exists(second.installed.paths.journal), false);
    assert.equal(platform.exists(second.installed.paths.backup), false);
  });

  test("candidate selection cancellation preserves installed Core", async () => {
    const platform = fakePlatform({ selectTestCandidate: () => null });
    const current = installConfirmed(platform, candidate(api, "0.1.0"));
    configureRemote(api, platform, { version: "0.1.0" });
    const second = configureRemote(api, platform, { version: "0.2.0", appendRelease: true });
    const result = await api.fetchAndInstall(platform, "test");
    assert.equal(result.status, "cancelled");
    assert.equal(api.inspectInstalled(platform, "test").metadata.sha256, current.metadata.sha256);
    assert.equal(platform.requestLog.includes(second.coreUrl), false);
  });

  test("incompatible or mismatched candidate cannot be selected", async () => {
    const platform = fakePlatform({ selectTestCandidate: () => 1 });
    configureRemote(api, platform, { version: "0.1.0", manifest: { bootstrap: { min: "2.0.0", maxExclusive: "3.0.0" } } });
    configureRemote(api, platform, { version: "0.2.0", appendRelease: true });
    await assert.rejects(api.discoverCandidate(platform, "test"), (error) => error.code === "INVALID_SELECTION");
  });

  test("cancel before Core download makes no installation", async () => {
    const platform = fakePlatform({ confirm: false });
    const remote = configureRemote(api, platform);
    const result = await api.fetchAndInstall(platform, "test");
    assert.equal(result.status, "cancelled");
    assert.equal(api.inspectInstalled(platform, "test").status, "missing");
    assert.equal(platform.requestLog.includes(remote.coreUrl), false);
  });

  test("offline discovery rejects without state mutation", async () => {
    const platform = fakePlatform();
    await assert.rejects(api.discoverCandidate(platform, "test"), /offline\/unmapped/);
    assert.equal(api.inspectInstalled(platform, "test").status, "missing");
  });

  test("wrong Core digest rejects", async () => {
    const platform = fakePlatform();
    const remote = configureRemote(api, platform);
    platform.requests.set(remote.coreUrl, response(utf8("x".repeat(remote.core.length))));
    await assert.rejects(api.fetchAndInstall(platform, "test"), (error) => error.code === "GITHUB_DIGEST_MISMATCH");
  });

  test("truncated Core rejects", async () => {
    const platform = fakePlatform();
    const remote = configureRemote(api, platform);
    platform.requests.set(remote.coreUrl, response(remote.core.slice(0, -1)));
    await assert.rejects(api.fetchAndInstall(platform, "test"), (error) => error.code === "TRUNCATED_ASSET");
  });

  test("wrong GitHub asset source rejects", async () => {
    const platform = fakePlatform();
    configureRemote(api, platform, { coreUrl: "https://example.invalid/core.js" });
    await assert.rejects(api.discoverCandidate(platform, "test"), (error) => error.code === "ASSET_SOURCE");
  });

  test("path escape asset name rejects", async () => {
    const platform = fakePlatform();
    configureRemote(api, platform, { manifest: { asset: { name: "../core.js" } } });
    await assert.rejects(api.discoverCandidate(platform, "test"), (error) => error.code === "ASSET_IDENTITY");
  });

  test("incompatible Bootstrap range rejects", async () => {
    const platform = fakePlatform();
    configureRemote(api, platform, { manifest: { bootstrap: { min: "2.0.0", maxExclusive: "3.0.0" } } });
    await assert.rejects(api.discoverCandidate(platform, "test"), (error) => error.code === "BOOTSTRAP_INCOMPATIBLE");
  });

  test("untrusted redirect rejects", async () => {
    const platform = fakePlatform();
    const remote = configureRemote(api, platform);
    platform.requests.set(remote.coreUrl, response(remote.core, "https://evil.invalid/payload"));
    await assert.rejects(api.fetchAndInstall(platform, "test"), (error) => error.code === "UNTRUSTED_REDIRECT");
  });

  test("private repository stops before release discovery", async () => {
    const platform = fakePlatform();
    configureRemote(api, platform, { privateRepository: true });
    await assert.rejects(api.discoverCandidate(platform, "test"), (error) => error.code === "PRIVATE_SOURCE");
  });

  test("first-install interruption resumes from verified staging", () => {
    const platform = fakePlatform();
    const cand = candidate(api, "0.1.0");
    const { paths } = writeJournal(api, platform, cand, null);
    platform.writeBytes(paths.stage, cand.bytes);
    const recovered = api.recoverInterrupted(platform, "test");
    assert.equal(recovered.status, "pending-load");
    api.confirmPendingLoad(platform,"test");
    assert.equal(api.inspectInstalled(platform, "test").status, "valid");
  });

  test("interrupted replacement restores confirmed previous Core", () => {
    const platform = fakePlatform();
    const first = installConfirmed(platform, candidate(api, "0.1.0"));
    const previous = first.metadata;
    const oldBytes = platform.readBytes(first.paths.core);
    const next = candidate(api, "0.2.0", "five");
    const { paths } = writeJournal(api, platform, next, previous);
    platform.writeBytes(paths.stage, next.bytes);
    platform.writeBytes(paths.backup, oldBytes);
    platform.writeText(paths.backupMetadata, `${JSON.stringify(previous)}\n`);
    platform.remove(paths.core);
    const recovered = api.recoverInterrupted(platform, "test");
    assert.equal(recovered.status, "restored");
    assert.equal(recovered.installed.metadata.version, "0.1.0");
  });

  test("interrupted confirmation completes verified promoted Core", () => {
    const platform = fakePlatform();
    const first = installConfirmed(platform, candidate(api, "0.1.0"));
    const previous = first.metadata;
    const oldBytes = platform.readBytes(first.paths.core);
    const next = candidate(api, "0.2.0", "five");
    const { paths } = writeJournal(api, platform, next, previous);
    platform.writeBytes(paths.core, next.bytes);
    platform.writeBytes(paths.backup, oldBytes);
    platform.writeText(paths.backupMetadata, `${JSON.stringify(previous)}\n`);
    const recovered = api.recoverInterrupted(platform, "test");
    assert.equal(recovered.status, "pending-load");
    assert.equal(recovered.installed.metadata.version, "0.2.0");
    assert.equal(platform.exists(paths.backup), true);
    api.confirmPendingLoad(platform,"test");
    assert.equal(platform.exists(paths.backup), false);
  });

  test("reentry with unrecoverable journal retains material and stops", () => {
    const platform = fakePlatform();
    const cand = candidate(api, "0.1.0");
    const { paths } = writeJournal(api, platform, cand, null);
    platform.writeText(paths.stage, "bad");
    assert.throws(() => api.recoverInterrupted(platform, "test"), (error) => error.code === "RECOVERY_REQUIRED");
    assert.equal(platform.exists(paths.journal), true);
    assert.equal(platform.exists(paths.stage), true);
  });

  test("incompatible persisted data blocks replacement", () => {
    const platform = fakePlatform();
    const first = installConfirmed(platform, candidate(api, "0.1.0"));
    platform.writeText(first.paths.counterData, '{"schema":2,"count":7}\n');
    assert.throws(() => installConfirmed(platform, candidate(api, "0.2.0")), (error) => error.code === "DATA_SCHEMA_INCOMPATIBLE");
    assert.equal(platform.readText(first.paths.counterData), '{"schema":2,"count":7}\n');
  });

  test("successful transaction cleans only temporary recovery material", () => {
    const platform = fakePlatform();
    const first = installConfirmed(platform, candidate(api, "0.1.0"));
    const second = installConfirmed(platform, candidate(api, "0.2.0"));
    assert.equal(second.status, "valid");
    for (const temporary of [second.paths.stage, second.paths.backup, second.paths.backupMetadata, second.paths.journal]) {
      assert.equal(platform.exists(temporary), false);
    }
    assert.equal(platform.exists(first.paths.core), true);
  });

  test("missing journal with transaction remnants fails closed", () => {
    for (const remnant of ["journalNext", "stage", "backup", "backupMetadata", "metadataNext"]) {
      const platform = fakePlatform();
      const installed = installConfirmed(platform, candidate(api, "0.1.0"));
      const p = installed.paths;
      const target = ({journalNext: p.journal + ".next", stage: p.stage, backup: p.backup, backupMetadata: p.backupMetadata, metadataNext: p.metadata + ".next"})[remnant];
      platform.writeText(target, "interrupted transaction");
      assert.throws(() => api.recoverInterrupted(platform, "test"), (error) => error.code === "RECOVERY_REQUIRED");
      assert.equal(platform.readText(target), "interrupted transaction");
      assert.equal(api.inspectInstalled(platform, "test").metadata.version, "0.1.0");
    }
  });

  test("orphaned journal replacement blocks execution and remote install", async () => {
    const platform = fakePlatform({ installedAction: "rescue" });
    const installed = installConfirmed(platform, candidate(api, "0.1.0"));
    platform.writeText(installed.paths.journal + ".next", "interrupted journal replacement");
    configureRemote(api, platform, { version: "0.2.0" });
    const result = await api.main(platform);
    assert.equal(result.status, "safe-stop");
    assert.equal(result.error.code, "RECOVERY_REQUIRED");
    assert.equal(platform.runCount, 0);
    assert.equal(platform.requestLog.length, 0);
    assert.equal(platform.readText(installed.paths.journal + ".next"), "interrupted journal replacement");
  });

  function configureOfficial(platform, version = "0.1.0", releaseOverrides = {}, manifestOverrides = {}) {
    const core = utf8("module.exports = {run: async () => 1};\n");
    const coreHash = api.sha256Hex(core);
    const manifest = {schema: "sam-core-release/v1", channel: "official", version, dataSchema: 1, entry: "module.exports.run", bootstrap: {min: "1.0.0", maxExclusive: "2.0.0"}, releaseTag: "v"+version, buildCommit: "a".repeat(40), asset: {name: "sam-core-official.js", bytes: core.length, sha256: coreHash}, ...manifestOverrides};
    const mb = utf8(JSON.stringify(manifest)+"\n");
    const base = "https://api.github.com/repos/s10459020/SAM/releases";
    const manifestUrl = base+"/assets/901", coreUrl = base+"/assets/902";
    const release = {id: 900, tag_name: "v"+version, draft: false, prerelease: false, immutable: true, published_at: "2026-12-05T00:00:00Z", assets: [{id:901,name:"sam-core-official.manifest.json",state:"uploaded",url:manifestUrl,size:mb.length,digest:"sha256:"+api.sha256Hex(mb)},{id:902,name:"sam-core-official.js",state:"uploaded",url:coreUrl,size:core.length,digest:"sha256:"+coreHash}], ...releaseOverrides};
    platform.requests.set("https://api.github.com/repositories/1483096369",response(utf8(JSON.stringify({id:1483096369,full_name:"s10459020/SAM",private:false}))));
    platform.requests.set(base+"/latest",response(utf8(JSON.stringify(release))));
    platform.requests.set(manifestUrl,response(mb));
    platform.requests.set(coreUrl,response(core));
    return {coreUrl,release};
  }
  test("Official public stable immutable release needs no admin request", async () => {
    const platform = fakePlatform({environment:"official"});
    configureOfficial(platform);
    const d = await api.discoverCandidate(platform,"official");
    assert.equal(d.manifest.version,"0.1.0");
    assert.equal(platform.requestLog.some(u=>u.includes("immutable-releases")),false);
  });
  test("Official rejects mutable and unpublished releases and inconsistent version", async () => {
    for (const [overrides,manifest,code] of [
      [{immutable:false},{},"IMMUTABILITY_REQUIRED"],
      [{published_at:null},{},"RELEASE_PUBLICATION"],
      [{tag_name:"v0.2.0"},{releaseTag:"v0.2.0"},"RELEASE_VERSION_MISMATCH"],
      [{tag_name:"v0.1.0-beta"},{releaseTag:"v0.1.0-beta"},"RELEASE_TAG"]
    ]) {
      const p=fakePlatform({environment:"official"});
      configureOfficial(p,"0.1.0",overrides,manifest);
      await assert.rejects(api.discoverCandidate(p,"official"),e=>e.code===code);
    }
  });
  test("Official exact version no-op; same version changed identity and downgrade reject", async () => {
    const p=fakePlatform({environment:"official"});
    const first=configureOfficial(p,"0.2.0");
    assert.equal((await api.fetchAndInstall(p,"official")).status,"installed");
    api.confirmPendingLoad(p,"official");
    p.requestLog.length=0;
    assert.equal((await api.fetchAndInstall(p,"official")).status,"unchanged");
    assert.equal(p.requestLog.includes(first.coreUrl),false);
    configureOfficial(p,"0.2.0",{id:999});
    await assert.rejects(api.fetchAndInstall(p,"official"),e=>e.code==="OFFICIAL_VERSION_CONFLICT");
    configureOfficial(p,"0.1.0");
    await assert.rejects(api.fetchAndInstall(p,"official"),e=>e.code==="OFFICIAL_DOWNGRADE");
    assert.equal(api.inspectInstalled(p,"official").metadata.version,"0.2.0");
  });
  test("Unsafe numeric version component rejects", () => {
    assert.throws(()=>api.compareVersions("9007199254740993.0.0","1.0.0"),e=>e.code==="INVALID_VERSION");
  });

  test("pending candidate keeps prior Core until fresh import verifies entry", () => {
    const p=fakePlatform();
    installConfirmed(p,candidate(api,"0.1.0"));
    const next=api.installCandidate(p,candidate(api,"0.2.0"));
    assert.equal(p.exists(next.paths.backup),true);
    assert.equal(api.recoverInterrupted(p,"test").status,"pending-load");
    assert.equal(p.exists(next.paths.backup),true);
    api.confirmPendingLoad(p,"test");
    assert.equal(p.exists(next.paths.journal),false);
    assert.equal(p.exists(next.paths.backup),false);
  });
  test("actual load failure preserves recovery; explicit rescue restores prior without entry", async () => {
    const p=fakePlatform({confirm:false});
    installConfirmed(p,candidate(api,"0.1.0"));
    const next=api.installCandidate(p,candidate(api,"0.2.0"));
    p.loadCore=()=>{throw Error("import failure")};
    const result=await api.main(p);
    assert.equal(result.status,"safe-stop");
    assert.equal(p.exists(next.paths.backup),true);
    assert.equal(p.runCount,0);
    api.abandonPending(p,"test");
    assert.equal(api.inspectInstalled(p,"test").metadata.version,"0.1.0");
  });
  test("missing entry export is not a confirmed install", () => {
    const p=fakePlatform();
    const cand=candidate(api,"0.1.0"); cand.bytes=utf8("module.exports = {};");cand.sha256=api.sha256Hex(cand.bytes);
    const next=api.installCandidate(p,cand);
    assert.throws(()=>api.confirmPendingLoad(p,"test"),e=>e.code==="CORE_ENTRY");
    assert.equal(p.exists(next.paths.journal),true);
    api.abandonPending(p,"test");
    assert.equal(api.inspectInstalled(p,"test").status,"missing");
  });
  test("actual journal move interruption preserves staged bytes and stops on reentry", () => {
    const p=fakePlatform();
    const old=installConfirmed(p,candidate(api,"0.1.0"));
    const move=p.move;
    p.move=(a,b)=>{if(b===old.paths.journal)throw Error("journal move interruption");move(a,b)};
    assert.throws(()=>api.installCandidate(p,candidate(api,"0.2.0")),e=>String(e).includes("journal move interruption"));
    assert.equal(p.exists(old.paths.journal+".next"),true);
    assert.throws(()=>api.recoverInterrupted(p,"test"),e=>e.code==="RECOVERY_REQUIRED");
    assert.equal(api.inspectInstalled(p,"test").metadata.version,"0.1.0");
  });
  test("actual promotion interruption recovers prior Core without executing it", () => {
    const p=fakePlatform();
    const old=installConfirmed(p,candidate(api,"0.1.0"));
    const move=p.move;
    p.move=(a,b)=>{if(b===old.paths.core)throw Error("promotion interruption");move(a,b)};
    assert.throws(()=>api.installCandidate(p,candidate(api,"0.2.0")),e=>e.code==="INSTALL_INTERRUPTED");
    assert.equal(api.inspectInstalled(p,"test").metadata.version,"0.1.0");
    assert.equal(p.runCount,0);
  });

  let passed = 0;
  for (const item of tests) {
    try {
      await item.body();
      passed += 1;
      console.log(`PASS ${item.name}`);
    } catch (error) {
      console.error(`FAIL ${item.name}`);
      console.error(error && error.stack ? error.stack : error);
      process.exitCode = 1;
    }
  }
  console.log(`RESULT ${passed}/${tests.length} passed`);
})();
