import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {
  getDeviceClockId,
  getUnboundLegacyClockId,
  normalizeDeviceClockBindings,
  withDeviceClockId
} from "../src/editor/deviceClockBindings.js";

const source = fs.readFileSync(new URL("../src/editor/app.js", import.meta.url), "utf8");

function functionSource(signature, nextSignature) {
  const start = source.indexOf(signature);
  assert(start >= 0, `missing ${signature}`);
  const end = source.indexOf(nextSignature, start);
  assert(end > start, `missing terminator ${nextSignature}`);
  return source.slice(start, end);
}

const refreshSource = functionSource(
  "  function refreshLanActionButtons()",
  "\n  function refreshSidebarBrowseChrome()"
);
const selectSource = functionSource(
  "  async function selectLocalWatchfaceOnDevice(",
  "\n  async function loadLocalWatchfaceById("
);
const loadSource = functionSource(
  "  async function loadLocalWatchfaceById(",
  "\n  async function deleteLocalWatchface("
);

const dom = {
  btnLanCreateOnDevice: {},
  btnLanShowCurrentClockOnDevice: {},
  btnLanShareWatchface: { setAttribute() {} }
};
let deviceChanged = false, uploadChanged = false, uploaded = false;
const buttonContext = vm.createContext({
  dom,
  state: { config: { ClockId: 60001 } },
  lanShareBusy: false,
  lanSyncBusy: false,
  sidebarBrowseMode: "local",
  toNum: Number,
  isLanDeviceSelectedInUi: () => true,
  hasLanDeviceHttpTarget: () => true,
  hasLanDeviceChanges: () => deviceChanged,
  hasLanUploadChanges: () => uploadChanged,
  activeOnlineUploadState: () => uploaded ? { clockId: 60001 } : null,
  lanUploadButtonTranslationKey: () => "ui.btn.lanShare",
  t: value => value,
  setNodeText: (element, label) => { element.textContent = label; }
});
vm.runInContext(refreshSource, buttonContext);
buttonContext.refreshLanActionButtons();
assert.equal(dom.btnLanCreateOnDevice.textContent, "ui.btn.lanApplyWatchfaceConfig");
assert.equal(dom.btnLanCreateOnDevice.disabled, true, "unchanged clock cannot be applied");
assert.equal(dom.btnLanShareWatchface.disabled, true, "unchanged clock cannot be uploaded");
uploaded = true;
buttonContext.refreshLanActionButtons();
assert.equal(dom.btnLanShareWatchface.disabled, false, "uploaded clock can change its sharing settings without content edits");
uploaded = false;

deviceChanged = true; uploadChanged = true;
buttonContext.refreshLanActionButtons();
assert.equal(dom.btnLanCreateOnDevice.disabled, false, "changed clock can be applied");
assert.equal(dom.btnLanShareWatchface.disabled, false, "changed clock can be uploaded");

deviceChanged = false;
buttonContext.refreshLanActionButtons();
assert.equal(dom.btnLanCreateOnDevice.disabled, true, "applying changes disables the merged button");
assert.equal(dom.btnLanShareWatchface.disabled, false, "unuploaded changes remain uploadable");

buttonContext.state.config.ClockId = 0;
buttonContext.refreshLanActionButtons();
assert.equal(dom.btnLanCreateOnDevice.textContent, "ui.btn.lanCreate");
assert.equal(dom.btnLanCreateOnDevice.disabled, true, "unchanged new clock cannot be created");
assert.equal(dom.btnLanShareWatchface.disabled, true, "clock without id cannot be uploaded");
deviceChanged = true;
buttonContext.refreshLanActionButtons();
assert.equal(dom.btnLanCreateOnDevice.disabled, false, "changed new clock can be created");

