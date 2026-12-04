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


(async()=>{
 const api=await loadBootstrap();
 const root=path.join(ROOT,"artifacts","sam-14");
 const v1=fs.readFileSync(path.join(root,"0.3.0","sam-core-test.js"));
 const v2=fs.readFileSync(path.join(root,"0.4.0","sam-core-test.js"));
 const mod={exports:{}};new Function("module","exports",v1.toString())(mod,mod.exports);
 const update=mod.exports.manageUpdate;
 // Reuse fixed Bootstrap adapter; separate IDs by using a remote fixture
 // with explicit per-version distinct asset identities.
 function remote(p,version,bytes,opts={}){
   const offset=version==="0.3.0"?0:100;
   const list="https://api.github.com/repos/s10459020/SAM/releases?per_page=20";
   const prior=opts.appendRelease&&p.requests.has(list)?JSON.parse(Buffer.from(p.requests.get(list).bytes).toString("utf8")):[];
   const z=configureRemote(api,p,{version:offset?"0.2.0":"0.1.0",coreBytes:Array.from(bytes),manifest:{version,releaseTag:"sam-core-test-v"+version,...opts.manifest},...opts});
   // configureRemote uses version for tag; adjust release & list coherently.
   z.release.tag_name="sam-core-test-v"+version;
   p.requests.set("https://api.github.com/repos/s10459020/SAM/releases?per_page=20",response(utf8(JSON.stringify([z.release,...prior.filter(x=>x.id!==z.release.id)]))));
   return z;
 }
 async function fresh(){
   const p=fakePlatform();
   remote(p,"0.3.0",v1);
   const first=await api.fetchAndInstall(p,"test");assert.equal(first.status,"installed");
   api.confirmPendingLoad(p,"test");
   p.writeText(first.installed.paths.counterData,'{"schema":1,"count":9}');
   return p;
 }
 const meta=p=>api.inspectInstalled(p,"test").metadata;
 const data=p=>p.readText(api.pathsFor(p,"test").counterData);
 const verify=p=>{assert.equal(data(p),'{"schema":1,"count":9}');};
 const cases=[

 ["latest selection and exact reinstall across multiple candidates",async()=>{const p=await fresh();remote(p,"0.4.0",v2,{appendRelease:true});p.selectTestCandidate=async()=>{throw Error("should not show selector")};assert.equal((await update(p,"reinstall")).status,"installed");api.confirmPendingLoad(p,"test");assert.equal(meta(p).version,"0.3.0");assert.equal((await update(p,"update")).status,"installed");api.confirmPendingLoad(p,"test");assert.equal(meta(p).version,"0.4.0");verify(p)}],
 ["explicit selection cancellation across multiple candidates",async()=>{const p=await fresh();remote(p,"0.4.0",v2,{appendRelease:true});p.selectTestCandidate=async()=>null;assert.equal((await update(p,"select")).status,"cancelled");assert.equal(meta(p).version,"0.3.0");verify(p)}],
 ["exact reinstall unavailable",async()=>{const p=await fresh();remote(p,"0.4.0",v2);await assert.rejects(update(p,"reinstall"),/unavailable/);verify(p)}],
 ["incompatible downgrade",async()=>{const p=await fresh();remote(p,"0.4.0",v2);await update(p,"update");api.confirmPendingLoad(p,"test");remote(p,"0.3.0",v1,{manifest:{version:"0.3.0",releaseTag:"sam-core-test-v0.3.0",dataSchema:2}});await assert.rejects(update(p,"select"),/schema/);assert.equal(meta(p).version,"0.4.0");verify(p)}],
 ["download interrupted preserves current",async()=>{const p=await fresh();const z=remote(p,"0.4.0",v2);p.requests.set(z.coreUrl,Error("download interrupted"));await assert.rejects(update(p,"update"),/interrupted/);assert.equal(meta(p).version,"0.3.0");verify(p)}],
 ["candidate manifests match generated bytes",()=>{for(const [version,bytes] of [["0.3.0",v1],["0.4.0",v2]]){const m=JSON.parse(fs.readFileSync(path.join(root,version,"sam-core-test.manifest.json"),"utf8"));api.validateManifest(m,"test");assert.equal(m.version,version);assert.equal(m.asset.bytes,bytes.length);assert.equal(m.asset.sha256,api.sha256Hex(bytes));assert.equal(m.releaseTag,"sam-core-test-v"+version)}}],
 ["actual Core counter behavior and fixed data path",async()=>{const p=await fresh();const paths=api.pathsFor(p,"test");global.FileManager={local:()=>({documentsDirectory:p.documentsDirectory,joinPath:p.joinPath,fileExists:p.exists,createDirectory:p.createDirectory,readString:p.readText,writeString:p.writeText,remove:p.remove,copy:p.copy,move:p.move})};global.Alert=class{addAction(){} addDestructiveAction(){} addCancelAction(){} async presentSheet(){return 0} async presentAlert(){return 0}};try{const ctx={environment:"test",environmentRoot:paths.environmentRoot,dataRoot:paths.dataRoot};let core=api.confirmPendingLoad(p,"test");assert.equal((await core.run(ctx)).count,12);remote(p,"0.4.0",v2);await update(p,"update");core=api.confirmPendingLoad(p,"test");assert.equal((await core.run(ctx)).count,19);assert.equal(JSON.parse(data(p)).count,19);await assert.rejects(core.run({environment:"official"}),/outside/);await assert.rejects(core.run({...ctx,environmentRoot:"/other"}),/fixed test root/)}finally{delete global.FileManager;delete global.Alert}}],
 ["upgrade and fixed Bootstrap confirmation",async()=>{const p=await fresh();remote(p,"0.4.0",v2);assert.equal((await update(p,"update")).status,"installed");assert.equal(meta(p).version,"0.4.0");assert.ok(p.exists(api.pathsFor(p,"test").journal));api.confirmPendingLoad(p,"test");assert.ok(!p.exists(api.pathsFor(p,"test").backup));verify(p)}],
 ["downgrade explicit",async()=>{const p=await fresh();remote(p,"0.4.0",v2);await update(p,"update");api.confirmPendingLoad(p,"test");remote(p,"0.3.0",v1);await assert.rejects(update(p,"update"),/explicit/);assert.equal((await update(p,"select")).status,"installed");api.confirmPendingLoad(p,"test");assert.equal(meta(p).version,"0.3.0");verify(p)}],
 ["same version no download",async()=>{const p=await fresh();const z=remote(p,"0.3.0",v1);p.requestLog.length=0;assert.equal((await update(p,"update")).status,"unchanged");assert.ok(!p.requestLog.includes(z.coreUrl));verify(p)}],
 ["explicit reinstall",async()=>{const p=await fresh();remote(p,"0.3.0",v1);assert.equal((await update(p,"reinstall")).status,"installed");api.confirmPendingLoad(p,"test");verify(p)}],
 ["same version conflict",async()=>{const p=await fresh();remote(p,"0.3.0",Buffer.concat([v1,Buffer.from("\n")]));await assert.rejects(update(p,"reinstall"),/conflict/);verify(p)}],
 ["cancel",async()=>{const p=await fresh();remote(p,"0.4.0",v2);p.confirm=async()=>false;assert.equal((await update(p,"update")).status,"cancelled");assert.equal(meta(p).version,"0.3.0");verify(p)}],
 ["offline",async()=>{const p=await fresh();p.requests.clear();await assert.rejects(update(p,"update"));assert.equal(meta(p).version,"0.3.0");verify(p)}],
 ["truncated download",async()=>{const p=await fresh();remote(p,"0.4.0",v2,{coreDownloadBytes:Array.from(v2).slice(0,-1)});await assert.rejects(update(p,"update"),/bytes/);assert.equal(meta(p).version,"0.3.0");verify(p)}],
 ["digest mismatch",async()=>{const p=await fresh();const b=Array.from(v2);b[0]^=1;remote(p,"0.4.0",v2,{coreDownloadBytes:b});await assert.rejects(update(p,"update"),/SHA-256/);assert.equal(meta(p).version,"0.3.0");verify(p)}],
 ["incompatible schema",async()=>{const p=await fresh();remote(p,"0.4.0",v2,{manifest:{version:"0.4.0",releaseTag:"sam-core-test-v0.4.0",dataSchema:2}});await assert.rejects(update(p,"select"),/schema/);verify(p)}],
 ["untrusted redirect",async()=>{const p=await fresh();remote(p,"0.4.0",v2,{coreFinalUrl:"https://example.invalid/core"});await assert.rejects(update(p,"update"),/Untrusted/);verify(p)}],
 ["pending transaction refused",async()=>{const p=await fresh();remote(p,"0.4.0",v2);await update(p,"update");await assert.rejects(update(p,"update"),/Pending/);api.confirmPendingLoad(p,"test");verify(p)}],
 ["promotion interrupted",async()=>{const p=await fresh();remote(p,"0.4.0",v2);const move=p.move;const paths=api.pathsFor(p,"test");p.move=(a,b)=>{if(b===paths.core)throw Error("injected");move(a,b)};await assert.rejects(update(p,"update"));assert.equal(meta(p).version,"0.3.0");verify(p)}],
 ["missing rescue",async()=>{const p=await fresh();p.remove(api.pathsFor(p,"test").core);remote(p,"0.4.0",v2);assert.equal((await api.main(p)).status,"installed");api.confirmPendingLoad(p,"test");verify(p)}],
 ["corrupt rescue",async()=>{const p=await fresh();p.writeText(api.pathsFor(p,"test").core,"corrupt");remote(p,"0.4.0",v2);assert.equal((await api.main(p)).status,"installed");api.confirmPendingLoad(p,"test");verify(p)}]
 ];
 let pass=0;for(const [name,fn] of cases){try{await fn();pass++;console.log("PASS "+name)}catch(e){console.error("FAIL "+name,e);process.exitCode=1}}console.log("SAM14 RESULT "+pass+"/"+cases.length);
})().catch(e=>{console.error(e);process.exitCode=1});
