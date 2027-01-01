// Surfaces and light, with the same sums as Unity's URP in the real game: MaterialBuilder.cs, BakedLight.cs and the picture settings.
import * as THREE from 'three'

const chunk = THREE.ShaderChunk
function patch(name, from, to) {
  if (!chunk[name].includes(from)) throw new Error('three.js changed: ' + name)
  chunk[name] = chunk[name].replace(from, to)
}

// Gloss comes from a map that a factor above 1 may push, so it cannot be a plain roughness factor.
patch('roughnessmap_fragment', 'roughnessFactor *= texelRoughness.g;', 'roughnessFactor = clamp( 1.0 - ( 1.0 - texelRoughness.g ) * smoothFactor, 0.0, 1.0 );')
chunk.roughnessmap_pars_fragment += '\nuniform float smoothFactor;\n#ifndef USE_LIGHTMAP\nuniform vec3 ambientSh[ 9 ];\n#endif\n'
// Diffuse light: the light map for the shop, nine-term ambient light for everything that moves. The reflection only reflects.
patch('lights_fragment_maps', 'irradiance += getIBLIrradiance( geometryNormal );', '')
patch('lights_fragment_maps', '#ifdef USE_LIGHTMAP', `#ifndef USE_LIGHTMAP
    {
      vec3 n = inverseTransformDirection( geometryNormal, viewMatrix );
      n.x = -n.x;
      irradiance += PI * max( vec3( 0.0 ), ambientSh[ 0 ] + ambientSh[ 1 ] * n.y + ambientSh[ 2 ] * n.z + ambientSh[ 3 ] * n.x + ambientSh[ 4 ] * n.x * n.y + ambientSh[ 5 ] * n.y * n.z
        + ambientSh[ 6 ] * ( 3.0 * n.z * n.z - 1.0 ) + ambientSh[ 7 ] * n.x * n.z + ambientSh[ 8 ] * ( n.x * n.x - n.y * n.y ) );
    }
  #endif
  #ifdef USE_LIGHTMAP`)
// Glass keeps its highlights, however clear it is.
patch('opaque_fragment', 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );', `#if defined( PREMULTIPLIED_ALPHA ) && defined( STANDARD )
  outgoingLight = totalDiffuse * diffuseColor.a + totalSpecular + totalEmissiveRadiance;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`)
patch('premultiplied_alpha_fragment', '#ifdef PREMULTIPLIED_ALPHA', '#if defined( PREMULTIPLIED_ALPHA ) && ! defined( STANDARD )')
// Contrast, saturation and URP's neutral curve.
patch('tonemapping_pars_fragment', 'vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 pseCurve( vec3 v ) { return ( v * ( 0.2 * v + 0.0696 ) + 0.00544 ) / ( v * ( 0.2 * v + 0.29 ) + 0.0816 ) - 0.0666667; }
vec3 CustomToneMapping( vec3 color ) {
  color = pow( max( color, vec3( 1e-5 ) ) / 0.18, vec3( 1.09 ) ) * 0.18;
  color = max( vec3( 0.0 ), mix( vec3( dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ) ), color, 1.05 ) );
  vec3 white = 1.0 / pseCurve( vec3( 5.3 ) );
  return clamp( pseCurve( color * white ) * white, 0.0, 1.0 );
}`)

/** Light is added up in a picture of light values first, glass included; the curve, a vignette and fine noise against bands come last. */
export class Film {
  constructor(renderer) {
    this.renderer = renderer
    this.target = new THREE.WebGLRenderTarget(4, 4, { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, samples: 4, generateMipmaps: false })
    const material = new THREE.ShaderMaterial({
      uniforms: { picture: { value: this.target.texture } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: `#include <common>
uniform sampler2D picture; varying vec2 at;
void main() {
  vec2 d = ( at - 0.5 ) * 0.6;
  gl_FragColor = vec4( texture2D( picture, at ).rgb * ( 1.0 - dot( d, d ) ), 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += ( rand( gl_FragCoord.xy ) - 0.5 ) / 255.0;
}`
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))
    const sheet = new THREE.Mesh(g, material)
    sheet.frustumCulled = false
    this.scene = new THREE.Scene(); this.scene.add(sheet)
    this.camera = new THREE.Camera()
  }
  resize(samples) {
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2())
    if (this.target.samples !== samples) { this.target.dispose(); this.target.samples = samples }
    this.target.setSize(s.x, s.y)
  }
  render(scene, camera) {
    this.renderer.setRenderTarget(this.target)
    this.renderer.render(scene, camera)
    this.seen = { ...this.renderer.info.render }
    this.renderer.setRenderTarget(null)
    this.renderer.render(this.scene, this.camera)
  }
}

const root = 'assets/'
export const json = async path => { const r = await fetch(root + path); if (!r.ok) throw new Error(path); return r.json() }
const bytes = async path => { const r = await fetch(root + path); if (!r.ok) throw new Error(path); return r.arrayBuffer() }

