import plan from './plan.json'

export const clamp = (x: number) => Math.min(1, Math.max(0, x))

/**
 * Measured on watch-source.png, in source pixels. A single optical transform
 * keeps the glass, typebars, key travel and ink registered at any zoom. A
 * taller display can crop the desk, but never the paper or its margins.
 */
export function watchFrame(w: number, h: number) {
  const width = Math.min(w * 2.68, h * 2.72, Math.max(w * 1.12, h * 1.94, 1280))
  const scale = width / 1672
  const height = scale * 941
  // Feed more stock out of the same platen. In shallow windows frame the
  // desk a little lower so that the top edge stays below the controls.
  const top = Math.max((h - height) * (height > h ? 0.408 : 0.42), Math.max(50, h * 0.055) - 86 * scale)
  const left = (w - width) / 2
  const rect = (x: number, y: number, dx: number, dy: number) => ({
    x: left + x * scale,
    y: top + y * scale,
    width: dx * scale,
    height: dy * scale,
  })
  return {
    desk: rect(0, 0, 1672, 941),
    sheet: rect(519, 76, 629, 400),
    paper: rect(559, 104, 550, 366),
    glass: rect(230, 0, 1280, 393),
    zoom: scale,
  }
}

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
