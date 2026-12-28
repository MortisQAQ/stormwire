import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  HemisphereLight,
  InstancedMesh,
  LatheGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OrthographicCamera,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  WebGLRenderer,
} from 'three'
import type { Pose } from './line.ts'

// A diving bell is one unit across. Merge castings once, instance the seven
// neighbours and drive their sealed ports independently from the power bus.
function divingBell(simple: boolean) {
  function batch(lit = false, backlit = false, alpha = false) {
    const vertices: number[] = [],
      normals: number[] = [],
      colors: number[] = []
    const rgb = new Color()
    return {
      push(
        x: number,
        y: number,
        z: number,
        nx: number,
        ny: number,
        nz: number,
        r: number,
        g: number,
        b: number,
        a = 1,
      ) {
        vertices.push(x, y, z)
        normals.push(nx, ny, nz)
        if (alpha) colors.push(r, g, b, a)
        else colors.push(r, g, b)
      },
      add(g: BufferGeometry, color: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
        g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
        const { position: v, normal: n } = g.attributes
        rgb.set(color)
        for (let i = 0; i < (g.index?.count ?? v.count); i++) {
          const k = g.index ? g.index.getX(i) : i
          const a = v.getX(k),
            b = v.getY(k),
            c = v.getZ(k)
          const nx = n.getX(k),
            ny = n.getY(k),
            nz = n.getZ(k)
          vertices.push(a, b, c)
          normals.push(nx, ny, nz)
          let tint = 0.95 + 0.045 * Math.sin(a * 310 + b * 95 + c * 280)
          if (lit && !backlit)
            tint *= 0.91 + 0.14 * Math.max(0, ny) + 0.08 * Math.max(0, -0.5 * nx + 0.85 * ny)
          // Forced WebGL over software rasterizers uses vertex lighting.
          if (simple && lit) {
            tint *= backlit
              ? 0.48 + 0.32 * Math.max(0, ny) + 0.24 * Math.max(0, Math.abs(nx))
              : 0.18 +
                0.42 * Math.max(0, ny) +
                0.44 * Math.max(0, -0.6 * nx + 0.9 * ny - 0.45 * nz) +
                0.26 * Math.max(0, nx) +
                0.12 * Math.max(0, nz)
          }
          const edge = backlit ? 1 - Math.max(0, nz) : 0
          const wrap = edge * edge * (0.65 + 0.35 * Math.max(0, ny))
          if (alpha) colors.push(rgb.r * tint, rgb.g * tint, rgb.b * tint, 1)
          else
            colors.push(
              rgb.r * tint + wrap * 0.034,
              rgb.g * tint + wrap * 0.017,
              rgb.b * tint + wrap * 0.005,
            )
        }
        g.dispose()
      },
      geometry() {
        const g = new BufferGeometry()
        g.setAttribute('position', new Float32BufferAttribute(vertices, 3))
        g.setAttribute('normal', new Float32BufferAttribute(normals, 3))
        g.setAttribute('color', new Float32BufferAttribute(colors, alpha ? 4 : 3))
        return g
      },
    }
  }
  const shell = batch(true),
    glass = batch()
  const iron = '#243943',
    brass = '#bf8254',
    rim = '#879796',
    enamel = '#b05a26',
    black = '#101717'
  const round = (r: number, h: number, y: number, color: string, z = 0, x = 0, port = false, n = 20) =>
    shell.add(new CylinderGeometry(r, r, h, n), color, x, y, z, port ? Math.PI / 2 : 0)
  const ring = (r: number, t: number, y: number, color: string, z = 0, x = 0, along = false) =>
    shell.add(new TorusGeometry(r, t, 5, 22), color, x, y, z, along ? Math.PI / 2 : 0)
  const box = (
    w: number,
    h: number,
    d: number,
    color: string,
    x: number,
    y: number,
    z: number,
    roll = 0,
  ) => shell.add(new BoxGeometry(w, h, d), color, x, y, z, 0, 0, roll)
  shell.add(
    new LatheGeometry(
      [
        [0.02, -0.51],
        [0.2, -0.51],
        [0.313, -0.44],
        [0.37, -0.32],
        [0.379, -0.2],
        [0.38, 0.211],
        [0.359, 0.312],
        [0.31, 0.395],
        [0.2, 0.476],
        [0.11, 0.493],
        [0.028, 0.5],
      ].map(([r, y]) => new Vector2(r, y)),
      24,
    ),
    enamel,
    0,
    0,
    0,
  )
  for (const sign of [-1, 1]) {
    round(0.395, 0.061, 0.27 * sign, iron)
    ring(0.39, 0.013, 0.275 * sign, rim, 0, 0, true)
    round(0.349, 0.028, 0.37 * sign, brass)
    round(0.31, 0.034, 0.42 * sign, iron)
    round(0.2, 0.032, 0.48 * sign, rim)
    // Curved cast-iron and brass exoskeleton ribs hug the pressure hull.
    const sideArc = Math.PI * 0.68,
      frontArc = Math.PI * 0.62
    shell.add(
      new TorusGeometry(0.412, 0.025, 6, 14, sideArc).rotateZ((sign < 0 ? Math.PI : 0) - sideArc / 2),
      iron,
      0,
      0,
      0,
    )
    shell.add(
      new TorusGeometry(0.418, 0.015, 6, 14, frontArc).rotateZ((sign < 0 ? Math.PI : 0) - frontArc / 2),
      brass,
      0,
      0,
      0,
      0,
      -sign * 0.54,
      0,
    )
    ring(0.344, 0.011, 0.384 * sign, rim, 0, 0, true)
    for (const h of [-0.23, 0.23]) box(0.13, 0.058, 0.116, rim, 0.392 * sign, h, 0.035)
    round(0.032, 0.47, -0.022, iron, 0.27, 0.295 * sign, false, 8)
    // The bottles, regulator and handles give a distinct silhouette in fog.
    round(0.068, 0.43, -0.056, sign < 0 ? '#a43820' : iron, -0.061, sign * 0.445, false, 10)
    for (let j = 0; j < 3; j++)
      round(0.073, 0.025, j * 0.168 - 0.22, rim, -0.061, sign * 0.445, false, 10)
    box(0.046, 0.24, 0.043, iron, sign * 0.218, 0.419, 0, sign * 0.64)
    box(0.04, 0.15, 0.047, iron, sign * 0.2, -0.539, 0.01, -sign * 0.35)
  }
  // Recessed hollow porthole: cast-iron flange, stepped brass sleeve, steel bezel and dark bore.
  const sleeve = (pts: [number, number][], color: string, n = 28) =>
    shell.add(
      new LatheGeometry(
        pts.map(([r, z]) => new Vector2(r, z)),
        n,
      ),
      color,
      0,
      0,
      0,
      Math.PI / 2,
    )
  sleeve(
    [
      [0.274, 0.312],
      [0.274, 0.408],
      [0.263, 0.421],
      [0.244, 0.421],
    ],
    iron,
  )
  sleeve(
    [
      [0.247, 0.366],
      [0.247, 0.446],
      [0.235, 0.458],
      [0.211, 0.458],
    ],
    brass,
  )
  sleeve(
    [
      [0.206, 0.464],
      [0.195, 0.475],
      [0.187, 0.469],
      [0.187, 0.354],
    ],
    black,
  )
  ring(0.22, 0.019, 0, rim, 0.459)
  // Upper glare brow catches the cold shaft rim light above the glass.
  shell.add(
    new TorusGeometry(0.238, 0.012, 5, 14, Math.PI * 0.62).rotateZ(Math.PI * 0.19),
    iron,
    0,
    0,
    0.464,
  )
  box(0.032, 0.072, 0.042, iron, -0.266, 0, 0.416)
  box(0.028, 0.056, 0.038, brass, 0.264, 0, 0.422)
  for (let i = 0; i < 12; i++) {
    const u = (i * Math.PI) / 6
    round(0.012, 0.02, 0.251 * Math.sin(u), i % 2 ? rim : iron, 0.452, 0.251 * Math.cos(u), true, 6)
  }
  // Curved cabin interior dome and outer thick glass pane share the same polar builder.
  const domeZ = (r: number, R: number, z0: number, b: number) =>
    z0 + b * Math.sqrt(Math.max(0, 1 - (r / R) * (r / R)))
  const polar = (
    target: ReturnType<typeof batch>,
    R: number,
    z0: number,
    bulge: number,
    r0: number,
    r1: number,
    a0: number,
    a1: number,
    segR: number,
    segA: number,
    shade: (out: Color, u: number, v: number, rf: number, af: number) => number,
  ) => {
    const c = new Color()
    const emit = (rf: number, af: number) => {
      const r = r0 + (r1 - r0) * rf,
        a = a0 + (a1 - a0) * af
      const x = r * Math.cos(a),
        y = r * Math.sin(a),
        z = domeZ(r, R, z0, bulge)
      const alpha = shade(c, x / R, y / R, rf, af)
      const nx = (x / R) * 0.28,
        ny = (y / R) * 0.28,
        nz = Math.sqrt(Math.max(0.01, 1 - nx * nx - ny * ny))
      target.push(x, y, z, nx, ny, nz, c.r, c.g, c.b, alpha)
    }
    for (let ri = 0; ri < segR; ri++) {
      const f0 = ri / segR,
        f1 = (ri + 1) / segR
      for (let ai = 0; ai < segA; ai++) {
        const g0 = ai / segA,
          g1 = (ai + 1) / segA
        if (r0 === 0 && ri === 0) {
          emit(0, g0)
          emit(f1, g0)
          emit(f1, g1)
        } else {
          emit(f0, g0)
          emit(f1, g0)
          emit(f1, g1)
          emit(f0, g0)
          emit(f1, g1)
          emit(f0, g1)
        }
      }
    }
  }
  const cEdge = new Color('#3d2314'),
    cMid = new Color('#f9b566'),
    cCore = new Color('#fff4dd')
  // Keep the cabin beyond the hull radius (.38), behind the operators.
  polar(glass, 0.191, 0.384, 0.007, 0, 0.191, 0, Math.PI * 2, 6, 24, (out, u, v) => {
    const r2 = u * u + v * v
    const d2 = (u - 0.05) * (u - 0.05) + (v + 0.18) * (v + 0.18)
    const core = Math.exp(-d2 * 1.65)
    const vig = Math.max(0.16, 1 - r2 * 0.78) * (1 - 0.18 * Math.max(0, v - 0.45))
    const desk = 0.09 * Math.max(0, -v - 0.52) * (1 - r2 * 0.45)
    const t = Math.max(0, Math.min(1, vig * (0.24 + 0.82 * core) + desk))
    if (t < 0.55) out.lerpColors(cEdge, cMid, t / 0.55)
    else out.lerpColors(cMid, cCore, (t - 0.55) / 0.45)
    return 1
  })
  // Thick curved pressure glass: clear core, bottle-teal Fresnel rim and sharp skylight glints.
  const pane = batch(false, false, true)
  const cDeep = new Color('#184a57'),
    cRim = new Color('#8fe5f4')
  polar(pane, 0.192, 0.47, 0.03, 0, 0.192, 0, Math.PI * 2, 6, 24, (out, u, v, rf) => {
    const edge = Math.pow(Math.max(0, (rf - 0.5) / 0.5), 2.15)
    const upLeft = Math.max(0, Math.min(1, (-u * 0.65 + v * 0.76) * 0.5 + 0.5))
    out.lerpColors(cDeep, cRim, 0.22 + 0.78 * upLeft)
    return edge * (0.26 + 0.22 * upLeft) + 0.04 * Math.max(0, v - 0.12) * (1 - edge)
  })
  const glint = (
    z0: number,
    r0: number,
    r1: number,
    a0: number,
    a1: number,
    segA: number,
    hex: string,
    peak: number,
    pa = 1,
    pr = 1,
  ) => {
    const col = new Color(hex)
    polar(pane, 0.192, z0, 0.03, r0, r1, a0, a1, 2, segA, (out, _u, _v, rf, af) => {
      out.copy(col)
      return peak * Math.pow(Math.sin(af * Math.PI), pa) * Math.pow(Math.sin(rf * Math.PI), pr)
    })
  }
  glint(0.4718, 0.102, 0.162, 1.7, 2.74, 12, '#e4faff', 0.62, 0.75, 0.85)
  glint(0.4725, 0.118, 0.146, 2.06, 2.38, 6, '#f5feff', 0.76)
  glint(0.4716, 0.146, 0.174, -0.95, -0.2, 8, '#98d8e4', 0.28)
  // Backlit 1960s telegraph operator split into torso and articulated head behind the glass.
  const body = batch(true, true),
    head = batch(true, true)
  const coat = '#131a1f',
    collar = '#222d34',
    skin = '#182126',
    hair = '#0e1418',
    cup = '#2f3f47',
    wire = '#4d5f66'
  body.add(new SphereGeometry(0.084, 12, 8).scale(1.14, 0.62, 0.28), coat, 0, 0.04, 0)
  body.add(new CylinderGeometry(0.07, 0.042, 0.046, 10).scale(1, 1, 0.34), coat, 0, -0.004, 0)
  for (const s of [-1, 1]) {
    body.add(new SphereGeometry(0.042, 10, 8).scale(1.04, 0.92, 0.52), coat, s * 0.08, 0.032, s * 0.003)
    body.add(
      new CylinderGeometry(0.018, 0.025, 0.068, 8).scale(1, 1, 0.58),
      coat,
      s * 0.05,
      0.058,
      s * 0.001,
      0,
      0,
      s * 1.04,
    )
    body.add(
      new CylinderGeometry(0.027, 0.023, 0.046, 8).scale(1, 1, 0.62),
      coat,
      s * 0.074,
      0.005,
      0.003,
      0,
      0,
      -s * 0.4,
    )
  }
  body.add(
    new TorusGeometry(0.033, 0.0095, 6, 12, Math.PI * 1.45).rotateZ(Math.PI * 0.775),
    collar,
    0,
    0.074,
    -0.002,
    Math.PI / 2 + 0.22,
  )
  body.add(new CylinderGeometry(0.0185, 0.023, 0.044, 10).scale(1, 1, 0.86), skin, 0, 0.094, 0)
  head.add(new SphereGeometry(0.045, 12, 8).scale(0.9, 1.03, 0.74), skin, 0, 0.068, -0.002)
  head.add(new SphereGeometry(0.033, 10, 8).scale(0.84, 0.96, 0.74), skin, 0, 0.038, 0.006)
  head.add(new BoxGeometry(0.044, 0.014, 0.016), skin, 0, 0.071, 0.021)
  head.add(new CylinderGeometry(0.0045, 0.008, 0.023, 6), skin, 0, 0.054, 0.027, -0.3, 0, 0)
  head.add(
    new SphereGeometry(0.046, 12, 8).scale(0.94, 0.63, 0.78),
    hair,
    0.003,
    0.093,
    -0.004,
    0,
    0,
    -0.09,
  )
  head.add(new SphereGeometry(0.039, 10, 8).scale(0.88, 0.86, 0.66), hair, 0, 0.066, -0.014)
  for (const s of [-1, 1]) {
    head.add(
      new CylinderGeometry(0.02, 0.02, 0.013, 10).scale(1.15, 1, 0.92),
      hair,
      s * 0.043,
      0.06,
      -0.002,
      0,
      0,
      Math.PI / 2,
    )
    head.add(new SphereGeometry(0.0195, 10, 8).scale(0.56, 1.16, 0.9), cup, s * 0.051, 0.06, -0.002)
    head.add(new BoxGeometry(0.006, 0.024, 0.007), wire, s * 0.049, 0.081, -0.002, 0, 0, s * 0.16)
  }
  head.add(
    new TorusGeometry(0.053, 0.0062, 6, 16, Math.PI * 0.92).rotateZ(Math.PI * 0.04),
    cup,
    0,
    0.077,
    -0.004,
  )
  head.add(
    new TorusGeometry(0.052, 0.0036, 5, 14, Math.PI * 0.88).rotateZ(Math.PI * 0.06),
    wire,
    0,
    0.077,
    -0.012,
  )
  head.add(new CylinderGeometry(0.0028, 0.0024, 0.046, 5), wire, -0.03, 0.042, 0.017, -0.61, 0, 1.02)
  head.add(new SphereGeometry(0.005, 6, 5), cup, -0.014, 0.032, 0.03)
  // Desk and two forearms are seen in profile through the port.
  box(0.286, 0.038, 0.023, black, 0, -0.125, 0.461)
  box(0.206, 0.041, 0.02, black, 0, -0.151, 0.46)
  box(0.114, 0.021, 0.02, black, 0, -0.176, 0.46)
  for (const side of [-1, 1]) {
    body.add(
      new SphereGeometry(0.026, 10, 6).scale(1.63, 0.61, 0.49),
      coat,
      side * 0.095,
      0.055,
      0.004,
      0,
      0,
      -side * 0.38,
    )
    body.add(new SphereGeometry(0.013, 8, 6).scale(1.2, 0.84, 0.8), skin, side * 0.137, 0.046, 0.013)
    box(0.049, 0.044, 0.018, iron, side * 0.125, -0.097, 0.46, side * 0.21)
  }
  round(0.113, 0.104, 0.54, iron)
  round(0.111, 0.028, 0.579, brass)
  round(0.066, 0.083, 0.624, black)
  ring(0.051, 0.017, 0.69, rim)
  round(0.18, 0.103, -0.537, iron)
  round(0.226, 0.025, -0.594, brass)
  round(0.208, 0.04, -0.622, black)
  glass.add(new CylinderGeometry(0.118, 0.097, 0.036, 16), '#ffd084', 0, -0.65, 0)
  box(0.104, 0.115, 0.078, iron, 0.258, 0.42, 0.076)
  ring(0.048, 0.009, 0.472, brass, 0.076, 0.258, true)
  glass.add(new SphereGeometry(0.05, 10, 6), '#e4fcff', 0.258, 0.482, 0.076)
  return {
    shell: shell.geometry(),
    cabin: glass.geometry(),
    body: body.geometry(),
    head: head.geometry(),
    pane: pane.geometry(),
  }
}

