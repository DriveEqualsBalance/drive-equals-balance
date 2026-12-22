/**
 * The hazard perception scene: a UK town road in low-poly shapes built in code (no downloaded
 * models), seen from a rider's eye line. `render(t)` draws clip time `t`: every position comes
 * from `t` and the clip's script, so the clip is the same every time it plays.
 *
 * Axes: the rider rides towards -z, keeping left (UK), so left is -x. The road is 7 m wide with
 * its centre line at x = 0; kerbs at x = ±3.5.
 */
import * as THREE from 'three'

const ROAD_HALF = 3.5
const PAVEMENT = 2.4
const RIDER_X = -1.5
const EYE = 1.35
const ROAD_START = 40
const ROAD_END = -760

/** A seeded random number generator, so the street is laid out the same each time. */
function seeded(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Distance along the road (metres, towards -z) at each time, from the speed profile. */
function riderTable(points, duration) {
  const step = 0.01
  const table = [0]
  let z = 0
  const speed = (t) => {
    for (let i = 1; i < points.length; i++) {
      const [t1, v1] = points[i]
      const [t0, v0] = points[i - 1]
      if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0)
    }
    return points.at(-1)[1]
  }
  for (let t = step; t <= duration + 1; t += step) {
    z += speed(t - step / 2) * step
    table.push(z)
  }
  return (t) => {
    const i = Math.min(Math.max(t / step, 0), table.length - 1)
    const lo = Math.floor(i)
    const hi = Math.min(lo + 1, table.length - 1)
    return table[lo] + (table[hi] - table[lo]) * (i - lo)
  }
}

const mat = (color) => new THREE.MeshLambertMaterial({ color })

function box(w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
  mesh.position.set(x, y, z)
  return mesh
}

/** A simple car facing -z at the origin: body, cabin, windows, wheels, lights. */
function makeCar(color, materials) {
  const car = new THREE.Group()
  const paint = mat(color)
  car.add(box(1.8, 0.7, 4.2, paint, 0, 0.55, 0))
  car.add(box(1.6, 0.6, 2.2, paint, 0, 1.15, 0.25))
  car.add(box(1.62, 0.45, 0.05, materials.glass, 0, 1.15, -0.86))
  car.add(box(1.62, 0.45, 0.05, materials.glass, 0, 1.15, 1.36))
  car.add(box(1.64, 0.4, 1.9, materials.glass, 0, 1.17, 0.25))
  car.add(box(0.35, 0.15, 0.05, materials.headlight, -0.6, 0.65, -2.11))
  car.add(box(0.35, 0.15, 0.05, materials.headlight, 0.6, 0.65, -2.11))
  car.add(box(0.35, 0.15, 0.05, materials.taillight, -0.6, 0.7, 2.11))
  car.add(box(0.35, 0.15, 0.05, materials.taillight, 0.6, 0.7, 2.11))
  const wheels = []
  for (const [x, z] of [
    [-0.85, -1.35],
    [0.85, -1.35],
    [-0.85, 1.35],
    [0.85, 1.35],
  ]) {
    const pivot = new THREE.Group()
    pivot.position.set(x, 0.33, z)
    const wheel = new THREE.Mesh(materials.wheelGeometry, materials.tyre)
    wheel.rotation.z = Math.PI / 2
    pivot.add(wheel)
    car.add(pivot)
    wheels.push(pivot)
  }
  car.userData.frontWheels = wheels.slice(0, 2)
  // Left indicators, front and back: off until switched on.
  const indicators = [box(0.18, 0.12, 0.06, materials.indicatorOff, -0.82, 0.68, -2.11), box(0.18, 0.12, 0.06, materials.indicatorOff, -0.82, 0.72, 2.11)]
  indicators.forEach((i) => car.add(i))
  car.userData.indicators = indicators
  return car
}

