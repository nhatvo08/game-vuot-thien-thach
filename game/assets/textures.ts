/**
 * game/assets/textures.ts
 * Tạo toàn bộ texture PBR bằng HTML5 Canvas2D (procedural) và đồng bộ tiến độ
 * qua THREE.LoadingManager để hiển thị thanh tiến trình tải game (không lỗi 404).
 */
import * as THREE from 'three';

export interface ProceduralTextureBundle {
  deckAlbedo: THREE.CanvasTexture;
  deckBump: THREE.CanvasTexture;
  asteroidAlbedo: THREE.CanvasTexture;
  asteroidBump: THREE.CanvasTexture;
  hullAlbedo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Tạo texture mặt sàn hành lang quỹ đạo với các vạch làn bay phát sáng và rãnh kim loại
 */
function buildDeckTextures(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Nền hợp kim titan tối màu
  ctx.fillStyle = '#0e1626';
  ctx.fillRect(0, 0, size, size);

  // Lưới tấm hợp kim công nghiệp
  ctx.strokeStyle = '#1b2942';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 8; i++) {
    const p = (i * size) / 8;
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
  }

  // Các ô chi tiết viền giữa
  ctx.fillStyle = '#131f35';
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      if ((x + y) % 2 === 0) {
        ctx.fillRect(x * 64 + 8, y * 64 + 8, 48, 48);
      }
    }
  }

  // Hai dải biên cảnh báo màu hổ phách (amber)
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(10, 0, 10, size);
  ctx.fillRect(size - 20, 0, 10, size);

  // Vạch kẻ chéo cảnh báo dọc biên
  ctx.fillStyle = '#0b1120';
  for (let y = 0; y < size; y += 32) {
    ctx.fillRect(10, y, 10, 12);
    ctx.fillRect(size - 20, y, 10, 12);
  }

  // Hai đường dẫn hướng làn trung tâm màu xanh cyan dịu
  ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.fillRect(size * 0.34, 0, 4, size);
  ctx.fillRect(size * 0.66, 0, 4, size);

  // Vạch mũi tên định hướng chạy dọc giữa đường bay
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 4;
  for (let y = 64; y < size; y += 128) {
    ctx.beginPath();
    ctx.moveTo(size * 0.44, y + 26);
    ctx.lineTo(size * 0.5, y);
    ctx.lineTo(size * 0.56, y + 26);
    ctx.stroke();
  }

  const albedo = new THREE.CanvasTexture(canvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(1, 4);
  albedo.anisotropy = maxAnisotropy;

  // Bump map nổi rãnh kim loại (không gian tuyến tính NoColorSpace)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  bCtx.strokeStyle = '#303030';
  bCtx.lineWidth = 3;
  for (let i = 0; i <= 8; i++) {
    const p = (i * 256) / 8;
    bCtx.beginPath();
    bCtx.moveTo(0, p);
    bCtx.lineTo(256, p);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(p, 0);
    bCtx.lineTo(p, 256);
    bCtx.stroke();
  }
  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(1, 4);

  return { albedo, bump };
}

/**
 * Tạo texture bề mặt đá thiên thạch có hố va chạm và vân khoáng chất
 */
function buildAsteroidTextures(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Nền đá bazan vũ trụ
  ctx.fillStyle = '#6f6b67';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);

  // Hạt khoáng nhiễu xác định (deterministic)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 2 + rand() * 8;
    const shade = Math.floor(85 + rand() * 55);
    ctx.fillStyle = `rgb(${shade + 6}, ${shade}, ${shade - 4})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bShade = Math.floor(110 + rand() * 70);
    bCtx.fillStyle = `rgb(${bShade}, ${bShade}, ${bShade})`;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Các miệng hố thiên thạch (craters)
  for (let i = 0; i < 18; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 8 + rand() * 18;

    ctx.fillStyle = 'rgba(42, 38, 36, 0.55)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(175, 165, 152, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    bCtx.fillStyle = '#383838';
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    bCtx.fill();
  }

  const albedo = new THREE.CanvasTexture(canvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;

  return { albedo, bump };
}

/**
 * Tạo texture vỏ gốm hợp kim hàng không cho phi thuyền
 */
function buildHullTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#dce4f0';
  ctx.fillRect(0, 0, size, size);

  // Các đường ghép tấm vỏ phi thuyền
  ctx.strokeStyle = '#9aa8be';
  ctx.lineWidth = 2;
  for (let i = 0; i < size; i += 64) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }

  // Dải sơn nhận diện màu cam hổ phách
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 112, size, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Tạo bóng tiếp xúc mềm dạng radial gradient dưới phi thuyền
 */
function buildContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    4,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, 'rgba(0, 4, 12, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 6, 18, 0.34)');
  grad.addColorStop(1, 'rgba(0, 6, 18, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Nạp toàn bộ tài nguyên procedural thông qua THREE.LoadingManager
 * để đảm bảo thanh tiến độ hoạt động chính xác trên màn hình Loading.
 */
export async function loadProceduralTextures(
  manager: THREE.LoadingManager,
  maxAnisotropy: number
): Promise<ProceduralTextureBundle> {
  const items = [
    'assets/textures/orbital_deck_pbr',
    'assets/textures/asteroid_rock_pbr',
    'assets/textures/valkyrie_hull_pbr',
    'assets/textures/contact_shadow_radial',
  ];

  items.forEach((id) => manager.itemStart(id));

  const waitTick = () => new Promise<void>((resolve) => setTimeout(resolve, 25));

  await waitTick();
  const deck = buildDeckTextures(maxAnisotropy);
  manager.itemEnd(items[0]);

  await waitTick();
  const asteroid = buildAsteroidTextures(maxAnisotropy);
  manager.itemEnd(items[1]);

  await waitTick();
  const hullAlbedo = buildHullTexture(maxAnisotropy);
  manager.itemEnd(items[2]);

  await waitTick();
  const contactShadow = buildContactShadowTexture();
  manager.itemEnd(items[3]);

  return {
    deckAlbedo: deck.albedo,
    deckBump: deck.bump,
    asteroidAlbedo: asteroid.albedo,
    asteroidBump: asteroid.bump,
    hullAlbedo,
    contactShadow,
    dispose: () => {
      deck.albedo.dispose();
      deck.bump.dispose();
      asteroid.albedo.dispose();
      asteroid.bump.dispose();
      hullAlbedo.dispose();
      contactShadow.dispose();
    },
  };
}