const maxBells = 7
export function createBells(canvas: HTMLCanvasElement, atlas = false, simple = false) {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: !simple,
    powerPreference: 'low-power',
    preserveDrawingBuffer: atlas,
  })
  renderer.setClearColor(0, 0)
  const stage = new Scene()
  stage.fog = new Fog('#155260', 966, 2020)
  const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 2800)
  camera.position.z = 1100
  const light = (color: string, intensity: number, x: number, y: number, z: number) => {
    const lamp = new DirectionalLight(color, intensity)
    lamp.position.set(x, y, z)
    stage.add(lamp)
  }
  stage.add(new HemisphereLight(0xb2eaff, 0x14232c, 1.15))
  light('#ccfaff', 4.65, -0.7, 1.2, -0.73)
  light('#ffa55f', 1.51, 1, 0.14, 0.2)
  light('#65b5d4', 0.64, -0.3, 1, 1)
  const parts = divingBell(simple)
  const cast = () =>
    simple
      ? new MeshBasicMaterial({ vertexColors: true })
      : new MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.44,
          metalness: 0.38,
        })
  const cloth = () =>
    simple
      ? new MeshBasicMaterial({ vertexColors: true })
      : new MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.76,
          metalness: 0.14,
        })
  const shell = new InstancedMesh(parts.shell, cast(), maxBells)
  const cabin = new InstancedMesh(parts.cabin, new MeshBasicMaterial({ vertexColors: true }), maxBells)
  const body = new InstancedMesh(parts.body, cloth(), maxBells)
  const head = new InstancedMesh(parts.head, cloth(), maxBells)
  const pane = new InstancedMesh(
    parts.pane,
    new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
    maxBells,
  )
  pane.renderOrder = 1
  const meshes = [shell, cabin, body, head, pane]
  for (const el of meshes) {
    el.frustumCulled = false
    stage.add(el)
  }
  // Deterministic per-slot seated postures and restrained keying motion (no extra clock).
  const crew = [
    { x: -0.044, y: 0.006, tilt: 0.13, turn: 0.89, scale: 1.08 },
    { x: 0.034, y: -0.009, tilt: 0.22, turn: -0.94, scale: 0.98 },
    { x: -0.033, y: 0.005, tilt: 0.23, turn: 0.82, scale: 1.05 },
    { x: 0.018, y: 0.004, tilt: 0.12, turn: -0.53, scale: 1.12 },
    { x: -0.024, y: -0.003, tilt: 0.14, turn: 0.75, scale: 1.03 },
    { x: 0.044, y: -0.006, tilt: 0.26, turn: -0.99, scale: 1.09 },
    { x: 0.039, y: 0.006, tilt: 0.19, turn: -0.81, scale: 1.04 },
  ]
  const hullTint = ['#ffffff', '#9ec4dc', '#ffffff', '#c8d6be', '#9ec4dc', '#ffffff', '#ffffff'] as const
  const proxy = new Object3D(),
    torso = new Object3D(),
    chest = new Object3D(),
    noggin = new Object3D(),
    color = new Color()
  torso.rotation.order = 'YXZ'
  noggin.rotation.order = 'YXZ'
  proxy.add(torso)
  torso.add(chest, noggin)
  return {
    resize(width: number, height: number, dpr: number) {
      renderer.setPixelRatio(dpr)
      renderer.setSize(width, height, false)
      camera.left = 0
      camera.right = width
      camera.top = 0
      camera.bottom = -height
      camera.updateProjectionMatrix()
    },
    draw(poses: Pose[]) {
      let i = 0
      for (const p of poses) {
        if (!p.visible || i >= maxBells) continue
        const power = p.dropped < 0
        const tap = power && Number.isFinite(p.pulse) ? Math.max(0, Math.min(1, p.pulse)) : 0
        const slot = ((p.slot % crew.length) + crew.length) % crew.length
        const operator = crew[slot]
        const alert = power && p.warning ? 1 : 0
        const z = (p.depth - 1) * 965
        proxy.position.set(p.x, -p.y, z)
        proxy.rotation.set(-0.105 + p.slot * 0.019, p.yaw, p.roll, 'ZXY')
        proxy.scale.setScalar(p.size)
        const direction = Math.sign(operator.turn)
        torso.position.set(operator.x, -0.149 + operator.y - 0.005 * tap, 0.427)
        torso.rotation.set(
          0.018 + 0.025 * alert + 0.027 * tap,
          direction * 0.06,
          -direction * (operator.tilt + 0.035 * tap),
        )
        chest.scale.set(0.9, 1, 1)
        noggin.position.set(direction * 0.012, 0.095, 0.002)
        noggin.rotation.set(
          0.1 + 0.08 * tap,
          operator.turn,
          -direction * (operator.tilt + 0.08 * alert + 0.11 * tap),
        )
        noggin.scale.setScalar(operator.scale)
        proxy.updateMatrixWorld(true)
        shell.setMatrixAt(i, proxy.matrixWorld)
        cabin.setMatrixAt(i, proxy.matrixWorld)
        pane.setMatrixAt(i, proxy.matrixWorld)
        body.setMatrixAt(i, chest.matrixWorld)
        head.setMatrixAt(i, noggin.matrixWorld)
        shell.setColorAt(i, color.set(hullTint[slot]).multiplyScalar(power ? 1 : 0.31))
        cabin.setColorAt(
          i,
          color
            .set(!power ? '#05151d' : p.warning ? '#ff2a0e' : '#ffc274')
            .multiplyScalar(power ? (p.warning ? 1.38 + 0.44 * tap : 1.43 + 0.31 * tap) : 1),
        )
        color
          .set(!power ? '#1a2d36' : p.warning ? '#ff967a' : '#ffddb8')
          .multiplyScalar(power ? 1 + 0.18 * tap : 0.42)
        body.setColorAt(i, color)
        head.setColorAt(i, color)
        pane.setColorAt(
          i,
          color
            .set(!power ? '#4b7888' : p.warning ? '#ffd8cc' : '#e6f8ff')
            .multiplyScalar(power ? 1 + 0.1 * tap : 0.58),
        )
        i++
      }
      for (const el of meshes) {
        el.count = i
        el.instanceMatrix.needsUpdate = true
        if (el.instanceColor) el.instanceColor.needsUpdate = true
      }
      renderer.render(stage, camera)
    },
    dispose() {
      for (const el of meshes) {
        el.geometry.dispose()
        el.material.dispose()
        el.dispose()
      }
      renderer.dispose()
    },
  }
}
