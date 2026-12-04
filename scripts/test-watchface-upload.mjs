import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { init as initJpeg } from "@jsquash/jpeg/encode.js";
import { inspectDeviceJpeg } from "../src/editor/deviceJpegEncoder.js";
import {
  deviceUploadStateFromClock,
  encodeDevicePreviewJpeg,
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

let drawArgs = null;
const documentRef = {
  createElement(name) {
    assert.equal(name, "canvas");
    return {
      width: 0,
      height: 0,
      getContext() {
        assert.equal(this.width, 60);
        assert.equal(this.height, 60);
        return {
          drawImage: (...args) => { drawArgs = args; },
          getImageData(x, y, width, height) {
            assert.deepEqual([x, y, width, height], [0, 0, 60, 60]);
            return { width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) };
          }
        };
      }
    };
  }
};
const image = { naturalWidth: 500, naturalHeight: 500 };
const jpegWasm = new URL("./codec/enc/mozjpeg_enc.wasm", import.meta.resolve("@jsquash/jpeg/encode.js"));
await initJpeg(await WebAssembly.compile(await readFile(jpegWasm)));
const jpeg = await encodeDevicePreviewJpeg(image, { documentRef });
assert.equal(jpeg.type, "image/jpeg");
assert.deepEqual(inspectDeviceJpeg(await jpeg.arrayBuffer()), {
  width: 60, height: 60, baseline: true, subsampling: "4:2:0"
});
assert.deepEqual(drawArgs, [image, 0, 0, 60, 60]);
assert.equal(await encodeDevicePreviewJpeg({ naturalWidth: 800, naturalHeight: 300 }, { documentRef }), null);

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

console.log("PASS: APP preview validation, 60×60 device JPEG encoding, device-bound upload state and server sharing status");
