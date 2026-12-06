// Hair ornaments: the small solid pieces a hairstyle wears — elastic ties on
// ponytails, silk ribbon bands, a little crown (发冠) over a topknot, hairpins
// (簪) through knots and buns, a gold comb (梳) in a Tang bun. Pure geometry
// from hairStyles' OrnamentSpecs (rest rig space, dm), built as SkinnedMeshes
// on the body's skeleton that ride the bones exactly as the hair at the same
// spot does (hairMaterial's scalp skinning: the head above uHeadY + 0.2, a
// head / neck / chest blend below) — so a tie never slides off its tail.
// Created and disposed with the scalp hair (HairSystem.setBatch / dispose).

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { HumanBody } from './HumanBody'
import type { OrnamentMaterial, OrnamentSpec } from './hairStyles'

const MATERIALS: Record<OrnamentMaterial, () => THREE.Material> = {
  gold: () =>
    new THREE.MeshPhysicalMaterial({
      color: 0xb98a3e,
      metalness: 1,
      roughness: 0.36,
      clearcoat: 0.25
    }),
  silver: () =>
    new THREE.MeshPhysicalMaterial({
      color: 0xd6d8dc,
      metalness: 1,
      roughness: 0.26,
      clearcoat: 0.2
    }),
  // polished nephrite: a deep milky green, glossy, a soft sheen in the body
  jade: () =>
    new THREE.MeshPhysicalMaterial({
      color: 0x4f8f6c,
      roughness: 0.32,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      sheen: 0.5,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color(0x9fdcbc)
    }),
  lacquer: () =>
    new THREE.MeshPhysicalMaterial({
      color: 0x1c1312,
      roughness: 0.4,
      clearcoat: 1,
      clearcoatRoughness: 0.12
    }),
  elastic: () =>
    new THREE.MeshPhysicalMaterial({
      color: 0x19171b,
      roughness: 0.8,
      sheen: 0.6,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color(0x56525c)
    }),
  silk: () =>
    new THREE.MeshPhysicalMaterial({
      color: 0x9a1c2a,
      roughness: 0.5,
      sheen: 1,
      sheenRoughness: 0.35,
      sheenColor: new THREE.Color(0xff9c9c),
      side: THREE.DoubleSide
    })
}

/** A closed ring (ellipse rx × rz in the local XZ plane at height y) as a tube. */
function ring(rx: number, rz: number, y: number, tube: number) {
  const pts: THREE.Vector3[] = []
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2
    pts.push(new THREE.Vector3(Math.cos(a) * rx, y, Math.sin(a) * rz))
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 48, tube, 6, true)
}

/** An open polyline as a tube. */
function rod(pts: THREE.Vector3[], tube: number) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 4, tube, 6, false)
}

