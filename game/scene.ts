/**
 * game/scene.ts
 * Thiết lập Scene, WebGLRenderer (tối ưu phần mềm WebGL & GPU), ánh sáng 3 điểm,
 * môi trường phản xạ PBR (RoomEnvironment), hành lang quỹ đạo vô tận,
 * cổng vòng chân trời và trường sao / đai thiên thạch nền bằng InstancedMesh.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createAsteroidGeometry, createOrbitalRingGate } from './assets/models';
import type { ProceduralTextureBundle } from './assets/textures';

const GATE_COUNT = 5;
const GATE_SPACING = 42;
const STAR_COUNT = 650;
const BG_ROCK_COUNT = 68;

// Biến tạm module-scope tránh cấp phát rác bộ nhớ (Zero GC trong render loop)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface BgRockData {
  x: number;
  y: number;
  z: number;
  scale: number;
  rx: number;
  ry: number;
  rz: number;
  spinX: number;
  spinY: number;
}

/**
 * Phát hiện môi trường Software WebGL (SwiftShader, llvmpipe, WARP)
 * để tối ưu chi phí vẽ mà giữ nguyên 100% nội dung cảnh 3D.
 */
export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class SceneManager {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly isSoftwareGl: boolean;

  private deckMesh: THREE.Mesh | null = null;
  private deckTexture: THREE.CanvasTexture | null = null;
  private deckBump: THREE.CanvasTexture | null = null;
  private ringGates: THREE.Group[] = [];
  private starMesh: THREE.InstancedMesh | null = null;
  private bgRockMesh: THREE.InstancedMesh | null = null;
  private bgRocks: BgRockData[] = [];
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(container: HTMLElement) {
    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050914);
    this.scene.fog = new THREE.FogExp2(0x050914, 0.0085);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.2, 280);
    this.camera.position.set(4.5, 3.2, 8.2);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    container.appendChild(this.renderer.domElement);

    // Môi trường phản xạ studio PBR (RoomEnvironment) giúp bề mặt kim loại & kính nổi khối
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.setupLighting();
  }

  /**
   * Hệ thống chiếu sáng 3 điểm có độ tương phản ấm/lạnh và đổ bóng (Shadow Map)
   */
  private setupLighting(): void {
    // 1. Ánh sáng bán cầu xanh lạnh không gian + phản xạ sàn tối
    const hemiLight = new THREE.HemisphereLight(0x88c8ff, 0x0f172a, 1.05);
    this.scene.add(hemiLight);

    // 2. Nguồn sáng chính (Key Light) tông ấm mặt trời có đổ bóng chính xác
    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.5);
    keyLight.position.set(16, 24, 14);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 75;
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 18;
    keyLight.shadow.camera.bottom = -18;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    // 3. Ánh sáng viền ngược (Rim Light) màu xanh điện làm nổi bật đường nét phi thuyền
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
    rimLight.position.set(-14, 9, -22);
    this.scene.add(rimLight);
  }

  /**
   * Dựng môi trường đường bay quỹ đạo, cổng vòng chân trời và các InstancedMesh nền
   */
  public buildEnvironment(textures: ProceduralTextureBundle): void {
    this.deckTexture = textures.deckAlbedo;
    this.deckBump = textures.deckBump;

    // 1. Mặt sàn đường bay quỹ đạo dài 220m (chống Z-fighting với bóng tiếp xúc ở y = 0.02)
    const deckGeo = new THREE.PlaneGeometry(18, 220, 1, 1);
    deckGeo.rotateX(-Math.PI / 2);
    const deckMat = new THREE.MeshStandardMaterial({
      map: textures.deckAlbedo,
      bumpMap: textures.deckBump,
      bumpScale: 0.08,
      color: 0xffffff,
      roughness: 0.68,
      metalness: 0.45,
    });
    this.disposables.push(deckGeo, deckMat);

    this.deckMesh = new THREE.Mesh(deckGeo, deckMat);
    this.deckMesh.position.set(0, 0, -88);
    this.deckMesh.receiveShadow = true;
    this.scene.add(this.deckMesh);

    // 2. Hai thanh lan can bảo vệ dọc rìa đường bay (tạo giới hạn không gian trực quan)
    const railGeo = new THREE.BoxGeometry(0.42, 0.55, 220);
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.8,
    });
    const stripGeo = new THREE.BoxGeometry(0.12, 0.14, 220);
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 1.2,
      roughness: 0.25,
    });
    this.disposables.push(railGeo, railMat, stripGeo, stripMat);

    [-9.15, 9.15].forEach((x) => {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(x, 0.25, -88);
      rail.receiveShadow = true;
      this.scene.add(rail);

      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.position.set(x > 0 ? x - 0.24 : x + 0.24, 0.42, -88);
      this.scene.add(strip);
    });

    // 3. Hệ thống 5 Cổng Vòng Quỹ Đạo (Orbital Ring Gates) làm cột mốc thị giác từ xa
    for (let i = 0; i < GATE_COUNT; i++) {
      const gate = createOrbitalRingGate();
      gate.position.set(0, 0, -24 - i * GATE_SPACING);
      this.scene.add(gate);
      this.ringGates.push(gate);
    }

    // 4. Trường sao vũ trụ bằng InstancedMesh (1 draw call cho 650 ngôi sao)
    const starGeo = new THREE.OctahedronGeometry(0.18, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.disposables.push(starGeo, starMat);

    this.starMesh = new THREE.InstancedMesh(starGeo, starMat, STAR_COUNT);
    this.starMesh.frustumCulled = false;

    const palette = [0xe2f1ff, 0xfef3c7, 0xbae6fd, 0xffffff, 0xfde68a];
    for (let i = 0; i < STAR_COUNT; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 26 + Math.random() * 115;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius * 0.72 + 12;
      const z = -Math.random() * 230 + 25;
      const s = 0.55 + Math.random() * 1.45;
      _dummy.position.set(x, y, z);
      _dummy.scale.setScalar(s);
      _dummy.rotation.set(0, 0, 0);
      _dummy.updateMatrix();
      this.starMesh.setMatrixAt(i, _dummy.matrix);
      _color.setHex(palette[i % palette.length]);
      this.starMesh.setColorAt(i, _color);
    }
    this.starMesh.instanceMatrix.needsUpdate = true;
    if (this.starMesh.instanceColor) this.starMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.starMesh);

    // 5. Đai thiên thạch nền ngoài rìa đường bay bằng InstancedMesh (tăng chiều sâu parallax)
    const rockGeo = createAsteroidGeometry();
    const rockMat = new THREE.MeshStandardMaterial({
      map: textures.asteroidAlbedo,
      bumpMap: textures.asteroidBump,
      bumpScale: 0.2,
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.12,
    });
    this.disposables.push(rockGeo, rockMat);

    this.bgRockMesh = new THREE.InstancedMesh(rockGeo, rockMat, BG_ROCK_COUNT);
    this.bgRockMesh.frustumCulled = false;

    for (let i = 0; i < BG_ROCK_COUNT; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (16 + Math.random() * 48);
      const y = -6 + Math.random() * 28;
      const z = -Math.random() * 210 + 18;
      const scale = 1.4 + Math.random() * 4.2;
      const data: BgRockData = {
        x,
        y,
        z,
        scale,
        rx: Math.random() * Math.PI,
        ry: Math.random() * Math.PI,
        rz: Math.random() * Math.PI,
        spinX: (Math.random() - 0.5) * 0.45,
        spinY: (Math.random() - 0.5) * 0.45,
      };
      this.bgRocks.push(data);

      _dummy.position.set(x, y, z);
      _dummy.rotation.set(data.rx, data.ry, data.rz);
      _dummy.scale.setScalar(scale);
      _dummy.updateMatrix();
      this.bgRockMesh.setMatrixAt(i, _dummy.matrix);

      // Biến thiên sắc độ từng thiên thạch nền
      const shade = 0.65 + Math.random() * 0.42;
      _color.setRGB(shade, shade * 0.94, shade * 0.88);
      this.bgRockMesh.setColorAt(i, _color);
    }
    this.bgRockMesh.instanceMatrix.needsUpdate = true;
    if (this.bgRockMesh.instanceColor) this.bgRockMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.bgRockMesh);

    // Pre-warm shaders trên GPU thực (bỏ qua trên Software WebGL để tránh lag khởi tạo)
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  /**
   * Cuộn mặt sàn, cổng vòng quỹ đạo và đai thiên thạch nền theo tốc độ bay
   */
  public updateEnvironment(dt: number, forwardSpeed: number): void {
    // Cuộn UV mặt sàn tạo cảm giác tốc độ cực mượt
    if (this.deckTexture && this.deckBump) {
      const uvStep = (forwardSpeed * dt) / 55;
      this.deckTexture.offset.y = (this.deckTexture.offset.y + uvStep) % 1;
      this.deckBump.offset.y = this.deckTexture.offset.y;
    }

    // Di chuyển và tái sử dụng các Cổng Vòng Quỹ Đạo
    const totalLength = GATE_COUNT * GATE_SPACING;
    for (let i = 0; i < this.ringGates.length; i++) {
      const gate = this.ringGates[i];
      gate.position.z += forwardSpeed * dt;
      if (gate.position.z > 22) {
        gate.position.z -= totalLength;
      }
    }

    // Xoay và trôi đai thiên thạch nền ở tốc độ parallax 0.55x
    if (this.bgRockMesh) {
      const parallaxSpeed = forwardSpeed * 0.52;
      for (let i = 0; i < this.bgRocks.length; i++) {
        const rock = this.bgRocks[i];
        rock.z += parallaxSpeed * dt;
        rock.rx += rock.spinX * dt;
        rock.ry += rock.spinY * dt;
        if (rock.z > 24) {
          rock.z -= 225;
        }
        _dummy.position.set(rock.x, rock.y, rock.z);
        _dummy.rotation.set(rock.rx, rock.ry, rock.rz);
        _dummy.scale.setScalar(rock.scale);
        _dummy.updateMatrix();
        this.bgRockMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.bgRockMesh.instanceMatrix.needsUpdate = true;
    }
  }

  /**
   * Xử lý thay đổi kích thước cửa sổ trình duyệt / khung nhìn mobile
   */
  public handleResize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
  }

  public render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.envRenderTarget?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
