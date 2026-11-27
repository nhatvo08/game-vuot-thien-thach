/**
 * game/rules.ts
 * Module chứa toàn bộ logic vật lý, va chạm, độ khó và tính điểm thuần túy (pure functions)
 * tách rời khỏi Three.js và React để dễ dàng kiểm thử đơn vị (unit test).
 */

export type GameState = 'loading' | 'title' | 'playing' | 'paused' | 'gameover';

export type ObstacleKind = 'asteroid' | 'drone' | 'barrier_low' | 'barrier_pylon' | 'energy';

export interface PlayerPhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  invulnTimer: number;
  squashX: number;
  squashY: number;
  bankAngle: number;
  pitchAngle: number;
}

export interface PlayerInputFrame {
  moveX: number; // -1 (trái) đến +1 (phải)
  moveZ: number; // -1 (tiến/tăng tốc) đến +1 (lùi/giảm tốc)
  jumpPressed: boolean; // edge trigger vừa nhấn Space
  jumpHeld: boolean; // đang giữ phím Space
  boostHeld: boolean; // đang giữ phím tăng tốc
}

export interface PhysicsStepResult {
  justJumped: boolean;
  justLanded: boolean;
  isBoosting: boolean;
}

export interface DifficultyParams {
  level: number;
  forwardSpeed: number;
  spawnInterval: number;
  droneChance: number;
  barrierChance: number;
  clusterChance: number;
  energyChance: number;
}

export interface ColliderEntity {
  kind: ObstacleKind;
  x: number;
  y: number;
  z: number;
  radius: number;
  halfWidth?: number;
  halfHeight?: number;
  halfDepth?: number;
}

export interface HighScoreEntry {
  score: number;
  time: number;
  dodged: number;
  date: string;
}

// Hằng số vật lý & giới hạn đường bay vũ trụ
export const TRACK_HALF_WIDTH = 7.4;
export const PLAYER_Z_MIN = -2.4;
export const PLAYER_Z_MAX = 2.6;
export const DECK_BASE_Y = 0.65; // Độ cao lơ lửng mặc định của phi thuyền trên mặt sàn
export const GRAVITY = 38.0;
export const JUMP_VELOCITY = 15.2;
export const COYOTE_TIME = 0.12;
export const JUMP_BUFFER_TIME = 0.13;
export const LATERAL_ACCEL = 64.0;
export const LATERAL_DAMPING = 9.5;
export const MAX_LATERAL_SPEED = 16.5;
export const Z_MOVE_SPEED = 9.0;
export const PLAYER_COLLISION_RADIUS = 0.78;
export const MAX_PLAYER_HP = 4;
export const MAX_PLAYER_ENERGY = 100;
export const INVULN_DURATION = 1.4;
export const HITSTOP_DURATION = 0.055;
export const HIGH_SCORE_STORAGE_KEY = 'astral_drift_high_scores_v1';

/**
 * Khởi tạo trạng thái vật lý ban đầu của phi thuyền
 */
export function createInitialPlayerState(): PlayerPhysicsState {
  return {
    x: 0,
    y: DECK_BASE_Y,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    coyoteTimer: COYOTE_TIME,
    jumpBufferTimer: 0,
    hp: MAX_PLAYER_HP,
    maxHp: MAX_PLAYER_HP,
    energy: MAX_PLAYER_ENERGY,
    maxEnergy: MAX_PLAYER_ENERGY,
    invulnTimer: 0,
    squashX: 1,
    squashY: 1,
    bankAngle: 0,
    pitchAngle: 0,
  };
}

/**
 * Tính toán các thông số độ khó tăng dần theo thời gian sống sót.
 * 10-15 giây đầu thân thiện để người chơi làm quen điều khiển.
 */
export function computeDifficulty(elapsedSeconds: number): DifficultyParams {
  const t = Math.max(0, elapsedSeconds);
  const progress = Math.min(1, t / 120); // Đạt đỉnh khó dần sau 2 phút
  const level = Math.min(10, 1 + Math.floor(t / 15));

  const forwardSpeed = 24 + progress * 34; // 24 -> 58 m/s
  const spawnInterval = Math.max(0.34, 1.05 - progress * 0.68); // 1.05s -> 0.37s
  const droneChance = t < 8 ? 0 : Math.min(0.28, ((t - 8) / 60) * 0.28);
  const barrierChance = t < 4 ? 0.08 : Math.min(0.28, 0.14 + progress * 0.14);
  const clusterChance = t < 12 ? 0 : Math.min(0.42, ((t - 12) / 70) * 0.42);
  const energyChance = 0.22;

  return {
    level,
    forwardSpeed,
    spawnInterval,
    droneChance,
    barrierChance,
    clusterChance,
    energyChance,
  };
}

