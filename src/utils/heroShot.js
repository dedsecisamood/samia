// Finds one copy of a chosen sentence on the open flower that the camera can fly up to
// and read face-on, and works out where that copy is at any moment (including the sway).
import * as THREE from 'three'
import { COMP } from './typographyPlacement'
import { STEM } from './petalCoordinates'
import { pickVertex, pickFragment } from '../shaders/wordShaders'

const v3 = (a, i) => new THREE.Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2])

// final (fully bloomed) pose of an instance, before sway: for the head, bez(1) == headBase,
// so the shader's target reduces to iPos1
function pose(at, i) {
  const C = v3(at.iPos1, i)
  const T = v3(at.iTan1, i).normalize()
  const N = v3(at.iNrm1, i)
  N.addScaledVector(T, -N.dot(T)).normalize()
  const B = new THREE.Vector3().crossVectors(N, T)
  return { C, T, N, B, len: at.iShape[i * 4], h: at.iShape[i * 4 + 1], sway: at.iMeta[i * 4 + 2] }
}

export const heroDistance = (len, fov, aspect) =>
  // the sentence spans ~78% of the frame width (~88% on a portrait phone)
  len / (aspect < 1 ? 0.88 : 0.78) / (2 * Math.tan((fov * Math.PI) / 360) * Math.min(aspect, 2.2))

export function findHero(flower, atlas, text, { fov = 38, aspect = 1.6, gl = null, keep = 90, comp = COMP.LEAF } = {}) {
  const entry = atlas.entries.find((e) => e.text === text)
  if (!entry) return null
  const at = flower.attributes
  const n = flower.count
  // on a leaf, only the copies woven into a vein (marked in placement) qualify
  const isHero = (i) =>
    at.iMeta[i * 4] === comp &&
    (comp !== COMP.LEAF || at.iMeta[i * 4 + 3] === 1) &&
    Math.abs(at.iUV[i * 4] - entry.uv[0]) < 1e-6 &&
    Math.abs(at.iUV[i * 4 + 1] - entry.uv[1]) < 1e-6

  // every sentence in the head as a short segment (centre ± half its length along the line)
  const others = []
  for (let i = 0; i < n; i++) if (at.iMeta[i * 4] >= COMP.CENTRE) others.push(i)
  const SEG = new Float32Array(others.length * 8)
  others.forEach((j, k) => {
    const o = k * 8
    for (let c = 0; c < 3; c++) {
      SEG[o + c] = at.iPos1[j * 3 + c]
      SEG[o + 3 + c] = at.iTan1[j * 3 + c] * at.iShape[j * 4] * 0.5
    }
    SEG[o + 6] = at.iShape[j * 4 + 1] * 0.5 // half glyph height
    SEG[o + 7] = j
  })

  const SAMPLES = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1]
  const leafIdx = []
  for (let i = 0; i < n; i++) if (at.iMeta[i * 4] === COMP.LEAF) leafIdx.push(i)
  const cands = []
  for (let i = 0; i < n; i++) {
    if (!isHero(i)) continue
    const P = pose(at, i)
    if (P.B.y < 0.0) continue // never read it upside down
    const outer = comp === COMP.PETAL ? at.iMeta[i * 4 + 3] : 0 // petal ring: 0 inner spiral .. 1 outermost
    const d = heroDistance(P.len, fov, aspect)
    const reach = d + P.len + 0.6
    for (const side of [1, -1]) {
      const v = P.N.clone().multiplyScalar(side)
      if (v.y < 0.05 || P.C.y + v.y * d < 0.6) continue // look down onto its upper face, never from underneath
      // quick estimate of what sits close in front of it (the half nearer the lens fades anyway)
      let blocked = 0
      for (let k = 0; k < others.length; k++) {
        const o = k * 8
        if (SEG[o + 7] === i) continue
        const cx = SEG[o] - P.C.x, cy = SEG[o + 1] - P.C.y, cz = SEG[o + 2] - P.C.z
        if (cx * cx + cy * cy + cz * cz > reach * reach) continue
        let hit = 0
        for (const f of SAMPLES) {
          const dx = cx + SEG[o + 3] * f, dy = cy + SEG[o + 4] * f, dz = cz + SEG[o + 5] * f
          const s = dx * v.x + dy * v.y + dz * v.z
          if (s < 0.01 || s > d * 0.6) continue
          const rx = dx - s * v.x, ry = dy - s * v.y, rz = dz - s * v.z
          const allowed = 0.55 * P.len * (1 - 0.6 * (s / d)) + SEG[o + 6]
          if (rx * rx + ry * ry + rz * rz < allowed * allowed) hit = 1
        }
        blocked += hit
      }
      // rows running parallel to it nearby (a leaf vein), like lines on a page
      let rows = 0
      const near = 6 * P.h + 0.5 * P.len
      for (let k = 0; k < leafIdx.length; k++) {
        const j = leafIdx[k]
        if (j === i) continue
        const dx = at.iPos1[j * 3] - P.C.x, dy = at.iPos1[j * 3 + 1] - P.C.y, dz = at.iPos1[j * 3 + 2] - P.C.z
        if (dx * dx + dy * dy + dz * dz > near * near) continue
        const tx = at.iTan1[j * 3], ty = at.iTan1[j * 3 + 1], tz = at.iTan1[j * 3 + 2]
        if (Math.abs(tx * P.T.x + ty * P.T.y + tz * P.T.z) > 0.96) rows++
      }
      cands.push({ ...P, index: i, side, outer, blocked, rows, score: blocked - outer * 2 - P.B.y - Math.min(rows, 12) * 0.5 })
    }
  }
  if (!cands.length) return null
  cands.sort((a, b) => a.score - b.score)
  const short = cands.slice(0, keep)
  let best = short[0]
  if (gl) {
    // ask the GPU: from each candidate's close-up, how much of the sentence is really visible?
    measureVisibility(gl, flower, atlas, short, { fov, aspect })
    // fully visible, with the calmest surroundings so it reads at a glance
    const rate = comp === COMP.LEAF
      ? (c) => c.visible * 100 + Math.min(c.rows, 12) * 4 + c.B.y
      : (c) => c.visible * 100 - c.clutter * 160 + c.outer * 2 + c.B.y
    best = short.reduce((b, c) => (rate(c) > rate(b) ? c : b))
  }
  console.info(`[hero] instance ${best.index} · ${cands.length} candidates · visible ${((best.visible ?? 0) * 100).toFixed(0)}% · clutter ${((best.clutter ?? 0) * 100).toFixed(0)}% · rows ${best.rows} · len ${best.len.toFixed(3)}`)
  return best
}