function makeHouse(rand, materials, width) {
  const house = new THREE.Group()
  const height = 5 + rand() * 1.6
  const depth = 8
  const wall = materials.walls[Math.floor(rand() * materials.walls.length)]
  house.add(box(depth, height, width, wall, 0, height / 2, 0))
  // A pitched roof, ridge running along the street.
  const roof = new THREE.Mesh(materials.roofGeometry, materials.roofs[Math.floor(rand() * materials.roofs.length)])
  roof.scale.set(depth / 2 + 0.3, 2.2, width + 0.2)
  roof.position.y = height
  house.add(roof)
  // Windows and a door on the street side (+x local, turned to face the road by the caller).
  for (const y of [1.6, 4]) {
    for (const z of [-width / 4, width / 4]) house.add(box(0.06, 1.1, 1.2, materials.window, depth / 2 + 0.01, y, z))
  }
  house.add(box(0.06, 2, 0.9, materials.door, depth / 2 + 0.01, 1, 0))
  return house
}

function makeShop(rand, materials, width, name) {
  const shop = new THREE.Group()
  const height = 6.5
  shop.add(box(9, height, width, materials.walls[1], 0, height / 2, 0))
  shop.add(box(0.06, 2.4, width - 1, materials.window, 4.51, 1.5, 0))
  shop.add(box(0.12, 0.8, width - 0.4, materials.fascia[Math.floor(rand() * materials.fascia.length)], 4.56, 3.2, 0))
  shop.userData.name = name
  return shop
}

function makeLamp(materials) {
  const lamp = new THREE.Group()
  lamp.add(box(0.14, 6, 0.14, materials.pole, 0, 3, 0))
  lamp.add(box(1.2, 0.12, 0.25, materials.pole, 0.55, 6, 0))
  return lamp
}

function makeTree(materials) {
  const tree = new THREE.Group()
  tree.add(box(0.3, 2.2, 0.3, materials.trunk, 0, 1.1, 0))
  const crown = new THREE.Mesh(materials.crownGeometry, materials.leaves)
  crown.position.y = 3.2
  tree.add(crown)
  return tree
}

function makePerson(materials, rand) {
  const person = new THREE.Group()
  const top = materials.clothes[Math.floor(rand() * materials.clothes.length)]
  person.add(box(0.4, 0.85, 0.28, materials.trousers, 0, 0.43, 0))
  person.add(box(0.48, 0.65, 0.3, top, 0, 1.18, 0))
  const head = new THREE.Mesh(materials.headGeometry, materials.skin)
  head.position.y = 1.67
  person.add(head)
  return person
}

/** Lays a line of rectangles along the road (centre lines, give-way lines). */
function dashes(group, material, { x, from, to, dash, gap, width }) {
  for (let z = from; z > to; z -= dash + gap) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, dash), material)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, 0.02, z - dash / 2)
    group.add(mesh)
  }
}

/** The hazard car's path out of the side road: straight, a left turn, then along the lane. */
function hazardPath(junctionZ) {
  // The car's centre; its front is 2.1 m ahead, so it starts with its nose at the give-way line.
  const startX = -ROAD_HALF - 2.5
  const turnX = -5.2
  const laneZ = junctionZ - 1.6
  const radius = RIDER_X - turnX
  const straight = turnX - startX
  const arc = (Math.PI / 2) * radius
  return (s) => {
    if (s <= straight) return { x: startX + s, z: laneZ, heading: -Math.PI / 2 }
    if (s <= straight + arc) {
      const a = (s - straight) / radius
      // Centre of the turn is to the car's left (-z) when it faces +x.
      return { x: turnX + radius * Math.sin(a), z: laneZ - radius + radius * Math.cos(a), heading: -Math.PI / 2 + a }
    }
    return { x: RIDER_X, z: laneZ - radius - (s - straight - arc), heading: 0 }
  }
}

/**
 * The street and its traffic, without a renderer: `update(t)` moves everything to clip time `t`.
 * @param {import('./clip-side-road.js').clipSideRoad} clip
 */