/**
 * Cập nhật vật lý phi thuyền mỗi khung hình theo delta-time (độc lập FPS).
 * Bao gồm: gia tốc ngang, trọng lực, nhảy (coyote time + jump buffer + cắt độ cao khi thả Space),
 * năng lượng tăng tốc và hiệu ứng nghiêng thân tàu (banking).
 */
export function stepPlayerPhysics(
  state: PlayerPhysicsState,
  input: PlayerInputFrame,
  dt: number
): PhysicsStepResult {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  let justJumped = false;
  let justLanded = false;

  // Cập nhật thời gian bất tử sau khi va chạm
  if (state.invulnTimer > 0) {
    state.invulnTimer = Math.max(0, state.invulnTimer - clampedDt);
  }

  // Năng lượng tăng tốc (Boost)
  const wantsBoost = (input.boostHeld || input.moveZ < -0.5) && state.energy > 6;
  const isBoosting = wantsBoost;
  if (isBoosting) {
    state.energy = Math.max(0, state.energy - 28 * clampedDt);
  } else {
    state.energy = Math.min(state.maxEnergy, state.energy + 11 * clampedDt);
  }

  // Gia tốc & giảm chấn phương ngang (X)
  const accelMultiplier = isBoosting ? 1.18 : 1.0;
  if (Math.abs(input.moveX) > 0.01) {
    state.vx += input.moveX * LATERAL_ACCEL * accelMultiplier * clampedDt;
  } else {
    const damp = Math.exp(-LATERAL_DAMPING * clampedDt);
    state.vx *= damp;
  }

  // Giới hạn vận tốc ngang tối đa
  const maxLat = MAX_LATERAL_SPEED * accelMultiplier;
  if (state.vx > maxLat) state.vx = maxLat;
  if (state.vx < -maxLat) state.vx = -maxLat;
  if (Math.abs(state.vx) < 0.02 && Math.abs(input.moveX) < 0.01) {
    state.vx = 0;
  }

  state.x += state.vx * clampedDt;
  if (state.x < -TRACK_HALF_WIDTH) {
    state.x = -TRACK_HALF_WIDTH;
    state.vx = Math.max(0, state.vx * -0.2);
  } else if (state.x > TRACK_HALF_WIDTH) {
    state.x = TRACK_HALF_WIDTH;
    state.vx = Math.min(0, state.vx * -0.2);
  }

  // Di chuyển tiến / lùi nhẹ trong vùng an toàn Z (W/S)
  const targetVz = input.moveZ * Z_MOVE_SPEED;
  const zAlpha = 1 - Math.exp(-8 * clampedDt);
  state.vz += (targetVz - state.vz) * zAlpha;
  state.z += state.vz * clampedDt;
  if (state.z < PLAYER_Z_MIN) {
    state.z = PLAYER_Z_MIN;
    state.vz = 0;
  } else if (state.z > PLAYER_Z_MAX) {
    state.z = PLAYER_Z_MAX;
    state.vz = 0;
  }

  // Bộ đệm nhảy (Jump Buffer) & thời gian Coyote Time
  if (input.jumpPressed) {
    state.jumpBufferTimer = JUMP_BUFFER_TIME;
  } else if (state.jumpBufferTimer > 0) {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - clampedDt);
  }

  if (state.grounded) {
    state.coyoteTimer = COYOTE_TIME;
  } else if (state.coyoteTimer > 0) {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - clampedDt);
  }

  // Thực hiện nhảy bằng lực đẩy phản lực đứng
  if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
    state.vy = JUMP_VELOCITY;
    state.grounded = false;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    state.squashX = 0.84;
    state.squashY = 1.2;
    justJumped = true;
  }

  // Cắt độ cao nhảy nếu thả phím Space sớm khi đang bay lên
  if (!input.jumpHeld && state.vy > 4.5) {
    state.vy *= Math.pow(0.48, clampedDt * 18);
  }

  // Áp dụng trọng lực phương đứng (Y)
  if (!state.grounded || state.vy !== 0) {
    state.vy -= GRAVITY * clampedDt;
    state.y += state.vy * clampedDt;
    if (state.y <= DECK_BASE_Y) {
      if (!state.grounded && state.vy < -2.0) {
        justLanded = true;
        state.squashX = 1.2;
        state.squashY = 0.8;
      }
      state.y = DECK_BASE_Y;
      state.vy = 0;
      state.grounded = true;
    }
  }

  // Hồi phục biến dạng squash-and-stretch mượt mà
  const squashAlpha = 1 - Math.exp(-14 * clampedDt);
  state.squashX += (1 - state.squashX) * squashAlpha;
  state.squashY += (1 - state.squashY) * squashAlpha;

  // Tính góc nghiêng cánh (bank) & ngẩng mũi (pitch)
  const targetBank = -(state.vx / MAX_LATERAL_SPEED) * 0.48;
  const targetPitch = Math.max(-0.28, Math.min(0.32, state.vy * 0.022 - input.moveZ * 0.06));
  const rotAlpha = 1 - Math.exp(-11 * clampedDt);
  state.bankAngle += (targetBank - state.bankAngle) * rotAlpha;
  state.pitchAngle += (targetPitch - state.pitchAngle) * rotAlpha;

  return { justJumped, justLanded, isBoosting };
}

