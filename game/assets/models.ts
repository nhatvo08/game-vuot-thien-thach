/**
 * game/assets/models.ts
 * Xây dựng mô hình 3D phức hợp (composite 3-12 bộ phận trong THREE.Group) hoàn toàn bằng code:
 * - Phi thuyền Valkyrie-X (11 bộ phận với vật liệu PBR đa độ nhám/kim loại)
 * - Thiên thạch đá biến dạng đỉnh dùng chung cho InstancedMesh
 * - Tàu tuần tra truy đuổi (Sweeper Drone) 6 bộ phận kèm tia cảnh báo
 * - Cổng năng lượng la-de & lõi năng lượng
 * - Cổng vòng quỹ đạo khổng lồ (Orbital Ring Gate) tạo điểm nhấn chân trời
 */
import * as THREE from 'three';
import type { ProceduralTextureBundle } from './textures';

export interface StarshipRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftFlame: THREE.Mesh;
  rightFlame: THREE.Mesh;
  shieldMesh: THREE.Mesh;
  hitFlashMaterials: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

/**
 * Tạo phi thuyền Valkyrie-X gồm 11 bộ phận riêng biệt:
 * thân chính (bevel), buồng lái kính tối bóng, 2 cánh tam giác, 2 cánh đầu mút,
 * vây đuôi đứng, mũi cảm biến titan, 2 ống phản lực, 2 lõi lửa plasma, càng đáp.
 */
