import { useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import languages from './utils/languageData.json'
import { loadFonts } from './utils/fonts'
import { buildAtlas } from './utils/textAtlas'
import { buildFlower } from './utils/petalCoordinates'
import Experience from './components/Experience'

// The sentences are the only text until the bloom completes; then a single line for Samia fades in.
// (Press R or double-tap to replay the growth.)
const MESSAGE = 'I love you in every universe, Samia'
export default function App() {
  const [data, setData] = useState(null)
  const [playId, setPlayId] = useState(0)
  const [done, setDone] = useState(false)
  const [stacks, setStacks] = useState(null)

  useEffect(() => {
    loadFonts().then((stacks) => {
      setStacks(stacks)
      const atlas = buildAtlas(languages, stacks)
      const small = Math.min(window.innerWidth, window.innerHeight) < 700
      const t0 = performance.now()
      const flower = buildFlower(atlas.entries, { density: small ? 0.6 : 1 })
      console.info(`[flower] ${flower.count} sentences · ${flower.languages} languages · ${(performance.now() - t0) | 0} ms`)
      setData({ atlas, flower })
    })
    const replay = () => {
      setDone(false)
      setPlayId((n) => n + 1)
    }
    const onKey = (e) => (e.key === 'r' || e.key === 'R') && replay()
    window.addEventListener('keydown', onKey)
    window.addEventListener('dblclick', replay)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('dblclick', replay)
    }
  }, [])

  return (
    <>
      <Canvas
        dpr={[1, 2]}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
        camera={{ fov: 38, near: 0.05, far: 250, position: [3, 2, 4] }}
      >
        {data && (
          <Experience key={playId} atlas={data.atlas} flower={data.flower} playId={playId} onReveal={() => setDone(true)} />
        )}
      </Canvas>
      <p className={done ? 'message show' : 'message'} style={stacks ? { fontFamily: stacks.latin } : undefined}>
        {MESSAGE}
      </p>
    </>
  )
}
