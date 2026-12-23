// The 3D stage. Every solid is the project's STEP model (public/station.dat, shared with the homepage).
// Water, leads and particles are illustrative. Units: mm, z up.
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import parts from '../parts.json'
import { wordmark } from '../wordmark.js'
import { PAIRS, at } from './model.js'
import { totalLoss, esc } from './params.js'
import { S, hour } from './state.js'
import { GROUPS, PARTS, LABELS } from './components.js'

const V = (...a) => new T.Vector3(...a), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = x => x * x * (3 - 2 * x)
const CX = -45, TOP = 97, CUT = 17 // jar axis, water level, depth of the section plane
const PAPER = 'vec3(.035,.043,.06)'

export async function createScene(box, tagBox, { onSelect, onFrame }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const R = new T.WebGLRenderer({ antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' })
  R.toneMapping = T.NeutralToneMapping; R.toneMappingExposure = 1.04; R.localClippingEnabled = true
  R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.shadowMap.autoUpdate = false
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(22, 1, 40, 4000); cam.up.set(0, 0, 1)
  scene.environment = studio(R); scene.environmentIntensity = .6
  const key = new T.DirectionalLight(0xfffaf3, 2.05); key.position.set(-230, -260, 470); key.castShadow = true
  Object.assign(key.shadow.camera, { left: -260, right: 260, top: 300, bottom: -170, near: 60, far: 1100 }); key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = .4; key.shadow.bias = -.0002; key.shadow.radius = 5
  const rim = new T.DirectionalLight(0xdcebff, .9); rim.position.set(180, 260, 160); scene.add(key, rim)

  const plane = new T.Plane(V(0, 1, 0), 400), clip = [plane]

  // Contact occlusion where the jar, enclosure and probe collars meet the white parts. Analytic, so it costs nothing.
  const occ = { value: 1 }, OCCLUSION = `{ float o = 0.;
    if (vW.z < 60.) { float low = smoothstep(46., 4., vW.z), j = max(length(vW.xy - vec2(-45., 0.)) - 45., 0.), b = length(max(abs(vW.xy - vec2(61., 0.)) - vec2(30., 38.), 0.)), e = 18. - length(max(abs(vW.xy) - vec2(79., 47.), 0.)); o = low * (.5 * exp(-j / 6.) + .42 * exp(-b / 7.)) + (vW.z < 9. && e > 0. ? .3 * exp(-e / 8.) : 0.); }
    else if (vW.z > 127. && vW.x < 0.) { vec2 p = vW.xy; float d = min(min(length(p - vec2(-45., 26.)) - 9.4, length(p - vec2(-45., -26.)) - 9.4), length(p - vec2(-72.5, 14.)) - 6.6); o = .5 * exp(-max(d, 0.) / 3.) + .3 * exp(-max(42.5 - length(p - vec2(-45., 0.)), 0.) / 3.5); }
    outgoingLight *= 1. - min(o, .7) * uOcc; }\n`

  // Materials. Each group owns its copies, so it can be tinted, faded or ghosted alone.
  const M = {
    shell: { color: 0xe2e6eb, roughness: .5 }, navy: { color: 0x2c4058, roughness: .46 }, band: { color: 0x0b55cf, roughness: .34, metalness: .35 },
    steel: { color: 0xaeb8c2, roughness: .27, metalness: 1 }, black: { color: 0x3a4757, roughness: .38 }, pump: { color: 0x35557a, roughness: .42 },
    pcb: { color: 0x0b6a5a, roughness: .5 }, gold: { color: 0xd9a05a, roughness: .3, metalness: 1 }, blue: { color: 0x3f7fd0, roughness: .4 }, chip: { color: 0x12161b, roughness: .55 }, esp: { color: 0x15324f, roughness: .45 },
    nylon: { color: 0xf3f2ec, roughness: .6 }, zinc: { color: 0xa9b3bc, roughness: .42, metalness: .85, clearcoat: .5, clearcoatRoughness: .25 }, copper: { color: 0xc67a50, roughness: .36, metalness: .85, clearcoat: .5, clearcoatRoughness: .25 },
  }
  const kind = i => ({ 0: 'shell', 2: 'pump', 3: 'shell', 4: 'band', 5: 'zinc', 6: 'copper', 7: 'nylon', 8: 'nylon', 9: 'black', 10: 'steel', 11: 'steel', 12: 'band', 13: 'band', 14: 'band', 15: 'band', 16: 'navy', 17: 'pcb', 18: 'pcb', 50: 'esp', 55: 'shell', 56: 'pcb', 43: 'blue', 45: 'pcb', 49: 'pcb' })[i]
    ?? ([42, 44, 47, 61, 62, 63].includes(i) ? 'gold' : [29, 30, 31, 39, 40, 46].includes(i) ? 'blue' : (i >= 19 && i <= 26) || i > 50 || [34, 35, 36].includes(i) ? 'steel' : 'chip')
  function material(name, dim, clipped) {
    const m = new T.MeshPhysicalMaterial(M[name]); if (clipped) { m.clippingPlanes = clip; m.clipShadows = true; m.alphaToCoverage = true; m.side = T.DoubleSide }
    m.onBeforeCompile = s => { s.uniforms.uDim = dim; s.fragmentShader = 'uniform float uDim;\n' + s.fragmentShader.replace('#include <dithering_fragment>', `gl_FragColor.rgb = mix(gl_FragColor.rgb, ${PAPER}, uDim);`)
      if (name === 'shell') { s.uniforms.uOcc = occ; s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;'); s.fragmentShader = 'varying vec3 vW; uniform float uOcc;\n' + s.fragmentShader.replace('#include <opaque_fragment>', OCCLUSION + '#include <opaque_fragment>') } }
    m.customProgramCacheKey = () => name === 'shell' ? 'shell' : 'dim'; return m
  }

  // Load the CAD meshes.
  const raw = await fetch(import.meta.env.BASE_URL + 'station.dat'); if (!raw.ok) throw Error('station.dat ' + raw.status)
  const buf = await new Response(raw.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  let off = 0; const take = (A, n) => { const a = new A(buf, off, n); off += a.byteLength; return a }
  const geo = parts.map(([n, k]) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(take(Float32Array, n), 3)); g.setAttribute('normal', new T.BufferAttribute(take(Float32Array, n), 3)); g.setIndex(new T.BufferAttribute(take(Uint32Array, k), 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g })
  for (let i = 55; i < 67; i++) { geo[i].translate(0, 0, -76); geo[i].computeBoundingBox(); geo[i].computeBoundingSphere() } // the STEP file stores the enclosure lid lifted off

  const inArm = i => { const p = geo[3].attributes.position; return p.getZ(i) < 128.2 && Math.abs(p.getY(i)) < 16.8 && ((p.getX(i) > -67 && p.getX(i) < -57) || (p.getX(i) > -33 && p.getX(i) < -23)) }
  const disc = [], arms = []; { const ix = geo[3].index.array; for (let k = 0; k < ix.length; k += 3) { const t = [ix[k], ix[k + 1], ix[k + 2]]; (t.every(inArm) && t.some(i => geo[3].attributes.position.getZ(i) < 127.5) ? arms : disc).push(...t) } }
  const share = idx => { const g = new T.BufferGeometry(); for (const n of ['position', 'normal']) g.setAttribute(n, geo[3].attributes[n]); g.setIndex(idx); g.boundingBox = geo[3].boundingBox; g.boundingSphere = geo[3].boundingSphere; return g }, lidGeo = { lid: share(disc), arms: share(arms) }

  const SECTION = new Set([0, 1, 3, 4, 10, 12, 13, 14, 15, 16, 55]) // solids the section plane cuts
  const groups = {}, pickable = [], tmp = V()
  for (const [id, def] of Object.entries(GROUPS)) {
    const g = groups[id] = { id, def, node: new T.Group(), dim: { value: 0 }, mats: [], a: 1, hot: 0, home: new T.Box3(), off: V() }; scene.add(g.node); const own = {}
    for (const i of def.ids) {
      g.home.union(geo[i].boundingBox); if (i === 1) continue
      const cut = SECTION.has(i), name = kind(i), m = own[name + cut] ??= material(name, g.dim, cut); if (!g.mats.includes(m)) g.mats.push(m)
      const o = new T.Mesh(i === 3 ? lidGeo[id] : geo[i], m); o.castShadow = o.receiveShadow = true; o.userData = { g: id, i }; g.node.add(o); pickable.push(o)
      if (parts[i][1] > 30000) { const b = geo[i].boundingBox; o.raycast = (ray, hits) => { const p = ray.ray.intersectBox(b.clone().translate(g.node.position), V()); const d = p?.distanceTo(ray.ray.origin); if (p && d < ray.far) hits.push({ distance: d, point: p, object: o }) } } // dense boards: a box is enough
    }
  }

  // Printed on the tray, so it follows the tray when it moves, dims or is cut open.
  const mark = await wordmark({ clippingPlanes: clip }); mark.receiveShadow = true; mark.material.onBeforeCompile = s => { s.uniforms.uDim = groups.tray.dim; s.fragmentShader = 'uniform float uDim;\n' + s.fragmentShader.replace('#include <dithering_fragment>', `gl_FragColor.rgb = mix(gl_FragColor.rgb, ${PAPER}, uDim);`) }; groups.tray.node.add(mark)

  // Glass: two shells whose opacity follows the viewing angle, so walls read as thick at the edges.
  const glassMat = side => { const m = new T.MeshPhysicalMaterial({ color: 0x8fb0be, roughness: .03, transparent: true, depthWrite: false, side, clippingPlanes: clip, envMapIntensity: 1.25 })
    m.onBeforeCompile = s => { s.uniforms.uDim = groups.jar.dim; s.fragmentShader = 'uniform float uDim;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
      float fr = pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 2.6);
      float a0 = mix(${side === T.FrontSide ? '.035' : '.02'}, .52, fr); float hi = max(totalSpecular.r, max(totalSpecular.g, totalSpecular.b));
      diffuseColor.a = clamp(a0 + hi * .62, 0., 1.) * (1. - uDim * .6); outgoingLight = (totalDiffuse * a0 + totalSpecular * .8) / max(diffuseColor.a, .001);
      #include <opaque_fragment>`) }; m.customProgramCacheKey = () => 'glass' + side; return m }
  const back = new T.Mesh(geo[1], glassMat(T.BackSide)), front = new T.Mesh(geo[1], glassMat(T.FrontSide)); back.renderOrder = 1; front.renderOrder = 8; front.userData = { g: 'jar', clear: 1 }
  groups.jar.node.add(back, front); pickable.push(front)

  // Water: tint follows the path length through the cylinder.
  const wR = 41.3, wH = TOP - 9.2, waterG = new T.CylinderGeometry(wR, wR, wH, 96, 1, true).rotateX(Math.PI / 2).translate(CX, 0, 9.2 + wH / 2)
  const waterMat = new T.MeshPhysicalMaterial({ color: 0x4aa3bd, roughness: .08, transparent: true, depthWrite: false, side: T.DoubleSide, clippingPlanes: clip, envMapIntensity: .5 })
  waterMat.onBeforeCompile = s => { s.uniforms.uDim = groups.water.dim; s.fragmentShader = 'uniform float uDim;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
      float c = abs(dot(normalize(normal), normalize(vViewPosition))); diffuseColor.a = (1. - exp(-.36 * c)) * (1. - uDim * .7) * .85; #include <opaque_fragment>`.replace('; #include', ';\n#include')) }
  const water = new T.Mesh(waterG, waterMat); water.renderOrder = 3; water.userData = { g: 'water', clear: 1 }
  const surfM = new T.MeshPhysicalMaterial({ color: 0x9fd0de, roughness: .04, transparent: true, opacity: .34, depthWrite: false, side: T.DoubleSide, clippingPlanes: clip, envMapIntensity: 1.5 })
  const surf = new T.Mesh(new T.CircleGeometry(wR, 96).translate(CX, 0, TOP), surfM), bed = new T.Mesh(new T.CircleGeometry(wR, 96).translate(CX, 0, 9.4), new T.MeshBasicMaterial({ color: 0x4d98ae, transparent: true, opacity: .16, depthWrite: false, clippingPlanes: clip }))
  const menis = new T.Mesh(new T.TorusGeometry(wR - .25, .45, 8, 120).translate(CX, 0, TOP), new T.MeshPhysicalMaterial({ color: 0xb9e2ec, roughness: .05, transparent: true, opacity: .75, clippingPlanes: clip })); surf.renderOrder = 4; menis.renderOrder = 5; bed.renderOrder = 2
  const chord = 2 * Math.sqrt(wR * wR - CUT * CUT), face = new T.Mesh(new T.PlaneGeometry(chord, wH).rotateX(Math.PI / 2).translate(CX, -CUT + .1, 9.2 + wH / 2), new T.MeshBasicMaterial({ color: 0x3f9ab5, transparent: true, opacity: 0, depthWrite: false })); face.renderOrder = 6
  groups.water.node.add(water, surf, bed, menis, face); groups.water.home.setFromCenterAndSize(V(CX, 0, TOP / 2 + 4), V(82, 82, wH)); pickable.push(water)

  // Bare metal windows. Corrosion product spreads over the anode as calculated loss accumulates.
  const winMat = anode => { const m = new T.MeshPhysicalMaterial({ roughness: .3, metalness: 1 }), u = { uLoss: { value: 0 }, uProduct: { value: new T.Color(0xeef0ec) }, uHalf: { value: 5 } }; m.userData.u = u
    m.onBeforeCompile = s => { Object.assign(s.uniforms, u, { uDim: groups[anode ? 'zinc' : 'copper'].dim })
      s.vertexShader = 'varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;')
      s.fragmentShader = `varying vec3 vP; uniform float uLoss, uDim, uHalf; uniform vec3 uProduct;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }\n` + s.fragmentShader
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          vec2 q = vP.yz * uHalf * 2.; float n = n2(q*.9)*.5 + n2(q*2.3)*.3 + n2(q*5.7)*.2; float rust = smoothstep(1.02 - uLoss, 1.2 - uLoss, n + .28);
          diffuseColor.rgb = mix(diffuseColor.rgb * (.86 + .22*n), uProduct, rust * .9); roughnessFactor = mix(roughnessFactor + .18*n2(vec2(q.x*.4, q.y*9.)), .95, rust); metalnessFactor *= 1. - rust;`)
        .replace('#include <dithering_fragment>', `gl_FragColor.rgb = mix(gl_FragColor.rgb, ${PAPER}, uDim);`) }
    m.customProgramCacheKey = () => 'window'; return m }
  const winG = new T.BoxGeometry(.55, 1, 1), zWin = new T.Mesh(winG, winMat(true)), cWin = new T.Mesh(winG, winMat(false)); zWin.position.set(-60.05, 0, 80); cWin.position.set(-29.95, 0, 80)
  for (const [w, id] of [[zWin, 'zinc'], [cWin, 'copper']]) { w.receiveShadow = true; w.userData = { g: id }; groups[id].node.add(w); groups[id].win = w; pickable.push(w) }

  // The lid's two arms slide in their slots when the separation changes. Their vertices are found once.
  const lp = geo[3].attributes.position, rest = lp.array.slice(), arm = [[], []]
  for (const i of new Set(arms)) arm[lp.getX(i) < CX ? 0 : 1].push(i)

  // Section caps: count back and front faces in the stencil, then fill where the plane passes through a solid.
  const caps = []
  ;[[[0, 3, 55], 0xc3ccd6], [[16], 0x41566c], [[1], 0x9cc0cc], [[4, 12, 14, 15], 0x3f78d8]].forEach(([ids, color], n) => {
    const owner = Object.values(groups), base = -20 + n
    for (const i of ids) { const g = i === 3 ? groups.lid : owner.find(g => g.def.ids.includes(i)); for (const [side, op] of [[T.BackSide, T.IncrementWrapStencilOp], [T.FrontSide, T.DecrementWrapStencilOp]]) {
      const m = new T.Mesh(geo[i], new T.MeshBasicMaterial({ side, alphaToCoverage: true, colorWrite: false, depthWrite: false, depthTest: false, clippingPlanes: clip, stencilWrite: true, stencilFunc: T.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op })); m.renderOrder = base; g.node.add(m); caps.push(m) } }
    const c = new T.Mesh(new T.PlaneGeometry(700, 600).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color, toneMapped: false, side: T.DoubleSide, stencilWrite: true, stencilRef: 0, stencilFunc: T.NotEqualStencilFunc, stencilFail: T.ReplaceStencilOp, stencilZFail: T.ReplaceStencilOp, stencilZPass: T.ReplaceStencilOp }))
    c.renderOrder = base + .5; c.onAfterRender = r => r.clearStencil(); c.userData.cap = 1; scene.add(c); caps.push(c)
  })

  // Leads. Endpoints come from the CAD; the slack between them is illustrative.
  const curve = pts => new T.CatmullRomCurve3(pts.map(p => V(...p)), false, 'centripetal')
  const leads = new T.Group(); scene.add(leads); const leadMats = []
  const lead = (c, r, color, o = {}) => { const m = new T.MeshPhysicalMaterial({ color, roughness: .5, transparent: true, ...o }); leadMats.push(m); const t = new T.Mesh(new T.TubeGeometry(c, 120, r, 12), m); t.castShadow = true; leads.add(t); return t }
  const strip = s => curve([[CX + s * 19, s * 8.6, 107], [CX + s * 24, s * 5, 116], [CX + s * 27, 0, 132], [CX + s * 24 + 8, -8 * s, 158], [-3, -8.89 + s * 2.54, 150], [11, -8.89 + s * 2.54, 95], [14, -8.89 + s * 2.54, 54], [20.8, -8.89 + s * 2.54, 43.25]])
  const wz = strip(-1), wc = strip(1); lead(wz, .85, 0x6d7a86); lead(wc, .85, 0xb5562a)
  lead(curve([[CX, -26, 183], [-39, -26, 199], [-7, -12, 178], [19, 5, 100], [27, 5, 73], [37, 5, 73]]), 1.5, 0x5a6c80, { clippingPlanes: clip }); lead(curve([[-72.5, 14, 170], [-66.5, 14, 186], [-30, 14, 176], [17, 14.5, 104], [27, 14.5, 73], [37, 14.5, 73]]), 1.5, 0x5a6c80)
  lead(curve([[CX, 26, 205], [CX, 32, 219], [-49, 58, 196], [-58, 84, 60], [-64, 104, 6], [-80, 138, 1.8], [-116, 205, 1.8]]), 1.5, 0x5a6c80)

  // Ground: soft contact shadow, cast shadow and a faint 20 mm grid that fades out.
  const floor = new T.Mesh(new T.PlaneGeometry(3000, 3000), new T.ShadowMaterial({ opacity: .5, color: 0x000000 })); floor.receiveShadow = true; floor.position.z = -.3
  const blob = new T.Mesh(new T.PlaneGeometry(420, 340), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { front: { value: 60 } }, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 p; uniform float front; void main(){ vec2 d = abs(p - vec2(0., (60. - front) / 2.)) - vec2(92., (60. + front) / 2.); float s = length(max(d, 0.)) + min(max(d.x, d.y), 0.); float a = .3 * exp(-max(s, 0.) / 9.) + .13 * exp(-max(s, 0.) / 34.); a *= smoothstep(100., 60., s); gl_FragColor = vec4(0., 0., 0., a); }' })); blob.position.z = -.2
  const grid = new T.Mesh(new T.PlaneGeometry(1500, 1500), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: {}, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 p; float g(float s){ vec2 q = p / s, f = abs(fract(q - .5) - .5) / fwidth(q); return 1. - min(min(f.x, f.y), 1.); } void main(){ float a = (g(20.) * .07 + g(100.) * .13) * smoothstep(420., 90., length(p)); gl_FragColor = vec4(.55, .65, .85, a * 1.5); }' })); grid.position.z = -.4
  floor.renderOrder = -3; blob.renderOrder = -4; grid.renderOrder = -5; scene.add(floor, blob, grid)

  // Particles. Small round points with a slight bias towards the camera, so electrons sit on the wire.
  const layers = { electrons: true, ions: true, oxygen: true, flow: true, activity: false }, pxScale = { value: 1 }, pxCap = { value: 9 }
  const cloud = (n, color, size, bias = 0) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('a', new T.BufferAttribute(new Float32Array(n), 1))
    const o = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new T.Color(color).convertLinearToSRGB() }, s: { value: size }, px: pxScale, cap: pxCap, b: { value: bias } }, vertexShader: 'attribute float a; varying float vA; uniform float s, px, b, cap; void main(){ vA = a; vec4 m = modelViewMatrix * vec4(position, 1.); m.z += b; gl_Position = projectionMatrix * m; gl_PointSize = clamp(s * px / -m.z, 2.4, cap); }',
      fragmentShader: 'varying float vA; uniform vec3 c; void main(){ float d = length(gl_PointCoord - .5); float k = smoothstep(.5, .36, d) * vA; if (k < .01) discard; gl_FragColor = vec4(mix(c, vec3(1.), smoothstep(.2, .02, length(gl_PointCoord - vec2(.38, .36))) * .5), k); }' })); o.frustumCulled = false; o.renderOrder = 7; scene.add(o); return o }
  const NE = 64, NI = 90, NO = 150, NF = 46, SEG = 10, NA = 22, AS = 28
  const el = cloud(NE, '#4D94FF', 1.9, 2), ions = cloud(NI, '#FF6FB5', 1.35), oxy = cloud(NO, '#4CC4E6', 1.5)
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, seed = Array.from({ length: 200 }, () => [rnd(), rnd(), rnd(), rnd()])
  const strands = (n, seg, color, depthTest) => { const g = new T.BufferGeometry(), idx = []; g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * (seg + 1) * 3), 3)); g.setAttribute('a', new T.BufferAttribute(new Float32Array(n * (seg + 1)), 1)); for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) idx.push(i * (seg + 1) + j, i * (seg + 1) + j + 1); g.setIndex(idx)
    const o = new T.LineSegments(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest, uniforms: { c: { value: new T.Color(color).convertLinearToSRGB() } }, vertexShader: 'attribute float a; varying float vA; void main(){ vA = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float vA; uniform vec3 c; void main(){ gl_FragColor = vec4(c, vA); }' })); o.frustumCulled = false; o.renderOrder = 7; scene.add(o); return o }
  const flow = strands(NF, SEG, '#58B9DA', true), act = strands(NA, AS, '#4D94FF', true)
  const put = (o, i, x, y, z, a) => { const p = o.geometry.attributes.position.array; p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; o.geometry.attributes.a.array[i] = a }
  const edge = t => clamp(Math.min(t, 1 - t) * 9), q3 = V(); let clock = 0, cur = { I: 0, ox: 1, flow: 0, gap: 30, w: 10, i: 0 }
  function particles(dt) { // counts and speeds follow the calculated current, oxygen and flow. Never to scale.
    clock += dt; const g = cur.gap / 2, w = cur.w / 2, on = cur.I > .05, sp = on ? .25 + .35 * Math.log10(1 + cur.I) : 0, live = Math.min(1, .12 + Math.log10(1 + cur.I) / 2.4), show = 1 - clamp(ex * 14)
    el.visible = layers.electrons && on && show > .02; ions.visible = layers.ions && on && show > .02; oxy.visible = layers.oxygen && show > .02; flow.visible = layers.flow && cur.flow > 0 && show > .02; act.visible = layers.activity && on && show > .02
    if (el.visible) { const n = Math.round(NE * (.35 + .65 * live)); for (let i = 0; i < NE; i++) { if (i >= n) { put(el, i, 0, 0, 0, 0); continue } const t = (i / n + clock * .085 * sp) % 1; (t < .5 ? wz : wc).getPointAt(t < .5 ? t * 2 : 2 - t * 2, q3); put(el, i, q3.x, q3.y, q3.z, show) } }
    if (ions.visible) { const n = NI * live; for (let i = 0; i < NI; i++) { const s = seed[i], t = (s[3] + clock * .12 * (.5 + sp)) % 1; if (i >= n) { put(ions, i, 0, 0, 0, 0); continue } const y0 = (s[0] * 2 - 1) * w, z0 = (s[1] * 2 - 1) * w, bow = 1 + Math.sin(t * Math.PI) * .9; put(ions, i, CX - g + 1 + t * cur.gap * .72, y0 * bow + Math.sin(clock * .8 + i) * .6 + cur.flow * t * 1.2, 80 + z0 * bow - t * 3, edge(t) * .9 * show) } }
    if (oxy.visible) { const n = NO * Math.min(1, cur.ox / 120); for (let i = 0; i < NO; i++) { const s = seed[i]; if (i >= n) { put(oxy, i, 0, 0, 0, 0); continue }
      if (i % 5 < 2 && on) { const t = (s[3] + clock * .08 * (.6 + sp)) % 1, a = s[0] * 6.283, r = 24 * (.4 + s[1]), k = 1 - t * t; put(oxy, i, CX + g - 1 - k * (3 + r * .45), Math.cos(a) * (r * k + w * s[2]), 80 + Math.sin(a) * (r * .5 * k + w * s[2]), edge(t) * .85 * show) }
      else { const a = s[0] * 6.283 + clock * (.03 + cur.flow * .12) * (.6 + s[3]), r = 8 + 31 * Math.sqrt(s[1]); put(oxy, i, CX + Math.cos(a) * r, Math.sin(a) * r, 13 + s[2] * (TOP - 18) + Math.sin(clock * .6 + i) * 1.2, .6 * show) } } }
    if (flow.visible) for (let i = 0; i < NF; i++) { const s = seed[i + 100], r = 12 + 27 * Math.sqrt(s[0]), z = 14 + s[1] * (TOP - 22), a = s[2] * 6.283 + clock * (.1 + cur.flow * .16) * (1.25 - r / 80), len = .18 + cur.flow * .055; for (let j = 0; j <= SEG; j++) { const b = a - len * j / SEG; put(flow, i * (SEG + 1) + j, CX + Math.cos(b) * r, Math.sin(b) * r, z + Math.sin(b * 2 + i) * 2.2, (1 - j / SEG) * .55 * show) } }
    if (act.visible) { const n = Math.round(NA * live); for (let i = 0; i < NA; i++) { const a = i * 2.39996, r = Math.sqrt((i + .5) / NA), y0 = Math.cos(a) * r * w, z0 = Math.sin(a) * r * w, b = 1 + 1.5 * r; for (let j = 0; j <= AS; j++) { const t = j / AS, bow = 1 + Math.sin(t * Math.PI) * (b - 1) * 1.6; put(act, i * (AS + 1) + j, CX - g + .5 + t * (cur.gap - 1), y0 * bow, 80 + z0 * bow, i < n ? (.16 + .5 * Math.pow(.5 + .5 * Math.sin(t * 16 - clock * 5 * sp + i), 3)) * show : 0) } } }
    for (const o of [el, ions, oxy, flow, act]) if (o.visible) { o.geometry.attributes.position.needsUpdate = o.geometry.attributes.a.needsUpdate = true }
  }

  // View state and camera.
  const VIEWS = { station: { az: .36, el: .27 }, cell: { az: .5, el: .13 }, electronics: { az: .55, el: .62, pad: 1.12 } }
  let view = 'station', ex = 0, cut = 0, sel = null, hover = null, labels = true, running = true, dirty = true, inset = { top: 20, bottom: 64 }, W = 1, H = 1, shift = 0, dpr = Math.min(Math.max(devicePixelRatio, 1.5), 2), dead = false
  const ctl = new OrbitControls(cam, R.domElement); Object.assign(ctl, { enableDamping: true, dampingFactor: .09, minDistance: 130, maxDistance: 1700, maxPolarAngle: 1.62, minPolarAngle: .12, zoomSpeed: .7, rotateSpeed: .7, panSpeed: .7 })
  const wake = () => { dirty = true }; ctl.addEventListener('change', wake)
  const tweens = new Map(), tween = (id, ms, f, done) => { tweens.delete(id); if (calm.matches || ms <= 0) { f(1); done?.(); wake() } else tweens.set(id, { t0: performance.now(), ms, f, done }) }
  const boxOf = ids => { const b = new T.Box3(); for (const id of ids) { const g = groups[id]; if (!g.home.isEmpty()) b.union(g.home.clone().translate(offset(g.def, exTo, V()))) } return b }
  let exTo = 0, cutTo = false
  function offset(def, e, out) { out.set(0, 0, 0); for (const [a, b, x, y, z] of def.move) { const k = ease(clamp((e - a) / (b - a))); out.x += x * k; out.y += y * k; out.z += z * k } return out }
  // Distance and centre at which a box exactly fills the free part of the viewport.
  const hull = [...[-1, 1].flatMap(x => [-1, 1].flatMap(y => [V(x * 98, y * 60, 0), V(x * 98, y * 60, 38)])), V(-45, 32, 221), V(29, -41, 91), V(93, -41, 91), V(93, 41, 91), V(-90, 0, 128)]
  function frame(b, az, elv, pad, pts) {
    const dir = V(Math.sin(az) * Math.cos(elv), -Math.cos(az) * Math.cos(elv), Math.sin(elv)), right = V(Math.cos(az), Math.sin(az), 0), up = V().crossVectors(dir, right), c = b.getCenter(V()), free = Math.max(120, H - inset.top - inset.bottom)
    const ty = Math.tan(cam.fov * Math.PI / 360) * free / H, tx = Math.tan(cam.fov * Math.PI / 360) * (W - (labels && W > 620 ? 250 : 28)) / H; let d = 0
    for (let k = 0; k < 2; k++) { let hi = -1e9, lo = 1e9, l = 1e9, r = -1e9; d = 0; for (const q of pts ?? [0, 1, 2, 3, 4, 5, 6, 7].map(n => V(n & 1 ? b.max.x : b.min.x, n & 2 ? b.max.y : b.min.y, n & 4 ? b.max.z : b.min.z))) { const p = q.clone().sub(c), x = p.dot(right), y = p.dot(up), z = p.dot(dir); hi = Math.max(hi, y); lo = Math.min(lo, y); l = Math.min(l, x); r = Math.max(r, x); d = Math.max(d, Math.abs(x) / tx + z, Math.abs(y) / ty + z) } if (!k) c.addScaledVector(right, (l + r) / 2).addScaledVector(up, (hi + lo) / 2) }
    return { target: c, az, el: elv, d: d * pad }
  }
  function goal() {
    if (sel) { const d = groups[sel].def, b = boxOf([sel]); if (sel === 'water' || sel === 'jar') b.max.z = 128; const f = frame(b, ...d.look, 1.7); f.d = Math.max(f.d, ['zinc', 'copper'].includes(sel) ? 390 : 270); return f }
    if (exTo > .02) return frame(boxOf(Object.keys(groups)), .42, .2, 1.02)
    if (view === 'cell') { const b = new T.Box3(V(-90, -24, 34), V(0, 24, 152)); return frame(b, VIEWS.cell.az, VIEWS.cell.el, 1) }
    if (view === 'electronics') return frame(new T.Box3(V(28, -38, 34), V(92, 38, 84)), VIEWS.electronics.az, VIEWS.electronics.el, VIEWS.electronics.pad)
    return frame(new T.Box3(V(-96, -60, 0), V(96, 60, 212)), VIEWS.station.az, VIEWS.station.el, 1.01, hull)
  }
  const pose = () => { const v = cam.position.clone().sub(ctl.target), d = v.length(); return { target: ctl.target.clone(), az: Math.atan2(v.x, -v.y), el: Math.asin(clamp(v.z / d, -1, 1)), d } }
  const setPose = p => { ctl.target.copy(p.target); cam.position.set(Math.sin(p.az) * Math.cos(p.el), -Math.cos(p.az) * Math.cos(p.el), Math.sin(p.el)).multiplyScalar(p.d).add(p.target); cam.lookAt(p.target); wake() }
  function fly(to = goal(), ms = 850) { const a = pose(); let da = to.az - a.az; da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI; ctl.enabled = false; tween('cam', ms, k => { const e = k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; setPose({ target: a.target.clone().lerp(to.target, e), az: a.az + da * e, el: a.el + (to.el - a.el) * e, d: Math.exp(Math.log(a.d) * (1 - e) + Math.log(to.d) * e) }) }, () => { ctl.enabled = true }) }
  R.domElement.addEventListener('pointerdown', () => { if (tweens.delete('cam')) ctl.enabled = true; moved = true }); let moved = false
  R.domElement.addEventListener('wheel', () => { if (tweens.delete('cam')) ctl.enabled = true; moved = true }, { passive: true })

  // Ghosting, dimming and highlight all ease towards targets worked out here.
  function targets(g) {
    const s = sel && groups[sel], same = s && (g === s || g.def.pick === sel); let a = g.id === 'arms' ? .3 : 1
    if (s ? s.def.ghost.includes(g.id) : view === 'electronics' && ex < .02 && ['top', 'screwA', 'screwB', 'screwC', 'enclosure', 'tdsboard'].includes(g.id)) a = g.id === 'tdsboard' ? 0 : s ? .05 : .1
    if (!s && view === 'cell' && ex < .02 && ['tds', 'ph', 'temp'].includes(g.id)) a = .07
    const away = !s && ex < .02 && (view === 'cell' ? ['enclosure', 'top', 'screwA', 'screwB', 'screwC'] : view === 'electronics' ? ['zinc', 'copper', 'water', 'jar', 'lid', 'pump', 'temp', 'ph', 'tds'] : []).includes(g.id)
    if (s && s.id === 'tdsboard' && g.id === 'enclosure') a = .35
    return { a, dim: s && !same ? .62 : away ? .74 : 0, hot: hover && !s && (g.id === hover || g.def.pick === hover) ? .16 : same ? .05 : 0 }
  }
  function settle(dt) {
    const k = calm.matches ? 1 : 1 - Math.exp(-dt * 11)
    for (const g of Object.values(groups)) { const t = targets(g); let ch = false
      for (const [key, get, set] of [['a', g.a, v => g.a = v], ['dim', g.dim.value, v => g.dim.value = v], ['hot', g.hot, v => g.hot = v]]) if (get !== t[key]) { const v = Math.abs(t[key] - get) < .004 ? t[key] : get + (t[key] - get) * k; set(v); ch = true }
      if (!ch) continue; wake(); shade()
      for (const m of g.mats) { const tr = g.a < 1; if (m.transparent !== tr) { m.transparent = tr; m.alphaToCoverage = !tr && !!m.clippingPlanes; m.needsUpdate = true } m.opacity = g.a; m.depthWrite = g.a > .6; m.emissive.setRGB(.05, .3, 1).multiplyScalar(g.hot) }
      g.node.traverse(o => { if (o.isMesh && !o.userData.clear && o.material.type !== 'MeshBasicMaterial') { o.castShadow = g.a > .5 && !['jar', 'water'].includes(g.id); if (g.a < 1) o.renderOrder = 6; else if (o.renderOrder === 6) o.renderOrder = 0 } }); if (g.win) g.win.material.emissive.setRGB(.05, .3, 1).multiplyScalar(g.hot)
    }
    const sg = sel && W > 700 ? 110 : 0; if (shift !== sg) { shift = Math.abs(sg - shift) < .5 ? sg : shift + (sg - shift) * k; size() }
    const show = 1 - clamp(ex * 14), lt = sel && !['zinc', 'copper', 'tds', 'temp', 'ph', 'lid'].includes(sel) ? .12 : view === 'electronics' && !sel ? .25 : 1; let i = 0; leads.visible = show > .01
    for (const m of leadMats) { const o = show * (view === 'cell' && !sel && i > 1 ? .1 : lt); if (m.opacity !== o) { m.opacity = Math.abs(o - m.opacity) < .01 ? o : m.opacity + (o - m.opacity) * k; m.depthWrite = m.opacity > .6; wake() } i++ }
  }
  const shade = () => { R.shadowMap.needsUpdate = true }
  function place() {
    occ.value = 1 - clamp(ex * 5)
    for (const g of Object.values(groups)) { offset(g.def, ex, g.off); g.node.position.copy(g.off) }
    const dg = (cur.gap - 30) / 2; groups.zinc.node.position.x -= dg; groups.copper.node.position.x += dg
    floor.position.z = blob.position.z = Math.min(-.3, groups.tray.off.z - .3); grid.position.z = floor.position.z - .1; for (const m of leads.children) m.castShadow = ex < .02
    shade(); wake()
  }
  function setCut(v) { cut = v; plane.constant = 78 - (78 - CUT) * v; blob.material.uniforms.front.value = Math.min(60, plane.constant); const on = v > .001; for (const c of caps) { c.visible = on; if (c.userData.cap) c.position.y = -plane.constant } face.material.opacity = .13 * clamp(v * 6 - 5); if (!on) plane.constant = 400; shade(); wake() }
  setCut(0)

  // Labels: buttons in two columns joined to their parts by thin leaders. Spacing is solved per side.
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); tagBox.append(svg); const tag = {}
  for (const id of PARTS) { const b = document.createElement('button'); b.type = 'button'; b.className = 'tag'; b.onclick = () => select(id); b.onpointerenter = () => { hover = id; wake() }; b.onpointerleave = () => { hover = null; wake() }; tagBox.append(b); const l = document.createElementNS(svg.namespaceURI, 'g'); l.innerHTML = '<polyline/><circle r="2.4"/>'; svg.append(l); tag[id] = { b, l, hid: false, w: 0 } }
  const ray = new T.Raycaster(), anchor = id => { const g = groups[id]; return V(...g.def.at).add(g.node.position) }; let occT = 0
  const project = v => { const p = v.clone().project(cam); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H, p.z] }
  function layout(now) {
    const set = !labels || sel || H < 330 ? [] : exTo > .02 ? (ex > .6 ? LABELS.exploded : []) : LABELS[view], small = W < 620, row = small && view === 'station', list = (small ? set.slice(0, exTo > .02 ? 0 : row ? 2 : 4) : set).filter(id => !(id === 'tds' && cutTo)), cols = { '-1': [], 1: [] }, check = now - occT > 160; if (check) occT = now
    for (const id of PARTS) { const t = tag[id], on = list.includes(id); t.b.hidden = !on; t.l.style.display = on ? '' : 'none'; if (!on) continue
      const p = anchor(id), [x, y] = project(p); if (!t.w) t.w = t.b.offsetWidth; if (check) { const dir = p.clone().sub(cam.position), len = dir.length(); ray.set(cam.position, dir.normalize()); ray.far = len - 3; const h = ray.intersectObjects(pickable, false).find(h => !h.object.userData.clear && groups[h.object.userData.g].a > .5 && h.object.userData.g !== id && !(['zinc', 'copper'].includes(id) && h.object.userData.g === 'arms') && !(cut > .5 && SECTION.has(h.object.userData.i) && h.point.y < -CUT)); t.hid = !!h; t.by = h && [h.object.userData.g, ...h.point.toArray().map(v => +v.toFixed(1))]; ray.far = Infinity }
      cols[small ? (x < W / 2 ? -1 : 1) : exTo > .02 ? (x < W * .5 ? -1 : 1) : groups[id].def.side].push({ id, x, y, t }) }
    if (row) { // phones: name the two electrodes above the model
      const all = [...cols[-1], ...cols[1]].sort((a, b) => a.x - b.x), n = all.length
      all.forEach((e, i) => { const c = i * 2 >= n, r = 0, lx = c ? W - 14 - e.t.w : 14, ly = 78 + r * 26, sx = c ? lx - 5 : lx + e.t.w + 5; e.t.b.style.transform = `translate(${lx.toFixed(1)}px,${ly - 12}px)`; e.t.b.classList.toggle('hid', e.t.hid); e.t.l.classList.toggle('hid', e.t.hid); e.t.l.firstChild.setAttribute('points', `${sx},${ly} ${sx + (c ? -8 : 8)},${ly} ${e.x},${e.y}`); e.t.l.lastChild.setAttribute('cx', e.x); e.t.l.lastChild.setAttribute('cy', e.y) }); return }
    for (const s of [-1, 1]) { const c = cols[s].sort((a, b) => a.y - b.y), gap = 30, lo = s < 0 || small ? 66 : 34, hi = H - inset.bottom - 14; let y = lo; for (const e of c) { e.ly = Math.max(y, e.y - 12); y = e.ly + gap } let end = hi; for (let i = c.length - 1; i >= 0; i--) { c[i].ly = Math.max(lo, Math.min(c[i].ly, end)); end = c[i].ly - gap }
      for (const e of c) { const m = small ? 10 : Math.max(18, W / 2 - 430), lx = s < 0 ? m : W - m - e.t.w, ex1 = s < 0 ? lx + e.t.w + 6 : lx - 6, k = ex1 + s * -14; e.t.b.style.transform = `translate(${lx.toFixed(1)}px,${(e.ly - 12).toFixed(1)}px)`; e.t.b.classList.toggle('hid', e.t.hid); e.t.l.classList.toggle('hid', e.t.hid); e.t.l.firstChild.setAttribute('points', `${ex1},${e.ly} ${k},${e.ly} ${e.x},${e.y}`); e.t.l.lastChild.setAttribute('cx', e.x); e.t.l.lastChild.setAttribute('cy', e.y) } }
  }

  // Hover and selection.
  const mouse = new T.Vector2(); let ptr = null, downAt = null
  function hit(e) { const r = R.domElement.getBoundingClientRect(); mouse.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(mouse, cam); ray.far = Infinity
    const hs = ray.intersectObjects(pickable, false).filter(h => { const g = groups[h.object.userData.g]; return g.a > .5 && !(cut > .5 && (h.object.userData.clear || SECTION.has(h.object.userData.i)) && h.point.y < -CUT) }), h = hs.find(h => !h.object.userData.clear) ?? hs[0]; if (!h) return null
    const first = hs[0].object.userData, id = first.clear && h.object.userData.g === 'tray' ? first.g : h.object.userData.g; return groups[id].def.pick ?? id }
  R.domElement.addEventListener('pointermove', e => { ptr = e.pointerType === 'mouse' && !e.buttons ? e : null })
  R.domElement.addEventListener('pointerleave', () => { ptr = null; if (hover) { hover = null; onFrame.hover?.(null); wake() } })
  R.domElement.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY, performance.now()] })
  R.domElement.addEventListener('pointerup', e => { if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 5 && performance.now() - downAt[2] < 500) { const id = hit(e); if (id !== sel) select(id) } downAt = null })
  R.domElement.tabIndex = 0; R.domElement.setAttribute('role', 'application'); R.domElement.setAttribute('aria-label', '3D model of the corrosion test station. Arrow keys rotate, plus and minus zoom. Use the parts list to select a component.')
  R.domElement.addEventListener('keydown', e => { const p = pose(), k = { ArrowLeft: ['az', -.12], ArrowRight: ['az', .12], ArrowUp: ['el', .08], ArrowDown: ['el', -.08], '+': ['d', -.1], '=': ['d', -.1], '-': ['d', .1] }[e.key]; if (!k) return; e.preventDefault(); moved = true; p[k[0]] += k[0] === 'd' ? k[1] * p.d : k[1]; p.el = clamp(p.el, -.04, 1.45); p.d = clamp(p.d, 130, 1700); setPose(p) })

  function select(id) { if (sel === id) return; sel = id; hover = null; onSelect(id); fly(); wake() }
  const colors = { Zinc: [0xb9c3cc, 0xeef0ec], Steel: [0x7d858d, 0xa2542a], Copper: [0xd07a48, 0xd07a48] }
  function sync() { // take the calculated state at the current time
    const r = S.run, h = hour(), m = PAIRS[r.p.pair], I = at(r, r.I, h), w = Math.sqrt(r.p.area) * 10, moveGap = cur.gap !== r.p.gap; cur = { I, ox: r.p.oxygen, flow: r.p.flow, gap: r.p.gap, w }
    zWin.scale.set(1, w, w); cWin.scale.set(1, w, w); const loss = at(r, totalLoss(r), h), u = zWin.material.userData.u; u.uLoss.value = clamp(loss / 6 + h / r.p.hours * .12, 0, .85); u.uHalf.value = cWin.material.userData.u.uHalf.value = w / 2
    const [ac, ap] = colors[m.an], [cc] = colors[m.ca]; zWin.material.color.set(ac); u.uProduct.value.set(ap); cWin.material.color.set(cc); groups.zinc.mats[0].color.set(m.an === 'Zinc' ? M.zinc.color : 0x727b84); groups.copper.mats[0].color.set(m.ca === 'Copper' ? M.copper.color : 0x727b84)
    if (moveGap) { const d = (cur.gap - 30) / 2; arm.forEach((a, s) => { for (const i of a) lp.array[i * 3] = rest[i * 3] + (s ? d : -d) }); lp.needsUpdate = true; place() }
    for (const id of PARTS) { const n = groups[id].def.name(r.p); if (tag[id].n !== n) { tag[id].n = n; tag[id].b.textContent = n; tag[id].w = 0 } } wake()
  }

  // Loop. Draws only when something changed, and stops when hidden.
  let last = performance.now(), vis = true, slow = 0, frames = 0
  const seen = new IntersectionObserver(e => { vis = e.at(-1).isIntersecting; wake() }); seen.observe(box)
  function size(fit) { W = box.clientWidth; H = box.clientHeight; if (!W || !H) return; R.setPixelRatio(dpr); R.setSize(W, H, false); cam.aspect = W / H; const dy = (inset.bottom - inset.top) / 2; cam.setViewOffset(W, H, -shift, dy, W, H); pxCap.value = 8 * dpr; pxScale.value = H * dpr / (2 * Math.tan(cam.fov * Math.PI / 360)); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); if (fit && !moved && !tweens.has('cam')) setPose(goal()); wake() }
  const ro = new ResizeObserver(() => { size(true); if (W && H) tick(performance.now(), true) }); ro.observe(box)
  function tick(now, once) {
    if (dead) return; if (!once) requestAnimationFrame(tick); if (!vis || document.hidden || !W || !H) { last = now; return }
    const gap = now - last, dt = Math.min(.05, Math.max(0, gap / 1000)); last = now
    for (const [id, t] of [...tweens]) { const k = clamp((now - t.t0) / t.ms); t.f(k); if (k === 1) { tweens.delete(id); t.done?.() } }
    if (ctl.enabled) ctl.update()
    if (ptr) { const id = hit(ptr); ptr = null; if (id !== hover) { hover = id; R.domElement.style.cursor = id ? 'pointer' : ''; wake() } }
    settle(dt); if (running && !calm.matches) { particles(dt); dirty = true } else if (dirty) particles(0)
    if (!dirty) return; dirty = false; R.render(scene, cam); layout(now); onFrame()
    // Trade resolution for smoothness on slow graphics hardware.
    if (!once && gap < 400 && ++frames > 20) { slow = slow * .92 + gap * .08; if (slow > 40 && dpr > .8) { dpr = Math.max(.8, dpr * .8); slow = 20; frames = 0; size() } }
  }
  R.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); box.dataset.lost = '1' }); R.domElement.addEventListener('webglcontextrestored', () => { delete box.dataset.lost; shade(); wake() })

  sync(); place(); box.append(R.domElement); size()
  // First frame repeats the homepage composition, so the arriving picture and the live model line up.
  setPose({ target: V(0, 0, 94), az: .51, el: .36, d: 276 / 2 / Math.tan(cam.fov * Math.PI / 360) * 1.02 }); settle(1); R.render(scene, cam); requestAnimationFrame(tick)

  return {
    sync, fly, select, wake, canvas: R.domElement, layers,
    get state() { return { view, ex: exTo, cut: cut > .5 || cutTo, sel, labels, running } },
    view(v) { view = v; sel = null; onSelect(null); if (exTo) this.explode(0); moved = false; fly(); wake() },
    explode(e, drag) { exTo = e; if (drag) { tweens.delete('ex'); ex = e; place(); if (!moved) setPose(goal()) } else { const a = ex; if (sel) { sel = null; onSelect(null) } moved = false; tween('ex', 1500 * Math.max(.4, Math.abs(e - a)), k => { ex = a + (e - a) * (k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2); place() }); fly(goal(), 1100) } },
    section(on) { cutTo = on; const a = cut; tween('cut', 700, k => setCut(a + ((on ? 1 : 0) - a) * ease(k))) },
    labels(on) { labels = on; if (!moved) fly(goal(), 500); wake() },
    run(on) { running = on; wake() }, reset() { moved = false; fly() }, zoom(k) { moved = true; const p = pose(); p.d = clamp(p.d * k, 130, 1700); fly(p, 260) },
    inset(t, b) { inset = { top: t, bottom: b }; size() },
    tag, dispose() { dead = true; ro.disconnect(); seen.disconnect(); ctl.dispose(); scene.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.() }); scene.environment.dispose(); R.dispose() },
  }
}


// A photographic studio in miniature: large overhead softbox, two strip lights and dark flags for contrast.
function studio(R) {
  const s = new T.Scene(), panel = (w, h, x, y, z, v) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(v, v, v * 1.02), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m) }
  s.add(new T.Mesh(new T.BoxGeometry(40, 40, 24), new T.MeshBasicMaterial({ color: new T.Color(.74, .77, .81), side: T.BackSide })))
  panel(22, 18, -2, -4, 11, 4.2); panel(3.2, 18, -15, -9, 2, 7); panel(2, 16, 15, -8, 2, 5); panel(9, 14, 13, 14, 3, 2.6)
  panel(1.4, 18, -11.5, -12, 2, .08); panel(1.4, 18, 12, -13, 2, .1); panel(30, 5, 0, -17, -8, .35)
  const p = new T.PMREMGenerator(R), t = p.fromScene(s, .012).texture; p.dispose(); s.traverse(o => { o.geometry?.dispose(); o.material?.dispose() }); return t
}
