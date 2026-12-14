import { packDivoomJpegGifFrames } from "./divoomJpegGif.js";
import { DEVICE_JPEG_MAX_BYTES, encodeImageDataForAstroToo } from "./deviceJpegEncoder.js";

// VP8X stores the animation flag and the full canvas, not the frame crop.
export function largeAnimationType(bytes, dialWidth, dialHeight) {
  const tag = (start, end) => String.fromCharCode(...bytes.subarray(start, end));
  const limit = dialWidth * dialHeight / 8;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 30 && tag(0, 4) === "RIFF" && tag(8, 16) === "WEBPVP8X" && (bytes[20] & 2)) {
    const side = i => 1 + view.getUint16(i, true) + bytes[i + 2] * 65536;
    if (side(24) * side(27) > limit) return "image/webp";
  }
  if (bytes.length >= 10 && /^GIF8[79]a$/.test(tag(0, 6)) &&
      view.getUint16(6, true) * view.getUint16(8, true) > limit) return "image/gif";
  return null;
}

export async function encodeLanAnimation(bytes, type, background, item, dialWidth, dialHeight) {
  const decoder = new ImageDecoder({ data: bytes, type, preferAnimation: true });
  try {
    await decoder.tracks.ready;
    const count = decoder.tracks.selectedTrack.frameCount;
    if (count < 2 && type === "image/gif") return null;
    if (count < 2 || count > 2000) throw new Error("DIVM requires 2–2000 frames");
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    for (const quality of [86, 72, 56, 40, 24]) {
      const frames = [];
      let total = 8 + count * 4;
      let duration = 0;
      for (let i = 0; i < count; i++) {
        const { image } = await decoder.decode({ frameIndex: i });
        try {
          const w = image.displayWidth, h = image.displayHeight;
          if (w > 1024 || h > 1024) throw new Error("Animation exceeds 1024 px");
          if (!i) {
            canvas.width = w;
            canvas.height = h;
          }
          ctx.fillStyle = "#141c2b";
          ctx.fillRect(0, 0, w, h);
          if (background) {
            const sx = w / (Number(item?.w) || w), sy = h / (Number(item?.h) || h);
            ctx.drawImage(background, -(Number(item?.x) || 0) * sx, -(Number(item?.y) || 0) * sy,
              dialWidth * sx, dialHeight * sy);
          }
          ctx.drawImage(image, 0, 0);
          duration += image.duration ?? 100000;
          const jpeg = await encodeImageDataForAstroToo(ctx.getImageData(0, 0, w, h), quality);
          total += jpeg.byteLength;
          if (total >= DEVICE_JPEG_MAX_BYTES) break;
          frames.push(jpeg);
        } finally {
          image.close();
        }
      }
      if (frames.length === count) {
        return packDivoomJpegGifFrames(frames, Math.max(1, Math.round(duration / count / 1000)));
      }
    }
    throw new Error("DIVM ≥ 500 KiB");
  } finally {
    decoder.close();
  }
}
