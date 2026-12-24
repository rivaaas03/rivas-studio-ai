import { HistogramData } from "@/types/editor";

const WORKER_SOURCE = `
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function buildGaussianKernel(radius) {
  var r = Math.max(1, Math.min(28, Math.round(radius)));
  var sigma = Math.max(0.5, radius / 2.2);
  var invTwoSigmaSq = 1 / (2 * sigma * sigma);
  var size = r * 2 + 1;
  var kernel = new Float32Array(size);
  var sum = 0;
  for (var i = -r; i <= r; i++) {
    var w = Math.exp(-(i * i) * invTwoSigmaSq);
    kernel[i + r] = w;
    sum += w;
  }
  for (var j = 0; j < size; j++) kernel[j] /= sum;
  return { kernel: kernel, radius: r };
}

function handleHistogram(data, bins) {
  var rBins = new Array(bins).fill(0);
  var gBins = new Array(bins).fill(0);
  var bBins = new Array(bins).fill(0);
  var lBins = new Array(bins).fill(0);
  var maxVal = 1;
  var scale = bins / 256;

  for (var i = 0; i < data.length; i += 4) {
    var r = data[i];
    var g = data[i + 1];
    var b = data[i + 2];
    var l = (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.5) | 0;
    var ri = (r * scale) | 0;
    var gi = (g * scale) | 0;
    var bi = (b * scale) | 0;
    var li = (l * scale) | 0;
    if (ri >= bins) ri = bins - 1;
    if (gi >= bins) gi = bins - 1;
    if (bi >= bins) bi = bins - 1;
    if (li >= bins) li = bins - 1;
    var rv = ++rBins[ri];
    var gv = ++gBins[gi];
    var bv = ++bBins[bi];
    var lv = ++lBins[li];
    if (rv > maxVal) maxVal = rv;
    if (gv > maxVal) maxVal = gv;
    if (bv > maxVal) maxVal = bv;
    if (lv > maxVal) maxVal = lv;
  }

  var invMax = 1 / maxVal;
  return {
    r: rBins.map(function (v) { return v * invMax; }),
    g: gBins.map(function (v) { return v * invMax; }),
    b: bBins.map(function (v) { return v * invMax; }),
    luma: lBins.map(function (v) { return v * invMax; }),
  };
}

function handleMaskRefine(src, width, height, feather, expand) {
  var len = width * height;
  var gray = new Float32Array(len);
  for (var i = 0, p = 0; i < len; i++, p += 4) {
    gray[i] = src[p];
  }

  var hasFeather = feather > 0.5;
  var hasExpand = Math.abs(expand) > 0.5;
  var minDim = Math.min(width, height);
  var spreadPx = hasExpand ? Math.max(1.2, (Math.abs(expand) / 100) * (minDim * 0.022)) : 0;
  var featherPx = hasFeather ? Math.max(0.8, (feather / 100) * (minDim * 0.028)) : 0;
  var totalBlur = spreadPx + featherPx;

  var working = gray;
  if (totalBlur > 0.35) {
    var k = buildGaussianKernel(totalBlur);
    var kernel = k.kernel;
    var r = k.radius;
    var temp = new Float32Array(len);
    var outBlur = new Float32Array(len);

    // Horizontal pass
    for (var y = 0; y < height; y++) {
      var row = y * width;
      for (var x = 0; x < width; x++) {
        var acc = 0;
        for (var dx = -r; dx <= r; dx++) {
          var sx = x + dx;
          if (sx < 0) sx = 0;
          else if (sx >= width) sx = width - 1;
          acc += working[row + sx] * kernel[dx + r];
        }
        temp[row + x] = acc;
      }
    }

    // Vertical pass
    for (var y2 = 0; y2 < height; y2++) {
      var row2 = y2 * width;
      for (var x2 = 0; x2 < width; x2++) {
        var acc2 = 0;
        for (var dy = -r; dy <= r; dy++) {
          var sy = y2 + dy;
          if (sy < 0) sy = 0;
          else if (sy >= height) sy = height - 1;
          acc2 += temp[sy * width + x2] * kernel[dy + r];
        }
        outBlur[row2 + x2] = acc2;
      }
    }
    working = outBlur;
  }

  var out = new Uint8ClampedArray(len * 4);
  if (hasExpand) {
    var shift = (expand / 100) * 0.42;
    var center = 0.5 - shift;
    var softness = hasFeather ? 0.24 + (feather / 100) * 0.36 : 0.14;
    var low = center - softness;
    var high = center + softness;
    var invSpan = 1 / Math.max(0.05, high - low);
    for (var m = 0, q = 0; m < len; m++, q += 4) {
      var v = working[m] / 255;
      var mapped = clamp((v - low) * invSpan, 0, 1);
      var smooth = mapped * mapped * (3 - 2 * mapped);
      out[q] = 255;
      out[q + 1] = 255;
      out[q + 2] = 255;
      out[q + 3] = Math.round(smooth * 255);
    }
  } else {
    for (var m2 = 0, q2 = 0; m2 < len; m2++, q2 += 4) {
      out[q2] = 255;
      out[q2 + 1] = 255;
      out[q2 + 2] = 255;
      out[q2 + 3] = clamp(Math.round(working[m2]), 0, 255);
    }
  }
  return out;
}

self.onmessage = function (ev) {
  var msg = ev.data;
  var id = msg.id;
  try {
    if (msg.type === "histogram") {
      var data = new Uint8ClampedArray(msg.buffer);
      var result = handleHistogram(data, msg.bins || 96);
      self.postMessage({ id: id, ok: true, result: result });
    } else if (msg.type === "mask-refine") {
      var src = new Uint8ClampedArray(msg.buffer);
      var refined = handleMaskRefine(src, msg.width, msg.height, msg.feather, msg.expand);
      self.postMessage({ id: id, ok: true, buffer: refined.buffer }, [refined.buffer]);
    }
  } catch (err) {
    self.postMessage({ id: id, ok: false, error: String(err) });
  }
};
`;

