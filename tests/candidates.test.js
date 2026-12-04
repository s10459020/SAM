"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const files = new Map();

const fileManager = {
  documentsDirectory: () => "/documents",
  joinPath: (left, right) => `${left.replace(/\/$/, "")}/${right.replace(/^\//, "")}`,
  fileExists: (target) => files.has(target),
  createDirectory: () => {},
  readString: (target) => files.get(target),
  writeString: (target, value) => files.set(target, value),
  copy: (source, destination) => files.set(destination, files.get(source)),
  move: (source, destination) => { files.set(destination, files.get(source)); files.delete(source); },
  remove: (target) => { for (const key of Array.from(files.keys())) if (key === target || key.startsWith(target+"/")) files.delete(key); },
};

const choices=[];
class FakeAlert {
  addAction() {}
  addDestructiveAction() {}
  addCancelAction() {}
  async presentSheet() { return choices.length?choices.shift():0; }
  async presentAlert() { return choices.length?choices.shift():0; }
}

function loadCandidate(directory) {
  const assetPath = path.join(ROOT, "artifacts", "sam-03", directory, "sam-core-test.js");
  const manifestPath = path.join(ROOT, "artifacts", "sam-03", directory, "sam-core-test.manifest.json");
  const bytes = fs.readFileSync(assetPath);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(bytes.length, manifest.asset.bytes);
  assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"), manifest.asset.sha256);
  const module = { exports: {} };
  const factory = new Function("module", "exports", "FileManager", "Alert", bytes.toString("utf8"));
  factory(module, module.exports, { local: () => fileManager }, FakeAlert);
  return { core: module.exports, manifest };
}

(async () => {
  const summary = JSON.parse(fs.readFileSync(path.join(ROOT, "artifacts", "sam-03", "candidate-summary.json"), "utf8"));
  const bootstrapBytes = fs.readFileSync(path.join(ROOT, "src", "bootstrap", "sam-bootstrap.js"));
  const bootstrapSource = fs.readFileSync(path.join(ROOT, "src", "bootstrap", "sam-bootstrap.js"), "utf8").replace(/\r\n/g, "\n");
  assert.equal(bootstrapBytes.length, summary.bootstrap.bytes);
  assert.equal(crypto.createHash("sha256").update(bootstrapBytes).digest("hex"), summary.bootstrap.sha256);
  assert.equal(bootstrapBytes.toString("utf8"), bootstrapSource);
  const v1 = loadCandidate("test-v1");
  const v2 = loadCandidate("test-v2");
  const context = {
    environment: "test",
    environmentRoot: "/documents/SAM/test",
    dataRoot: "/documents/SAM/test/data",
  };

  const first = await v1.core.run(context);
  const second = await v1.core.run(context);
  const upgraded = await v2.core.run(context);
  assert.deepEqual(first, { version: "0.1.0", count: 1 });
  assert.deepEqual(second, { version: "0.1.0", count: 2 });
  assert.deepEqual(upgraded, { version: "0.2.0", count: 7 });
  assert.equal(v1.core.info.increment, 1);
  assert.equal(v2.core.info.increment, 5);
  assert.equal(files.has("/documents/SAM/official/data/counter.json"), false);
  console.log("PASS candidate hashes and byte counts match manifests");
  console.log("PASS V1 persistent synthetic count increments 0 -> 1 -> 2");
  console.log("PASS unchanged data upgrades to V2 and increments 2 -> 7");
  await assert.rejects(v1.core.run({ ...context, environment: "official" }), /refuses to run/);
  console.log("PASS synthetic candidate refuses cross-environment execution");
  const counter = "/documents/SAM/test/data/counter.json";
  files.set(`${counter}.recovery`, files.get(counter));
  files.set(`${counter}.next`, '{"schema":1,"count":12}\n');
  files.delete(counter);
  const recovered = await v2.core.run(context);
  assert.deepEqual(recovered, { version: "0.2.0", count: 17 });
  assert.equal(files.has(`${counter}.next`), false);
  assert.equal(files.has(`${counter}.recovery`), false);
  console.log("PASS interrupted synthetic data write resumes staged data safely");
  const root=context.environmentRoot, corePath=root+"/core.js", metadataPath=root+"/current.json", official="/documents/SAM/official/core.js";
  files.set(corePath,"valid core");files.set(metadataPath,"metadata");files.set(official,"untouched");
  const before=files.get(counter);
  choices.push(1,0);assert.deepEqual(await v2.core.run(context),{status:"diagnostics"});
  assert.equal(files.get(counter),before);
  choices.push(2,-1);assert.deepEqual(await v2.core.run(context),{status:"cancelled"});
  assert.equal(files.get(corePath),"valid core");
  choices.push(2,0);assert.deepEqual(await v2.core.run(context),{status:"fault-injected",action:2});
  assert.equal(files.has(corePath),false);assert.equal(files.get(counter),before);assert.equal(files.get(metadataPath),"metadata");
  console.log("PASS missing Core injection and cancellation preserve data");
  files.set(corePath,"valid core");choices.push(3,0);assert.deepEqual(await v2.core.run(context),{status:"fault-injected",action:3});
  assert.equal(files.get(corePath).includes("deliberate corruption"),true);assert.equal(files.get(counter),before);assert.equal(files.get(official),"untouched");
  console.log("PASS corruption injection preserves metadata, data and Official");
  files.set(root,"directory");choices.push(4,0);assert.deepEqual(await v2.core.run(context),{status:"fault-injected",action:4});
  assert.equal(files.has(counter),false);assert.equal(files.has(corePath),false);assert.equal(files.get(official),"untouched");
  console.log("PASS explicit isolated cleanup does not touch Official");
  console.log("RESULT 8/8 passed");
})().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
