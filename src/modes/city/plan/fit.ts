/** The city is drawn for parts a hand or two long. Everything stands on the sky side, so it is that side that gets scaled to about one city. */
import { must } from '../../../core/must'
import { MeshBVH } from 'three-mesh-bvh'
import type { Part } from '../../../core/part'
export const fit = (part: Part): Part => {
  const a = part.geometry.getAttribute('position').array
  let sky = 0
  for (let i = 0; i < a.length; i += 9) {
    const w = ((a[i + 3]! - a[i]!) * (a[i + 7]! - a[i + 1]!) - (a[i + 4]! - a[i + 1]!) * (a[i + 6]! - a[i]!)) / 2
    if (w > 0 && Number.isFinite(w)) {
      sky += w
    }
  }
  const { x, y, z } = part.size
  const long = Math.max(x, y, z)
  // Floors under other floors count too, but only so much.
  const foot = Math.min(sky, x * y)
  const s = Math.min(Math.max(Math.sqrt(17000 / Math.max(1e-6, foot)), 95 / long), 300 / long)
  if (s > 0.8 && s < 1.16) {
    return part
  }
  const geometry = part.geometry.clone()
  geometry.scale(s, s, s)
  geometry.computeBoundingBox()
  const { min, max } = must(geometry.boundingBox, 'boundingBox')
  // The API's sizes are real mm and stay; its points go along.
  const moved = new Map(
    part.shop?.features.map((f) => [
      f,
      { ...f, pinches: f.pinches.map((p) => ({ at: p.at.clone().multiplyScalar(s), d: p.d })) },
    ]),
  )
  const shop = part.shop && {
    ...part.shop,
    features: part.shop.features.map((f) => must(moved.get(f))),
    of: part.shop.of.map((f) => f && (moved.get(f) ?? f)),
    main: part.shop.main.map((f) => moved.get(f) ?? f),
  }
  return {
    ...part,
    shop,
    geometry,
    scale: part.scale * s,
    bvh: new MeshBVH(geometry, { indirect: true } satisfies object),
    min: min.clone(),
    max: max.clone(),
    center: min.clone().add(max).multiplyScalar(0.5),
    size: max.clone().sub(min),
  }
}