/**
 * Kiểm tra va chạm chính xác giữa hình cầu (phi thuyền) và khối hộp AABB (cổng la-de / rào chắn)
 */
export function checkSphereAABBCollision(
  sx: number,
  sy: number,
  sz: number,
  sr: number,
  bx: number,
  by: number,
  bz: number,
  hw: number,
  hh: number,
  hd: number
): boolean {
  const closestX = Math.max(bx - hw, Math.min(sx, bx + hw));
  const closestY = Math.max(by - hh, Math.min(sy, by + hh));
  const closestZ = Math.max(bz - hd, Math.min(sz, bz + hd));

  const dx = sx - closestX;
  const dy = sy - closestY;
  const dz = sz - closestZ;

  return dx * dx + dy * dy + dz * dz < sr * sr;
}

/**
 * Kiểm tra va chạm giữa phi thuyền và một chướng ngại vật hoặc lõi năng lượng
 */
export function checkEntityCollision(
  playerX: number,
  playerY: number,
  playerZ: number,
  entity: ColliderEntity
): boolean {
  const pr = entity.kind === 'energy' ? PLAYER_COLLISION_RADIUS * 1.45 : PLAYER_COLLISION_RADIUS;

  if (entity.kind === 'barrier_low' || entity.kind === 'barrier_pylon') {
    const hw = entity.halfWidth ?? 2.2;
    const hh = entity.halfHeight ?? 0.9;
    const hd = entity.halfDepth ?? 0.45;
    return checkSphereAABBCollision(
      playerX,
      playerY,
      playerZ,
      pr * 0.85,
      entity.x,
      entity.y,
      entity.z,
      hw,
      hh,
      hd
    );
  }

  // Va chạm cầu-cầu cho thiên thạch, drone và lõi năng lượng (có hệ số hitbox công bằng 0.84)
  const hitScale = entity.kind === 'energy' ? 1.15 : 0.84;
  const combinedR = pr + entity.radius * hitScale;
  const dx = playerX - entity.x;
  const dy = playerY - entity.y;
  const dz = playerZ - entity.z;
  return dx * dx + dy * dy + dz * dz < combinedR * combinedR;
}

/**
 * Tính điểm cộng thêm mỗi khung hình dựa trên tốc độ, combo và trạng thái tăng tốc
 */
export function computeFrameScore(
  dt: number,
  forwardSpeed: number,
  combo: number,
  isBoosting: boolean
): number {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  const boostFactor = isBoosting ? 1.65 : 1.0;
  const comboFactor = 1 + Math.min(4, Math.floor(combo / 3)) * 0.25;
  return clampedDt * forwardSpeed * 1.4 * boostFactor * comboFactor;
}

/**
 * Xử lý sát thương khi phi thuyền trúng vật cản, trả về trạng thái sống/chết
 */
export function applyPlayerDamage(state: PlayerPhysicsState, damage = 1): {
  damaged: boolean;
  isDead: boolean;
} {
  if (state.invulnTimer > 0 || state.hp <= 0) {
    return { damaged: false, isDead: state.hp <= 0 };
  }
  state.hp = Math.max(0, state.hp - damage);
  state.invulnTimer = INVULN_DURATION;
  return { damaged: true, isDead: state.hp <= 0 };
}

/**
 * Chèn một kỷ lục mới vào danh sách top điểm cao và sắp xếp giảm dần
 */
export function mergeHighScores(
  existing: HighScoreEntry[],
  candidate: HighScoreEntry,
  limit = 5
): { entries: HighScoreEntry[]; isNewRecord: boolean } {
  const prevBest = existing.length > 0 ? existing[0].score : 0;
  const isNewRecord = candidate.score > prevBest && candidate.score > 0;
  const merged = [...existing, candidate]
    .filter((e) => Number.isFinite(e.score) && e.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  return { entries: merged, isNewRecord };
}

/**
 * Định dạng thời gian giây sang chuỗi MM:SS
 */
export function formatElapsedTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