export function createStarshipModel(textures: ProceduralTextureBundle): StarshipRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const hitFlashMaterials: THREE.MeshStandardMaterial[] = [];

  // Vật liệu gốm vỏ tàu (độ nhám 0.65, kim loại 0.25)
  const hullMat = new THREE.MeshStandardMaterial({
    map: textures.hullAlbedo,
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0.28,
  });
  materials.push(hullMat);
  hitFlashMaterials.push(hullMat);

  // Vật liệu hợp kim titan tối (độ nhám 0.32, kim loại 0.85)
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.32,
    metalness: 0.85,
  });
  materials.push(darkMetalMat);
  hitFlashMaterials.push(darkMetalMat);

  // Vật liệu kính buồng lái bóng loáng (độ nhám 0.12)
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x082f49,
    emissiveIntensity: 0.6,
    roughness: 0.12,
    metalness: 0.9,
  });
  materials.push(canopyMat);

  // Vật liệu điểm nhấn màu hổ phách (amber)
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0x78350f,
    emissiveIntensity: 0.35,
    roughness: 0.38,
    metalness: 0.55,
  });
  materials.push(accentMat);
  hitFlashMaterials.push(accentMat);

  // Vật liệu ngọn lửa phản lực plasma
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
  });
  materials.push(flameMat);

  // 1. Thân tàu chính (ExtrudeGeometry vát cạnh)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 1.35);
  hullShape.lineTo(0.46, 0.35);
  hullShape.lineTo(0.55, -0.95);
  hullShape.lineTo(-0.55, -0.95);
  hullShape.lineTo(-0.46, 0.35);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  hullGeo.center();
  hullGeo.rotateX(Math.PI / 2);
  geometries.push(hullGeo);

  const fuselage = new THREE.Mesh(hullGeo, hullMat);
  fuselage.position.set(0, 0.12, 0);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  bodyGroup.add(fuselage);

  // 2. Mũi tàu nhọn cảm biến titan phía trước (-Z là hướng bay tới)
  const noseGeo = new THREE.ConeGeometry(0.28, 0.95, 6);
  noseGeo.rotateX(-Math.PI / 2);
  geometries.push(noseGeo);
  const nose = new THREE.Mesh(noseGeo, darkMetalMat);
  nose.position.set(0, 0.1, -1.52);
  nose.castShadow = true;
  bodyGroup.add(nose);

  // 3. Buồng lái kính giọt nước bóng loáng
  const canopyGeo = new THREE.SphereGeometry(0.32, 16, 12);
  canopyGeo.scale(0.92, 0.65, 2.05);
  geometries.push(canopyGeo);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.34, -0.25);
  canopy.castShadow = true;
  bodyGroup.add(canopy);

  // 4 & 5. Cặp cánh tam giác quét ngược (ExtrudeGeometry)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.45);
  wingShape.lineTo(1.38, -0.42);
  wingShape.lineTo(1.22, -0.78);
  wingShape.lineTo(0, -0.58);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 1,
  });
  wingGeo.rotateX(Math.PI / 2);
  geometries.push(wingGeo);

  const rightWing = new THREE.Mesh(wingGeo, hullMat);
  rightWing.position.set(0.32, 0.08, 0.15);
  rightWing.castShadow = true;
  rightWing.receiveShadow = true;
  bodyGroup.add(rightWing);

  const leftWing = new THREE.Mesh(wingGeo, hullMat);
  leftWing.scale.x = -1;
  leftWing.position.set(-0.32, 0.08, 0.15);
  leftWing.castShadow = true;
  leftWing.receiveShadow = true;
  bodyGroup.add(leftWing);

  // 6 & 7. Cánh ổn định đầu mút màu hổ phách (winglets)
  const wingletGeo = new THREE.BoxGeometry(0.06, 0.36, 0.52);
  geometries.push(wingletGeo);

  const rightWinglet = new THREE.Mesh(wingletGeo, accentMat);
  rightWinglet.position.set(1.62, 0.19, 0.72);
  rightWinglet.rotation.z = -0.22;
  rightWinglet.castShadow = true;
  bodyGroup.add(rightWinglet);

  const leftWinglet = new THREE.Mesh(wingletGeo, accentMat);
  leftWinglet.position.set(-1.62, 0.19, 0.72);
  leftWinglet.rotation.z = 0.22;
  leftWinglet.castShadow = true;
  bodyGroup.add(leftWinglet);

  // 8. Vây đuôi đứng (dorsal fin)
  const finGeo = new THREE.BoxGeometry(0.07, 0.48, 0.72);
  geometries.push(finGeo);
  const dorsalFin = new THREE.Mesh(finGeo, darkMetalMat);
  dorsalFin.position.set(0, 0.42, 0.65);
  dorsalFin.rotation.x = -0.35;
  dorsalFin.castShadow = true;
  bodyGroup.add(dorsalFin);

  // 9 & 10. Cặp ống xả phản lực kép + ngọn lửa plasma
  const nozzleGeo = new THREE.CylinderGeometry(0.16, 0.21, 0.42, 12);
  nozzleGeo.rotateX(Math.PI / 2);
  geometries.push(nozzleGeo);

  const flameGeo = new THREE.ConeGeometry(0.14, 0.85, 10);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.42);
  geometries.push(flameGeo);

  const leftNozzle = new THREE.Mesh(nozzleGeo, darkMetalMat);
  leftNozzle.position.set(-0.26, 0.1, 1.06);
  bodyGroup.add(leftNozzle);

  const rightNozzle = new THREE.Mesh(nozzleGeo, darkMetalMat);
  rightNozzle.position.set(0.26, 0.1, 1.06);
  bodyGroup.add(rightNozzle);

  const leftFlame = new THREE.Mesh(flameGeo, flameMat);
  leftFlame.position.set(-0.26, 0.1, 1.24);
  bodyGroup.add(leftFlame);

  const rightFlame = new THREE.Mesh(flameGeo, flameMat);
  rightFlame.position.set(0.26, 0.1, 1.24);
  bodyGroup.add(rightFlame);

  // 11. Cặp thanh trượt phản trọng lực dưới bụng tàu
  const skidGeo = new THREE.BoxGeometry(0.08, 0.08, 1.3);
  geometries.push(skidGeo);
  const leftSkid = new THREE.Mesh(skidGeo, darkMetalMat);
  leftSkid.position.set(-0.34, -0.14, 0.08);
  bodyGroup.add(leftSkid);
  const rightSkid = new THREE.Mesh(skidGeo, darkMetalMat);
  rightSkid.position.set(0.34, -0.14, 0.08);
  bodyGroup.add(rightSkid);

  // Lớp lá chắn năng lượng mờ (hiện lên khi va chạm / bất tử)
  const shieldGeo = new THREE.SphereGeometry(1.55, 18, 14);
  shieldGeo.scale(1.12, 0.65, 1.28);
  geometries.push(shieldGeo);
  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    wireframe: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  materials.push(shieldMat);
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.position.set(0, 0.15, 0);
  bodyGroup.add(shieldMesh);

  return {
    root,
    bodyGroup,
    leftFlame,
    rightFlame,
    shieldMesh,
    hitFlashMaterials,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

/**
 * Tạo hình học đá thiên thạch không đối xứng bằng cách biến dạng đỉnh IcosahedronGeometry
 */
export function createAsteroidGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Tạo gồ ghề tự nhiên theo hàm lượng giác xác định
    const noise =
      1 +
      0.16 * Math.sin(x * 3.7 + y * 2.1) +
      0.12 * Math.cos(y * 4.3 - z * 3.1) +
      0.09 * Math.sin(z * 5.2 + x * 2.9);
    pos.setXYZ(i, x * noise, y * noise * 0.88, z * noise);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Tạo mô hình Tàu tuần tra truy đuổi (Sweeper Drone) gồm 6 bộ phận:
 * lõi giáp bát giác, 2 động cơ bên, mắt quét đỏ phát sáng, cánh dẫn hướng & vòng cảnh báo
 */
export function createSweeperDroneModel(): THREE.Group {
  const group = new THREE.Group();

  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x262f40,
    roughness: 0.42,
    metalness: 0.75,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    emissive: 0x7c2d12,
    emissiveIntensity: 0.5,
    roughness: 0.35,
    metalness: 0.45,
  });
  const eyeMat = new THREE.MeshBasicMaterial({
    color: 0xff3b30,
  });

  // Lõi giáp trung tâm
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), armorMat);
  core.scale.set(1.25, 0.65, 1.35);
  core.castShadow = true;
  group.add(core);

  // Mắt cảm biến đỏ phía trước (+Z hướng về phía người chơi)
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), eyeMat);
  eye.position.set(0, 0.04, 0.62);
  group.add(eye);

  // Hai cụm động cơ hai bên
  const podGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.9, 8);
  podGeo.rotateX(Math.PI / 2);
  const leftPod = new THREE.Mesh(podGeo, trimMat);
  leftPod.position.set(-0.88, 0, 0.05);
  leftPod.castShadow = true;
  group.add(leftPod);

  const rightPod = new THREE.Mesh(podGeo, trimMat);
  rightPod.position.set(0.88, 0, 0.05);
  rightPod.castShadow = true;
  group.add(rightPod);

  // Thanh nối cánh ngang
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 0.28), armorMat);
  group.add(bar);

  // Vòng khóa mục tiêu cảnh báo (telegraph ring)
  const warnRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.02, 20),
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    })
  );
  warnRing.position.set(0, 0, 0.8);
  warnRing.name = 'telegraphRing';
  group.add(warnRing);

  return group;
}

