import plan from './plan.json'

export const clamp = (x: number) => Math.min(1, Math.max(0, x))

/** One fixed lens shared by the paper, the 3D set and its moving parts.
 * All inputs are dimensions. No pointer, match phase or elapsed time. */
export function framing(w: number, h: number) {
  const narrow = w / h < 1.025 || (w < 705 && h > 485)
  const short = clamp((720 - h) / 340)
  const scale = narrow
    ? Math.max(0.45, Math.min((w - 34) / 404, (h - 95) / 414, 1.46))
    : Math.min(h / (920 - 201 * short), w / 1100)
  const front = narrow ? (scale * 404) / 880 : scale
  const center = narrow
    ? Math.min(h - 20 - 207 * scale, Math.max(68 + 207 * scale, h * 0.574))
    : h * 0.5 + (plan.screen.cy + 7) * scale
  const first = center - (narrow ? 207 : 181) * scale
  const origin = narrow
    ? center + 207 * scale - (plan.screen.cy + 181) * front
    : center - plan.screen.cy * scale
  const gap = first - front * 72
  const top = narrow ? 0 : Math.max(0, origin - 530 * front)
  const width = Math.min(w, Math.ceil(front * (narrow ? 2120 : 1580)))
  const height = Math.max(60, Math.ceil(gap - top + 39 * front))
  return { narrow, scale, front, origin, center, first, width, height, top }
}

/** The horizontal guide runs outside the print. Keep its end stops
 * inside the spool flanges. The portrait roll is a little narrower. */
export function carriageX(column: number, width: number) {
  const origin = width === 37 ? -391 : -362
  const pitch = width === 37 ? 20.4 : 34
  return Math.min(382, Math.max(-382, origin + column * pitch))
}
