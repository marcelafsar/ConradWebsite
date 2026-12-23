// The Solinas wordmark printed on the front of the spill tray. Shared by the homepage and the lab.
import * as T from 'three'
const W = 92, H = 23 // mm
export async function wordmark(options = {}) {
  await document.fonts.load('800 200px Manrope').catch(() => {})
  const c = document.createElement('canvas'); c.width = 1472; c.height = 368
  const x = c.getContext('2d'); x.font = '800 300px Manrope, Arial, sans-serif'; x.letterSpacing = '-14px'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'
  x.fillText('Solinas', c.width / 2 - 7, 288)
  const map = new T.CanvasTexture(c); map.anisotropy = 8; map.colorSpace = T.SRGBColorSpace
  const material = new T.MeshStandardMaterial({ map, color: 0x0a5cff, roughness: .45, transparent: true, depthWrite: false, ...options })
  const mesh = new T.Mesh(new T.PlaneGeometry(W, H).rotateX(Math.PI / 2).translate(0, -68.12, 13.6), material)
  mesh.renderOrder = 1; return mesh
}
