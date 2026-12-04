// SAM synthetic Core candidate. Generated values are replaced by scripts/build_candidates.py.
const SAM_CORE_INFO = Object.freeze({
  version: "__SAM_VERSION__",
  increment: __SAM_INCREMENT__,
  label: "__SAM_LABEL__",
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
    menu.message = "Synthetic Test environment only.";
    menu.addAction("Run counter");
    menu.addAction("Show Test status");
    menu.addAction("Make Test Core missing");
    menu.addAction("Corrupt Test Core");
    menu.addDestructiveAction("Delete entire Test root");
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
