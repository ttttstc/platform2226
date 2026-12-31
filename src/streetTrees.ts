import { type Group, Mesh, Vector3 } from 'three'
import { random } from './parts'
import { plantMaterial } from './plantAtlas'
import { bark, fan, wood } from './wildTrees'

const tau = Math.PI * 2

// Camphor trees behind the old station, seen against a white sky. Distant
// crowns are broken into more, smaller sprays.
export function streetTrees(group: Group, tint = 0xffffff, fine = true) {
  const rand = random(62631)
  const barkMaterial = bark(), leafMaterial = plantMaterial('leaves', 'crown')
  leafMaterial.color.setHex(tint)
  // The light falls from above: sprays on top of a crown are paler than those beneath.
  const shapes = Array.from({length: fine ? 12 : 8}, (_, i) => fan(i % 4, i >= 4 && i < 8, i < 8 ? .5 : .82))
  const shaded = fine ? Array.from({length: 4}, (_, i) => fan(i, false, .5)) : shapes
  for (const g of fine ? shaded : []) { const c = g.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * .62, c.getY(i) * .62, c.getZ(i) * .62) }
  const axis = new Vector3(0, 1, 0)
  const direction = new Vector3()
  const range = (a: number, b: number) => a + rand() * (b - a)

  function limb(points: Vector3[], base: number, tip: number, sides: number) {
    group.add(new Mesh(wood(points, base, tip, sides), barkMaterial))
  }

  function cluster(p: Vector3, size: number, near: boolean, count: number, drop = 0) {
    const start = rand() * tau
    for (let i = 0; i < count; i++) {
      const az = start + i * 2.4
      const angle = range(.14, 1.65) + drop
      const width = range(.69, 1.2) * size
      // Wide cards use the fine-leaved half of the atlas, so a leaf stays leaf-sized.
      const pick = Math.floor(rand() * 2) + (width > .8 ? 2 : 0)
      const g = fine && !near ? Math.cos(angle) > .55 ? shapes[8 + pick] : Math.cos(angle) < .15 ? shaded[pick] : shapes[pick] : shapes[(near ? 4 : 0) + pick]
      const m = new Mesh(g, leafMaterial)
      direction.set(Math.sin(angle) * Math.cos(az), Math.cos(angle), Math.sin(angle) * Math.sin(az))
      m.quaternion.setFromUnitVectors(axis, direction)
      m.rotateY(range(-1.6, 1.6))
      m.position.copy(p)
      m.scale.set(width * range(.73, 1.31), width, width)
      group.add(m)
    }
  }

  function tree(x: number, y: number, z: number, height: number, sparse = false) {
    const stem: Vector3[] = []
    const slope = range(-.133, .133), wave = rand() * tau
    const radius = height * range(.017, .041)
    for (let i = 0; i <= 6; i++) {
      const t = i / 6
      stem.push(new Vector3(x + height * t * (slope + .053 * Math.sin(wave + i * 1.45)),
        y + height * t * .86, z + t * height * .079 * Math.cos(wave + i)))
    }
    limb(stem, radius, radius * .115, sparse ? 5 : 8)
    const boughs = sparse ? 7 : 13
    const openBank = z > 12 && z < 24 && x > 7 && x < 13
    const w = range(.18, .33) * height * (openBank ? .79 : 1)
    for (let i = 0; i < boughs; i++) {
      const t = i / boughs
      // Boughs leave the stem one by one, never several from the same knot.
      const at = 1.7 + t * 4.1 + rand() * .22, k = Math.floor(at)
      const start = stem[k].clone().lerp(stem[Math.min(6, k + 1)], at - k)
      const angle = wave + i * 2.4 + range(-.5, .5)
      const r = w * range(.71, 1.21) * (1 - t * .56)
      const end = start.clone().add(new Vector3(r * Math.cos(angle), height * range(.115, .235), r * Math.sin(angle)))
      const bend = start.clone().lerp(end, .55)
      bend.y -= .065 * height
      const kink = bend.clone().lerp(end, .5)
      kink.x += r * range(-.17, .17); kink.z += r * range(-.17, .17)
      limb(sparse ? [start, bend, end] : [start, bend, kink, end], radius * (.42 - t * .2), radius * .03, sparse ? 4 : 5)
      cluster(end, height * range(.19, .29) * (sparse && fine ? .5 : openBank && t < .5 ? .46 : 1), false, sparse ? fine ? 14 : 6 : 7)
      // Lesser sprays fill the crown between the tips, so it closes into one mass.
      if (fine && sparse) for (let k = 0; k < 9; k++) {
        const p = bend.clone().lerp(end, range(.25, 1.1))
        p.x += r * range(-.6, .6); p.y += height * range(-.07, .13); p.z += r * range(-.6, .6)
        cluster(p, height * range(.05, .095), false, 7)
      }
      cluster(bend, height * (openBank ? .085 : sparse && fine ? .13 : .17), false, sparse ? fine ? 6 : 3 : i % 2 ? 3 : 4)
    }
    cluster(stem[6], height * (sparse && fine ? .17 : .257), false, sparse && fine ? 11 : 7)
  }

  return { tree }
}
