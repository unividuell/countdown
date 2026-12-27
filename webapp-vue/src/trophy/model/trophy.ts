import { Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Vector2 } from 'three'
import { bore, roughFace, teeth, upperFace } from './geometry'
import { boreMaps, faceMaps } from './textures'

/** The trophy as in `assets/trophy/viewer`: lettering B, freshly cut. */
export function buildTrophy(): { group: Group; dispose(): void } {
  const upper = faceMaps(104, false)
  const rough = faceMaps(35, true)
  const words = boreMaps()

  // Turned on a lathe: the fine rings smear reflections into radial beams.
  const lathe = { metalness: 1, roughness: 1, anisotropy: 0.35, anisotropyRotation: Math.PI / 2 }
  const upperMetal = new MeshPhysicalMaterial({ ...lathe, ...upper })
  const roughMetal = new MeshPhysicalMaterial({ ...lathe, ...rough })
  const boreMetal = new MeshStandardMaterial({ ...words, metalness: 1, roughness: 0.42 })
  const land = new MeshStandardMaterial({
    color: '#ab7f55',
    normalScale: new Vector2(0.5, 0.5),
    metalness: 1,
    roughness: 1,
    vertexColors: true,
    normalMap: upper.normalMap,
    roughnessMap: upper.roughnessMap,
  })
  const floor = new MeshStandardMaterial({
    color: '#c0834b',
    metalness: 1,
    roughness: 0.34,
    vertexColors: true,
  })

  const meshes = [
    new Mesh(bore(), boreMetal),
    new Mesh(upperFace(), upperMetal),
    new Mesh(roughFace(), roughMetal),
    new Mesh(teeth(), [land, floor]),
  ]
  return {
    group: new Group().add(...meshes),
    dispose() {
      for (const mesh of meshes) mesh.geometry.dispose()
      for (const metal of [upperMetal, roughMetal, boreMetal, land, floor]) metal.dispose()
      for (const maps of [upper, rough, words]) {
        for (const texture of Object.values(maps)) texture.dispose()
      }
    },
  }
}
