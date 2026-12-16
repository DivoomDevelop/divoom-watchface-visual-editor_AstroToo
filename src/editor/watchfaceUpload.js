import { DEVICE_JPEG_MAX_BYTES, encodeCanvasForAstroToo, inspectDeviceJpeg } from "./deviceJpegEncoder.js";
import { imageMimeFromBytes } from "./imageFormat.js";
import { resizePreviewWebp } from "./previewWebp.js";

export const DEVICE_PREVIEW_SIZE = 60;

export const APP_PREVIEW_MAX_DIMENSION = 500;
export const USER_CREATIONS_CLASSIFY_ID = 62;

function positiveInt(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.trunc(number) : 0;
}

export function appPreviewDimensions(image) {
  return {
    width: positiveInt(image?.naturalWidth || image?.videoWidth || image?.displayWidth || image?.width),
    height: positiveInt(image?.naturalHeight || image?.videoHeight || image?.displayHeight || image?.height)
  };
}

export function validateAppPreviewImage(image) {
  const { width, height } = appPreviewDimensions(image);
  return {
    width,
    height,
    ok: width > 0 && width === height && width <= APP_PREVIEW_MAX_DIMENSION
  };
}

function renderSquare(image, size, documentRef = globalThis.document) {
  const { width, height } = appPreviewDimensions(image);
  const side = Math.min(width, height);
  if (!side || !documentRef?.createElement) return null;
  const canvas = documentRef.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, (width - side) / 2, (height - side) / 2, side, side, 0, 0, size, size);
  return canvas;
}

async function encodePreviewJpeg(canvas) {
  for (const quality of [95, 85, 75]) {
    const blob = await encodeCanvasForAstroToo(canvas, quality);
    if (blob.size < DEVICE_JPEG_MAX_BYTES) return blob;
  }
  return null;
}

export async function prepareAppPreview(image, source, documentRef = globalThis.document) {
  const { width, height, ok } = validateAppPreviewImage(image);
  const size = Math.min(width, height, APP_PREVIEW_MAX_DIMENSION);
  if (!size) return null;
  const bytes = new Uint8Array(await source.arrayBuffer());
  const type = imageMimeFromBytes(bytes);
  if (ok && bytes.length < DEVICE_JPEG_MAX_BYTES) {
    if (type === "image/webp") return source.slice(0, source.size, type);
    if (type === "image/jpeg") {
      try {
        const profile = inspectDeviceJpeg(bytes);
        if (profile.width === size && profile.height === size) return source.slice(0, source.size, type);
      } catch {
        // Re-encode progressive or non-4:2:0 JPEGs for the device decoder.
      }
    }
  }
  if (type === "image/webp") {
    return resizePreviewWebp(bytes, image, size, renderSquare, DEVICE_JPEG_MAX_BYTES);
  }
  // Existing library records can also contain PNG previews.
  return encodePreviewJpeg(renderSquare(image, size, documentRef));
}

// Capture both canvases synchronously before restoring the editor's selection overlay.
export async function encodeWatchfacePreviews(canvas, custom, documentRef = globalThis.document) {
  const deviceCanvas = renderSquare(canvas, DEVICE_PREVIEW_SIZE, documentRef);
  const appCanvas = custom ? null : renderSquare(canvas, APP_PREVIEW_MAX_DIMENSION, documentRef);
  const device = await encodePreviewJpeg(deviceCanvas);
  if (!custom) return { device, app: await encodePreviewJpeg(appCanvas) };
  const response = await fetch(custom.src);
  if (!response.ok) throw new Error("APP preview unavailable");
  return { device, app: await prepareAppPreview(custom, await response.blob(), documentRef) };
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
