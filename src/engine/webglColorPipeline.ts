import { ColorWheelsParams, CurvesParams, DevelopParams } from "@/types/editor";
import { wheelValueToChromaOffset } from "./colorWheelUtils";
import { buildCurveLut, isIdentityCurve } from "./curveUtils";

const VERTEX_SHADER = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  // Flip Y so texture coordinate (0,0) aligns with Canvas 2D top-left origin
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_image;
uniform sampler2D u_curveTex; // 256x1 RGBA = (rgb, r, g, b)
uniform sampler2D u_lumaCurveTex; // 256x1 R = luma

uniform int u_hasDevelop;
uniform float u_expMult;
uniform float u_expPos;
uniform float u_contrast;
uniform float u_contrastFactor;
uniform float u_highlights;
uniform float u_shadows;
uniform float u_whites;
uniform float u_blacks;
uniform vec3 u_wb;
uniform float u_vibrance;
uniform float u_saturation;
uniform float u_satMult;

uniform int u_hasWheels;
uniform int u_hasSh;
uniform int u_hasMid;
uniform int u_hasHi;
uniform vec3 u_shDelta;
uniform vec3 u_midDelta;
uniform vec3 u_hiDelta;

uniform int u_hasCurveLuma;
uniform int u_hasCurveRgb;
uniform int u_hasCurveR;
uniform int u_hasCurveG;
uniform int u_hasCurveB;

float applySoftDelta(float ch, float delta) {
  if (delta > 0.0) {
    return ch + delta * (1.0 - ch * 0.85);
  }
  if (delta < 0.0) {
    return ch + delta * (0.15 + ch * 0.85);
  }
  return ch;
}

