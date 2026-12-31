import {
  Float32BufferAttribute, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, OctahedronGeometry, PlaneGeometry,
  Vector2,
} from 'three'
import { box, paint, random, rod } from './parts'
import { surface } from './surface'

const aged = paint(0x57534c, .93, .015)
const rust = paint(0x6e432b, .83, .31)
const oil = paint(0x302521, .75, .25)
const head = paint(0x9b9a93, .34, .86)
const steel = paint(0x635749, .49, .53)
const flex = paint(0x211f1d, .83, .05)
const cab = paint(0x817f71, .73, .32)
const yellow = paint(0xc89235, .61, .17)

function trackBed() {
  const map = surface('ballast')
  return new MeshStandardMaterial({
    map, normalMap: surface('ballast-normal'), normalScale: new Vector2(1.23, 1.23),
    roughness: .92, aoMap: map, aoMapIntensity: .82,
  })
}

function bed(group: Group, mat: MeshStandardMaterial, x: number, z: number, w: number, d: number,
  y: number, seed: number, span = 3) {
  const rand = random(seed)
  const geo = new PlaneGeometry(w, d, 9, Math.ceil(d * 1.6))
  const { position, uv } = geo.attributes
  for (let i = 0; i < uv.count; i++) {
    const relX = position.getX(i)
    const relY = position.getY(i)
    const slope = Math.min(0, w / 2 - .68 - Math.abs(relX))
    position.setZ(i, slope * .3 + (rand() - .5) * .04)
    uv.setXY(i, (x + relX) / span, (relY - z) / span)
  }
  geo.computeVertexNormals()
  const track = new Mesh(geo, mat)
  track.rotation.x = -Math.PI / 2
  track.position.set(x, y, z)
  group.add(track)
}

// Rails are rolled in several profiles. The wear band alone is reflective.
function rails(group: Group, x: number, scale = rust) {
  const gauge = 1.435
  for (const direction of [-1, 1]) {
    const center = x + direction * (gauge / 2 + .034)
    box(group, steel, center, -1.109, 0, .069, .018, 360)
    box(group, head, center, -1.099, 0, .063, .004, 360)
    box(group, scale, center, -1.131, 0, .064, .026, 360)
    box(group, scale, center, -1.194, 0, .018, .104, 360)
    box(group, oil, center, -1.247, 0, .095, .019, 360)
    box(group, scale, center, -1.258, 0, .144, .016, 360)
    for (let i = -5; i <= 5; i++) {
      const z = 12.5 * i + 4.5
      box(group, steel, center, -1.194, z, .047, .079, .67)
      for (let j = -2; j <= 2; j++) {
        rod(group, oil, center - .036, -1.19, z + j * .128, center + .036, -1.19, z + j * .128, .019, 6)
      }
    }
  }
}

function sleepers(group: Group, x: number) {
  const ties = [paint(0x57534c, .94, 0), paint(0x5f5b53, .93, .02), paint(0x504d47, .95, .02)]
  const rand = random(43299)
  for (let i = -288; i < 288; i++) {
    const z = (i + .5) * .625
    box(group, ties[Math.floor(rand() * 3)], x, -1.365, z, 2.56, .16, .246, 0, (rand() - .5) * .019)
    if (Math.abs(z) > 61) continue
    for (const direction of [-1, 1]) {
      const base = x + direction * .7515
      box(group, oil, base, -1.274, z, .325, .024, .187)
      for (const side of [-1, 1]) {
        const bx = base + side * .112
        box(group, steel, bx - .025 * side, -1.236, z, .093, .023, .097, 0, 0, -.29 * side)
        rod(group, rust, bx, -1.244, z, bx, -1.207, z, .024, 6)
      }
    }
  }
}

// Irregular loose ballast above the scanned surface. One geometry per tint
// keeps the number of scene nodes bounded even at close-up density.
function ballast(group: Group, x: number, count = 1050, lift = 0, crushed = false) {
  const dice = random(52642)
  const palette = crushed ? [0x5e5447, 0x4f463d, 0x6e6457] : [0x6c6256, 0x494242, 0x88817a]
  const rock = crushed ? new IcosahedronGeometry() : new OctahedronGeometry()
  const index = rock.attributes.position
  for (const tone of palette) {
    const geo = rock.clone()
    const points: number[] = []
    const uv: number[] = []
    for (let i = 0; i < count; i++) {
      const cx = x + (dice() - .5) * 2.86
      const cz = (dice() - .5) * 112
      if (Math.abs(cz - Math.round(cz / .625) * .625) > .21 && Math.abs(cx - x) < (crushed ? 1.33 : 1.06)) continue
      const angle = dice() * 6.283
      const rx = .017 + dice() * .037, rz = .02 + dice() * .042
      const ry = .014 + dice() * .035, slope = (dice() - .5) * .025
      const seed = dice() * 9
      const floor = lift - (crushed ? 1.384 : 1.372) + dice() * .022
      for (let j = 0; j < index.count; j++) {
        // Broken faces: every corner is knocked in or out, the same for all triangles that meet there.
        const chip = crushed ? .82 + .3 * Math.sin(index.getX(j) * 7.1 + index.getY(j) * 5.3 + index.getZ(j) * 9.7 + seed) : 1
        const px = chip * (rx * index.getX(j) + slope * index.getY(j)), pz = chip * rz * index.getZ(j)
        points.push(
          cx + px * Math.cos(angle) - pz * Math.sin(angle),
          floor + chip * ry * index.getY(j),
          cz + pz * Math.cos(angle) + px * Math.sin(angle),
        )
        uv.push(px, pz)
      }
    }
    geo.setAttribute('position', new Float32BufferAttribute(points, 3))
    geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    geo.deleteAttribute('normal')
    geo.computeVertexNormals()
    group.add(new Mesh(geo, paint(tone, .91, .025)))
  }
}

