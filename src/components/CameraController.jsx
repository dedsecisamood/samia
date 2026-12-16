import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { STEM } from '../utils/petalCoordinates'
import { heroNow, heroDistance } from '../utils/heroShot'

const DEG = Math.PI / 180

/**
 * Scripted cinematography while the flower grows (values tweened by the master timeline),
 * then hands over to mouse/touch orbit + zoom with a slow auto-orbit.
 */
export default function CameraController({ cam, uniforms, free, hero }) {
  const { camera, size } = useThree()
  const controls = useRef()
  const target = useRef(new THREE.Vector3(0, 1, 0))
  const curve = useMemo(() => new THREE.CubicBezierCurve3(STEM.P0, STEM.P1, STEM.P2, STEM.P3), [])
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const hv = useMemo(() => ({ C: new THREE.Vector3(), N: new THREE.Vector3(), B: new THREE.Vector3(), dir: new THREE.Vector3(), up: new THREE.Vector3(), q: new THREE.Quaternion() }), [])

  const view = useMemo(() => new URLSearchParams(window.location.search).get('view')?.split(',').map(Number), [])

  useFrame(() => {
    if (free) return
    if (view) Object.assign(cam, { radius: view[0], az: view[1], el: view[2], ty: view[3], follow: 0 })
    // follow the bud as the stem lifts it; keep the whole sculpture in frame on any aspect
    curve.getPoint(uniforms.uGrow.value, tmp)
    tmp.y += 0.3 + 0.5 * uniforms.uBudScale.value
    const fixed = new THREE.Vector3(0, cam.ty, 0)
    target.current.copy(fixed).lerp(tmp, cam.follow)
    const aspect = size.width / size.height
    const r = cam.radius / Math.min(1, aspect * 0.95)
    const az = cam.az * DEG, el = cam.el * DEG
    camera.position.set(
      target.current.x + r * Math.cos(el) * Math.sin(az),
      Math.max(0.25, target.current.y + r * Math.sin(el)),
      target.current.z + r * Math.cos(el) * Math.cos(az)
    )
    camera.up.set(0, 1, 0)

    // ---- hero shot: fly from the wide view to one of Samia's sentences and read it face-on
    const z = cam.zoom || 0
    if (hero && z > 0) {
      const H = heroNow(hero, uniforms.uTime.value, uniforms.uSway.value, hv)
      uniforms.uHeroPos.value.copy(H.C)
      const view = H.N.clone().multiplyScalar(hero.side)
      const dHero = heroDistance(hero.len, camera.fov, aspect) * (cam.push ?? 1)
      const rel = camera.position.clone().sub(H.C)
      const dWide = rel.length()
      // turn towards the sentence first, close the distance last, so the path never cuts through petals
      const sDir = 1 - (1 - z) * (1 - z), sDist = z * z
      hv.q.setFromUnitVectors(rel.normalize(), view)
      hv.dir.copy(rel).applyQuaternion(new THREE.Quaternion().slerp(hv.q, sDir))
      const dist = Math.exp(THREE.MathUtils.lerp(Math.log(dWide), Math.log(dHero), sDist))
      camera.position.copy(H.C).addScaledVector(hv.dir, dist)
      camera.position.y = Math.max(0.25, camera.position.y)
      target.current.lerp(H.C, sDir)
      camera.up.set(0, 1, 0).lerp(H.B, sDir).normalize()
    }
    camera.lookAt(target.current)
  })

  useEffect(() => {
    if (free && controls.current) {
      controls.current.target.copy(target.current)
      controls.current.update()
    }
  }, [free])

  return (
    <OrbitControls
      ref={controls}
      enabled={free}
      enableDamping
      dampingFactor={0.06}
      autoRotate={free}
      autoRotateSpeed={0.35}
      minDistance={2.5}
      maxDistance={30}
      maxPolarAngle={Math.PI / 2 - 0.04}
      enablePan={false}
    />
  )
}
