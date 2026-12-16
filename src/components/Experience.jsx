import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette, DepthOfField } from '@react-three/postprocessing'
import * as THREE from 'three'
import TypographyFlower from './TypographyFlower'
import ReflectiveFloor from './ReflectiveFloor'
import ParticleSystem from './ParticleSystem'
import CameraController from './CameraController'
import { createGrowthTimeline } from '../animations/growthTimeline'
import { STEM } from '../utils/petalCoordinates'
import { findHero } from '../utils/heroShot'

// the camera's finale lands on Bangla, one of the 117 languages, just as it sits on the petal
export const HERO_TEXT = 'আমি তোমাকে ভালোবাসি'

function Lighting() {
  // lights for the glossy floor; the sentences carry their own pink key / champagne rim in-shader
  return (
    <>
      <ambientLight intensity={1} color="#ffe6ee" />
      <pointLight position={[3, 8, 5]} intensity={40} distance={30} color="#ffb3c8" />
      <spotLight position={[-6, 10, -4]} angle={0.5} penumbra={1} intensity={60} color="#ffe2b8" />
    </>
  )
}

export default function Experience({ atlas, flower, playId, onDone, onReveal }) {
  const [free, setFree] = useState(false)
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 }, uGrow: { value: 0 }, uAssemble: { value: 0 }, uBudScale: { value: 0.16 },
      uBloom: { value: 0 }, uLeaf: { value: 0 }, uLeafOpen: { value: 0 }, uSway: { value: 0 }, uDust: { value: 0 },
      uB0: { value: STEM.P0 }, uB1: { value: STEM.P1 }, uB2: { value: STEM.P2 }, uB3: { value: STEM.P3 },
      uHeadBase: { value: flower.headBase },
      uHeroId: { value: -1 }, uHeroAmt: { value: 0 }, uHeroPos: { value: new THREE.Vector3() },
    }),
    [flower]
  )
  const cam = useMemo(() => ({ zoom: 0, push: 1 }), [])
  const { size, camera, gl } = useThree()
  // picked once per flower for the screen shape it opens on
  const hero = useMemo(
    () => findHero(flower, atlas, HERO_TEXT, { fov: camera.fov, aspect: size.width / size.height, gl }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [flower, atlas]
  )

  useLayoutEffect(() => {
    uniforms.uHeroId.value = hero ? hero.index : -1
    uniforms.uHeroPos.value.copy(hero ? hero.C : new THREE.Vector3())
    setFree(false)
    const tl = createGrowthTimeline(uniforms, cam, {
      hero: !!hero,
      onReveal: () => onReveal?.(),
      onComplete: () => {
        setFree(true)
        onReveal?.()
        onDone?.()
      },
    })
    // dev helpers: ?seek=12 jumps into the growth, &pause freezes it there
    const q = new URLSearchParams(window.location.search)
    const seek = Number(q.get('seek'))
    if (seek && playId === 0) {
      tl.seek(seek)
      if (q.has('pause')) tl.pause()
    }
    return () => tl.kill()
  }, [uniforms, cam, playId, hero])

  const dof = useRef()
  useFrame((_, dt) => {
    uniforms.uTime.value += Math.min(dt, 0.05)
    // close-up: shallow depth of field, like a macro lens, so the sentence is sharp and the petal behind it softens
    const d = dof.current
    if (d) {
      const amt = uniforms.uHeroAmt.value
      const dh = camera.position.distanceTo(uniforms.uHeroPos.value) * 0.9 // the sentence sits 10% nearer the lens
      d.target = null
      d.cocMaterial.focusDistance = dh
      d.cocMaterial.focusRange = dh * 0.07
      d.bokehScale = 5.5 * amt
    }
  })

  return (
    <>
      <color attach="background" args={['#070306']} />
      <fogExp2 attach="fog" args={['#070306', 0.03]} />
      <Lighting />
      <TypographyFlower atlas={atlas} flower={flower} uniforms={uniforms} />
      <ParticleSystem uniforms={uniforms} />
      <ReflectiveFloor />
      <CameraController cam={cam} uniforms={uniforms} free={free} hero={hero} />
      <EffectComposer multisampling={4}>
        <DepthOfField ref={dof} focusDistance={10} focusRange={1} bokehScale={0} resolutionScale={0.5} />
        <Bloom mipmapBlur luminanceThreshold={0.86} luminanceSmoothing={0.2} intensity={0.35} radius={0.6} />
        <Vignette eskil={false} offset={0.3} darkness={0.6} />
      </EffectComposer>
    </>
  )
}