function measureVisibility(gl, flower, atlas, cands, { fov, aspect }) {
  const g = new THREE.InstancedBufferGeometry()
  const base = new THREE.PlaneGeometry(1, 1, 8, 1)
  g.index = base.index
  g.setAttribute('position', base.getAttribute('position'))
  g.setAttribute('uv', base.getAttribute('uv'))
  const four = new Set(['iUV', 'iShape', 'iFrom', 'iColor', 'iMeta'])
  for (const [k, arr] of Object.entries(flower.attributes)) {
    g.setAttribute(k, new THREE.InstancedBufferAttribute(arr, four.has(k) ? 4 : 3))
  }
  g.instanceCount = flower.count
  const u = {
    uTime: { value: 0 }, uGrow: { value: 1 }, uAssemble: { value: 1 }, uBudScale: { value: 1 }, uBloom: { value: 1 },
    uLeaf: { value: 1 }, uLeafOpen: { value: 1 }, uSway: { value: 0 },
    uB0: { value: STEM.P0 }, uB1: { value: STEM.P1 }, uB2: { value: STEM.P2 }, uB3: { value: STEM.P3 },
    uHeadBase: { value: flower.headBase }, uHeroId: { value: -1 }, uHeroAmt: { value: 1 }, uHeroPos: { value: new THREE.Vector3() },
    uMap: { value: atlas.texture }, uAtlasSize: { value: new THREE.Vector2(atlas.canvas.width, atlas.canvas.height) }, uSolo: { value: -1 },
  }
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: pickVertex, fragmentShader: pickFragment, side: THREE.DoubleSide })
  const mesh = new THREE.Mesh(g, mat)
  mesh.frustumCulled = false
  const scene = new THREE.Scene()
  scene.add(mesh)
  const W = 160, H = Math.max(48, Math.min(420, Math.round(W / aspect)))
  const rt = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.01, 60)
  const buf = new Uint8Array(W * H * 4)
  const prevTarget = gl.getRenderTarget(), prevColor = gl.getClearColor(new THREE.Color()), prevAlpha = gl.getClearAlpha()
  gl.setClearColor(0x000000, 0)
  const draw = (solo) => {
    u.uSolo.value = solo
    gl.setRenderTarget(rt)
    gl.clear()
    gl.render(scene, cam)
    gl.readRenderTargetPixels(rt, 0, 0, W, H, buf)
  }
  const idAt = (p) => buf[p] + buf[p + 1] * 256 + buf[p + 2] * 65536
  for (const c of cands) {
    const id = c.index + 1
    u.uHeroId.value = c.index
    u.uHeroPos.value.copy(c.C)
    cam.position.copy(c.C).addScaledVector(c.N, c.side * heroDistance(c.len, fov, aspect))
    cam.up.copy(c.B)
    cam.lookAt(c.C)
    cam.updateMatrixWorld()
    // the sentence alone: its pixels and the box around them
    draw(c.index)
    let all = 0, x0 = W, x1 = -1, y0 = H, y1 = -1
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (idAt((y * W + x) * 4) === id) { all++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    }
    if (all < 20) { c.visible = 0; c.clutter = 1; continue }
    const pad = Math.ceil((y1 - y0) * 0.6)
    x0 = Math.max(0, x0 - pad); x1 = Math.min(W - 1, x1 + pad); y0 = Math.max(0, y0 - pad); y1 = Math.min(H - 1, y1 + pad)
    // the full scene: how much of it shows, and how busy the box around it is
    draw(-1)
    let seen = 0, busy = 0, box = 0
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = idAt((y * W + x) * 4)
      if (k === id) seen++
      else { box++; if (k) busy++ }
    }
    c.visible = seen / all
    c.clutter = box ? busy / box : 1
  }
  gl.setRenderTarget(prevTarget)
  gl.setClearColor(prevColor, prevAlpha)
  rt.dispose(); mat.dispose(); g.dispose(); base.dispose()
}

const _m = new THREE.Matrix4(), _r = new THREE.Matrix4()
/** Current world pose of the hero sentence, applying the same sway as the shader. */
export function heroNow(hero, uTime, uSway, out) {
  const sw = hero.sway * uSway
  _m.makeRotationZ(sw * 0.028 * Math.sin(uTime * 0.5)).multiply(_r.makeRotationX(sw * 0.02 * Math.sin(uTime * 0.37 + 1.3)))
  out.C.copy(hero.C).applyMatrix4(_m)
  out.N.copy(hero.N).transformDirection(_m)
  out.T.copy(hero.T).transformDirection(_m)
  out.B.copy(hero.B).transformDirection(_m)
  return out
}
