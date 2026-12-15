import test from "node:test";
import assert from "node:assert/strict";
import { watchfaceDeletionTarget } from "../src/editor/watchfaceDeletion.js";
import { resolveChinaStoreApiUrl } from "../src/editor/divoomCloudApi.js";

test("delete only the clock bound to the selected device", () => {
  const record = { deviceClockIds: { 123: 60100, 456: 60200 }, config: { ClockId: 60200 } };
  assert.deepEqual(watchfaceDeletionTarget(record, 123), { deviceId: 123, clockId: 60100 });
  assert.throws(() => watchfaceDeletionTarget(record, 789));
  assert.throws(() => watchfaceDeletionTarget(record, 0));
  assert.equal(watchfaceDeletionTarget({ config: { ClockId: 0 } }, 123), null);
  assert.throws(() => watchfaceDeletionTarget({ config: { ClockId: 60100 } }, 0));
  assert.deepEqual(watchfaceDeletionTarget({ config: { ClockId: 60100 } }, 123), { deviceId: 123, clockId: 60100 });
});

test("reject invalid bindings and route deletion to the clock list service", () => {
  for (const id of [-1, 0, 1.5, "invalid", true, [60100]]) {
    assert.throws(() => watchfaceDeletionTarget({ deviceClockIds: { 123: id }, config: { ClockId: 60100 } }, 123));
  }
  assert.equal(resolveChinaStoreApiUrl("Channel/DelDeviceClockInfo"), "/divoom-china-review-api/Channel/DelDeviceClockInfo");
});
