import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialPlayerState,
  stepPlayerPhysics,
  computeDifficulty,
  checkEntityCollision,
  computeFrameScore,
  applyPlayerDamage,
  mergeHighScores,
  formatElapsedTime,
  DECK_BASE_Y,
  TRACK_HALF_WIDTH,
} from './rules';

test('player jumps on Space and falls back onto deck under gravity', () => {
  const player = createInitialPlayerState();
  const jumpRes = stepPlayerPhysics(
    player,
    { moveX: 0, moveZ: 0, jumpPressed: true, jumpHeld: true, boostHeld: false },
    0.016
  );
  assert.equal(jumpRes.justJumped, true);
  assert.equal(player.grounded, false);
  assert.ok(player.y > DECK_BASE_Y);

  let landed = false;
  for (let i = 0; i < 120; i++) {
    const res = stepPlayerPhysics(
      player,
      { moveX: 0, moveZ: 0, jumpPressed: false, jumpHeld: false, boostHeld: false },
      0.016
    );
    if (res.justLanded) {
      landed = true;
      break;
    }
  }
  assert.equal(landed, true);
  assert.equal(player.grounded, true);
  assert.equal(player.y, DECK_BASE_Y);
});

test('lateral movement clamps cleanly inside orbital track boundaries', () => {
  const player = createInitialPlayerState();
  for (let i = 0; i < 120; i++) {
    stepPlayerPhysics(
      player,
      { moveX: 1, moveZ: 0, jumpPressed: false, jumpHeld: false, boostHeld: false },
      0.03
    );
  }
  assert.ok(player.x <= TRACK_HALF_WIDTH);
  assert.ok(player.x >= TRACK_HALF_WIDTH - 0.01);
});

test('low plasma barrier can be jumped over safely while hitting when grounded', () => {
  const barrier = {
    kind: 'barrier_low' as const,
    x: 0,
    y: 0.65,
    z: 0,
    radius: 1,
    halfWidth: 2.5,
    halfHeight: 0.65,
    halfDepth: 0.4,
  };
  assert.equal(checkEntityCollision(0, DECK_BASE_Y, 0, barrier), true);
  // Jumping high clears the low plasma barrier
  assert.equal(checkEntityCollision(0, 2.5, 0, barrier), false);
});

test('difficulty ramps smoothly over survival time and stays approachable early', () => {
  const start = computeDifficulty(0);
  const mid = computeDifficulty(45);
  const late = computeDifficulty(120);
  assert.equal(start.droneChance, 0);
  assert.ok(mid.forwardSpeed > start.forwardSpeed);
  assert.ok(late.forwardSpeed > mid.forwardSpeed);
  assert.ok(late.spawnInterval < start.spawnInterval);
  assert.ok(late.level > start.level);
});

test('damage enforces invulnerability frames and allows defeat when HP hits zero', () => {
  const player = createInitialPlayerState();
  const hit1 = applyPlayerDamage(player, 1);
  assert.equal(hit1.damaged, true);
  assert.equal(player.hp, 3);

  // Immediate second hit during invuln window is ignored
  const hitDuringInvuln = applyPlayerDamage(player, 1);
  assert.equal(hitDuringInvuln.damaged, false);
  assert.equal(player.hp, 3);

  // Deplete remaining HP cleanly
  player.invulnTimer = 0;
  applyPlayerDamage(player, 3);
  assert.equal(player.hp, 0);
});

test('scoring, high-score merge, and time formatting work accurately', () => {
  const ptsNormal = computeFrameScore(0.05, 30, 0, false);
  const ptsBoost = computeFrameScore(0.05, 30, 6, true);
  assert.ok(ptsBoost > ptsNormal * 2);

  const { entries, isNewRecord } = mergeHighScores(
    [{ score: 500, time: 30, dodged: 12, date: '2026-11-27' }],
    { score: 1250, time: 65, dodged: 35, date: '2026-11-27' }
  );
  assert.equal(isNewRecord, true);
  assert.equal(entries[0].score, 1250);
  assert.equal(formatElapsedTime(125), '02:05');
});