void main() {
  vec4 texel = texture(u_image, v_uv);
  float r = texel.r;
  float g = texel.g;
  float b = texel.b;

  if (u_hasDevelop == 1) {
    r *= u_expMult;
    g *= u_expMult;
    b *= u_expMult;

    if (u_expPos > 0.0) {
      r = r / (1.0 + 0.12 * max(0.0, r - 0.65));
      g = g / (1.0 + 0.12 * max(0.0, g - 0.65));
      b = b / (1.0 + 0.12 * max(0.0, b - 0.65));
    }

    float luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;

    if (abs(u_shadows) > 0.001) {
      float sw = pow(clamp(1.0 - luma, 0.0, 1.0), 1.9);
      float lift = u_shadows * 0.36 * sw;
      r += lift; g += lift; b += lift;
    }

    if (abs(u_highlights) > 0.001) {
      float hw = pow(clamp((luma - 0.25) / 0.75, 0.0, 1.0), 1.6);
      float shift = u_highlights * 0.34 * hw;
      r += shift; g += shift; b += shift;
    }

    if (abs(u_blacks) > 0.001) {
      float bw = 1.0 - smoothstep(0.0, 0.38, luma);
      float fl = u_blacks * 0.28 * bw;
      r += fl; g += fl; b += fl;
    }

    if (abs(u_whites) > 0.001) {
      float ww = smoothstep(0.55, 1.0, luma);
      float pk = u_whites * 0.32 * ww;
      r += pk; g += pk; b += pk;
    }

    r *= u_wb.r;
    g *= u_wb.g;
    b *= u_wb.b;

    if (abs(u_contrast) > 0.1) {
      r = (r - 0.5) * u_contrastFactor + 0.5;
      g = (g - 0.5) * u_contrastFactor + 0.5;
      b = (b - 0.5) * u_contrastFactor + 0.5;
    }

    if (abs(u_vibrance) > 0.001) {
      float maxC = max(r, max(g, b));
      float minC = min(r, min(g, b));
      float satEst = clamp(maxC - minC, 0.0, 1.0);
      float skinGuard = (r > g && g > b && (r - b) < 0.55) ? 0.45 : 1.0;
      float vibFactor = u_vibrance >= 0.0
        ? 1.0 + u_vibrance * (1.0 - satEst) * 0.85 * skinGuard
        : 1.0 + u_vibrance * (0.4 + 0.6 * satEst) * 0.75;
      float l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = l + (r - l) * vibFactor;
      g = l + (g - l) * vibFactor;
      b = l + (b - l) * vibFactor;
    }

    if (abs(u_saturation) > 0.1) {
      float l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = l + (r - l) * u_satMult;
      g = l + (g - l) * u_satMult;
      b = l + (b - l) * u_satMult;
    }

    r = clamp(r, 0.0, 1.0);
    g = clamp(g, 0.0, 1.0);
    b = clamp(b, 0.0, 1.0);
  }

  if (u_hasCurveLuma == 1) {
    float lum = clamp(0.2126 * r + 0.7152 * g + 0.0722 * b, 0.0, 1.0);
    float targetLum = texture(u_lumaCurveTex, vec2(lum, 0.5)).r;
    if (lum > 0.004) {
      float ratio = targetLum / lum;
      r = clamp(r * ratio, 0.0, 1.0);
      g = clamp(g * ratio, 0.0, 1.0);
      b = clamp(b * ratio, 0.0, 1.0);
    } else {
      float delta = targetLum - lum;
      r = clamp(r + delta, 0.0, 1.0);
      g = clamp(g + delta, 0.0, 1.0);
      b = clamp(b + delta, 0.0, 1.0);
    }
  }

  if (u_hasCurveRgb == 1) {
    r = texture(u_curveTex, vec2(r, 0.5)).r;
    g = texture(u_curveTex, vec2(g, 0.5)).r;
    b = texture(u_curveTex, vec2(b, 0.5)).r;
  }
  if (u_hasCurveR == 1) r = texture(u_curveTex, vec2(r, 0.5)).g;
  if (u_hasCurveG == 1) g = texture(u_curveTex, vec2(g, 0.5)).b;
  if (u_hasCurveB == 1) b = texture(u_curveTex, vec2(b, 0.5)).a;

  if (u_hasWheels == 1) {
    float luma = clamp(0.2126 * r + 0.7152 * g + 0.0722 * b, 0.0, 1.0);
    vec3 delta = vec3(0.0);
    if (u_hasSh == 1) {
      float wSh = 1.0 - smoothstep(0.0, 0.58, luma);
      delta += u_shDelta * wSh;
    }
    if (u_hasMid == 1) {
      float s = sin(luma * 3.14159265359);
      float wMid = s * s;
      delta += u_midDelta * wMid;
    }
    if (u_hasHi == 1) {
      float wHi = smoothstep(0.42, 1.0, luma);
      delta += u_hiDelta * wHi;
    }
    r = clamp(applySoftDelta(r, delta.r), 0.0, 1.0);
    g = clamp(applySoftDelta(g, delta.g), 0.0, 1.0);
    b = clamp(applySoftDelta(b, delta.b), 0.0, 1.0);
  }

  outColor = vec4(r, g, b, texel.a);
}`;

interface WebGLState {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  vao: WebGLVertexArrayObject;
  imageTex: WebGLTexture;
  curveTex: WebGLTexture;
  lumaCurveTex: WebGLTexture;
  curveData: Uint8Array;
  lumaData: Uint8Array;
  uniforms: Record<string, WebGLUniformLocation | null>;
  lastTexW: number;
  lastTexH: number;
  lastSourceKey: string;
  lastCurveKey: string;
  lastLumaKey: string;
  lost: boolean;
}

let cachedState: WebGLState | null | undefined;
const webglCurveLutCache = new Map<string, Uint8Array>();

function getCachedCurveLut(points: CurvesParams["rgb"]): Uint8Array {
  const key = JSON.stringify(points);
  const hit = webglCurveLutCache.get(key);
  if (hit) return hit;
  const lut = buildCurveLut(points);
  webglCurveLutCache.set(key, lut);
  if (webglCurveLutCache.size > 32) {
    const first = webglCurveLutCache.keys().next().value;
    if (first) webglCurveLutCache.delete(first);
  }
  return lut;
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn("[Rivas WebGL2] Shader compile error:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createLutTexture(gl: WebGL2RenderingContext): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

function getWebGLState(): WebGLState | null {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  if (cachedState === null) return null;
  if (cachedState && !cachedState.lost) return cachedState;

  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  if (!gl) {
    cachedState = null;
    return null;
  }

  try {
    if ("drawingBufferColorSpace" in gl) {
      (gl as WebGL2RenderingContext & { drawingBufferColorSpace: string }).drawingBufferColorSpace =
        "srgb";
    }
    if ("unpackColorSpace" in gl) {
      (gl as WebGL2RenderingContext & { unpackColorSpace: string }).unpackColorSpace = "srgb";
    }
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  } catch {
    // Ignore on browsers without WebGL2 color space properties
  }

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  if (!vs || !fs) {
    cachedState = null;
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    cachedState = null;
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("[Rivas WebGL2] Link error:", gl.getProgramInfoLog(program));
    cachedState = null;
    return null;
  }

  const vao = gl.createVertexArray();
  const imageTex = createLutTexture(gl);
  const curveTex = createLutTexture(gl);
  const lumaCurveTex = createLutTexture(gl);
  const quadBuf = gl.createBuffer();
  if (!vao || !imageTex || !curveTex || !lumaCurveTex || !quadBuf) {
    cachedState = null;
    return null;
  }

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );
  const posLoc = gl.getAttribLocation(program, "a_pos");
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  const uniformNames = [
    "u_image",
    "u_curveTex",
    "u_lumaCurveTex",
    "u_hasDevelop",
    "u_expMult",
    "u_expPos",
    "u_contrast",
    "u_contrastFactor",
    "u_highlights",
    "u_shadows",
    "u_whites",
    "u_blacks",
    "u_wb",
    "u_vibrance",
    "u_saturation",
    "u_satMult",
    "u_hasWheels",
    "u_hasSh",
    "u_hasMid",
    "u_hasHi",
    "u_shDelta",
    "u_midDelta",
    "u_hiDelta",
    "u_hasCurveLuma",
    "u_hasCurveRgb",
    "u_hasCurveR",
    "u_hasCurveG",
    "u_hasCurveB",
  ];
  const uniforms: Record<string, WebGLUniformLocation | null> = {};
  for (const name of uniformNames) {
    uniforms[name] = gl.getUniformLocation(program, name);
  }

  const curveData = new Uint8Array(256 * 4);
  const lumaData = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const o = i * 4;
    curveData[o] = i;
    curveData[o + 1] = i;
    curveData[o + 2] = i;
    curveData[o + 3] = i;
    lumaData[o] = i;
    lumaData[o + 1] = i;
    lumaData[o + 2] = i;
    lumaData[o + 3] = 255;
  }

  const state: WebGLState = {
    canvas,
    gl,
    program,
    vao,
    imageTex,
    curveTex,
    lumaCurveTex,
    curveData,
    lumaData,
    uniforms,
    lastTexW: 0,
    lastTexH: 0,
    lastSourceKey: "",
    lastCurveKey: "",
    lastLumaKey: "",
    lost: false,
  };

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    state.lost = true;
    state.lastSourceKey = "";
    state.lastCurveKey = "";
    state.lastLumaKey = "";
    cachedState = undefined;
  });

  cachedState = state;
  return state;
}

export interface WebGLColorPassParams {
  source: HTMLCanvasElement | OffscreenCanvas | HTMLImageElement | ImageBitmap;
  width: number;
  height: number;
  develop: DevelopParams | null;
  curves: CurvesParams | null;
  colorWheels: ColorWheelsParams | null;
  /** Optional stable key identifying `source` pixels; avoids CPU->GPU upload on repeated drag frames */
  sourceCacheKey?: string;
}

/**
 * Executes Develop + Tone Curves (via 1D LUT textures) + 3-Way Color Wheels
 * in a single GPU fragment shader pass. Returns the reusable WebGL canvas on
 * success, or null so the caller seamlessly falls back to Canvas 2D LUTs.
 */
export function runWebGLColorPass(params: WebGLColorPassParams): HTMLCanvasElement | null {
  const state = getWebGLState();
  if (!state) return null;

  const { gl, canvas, program, vao, imageTex, curveTex, lumaCurveTex, uniforms } = state;
  const { source, width, height, develop, curves, colorWheels, sourceCacheKey } = params;

  try {
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      state.lastSourceKey = "";
    }

    gl.viewport(0, 0, width, height);
    gl.useProgram(program);
    gl.bindVertexArray(vao);

    // Upload source frame to texture unit 0 ONLY when source content or dimensions changed
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, imageTex);
    const shouldUploadSource =
      !sourceCacheKey ||
      sourceCacheKey !== state.lastSourceKey ||
      state.lastTexW !== width ||
      state.lastTexH !== height;
    if (shouldUploadSource) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      state.lastTexW = width;
      state.lastTexH = height;
      state.lastSourceKey = sourceCacheKey ?? "";
    }
    gl.uniform1i(uniforms.u_image, 0);

    // Develop uniforms
    gl.uniform1i(uniforms.u_hasDevelop, develop ? 1 : 0);
    if (develop) {
      const expMult = Math.pow(2, develop.exposure);
      const contrastFactor =
        develop.contrast >= 0
          ? 1 + (develop.contrast / 100) * 1.15
          : 1 + (develop.contrast / 100) * 0.65;
      const temp = develop.temperature / 100;
      const tint = (develop.tint ?? 0) / 100;
      gl.uniform1f(uniforms.u_expMult, expMult);
      gl.uniform1f(uniforms.u_expPos, develop.exposure > 0 ? 1 : 0);
      gl.uniform1f(uniforms.u_contrast, develop.contrast);
      gl.uniform1f(uniforms.u_contrastFactor, contrastFactor);
      gl.uniform1f(uniforms.u_highlights, develop.highlights / 100);
      gl.uniform1f(uniforms.u_shadows, develop.shadows / 100);
      gl.uniform1f(uniforms.u_whites, (develop.whites ?? 0) / 100);
      gl.uniform1f(uniforms.u_blacks, (develop.blacks ?? 0) / 100);
      gl.uniform3f(
        uniforms.u_wb,
        1 + temp * 0.22 + tint * 0.08,
        1 + temp * 0.03 - tint * 0.16,
        1 - temp * 0.24 + tint * 0.08
      );
      gl.uniform1f(uniforms.u_vibrance, (develop.vibrance ?? 0) / 100);
      gl.uniform1f(uniforms.u_saturation, develop.saturation);
      gl.uniform1f(uniforms.u_satMult, 1 + develop.saturation / 100);
    }

    // Curves 1D LUT textures (units 1 & 2)
    const useLuma = Boolean(curves?.luma && !isIdentityCurve(curves.luma));
    const useRgb = Boolean(curves && !isIdentityCurve(curves.rgb));
    const useR = Boolean(curves && !isIdentityCurve(curves.r));
    const useG = Boolean(curves && !isIdentityCurve(curves.g));
    const useB = Boolean(curves && !isIdentityCurve(curves.b));

    gl.uniform1i(uniforms.u_hasCurveLuma, useLuma ? 1 : 0);
    gl.uniform1i(uniforms.u_hasCurveRgb, useRgb ? 1 : 0);
    gl.uniform1i(uniforms.u_hasCurveR, useR ? 1 : 0);
    gl.uniform1i(uniforms.u_hasCurveG, useG ? 1 : 0);
    gl.uniform1i(uniforms.u_hasCurveB, useB ? 1 : 0);

    if (curves && (useRgb || useR || useG || useB)) {
      const curveKey = JSON.stringify([
        useRgb ? curves.rgb : null,
        useR ? curves.r : null,
        useG ? curves.g : null,
        useB ? curves.b : null,
      ]);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, curveTex);
      if (curveKey !== state.lastCurveKey) {
        const rgbLut = useRgb ? getCachedCurveLut(curves.rgb) : null;
        const rLut = useR ? getCachedCurveLut(curves.r) : null;
        const gLut = useG ? getCachedCurveLut(curves.g) : null;
        const bLut = useB ? getCachedCurveLut(curves.b) : null;
        const cd = state.curveData;
        for (let i = 0; i < 256; i++) {
          const o = i * 4;
          cd[o] = rgbLut ? rgbLut[i] : i;
          cd[o + 1] = rLut ? rLut[i] : i;
          cd[o + 2] = gLut ? gLut[i] : i;
          cd[o + 3] = bLut ? bLut[i] : i;
        }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, cd);
        state.lastCurveKey = curveKey;
      }
      gl.uniform1i(uniforms.u_curveTex, 1);
    }

    if (curves && useLuma) {
      const lumaKey = JSON.stringify(curves.luma);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, lumaCurveTex);
      if (lumaKey !== state.lastLumaKey) {
        const lumaLut = getCachedCurveLut(curves.luma);
        const ld = state.lumaData;
        for (let i = 0; i < 256; i++) {
          const o = i * 4;
          const v = lumaLut[i];
          ld[o] = v;
          ld[o + 1] = v;
          ld[o + 2] = v;
          ld[o + 3] = 255;
        }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, ld);
        state.lastLumaKey = lumaKey;
      }
      gl.uniform1i(uniforms.u_lumaCurveTex, 2);
    }

    // 3-Way Color Wheels uniforms
    gl.uniform1i(uniforms.u_hasWheels, colorWheels ? 1 : 0);
    if (colorWheels) {
      const chromaStrength = 0.28;
      const [shR, shG, shB] = wheelValueToChromaOffset(colorWheels.shadows);
      const [midR, midG, midB] = wheelValueToChromaOffset(colorWheels.midtones);
      const [hiR, hiG, hiB] = wheelValueToChromaOffset(colorWheels.highlights);
      const shLum = (colorWheels.shadows.luminance / 100) * 0.28;
      const midLum = (colorWheels.midtones.luminance / 100) * 0.26;
      const hiLum = (colorWheels.highlights.luminance / 100) * 0.30;

      const hasSh = Math.abs(shR) + Math.abs(shG) + Math.abs(shB) + Math.abs(shLum) > 0.0005;
      const hasMid = Math.abs(midR) + Math.abs(midG) + Math.abs(midB) + Math.abs(midLum) > 0.0005;
      const hasHi = Math.abs(hiR) + Math.abs(hiG) + Math.abs(hiB) + Math.abs(hiLum) > 0.0005;

      gl.uniform1i(uniforms.u_hasSh, hasSh ? 1 : 0);
      gl.uniform1i(uniforms.u_hasMid, hasMid ? 1 : 0);
      gl.uniform1i(uniforms.u_hasHi, hasHi ? 1 : 0);
      gl.uniform3f(
        uniforms.u_shDelta,
        shR * chromaStrength + shLum,
        shG * chromaStrength + shLum,
        shB * chromaStrength + shLum
      );
      gl.uniform3f(
        uniforms.u_midDelta,
        midR * chromaStrength + midLum,
        midG * chromaStrength + midLum,
        midB * chromaStrength + midLum
      );
      gl.uniform3f(
        uniforms.u_hiDelta,
        hiR * chromaStrength + hiLum,
        hiG * chromaStrength + hiLum,
        hiB * chromaStrength + hiLum
      );
    }

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    return canvas;
  } catch (err) {
    console.warn("[Rivas WebGL2] Fallback to Canvas 2D:", err);
    return null;
  }
}

export function isWebGL2Available(): boolean {
  return Boolean(getWebGLState());
}

/** Releases WebGL2 textures, program, VAO, context, and cached LUTs on unmount. */
export function disposeWebGLColorPipeline(): void {
  webglCurveLutCache.clear();
  if (!cachedState) {
    cachedState = undefined;
    return;
  }
  const { gl, program, vao, imageTex, curveTex, lumaCurveTex, canvas, lost } =
    cachedState;
  cachedState = undefined;
  if (!lost) {
    try {
      gl.deleteTexture(imageTex);
      gl.deleteTexture(curveTex);
      gl.deleteTexture(lumaCurveTex);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      // Ignore context teardown errors during unmount
    }
  }
  canvas.width = 0;
  canvas.height = 0;
}
