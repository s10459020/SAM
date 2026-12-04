// SAM-03 test-only phone diagnostics. Never accesses the official environment.
const fileManager = FileManager.local();
const root = fileManager.joinPath(fileManager.documentsDirectory(), "SAM");
const testRoot = fileManager.joinPath(root, "test");
const core = fileManager.joinPath(testRoot, "core.js");
const metadata = fileManager.joinPath(testRoot, "current.json");
const coreBackup = fileManager.joinPath(testRoot, "core.manual-test-backup.js");
const metadataBackup = fileManager.joinPath(testRoot, "current.manual-test-backup.json");
const transaction = fileManager.joinPath(testRoot, "transaction.json");

function removeIfPresent(path) {
  if (fileManager.fileExists(path)) fileManager.remove(path);
}

function backUpCurrent() {
  removeIfPresent(coreBackup);
  removeIfPresent(metadataBackup);
  if (fileManager.fileExists(core)) fileManager.copy(core, coreBackup);
  if (fileManager.fileExists(metadata)) fileManager.copy(metadata, metadataBackup);
}

async function confirmDestructive(message) {
  const alert = new Alert();
  alert.title = "SAM-03 test root only";
  alert.message = message;
  alert.addDestructiveAction("Confirm test action");
  alert.addCancelAction("Cancel");
  return (await alert.presentAlert()) === 0;
}

const menu = new Alert();
menu.title = "SAM-03 phone diagnostics";
menu.message = "Test-only fault injection. This script never accesses SAM/official.";
menu.addAction("Show Test status");
menu.addAction("Make Test Core missing");
menu.addAction("Corrupt Test Core");
menu.addAction("Restore diagnostic backup");
menu.addDestructiveAction("Delete entire Test root");
menu.addCancelAction("Cancel");
const action = await menu.presentSheet();

if (action === 0) {
  const status = new Alert();
  status.title = "SAM Test status";
  status.message = [
    `Core: ${fileManager.fileExists(core) ? "present" : "missing"}`,
    `Metadata: ${fileManager.fileExists(metadata) ? "present" : "missing"}`,
    `Transaction: ${fileManager.fileExists(transaction) ? "present" : "none"}`,
    `Diagnostic backup: ${fileManager.fileExists(coreBackup) ? "present" : "none"}`,
  ].join("\n");
  status.addAction("OK");
  await status.presentAlert();
} else if (action === 1 && await confirmDestructive("Move only SAM/test/core.js aside. Metadata and synthetic data remain.")) {
  backUpCurrent();
  if (fileManager.fileExists(core)) fileManager.remove(core);
} else if (action === 2 && await confirmDestructive("Back up, then deliberately corrupt only SAM/test/core.js.")) {
  backUpCurrent();
  fileManager.writeString(core, "// deliberate SAM-03 corruption fixture\nthis is not valid JavaScript\n");
} else if (action === 3 && await confirmDestructive("Restore the paired diagnostic Core and metadata backup in SAM/test.")) {
  if (!fileManager.fileExists(coreBackup) || !fileManager.fileExists(metadataBackup)) throw new Error("Paired diagnostic backup is unavailable.");
  removeIfPresent(core);
  removeIfPresent(metadata);
  fileManager.move(coreBackup, core);
  fileManager.move(metadataBackup, metadata);
} else if (action === 4 && await confirmDestructive("Permanently delete the isolated SAM/test root and all synthetic data.")) {
  if (fileManager.fileExists(testRoot)) fileManager.remove(testRoot);
}

Script.complete();
