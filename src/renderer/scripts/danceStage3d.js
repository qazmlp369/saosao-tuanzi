import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const CHOREO_STYLES = [
  { id: 'classic', label: '经典热舞', turnSpeed: 0, bounceAmp: 0, speedMul: 1.0, lightRate: 1.4 },
  { id: 'spin360', label: '360° 炫转巡场', turnSpeed: 0.95, bounceAmp: 0.04, speedMul: 1.05, lightRate: 2.2 },
  { id: 'bounce', label: '音浪弹跳', turnSpeed: 0.35, bounceAmp: 0.14, speedMul: 1.15, lightRate: 3.1 },
  { id: 'turbo', label: '高能电音快闪', turnSpeed: -1.15, bounceAmp: 0.09, speedMul: 1.32, lightRate: 4.2 }
];

export const BUILTIN_DANCERS = {
  michelle: {
    id: 'michelle',
    name: '桑巴女孩 Michelle',
    source: 'GitHub mrdoob/three.js 官方开源模型',
    url: './assets/models/Michelle.glb',
    preferredClip: /samba|dance/i,
    medleyClips: [] // 单骨骼轨道，自动轮换 4 套舞台编舞风格
  },
  robot: {
    id: 'robot',
    name: '律动小机 Robot',
    source: 'GitHub mrdoob/three.js（CC0 1.0）',
    url: './assets/models/RobotExpressive.glb',
    preferredClip: /^dance$/i,
    medleyClips: [
      { match: /^dance$/i, label: '炫舞律动', duration: 4.8 },
      { match: /^jump$/i, label: '跃起欢呼', duration: 2.6 },
      { match: /^wave$/i, label: '招手互动', duration: 3.2 },
      { match: /^thumbsup$/i, label: '点赞比心', duration: 2.8 },
      { match: /^punch$/i, label: '节奏出拳', duration: 2.6 },
      { match: /^running$/i, label: '冲刺踏步', duration: 3.4 }
    ]
  },
  xbot: {
    id: 'xbot',
    name: '赛博舞者 Xbot',
    source: 'GitHub mrdoob/three.js 官方开源模型',
    url: './assets/models/Xbot.glb',
    preferredClip: /^run$/i,
    medleyClips: [
      { match: /^run$/i, label: '疾风踏步', duration: 3.8 },
      { match: /^agree$/i, label: '节拍应援', duration: 3.0 },
      { match: /^walk$/i, label: '霓虹猫步', duration: 3.8 },
      { match: /^headShake$/i, label: '动感甩头', duration: 2.8 },
      { match: /^sneak_pose$/i, label: '潜行酷姿', duration: 2.6 }
    ]
  }
};

/**
 * Three.js 3D 多舞步 Live 热舞舞台：
 * - 3 位开源 3D 舞者（桑巴女孩 Michelle / 律动小机 Robot / 赛博舞者 Xbot）+ 本地 .glb 导入
 * - 自动多动作无缝串烧（crossFadeTo 平滑衔接 6 招动作）+ 4 套舞台编舞风格 + 一键「换动作」
 * - 柔光棚拍 / 午夜剧场双氛围 + 12 根 3D 音乐频谱灯柱 + 彩色庆典彩带飘落 + 自动导播运镜
 */
export class DanceStage3D {
  constructor(containerEl, { onStatusChange = null, stageTheme = 'studio' } = {}) {
    this.containerEl = containerEl;
    this.onStatusChange = onStatusChange;
    this.stageTheme = stageTheme === 'midnight' ? 'midnight' : 'studio';

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.loader = new GLTFLoader();
    this.lastFrameTs = 0;

    this.currentModel = null;
    this.baseModelY = 0;
    this.mixer = null;
    this.activeAction = null;
    this.availableClips = [];
    this.medleyPlan = [];
    this.medleyIndex = 0;
    this.medleyTimer = 0;
    this.choreoIndex = 0;
    this.autoMedley = true;
    this.autoCamera = true;
    this.userDragging = false;
    this.currentPreset = BUILTIN_DANCERS.michelle;

    this.rings = [];
    this.eqBars = [];
    this.particles = null;
    this.confetti = [];
    this.accentLights = [];
    this.hemiLight = null;
    this.frontFillLight = null;
    this.keyLight = null;
    this.stageMesh = null;
    this.spotBeam = null;

    this.running = false;
    this.pausedForStatic = false;
    this.rafId = null;
    this.speed = 1.0;
    this.elapsed = 0;
    this.currentDancerId = 'michelle';
    this.loadSeq = 0;
    this.webglAvailable = true;
    this.resizeObserver = null;
  }

