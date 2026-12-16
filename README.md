# For Samia — the language of love

Live: https://dedsecisamood.github.io/samia/

A cinematic 3D typographic flower

A peony-rose drawn entirely with sentences that mean "I love you" in 117 languages, each in its native script.
About 23,000 sentences gather out of the dark. They form a tiny closed bud, which rises on a growing stem and opens layer by layer into a full bloom above a glossy black mirror. The whole sequence takes about 30 seconds.

There is no flower mesh anywhere. Every petal, sepal, leaf, the stem and the spiral centre are sentence quads. The parametric surfaces in `src/utils/petalCoordinates.js` only tell sentences where to stand and are never rendered. Remove the text and nothing remains.

## Run

```bash
npm start              # installs, then starts Vite and opens the browser
npm run dev            # dev server only
npm run build:single   # one self-contained HTML file in dist-single/
```

There's no on-screen UI. After the 30-second sequence you can drag to orbit and scroll to zoom. Press **R** to replay.
Dev-only URL helpers: `?seek=18&pause` freezes a moment, and `&view=radius,azimuth,elevation,targetY` sets the camera.

## Structure

```
src/
  App.jsx                         fonts -> atlas -> flower guides -> <Experience>
  components/
    Experience.jsx                scene, lights, fog, post-processing, master timeline
    TypographyFlower.jsx          all sentences: one instanced geometry, 2 draw calls
    ReflectiveFloor.jsx           real planar reflection (drei MeshReflectorMaterial) + contact shadows
    ParticleSystem.jsx            fine floating light motes
    CameraController.jsx          scripted cinematography, then OrbitControls
  animations/growthTimeline.js    the 30 s GSAP timeline (flower + camera in one)
  shaders/wordShaders.js          flight, assembly, unfolding, bending, growth, sway, lighting
  utils/
    languageData.json             117 verified translations
    petalCoordinates.js           invisible guides: stem, leaves, sepals, 72 phyllotaxis petals, spiral centre
    typographyPlacement.js        lays sentences end-to-end along guide lines, packs GPU attributes
    textAtlas.js / fonts.js       shaped multilingual glyph atlas from subsetted Noto fonts
tools/build_fonts.py              re-subsets fonts after editing languageData.json
```

### Timeline
| s | What happens |
|---|---|
| 0–5 | A tiny closed bud of sentences appears on a short stem |
| 5–10 | The bud grows and rises, sepals and leaves form, the camera follows |
| 10–16 | Outer petals unfold one at a time |
| 16–23 | Inner petals assemble and bloom, and the spiral centre closes in |
| 23–27 | Full bloom settles and starts a gentle sway |
| 27–30 | The camera pulls back to reveal the flower and its reflection |
| 29–35 | The camera glides into one copy of the Bangla line "আমি তোমাকে ভালোবাসি" on a petal, face-on |
| 35–39.5 | Hold with a slow push-in; shallow depth of field softens the petal behind it |
| 39.5–45 | Pull back out to the whole flower; "I love you in every universe, Samia" fades in, then free orbit |

### Why not troika-three-text for the sentences
troika doesn't apply full OpenType shaping to Indic and Southeast Asian scripts, so Hindi, Bengali, Tamil, Telugu, Khmer, Burmese and others would render incorrectly. Each sentence is shaped once by the browser into a texture atlas. It is then drawn as a real 3D quad, bent onto its guide surface, which keeps every script correct and the whole flower to two draw calls.

## Tuning
- Petal count, shape and opening: the `NP` loop in `petalCoordinates.js` (`phi` / `bend` are bud→bloom angles)
- Density: `buildFlower(..., { density })` in `App.jsx` (phones use 0.6 automatically)
- Timing and camera: `growthTimeline.js`
- Mirror: `ReflectiveFloor.jsx` (`mixStrength`, `blur`, `mixBlur`)

## Personalized for Samia
- Four lines added to `languageData.json`: "I love you, Samia", "Samia", "আমি তোমাকে ভালোবাসি, সামিয়া" and "সামিয়া". They and the Bangla line carry a `weight`, so they appear several times more often across the petals than other languages.
- A closing line, "I love you in every universe, Samia", fades in once the bloom completes (`MESSAGE` in `App.jsx`, styled by `.message` in `styles.css`).
- Finale close-up: `src/utils/heroShot.js` shortlists copies of `HERO_TEXT` (in `Experience.jsx`), renders a tiny id-buffer frame from each candidate close-up to measure how much of the line is visible and how busy its surroundings are, picks the best, and tracks it through the sway; timing is the `hero` block in `growthTimeline.js`. `?seek=36&pause` jumps straight to the close-up.
- Double-click also replays. Fonts were re-subset with `ONLY=latin,bengali npm run fonts -- <fontsource-dir>`.
