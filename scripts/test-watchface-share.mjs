import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { USER_CREATIONS_CLASSIFY_ID } from "../src/editor/watchfaceUpload.js";
const source = fs.readFileSync(new URL("../src/editor/app.js", import.meta.url), "utf8");
function fn(name, next) {
  const start = source.indexOf(`  async function ${name}(`);
  assert(start >= 0);
  return source.slice(start, source.indexOf(next, start));
}
const binding = fn("bindLanSequentialAssets", "\n  /**");
const share = fn("onLanShareWatchfaceClick", "\n  async function lanSubmitDeviceCreateWithName");
const calls = [], errors = [], messages = [];
let failAsset = 0, assetCount = 0, failPatch = false, supported = true, ack = true;
let isUpdate = false, lastSharePayload = null, persistCount = 0;
let deviceChanged = true, uploadChanged = true, uploadBaselineCount = 0;
let sharePublic = true, separate = true;
const ctx = vm.createContext({
  Blob, Uint8Array, Map, JSON, Number, String, console,
  EDITOR_CANVAS_WIDTH: 480, EDITOR_CANVAS_HEIGHT: 480,
  resolveLanDeviceCreateClockName: () => "test",
  renderWatchface: () => {},
  lanShareBusy: false, lanSyncBusy: false,
  state: { config: { ClockId: 8123, ItemList: [{}] }, appPreviewImage: { naturalWidth: 480, naturalHeight: 480 } },
  activeDeviceUploadStates: {}, activeLocalWatchfaceId: "watchface-1",
  dom: Object.fromEntries(["selectLanDevice", "btnRefreshLanDevices", "mainLayout", "appModeLocal", "appModeTemplate"].map(k => [k, { inert: false }])),
  hasLanDeviceHttpTarget: () => true, toNum: Number,
  hasLanDeviceChanges: () => deviceChanged,
  hasLanUploadChanges: () => uploadChanged,
  captureLanUploadBaseline: () => { uploadBaselineCount++; },
  refreshLocalWatchfaceStatusForDevice: async () => {},
  refreshLanActionButtons: () => {}, fontStore: { log() {} },
  t: key => key, errorToText: e => e.message,
  alert: msg => errors.push(msg), showLanCenteredMessage: msg => messages.push(msg),
  activeOnlineUploadState: () => isUpdate ? { clockId: 8123, shareToOthers: false } : null,
  openLanUploadConfirmDialog: async () => ({ shareToOthers: sharePublic, classifyId: sharePublic ? USER_CREATIONS_CLASSIFY_ID : 0,
    messageInfo: isUpdate ? "updated from PC" : "" }),
  encodeWatchfacePreviews: async () => ({
    app: new Blob(["cover"], { type: "image/webp" }),
    device: new Blob(["thumb"], { type: "image/jpeg" })
  }),
  resolveClockBindingDeviceId: () => 300426474,
  withDeviceUploadState: (states, deviceId, uploadState) => ({ ...states, [deviceId]: uploadState }),
  flushPersistActiveWorkspace: async () => { persistCount++; },
  LAN_MULTIPART_ENDPOINT: { asset: "/upload_local_asset" },
  collectLanBundlableDispAssetLeaves: () => new Map([
    ["element_0.bin", { itemIndex: 0, sourceLeaf: "a.png", asset: { objectUrl: "blob:a" } }],
    ["element_1.bin", { itemIndex: 1, sourceLeaf: "a.png", asset: { objectUrl: "blob:a" } }]
  ]),
  basename: value => value.split("/").at(-1),
  fetch: async () => ({ ok: true, arrayBuffer: async () => new Uint8Array(300).buffer }),
  ensureBundleSlotBytesAreSupported: async bytes => bytes,
  postLanMultipartToDevice: async (path, meta, blob, filename) => {
    calls.push(meta.Command); assetCount++;
    if (assetCount === failAsset) throw new Error("asset failed");
    if (filename === "app-preview.webp" || filename === "app-preview.jpg") {
      assert.equal(filename, ctx.state.appPreviewImage ? "app-preview.webp" : "app-preview.jpg");
      return { ReturnCode: 0, FileId: "local://app-preview.bin" };
    }
    if (blob.type === "image/jpeg") {
      assert.equal(filename, "device-preview.jpg");
      return { ReturnCode: 0, FileId: "local://device-preview.bin" };
    }
    return { ReturnCode: 0, FileId: `local://asset-${assetCount}.bin` };
  },
  onLanApplyWatchfaceConfigClick: async ({ forShare }) => {
    assert.equal(forShare, true); calls.push("patch");
    if (failPatch) throw new Error("patch failed");
    return true;
  },
  divoomJson: async (command, payload) => {
    calls.push(command);
    if (command === "Device/GetLanCapabilities") return { SupportsClockShare: supported, SupportsSeparateClockPreviews: separate };
    if (command === "Device/PatchLocalClockInfo") {
      assert.equal(payload.AppPreviewImage, "local://app-preview.bin");
      assert.equal(payload.PreviewImage, "local://device-preview.bin");
      return { ReturnCode: 0 };
    }
    assert.equal(command, "Device/ShareLocalClock");
    lastSharePayload = payload;
    return ack ? { ReturnCode: 0, Shared: true } : { ReturnCode: 0 };
  }
});
vm.runInContext(binding + share, ctx);
const original = { ItemList: [{ image_addr: "a.png" }, { image_addr: "a.png" }],
  ItemPatchList: [{ index: 0, patch: { bundle_image: "a.png" } }] };