interface PendingTask<T> {
  resolve: (value: T) => void;
  reject: (err: unknown) => void;
}

let workerInstance: Worker | null | undefined;
let workerReqId = 1;
const pending = new Map<number, PendingTask<unknown>>();

function getStudioWorker(): Worker | null {
  if (typeof window === "undefined" || typeof Worker === "undefined" || typeof Blob === "undefined") {
    return null;
  }
  if (workerInstance === null) return null;
  if (workerInstance) return workerInstance;

  try {
    const blob = new Blob([WORKER_SOURCE], { type: "application/javascript" });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    URL.revokeObjectURL(url);

    worker.onmessage = (ev: MessageEvent) => {
      const { id, ok, result, buffer, error } = ev.data as {
        id: number;
        ok: boolean;
        result?: unknown;
        buffer?: ArrayBuffer;
        error?: string;
      };
      const entry = pending.get(id);
      if (!entry) return;
      pending.delete(id);
      if (ok) {
        entry.resolve(buffer !== undefined ? buffer : result);
      } else {
        entry.reject(new Error(error ?? "Worker error"));
      }
    };

    worker.onerror = () => {
      for (const [, entry] of pending) {
        entry.reject(new Error("Studio worker failed"));
      }
      pending.clear();
      workerInstance = null;
    };

    workerInstance = worker;
    return worker;
  } catch {
    workerInstance = null;
    return null;
  }
}

export function isStudioWorkerAvailable(): boolean {
  return Boolean(getStudioWorker());
}

/**
 * Computes RGB + luma histogram bins inside the background Web Worker using a
 * zero-copy transferable ArrayBuffer. Returns null if Worker is unavailable.
 */
export async function computeHistogramInWorker(
  pixels: Uint8ClampedArray,
  bins = 96
): Promise<HistogramData | null> {
  const worker = getStudioWorker();
  if (!worker) return null;
  const copy = new Uint8ClampedArray(pixels);
  const id = workerReqId++;

  return new Promise<HistogramData | null>((resolve) => {
    pending.set(id, {
      resolve: (val) => resolve(val as HistogramData),
      reject: () => resolve(null),
    });
    worker.postMessage(
      { id, type: "histogram", buffer: copy.buffer, bins },
      [copy.buffer]
    );
  });
}

/**
 * Runs separable Gaussian feather + morphological expand/contract + alpha conversion
 * inside the background Web Worker via transferable ArrayBuffers.
 * Returns null if Worker is unavailable so the caller falls back to Canvas 2D.
 */
export async function refineMaskInWorker(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  feather: number,
  expand: number
): Promise<Uint8ClampedArray | null> {
  const worker = getStudioWorker();
  if (!worker) return null;
  const copy = new Uint8ClampedArray(pixels);
  const id = workerReqId++;

  return new Promise<Uint8ClampedArray | null>((resolve) => {
    pending.set(id, {
      resolve: (buf) => resolve(new Uint8ClampedArray(buf as ArrayBuffer)),
      reject: () => resolve(null),
    });
    worker.postMessage(
      { id, type: "mask-refine", buffer: copy.buffer, width, height, feather, expand },
      [copy.buffer]
    );
  });
}
