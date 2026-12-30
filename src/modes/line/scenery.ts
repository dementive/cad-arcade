import {
  AdditiveBlending,
  BackSide,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  GreaterDepth,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
  Vector3,
} from 'three'
import { fit } from '../../core/lettering'
import {
  ball,
  box,
  canvasTexture,
  clamp,
  clock,
  cone,
  hoop,
  HUES,
  lathe,
  lump,
  MAT,
  pill,
  rod,
  stand,
  TAU,
  weld,
  wire,
  type XYZ,
} from './kit'
import type { Route } from './route'

/* Things that stand on or beside the road: word tags, the landing place, the base and the van. */

const FONT = '900 $ ui-rounded, "SF Pro Rounded", system-ui, sans-serif'

class Thing {
  readonly root = new Group()
  protected junk: Array<{ dispose: () => void }> = []
  protected keep<T extends { dispose: () => void }>(x: T) {
    this.junk.push(x)
    return x
  }
  protected add(parts: Array<BufferGeometry>, m: Mesh['material'], to: Group = this.root, at: XYZ = [0, 0, 0]) {
    const mesh = new Mesh(this.keep(parts.length > 1 ? weld(parts) : parts[0]!), m)
    mesh.position.set(...at)
    mesh.castShadow = m !== MAT.glow && !(m instanceof ShaderMaterial)
    to.add(mesh)
    return mesh
  }
  protected plate(texture: Texture, w: number, h: number, to: Group = this.root) {
    const mesh = new Mesh(
      this.keep(new PlaneGeometry(w, h)),
      this.keep(new MeshBasicMaterial({ map: this.keep(texture) })),
    )
    // Nothing is written on the back.
    const back = new Mesh(mesh.geometry, this.keep(new MeshBasicMaterial({ color: '#4a3b34', side: BackSide })))
    mesh.add(back)
    to.add(mesh)
    return mesh
  }
  dispose() {
    this.root.removeFromParent()
    for (const j of this.junk) {
      j.dispose()
    }
  }
}

/** A word over a place, which can be read through the metal too. */
export class Tag extends Thing {
  constructor(text: string, color: string, at: Vector3, u: number, size = 1) {
    super()
    const map = this.keep(
      canvasTexture(512, 128, (g) => {
        g.fillStyle = '#0a0f24e8'
        g.beginPath()
        g.roundRect(6, 14, 500, 84, 30)
        g.fill()
        g.beginPath()
        g.moveTo(232, 96)
        g.lineTo(256, 124)
        g.lineTo(280, 96)
        g.fill()
        g.fillStyle = color
        fit(g, text, 24, 20, 464, 72, FONT)
      }),
    )
    for (const through of [false, true]) {
      const s = new Sprite(
        this.keep(
          new SpriteMaterial({
            map,
            transparent: true,
            depthWrite: false,
            toneMapped: false,
            opacity: through ? 0.45 : 1,
            ...(through && { depthFunc: GreaterDepth }),
          }),
        ),
      )
      s.center.set(0.5, 0)
      s.scale.set(3 * u * size, 0.75 * u * size, 1)
      s.position.copy(at)
      s.renderOrder = 12
      this.root.add(s)
    }
  }
}

