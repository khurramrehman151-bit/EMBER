import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {CatBreedConfig, CAT_BREEDS, CatBreedId} from './types';

export interface CatRenderState {
  screenX: number; // in 960x540 logical space
  screenY: number; // foot ground Y in 960x540 logical space
  logicalW: number;
  logicalH: number;
  speed: number;
  onGround: boolean;
  vy: number;
  sliding: boolean;
  ducking: boolean;
  squash: number;
  jumps: number;
  invulnerable: boolean;
  shield: boolean;
  timeMs: number;
  visible: boolean;
  showcaseMode: boolean; // gently angled 3/4 view when selecting cat in menu
  keyLightColor: number;
  rimLightColor: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  ambientBoost: number; // brighter eyes/rim at night
  hitFlash: number; // 0..1 brief red/white hit impulse
  attackImpulse: number; // 0..1 weapon cast lunge & paw swipe
  dashActive: boolean; // blazing Ash Dash sprint pose
  celebrateImpulse: number; // 0..1 joyful checkpoint / round clear bounce
  lightningFlash: number; // 0..1 dramatic white rim highlight on lightning
}

interface LegRig {
  upper: THREE.Group;
  lower: THREE.Group;
  phaseOffset: number;
  isFront: boolean;
  isRight: boolean;
}

const _colorTmp = new THREE.Color();

