import { encodeCanvasForAstroToo } from "./deviceJpegEncoder.js";

export const APP_PREVIEW_MAX_DIMENSION = 500;
export const USER_CREATIONS_CLASSIFY_ID = 62;

function positiveInt(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.trunc(number) : 0;
}

export function appPreviewDimensions(image) {
  return {
    width: positiveInt(image?.naturalWidth || image?.videoWidth || image?.width),
    height: positiveInt(image?.naturalHeight || image?.videoHeight || image?.height)
  };
}

export function validateAppPreviewImage(image) {
  const { width, height } = appPreviewDimensions(image);
  return {
    width,
    height,
    ok: width > 0 && width === height
  };
}

export function renderAppPreview(image, { automatic = false, documentRef = globalThis.document } = {}) {
  const { ok, width } = validateAppPreviewImage(image);
  if (!ok || !documentRef?.createElement) return null;
  const canvas = documentRef.createElement("canvas");
  canvas.width = canvas.height = automatic ? APP_PREVIEW_MAX_DIMENSION : Math.min(width, APP_PREVIEW_MAX_DIMENSION);
  const context = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  if (!context) return null;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function encodeDevicePreviewJpeg(image, options) {
  try {
    const canvas = renderAppPreview(image, options);
    return canvas ? await encodeCanvasForAstroToo(canvas, 95) : null;
  } catch {
    return null;
  }
}

export function deviceUploadStateFromClock(clock) {
  const clockId = positiveInt(clock?.ClockId);
  const status = clock?.Status == null ? NaN : Number(clock.Status);
  if (!clockId || !Number.isInteger(status) || status < 0 || status > 4) return null;
  return {
    clockId,
    shareToOthers: status > 0,
    classifyId: positiveInt(clock.ClassifyId),
    uploadedAt: 0,
    messageInfo: String(clock.MessageInfo || "").slice(0, 500)
  };
}

export function normalizeDeviceUploadStates(record) {
  const normalized = {};
  const stored = record?.deviceUploadStates;
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return normalized;
  for (const [rawDeviceId, rawState] of Object.entries(stored)) {
    const deviceId = positiveInt(rawDeviceId);
    const clockId = positiveInt(rawState?.clockId);
    if (!deviceId || !clockId) continue;
    normalized[String(deviceId)] = {
      clockId,
      shareToOthers: rawState?.shareToOthers === true,
      classifyId: positiveInt(rawState?.classifyId),
      uploadedAt: positiveInt(rawState?.uploadedAt),
      messageInfo: String(rawState?.messageInfo || "").slice(0, 500)
    };
  }
  return normalized;
}

export function getDeviceUploadState(states, deviceId, clockId) {
  const key = String(positiveInt(deviceId) || "");
  const expectedClockId = positiveInt(clockId);
  const state = key ? states?.[key] : null;
  return state && positiveInt(state.clockId) === expectedClockId ? state : null;
}

export function withDeviceUploadState(states, deviceId, uploadState) {
  const next = { ...(states || {}) };
  const key = String(positiveInt(deviceId) || "");
  if (!key) return next;
  const clockId = positiveInt(uploadState?.clockId);
  if (!clockId) {
    delete next[key];
    return next;
  }
  next[key] = {
    clockId,
    shareToOthers: uploadState?.shareToOthers === true,
    classifyId: positiveInt(uploadState?.classifyId),
    uploadedAt: positiveInt(uploadState?.uploadedAt) || Date.now(),
    messageInfo: String(uploadState?.messageInfo || "").slice(0, 500)
  };
  return next;
}
