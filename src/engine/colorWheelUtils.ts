import { ColorWheelValue } from "@/types/editor";
import { clamp } from "@/lib/utils";

/**
 * Converts a wheel coordinate (x, y) in [-1, 1] (screen-oriented where +X is right / 0° Red,
 * -Y is up / 90° Yellow-Green, counter-clockwise like a standard vectorscope) to HSL hue degrees.
 */
export function wheelCoordsToHueDeg(x: number, y: number): number {
  const rad = Math.atan2(-y, x);
  return ((rad * 180) / Math.PI + 360) % 360;
}

/**
 * Converts hue degrees (0..360) to normalized RGB [0..1] at full saturation & mid value.
 */
export function hueDegToUnitRgb(hueDeg: number): [number, number, number] {
  const h = (((hueDeg % 360) + 360) % 360) / 60;
  const c = 1;
  const x = c * (1 - Math.abs((h % 2) - 1));
  if (h < 1) return [c, x, 0];
  if (h < 2) return [x, c, 0];
  if (h < 3) return [0, c, x];
  if (h < 4) return [0, x, c];
  if (h < 5) return [x, 0, c];
  return [c, 0, x];
}

/**
 * Computes a luminance-neutral RGB chromatic offset vector from a color wheel puck.
 * Guarantees that pushing hue toward e.g. blue or champagne shifts tint cleanly without
 * blowing out overall exposure.
 */
export function wheelValueToChromaOffset(wheel: ColorWheelValue): [number, number, number] {
  const mag = clamp(Math.hypot(wheel.x, wheel.y), 0, 1);
  if (mag < 0.002) return [0, 0, 0];
  const hue = wheelCoordsToHueDeg(wheel.x, wheel.y);
  const [ur, ug, ub] = hueDegToUnitRgb(hue);
  // Subtract Rec.709 luminance mean so chroma shift stays perceptually balanced
  const lumaMean = 0.2126 * ur + 0.7152 * ug + 0.0722 * ub;
  // Soft cubic-ish response for silky precision near the center
  const response = Math.pow(mag, 1.25);
  return [
    (ur - lumaMean) * response,
    (ug - lumaMean) * response,
    (ub - lumaMean) * response,
  ];
}