/** Where they come down. It is parked badly. */
export class Landing extends Thing {
  private readonly swirl: ShaderMaterial
  private readonly swirlUniforms = { uOpen: { value: 0 }, uKick: { value: 0 } }
  private readonly lights: Mesh
  readonly route: Route
  constructor(route: Route, partName: string) {
    super()
    this.route = route
    const { u } = route
    this.root.position.copy(route.p[0]!)
    this.root.quaternion.copy(stand(route.n[0]!, route.t[0]!))
    this.root.scale.setScalar(u)
    this.add(
      [
        lump(
          lathe(
            [
              [0.66, -0.12],
              [1.1, -0.02],
              [1.16, 0.03],
              [1.12, 0.1],
              [0.7, 0.18],
              [0.62, 0.04],
            ],
            48,
          ),
          (p) => new Color(p.z > 0.05 ? '#8a68f0' : '#4a37a0'),
        ),
        lump(hoop(1.14, 0.035, 60), '#7dffb8', [0, 0, 0.04]),
        ...[0.7, 2.1, 4.2, 5.6].map((a) =>
          lump(box(0.34, 0.1, 0.06, 0.02), '#8f7ae0', [Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0.02], [0, 0.25, a]),
        ),
        lump(box(0.95, 0.72, 0.05, 0.02), '#5a3fae', [1.0, 0, 0.035]),
      ],
      MAT.metal,
    )
    this.lights = this.add(
      Array.from({ length: 14 }, (_, i) =>
        lump(ball(0.05, 8), i % 2 !== 0 ? '#7dffb8' : '#ffffff', [
          Math.cos((i / 14) * TAU) * 0.93,
          Math.sin((i / 14) * TAU) * 0.93,
          0.15,
        ]),
      ),
      MAT.glow,
    )
    this.swirl = this.keep(
      new ShaderMaterial({
        uniforms: { uClock: clock, ...this.swirlUniforms },
        vertexShader:
          'varying vec2 vU; void main(){ vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform float uClock, uOpen, uKick; varying vec2 vU; void main(){ float r = length(vU); if (r > 1.) discard; float a = atan(vU.y, vU.x); float sp = uClock * (4. + uKick * 6.);
        float s = .5 + .5 * sin(a * 3. + 9. * r + sp);
        float s2 = .5 + .5 * sin(a * 5. - 12. * log(r + .08) + uClock * 7.);
        float pull = pow(.5 + .5 * sin(a * 17. + r * 3. - uClock * 2.), 6.) * smoothstep(.95, .3, r);
        vec3 c = mix(vec3(.004, .025, .035), vec3(.25, 1.2, .7), s * smoothstep(0., .9, r) * (.4 + uOpen));
        c += vec3(.08, .7, .95) * s2 * (1. - r) * (1. - r) * (.3 + uOpen * .7) * smoothstep(.04, .3, r);
        c += vec3(.5, 1., .8) * pull * .5 * (.4 + uOpen);
        c *= .12 + .88 * smoothstep(.0, .24, r);
        c += vec3(.3, 1., .6) * uOpen * exp(-r * 4.) * .6 + vec3(.5, 1., .8) * smoothstep(.8, .98, r) * (.3 + .7 * uKick);
        c += vec3(.8, 1., .9) * uKick * (exp(-r * r * 3.) + .3);
        gl_FragColor = vec4(c, 1.); }`,
      }),
    )
    const hole = new Mesh(this.keep(new PlaneGeometry(1.3, 1.3)), this.swirl)
    hole.position.z = 0.085
    this.root.add(hole)
    // Their drawing. It says the part is theirs. Check the revision.
    const board = new Group()
    const side = 0.95
    board.position.set(-0.25, side, 0)
    this.root.add(board)
    this.add(
      [
        lump(rod(0.03, 1.1), '#8f7ae0', [-0.075, 0, 0.5]),
        lump(box(0.05, 1.06, 0.76, 0.02), '#2a1f55', [-0.03, 0, 1.12]),
      ],
      MAT.metal,
      board,
    )
    const sheet = this.plate(
      canvasTexture(420, 300, (g) => {
        g.fillStyle = '#eafff2'
        g.fillRect(0, 0, 420, 300)
        g.strokeStyle = g.fillStyle = '#1f6b4a'
        g.lineWidth = 4
        g.strokeRect(10, 10, 400, 280)
        g.strokeRect(210, 190, 200, 100)
        fit(g, partName.toUpperCase().slice(0, 22), 18, 18, 384, 44, FONT)
        g.fillStyle = '#d2342a'
        fit(g, 'PROPERTY OF US', 24, 84, 372, 70, FONT)
        g.fillStyle = '#1f6b4a'
        fit(g, 'REV: ALL OF THEM', 216, 196, 188, 40, FONT)
        fit(g, 'APPROVED BY: US', 216, 242, 188, 40, FONT)
        // The part, as they see it.
        g.lineWidth = 5
        g.strokeRect(50, 190, 80, 70)
        g.beginPath()
        g.arc(90, 225, 22, 0, 7)
        g.moveTo(130, 190)
        g.lineTo(160, 170)
        g.lineTo(160, 240)
        g.lineTo(130, 260)
        g.stroke()
      }),
      1,
      0.71,
      board,
    )
    sheet.position.set(0.005, 0, 1.12)
    sheet.rotation.set(Math.PI / 2, Math.PI / 2, 0)
  }
  /** Somebody steps out: a flash. */
  kick(power = 1) {
    this.swirlUniforms.uKick.value = Math.min(1.6, this.swirlUniforms.uKick.value + 0.5 * power)
  }
  update(open: number) {
    this.swirlUniforms.uKick.value *= 0.88
    this.swirlUniforms.uOpen.value += (open - this.swirlUniforms.uOpen.value) * 0.1
    this.lights.rotation.z = clock.value * 0.8
  }
}

/** Datum A. Everything is measured from here, so it had better stay where it is. */
export class Base extends Thing {
  private readonly flag = new Group()
  private readonly dome: ShaderMaterial
  private readonly domeUniforms = { uLife: { value: 1 }, uHit: { value: 0 } }
  private hurt = 0
  private life = 1
  readonly route: Route
  constructor(route: Route) {
    super()
    this.route = route
    const { u, count } = route
    const k = count - 1
    this.root.position.copy(route.p[k]!)
    this.root.quaternion.copy(stand(route.n[k]!, route.t[k]!.clone().negate()))
    this.root.scale.setScalar(u)
    this.add(
      [
        lump(
          lathe(
            [
              [0.02, -0.3],
              [1.12, -0.3],
              [1.12, 0.06],
              [1.0, 0.14],
              [0.02, 0.14],
            ],
            8,
          ),
          '#d99a2b',
        ),
        lump(
          lathe(
            [
              [0.02, 0.14],
              [0.62, 0.14],
              [0.56, 0.34],
              [0.02, 0.34],
            ],
            8,
          ),
          '#f3c25a',
        ),
        ...Array.from({ length: 8 }, (_, i) =>
          lump(rod(0.05, 0.12, 0.05, 6), '#ffe9a8', [
            Math.cos((i + 0.5) * (TAU / 8)) * 0.92,
            Math.sin((i + 0.5) * (TAU / 8)) * 0.92,
            0.18,
          ]),
        ),
      ],
      MAT.metal,
    )
    // Four little towers with somebody's name on.
    this.add(
      [0, 1, 2, 3].flatMap((i) => {
        const a = (i + 0.5) * (TAU / 4)
        const at: XYZ = [Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0]
        return [
          lump(rod(0.15, 0.62, 0.12, 6), '#27406e', [at[0], at[1], 0.42]),
          lump(cone(0.18, 0.24, 6), '#35c9ff', [at[0], at[1], 0.85]),
        ]
      }),
      MAT.paint,
    )
    this.add(
      [0, 1, 2, 3].map((i) =>
        lump(ball(0.045, 8), '#ffffff', [
          Math.cos((i + 0.5) * (TAU / 4)) * 0.86,
          Math.sin((i + 0.5) * (TAU / 4)) * 0.86,
          1.0,
        ]),
      ),
      MAT.glow,
    )
    this.add([lump(rod(0.035, 1.5), '#c9d2ea', [0, 0, 1.0])], MAT.metal)
    // The symbol: a box with an A in it, on its triangle.
    const face = (g: CanvasRenderingContext2D) => {
      g.fillStyle = '#ffd34d'
      g.fillRect(0, 0, 256, 256)
      g.fillStyle = '#10162e'
      g.fillRect(16, 16, 224, 224)
      g.fillStyle = '#ffd34d'
      fit(g, 'A', 30, 20, 196, 220, FONT)
    }
    this.flag.position.z = 1.95
    this.root.add(this.flag)
    const map = this.keep(canvasTexture(256, 256, face))
    const cube = new Mesh(this.keep(box(0.62, 0.62, 0.62)), this.keep(new MeshBasicMaterial({ map })))
    // The letter stands the right way up on every side.
    const uv = cube.geometry.getAttribute('uv')
    for (const f of [0, 1]) {
      for (let i = 0; i < 4; i++) {
        const j = f * 4 + i
        const [a, b] = [uv.getX(j), uv.getY(j)]
        uv.setXY(j, f !== 0 ? b : 1 - b, f !== 0 ? 1 - a : a)
      }
    }
    for (let i = 8; i < 12; i++) {
      uv.setXY(i, 1 - uv.getX(i), 1 - uv.getY(i))
    }
    this.flag.add(cube)
    this.dome = this.keep(
      new ShaderMaterial({
        uniforms: { uClock: clock, ...this.domeUniforms },
        vertexShader:
          'varying vec3 vN, vV, vP; void main(){ vP = position; vec4 q = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -q.xyz; gl_Position = projectionMatrix * q; }',
        fragmentShader: `uniform float uClock, uLife, uHit; varying vec3 vN, vV, vP;
        void main(){ float f = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.); vec2 h = vec2(atan(vP.y, vP.x) * 5., vP.z * 9.); float hex = abs(sin(h.x) * sin(h.y + h.x * .5));
          float crack = step(uLife, .5 + .5 * sin(h.x * 3.1 + 4. * sin(h.y * 2.3))) * step(.93, fract(h.x * 1.7 + sin(h.y * 4.) * .3)); vec3 c = mix(vec3(1., .22, .12), vec3(.2, .8, 1.), smoothstep(.15, .7, uLife));
          gl_FragColor = vec4(c * (f * 1.1 + .05 + hex * .05 + uHit * .8) + vec3(1., .5, .3) * crack * .8, 1.); }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
      }),
    )
    const shell = new Mesh(
      this.keep(new SphereGeometry(1.18, 40, 18, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2)),
      this.dome,
    )
    shell.renderOrder = 7
    this.root.add(shell)
    const beam = new Mesh(
      this.keep(new CylinderGeometry(0.16, 0.3, 9, 20, 1, true).rotateX(Math.PI / 2).translate(0, 0, 6.6)),
      this.keep(
        new ShaderMaterial({
          vertexShader:
            'varying float vZ; varying vec3 vN, vV; void main(){ vZ = uv.y; vec4 q = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -q.xyz; gl_Position = projectionMatrix * q; }',
          fragmentShader:
            'varying float vZ; varying vec3 vN, vV; void main(){ float e = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(1., .78, .3) * e * e * (1. - vZ) * .42, 1.); }',
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
          side: DoubleSide,
        }),
      ),
    )
    beam.renderOrder = 7
    this.root.add(beam)
  }
  hit() {
    this.hurt = 1
  }
  update(dt: number, lives: number) {
    this.hurt = Math.max(0, this.hurt - dt * 1.6)
    this.life += (lives - this.life) * Math.min(1, dt * 4)
    this.domeUniforms.uLife.value = this.life
    this.domeUniforms.uHit.value = this.hurt
    this.flag.rotation.z += dt * (0.5 + this.hurt * 7)
    this.flag.position.z = 1.95 + Math.sin(clock.value * 1.5) * 0.06
    this.root.position.copy(this.route.p[this.route.count - 1]!)
    if (this.hurt > 0) {
      this.root.position.addScaledVector(
        this.route.b[this.route.count - 1]!,
        Math.sin(clock.value * 60) * this.hurt * 0.07 * this.route.u,
      )
    }
  }
}