export class Look {
  async load(renderer) {
    this.renderer = renderer
    const [materials, light] = await Promise.all([json('data/materials.json'), json('data/light.json')])
    this.entries = new Map(materials.materials.map(m => [m.name, m]))
    this.light = light
    this.textures = new Map()
    this.loader = new THREE.ImageBitmapLoader()
    this.loader.setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
    this.made = new Map()
    this.ambient = { value: Array.from({ length: 9 }, () => new THREE.Vector3()) }
    this.probes = new Map(light.probes.map(p => [p.id, p.sh]))
    this.mapOf = new Map()
    this.maps = await Promise.all(light.maps.map(async m => {
      const n = light.map_sizes[m.name]
      const t = new THREE.DataTexture(new Uint32Array(await bytes(`light/${m.name}.rgb9e5`)), n, n, THREE.RGBFormat, THREE.UnsignedInt5999Type)
      t.internalFormat = 'RGB9_E5'
      t.minFilter = t.magFilter = THREE.LinearFilter
      t.channel = 1
      t.needsUpdate = true
      for (const o of m.objects) this.mapOf.set(o, t)
      return t
    }))
    const cube = async room => {
      const n = light.reflection_size, all = new Uint16Array(await bytes(`light/reflection_${room}.bin`)), one = n * n * 4
      const faces = [0, 1, 2, 3, 4, 5].map(i => { const f = new THREE.DataTexture(all.subarray(i * one, (i + 1) * one), n, n, THREE.RGBAFormat, THREE.HalfFloatType); f.needsUpdate = true; return f })
      const t = new THREE.CubeTexture(faces)
      t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.colorSpace = THREE.LinearSRGBColorSpace
      t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true
      return t
    }
    const rooms = await Promise.all([cube('inside'), cube('outside')])
    const reflect = () => {
      const pmrem = new THREE.PMREMGenerator(renderer), outside = this.scene.environment && this.scene.environment === this.outside
      ;[this.inside, this.outside] = rooms.map(t => { t.needsUpdate = true; return pmrem.fromCubemap(t).texture })
      this.scene.environment &&= outside ? this.outside : this.inside
      pmrem.dispose()
      for (const t of rooms) t.dispose()
    }
    reflect()
    // A phone can take the graphics away while the app is in the background. Everything else comes back by itself; what was drawn into a texture does not.
    renderer.domElement.addEventListener('webglcontextrestored', () => setTimeout(reflect))
    this.sky = this.texture('sky_A', true)
    this.sky.mapping = THREE.EquirectangularReflectionMapping
  }

  texture(name, colour) {
    if (this.textures.has(name)) return this.textures.get(name)
    const t = new THREE.Texture()
    t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace
    t.wrapS = t.wrapT = /^(c\d\d_|decals|rug_|sky)/.test(name) ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping
    t.anisotropy = 4
    t.flipY = false
    t.ready = this.loader.loadAsync(root + 'textures/' + name + '.jpg').then(b => { t.image = b; t.needsUpdate = true })
    this.textures.set(name, t)
    return t
  }

  /** The material of materials.json or of a customer. Objects of the shop get their light map with it. */
  material(name, object) {
    const map = this.mapOf.get(object), key = name + (map ? '|' + this.maps.indexOf(map) : '')
    if (this.made.has(key)) return this.made.get(key)
    const person = /^c\d\d$/.test(name)
    const e = person ? { tex: name, color: '#ffffff', smooth: 1, normal: 1, alpha: 1, emission: 0 } : this.entries.get(name)
    if (!e) throw new Error('no material ' + name)
    const mask = this.texture(e.tex + '_M', false)
    const m = new THREE.MeshStandardMaterial({ name, map: this.texture(e.tex + '_A', true), aoMap: mask, roughnessMap: mask, metalnessMap: mask, metalness: 1, roughness: 1 })
    m.color.set(e.color)
    if (e.normal > 0) { m.normalMap = this.texture(e.tex + '_N', false); m.normalScale.setScalar(e.normal) }
    if (e.emission > 0) {
      const power = Math.min(e.emission * 1.87, 6)
      if (e.emission_map) { m.emissiveMap = this.texture(e.emission_map, true); m.emissive.setScalar(1) } else m.emissive.copy(m.color)
      m.emissiveIntensity = power
    }
    if (e.alpha < 1) { m.transparent = true; m.opacity = e.alpha; m.depthWrite = false; m.premultipliedAlpha = true }
    if (map) { m.lightMap = map; m.lightMapIntensity = Math.PI }
    m.onBeforeCompile = s => { s.uniforms.smoothFactor = { value: e.smooth }; if (!map) s.uniforms.ambientSh = this.ambient }
    this.made.set(key, m)
    return m
  }

  /** Changes the colour of a material everywhere. */
  paint(name, colour) {
    this.entries.get(name).color = colour
    for (const [key, m] of this.made) if (key.split('|')[0] === name) m.color.set(colour)
  }

  waiting() { return Promise.all([...this.textures.values()].map(t => t.ready)) }

  /** Gives every surface under a loaded model its real material. */
  dress(node, object) {
    node.traverse(o => { if (o.isMesh) { const n = o.material.name; o.material.dispose?.(); o.material = this.material(n, object) } })
  }

  /** Frees the pictures of a customer who has left. */
  forget(name) {
    this.made.get(name)?.dispose(); this.made.delete(name)
    for (const k of ['_A', '_N', '_M']) { const t = this.textures.get(name + k); t?.image?.close?.(); t?.dispose(); this.textures.delete(name + k) }
  }

  /** Light for the things that move, taken from the middle of the view, faded over like the camera. */
  show(view, cut) {
    const to = this.probes.get(view)
    if (!to) return
    this.goal = to
    this.scene.environment = view === 'street' ? this.outside : this.inside
    if (cut) this.settle(1)
  }

  settle(k) { if (this.goal) this.ambient.value.forEach((v, i) => { v.x += (this.goal[i] - v.x) * k; v.y += (this.goal[9 + i] - v.y) * k; v.z += (this.goal[18 + i] - v.z) * k }) }
}