const createContext = vm.createContext({ ...buttonContext, dom, state: { config: {
  ClockId: 0, ItemList: [{ disp: 556, bundle_image: "hour.bin" }, { disp: 66 }]
} } });
const alerts = [];
const noop = () => {};
Object.assign(createContext, {
  resolveClockBindingDeviceId: () => 1, fontStore: { log: noop }, deviceFonts: {},
  remapUnavailableStateFontsForLan: noop, checkBeforeSend: noop,
  resolveLanMultipartDialSecondPart: () => ({}), assertNonEmptyDialImageBlob: noop,
  buildCreateClockMetadata: () => createContext.state.config,
  sanitizeItemListImageAddrForLanUpload: items => ({ items, stripped: [] }),
  logLanMultipartMetadata: noop, errorToText: e => e.message, alert: msg => alerts.push(msg),
  divoomCreateMultipart: () => { throw Error("bundle_image: disp has no user image slot"); },
  extractLanResponseClockId: data => data.ClockId, activeDeviceUploadStates: {},
  activeDeviceClockIds: {}, withDeviceUploadState: noop, withDeviceClockId,
  refreshToolbarClockIdUi: noop, rebuildItemEditor: noop, activeLocalWatchfaceId: null,
  captureLanBaseline: () => { deviceChanged = false; }, refreshLocalWatchfaceListUi: noop
});
vm.runInContext(refreshSource, createContext);
for (const name of ["function formatLanCreateFailureAlert", "async function lanSubmitDeviceCreateWithName"]) {
  const start = source.indexOf("  " + name + "(");
  assert.ok(start >= 0);
  vm.runInContext(source.slice(start, source.indexOf("\n  }", start) + 4), createContext);
}
await createContext.lanSubmitDeviceCreateWithName("Fuji Dawn");
assert.match(alerts[0], /#0 \(disp=556\)/);
assert.doesNotMatch(alerts[0], /#1/);
assert.match(alerts[0], /hourlyBackgroundFirmware/);
assert.equal(dom.btnLanCreateOnDevice.disabled, false, "failed creation can be retried");
assert.equal(dom.btnLanShareWatchface.disabled, true);
createContext.divoomCreateMultipart = () => ({ ClockId: 60001 });
await createContext.lanSubmitDeviceCreateWithName("Fuji Dawn");
assert.equal(dom.btnLanShareWatchface.disabled, false, "successful retry enables upload");

const calls = [];
const logs = [];
const selectContext = vm.createContext({
  Number,
  toNum: Number,
  hasLanDeviceHttpTarget: () => true,
  divoomJson: async (command, payload) => {
    calls.push({ command, payload });
    return { ReturnCode: 0 };
  },
  fontStore: { log: message => logs.push(message) },
  t: (_key, values) => `selected ${values.id}`,
  errorToText: error => error.message
});
vm.runInContext(selectSource, selectContext);
assert.equal(await selectContext.selectLocalWatchfaceOnDevice(60001), true);
assert.equal(calls.length, 1);
assert.equal(calls[0].command, "Channel/SetClockSelectId");
assert.equal(calls[0].payload.ClockId, 60001);
assert.deepEqual(logs, ["selected 60001"]);
assert.equal(await selectContext.selectLocalWatchfaceOnDevice(0), false);
assert.equal(calls.length, 1);

const selectedIds = [];
const restoredIds = [];
const loadContext = vm.createContext({
  activeLocalWatchfaceId: "",
  namingPromptDismissed: false,
  lanSyncBusy: false,
  lanShareBusy: false,
  state: { config: { ClockId: 60002 } },
  ensureWorkspaceHandledBeforeSwitch: async () => true,
  visibleLocalRecord: id => id === "other-device" ? null : ({ id, config: { ClockId: 60002 } }),
  setLastActiveId() {},
  restoreWorkspaceFromRecord: async record => { restoredIds.push(record.id); },
  refreshLocalWatchfaceListUi() {},
  selectLocalWatchfaceOnDevice: async id => { selectedIds.push(id); return true; }
});
vm.runInContext(loadSource, loadContext);
await loadContext.loadLocalWatchfaceById("other-device");
assert.deepEqual(restoredIds, []);
await loadContext.loadLocalWatchfaceById("saved-clock");
assert.deepEqual(restoredIds, ["saved-clock"], "opening a saved design restores its current local content");
assert.equal(loadContext.activeLocalWatchfaceId, "saved-clock");
assert.deepEqual(selectedIds, [], "the list click handles device selection separately from restoring the workspace");

let bindings = normalizeDeviceClockBindings({ config: { ClockId: 60003 } }, 300426474);
assert.equal(getDeviceClockId(bindings, 300426474), 60003, "legacy ClockId migrates only to the selected device");
assert.equal(getDeviceClockId(bindings, 300426475), 0, "a second device must not reuse the first device ClockId");
bindings = withDeviceClockId(bindings, 300426475, 70001);
assert.equal(getDeviceClockId(bindings, 300426474), 60003);
assert.equal(getDeviceClockId(bindings, 300426475), 70001);
bindings = withDeviceClockId(bindings, 300426474, 0);
assert.equal(getDeviceClockId(bindings, 300426474), 0);
assert.equal(getDeviceClockId(bindings, 300426475), 70001);

const restoreBeforeRefresh = { config: { ClockId: 61000 } };
bindings = normalizeDeviceClockBindings(restoreBeforeRefresh, 0);
assert.deepEqual(bindings, {}, "legacy id stays unbound while no device is known");
let pendingLegacyId = getUnboundLegacyClockId(restoreBeforeRefresh, bindings);
assert.equal(pendingLegacyId, 61000);
bindings = withDeviceClockId(bindings, 300426474, pendingLegacyId);
pendingLegacyId = 0;
assert.equal(getDeviceClockId(bindings, 300426474), 61000, "first concrete device consumes pending legacy id");
assert.equal(pendingLegacyId, 0);

const persistedPending = {
  config: { ClockId: 0 },
  deviceClockIds: {},
  unboundLegacyClockId: 62000
};
bindings = normalizeDeviceClockBindings(persistedPending, 300426475);
assert.equal(getDeviceClockId(bindings, 300426475), 62000,
  "refresh-before-restore binds the persisted pending legacy id");

console.log("PASS: per-device ClockId binding, button state and automatic Channel/SetClockSelectId");
