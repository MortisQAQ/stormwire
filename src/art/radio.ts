import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  enamel,
  painted,
  label,
  dialFace,
  freqFace,
  halo,
  knobFace,
  scaleTicks,
  screwStamp,
  warningTape,
  keySheet,
} from './surfaces.ts'
import type { Cabinet } from './view.ts'

const d2r = Math.PI / 180,
  cameraZ = 1140
const vec = (x: number, y: number, z: number) => new T.Vector3(x, -y, z)
type Material = T.Material
const unlit = (color: string, map?: T.Texture, alpha = false) =>
  new T.MeshBasicMaterial({
    color,
    map: map ?? null,
    transparent: alpha,
    depthWrite: !alpha,
    alphaTest: alpha ? 0.02 : 0,
  })
const tone = (color: string, shine: number, map?: T.Texture) =>
  new T.MeshPhongMaterial({
    color,
    map: map ?? null,
    specular: new T.Color(shine, shine, shine),
    shininess: 28,
  })

/** Design units use a 1600 × 900 reference viewport. The physical screen glass
 * lies on z=0. Its projected rectangle is also used by the native text layer.
 */
export function createRadio(canvas: HTMLCanvasElement, baking = false): Cabinet {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: baking,
  })
  renderer.setClearColor(0, 0)
  const camera = new T.PerspectiveCamera(43, 16 / 9, 5, 4800)
  const stage = new T.Scene()
  const fixed = new T.Group()
  stage.add(fixed)
  const metal = enamel()
  const iron = tone('#455a5c', 0.13, metal),
    paint = tone('#516a69', 0.12, metal),
    rubber = tone('#10161a', 0.025)
  const dark = tone('#1e2a31', 0.07, metal),
    edge = tone('#87908a', 0.22, metal),
    wood = tone('#533224', 0.065, metal)
  const black = unlit('#05080a'),
    bronze = tone('#ab7140', 0.21, metal),
    chrome = tone('#999d95', 0.42, metal)
  const knob = tone('#252829', 0.1),
    accent = tone('#c04b1b', 0.14, metal),
    ember = unlit('#ffaf52'),
    lamp = unlit('#ffffc4')
  const sticker = unlit('#efd591', warningTape())
  const tick = unlit('#ddd6b4', scaleTicks(), true),
    capMap = unlit('#ffffff', knobFace(), true)
  const screw = unlit('#c0c4c8', screwStamp(), true)
  const haloMap = halo()

  function shape<G extends T.BufferGeometry>(
    geom: G,
    mat: Material,
    x: number,
    y: number,
    z: number,
    into: T.Object3D = fixed,
  ) {
    const m = new T.Mesh(geom, mat)
    m.position.set(x, -y, z)
    into.add(m)
    return m
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: Material,
    r = 0,
    parent: T.Object3D = fixed,
  ) {
    const geo = r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d)
    return shape(geo, mat, x, y, z, parent)
  }
  function face(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    mat: Material,
    parent: T.Object3D = fixed,
  ) {
    return shape(new T.PlaneGeometry(w, h), mat, x, y, z, parent)
  }
  function disc(
    x: number,
    y: number,
    z: number,
    r: number,
    d: number,
    mat: Material,
    parent: T.Object3D = fixed,
    n = 40,
  ) {
    const m = shape(new T.CylinderGeometry(r, r, d, n), mat, x, y, z, parent)
    m.rotation.x = Math.PI / 2
    return m
  }
  function tube(
    points: number[][],
    r: number,
    mat: Material,
    n = 32,
    parent: T.Object3D = fixed,
    sides = 8,
  ) {
    const path = new T.CatmullRomCurve3(points.map(([x, y, z]) => vec(x, y, z)))
    return shape(new T.TubeGeometry(path, n, r, sides), mat, 0, 0, 0, parent)
  }
  function glow(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    color: string,
    opacity: number,
    parent: T.Object3D = fixed,
  ) {
    const material = new T.MeshBasicMaterial({
      map: haloMap,
      color,
      blending: T.AdditiveBlending,
      transparent: true,
      opacity,
      depthWrite: false,
    })
    return face(x, y, z, w, h, material, parent)
  }
  function text(
    v: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    color = '#cfd1b8',
    parent: T.Object3D = fixed,
  ) {
    const map = painted(Math.ceil(w * 4), Math.ceil(h * 4), (c) =>
      label(c, w * 2, h * 2, v, h * 3.3, color),
    )
    return face(x, y, z, w, h, unlit('#ffffff', map, true), parent)
  }
  function screwAt(x: number, y: number, z: number, r = 6) {
    disc(x, y, z, r + 1.7, 2, black, fixed, 12)
    face(x, y, z + 1.3, r * 2, r * 2, screw).rotation.z = 1.8 * Math.sin(x + y)
  }
  function corners(x: number, y: number, z: number, w: number, h: number, r = 6) {
    for (const j of [-1, 1]) for (const k of [-1, 1]) screwAt(x + (j * w) / 2, y + (k * h) / 2, z, r)
  }
  function rotary(x: number, y: number, z: number, r: number, a: number) {
    face(x, y, z + 1, r * 3, r * 3, tick)
    disc(x, y + 3, z + 2, r * 1.12, 5, black)
    disc(x, y, z + 5, r * 1.04, 7, edge)
    disc(x, y, z + 16, r, 21, knob)
    face(x, y, z + 27, r * 2.04, r * 2.04, capMap).rotation.z = a
  }

  stage.add(new T.HemisphereLight(0xb6e3ff, 0xb67c5d, 1.22))
  const skylight = new T.DirectionalLight(0xbde8ff, 1.65)
  skylight.position.set(-250, 620, -350)
  stage.add(skylight)
  const bounce = new T.DirectionalLight(0xffbf88, 0.46)
  bounce.position.set(440, 360, 530)
  stage.add(bounce)
  function bulb(x: number, y: number, z: number, color: number, power: number, distance: number) {
    const l = new T.PointLight(color, power, distance, 2)
    l.position.set(x, -y, z)
    stage.add(l)
    return l
  }
  bulb(-785, 10, 238, 0xff8644, 116000, 670)
  bulb(770, -88, 185, 0xff9944, 91000, 565)
  const crtLamp = bulb(0, 243, 152, 0x64f5e0, 24800, 477)

  // Windscreen ribs, riveted crash rail and overhead cable harness.
  box(0, 330, -360, 3300, 810, 65, dark, 15)
  box(0, 6, -312, 2900, 110, 115, iron, 16)
  box(0, -43, -286, 2900, 19, 80, rubber, 7)
  box(0, -53, -311, 2900, 9, 52, edge, 3)
  box(0, 407, 3, 3500, 126, 1420, wood, 8)
  box(0, -682, -330, 3300, 194, 180, dark, 28)
  box(0, -609, -235, 3400, 34, 50, iron, 9)
  for (const side of [-1, 1]) {
    box(1395 * side, -256, -260, 808, 870, 175, dark, 18)
    box(945 * side, -310, -242, 135, 1040, 176, iron, 15).rotation.z = -side * 0.135
    box(888 * side, -288, -221, 30, 975, 178, rubber, 11).rotation.z = -side * 0.135
    box(979 * side, -306, -151, 46, 963, 32, edge, 7).rotation.z = -side * 0.135
    for (let i = 0; i < 7; i++) screwAt(side * (902 + i * 14), -586 + i * 105, -131, 10)
    for (let i = 0; i < 4; i++) {
      tube(
        [
          [1060 * side, -595, -161],
          [938 * side, -392, -165],
          [904 * side, -255, -133],
          [907 * side, -100, -110],
          [983 * side, 156, -87],
        ],
        8 + i,
        i === 2 ? bronze : rubber,
      )
    }
    box(926 * side, -213, -116, 107, 38, 36, iron, 6)
    box(911 * side, -209, -95, 46, 9, 8, edge, 2)
  }
  for (let i = 0; i < 4; i++) {
    const z = -268 + i * 11
    tube(
      [
        [-890, -592, z],
        [-734, -544 + i * 4, z],
        [-581, -530 + i * 6, z],
        [-362, -607, z],
        [-140, -630, z],
      ],
      6 + i,
      i === 1 ? iron : rubber,
    )
    tube(
      [
        [576, -610, z],
        [792, -490 + i * 8, z],
        [901, -290, z],
        [940, -169, z],
      ],
      8 + i,
      rubber,
    )
  }
  for (const side of [-1, 1]) {
    tube(
      [
        [470 * side, -70, -110],
        [480 * side, -114, -100],
        [661 * side, -121, -130],
        [721 * side, -119, -110],
        [750 * side, -36, -82],
      ],
      10,
      rubber,
    )
    box(615 * side, 120, -106, 370, 404, 142, rubber, 20)
    box(615 * side, 118, -41, 341, 388, 22, edge, 9)
    box(614 * side, 118, -29, 334, 377, 13, iron, 8)
    corners(614 * side, 118, -21, 302, 346, 7)
    box(785 * side, 95, -38, 64, 413, 118, dark, 18)
    for (let j = 0; j < 11; j++) {
      box(809 * side, 52 + j * 18, 15, 60, 14, 36, dark, 4)
    }
  }
  // Left station: backlit VU meter, sensitivity dial and mechanical push buttons.
  box(-620, 28, -14, 215, 122, 23, rubber, 10)
  box(-620, 27, -1, 198, 102, 5, black, 3)
  face(-620, 27, 3, 189, 91, unlit('#ffffff', dialFace()))
  const needle = new T.Group()
  stage.add(needle)
  needle.position.set(-620, -113, 3.8)
  needle.visible = !baking
  box(0, -82, 0, 2.6, 90, 1.2, unlit('#3b1d12'), 0, needle)
  box(-620, 88, 5, 219, 24, 14, knob, 5)
  text('RX   •   LEVEL', -620, 88, 13, 116, 13, '#ccb59a')
  glow(-619, 24, 12, 304, 167, '#ff7924', 0.19)
  rotary(-634, 185, -19, 54, -0.76)
  for (const [i, col] of ['#ff9650', '#78dac6', '#ffc571'].entries()) {
    const x = -683 + i * 50
    box(x, 285, -9, 36, 22, 13, black, 5)
    box(x, 285, 0, 30, 15, 6, unlit(col), 3)
    glow(x, 285, 5, 64, 58, col, 0.37)
  }
  // Right station: radio tuning readout, speaker and frequency selector.
  box(622, 10, -15, 227, 108, 23, dark, 13)
  box(622, 10, -1, 217, 97, 11, rubber, 7)
  face(622, 9, 5, 202, 78, unlit('#ffffff', freqFace()))
  glow(620, 12, 9, 282, 132, '#ff7712', 0.11)
  for (let k = 0; k < 8; k++) {
    const y = 86 + k * 10
    box(624, y + 1.2, -21, 195, 7, 3, edge, 1.4)
    box(624, y, -19, 196, 6, 3, black, 1.4)
  }
  rotary(574, 222, -18, 37, 0.48)
  rotary(684, 222, -18, 37, 2.1)
  text('TUNE', 574, 284, -18, 75, 14)
  text('VOL', 684, 284, -18, 75, 14)
  // Ribbed cable loops and power couplers framing the keyboard.
  for (const [x, z] of [
    [-600, 132],
    [618, 115],
  ]) {
    const points: number[][] = []
    const s = Math.sign(x)
    for (let j = 0; j < 301; j++) {
      const a = j / 300
      points.push([
        x + s * (235 * a - 78 * Math.sin(a * Math.PI) + Math.cos(a * 116) * 15),
        282 + 40 * Math.sin(Math.PI * a) + Math.sin(a * 116) * 13,
        z - 82 + 372 * a,
      ])
    }
    tube(points, 5, rubber, 326, fixed, 6)
    disc(x, 282, z - 117, 24, 62, bronze)
    disc(x, 282, z - 79, 16, 52, rubber)
  }

  // Central receiver. Layers recede toward a recessed glass tube at design y=72.
  box(0, 75, -102, 1050, 516, 118, dark, 38)
  box(0, 74, -49, 1017, 483, 47, edge, 21)
  box(0, 74, -35, 1013, 478, 43, paint, 23)
  box(0, 72, -17, 941, 412, 13, dark, 6)
  box(0, 72, -10, 928, 404, 12, edge, 6)
  box(0, 72, -4, 922, 398, 13, rubber, 6)
  box(0, 72, -2, 894, 376, 6, black, 3)
  // Crown, pressed bezel trim, clamps.
  box(0, -153, -17, 960, 9, 12, iron, 3)
  for (const side of [-1, 1]) {
    box(478 * side, 70, -11, 25, 338, 9, dark, 4)
    for (let n = 0; n < 8; n++) box(478 * side, -44 + 14 * n, -5, 17, 7, 3, black, 1)
    box(478 * side, 174, -4, 10, 74, 7, edge, 2)
    box(478 * side, 175, 0, 5, 66, 4, dark, 2)
    for (const yc of [-136, 282]) screwAt(478 * side, yc, -10, 8)
    for (const x of [323, 391]) {
      box(x * side, 289, -7, 45, 23, 16, dark, 5)
      box(x * side, 288, 0, 39, 18, 10, iron, 4)
    }
  }
  text('STORMWIRE   /   MARINE RECEIVER', -294, -148, -11, 282, 15, '#c4c6b0')
  face(-36, -148, -10, 89, 10, sticker)
  text('MODEL   SW–08', 382, -148, -10, 128, 15)
  const LEDs: T.MeshBasicMaterial[] = []
  const auras: T.MeshBasicMaterial[] = []
  for (let k = 0; k < 3; k++) {
    const x = 231 + k * 23
    disc(x, -148, -8, 7, 6, black, fixed, 16)
    const mat = unlit('#77efbe')
    disc(x, -148, -4, 4.8, 4, mat, fixed, 16)
    LEDs.push(mat)
    auras.push(glow(x, -148, 0, 39, 39, '#29ffbd', 0.49, stage).material as T.MeshBasicMaterial)
  }
  for (let i = 0; i < 20; i++) {
    box(-153 + i * 16, 289, -10, 9, 14, 5, rubber, 2)
  }
  // Protective lip at the desk.
  box(0, 320, -16, 1087, 31, 66, rubber, 10)
  for (const x of [-516, 516]) {
    box(x, 287, 0, 35, 66, 43, iron, 5)
    screwAt(x, 276, 23, 7)
  }

  // Mechanical keyboard in true perspective with independent key travel.
  const board = new T.Group()
  board.position.set(0, -318, 200)
  board.rotation.x = -1.239
  fixed.add(board)
  box(0, 0, -14, 849, 234, 45, iron, 16, board)
  box(0, 0, 5, 832, 217, 16, rubber, 8, board)
  const rows: [string, number][][] = [
    [...'1234567890-='.split('').map<[string, number]>((v) => [v, 1]), ['DEL', 2]],
    [['TAB', 1.5], ...Array.from('QWERTYUIOP[]', (v) => [v, 1] as [string, number]), ['|', 0.5]],
    [['CAPS', 1.7], ...Array.from("ASDFGHJKL;'", (v) => [v, 1] as [string, number]), ['ENTER', 1.3]],
    [['SHIFT', 2.25], ...Array.from('ZXCVBNM,./', (v) => [v, 1] as [string, number]), ['SHIFT', 1.75]],
    [
      ['CTRL', 1.6],
      ['ALT', 1.2],
      [' ', 7.4],
      ['ALT', 1.2],
      ['CTRL', 1.6],
      ['FN', 1],
    ],
  ]
  const legend = keySheet(rows.flat().map((v) => v[0]))
  const symbols = new T.MeshBasicMaterial({ map: legend, color: '#ffffff', alphaTest: 0.24 })
  const solid = tone('#525c5d', 0.1, metal),
    functionKey = tone('#283138', 0.13, metal)
  const keyLights = tone('#e58232', 0.2, metal),
    bad = tone('#e63217', 0.2)
  keyLights.emissive.set('#914118')
  bad.emissive.set('#a3210f')
  const keys = new Map<string, { grp: T.Group; top: T.Mesh; home: Material; stamp: number }>()
  let count = 0
  rows.forEach((row, k) => {
    let pos = -399
    row.forEach(([name, unit]) => {
      const x = pos + unit * 28.5,
        y = (k - 2) * 41
      pos += unit * 57
      const base = new T.Group()
      base.position.set(x, -y, 19)
      const shade = name === 'ENTER' || name === 'DEL' ? accent : name.length > 1 ? functionKey : solid
      const dynamic = /^[A-Z ]$/.test(name) || name === 'ENTER'
      if (dynamic) {
        board.updateMatrixWorld(true)
        const offset = new T.Group()
        offset.position.copy(board.position)
        offset.rotation.copy(board.rotation)
        stage.add(offset)
        offset.add(base)
      } else board.add(base)
      box(0, 0, 0, unit * 57 - 3, 38, 15, dark, 4, base)
      const top = box(0, -0.5, 7, unit * 57 - 7, 34, 12, shade, 4, base)
      if (name.trim()) {
        const geo = new T.PlaneGeometry(Math.min(62, unit * 34), 32)
        const uv = geo.attributes.uv
        for (let i = 0; i < uv.count; i++)
          uv.setXY(i, ((count % 8) + uv.getX(i)) / 8, (7 - Math.floor(count / 8) + uv.getY(i)) / 8)
        shape(geo, symbols, 0, -1, 13.5, base)
      }
      if (dynamic) keys.set(name.toLowerCase(), { grp: base, top, home: shade, stamp: -99 })
      count++
    })
  })
  // A counterweighted service light and cable on the right.
  disc(765, -110, -110, 40, 58, dark)
  tube(
    [
      [767, -9, -118],
      [778, -76, -118],
      [758, -125, -120],
      [727, -161, -116],
      [714, -166, -98],
    ],
    9,
    bronze,
  )
  box(711, -159, -103, 83, 50, 66, iron, 18)
  box(711, -134, -94, 112, 14, 91, rubber, 5)
  box(711, -124, -80, 88, 7, 59, ember, 3)
  box(711, -123, -70, 68, 4, 39, lamp, 2)
  glow(711, -117, -25, 241, 142, '#fb7b25', 0.64)

  // Merge static geometry by material. Keycaps, the needle and indicator lights stay live.
  fixed.updateMatrixWorld(true)
  const groups = new Map<T.Material, T.BufferGeometry[]>()
  fixed.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const geo: T.BufferGeometry = o.geometry
    geo.applyMatrix4(o.matrixWorld)
    if (!groups.has(o.material)) groups.set(o.material, [])
    groups.get(o.material)!.push(geo)
  })
  fixed.clear()
  for (const [mat, geos] of groups) {
    if (geos.length === 1) {
      fixed.add(new T.Mesh(geos[0], mat))
      continue
    }
    const normal = geos.map((g) => (g.index ? g.toNonIndexed() : g))
    const merged = mergeGeometries(normal, false)
    if (merged) fixed.add(new T.Mesh(merged, mat))
    else for (const g of geos) fixed.add(new T.Mesh(g, mat))
  }
  let w = 1,
    h = 1,
    scale = 1,
    tilt = 0,
    meter = 0,
    last = -1
  const active = new Set<string>()
  return {
    dispose() {
      const materials = new Set<T.Material>()
      stage.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Sprite) {
          o.geometry.dispose()
          for (const mat of [o.material].flat()) materials.add(mat)
        }
      })
      for (const mat of materials) {
        for (const item of Object.values(mat)) if (item instanceof T.Texture) item.dispose()
        mat.dispose()
      }
      renderer.dispose()
    },
    resize(width, height, factor, down, ratio) {
      const pixels = Math.min(1.6, Math.max(0.55, ratio))
      if (w !== width || h !== height || Math.abs(renderer.getPixelRatio() - pixels) > 0.025) {
        renderer.setPixelRatio(pixels)
        renderer.setSize(width, height, false)
      }
      w = width
      h = height
      scale = factor
      tilt = down
      camera.aspect = w / h
      camera.fov = (2 * Math.atan(h / (2 * cameraZ * scale)) * 180) / Math.PI
      camera.updateProjectionMatrix()
    },
    press(key, wrong, now) {
      const sw = keys.get(key)
      if (!sw) return
      sw.stamp = now
      sw.top.material = wrong ? bad : keyLights
      active.add(key)
      meter = Math.min(1, meter + 0.44)
    },
    render(now, dx, dy, errors, lowMotion) {
      const dt = last < 0 ? 0 : Math.min(170, now - last)
      last = now
      // A parallel camera move plus off-axis projection keeps the display stationary.
      const tx = lowMotion ? 0 : dx * 27,
        ty = lowMotion ? 0 : dy * 12
      camera.position.set(tx, ty + tilt, cameraZ)
      camera.setViewOffset(w, h, tx * scale, -ty * scale, w, h)
      for (const key of active) {
        const sw = keys.get(key)!
        const t = now - sw.stamp
        sw.grp.position.z = 19 - (!lowMotion ? Math.max(0, 1 - t / 155) * 6 : 0)
        if (t > 145) {
          active.delete(key)
          sw.top.material = sw.home
        }
      }
      meter *= Math.exp(-dt * 0.0049)
      needle.rotation.z = (19 - meter * 37 + (lowMotion ? 0 : Math.sin(now * 0.004) * 2)) * d2r
      crtLamp.intensity = 6700 + meter * 5500
      for (let i = 0; i < 3; i++) {
        const out = i >= 3 - errors
        LEDs[i].color.set(out ? '#ff5621' : '#76f7bd')
        auras[i].color.set(out ? '#ff4623' : '#2dffc0')
      }
      renderer.render(stage, camera)
    },
  }
}