const result = await ctx.bindLanSequentialAssets(original);
assert.equal(assetCount, 2);
assert.notEqual(result.ItemList[0].image_addr, result.ItemList[1].image_addr);
assert.equal(result.ItemPatchList, undefined);
assert.equal(original.ItemList[0].image_addr, "a.png");
const patch = await ctx.bindLanSequentialAssets({ ItemPatchList: [{ index: 0, patch: { bundle_image: "element_0.bin", image_addr: "a.png" } }] });
assert.equal(patch.ItemPatchList[0].patch.bundle_image, undefined);
assert.match(patch.ItemPatchList[0].patch.image_addr, /^local:\/\//);
failAsset = assetCount + 1;
await assert.rejects(ctx.bindLanSequentialAssets(original), /asset failed/);
failAsset = 0;
calls.length = 0;
await ctx.onLanShareWatchfaceClick();
assert.deepEqual(calls, ["Device/GetLanCapabilities", "patch", "Device/UploadLocalAsset", "Device/UploadLocalAsset", "Device/PatchLocalClockInfo", "Device/ShareLocalClock"]);
assert.equal(messages.length, 1);
assert.equal(lastSharePayload.ShareToOthers, true);
assert.equal(lastSharePayload.ClassifyId, 62);
assert.equal(lastSharePayload.MessageInfo, "");
assert.equal(persistCount, 1);
assert.equal(uploadBaselineCount, 1);
assert.equal(ctx.activeDeviceUploadStates[300426474].clockId, 8123);
isUpdate = true; calls.length = 0;
deviceChanged = false;
await ctx.onLanShareWatchfaceClick();
assert.equal(lastSharePayload.MessageInfo, "updated from PC");
assert.equal(lastSharePayload.ShareToOthers, true);
assert.equal(lastSharePayload.ClassifyId, 62);
assert.equal(persistCount, 2);
assert(!calls.includes("patch"), "upload-only changes must not reapply device configuration");
sharePublic = false; calls.length = 0;
await ctx.onLanShareWatchfaceClick();
assert.equal(lastSharePayload.ShareToOthers, false);
assert.equal(lastSharePayload.ClassifyId, 0);
assert.equal(ctx.activeDeviceUploadStates[300426474].shareToOthers, false);
deviceChanged = true;
failPatch = true; calls.length = 0;
await ctx.onLanShareWatchfaceClick();
assert.deepEqual(calls, ["Device/GetLanCapabilities", "patch"]);
assert.equal(errors.at(-1), "patch failed");
failPatch = false; supported = false; calls.length = 0;
await ctx.onLanShareWatchfaceClick();
assert.deepEqual(calls, ["Device/GetLanCapabilities"]);
supported = true; separate = false; calls.length = 0;
await ctx.onLanShareWatchfaceClick();
assert.deepEqual(calls, ["Device/GetLanCapabilities"]);
assert.equal(errors.at(-1), "lan.upload.upgradePreviews");
separate = true; failAsset = assetCount + 2; calls.length = 0;
await ctx.onLanShareWatchfaceClick();
assert.deepEqual(calls, ["Device/GetLanCapabilities", "patch", "Device/UploadLocalAsset", "Device/UploadLocalAsset"]);
assert.equal(errors.at(-1), "asset failed");
failAsset = 0; ack = false;
await ctx.onLanShareWatchfaceClick();
assert.equal(messages.length, 3);
assert.equal(errors.at(-1), "lan.share.invalidResponse");
assert.equal(ctx.lanShareBusy, false);
assert(Object.values(ctx.dom).every(el => !el.inert));
ctx.lanSyncBusy = true; calls.length = 0;
await ctx.onLanShareWatchfaceClick();
assert.equal(calls.length, 0);
ctx.lanSyncBusy = false; uploadChanged = false;
isUpdate = false;
await ctx.onLanShareWatchfaceClick();
assert.equal(calls.length, 0, "unchanged watchface cannot upload again");
isUpdate = true;
await ctx.onLanShareWatchfaceClick();
assert(calls.includes("Device/ShareLocalClock"), "sharing settings can update an uploaded clock without content edits");

ctx.state.appPreviewImage = null;
ctx.dom.canvas = { width: 480, height: 480 };
const selection = [];
ctx.renderWatchface = ({ showSelection = true } = {}) => selection.push(showSelection);
ctx.encodeWatchfacePreviews = async (image, custom) => {
  assert.equal(image, ctx.dom.canvas);
  assert.equal(custom, null);
  assert.deepEqual(selection, [false]);
  return { app: new Blob(["cover"], { type: "image/jpeg" }), device: new Blob(["preview"], { type: "image/jpeg" }) };
};
calls.length = 0;
ack = true;
await ctx.onLanShareWatchfaceClick();
assert.deepEqual(selection, [false, true]);
assert.equal(calls.at(-1), "Device/ShareLocalClock");
assert.equal(ctx.state.appPreviewImage, null);
console.log("PASS: public/private forwarding, sequential assets, patch-before-share, failure stops publish, capability, ACK, busy guard and UI recovery");

const dialogStart = source.indexOf("  function refreshLanUploadDialogReviewNote(");
const dialogEnd = source.indexOf("  async function onLanShareWatchfaceClick(", dialogStart);
class Control extends EventTarget {
  hidden = false;
  value = "";
  checked = false;
  open = false;
  setAttribute() {}
  focus() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
}
const dialogDom = Object.fromEntries([
  "lanUploadDialog", "lanUploadForm", "lanUploadTitle", "lanUploadBody", "lanUploadMessageField",
  "lanUploadMessage", "lanUploadMessageError", "lanUploadSharePublic", "lanUploadReviewNote",
  "lanUploadUnchangedError", "lanUploadSubmit", "lanUploadCancel"
].map(key => [key, new Control()]));
const dialogErrors = [];
const dialogCtx = vm.createContext({
  dom: dialogDom, USER_CREATIONS_CLASSIFY_ID,
  resolveLanDeviceCreateClockName: () => "test", t: key => key,
  setNodeText: (node, value) => { node.textContent = value; },
  alert: message => dialogErrors.push(message)
});
vm.runInContext(source.slice(dialogStart, dialogEnd), dialogCtx);
const submit = () => dialogDom.lanUploadForm.dispatchEvent(new Event("submit", { cancelable: true }));
let confirmation = dialogCtx.openLanUploadConfirmDialog({ isUpdate: false });
assert.equal(dialogDom.lanUploadSharePublic.checked, false, "first upload defaults to private");
assert.equal(dialogDom.lanUploadMessageField.hidden, true);
assert.equal(dialogDom.lanUploadReviewNote.textContent, "lan.upload.privateNote");
submit();
const privateUpload = await confirmation;
assert.equal(privateUpload.shareToOthers, false);
assert.equal(privateUpload.classifyId, 0);

confirmation = dialogCtx.openLanUploadConfirmDialog({ isUpdate: false });
dialogDom.lanUploadSharePublic.checked = true;
dialogDom.lanUploadSharePublic.dispatchEvent(new Event("change"));
assert.equal(dialogDom.lanUploadReviewNote.textContent, "lan.upload.publicNote");
submit();
assert.equal((await confirmation).classifyId, 62);

confirmation = dialogCtx.openLanUploadConfirmDialog({
  isUpdate: true, previousShareToOthers: true, previousClassifyId: 62, hasContentChanges: false
});
assert.equal(dialogDom.lanUploadSharePublic.checked, true, "update retains sharing choice");
submit();
assert.equal(dialogDom.lanUploadMessageError.hidden, false, "update requires notes");
dialogDom.lanUploadMessage.value = "Change sharing";
submit();
assert.equal(dialogDom.lanUploadUnchangedError.hidden, false, "identical update is blocked");
assert.equal(dialogDom.lanUploadDialog.open, true);
dialogDom.lanUploadSharePublic.checked = false;
dialogDom.lanUploadSharePublic.dispatchEvent(new Event("change"));
assert.equal(dialogDom.lanUploadUnchangedError.hidden, true);
submit();
const privateUpdate = await confirmation;
assert.equal(privateUpdate.shareToOthers, false);
assert.equal(privateUpdate.classifyId, 0);
assert.equal(privateUpdate.messageInfo, "Change sharing");

confirmation = dialogCtx.openLanUploadConfirmDialog({
  isUpdate: true, previousShareToOthers: true, previousClassifyId: 30, hasContentChanges: false
});
dialogDom.lanUploadMessage.value = "Change category";
submit();
assert.equal((await confirmation).classifyId, 62, "updates move old public categories to User Creations");

confirmation = dialogCtx.openLanUploadConfirmDialog({ isUpdate: true });
dialogDom.lanUploadCancel.dispatchEvent(new Event("click"));
assert.equal(await confirmation, null);
dialogDom.lanUploadDialog = null;
assert.equal(await dialogCtx.openLanUploadConfirmDialog({ isUpdate: true }), null);
assert.equal(dialogErrors.at(-1), "lan.upload.dialogUnavailable", "missing dialog must never silently change sharing");
console.log("PASS: sharing confirmation, fixed public category, legacy category migration, update notes, duplicate blocking and cancellation");