/**
 * Tạo cổng vòng quỹ đạo khổng lồ (Orbital Ring Gate) làm công trình điểm nhấn dọc đường bay
 */
export function createOrbitalRingGate(): THREE.Group {
  const gate = new THREE.Group();

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.48,
    metalness: 0.78,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.6,
    roughness: 0.25,
    metalness: 0.2,
  });
  const cyanStripMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.2,
  });

  // Vòng vòm lớn phía trên hành lang
  const arch = new THREE.Mesh(new THREE.TorusGeometry(10.8, 0.45, 10, 32, Math.PI), frameMat);
  arch.position.set(0, 0.2, 0);
  gate.add(arch);

  // Dải phát sáng bên trong vòm
  const innerStrip = new THREE.Mesh(
    new THREE.TorusGeometry(10.25, 0.1, 8, 32, Math.PI),
    cyanStripMat
  );
  innerStrip.position.set(0, 0.2, 0);
  gate.add(innerStrip);

  // Hai trụ neo nặng hai bên sàn bay
  const pillarGeo = new THREE.BoxGeometry(1.3, 5.2, 1.6);
  const leftPillar = new THREE.Mesh(pillarGeo, frameMat);
  leftPillar.position.set(-10.5, 2.2, 0);
  gate.add(leftPillar);

  const rightPillar = new THREE.Mesh(pillarGeo, frameMat);
  rightPillar.position.set(10.5, 2.2, 0);
  gate.add(rightPillar);

  // Đèn hiệu dẫn đường màu hổ phách trên đỉnh hai trụ
  const beaconGeo = new THREE.BoxGeometry(0.35, 1.2, 0.35);
  const leftBeacon = new THREE.Mesh(beaconGeo, beaconMat);
  leftBeacon.position.set(-9.7, 3.6, 0.75);
  gate.add(leftBeacon);

  const rightBeacon = new THREE.Mesh(beaconGeo, beaconMat);
  rightBeacon.position.set(9.7, 3.6, 0.75);
  gate.add(rightBeacon);

  return gate;
}