/** Geometry parts of one ornament, in its local frame (X = side, Y = axis, Z = X × Y). */
function partsOf(o: OrnamentSpec): { mat: OrnamentMaterial; geo: THREE.BufferGeometry }[] {
  const out: { mat: OrnamentMaterial; geo: THREE.BufferGeometry }[] = []
  switch (o.kind) {
    case 'tie': {
      // an elastic wound twice round the tail
      const t = 0.022
      out.push({ mat: o.material, geo: ring(o.r, o.r2, -t * 1.05, t) })
      out.push({ mat: o.material, geo: ring(o.r * 1.02, o.r2 * 1.02, t * 1.05, t) })
      break
    }
    case 'band': {
      // a silk ribbon band with rolled edges
      const g = new THREE.CylinderGeometry(1, 1, o.len, 32, 1, true)
      g.scale(o.r, 1, o.r2)
      out.push({ mat: o.material, geo: g })
      out.push({ mat: o.material, geo: ring(o.r, o.r2, o.len / 2, 0.012) })
      out.push({ mat: o.material, geo: ring(o.r, o.r2, -o.len / 2, 0.012) })
      break
    }
    case 'crown': {
      // 发冠: a small rounded cap over the knot, longer front to back, a
      // rolled rim, three ridges (梁) over the top and a jewel at the front
      const prof: [number, number][] = [
        [1.0, 0],
        [1.05, 0.05],
        [1.0, 0.12],
        [0.97, 0.38],
        [0.88, 0.66],
        [0.68, 0.88],
        [0.38, 1.0],
        [0.001, 1.03]
      ]
      const lathe = new THREE.LatheGeometry(
        prof.map(([r, h]) => new THREE.Vector2(r, h)),
        40
      )
      lathe.scale(o.r, o.len, o.r2)
      out.push({ mat: o.material, geo: lathe })
      out.push({ mat: o.material, geo: ring(o.r * 1.03, o.r2 * 1.03, o.len * 0.05, 0.022) })
      // the profile's radius at height h (0..1), for the ridges
      const radAt = (h: number) => {
        for (let i = 1; i < prof.length; i++) {
          if (prof[i][1] >= h) {
            const [r0, h0] = prof[i - 1]
            const [r1, h1] = prof[i]
            return r0 + ((r1 - r0) * (h - h0)) / Math.max(1e-6, h1 - h0)
          }
        }
        return 0
      }
      for (const xo of [-0.42, 0, 0.42]) {
        // up the front, over the top, down the back, just proud of the cap
        let hTop = 1.02
        while (hTop > 0.2 && radAt(hTop) < Math.abs(xo) + 0.03) hTop -= 0.01
        const hs: number[] = []
        for (let i = 0; i <= 10; i++)
          hs.push(0.12 + (hTop - 0.12) * Math.sin((i / 10) * (Math.PI / 2)))
        const pt = (h: number, sz: number) => {
          const R = radAt(h)
          const zz = Math.sqrt(Math.max(0, R * R - xo * xo)) * o.r2 * 1.03
          return new THREE.Vector3(xo * o.r * 1.02, h * o.len + 0.012, sz * zz)
        }
        const pts = hs.map((h) => pt(h, 1))
        for (let i = hs.length - 2; i >= 0; i--) pts.push(pt(hs[i], -1))
        out.push({ mat: o.material, geo: rod(pts, 0.016) })
      }
      const jewel = new THREE.SphereGeometry(0.045, 16, 12)
      jewel.scale(1, 1.2, 0.7)
      jewel.translate(0, o.len * 0.5, o.r2 * radAt(0.5) * 1.02)
      out.push({ mat: 'jade', geo: jewel })
      break
    }
    case 'pin': {
      // 簪: a slender rod, tapering to its point (−Y), a finial at its head (+Y)
      const g = new THREE.CylinderGeometry(o.r, o.r * 0.45, o.len, 10, 1)
      out.push({ mat: o.material, geo: g })
      const bud = new THREE.LatheGeometry(
        [
          [0.001, 0],
          [0.045, 0.015],
          [0.07, 0.055],
          [0.064, 0.105],
          [0.032, 0.145],
          [0.001, 0.165]
        ].map(([r, h]) => new THREE.Vector2(r, h)),
        18
      )
      bud.translate(0, o.len / 2 - 0.01, 0)
      out.push({ mat: o.accent ?? o.material, geo: bud })
      const collar = new THREE.TorusGeometry(o.r * 1.6, o.r * 0.5, 6, 16)
      collar.rotateX(Math.PI / 2)
      collar.translate(0, o.len / 2 - 0.015, 0)
      out.push({ mat: o.material, geo: collar })
      break
    }
    case 'comb': {
      // 梳: an arched gold plate standing in the front of the bun, a beaded rim
      const s = new THREE.Shape()
      s.moveTo(-o.r, 0)
      s.absarc(0, 0, o.r, Math.PI, 0, true)
      s.lineTo(o.r, 0)
      const g = new THREE.ExtrudeGeometry(s, {
        depth: 0.018,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.006,
        bevelSegments: 1,
        curveSegments: 20
      })
      // the shape's arc spans y 0..r; squash to the comb's height
      g.scale(1, o.len / o.r, 1)
      g.translate(0, -o.len * 0.35, -0.009)
      out.push({ mat: o.material, geo: g })
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI * (0.06 + 0.88 * (i / 8))
        const b = new THREE.SphereGeometry(0.02, 8, 6)
        b.translate(Math.cos(a) * o.r * 0.96, Math.sin(a) * o.len * 0.96 - o.len * 0.35, 0.015)
        out.push({ mat: i % 2 ? 'jade' : o.material, geo: b })
      }
      break
    }
  }
  return out
}

