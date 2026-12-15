function positiveId(value) {
  if (typeof value !== "number" && typeof value !== "string") return 0;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

export function watchfaceDeletionTarget(record, selectedDeviceId) {
  const bindings = record.deviceClockIds || {};
  const bound = Object.keys(bindings).length > 0;
  // Older AstroToo designs stored the device clock in config before per-device bindings.
  const legacy = record.unboundLegacyClockId || record.config?.ClockId;
  if (!bound && (!legacy || legacy === "0")) return null;
  const deviceId = positiveId(selectedDeviceId);
  const clockId = positiveId(bound ? bindings[deviceId] : legacy);
  if (!deviceId || !clockId) throw new Error("Select the device bound to this watchface.");
  return { deviceId, clockId };
}
