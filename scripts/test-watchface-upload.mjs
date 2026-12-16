import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { init as initJpeg } from "@jsquash/jpeg/encode.js";
import { inspectDeviceJpeg } from "../src/editor/deviceJpegEncoder.js";
import {
  deviceUploadStateFromClock,
  encodeWatchfacePreviews,
  prepareAppPreview,
  getDeviceUploadState,
  normalizeDeviceUploadStates,
  validateAppPreviewImage,
  withDeviceUploadState
} from "../src/editor/watchfaceUpload.js";

assert.deepEqual(validateAppPreviewImage({ naturalWidth: 500, naturalHeight: 500 }), {
  width: 500, height: 500, ok: true
});
assert.equal(validateAppPreviewImage({ naturalWidth: 500, naturalHeight: 499 }).ok, false);
assert.equal(validateAppPreviewImage({ naturalWidth: 501, naturalHeight: 501 }).ok, false);
assert.equal(validateAppPreviewImage({ naturalWidth: 0, naturalHeight: 320 }).ok, false);
assert.deepEqual(validateAppPreviewImage({ displayWidth: 800, displayHeight: 600 }),
  { width: 800, height: 600, ok: false });

let drawArgs = null;
const documentRef = {
  createElement(name) {
    assert.equal(name, "canvas");
    let coords;
    return {
      width: 0,
      height: 0,
      getContext() {
        assert.equal(this.width, this.height);
        return {
          drawImage: (...args) => { drawArgs = coords = args; },
          getImageData(x, y, width, height) {
            assert.deepEqual([x, y, width, height], [0, 0, coords[7], coords[8]]);
            return { width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) };
          }
        };
      }
    };
  }
};
const jpegWasm = new URL("./codec/enc/mozjpeg_enc.wasm", import.meta.resolve("@jsquash/jpeg/encode.js"));
await initJpeg(await WebAssembly.compile(await readFile(jpegWasm)));
const automatic = await encodeWatchfacePreviews({ width: 480, height: 480 }, null, documentRef);
for (const [blob, side] of [[automatic.app, 500], [automatic.device, 60]]) {
  const profile = inspectDeviceJpeg(await blob.arrayBuffer());
  assert.deepEqual([profile.width, profile.height], [side, side]);
}
for (const [width, height, expected] of [
  [64, 64, 64], [480, 480, 480], [500, 500, 500], [1024, 1024, 500],
  [800, 600, 500], [320, 900, 320], [321, 240, 240]
]) {
  const image = { naturalWidth: width, naturalHeight: height };
  const jpeg = await prepareAppPreview(image, new Blob([]), documentRef);
  assert.equal(jpeg.type, "image/jpeg");
  assert.deepEqual(inspectDeviceJpeg(await jpeg.arrayBuffer()), {
    width: expected, height: expected, baseline: true, subsampling: "4:2:0"
  });
  const side = Math.min(width, height);
  assert.deepEqual(drawArgs, [image, (width - side) / 2, (height - side) / 2, side, side, 0, 0, expected, expected]);
}
const small = await prepareAppPreview({ width: 64, height: 64 }, new Blob([]), documentRef);
const custom = await encodeWatchfacePreviews({ width: 480, height: 480 },
  { width: 64, height: 64, src: "data:image/jpeg;base64," + Buffer.from(await small.arrayBuffer()).toString("base64") }, documentRef);
assert.deepEqual(await custom.app.arrayBuffer(), await small.arrayBuffer());
assert.equal(inspectDeviceJpeg(await custom.device.arrayBuffer()).width, 60);

const states = withDeviceUploadState({}, 300426474, {
  clockId: 60003,
  shareToOthers: true,
  classifyId: 30,
  uploadedAt: 123,
  messageInfo: "first update"
});
assert.equal(getDeviceUploadState(states, 300426474, 60003)?.shareToOthers, true);
assert.equal(getDeviceUploadState(states, 300426474, 60003)?.classifyId, 30);
assert.equal(getDeviceUploadState(states, 999, 60003), null);
assert.equal(getDeviceUploadState(states, 300426474, 60004), null);

const normalized = normalizeDeviceUploadStates({
  deviceUploadStates: {
    300426474: { clockId: 60003, shareToOthers: true, classifyId: 30, uploadedAt: 123, messageInfo: "ok" },
    invalid: { clockId: 1 }
  }
});
assert.deepEqual(Object.keys(normalized), ["300426474"]);
assert.equal(withDeviceUploadState(states, 300426474, null)[300426474], undefined);

for (const status of [0, 1, 2, 3, 4]) {
  const uploaded = deviceUploadStateFromClock({ ClockId: "60003", Status: String(status), ClassifyId: "30" });
  assert.equal(uploaded.clockId, 60003);
  assert.equal(uploaded.shareToOthers, status > 0);
  assert.equal(uploaded.classifyId, 30);
}
for (const status of [undefined, null, -1, 5, 1.5, "invalid"]) {
  assert.equal(deviceUploadStateFromClock({ ClockId: 60003, Status: status }), null);
}
assert.equal(deviceUploadStateFromClock({ ClockId: 0, Status: 3 }), null);

console.log("PASS: automatic and custom JPEG sizing, device-bound upload state and server sharing status");