  _emitStatus(status) {
    if (this.onStatusChange) {
      this.onStatusChange(status);
    }
  }

  init() {
    if (this.renderer || !this.webglAvailable) return this.webglAvailable;

    try {
      const width = Math.max(300, this.containerEl.clientWidth || 620);
      const height = Math.max(220, this.containerEl.clientHeight || 320);

      this.scene = new THREE.Scene();

      this.camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 40);
      this.camera.position.set(0, 1.46, 4.18);

      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(width, height);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.12;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;

      this.containerEl.innerHTML = '';
      this.containerEl.appendChild(this.renderer.domElement);

      this.controls = new OrbitControls(this.camera, this.renderer.domElement);
      this.controls.target.set(0, 0.96, 0);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.08;
      this.controls.enablePan = false;
      this.controls.minDistance = 2.6;
      this.controls.maxDistance = 6.2;
      this.controls.maxPolarAngle = Math.PI * 0.49;
      this.controls.minPolarAngle = Math.PI * 0.22;
      this.controls.addEventListener('start', () => {
        this.userDragging = true;
      });
      this.controls.addEventListener('end', () => {
        this.userDragging = false;
      });
      this.controls.update();

      this._buildLightsAndStage();
      this.setStageTheme(this.stageTheme);

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(this.containerEl);
      }
      return true;
    } catch (err) {
      this.webglAvailable = false;
      this._emitStatus({
        state: 'fallback',
        message: `WebGL 不可用，已自动切换为文字进度模式（${err?.message || ''}）`
      });
      return false;
    }
  }

  _buildLightsAndStage() {
    this.hemiLight = new THREE.HemisphereLight(0xfff9f0, 0x9fd8ff, 1.45);
    this.hemiLight.position.set(0, 8, 0);
    this.scene.add(this.hemiLight);

    this.frontFillLight = new THREE.DirectionalLight(0xfffaf4, 0.85);
    this.frontFillLight.position.set(-1.2, 2.2, 4.2);
    this.scene.add(this.frontFillLight);

    this.keyLight = new THREE.DirectionalLight(0xfff6e8, 1.9);
    this.keyLight.position.set(2.8, 5.6, 3.8);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 14;
    this.keyLight.shadow.camera.left = -2.6;
    this.keyLight.shadow.camera.right = 2.6;
    this.keyLight.shadow.camera.top = 3.2;
    this.keyLight.shadow.camera.bottom = -1.2;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    const leftRim = new THREE.PointLight(0x52c7ff, 2.2, 8);
    leftRim.position.set(-2.3, 2.2, -1.6);
    this.scene.add(leftRim);

    const rightRim = new THREE.PointLight(0xff99b0, 2.0, 8);
    rightRim.position.set(2.3, 2.0, -1.4);
    this.scene.add(rightRim);
    this.accentLights = [leftRim, rightRim];

    const stageGeo = new THREE.CylinderGeometry(1.56, 1.72, 0.14, 64);
    const stageMat = new THREE.MeshStandardMaterial({
      color: 0xf8f1e8,
      roughness: 0.34,
      metalness: 0.1
    });
    this.stageMesh = new THREE.Mesh(stageGeo, stageMat);
    this.stageMesh.position.y = -0.07;
    this.stageMesh.receiveShadow = true;
    this.scene.add(this.stageMesh);

    const beamGeo = new THREE.ConeGeometry(1.68, 3.8, 40, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.055,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.spotBeam = new THREE.Mesh(beamGeo, beamMat);
    this.spotBeam.position.set(0, 1.9, 0);
    this.scene.add(this.spotBeam);

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.58, 0.028, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0x4ca9f5, transparent: true, opacity: 0.85 })
    );
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.01;
    this.scene.add(innerRing);

    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.82, 0.018, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0x52d6b0, transparent: true, opacity: 0.56 })
    );
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = -0.01;
    this.scene.add(outerRing);
    this.rings = [innerRing, outerRing];

    // 舞台后方 12 根 3D 音乐频谱灯柱
    const barCount = 12;
    const barGeo = new THREE.BoxGeometry(0.11, 1.0, 0.11);
    barGeo.translate(0, 0.5, 0);
    this.eqBars = [];
    for (let i = 0; i < barCount; i += 1) {
      const ratio = i / (barCount - 1);
      const angle = Math.PI * (0.16 + ratio * 0.68);
      const radius = 2.02;
      const mat = new THREE.MeshStandardMaterial({
        color: 0x6ec5ff,
        emissive: 0x49a6f5,
        emissiveIntensity: 0.28,
        roughness: 0.3,
        metalness: 0.1,
        transparent: true,
        opacity: 0.78
      });
      const bar = new THREE.Mesh(barGeo, mat);
      bar.position.set(Math.cos(angle) * radius, 0.0, -Math.sin(angle) * radius - 0.15);
      bar.scale.y = 0.35;
      bar.userData.phase = i * 0.58;
      bar.userData.idx = i;
      this.scene.add(bar);
      this.eqBars.push(bar);
    }

    // 环绕星尘粒子
    const count = 36;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      const radius = 1.48 + (i % 4) * 0.3;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = 0.22 + (i % 7) * 0.34;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xffcf5c,
      size: 0.072,
      transparent: true,
      opacity: 0.82
    });
    this.particles = new THREE.Points(pGeo, pMat);
    this.scene.add(this.particles);

    // 彩色庆典彩带飘落碎片（营造 Live 演唱会氛围）
    const confettiColors = [0x58c4f6, 0x52d6a8, 0xff8fab, 0xffcf5c, 0xa892ff];
    const confGeo = new THREE.PlaneGeometry(0.08, 0.14);
    this.confetti = [];
    for (let i = 0; i < 24; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: confettiColors[i % confettiColors.length],
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8
      });
      const piece = new THREE.Mesh(confGeo, mat);
      const angle = (i / 24) * Math.PI * 2;
      const r = 0.85 + (i % 5) * 0.28;
      piece.position.set(Math.cos(angle) * r, 0.8 + (i % 6) * 0.45, Math.sin(angle) * r);
      piece.userData = {
        fallSpeed: 0.28 + (i % 4) * 0.1,
        spinX: 1.5 + (i % 3) * 0.8,
        spinZ: 1.2 + (i % 5) * 0.6,
        swayPhase: i * 0.7
      };
      this.scene.add(piece);
      this.confetti.push(piece);
    }
  }

  setStageTheme(theme) {
    this.stageTheme = theme === 'midnight' ? 'midnight' : 'studio';
    if (!this.scene) return;

    const isMidnight = this.stageTheme === 'midnight';

    if (this.hemiLight) {
      this.hemiLight.color.setHex(isMidnight ? 0xdbe9ff : 0xfffaf2);
      this.hemiLight.groundColor.setHex(isMidnight ? 0x263566 : 0xb3dff7);
      this.hemiLight.intensity = isMidnight ? 1.15 : 1.48;
    }
    if (this.frontFillLight) this.frontFillLight.intensity = isMidnight ? 0.95 : 0.85;
    if (this.keyLight) this.keyLight.intensity = isMidnight ? 2.1 : 1.85;
    if (this.stageMesh) {
      this.stageMesh.material.color.setHex(isMidnight ? 0x202744 : 0xf9f3ea);
      this.stageMesh.material.roughness = isMidnight ? 0.24 : 0.38;
      this.stageMesh.material.metalness = isMidnight ? 0.32 : 0.08;
    }
    if (this.spotBeam) {
      this.spotBeam.material.color.setHex(isMidnight ? 0x8cc9ff : 0xffffff);
      this.spotBeam.material.opacity = isMidnight ? 0.11 : 0.05;
    }
    if (this.rings.length === 2) {
      this.rings[0].material.color.setHex(isMidnight ? 0x56d9ff : 0x4ca9f5);
      this.rings[1].material.color.setHex(isMidnight ? 0xff7eb3 : 0x50cfab);
    }

    const studioPalette = [0x67b8ff, 0x5ed6c1, 0xffa89b, 0x82b7ff];
    const midnightPalette = [0x47d4ff, 0x67f2c9, 0xff7eb6, 0x9b8cff];
    const pal = isMidnight ? midnightPalette : studioPalette;

    for (let i = 0; i < this.eqBars.length; i += 1) {
      const hex = pal[i % pal.length];
      this.eqBars[i].material.color.setHex(hex);
      this.eqBars[i].material.emissive.setHex(hex);
      this.eqBars[i].material.emissiveIntensity = isMidnight ? 0.72 : 0.22;
      this.eqBars[i].material.opacity = isMidnight ? 0.88 : 0.62;
    }

    if (this.particles) {
      this.particles.material.color.setHex(isMidnight ? 0x8fe8ff : 0xffc857);
    }

    if (this.renderer && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  resize() {
    if (!this.renderer || !this.camera) return;
    const w = this.containerEl.clientWidth;
    const h = this.containerEl.clientHeight;
    if (w < 40 || h < 40) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _clearCurrentModel() {
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = null;
      this.activeAction = null;
    }
    this.availableClips = [];
    this.medleyPlan = [];
    this.medleyIndex = 0;
    this.medleyTimer = 0;

    if (this.currentModel) {
      this.scene.remove(this.currentModel);
      this.currentModel.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) m.dispose();
        }
      });
      this.currentModel = null;
    }
  }

  _playMedleyStep(index, fadeSeconds = 0.35) {
    if (!this.mixer || !this.medleyPlan.length) return;
    this.medleyIndex = ((index % this.medleyPlan.length) + this.medleyPlan.length) % this.medleyPlan.length;
    this.medleyTimer = 0;

    const step = this.medleyPlan[this.medleyIndex];
    const nextAction = this.mixer.clipAction(step.clip);
    const choreo = CHOREO_STYLES[this.choreoIndex] || CHOREO_STYLES[0];
    nextAction.reset();
    nextAction.setEffectiveTimeScale(this.speed * choreo.speedMul);
    nextAction.setEffectiveWeight(1);
    nextAction.play();

    if (this.activeAction && this.activeAction !== nextAction) {
      this.activeAction.crossFadeTo(nextAction, fadeSeconds, true);
    }
    this.activeAction = nextAction;

    this._emitStatus({
      state: 'ready',
      name: this.currentPreset.name,
      source: this.currentPreset.source,
      clipName: this.medleyPlan.length > 1
        ? `${step.label} (${this.medleyIndex + 1}/${this.medleyPlan.length})`
        : `${step.label} · ${choreo.label}`,
      allClips: this.availableClips.map((c) => c.name)
    });
  }

  /**
   * 手动切换下一个舞蹈动作（多骨骼轨道模型切下一招，单轨道模型切下一套舞台编舞风格）
   */
  nextMove() {
    if (!this.currentModel) return;
    if (this.medleyPlan.length > 1) {
      this.choreoIndex = (this.choreoIndex + 1) % CHOREO_STYLES.length;
      this._playMedleyStep(this.medleyIndex + 1, 0.3);
    } else {
      this.choreoIndex = (this.choreoIndex + 1) % CHOREO_STYLES.length;
      const choreo = CHOREO_STYLES[this.choreoIndex];
      if (this.activeAction) {
        this.activeAction.setEffectiveTimeScale(this.speed * choreo.speedMul);
      }
      const baseLabel = this.medleyPlan[0]?.label || 'SambaDance';
      this._emitStatus({
        state: 'ready',
        name: this.currentPreset.name,
        source: this.currentPreset.source,
        clipName: `${baseLabel} · ${choreo.label}`,
        allClips: this.availableClips.map((c) => c.name)
      });
    }
  }

  toggleAutoMedley() {
    this.autoMedley = !this.autoMedley;
    this.medleyTimer = 0;
    return this.autoMedley;
  }

  toggleAutoCamera() {
    this.autoCamera = !this.autoCamera;
    return this.autoCamera;
  }

  _mountGltf(gltf, preset) {
    this._clearCurrentModel();
    this.currentPreset = preset;
    this.choreoIndex = 0;

    const model = gltf.scene;
    model.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });

    const rawBox = new THREE.Box3().setFromObject(model);
    const rawSize = rawBox.getSize(new THREE.Vector3());
    const maxDim = Math.max(rawSize.y, rawSize.x, rawSize.z, 0.001);
    const scale = 1.88 / maxDim;
    model.scale.setScalar(scale);

    model.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(model);
    const center = scaledBox.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= scaledBox.min.y;
    this.baseModelY = model.position.y;

    this.scene.add(model);
    this.currentModel = model;

    const clips = gltf.animations || [];
    this.availableClips = clips;

    if (clips.length > 0) {
      this.mixer = new THREE.AnimationMixer(model);

      // 构造自动串烧编舞表（优先匹配预设多动作，未配置则自动收录模型内最多 6 个活跃动作）
      const plan = [];
      if (Array.isArray(preset.medleyClips) && preset.medleyClips.length > 0) {
        for (const item of preset.medleyClips) {
          const matched = clips.find((c) => item.match.test(c.name));
          if (matched) {
            plan.push({ clip: matched, label: item.label, duration: item.duration || 3.8 });
          }
        }
      }
      if (plan.length === 0) {
        const dynamicClips = clips.filter((c) => !/^idle|death|sitting|standing$/i.test(c.name));
        const pool = dynamicClips.length > 0 ? dynamicClips : clips;
        for (const c of pool.slice(0, 6)) {
          plan.push({ clip: c, label: c.name, duration: 4.5 });
        }
      }

      this.medleyPlan = plan;
      this._playMedleyStep(0, 0.01);
      this.mixer.update(0.016);
    } else {
      this._emitStatus({
        state: 'ready',
        name: preset.name,
        source: preset.source,
        clipName: '静态模型',
        allClips: []
      });
    }

    this.renderer.render(this.scene, this.camera);
  }

  async loadBuiltin(dancerId = 'michelle') {
    if (!this.init()) return;
    const preset = BUILTIN_DANCERS[dancerId] || BUILTIN_DANCERS.michelle;
    this.currentDancerId = preset.id;
    const seq = ++this.loadSeq;

    this._emitStatus({ state: 'loading', name: preset.name, source: preset.source });

    try {
      const gltf = await this.loader.loadAsync(preset.url);
      if (seq !== this.loadSeq) return;
      this._mountGltf(gltf, preset);
    } catch (err) {
      if (seq !== this.loadSeq) return;
      this._emitStatus({
        state: 'error',
        message: `加载 3D 模型失败：${err?.message || '未知错误'}`
      });
    }
  }

  async loadCustomGlb(uint8Bytes, name = '自定义 3D 舞者') {
    if (!this.init()) return;
    const seq = ++this.loadSeq;
    this.currentDancerId = 'custom';
    this._emitStatus({ state: 'loading', name, source: '本地导入 .glb 开源模型' });

    try {
      const arrayBuffer = uint8Bytes.buffer.slice(
        uint8Bytes.byteOffset,
        uint8Bytes.byteOffset + uint8Bytes.byteLength
      );
      const gltf = await new Promise((resolve, reject) => {
        this.loader.parse(arrayBuffer, '', resolve, reject);
      });
      if (seq !== this.loadSeq) return;
      this._mountGltf(gltf, { name, source: '本地导入 .glb 模型', medleyClips: [] });
    } catch (err) {
      if (seq !== this.loadSeq) return;
      this._emitStatus({
        state: 'error',
        message: `解析自定义 GLB 失败：${err?.message || '格式不受支持'}`
      });
    }
  }

  setSpeed(speed) {
    this.speed = Number(speed) || 1.0;
    const choreo = CHOREO_STYLES[this.choreoIndex] || CHOREO_STYLES[0];
    if (this.activeAction) {
      this.activeAction.setEffectiveTimeScale(this.speed * choreo.speedMul);
    }
  }

  setStaticMode(isStatic) {
    this.pausedForStatic = Boolean(isStatic);
    if (this.pausedForStatic) {
      this.pause();
      if (this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }
    } else if (this.running) {
      this._startLoop();
    }
  }

  start() {
    if (!this.init()) return;
    this.running = true;
    this.resize();
    if (!this.currentModel) {
      this.loadBuiltin(this.currentDancerId);
    }
    if (!this.pausedForStatic) {
      this._startLoop();
    } else if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  _startLoop() {
    if (this.rafId !== null) return;
    this.lastFrameTs = performance.now();
    const tick = (nowTs) => {
      if (!this.running || this.pausedForStatic) {
        this.rafId = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0, (nowTs - this.lastFrameTs) / 1000));
      this.lastFrameTs = nowTs;
      this.elapsed += dt * this.speed;

      // 自动串烧切换逻辑（多轨道轮换骨骼舞步，单轨道每 5 秒轮换编舞风格）
      if (this.autoMedley && this.currentModel) {
        this.medleyTimer += dt;
        const targetDur =
          this.medleyPlan.length > 1
            ? (this.medleyPlan[this.medleyIndex]?.duration || 3.8)
            : 5.5;
        if (this.medleyTimer >= targetDur) {
          this.medleyTimer = 0;
          this.nextMove();
        }
      }

      if (this.mixer) {
        this.mixer.update(dt);
      }

      const choreo = CHOREO_STYLES[this.choreoIndex] || CHOREO_STYLES[0];

      // 舞台编舞动态旋转与音浪弹跳
      if (this.currentModel) {
        if (choreo.turnSpeed !== 0) {
          this.currentModel.rotation.y += dt * choreo.turnSpeed * this.speed;
        } else {
          // 优雅回正朝向正面观众
          this.currentModel.rotation.y *= Math.max(0, 1 - dt * 3.2);
        }
        if (choreo.bounceAmp > 0) {
          this.currentModel.position.y =
            this.baseModelY + Math.abs(Math.sin(this.elapsed * 6.2)) * choreo.bounceAmp;
        } else {
          this.currentModel.position.y = this.baseModelY;
        }
      }

      // 导播自动轻运镜（用户手动拖动时自动让出控制权）
      if (this.autoCamera && !this.userDragging && this.camera && this.controls) {
        const camAngle = Math.sin(this.elapsed * 0.42) * 0.52;
        const camDist = 4.05 + Math.cos(this.elapsed * 0.65) * 0.34;
        const camY = 1.44 + Math.sin(this.elapsed * 0.55) * 0.14;
        this.camera.position.set(Math.sin(camAngle) * camDist, camY, Math.cos(camAngle) * camDist);
      }

      if (this.rings.length === 2) {
        const beat = Math.sin(this.elapsed * 5.2);
        const s1 = 1 + beat * 0.036;
        const s2 = 1 - beat * 0.028;
        this.rings[0].scale.set(s1, s1, 1);
        this.rings[1].scale.set(s2, s2, 1);
      }

      for (let i = 0; i < this.eqBars.length; i += 1) {
        const bar = this.eqBars[i];
        const wave =
          0.5 +
          0.34 * Math.sin(this.elapsed * 6.8 + bar.userData.phase) +
          0.22 * Math.cos(this.elapsed * 10.6 - bar.userData.phase * 1.4);
        bar.scale.y = Math.max(0.16, wave * 1.2);
      }

      if (this.accentLights.length === 2) {
        this.accentLights[0].position.x = Math.cos(this.elapsed * choreo.lightRate) * 2.35;
        this.accentLights[1].position.x = -Math.cos(this.elapsed * choreo.lightRate) * 2.35;
      }

      if (this.particles) {
        this.particles.rotation.y += dt * 0.42 * this.speed;
        this.particles.position.y = Math.sin(this.elapsed * 2.2) * 0.12;
      }

      // 彩带飘落动画
      for (const piece of this.confetti) {
        const ud = piece.userData;
        piece.position.y -= dt * ud.fallSpeed * this.speed;
        piece.position.x += Math.sin(this.elapsed * 2.4 + ud.swayPhase) * dt * 0.18;
        piece.rotation.x += dt * ud.spinX;
        piece.rotation.z += dt * ud.spinZ;
        if (piece.position.y < 0.05) {
          piece.position.y = 3.1 + Math.random() * 0.5;
        }
      }

      if (this.controls) {
        this.controls.update();
      }
      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  pause() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  destroy() {
    this.pause();
    this._clearCurrentModel();
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.controls) this.controls.dispose();
    if (this.renderer) this.renderer.dispose();
  }
}
