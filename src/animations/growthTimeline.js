import gsap from 'gsap'

/**
 * One master timeline (~30 s) drives the flower AND the camera, so they stay in step.
 *
 *  0–5   a tiny closed bud of sentences appears on a short stem
 *  5–10  the bud grows, the stem rises, sentences keep arriving, sepals and leaves form
 *  10–16 outer petals unfold one by one
 *  16–23 inner petals assemble and bloom; the spiral centre forms
 *  23–27 full bloom settles
 *  27–30 cinematic reveal with the mirror reflection, then free orbit
 */
export const DURATION = 30

export function createGrowthTimeline(u, cam, { onComplete, hero = false } = {}) {
  const set = {
    uGrow: 0.06, uAssemble: 0, uBudScale: 0.16, uBloom: 0, uLeaf: 0, uLeafOpen: 0, uSway: 0, uDust: 0,
  }
  for (const [k, v] of Object.entries(set)) u[k].value = v
  Object.assign(cam, { radius: 4.2, az: 32, el: 13, follow: 1, ty: 1.2 })

  const tl = gsap.timeline({ defaults: { lazy: false }, onComplete })
  tl.to(u.uDust, { value: 1, duration: 4, ease: 'sine.out' }, 0)
    .to(u.uAssemble, { value: 1, duration: 22, ease: 'none' }, 0.4)
    .to(u.uBudScale, { value: 1, duration: 10, ease: 'power1.inOut' }, 0.4)
    .to(u.uGrow, { value: 1, duration: 13.5, ease: 'sine.inOut' }, 1.0)
    .to(u.uLeaf, { value: 1, duration: 8.5, ease: 'sine.inOut' }, 4.5)
    .to(u.uLeafOpen, { value: 1, duration: 7.5, ease: 'sine.inOut' }, 8.5)
    .to(u.uBloom, { value: 1, duration: 13, ease: 'sine.inOut' }, 10)
    .to(u.uSway, { value: 1, duration: 4, ease: 'sine.inOut' }, 22)
    // camera: three-quarter on the bud, follow the growth, circle the bloom, then reveal
    .to(cam, { radius: 7.2, az: 68, el: 14, duration: 10, ease: 'sine.inOut' }, 0)
    .to(cam, { radius: 9.2, az: 112, el: 19, duration: 6, ease: 'sine.inOut' }, 10)
    .to(cam, { radius: 10.5, az: 162, el: 30, follow: 0.6, ty: 5.6, duration: 7, ease: 'sine.inOut' }, 16)
    .to(cam, { radius: 23, az: 206, el: 6, follow: 0, ty: 1.4, duration: 4, ease: 'sine.inOut' }, 23)
  if (hero) {
    // the finale, after the reference reel: up and over the bloom, down onto a leaf, a slow drift
    // across its rows past Samia's line, then down the stem, back up to the bloom and a slow orbit
    tl.set(cam, { zoom: 0, push: 1, drift: 1, out: 0 }, 0)
      .to(cam, { radius: 9, az: 250, el: 65, ty: 5.5, duration: 2.2, ease: 'sine.inOut' }, 27)
      .to(cam, { zoom: 1, duration: 3, ease: 'power2.inOut' }, 28.2)
      .to(u.uHeroAmt, { value: 1, duration: 2.5, ease: 'sine.inOut' }, 29)
      .to(cam, { drift: -1, duration: 5, ease: 'none' }, 30.5)
      .to(cam, { radius: 5.5, az: 300, el: 4, ty: 2.2, duration: 1.5, ease: 'sine.inOut' }, 33.5)
      .set(cam, { out: 1 }, 35.2)
      .to(cam, { zoom: 0, duration: 2.6, ease: 'sine.inOut' }, 35.2)
      .to(u.uHeroAmt, { value: 0, duration: 1.5, ease: 'sine.inOut' }, 35.2)
      .to(cam, { radius: 15, az: 340, el: 18, ty: 4.6, duration: 3.5, ease: 'sine.inOut' }, 36.5)
  } else {
    tl.to(cam, { radius: 21, az: 236, el: 5, ty: 0.6, duration: 3, ease: 'sine.inOut' }, 27)
  }
  return tl
}