function equipment(group: Group, side: number) {
  const x = 7.58 * side
  box(group, aged, x, -1.382, 0, .391, .32, 360)
  box(group, cab, x, -1.202, 0, .397, .042, 360)
  for (const offset of [-.13, -.04, .037]) {
    rod(group, flex, x + offset, -1.142, -180, x + offset, -1.142, 180, .04, 7)
  }
  for (let i = -25; i <= 25; i++) {
    const z = i * 2.5
    box(group, steel, x, -1.092, z, .354, .016, .038)
    box(group, oil, x, -1.179, z + .05, .391, .009, .018)
    if (i % 3 === 0) {
      const ex = 7.166 * side
      box(group, aged, ex, -1.267, z, .314, .216, .516)
      box(group, cab, ex, -1.11, z, .274, .164, .429)
      box(group, steel, ex, -1.028, z, .309, .031, .459)
      box(group, yellow, ex, -1.009, z, .144, .009, .257)
      for (const s of [-1, 1]) {
        rod(group, flex, ex, -1.113, z + s * .191, x, -1.133, z + s * .854, .022)
      }
    }
  }
  for (let i = -3; i <= 3; i++) {
    const cx = 5.99 * side, z = i * 15 + 2
    box(group, oil, cx, -1.242, z, .51, .082, .451)
    box(group, yellow, cx, -1.189, z, .483, .049, .414)
    box(group, cab, cx, -1.161, z, .202, .012, .158)
    for (const s of [-1, 1]) {
      rod(group, flex, cx + .123 * s, -1.24, z, cx + .267 * s, -1.296, z + .416, .018)
    }
  }
}

export function buildTrack(group: Group) {
  const gravel = trackBed()
  for (const side of [-1, 1]) {
    const x = 5.99 * side
    box(group, aged, 6.285 * side, -1.965, 0, 4.13, .57, 360)
    bed(group, gravel, 6.285 * side, 0, 4.13, 360, -1.351, side + 142)
    box(group, aged, 0, -1.965, side * 117, 8.44, .57, 126)
    bed(group, gravel, 0, side * 117, 8.44, 126, -1.36, 839 + side)
    // Inspection path, expansion joints and conduit runs beyond the end fences.
    box(group,aged,0,-1.297,side*117.36,1.45,.34,125.23)
    for(const edge of [-1,1]){
      box(group,cab,edge*1.08,-1.267,side*117.36,.44,.29,125.23)
      for(let j=0;j<3;j++) rod(group,flex,edge*(1.01+.106*j),-1.095,side*54.72,
        edge*(1.01+.106*j),-1.095,side*179.98,.05)
    }
    for(let j=0;j<79;j++){
      const az=side*(55.58+j*1.58)
      box(group,cab,0,-1.096,az,1.385,.077,1.549)
      if(j%8===1) {
        box(group,steel,1.125,-1.03,az,.511,.046,.078)
        box(group,steel,-1.125,-1.03,az,.511,.046,.078)
      }
      if(j%19===2) {
        box(group,steel,-2.81,-1.177,az,1.341,.499,.91)
        box(group,cab,-2.81,-.38,az,1.168,1.143,.735)
        box(group,steel,-2.81,.229,az,1.26,.086,.847)
        box(group,oil,-2.81,-.38,az+side*.37,.018,1.048,.021)
        for(const dx of [-.047,.047])box(group,head,-2.81+dx,-.417,az+side*.385,.021,.137,.051)
      }
    }
    rails(group, x)
    sleepers(group, x)
    ballast(group, x)
    equipment(group, side)
  }
}

// Second through track between island platforms. The distant fasteners are
// outside walking range, the rails retain their full rolled profile.
export function adjacentTrack(g:Group){
  const gravel=trackBed()
  for(const s of [-1,1]){
    bed(g,gravel,10.51*s,0,4.48,360,-1.35,288+s)
    rails(g,10.99*s)
    for(let j=-186;j<=186;j++){
      box(g,aged,10.99*s,-1.365,j*.625,2.56,.16,.246)
      for(const t of [-1,1])box(g,oil,10.99*s+t*.7515,-1.276,j*.625,.325,.022,.176)
    }
  }
}

// Lower platform. Keep railheads 356 mm below the paving and hold the
// sleeper and ballast profiles in the same reference frame as the wheels.
export function lowTracks(root: Group){
  const g=new Group()
  g.position.y=.741
  const gravel=trackBed()
  // Oil, brake dust and lavatory water have browned the stone by 2006.
  gravel.color.setHex(0xa3937f)
  const brown=paint(0x4c3a2d,.88,.12)
  for(const d of [-1,1])for(const v of [5.99,10.99,23.04]){
    const x=v*d
    // Tamped up to the shoulders of the sleepers.
    bed(g,gravel,x,0,4.97,344,-1.316,Math.round(v*100+d),4.1)
    rails(g,x,brown)
    if(v===5.99){sleepers(g,x);ballast(g,x,1250,.036,true)}
    else for(let k=-140;k<=140;k++)box(g,aged,x,-1.363,k*.626,2.55,.154,.245)
  }
  root.add(g)
}
