// The world is lit by one bright tube along the axis of the cylinder, so "up" and "towards the light" are different at every point.
// three.js knows only one direction per light. These changes to its shader parts work it out per pixel.
import * as THREE from 'three'
const C = THREE.ShaderChunk
const swap = (name, a, b) => { if (!C[name].includes(a)) throw new Error('three.js changed: ' + name); C[name] = C[name].replace(a, b) }

C.lights_pars_begin += `
vec3 toAxis(vec3 p) { vec3 a = (viewMatrix * vec4(1., 0., 0., 0.)).xyz, d = (viewMatrix * vec4(0., 0., 0., 1.)).xyz - p; return d - a * dot(a, d); }
vec3 slanted(vec3 d) { return normalize(d + (viewMatrix * vec4(1., 0., 0., 0.)).xyz * length(d) * .30); }
`
swap('lights_fragment_begin', 'getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
		{ vec3 axis = toAxis(geometryPosition); directLight.direction = slanted(axis); directLight.color *= clamp(160. / length(axis), .8, 2.); }`)
swap('lights_fragment_begin', 'irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );', 'irradiance += mix(hemisphereLights[i].groundColor, hemisphereLights[i].skyColor, .5 + .5 * dot(geometryNormal, normalize(toAxis(geometryPosition))));')
swap('lights_fragment_maps', 'irradiance += getIBLIrradiance( geometryNormal );', '')        // the environment picture is for reflections only
C.opaque_fragment += `
	{ vec3 c = gl_FragColor.rgb; float l = dot(c, vec3(.2126, .7152, .0722)); gl_FragColor.rgb = max(vec3(0.), mix(vec3(l), c, 1.14)); }        // a little more colour, as film has
#ifdef USE_FOG
	gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1. - exp(-fogDensity * max(0., vFogDepth - 25.)));
#endif`
C.fog_fragment = ''

export const time = { value: 0 }
const before = (m, f) => { m.onBeforeCompile = f; m.customProgramCacheKey = () => f.toString(); return m }

// one material for everything without a photo: colour, roughness, metal and glow come with the vertices
export const plainMaterial = o => before(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 look; varying vec3 vLook;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLook = look;')
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLook;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vLook.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vLook.y;')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vLook.z;')
})
export const leafMaterial = () => before(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, side: THREE.DoubleSide }), s => {
  s.uniforms.time = time
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x * .3 + instanceMatrix[3].y * .2; transformed.xy += vec2(sin(time * 1.3 + ph + position.z), .6 * sin(time * 1.7 + ph * 1.9 + position.x)) * min(.06, .02 * position.z + .01);
    #endif`)
  // crowns are shaded as a whole: the back of a leaf keeps the normal of the front, and some light comes through
  s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.1, 1.25, .5) * .35 * pow(saturate(dot(-geometryViewDir, normalize(toAxis(geometryPosition)))), 2.);`)
})
export const groundMaterial = (grass, normal, rock) => before(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .93, map: grass, normalMap: normal, normalScale: new THREE.Vector2(.7, .7) }), s => {
  s.uniforms.rock = { value: rock }
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D rock;').replace('#include <map_fragment>', `
    float near = texture2D(map, vMapUv).r, far = texture2D(map, vMapUv * .083 + .3).r, wide = texture2D(map, vMapUv * .011).r;
    float stone = texture2D(rock, vMapUv * .42).r * (.5 + 1.1 * texture2D(rock, vMapUv * .09).r);
    diffuseColor.rgb *= mix(near * (.55 + far) * (.6 + .9 * wide), stone, vColor.a) * 2.2;`)
})
export const waterMaterial = env => before(new THREE.MeshStandardMaterial({ color: new THREE.Color(.012, .07, .075), roughness: .12, envMap: env, envMapIntensity: .8 }), s => {
  s.uniforms.time = time
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = uv;')
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float time; varying vec2 vFlow;').replace('#include <normal_fragment_maps>', `
    { vec2 n = vec2(0.); float f = 1.1; vec2 d = vec2(1., .3); for (int i = 0; i < 4; i++) { n += d * cos(dot(vFlow, d) * f + time * (1.2 + float(i) * .7)) * .05; f *= 2.1; d = vec2(-d.y * .8 + d.x * .5, d.x * .9 + d.y * .3); }
      n *= exp(-length(vViewPosition) * .006); vec3 up = normalize(toAxis(-vViewPosition)), ax = (viewMatrix * vec4(1., 0., 0., 0.)).xyz; normal = normalize(normal + ax * n.x + cross(up, ax) * n.y); }`)
})
