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
  remove: (target) => files.delete(target),
};

class FakeAlert {
  addAction() {}
  async presentAlert() { return 0; }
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
  const bootstrapBytes = fs.readFileSync(path.join(ROOT, "artifacts", "sam-03", "sam-bootstrap.js"));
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
  console.log("RESULT 5/5 passed");
})().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