const _m = new THREE.Matrix4()
const _x = new THREE.Vector3()
const _y = new THREE.Vector3()
const _z = new THREE.Vector3()

/**
 * The ornaments of the current scalp. `set` rebuilds them from specs (null
 * or [] = none); meshes are added to the body's rig and bound to its
 * skeleton like the hair.
 */
export class HairOrnaments {
  private meshes: THREE.SkinnedMesh[] = []
  private mats = new Map<OrnamentMaterial, THREE.Material>()

  set(specs: OrnamentSpec[] | null, body: HumanBody) {
    this.clear()
    const bodyMesh = body.meshes.get('body')
    if (!specs || !specs.length || !bodyMesh) return
    const bi = (n: string) => body.bones.findIndex((b) => b.name === n)
    const head = Math.max(0, bi('head'))
    const blend = [head, Math.max(0, bi('neck02')), Math.max(0, bi('spine01'))]
    const headY = body.boneHead('head', new THREE.Vector3()).y
    const neckY = body.boneHead('neck01', new THREE.Vector3()).y
    const groups = new Map<OrnamentMaterial, THREE.BufferGeometry[]>()
    for (const o of specs) {
      // the hair's skinning at the ornament's centre (hairMaterial: head above
      // uHeadY + 0.2; a head / neck02 / spine01 blend below) — one rigid piece
      const y = o.p[1]
      let w: [number, number, number] = [1, 0, 0]
      if (y < headY + 0.2) {
        const wh = Math.min(1, Math.max(0, (y - neckY) / (headY + 0.2 - neckY)))
        const wc = Math.min(1, Math.max(0, (neckY - y) / 1.2))
        w = [wh, Math.max(0, 1 - wh - wc), wc]
      }
      _x.set(...o.side).normalize()
      _y.set(...o.axis).normalize()
      _z.crossVectors(_x, _y).normalize()
      _x.crossVectors(_y, _z).normalize()
      _m.makeBasis(_x, _y, _z).setPosition(o.p[0], o.p[1], o.p[2])
      for (const part of partsOf(o)) {
        let g = part.geo
        if (g.index) {
          const ng = g.toNonIndexed()
          g.dispose()
          g = ng
        }
        g.deleteAttribute('uv')
        g.applyMatrix4(_m)
        const n = g.getAttribute('position').count
        const si = new Uint16Array(n * 4)
        const sw = new Float32Array(n * 4)
        for (let i = 0; i < n; i++) {
          si.set([blend[0], blend[1], blend[2], 0], i * 4)
          sw.set([w[0], w[1], w[2], 0], i * 4)
        }
        g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4))
        g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4))
        const list = groups.get(part.mat) || []
        list.push(g)
        groups.set(part.mat, list)
      }
    }
    for (const [mat, list] of groups) {
      const geo = mergeGeometries(list, false)
      for (const g of list) g.dispose()
      if (!geo) continue
      let m = this.mats.get(mat)
      if (!m) this.mats.set(mat, (m = MATERIALS[mat]()))
      const mesh = new THREE.SkinnedMesh(geo, m)
      mesh.name = 'hair-ornament-' + mat
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.frustumCulled = false
      body.rig.add(mesh)
      mesh.bind(body.skeleton, bodyMesh.bindMatrix)
      this.meshes.push(mesh)
    }
  }

  clear() {
    for (const m of this.meshes) {
      m.removeFromParent()
      m.geometry.dispose()
    }
    this.meshes = []
  }

  dispose() {
    this.clear()
    for (const m of this.mats.values()) m.dispose()
    this.mats.clear()
  }
}