export function buildWorld(clip) {
  const { script } = clip
  const rand = seeded(20261222)
  const scene = new THREE.Scene()
  const sky = new THREE.Color(0xc4dcef)
  scene.background = sky
  scene.fog = new THREE.Fog(sky, 70, 300)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f80, 1.6))
  const sun = new THREE.DirectionalLight(0xfff4e0, 1.4)
  sun.position.set(-40, 80, 30)
  scene.add(sun)

  // Near plane well out from the eye: depth precision is low on some phones (and in software
  // rendering), and nothing comes closer than half a metre.
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.5, 400)

  const materials = {
    // The road is pulled towards the camera in the depth test, so the ground beneath never shows through.
    asphalt: new THREE.MeshLambertMaterial({ color: 0x4b4e52, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    pavement: mat(0xa9a69e),
    kerb: mat(0xc8c5bc),
    verge: mat(0x7d9a62),
    // Road paint: pulled towards the camera in the depth test so it never flickers into the road.
    white: new THREE.MeshBasicMaterial({ color: 0xf2f2ee, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    walls: [mat(0x9c5a43), mat(0xd9cfbf), mat(0xb5734f), mat(0xe6e0d2), mat(0x8c4b3a)],
    roofs: [mat(0x4a4744), mat(0x6b4a3a), mat(0x5a5653)],
    window: mat(0x2b3440),
    door: mat(0x2f4a63),
    fascia: [mat(0x1f5e8c), mat(0x8c1f2b), mat(0x2b6b3a), mat(0xd38b1a)],
    pole: mat(0x5b6066),
    trunk: mat(0x5a4330),
    leaves: mat(0x4f7a3a),
    glass: mat(0x253040),
    headlight: new THREE.MeshBasicMaterial({ color: 0xfff6d8 }),
    taillight: new THREE.MeshBasicMaterial({ color: 0x9c1a1a }),
    indicatorOff: mat(0x9a6a20),
    indicatorOn: new THREE.MeshBasicMaterial({ color: 0xffa21a }),
    tyre: mat(0x1d1d1f),
    trousers: mat(0x2e3440),
    clothes: [mat(0x8c2f39), mat(0x2f6f8c), mat(0xd9b44a), mat(0x4a7a4f)],
    skin: mat(0xd2a07c),
    wheelGeometry: new THREE.CylinderGeometry(0.33, 0.33, 0.22, 14),
    roofGeometry: (() => {
      const shape = new THREE.Shape()
      shape.moveTo(-1, 0)
      shape.lineTo(1, 0)
      shape.lineTo(0, 1)
      shape.closePath()
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false })
      geometry.translate(0, 0, -0.5)
      return geometry
    })(),
    crownGeometry: new THREE.IcosahedronGeometry(1.6, 0),
    headGeometry: new THREE.SphereGeometry(0.13, 10, 8),
  }

  const world = new THREE.Group()
  scene.add(world)
  const J = script.junctionZ
  const sideHalf = 3.6 // the side road's half width
  const length = ROAD_START - ROAD_END
  const mid = (ROAD_START + ROAD_END) / 2

  // Ground, road, kerbs and pavements. The left pavement stops for the side road.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, length + 200), materials.verge)
  ground.rotation.x = -Math.PI / 2
  ground.position.set(0, -0.05, mid)
  world.add(ground)
  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, length), materials.asphalt)
  road.rotation.x = -Math.PI / 2
  road.position.set(0, 0, mid)
  world.add(road)
  const pavementRun = (side, from, to) => {
    const len = from - to
    const z = (from + to) / 2
    const x = side * (ROAD_HALF + PAVEMENT / 2)
    world.add(box(PAVEMENT, 0.12, len, materials.pavement, x, 0.06, z))
    world.add(box(0.15, 0.14, len, materials.kerb, side * (ROAD_HALF + 0.075), 0.07, z))
  }
  pavementRun(1, ROAD_START, ROAD_END)
  pavementRun(-1, ROAD_START, J + sideHalf + PAVEMENT)
  pavementRun(-1, J - sideHalf - PAVEMENT, ROAD_END)

  // The side road on the left, with pavements along it and give-way lines at its mouth.
  const side = new THREE.Mesh(new THREE.PlaneGeometry(80, sideHalf * 2), materials.asphalt)
  side.rotation.x = -Math.PI / 2
  side.position.set(-ROAD_HALF - 40, 0, J)
  world.add(side)
  for (const edge of [1, -1]) {
    world.add(box(80, 0.12, PAVEMENT, materials.pavement, -ROAD_HALF - 40, 0.06, J + edge * (sideHalf + PAVEMENT / 2)))
    world.add(box(80, 0.14, 0.15, materials.kerb, -ROAD_HALF - 40, 0.07, J + edge * (sideHalf + 0.075)))
  }
  // Give-way: two broken lines across the exit half, and the side road's centre line.
  for (const x of [-ROAD_HALF - 0.25, -ROAD_HALF - 0.65]) {
    for (let z = J; z > J - sideHalf; z -= 0.9) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.6), materials.white)
      mesh.rotation.x = -Math.PI / 2
      mesh.position.set(x, 0.02, z - 0.3)
      world.add(mesh)
    }
  }
  for (let x = -ROAD_HALF - 2; x > -ROAD_HALF - 60; x -= 6) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.12), materials.white)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x - 1.5, 0.02, J)
    world.add(mesh)
  }

  // Centre line: short dashes, longer warning dashes on the approach to the junction.
  dashes(world, materials.white, { x: 0, from: ROAD_START, to: J + 70, dash: 2, gap: 7, width: 0.12 })
  dashes(world, materials.white, { x: 0, from: J + 70, to: J - 20, dash: 6, gap: 3, width: 0.12 })
  dashes(world, materials.white, { x: 0, from: J - 20, to: ROAD_END, dash: 2, gap: 7, width: 0.12 })

  // Buildings: terraced houses, with a row of shops opposite and around the junction.
  const frontage = (sideSign, from, to, shops) => {
    for (let z = from; z > to; ) {
      const width = shops ? 8 + rand() * 3 : 6 + rand() * 2.5
      if (z - width < to) break
      const building = shops ? makeShop(rand, materials, width) : makeHouse(rand, materials, width)
      const setback = shops ? 0 : 2.5 + rand() * 1.5
      building.rotation.y = sideSign < 0 ? 0 : Math.PI
      building.position.set(sideSign * (ROAD_HALF + PAVEMENT + setback + 4.5), 0, z - width / 2)
      world.add(building)
      if (!shops && rand() < 0.3) {
        const tree = makeTree(materials)
        tree.position.set(sideSign * (ROAD_HALF + PAVEMENT + 1.4), 0, z - width / 2)
        world.add(tree)
      }
      z -= width + (shops ? 0.2 : 0.4)
    }
  }
  frontage(-1, ROAD_START, J + 55, false)
  frontage(-1, J + 55, J + sideHalf + PAVEMENT + 0.5, true)
  frontage(-1, J - sideHalf - PAVEMENT - 0.5, J - 45, true)
  frontage(-1, J - 45, ROAD_END, false)
  frontage(1, ROAD_START, J + 40, false)
  frontage(1, J + 40, J - 40, true)
  frontage(1, J - 40, ROAD_END, false)
  // Houses along the side road, so it reads as a street.
  for (const edge of [1, -1]) {
    for (let x = -ROAD_HALF - PAVEMENT - 14; x > -ROAD_HALF - 70; x -= 9) {
      const house = makeHouse(rand, materials, 7)
      house.rotation.y = edge > 0 ? Math.PI / 2 : -Math.PI / 2
      house.position.set(x, 0, J + edge * (sideHalf + PAVEMENT + 7.5))
      world.add(house)
    }
  }

  // Street lamps, alternating sides.
  for (let z = ROAD_START - 10, i = 0; z > ROAD_END; z -= 32, i++) {
    if (Math.abs(z - J) < 8) continue
    const sideSign = i % 2 ? 1 : -1
    const lamp = makeLamp(materials)
    lamp.rotation.y = sideSign < 0 ? 0 : Math.PI
    lamp.position.set(sideSign * (ROAD_HALF + 0.5), 0, z)
    world.add(lamp)
  }

  // Parked cars, half on the kerb as they often are, and a few people on the pavements.
  const parked = [
    [-1, -70],
    [-1, -77],
    [1, -130],
    [-1, -190],
    [1, -250],
    [1, -257],
    [-1, -320],
    [1, J - 70],
    [-1, J - 120],
  ]
  for (const [sideSign, z] of parked) {
    const car = makeCar([0x3a5a8c, 0x9a9da3, 0x7a1f24, 0x2d2f33, 0xe9e7e1][Math.floor(rand() * 5)], materials)
    car.position.set(sideSign * (ROAD_HALF + 0.2), 0, z)
    world.add(car)
  }
  for (const [sideSign, z] of [
    [-1, -40],
    [1, -105],
    [1, -220],
    [-1, -290],
    [1, J + 12],
    [-1, J + 16],
    [1, J - 30],
  ]) {
    const person = makePerson(materials, rand)
    person.position.set(sideSign * (ROAD_HALF + 1.3 + rand() * 0.6), 0.12, z)
    person.rotation.y = rand() * Math.PI * 2
    world.add(person)
  }

  // Moving traffic: oncoming cars, and the hazard car at the side road.
  const riderAt = riderTable(script.riderSpeed, clip.duration)
  const oncomingSpeed = 10
  const oncoming = script.oncomingPasses.map((pass, i) => {
    const car = makeCar([0x9a9da3, 0x24344f, 0xd6d3cb, 0x7b2a2a, 0x2e5d4b, 0x3a3a3d, 0xb7a07a][i % 7], materials)
    car.rotation.y = Math.PI
    world.add(car)
    return { car, meet: -riderAt(pass) - oncomingSpeed * pass }
  })
  const hazard = makeCar(0xc9302c, materials)
  world.add(hazard)
  const path = hazardPath(J)
  const h = script.hazardCar
  const hazardDistance = (t) => {
    if (t < h.creep.from) return 0
    if (t < h.creep.to) return (h.creep.metres * (t - h.creep.from)) / (h.creep.to - h.creep.from)
    if (t < h.pullOut.from) return h.creep.metres
    const { accel, topSpeed } = h.pullOut
    const dt = t - h.pullOut.from
    const tTop = topSpeed / accel
    if (dt < tTop) return h.creep.metres + 0.5 * accel * dt * dt
    return h.creep.metres + 0.5 * accel * tTop * tTop + topSpeed * (dt - tTop)
  }

  function update(t) {
    const z = -riderAt(t)
    // A gentle bob and sway, as from a bike's seat.
    camera.position.set(RIDER_X + Math.sin(t * 0.9) * 0.05, EYE + Math.sin(t * 2.3) * 0.015, z)
    camera.lookAt(RIDER_X + Math.sin(t * 0.9) * 0.05, EYE - 0.35, z - 30)

    for (const { car, meet } of oncoming) {
      car.position.set(1.75, 0, meet + oncomingSpeed * t)
      car.visible = car.position.z < z + 30 && car.position.z > z - 320
    }

    const s = hazardDistance(t)
    const at = path(s)
    hazard.position.set(at.x, 0, at.z)
    hazard.rotation.y = at.heading
    // Front wheels turn left as it gets ready to go, straighten once it's in the lane.
    const steer = t < h.steerFrom ? 0 : at.heading >= -0.05 ? 0 : Math.min((t - h.steerFrom) / 0.6, 1) * 0.55
    hazard.userData.frontWheels.forEach((wheel) => (wheel.rotation.y = steer))
    const blink = t >= h.indicateFrom && at.heading < -0.05 && Math.floor((t - h.indicateFrom) * 3) % 2 === 0
    hazard.userData.indicators.forEach((light) => (light.material = blink ? materials.indicatorOn : materials.indicatorOff))
  }

  function dispose() {
    scene.traverse((object) => {
      if (object.geometry) object.geometry.dispose()
    })
    for (const value of Object.values(materials)) {
      for (const item of [value].flat()) item?.dispose?.()
    }
  }

  return { scene, camera, update, dispose }
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {import('./clip-side-road.js').clipSideRoad} clip
 * @returns {{ render: (t: number) => void, resize: () => void, dispose: () => void }}
 */
export function createScene(canvas, clip) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  const world = buildWorld(clip)

  function resize() {
    const width = canvas.clientWidth || 1280
    const height = canvas.clientHeight || 720
    renderer.setSize(width, height, false)
    world.camera.aspect = width / height
    world.camera.updateProjectionMatrix()
  }
  resize()

  return {
    render(t) {
      world.update(t)
      renderer.render(world.scene, world.camera)
    },
    resize,
    dispose() {
      world.dispose()
      renderer.dispose()
    },
  }
}