/** Honest Uncle Clearance, and everything he had yesterday. */
export class Van extends Thing {
  private readonly man = new Group()
  private readonly arms: Array<Group> = []
  private readonly hat: Mesh
  private readonly jaw: Mesh
  private readonly brow: Mesh
  private readonly shutter: Mesh
  private readonly float = new Group()
  private shut = 0
  /** Seconds he goes on talking, being offended, and waving. */
  talk = 0
  sulk = 0
  joy = 0
  readonly mouth = new Vector3()
  readonly route: Route
  constructor(route: Route) {
    super()
    this.route = route
    const { u, van } = route
    this.root.position.copy(van.p)
    this.root.quaternion.copy(stand(van.n, van.f))
    this.root.scale.setScalar(u * 0.92)
    const cream = '#f6e7c1'
    const teal = '#1f9a94'
    const rust = '#c2542c'
    // The side with the hatch faces the road; it drives along y.
    this.add(
      [
        lump(box(0.86, 1.86, 0.42, 0.1), teal, [0, 0, 0.42]),
        lump(box(0.84, 1.3, 0.14, 0.04), cream, [0, -0.24, 0.66]),
        lump(box(0.12, 1.3, 0.62, 0.03), cream, [-0.36, -0.24, 0.98]),
        lump(box(0.82, 0.12, 0.62, 0.03), cream, [0, -0.86, 0.98]),
        lump(box(0.82, 0.1, 0.62, 0.03), cream, [0, 0.4, 0.98]),
        lump(box(0.9, 1.42, 0.1, 0.05), teal, [0, -0.23, 1.32]),
        lump(box(0.8, 0.44, 0.4, 0.12), teal, [0, 0.64, 0.8]),
        lump(box(0.7, 0.05, 0.26, 0.03), '#9fe6ff', [0, 0.86, 0.86], [0.25, 0, 0]),
        lump(box(0.82, 0.24, 0.22, 0.03), '#9fe6ff', [0, 0.64, 0.88]),
        // Some rust, and a door from another van.
        lump(box(0.05, 0.4, 0.34, 0.02), rust, [0.41, 0.6, 0.46]),
        lump(box(0.05, 0.2, 0.1, 0.02), rust, [0.415, -0.7, 0.3]),
        // The counter.
        lump(box(0.3, 1.2, 0.05, 0.02), '#8a5a33', [0.5, -0.24, 0.73]),
        lump(box(0.06, 1.72, 0.09, 0.02), '#d7dcea', [0.42, 0, 0.24]),
        lump(box(0.06, 1.72, 0.09, 0.02), '#d7dcea', [-0.42, 0, 0.24]),
        lump(ball(0.07, 10), '#fff3b0', [0.26, 0.93, 0.5], [0, 0, 0], [1, 0.5, 1]),
        lump(ball(0.07, 10), '#fff3b0', [-0.26, 0.93, 0.5], [0, 0, 0], [1, 0.5, 1]),
      ],
      MAT.paint,
    )
    this.add([lump(box(0.6, 1.2, 0.5), '#2b1c18', [-0.04, -0.24, 0.98])], MAT.velvet)
    this.add(
      (
        [
          [-1, 0.58],
          [1, 0.58],
          [-1, -0.56],
          [1, -0.56],
        ] as const
      ).flatMap(([x, y]) => [
        lump(rod(0.2, 0.14, 0.2, 22), '#1a1c28', [x * 0.36, y, 0.19], [0, Math.PI / 2, 0]),
        lump(rod(0.1, 0.16, 0.1, 12), '#d7dcea', [x * 0.365, y, 0.19], [0, Math.PI / 2, 0]),
      ]),
      MAT.paint,
    )
    // An awning, striped, held up by optimism.
    this.add(
      Array.from({ length: 8 }, (_, i) =>
        lump(
          box(0.3, 0.17, 0.03, 0.01),
          i % 2 !== 0 ? '#e8dcc2' : '#d23a30',
          [0.58, -0.84 + i * 0.17, 1.24],
          [0, 0.4, 0],
        ),
      ),
      MAT.paint,
    )
    // Stock, on the roof. None of it has a name yet.
    const heap = this.float
    this.root.add(heap)
    this.add(
      [
        lump(hoop(0.15, 0.05, 24), '#c9d2ea', [-0.22, -0.74, 1.5], [0.5, 0.3, 0]),
        lump(rod(0.06, 0.4, 0.06, 8), '#ffc24d', [-0.3, -0.42, 1.43], [1.4, 0, 0.2]),
        lump(
          wire(
            [
              [-0.34, -0.7, 1.4],
              [-0.3, -0.66, 1.75],
              [-0.16, -0.5, 1.72],
              [-0.12, -0.4, 1.4],
            ],
            0.02,
            24,
          ),
          '#c8452f',
        ),
        // On the counter: samples. Nobody has asked what of.
        lump(rod(0.05, 0.12, 0.03, 6), '#ff5bb8', [0.54, -0.66, 0.82]),
        lump(ball(0.06, 12), '#2ff0cf', [0.54, -0.44, 0.82]),
        lump(box(0.1, 0.1, 0.1, 0.01), '#ffc24d', [0.54, -0.2, 0.81], [0, 0, 0.5]),
        lump(hoop(0.05, 0.02, 16), '#9a7dff', [0.54, 0.02, 0.82], [0, Math.PI / 2, 0]),
        lump(cone(0.05, 0.13, 8), '#ff6a3a', [0.54, 0.2, 0.82]),
      ],
      MAT.metal,
      heap,
    )
    this.add(
      [
        lump(box(0.24, 0.2, 0.18, 0.03), '#a9713d', [-0.24, -0.62, 1.44], [0, 0, 0.3]),
        lump(hoop(0.27, 0.035, 28), '#0f6b66', [-0.06, 0.02, 1.38]),
      ],
      MAT.paint,
    )
    this.add(
      Array.from({ length: 9 }, (_, i) =>
        lump(ball(0.035, 8), `#${HUES[i % 8]!.getHexString()}`, [
          0.73,
          -0.86 + i * 0.155,
          1.15 - Math.sin((i / 8) * Math.PI) * 0.09,
        ]),
      ),
      MAT.glow,
    )
    const sign = this.plate(
      canvasTexture(1024, 256, (g) => {
        g.fillStyle = '#ffd34d'
        g.fillRect(0, 0, 1024, 256)
        g.fillStyle = '#b3241a'
        g.fillRect(12, 12, 1000, 232)
        g.fillStyle = '#fff6e0'
        fit(g, 'HONEST UNCLE CLEARANCE', 34, 22, 956, 122, FONT)
        g.fillStyle = '#ffd34d'
        fit(g, 'IF IT EXISTS, I HAD IT YESTERDAY', 34, 146, 956, 84, FONT)
      }),
      1.66,
      0.42,
    )
    sign.position.set(0.48, -0.02, 1.57)
    sign.rotation.set(Math.PI / 2, Math.PI / 2 - 0.3, 0)

    // The man himself. The coat has more pockets inside than out.
    this.man.scale.setScalar(1.5)
    this.root.add(this.man)
    const skin = '#e2a578'
    this.add(
      [
        lump(
          lathe(
            [
              [0.02, 0],
              [0.2, 0],
              [0.17, 0.24],
              [0.1, 0.32],
              [0.02, 0.34],
            ],
            18,
          ),
          '#6b4a2b',
        ),
        lump(box(0.04, 0.09, 0.26, 0.01), '#ffd9f2', [0.17, 0, 0.16]),
        lump(cone(0.035, 0.18, 6), '#e4483c', [0.2, 0, 0.18], [Math.PI, 0, 0]),
        lump(ball(0.145, 20), skin, [0.01, 0, 0.44], [0, 0, 0], [0.95, 0.95, 1.05]),
        lump(ball(0.05, 12), '#d4875c', [0.155, 0, 0.44]),
        lump(ball(0.036, 10), '#ffffff', [0.125, 0.052, 0.485]),
        lump(ball(0.036, 10), '#ffffff', [0.125, -0.052, 0.485]),
        lump(ball(0.017, 8), '#111111', [0.158, 0.048, 0.485]),
        lump(ball(0.017, 8), '#111111', [0.158, -0.056, 0.485]),
        // A moustache of the old school.
        ...[-1, 1].map((s) =>
          lump(
            wire(
              [
                [0.15, s * 0.01, 0.4],
                [0.15, s * 0.08, 0.385],
                [0.12, s * 0.15, 0.41],
                [0.1, s * 0.17, 0.46],
              ],
              0.026,
              14,
            ),
            '#3a2414',
          ),
        ),
        lump(ball(0.045, 8), skin, [-0.01, 0.14, 0.44]),
        lump(ball(0.045, 8), skin, [-0.01, -0.14, 0.44]),
      ],
      MAT.paint,
      this.man,
    )
    this.jaw = this.add(
      [
        lump(ball(0.05, 12), '#5a1410', [0.13, 0, 0.352], [0, 0, 0], [0.5, 1.1, 0.7]),
        lump(ball(0.014, 6), '#ffd34d', [0.155, 0.02, 0.365]),
      ],
      MAT.paint,
      this.man,
    )
    this.brow = this.add(
      [
        lump(box(0.03, 0.09, 0.022, 0.008), '#3a2414', [0.135, 0.055, 0.54]),
        lump(box(0.03, 0.09, 0.022, 0.008), '#3a2414', [0.135, -0.055, 0.54]),
      ],
      MAT.paint,
      this.man,
    )
    this.hat = this.add(
      [
        lump(rod(0.13, 0.12, 0.12, 20), '#8a2f52', [0, 0, 0.06]),
        lump(rod(0.22, 0.02, 0.22, 24), '#8a2f52'),
        lump(rod(0.134, 0.035, 0.134, 20), '#ffd34d', [0, 0, 0.03]),
        lump(
          wire(
            [
              [0, 0.12, 0.04],
              [-0.05, 0.16, 0.14],
              [-0.12, 0.14, 0.2],
            ],
            0.014,
            10,
          ),
          '#2ff0cf',
        ),
      ],
      MAT.velvet,
      this.man,
      [0, 0, 0.555],
    )
    for (const s of [-1, 1]) {
      const g = new Group()
      g.position.set(0.02, s * 0.17, 0.26)
      this.man.add(g)
      this.add(
        [
          lump(pill(0.045, 0.16), '#6b4a2b', [0.07, 0, -0.04], [0, 1.1, 0]),
          lump(ball(0.045, 10), skin, [0.19, 0, -0.08]),
          lump(ball(0.02, 8), '#ffd34d', [0.215, s * 0.02, -0.06]),
        ],
        MAT.paint,
        g,
      )
      this.arms.push(g)
    }
    // The lid of the roof hatch, hinged at the back.
    this.shutter = this.add(
      [
        lump(rod(0.29, 0.04, 0.29, 28), '#0f6b66', [0.29, 0, 0]),
        lump(hoop(0.09, 0.018, 16), '#ffd34d', [0.42, 0, 0.03], [0, Math.PI / 2, 0]),
        lump(box(0.3, 0.12, 0.012, 0.004), '#fff6e0', [0.3, 0, -0.025]),
      ],
      MAT.paint,
      this.root,
      [-0.35, 0.02, 1.4],
    )
  }
  update(dt: number) {
    const t = clock.value
    this.talk = Math.max(0, this.talk - dt)
    this.sulk = Math.max(0, this.sulk - dt)
    this.joy = Math.max(0, this.joy - dt)
    const on = this.talk > 0 ? 1 : 0
    this.jaw.scale.z = 0.35 + on * (0.5 + 0.7 * Math.abs(Math.sin(t * 13) * Math.sin(t * 5.3)))
    this.man.rotation.z = Math.sin(t * 0.8) * 0.2 + on * Math.sin(t * 3) * 0.12
    // Sold something back? He is closed. Entirely.
    this.shut += ((this.sulk > 0.3 ? 1 : 0) - this.shut) * Math.min(1, dt * (this.sulk > 0.3 ? 11 : 6))
    this.man.position.set(
      -0.06,
      0.02,
      1.24 - this.shut * 0.95 + Math.abs(Math.sin(t * (this.joy !== 0 ? 9 : 1.6))) * (this.joy !== 0 ? 0.1 : 0.015),
    )
    this.man.visible = this.shut < 0.93
    this.brow.position.z = on * 0.02 * Math.sin(t * 7) + (this.sulk !== 0 ? -0.03 : 0)
    this.hat.position.z = 0.555 + clamp(this.joy, 0, 1) * 0.16 * Math.abs(Math.sin(t * 6))
    this.arms.forEach((a, i) => {
      const s = i !== 0 ? 1 : -1
      a.rotation.y = -0.2 - on * (0.5 + 0.5 * Math.sin(t * 5 + i * 2)) - this.joy * 0.9
      a.rotation.z = s * (0.25 + on * 0.4 * Math.sin(t * 4 + i))
    })
    this.shutter.rotation.y =
      -2.0 * (1 - this.shut * this.shut) + (this.sulk > 0 ? Math.max(0, Math.sin(t * 11)) * -0.06 : 0)
    this.float.position.z = Math.sin(t * 2) * 0.004
    this.root.updateWorldMatrix(false, false)
    this.mouth.set(-0.06, 0.02, 2.4).applyMatrix4(this.root.matrixWorld)
  }
}