function createFurTexture(breed: CatBreedConfig): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;

  g.fillStyle = breed.furBase;
  g.fillRect(0, 0, 512, 512);

  // Subtle vertical fur grain
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const len = 6 + Math.random() * 14;
    g.strokeStyle =
      i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (Math.random() - 0.5) * 4, y + len);
    g.stroke();
  }

  if (breed.pattern === 'tabby') {
    g.fillStyle = breed.furSecondary;
    for (let x = 24; x < 512; x += 62) {
      g.beginPath();
      g.moveTo(x, 0);
      g.bezierCurveTo(x + 18, 130, x - 14, 240, x + 8, 360);
      g.lineTo(x + 28, 360);
      g.bezierCurveTo(x + 6, 240, x + 36, 130, x + 22, 0);
      g.closePath();
      g.globalAlpha = 0.62;
      g.fill();
    }
    g.globalAlpha = 1;
  } else if (breed.pattern === 'silver') {
    g.fillStyle = breed.furSecondary;
    g.globalAlpha = 0.25;
    for (let x = 0; x < 512; x += 48) {
      g.fillRect(x, 0, 14, 512);
    }
    g.globalAlpha = 1;
  } else if (breed.pattern === 'calico') {
    const patches = [
      {x: 90, y: 120, r: 95, col: breed.furSecondary},
      {x: 340, y: 90, r: 110, col: breed.furPoints},
      {x: 240, y: 270, r: 85, col: breed.furSecondary},
      {x: 420, y: 310, r: 92, col: breed.furPoints},
      {x: 110, y: 380, r: 80, col: breed.furPoints},
      {x: 310, y: 420, r: 70, col: breed.furSecondary},
    ];
    for (const p of patches) {
      g.fillStyle = p.col;
      g.beginPath();
      g.ellipse(p.x, p.y, p.r, p.r * 0.72, p.x * 0.01, 0, Math.PI * 2);
      g.fill();
    }
  } else if (breed.pattern === 'siamese') {
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, breed.furSecondary);
    grad.addColorStop(0.5, breed.furBase);
    grad.addColorStop(1, breed.furBelly);
    g.fillStyle = grad;
    g.globalAlpha = 0.55;
    g.fillRect(0, 0, 512, 512);
    g.globalAlpha = 1;
  } else {
    // solid sleek panther coat sheen
    const grad = g.createRadialGradient(256, 180, 20, 256, 256, 280);
    grad.addColorStop(0, 'rgba(90,82,102,0.22)');
    grad.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 512);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createScarfTexture(color: string, highlight: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = highlight;
  g.globalAlpha = 0.45;
  for (let x = 0; x < 256; x += 24) {
    g.fillRect(x, 0, 8, 128);
  }
  g.globalAlpha = 0.25;
  g.fillStyle = '#000';
  for (let y = 0; y < 128; y += 10) {
    g.fillRect(0, y, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export class EmberCat3D {
  public readonly isSoftwareGl: boolean;
  public readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly catRoot: THREE.Group;
  private readonly bodyPivot: THREE.Group;
  private readonly headGroup: THREE.Group;
  private readonly tailSegments: THREE.Group[] = [];
  private readonly scarfSegments: THREE.Group[] = [];
  private readonly legs: LegRig[] = [];
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly eyeLeft: THREE.Mesh;
  private readonly eyeRight: THREE.Mesh;
  private readonly shieldBubble: THREE.Mesh;
  private readonly shieldRing: THREE.Mesh;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly groundBounce: THREE.PointLight;
  private readonly furMat: THREE.MeshStandardMaterial;
  private readonly pointMat: THREE.MeshStandardMaterial;
  private readonly bellyMat: THREE.MeshStandardMaterial;
  private readonly earInnerMat: THREE.MeshStandardMaterial;
  private readonly noseMat: THREE.MeshStandardMaterial;
  private readonly scarfMat: THREE.MeshStandardMaterial;
  private readonly tailTipMat: THREE.MeshStandardMaterial;
  private readonly leftEarGroup: THREE.Group;
  private readonly rightEarGroup: THREE.Group;
  private readonly pmremTarget: THREE.WebGLRenderTarget;

  private currentBreedId: CatBreedId = 'ember';
  private furTex: THREE.CanvasTexture;
  private scarfTex: THREE.CanvasTexture;
  private runPhase = 0;
  private smoothedYaw = 0;
  private smoothedScaleX = 1;
  private smoothedScaleY = 1;
  private smoothedTilt = 0;
  private jumpFlip = 0;
  private lastJumps = 0;
  private blinkTimer = 2.6;
  private nextBlink = 3.2;
  private contextLost = false;
  private disposed = false;
  private readonly onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };
  private readonly onContextRestored = () => {
    this.contextLost = false;
  };

  constructor(mount: HTMLElement) {
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
      premultipliedAlpha: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.enabled = false;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.pointerEvents = 'none';
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
    mount.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.pmremTarget.texture;
    pmrem.dispose();

    // Camera matched to 960x540 logical units:
    // We place cat at z = 0, use fov=34 and compute camera distance so exact pixel->world mapping is linear
    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 100);
    this.camera.position.set(0, 0, 14);
    this.camera.lookAt(0, 0, 0);

    // Three-point + hemisphere studio rig dynamically tinted by round & time-of-day
    this.hemiLight = new THREE.HemisphereLight(0xffcfb0, 0x261215, 1.1);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffd29d, 2.2);
    this.keyLight.position.set(5, 6, 7);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xff7d45, 2.8);
    this.rimLight.position.set(-4, 4, -5);
    this.scene.add(this.rimLight);

    this.fillLight = new THREE.DirectionalLight(0x8aa8c8, 0.9);
    this.fillLight.position.set(-3, 1.5, 6);
    this.scene.add(this.fillLight);

    this.groundBounce = new THREE.PointLight(0xff8e42, 1.2, 8, 2);
    this.groundBounce.position.set(0, -1.2, 2);
    this.scene.add(this.groundBounce);

    const breed = CAT_BREEDS[0];
    this.furTex = createFurTexture(breed);
    this.furTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.scarfTex = createScarfTexture(breed.scarfColor, breed.scarfHighlight);
    this.scarfTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    // Distinct PBR materials with varied roughness
    this.furMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.furTex,
      roughness: 0.86,
      metalness: 0.02,
    });
    this.pointMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(breed.furPoints),
      roughness: 0.9,
      metalness: 0.02,
    });
    this.bellyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(breed.furBelly),
      roughness: 0.92,
      metalness: 0.0,
    });
    this.earInnerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(breed.earInner),
      roughness: 0.65,
      metalness: 0.0,
    });
    this.noseMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(breed.nose),
      roughness: 0.3,
      metalness: 0.08,
    });
    this.scarfMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.scarfTex,
      roughness: 0.72,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    this.tailTipMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(breed.tailTip),
      roughness: 0.88,
      metalness: 0.0,
    });
    this.eyeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(breed.eyeColor),
      emissive: new THREE.Color(breed.eyeGlow),
      emissiveIntensity: 1.65,
      roughness: 0.14,
      metalness: 0.05,
    });
    const pupilMat = new THREE.MeshStandardMaterial({
      color: 0x0c0605,
      roughness: 0.08,
      metalness: 0.1,
    });
    const whiskerMat = new THREE.MeshStandardMaterial({
      color: 0xfff0e0,
      roughness: 0.45,
      metalness: 0.0,
      transparent: true,
      opacity: 0.72,
    });
    const darkPadMat = new THREE.MeshStandardMaterial({
      color: 0x261816,
      roughness: 0.52,
      metalness: 0.02,
    });

    // Root pivoted at bottom-center (feet touch y = 0)
    this.catRoot = new THREE.Group();
    this.scene.add(this.catRoot);

    this.bodyPivot = new THREE.Group();
    this.bodyPivot.position.set(0, 0.56, 0);
    this.catRoot.add(this.bodyPivot);

    // 1. Sculpted Torso (facing +X)
    const torsoGeo = new THREE.CapsuleGeometry(0.28, 0.52, 10, 18);
    torsoGeo.rotateZ(Math.PI / 2);
    const torso = new THREE.Mesh(torsoGeo, this.furMat);
    torso.scale.set(1.06, 0.94, 0.88);
    this.bodyPivot.add(torso);

    // Chest fluff & belly
    const chestGeo = new THREE.SphereGeometry(0.27, 16, 14);
    const chest = new THREE.Mesh(chestGeo, this.bellyMat);
    chest.position.set(0.25, -0.04, 0);
    chest.scale.set(0.95, 0.92, 0.8);
    this.bodyPivot.add(chest);

    const bellyGeo = new THREE.SphereGeometry(0.24, 14, 12);
    const belly = new THREE.Mesh(bellyGeo, this.bellyMat);
    belly.position.set(0.0, -0.14, 0);
    belly.scale.set(1.6, 0.56, 0.72);
    this.bodyPivot.add(belly);

    // Haunch rounding
    const haunchGeo = new THREE.SphereGeometry(0.27, 14, 12);
    const haunch = new THREE.Mesh(haunchGeo, this.furMat);
    haunch.position.set(-0.27, 0.02, 0);
    haunch.scale.set(0.98, 0.95, 0.88);
    this.bodyPivot.add(haunch);

    // 2. Head Group
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0.45, 0.25, 0);
    this.bodyPivot.add(this.headGroup);

    // Neck bridge
    const neckGeo = new THREE.CylinderGeometry(0.16, 0.22, 0.24, 12);
    neckGeo.rotateZ(-0.55);
    const neck = new THREE.Mesh(neckGeo, this.furMat);
    neck.position.set(-0.1, -0.12, 0);
    this.headGroup.add(neck);

    // Cranium
    const headGeo = new THREE.SphereGeometry(0.275, 18, 16);
    const head = new THREE.Mesh(headGeo, this.furMat);
    head.scale.set(1.06, 0.96, 1.0);
    this.headGroup.add(head);

    // Cheek puffs
    const cheekGeo = new THREE.SphereGeometry(0.12, 12, 10);
    const cheekL = new THREE.Mesh(cheekGeo, this.bellyMat);
    cheekL.position.set(0.14, -0.07, 0.14);
    cheekL.scale.set(1.1, 0.85, 0.82);
    this.headGroup.add(cheekL);

    const cheekR = cheekL.clone();
    cheekR.position.z = -0.14;
    this.headGroup.add(cheekR);

    // Muzzle / Snout
    const muzzleGeo = new THREE.SphereGeometry(0.12, 12, 10);
    const muzzle = new THREE.Mesh(muzzleGeo, this.pointMat);
    muzzle.position.set(0.24, -0.06, 0);
    muzzle.scale.set(1.05, 0.72, 0.95);
    this.headGroup.add(muzzle);

    // Nose
    const noseGeo = new THREE.ConeGeometry(0.044, 0.06, 3);
    noseGeo.rotateZ(-Math.PI / 2);
    noseGeo.rotateX(Math.PI / 6);
    const nose = new THREE.Mesh(noseGeo, this.noseMat);
    nose.position.set(0.355, -0.025, 0);
    this.headGroup.add(nose);

    // Ears (beveled triangular silhouette with inner recess)
    const earShape = new THREE.Shape();
    earShape.moveTo(-0.085, 0);
    earShape.quadraticCurveTo(0, 0.24, 0.085, 0);
    earShape.closePath();

    const outerEarGeo = new THREE.ExtrudeGeometry(earShape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    outerEarGeo.center();

    const innerEarShape = new THREE.Shape();
    innerEarShape.moveTo(-0.048, -0.02);
    innerEarShape.quadraticCurveTo(0, 0.16, 0.048, -0.02);
    innerEarShape.closePath();
    const innerEarGeo = new THREE.ExtrudeGeometry(innerEarShape, {
      depth: 0.015,
      bevelEnabled: false,
    });
    innerEarGeo.center();

    this.leftEarGroup = new THREE.Group();
    this.leftEarGroup.position.set(-0.01, 0.28, 0.14);
    this.leftEarGroup.rotation.set(0.22, 0.3, 0.08);
    const earLOuter = new THREE.Mesh(outerEarGeo, this.pointMat);
    const earLInner = new THREE.Mesh(innerEarGeo, this.earInnerMat);
    earLInner.position.set(0.025, -0.01, 0.01);
    this.leftEarGroup.add(earLOuter, earLInner);
    this.headGroup.add(this.leftEarGroup);

    this.rightEarGroup = new THREE.Group();
    this.rightEarGroup.position.set(-0.01, 0.28, -0.14);
    this.rightEarGroup.rotation.set(-0.22, -0.3, 0.08);
    const earROuter = new THREE.Mesh(outerEarGeo, this.pointMat);
    const earRInner = new THREE.Mesh(innerEarGeo, this.earInnerMat);
    earRInner.position.set(0.025, -0.01, -0.01);
    this.rightEarGroup.add(earROuter, earRInner);
    this.headGroup.add(this.rightEarGroup);

    // Eyes with vertical feline pupils + specular gleam
    const eyeGeo = new THREE.SphereGeometry(0.072, 14, 12);
    const pupilGeo = new THREE.BoxGeometry(0.028, 0.095, 0.024);
    const glintGeo = new THREE.SphereGeometry(0.017, 8, 8);
    const glintMat = new THREE.MeshBasicMaterial({color: 0xffffff});

    this.eyeLeft = new THREE.Mesh(eyeGeo, this.eyeMat);
    this.eyeLeft.position.set(0.21, 0.055, 0.115);
    this.eyeLeft.scale.set(0.75, 1.08, 0.95);
    const pupilL = new THREE.Mesh(pupilGeo, pupilMat);
    pupilL.position.set(0.058, 0, 0.01);
    const glintL = new THREE.Mesh(glintGeo, glintMat);
    glintL.position.set(0.068, 0.028, 0.026);
    this.eyeLeft.add(pupilL, glintL);
    this.headGroup.add(this.eyeLeft);

    this.eyeRight = new THREE.Mesh(eyeGeo, this.eyeMat);
    this.eyeRight.position.set(0.21, 0.055, -0.115);
    this.eyeRight.scale.set(0.75, 1.08, 0.95);
    const pupilR = new THREE.Mesh(pupilGeo, pupilMat);
    pupilR.position.set(0.058, 0, -0.01);
    const glintR = new THREE.Mesh(glintGeo, glintMat);
    glintR.position.set(0.068, 0.028, -0.026);
    this.eyeRight.add(pupilR, glintR);
    this.headGroup.add(this.eyeRight);

    // Whiskers (3 per side)
    const whiskerGeo = new THREE.CylinderGeometry(0.005, 0.002, 0.28, 4);
    whiskerGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const w = new THREE.Mesh(whiskerGeo, whiskerMat);
        w.position.set(0.29, -0.04 - i * 0.024, side * 0.18);
        w.rotation.y = side * (0.28 + (i - 1) * 0.14);
        w.rotation.x = (i - 1) * 0.1;
        this.headGroup.add(w);
      }
    }

    // 3. Flowing Multi-Segment Scarf
    const collarGeo = new THREE.TorusGeometry(0.215, 0.062, 10, 22);
    collarGeo.rotateY(Math.PI / 2);
    const collar = new THREE.Mesh(collarGeo, this.scarfMat);
    collar.position.set(0.27, 0.13, 0);
    collar.rotation.z = -0.35;
    this.bodyPivot.add(collar);

    const scarfAnchor = new THREE.Group();
    scarfAnchor.position.set(0.18, 0.18, 0.12);
    this.bodyPivot.add(scarfAnchor);
    let parentScarf: THREE.Object3D = scarfAnchor;
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Group();
      const width = 0.15 - i * 0.008;
      const segGeo = new THREE.BoxGeometry(0.21, 0.036, width);
      segGeo.translate(-0.1, 0, 0);
      const mesh = new THREE.Mesh(segGeo, this.scarfMat);
      seg.add(mesh);
      if (i > 0) seg.position.set(-0.185, 0, 0);
      parentScarf.add(seg);
      this.scarfSegments.push(seg);
      parentScarf = seg;
    }

    // 4. Articulated 4 Legs
    const legSpecs: Array<{
      x: number;
      z: number;
      phase: number;
      isFront: boolean;
      isRight: boolean;
    }> = [
      {x: 0.25, z: 0.145, phase: 0, isFront: true, isRight: false},
      {x: 0.25, z: -0.145, phase: Math.PI * 0.45, isFront: true, isRight: true},
      {x: -0.25, z: 0.15, phase: Math.PI * 1.1, isFront: false, isRight: false},
      {x: -0.25, z: -0.15, phase: Math.PI * 1.55, isFront: false, isRight: true},
    ];

    const upperGeo = new THREE.CapsuleGeometry(0.072, 0.19, 6, 10);
    upperGeo.translate(0, -0.1, 0);
    const lowerGeo = new THREE.CapsuleGeometry(0.056, 0.2, 6, 10);
    lowerGeo.translate(0, -0.11, 0);
    const pawGeo = new THREE.SphereGeometry(0.068, 10, 8);

    for (const spec of legSpecs) {
      const upper = new THREE.Group();
      upper.position.set(spec.x, -0.08, spec.z);
      const upperMesh = new THREE.Mesh(upperGeo, this.furMat);
      upper.add(upperMesh);

      const lower = new THREE.Group();
      lower.position.set(0, -0.2, 0);
      const lowerMesh = new THREE.Mesh(lowerGeo, this.pointMat);
      const paw = new THREE.Mesh(pawGeo, this.pointMat);
      paw.position.set(0.032, -0.22, 0);
      paw.scale.set(1.25, 0.65, 0.92);
      const pad = new THREE.Mesh(pawGeo, darkPadMat);
      pad.position.set(0.032, -0.245, 0);
      pad.scale.set(0.95, 0.35, 0.72);
      lower.add(lowerMesh, paw, pad);
      upper.add(lower);

      this.bodyPivot.add(upper);
      this.legs.push({
        upper,
        lower,
        phaseOffset: spec.phase,
        isFront: spec.isFront,
        isRight: spec.isRight,
      });
    }

    // 5. Curved Articulated Tail
    const tailAnchor = new THREE.Group();
    tailAnchor.position.set(-0.46, 0.08, 0);
    this.bodyPivot.add(tailAnchor);
    let parentTail: THREE.Object3D = tailAnchor;
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Group();
      const rad = 0.056 - i * 0.0055;
      const tailGeo = new THREE.CapsuleGeometry(rad, 0.14, 6, 8);
      tailGeo.translate(0, 0.09, 0);
      const mat = i >= 4 ? this.tailTipMat : this.furMat;
      const mesh = new THREE.Mesh(tailGeo, mat);
      seg.add(mesh);
      if (i > 0) seg.position.set(0, 0.155, 0);
      parentTail.add(seg);
      this.tailSegments.push(seg);
      parentTail = seg;
    }

    // 6. Shield Aura (3D crystalline shell + orbiting ring)
    const shieldGeo = new THREE.SphereGeometry(0.98, 22, 16);
    const shieldMat = new THREE.MeshPhysicalMaterial({
      color: 0x7acbff,
      emissive: 0x3b8ed9,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.22,
      roughness: 0.12,
      metalness: 0.1,
      depthWrite: false,
    });
    this.shieldBubble = new THREE.Mesh(shieldGeo, shieldMat);
    this.shieldBubble.position.set(0.05, 0.52, 0);
    this.shieldBubble.visible = false;
    this.catRoot.add(this.shieldBubble);

    const ringGeo = new THREE.TorusGeometry(1.06, 0.025, 8, 42);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x9ce0ff,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    this.shieldRing = new THREE.Mesh(ringGeo, ringMat);
    this.shieldRing.position.set(0.05, 0.52, 0);
    this.shieldRing.rotation.x = Math.PI * 0.42;
    this.shieldRing.visible = false;
    this.catRoot.add(this.shieldRing);

    this.applyBreed('ember');

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public applyBreed(id: CatBreedId): void {
    if (id === this.currentBreedId && this.furTex) return;
    this.currentBreedId = id;
    const breed = CAT_BREEDS.find((b) => b.id === id) || CAT_BREEDS[0];

    const newFurTex = createFurTexture(breed);
    newFurTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.furMat.map = newFurTex;
    this.furMat.needsUpdate = true;
    this.furTex.dispose();
    this.furTex = newFurTex;

    const newScarfTex = createScarfTexture(breed.scarfColor, breed.scarfHighlight);
    newScarfTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.scarfMat.map = newScarfTex;
    this.scarfMat.needsUpdate = true;
    this.scarfTex.dispose();
    this.scarfTex = newScarfTex;

    this.pointMat.color.set(breed.furPoints);
    this.bellyMat.color.set(breed.furBelly);
    this.earInnerMat.color.set(breed.earInner);
    this.noseMat.color.set(breed.nose);
    this.tailTipMat.color.set(breed.tailTip);
    this.eyeMat.color.set(breed.eyeColor);
    this.eyeMat.emissive.set(breed.eyeGlow);

    this.leftEarGroup.scale.setScalar(breed.earScale);
    this.rightEarGroup.scale.setScalar(breed.earScale);
    this.catRoot.scale.setScalar(breed.bodyScale);
  }

  public resize(width: number, height: number): void {
    if (this.disposed) return;
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  public updateAndRender(dt: number, s: CatRenderState): void {
    if (this.disposed || this.contextLost) return;
    if (!s.visible) {
      this.renderer.clear();
      return;
    }

    // Dynamic lighting tied to round + time-of-day + lightning flash
    this.keyLight.color.setHex(s.keyLightColor);
    this.keyLight.intensity = 2.2 + s.lightningFlash * 2.4;
    this.rimLight.color.setHex(s.lightningFlash > 0.25 ? 0xddeeff : s.rimLightColor);
    this.rimLight.intensity = 2.8 + s.lightningFlash * 3.0;
    this.hemiLight.color.setHex(s.hemiSkyColor);
    this.hemiLight.groundColor.setHex(s.hemiGroundColor);
    this.groundBounce.color.setHex(s.dashActive ? 0x88e8ff : s.rimLightColor);
    this.groundBounce.intensity = s.dashActive ? 2.6 : 1.2 + s.attackImpulse * 1.4;

    const nightEyeBoost = 1.45 + s.ambientBoost * 1.15 + s.attackImpulse * 1.4 + (s.dashActive ? 0.8 : 0);
    this.eyeMat.emissiveIntensity = nightEyeBoost;

    // Brief hit red emissive pulse on damage OR fiery/cyan energy pulse on attack/dash
    if (s.hitFlash > 0.01) {
      _colorTmp.setHex(0xff3030).multiplyScalar(s.hitFlash * 0.9);
      this.furMat.emissive.copy(_colorTmp);
    } else if (s.dashActive) {
      _colorTmp.setHex(0x3cb8e8).multiplyScalar(0.32 + Math.sin(s.timeMs * 0.025) * 0.08);
      this.furMat.emissive.copy(_colorTmp);
    } else if (s.attackImpulse > 0.02) {
      _colorTmp.setHex(0xff8c30).multiplyScalar(s.attackImpulse * 0.42);
      this.furMat.emissive.copy(_colorTmp);
    } else {
      this.furMat.emissive.setRGB(0, 0, 0);
    }

    // Blinking eyes
    this.blinkTimer += dt;
    let eyeScaleY = 1.08;
    if (this.blinkTimer > this.nextBlink) {
      const bt = this.blinkTimer - this.nextBlink;
      if (bt < 0.12) {
        eyeScaleY = 0.12;
      } else {
        this.blinkTimer = 0;
        this.nextBlink = 2.6 + Math.random() * 2.8;
      }
    }
    this.eyeLeft.scale.y = eyeScaleY;
    this.eyeRight.scale.y = eyeScaleY;

    // Map 960x540 logical screen coordinates directly into z = 0 plane of camera
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const viewH = 2 * Math.tan(fovRad / 2) * this.camera.position.z;
    const viewW = viewH * this.camera.aspect;

    // Keep consistent scale relative to logical 540px height
    const pxToWorld = viewH / s.logicalH;
    const catWorldScale = pxToWorld * 52; // matches ~52px tall cat silhouette on canvas
    const breed = CAT_BREEDS.find((b) => b.id === this.currentBreedId) || CAT_BREEDS[0];

    const worldX = ((s.screenX / s.logicalW) - 0.5) * viewW;
    const worldY = (0.5 - (s.screenY / s.logicalH)) * viewH;

    this.catRoot.position.set(worldX, worldY, 0);

    // Target pose transforms with breathing, attack stretch & dash streamline
    const breath = Math.sin(s.timeMs * 0.004) * 0.025;
    const attackStretch = s.attackImpulse * 0.14;
    const dashStretch = s.dashActive ? 0.18 : 0;
    const targetScaleX = s.sliding
      ? 1.24
      : s.ducking
        ? 1.12
        : 1 + s.squash * 0.42 + attackStretch + dashStretch;
    const targetScaleY = s.sliding
      ? 0.54
      : s.ducking
        ? 0.68
        : 1 - s.squash * 0.35 + breath - dashStretch * 0.35;
    this.smoothedScaleX = THREE.MathUtils.damp(this.smoothedScaleX, targetScaleX, 16, dt);
    this.smoothedScaleY = THREE.MathUtils.damp(this.smoothedScaleY, targetScaleY, 16, dt);

    const showcaseScale = s.showcaseMode ? 1.55 : 1;
    this.catRoot.scale.set(
      catWorldScale * breed.bodyScale * showcaseScale * this.smoothedScaleX,
      catWorldScale * breed.bodyScale * showcaseScale * this.smoothedScaleY,
      catWorldScale * breed.bodyScale * showcaseScale
    );

    // Slight dynamic yaw so user appreciates true 3D depth during run & showcase
    const targetYaw = s.showcaseMode
      ? -0.45 + Math.sin(s.timeMs * 0.0012) * 0.25
      : -0.2 + Math.sin(s.timeMs * 0.0022) * 0.05;
    this.smoothedYaw = THREE.MathUtils.damp(this.smoothedYaw, targetYaw, 6, dt);
    this.catRoot.rotation.y = this.smoothedYaw;

    // Double-jump somersault tuck
    if (s.jumps === 2 && this.lastJumps < 2) {
      this.jumpFlip = Math.PI * 2;
    }
    this.lastJumps = s.jumps;
    if (this.jumpFlip > 0.01) {
      this.jumpFlip = Math.max(0, this.jumpFlip - dt * 11.5);
    }

    // Body pitch tilt from vertical velocity, slide, dash, attack lunge, or hit recoil
    const targetTilt = s.sliding
      ? 0.22
      : s.dashActive
        ? -0.14
        : s.hitFlash > 0.15
          ? 0.34
          : s.attackImpulse > 0.08
            ? -0.2
            : !s.onGround
              ? THREE.MathUtils.clamp(-s.vy * 0.00055, -0.42, 0.35)
              : 0;
    this.smoothedTilt = THREE.MathUtils.damp(this.smoothedTilt, targetTilt, 12, dt);

    // Running gallop animation
    const speedFactor = (Math.max(s.speed, 320) / 460) * (s.dashActive ? 1.45 : 1);
    if (s.onGround && !s.sliding) {
      this.runPhase += dt * 13.5 * speedFactor;
    } else if (s.sliding) {
      this.runPhase += dt * 3;
    } else {
      this.runPhase += dt * 4.5;
    }

    const celebrateHop = Math.sin(s.celebrateImpulse * Math.PI) * 0.42;
    const bob = s.onGround && !s.sliding ? Math.abs(Math.sin(this.runPhase)) * 0.11 : 0;
    this.bodyPivot.position.y = (s.sliding ? 0.36 : 0.56) + bob + celebrateHop;
    this.bodyPivot.rotation.z = this.smoothedTilt - this.jumpFlip;

    // Head subtle counter-balance, attack forward jut, and alert ear twitch / pin-back
    this.headGroup.rotation.z =
      -this.smoothedTilt * 0.45 +
      Math.sin(this.runPhase * 2) * 0.03 +
      (s.celebrateImpulse > 0.1 ? 0.14 : 0);
    this.headGroup.rotation.y = s.showcaseMode
      ? 0.18 + Math.sin(s.timeMs * 0.0018) * 0.12
      : 0.08;
    const earPin = s.hitFlash * 0.65 + s.attackImpulse * 0.48 + (s.dashActive ? 0.38 : 0);
    const earTwitch = Math.sin(s.timeMs * 0.004) > 0.94 ? 0.12 : 0;
    this.leftEarGroup.rotation.x = 0.22 + earTwitch;
    this.leftEarGroup.rotation.z = 0.08 + earPin;
    this.rightEarGroup.rotation.z = 0.08 + earPin;

    // Leg articulation including attack front-paw swipe
    for (const leg of this.legs) {
      if (s.attackImpulse > 0.15 && leg.isFront && !leg.isRight) {
        leg.upper.rotation.z = 1.25 * s.attackImpulse;
        leg.lower.rotation.z = -0.35 * s.attackImpulse;
      } else if (s.sliding) {
        leg.upper.rotation.z = leg.isFront ? 1.1 : -1.05;
        leg.lower.rotation.z = leg.isFront ? -0.4 : 0.35;
      } else if (s.dashActive) {
        const p = this.runPhase + leg.phaseOffset;
        leg.upper.rotation.z = leg.isFront ? 0.65 + Math.sin(p) * 0.45 : -0.78 + Math.sin(p) * 0.45;
        leg.lower.rotation.z = leg.isFront ? -0.45 : 0.35;
      } else if (!s.onGround) {
        const stretch = s.vy < 0 ? 0.85 : -0.45;
        leg.upper.rotation.z = leg.isFront ? stretch : -stretch * 0.9;
        leg.lower.rotation.z = leg.isFront ? -0.5 : 0.45;
      } else {
        const p = this.runPhase + leg.phaseOffset;
        const swing = Math.sin(p) * 0.72;
        const bend = Math.max(0, Math.cos(p)) * 0.82;
        leg.upper.rotation.z = swing;
        leg.lower.rotation.z = leg.isFront ? -bend * 0.9 : bend * 0.65;
      }
    }

    // Flowing curved tail
    const tSec = s.timeMs * 0.001;
    for (let i = 0; i < this.tailSegments.length; i++) {
      const seg = this.tailSegments[i];
      if (i === 0) {
        seg.rotation.z = s.sliding || s.dashActive ? 1.12 : 0.58 + Math.sin(tSec * 4.5) * 0.15;
      } else {
        seg.rotation.z = (s.dashActive ? -0.04 : -0.14) + Math.sin(tSec * 5.2 - i * 0.55) * 0.18;
      }
      seg.rotation.x = Math.cos(tSec * 3.8 - i * 0.45) * 0.09;
    }

    // Flowing dynamic scarf
    const windAmp = s.showcaseMode ? 0.18 : 0.2 + speedFactor * 0.14;
    for (let i = 0; i < this.scarfSegments.length; i++) {
      const seg = this.scarfSegments[i];
      seg.rotation.z =
        Math.sin(tSec * (11 * speedFactor) - i * 0.78) * windAmp * (0.6 + i * 0.12) +
        s.vy * 0.00025;
      seg.rotation.y = Math.cos(tSec * 7.5 - i * 0.65) * 0.12;
    }

    // Invulnerability blink
    this.catRoot.visible = !s.invulnerable || Math.floor(s.timeMs / 85) % 2 === 0;

    // Shield aura animation
    this.shieldBubble.visible = s.shield;
    this.shieldRing.visible = s.shield;
    if (s.shield) {
      this.shieldRing.rotation.z += dt * 2.2;
      this.shieldRing.rotation.y = Math.sin(tSec * 2) * 0.35;
      const pulse = 1 + Math.sin(tSec * 5) * 0.035;
      this.shieldBubble.scale.setScalar(pulse);
    }

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.disposed = true;
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });
    this.furTex.dispose();
    this.scarfTex.dispose();
    this.pmremTarget.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
