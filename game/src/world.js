// The game's rules and state, with no drawing and no browser in it: the
// turkey, the chasing farmer, the ovens, knives and fences, the corn and
// power-ups, the three stages from farmyard to kitchen, score, distance,
// lives and the escape. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing
// about screens or sound. Nothing here allocates after createWorld returns.
import {
  FARMER, FIELD, LANES, LIVES, OBSTACLE, PICKUP, POOL_SIZE, RUN, TURKEY,
} from './config.js';

export const KIND_FENCE = 'fence';
export const KIND_OVEN = 'oven';
export const KIND_KNIFE_FLY = 'knifeFly';
export const KIND_KNIFE_FALL = 'knifeFall';
export const KIND_CORN = 'corn';
export const KIND_PUMPKIN = 'pumpkin';
export const KIND_FEATHER = 'feather';
export const KIND_HAY = 'hay';

export const EVENT_HIT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_OVER_CAUGHT = 4;
export const EVENT_OVER_ESCAPED = 8;
export const EVENT_DASH = 16;
export const EVENT_HIDE = 32;
export const EVENT_STAGE = 64;

function makeSlot() {
  return { active: false, kind: KIND_FENCE, lane: 0, x: 0, y: 0, width: 0, height: 0, spin: 0 };
}

export function createWorld(random) {
  const obstacles = [];
  const pickups = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    obstacles.push(makeSlot());
    pickups.push(makeSlot());
  }
  const turkey = {
    lane: 1, x: TURKEY.x, y: LANES[1], vy: 0, jumping: false,
    invulnerable: 0, hidden: 0, runPhase: 0,
  };
  const farmer = { x: FARMER.startX, lane: 1, y: LANES[1], phase: 0 };
  const state = {
    turkey, farmer, obstacles, pickups,
    score: 0, lives: LIVES, stage: 0, elapsed: 0,
    distancePx: 0, distanceMetres: 0, spawnTimer: 1.1,
    dashTime: 0, dashCooldown: 0, runSpeed: RUN.startSpeed,
    stageAnnounced: 0,
  };
  let lastLaneChangeAt = -1;

  function reset() {
    turkey.lane = 1;
    turkey.x = TURKEY.x;
    turkey.y = LANES[1];
    turkey.vy = 0;
    turkey.jumping = false;
    turkey.invulnerable = 0;
    turkey.hidden = 0;
    turkey.runPhase = 0;
    farmer.x = FARMER.startX;
    farmer.lane = 1;
    farmer.y = LANES[1];
    for (const slot of obstacles) slot.active = false;
    for (const slot of pickups) slot.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.stage = 0;
    state.elapsed = 0;
    state.distancePx = 0;
    state.distanceMetres = 0;
    state.spawnTimer = 1.1;
    state.dashTime = 0;
    state.dashCooldown = 0;
    state.runSpeed = RUN.startSpeed;
    state.stageAnnounced = 0;
    lastLaneChangeAt = -1;
  }

  function freeSlot(list) {
    for (let index = 0; index < list.length; index += 1) {
      if (!list[index].active) return list[index];
    }
    return null;
  }

  function placeObstacle(kind, lane, x) {
    const slot = freeSlot(obstacles);
    if (slot === null) return;
    slot.active = true;
    slot.kind = kind;
    slot.lane = lane;
    slot.x = x;
    slot.spin = 0;
    if (kind === KIND_FENCE) {
      slot.width = OBSTACLE.fenceWidth;
      slot.height = OBSTACLE.fenceHeight;
      slot.y = LANES[lane] - OBSTACLE.fenceHeight;
    } else if (kind === KIND_OVEN) {
      slot.width = OBSTACLE.ovenWidth;
      slot.height = OBSTACLE.ovenHeight;
      slot.y = LANES[lane] - OBSTACLE.ovenHeight;
    } else if (kind === KIND_KNIFE_FLY) {
      slot.width = OBSTACLE.knifeFlyWidth;
      slot.height = OBSTACLE.knifeFlyHeight;
      slot.y = LANES[lane] - OBSTACLE.knifeFlyHeight - 4;
    } else {
      // A falling knife is aimed: it drops just ahead of the turkey, in the
      // lane it was thrown at, so standing still under it is a bad idea.
      slot.width = OBSTACLE.fallingWidth;
      slot.height = OBSTACLE.fallingHeight;
      slot.x = turkey.x + 420 + random() * 120;
      slot.y = -OBSTACLE.fallingHeight - random() * 120;
    }
  }

  function placePickup(kind, lane, x) {
    const slot = freeSlot(pickups);
    if (slot === null) return;
    slot.active = true;
    slot.kind = kind;
    slot.lane = lane;
    slot.x = x;
    slot.width = PICKUP.size;
    slot.height = PICKUP.size;
    slot.y = LANES[lane] - 62;
    slot.spin = 0;
  }

  /** One spawn wave: 1–2 hazards across the lanes, never blocking all three. */
  function spawnWave() {
    const stage = state.stage;
    // A Fisher-Yates shuffle of the lanes: the same seed deals the same
    // lanes in every engine, which a sort with a random comparator cannot
    // promise (its comparison count differs between JavaScript engines).
    const lanes = [0, 1, 2];
    for (let index = lanes.length - 1; index > 0; index -= 1) {
      const pick = Math.floor(random() * (index + 1));
      const held = lanes[index];
      lanes[index] = lanes[pick];
      lanes[pick] = held;
    }
    const hazardCount = random() < 0.45 + stage * 0.15 ? 2 : 1;
    let ovens = 0;
    for (let count = 0; count < hazardCount; count += 1) {
      const lane = lanes[count];
      const roll = random();
      let kind = KIND_FENCE;
      if (stage === 0) {
        kind = roll < 0.45 ? KIND_FENCE : KIND_KNIFE_FLY;
      } else if (stage === 1) {
        if (roll < 0.3) kind = KIND_OVEN;
        else if (roll < 0.55) kind = KIND_KNIFE_FALL;
        else if (roll < 0.8) kind = KIND_FENCE;
        else kind = KIND_KNIFE_FLY;
      } else if (roll < 0.4) kind = KIND_OVEN;
      else if (roll < 0.65) kind = KIND_KNIFE_FALL;
      else if (roll < 0.85) kind = KIND_FENCE;
      else kind = KIND_KNIFE_FLY;
      if (kind === KIND_OVEN) {
        ovens += 1;
        if (ovens > 1) kind = KIND_FENCE;
      }
      placeObstacle(kind, lane, FIELD.width + 40 + count * 90 + random() * 60);
    }
    // Corn in a lane the wave left free, a pumpkin or feather now and then,
    // and a haystack to hide in when the farmer is breathing down the turkey.
    const freeLane = lanes[hazardCount] ?? lanes[0];
    if (random() < 0.75) {
      const cobs = 1 + Math.floor(random() * 3);
      for (let index = 0; index < cobs; index += 1) {
        placePickup(KIND_CORN, freeLane, FIELD.width + 120 + index * 70);
      }
    } else if (random() < 0.5) {
      placePickup(KIND_PUMPKIN, freeLane, FIELD.width + 140);
    } else {
      placePickup(KIND_FEATHER, freeLane, FIELD.width + 140);
    }
    const farmerGap = turkey.x - farmer.x;
    if (farmerGap < 160 && random() < 0.5) {
      // Only when he is really close: a haystack in a random lane to hide in.
      placePickup(KIND_HAY, Math.floor(random() * 3), FIELD.width + 260);
    }
  }

  function spawnGap() {
    return Math.max(
      OBSTACLE.minGap,
      OBSTACLE.spawnGap - OBSTACLE.gapPerStage * state.stage,
    ) * (0.85 + random() * 0.3);
  }

  function overlapsTurkey(slot) {
    const turkeyLeft = turkey.x - TURKEY.width / 2;
    const turkeyRight = turkey.x + TURKEY.width / 2;
    return slot.x < turkeyRight - 6 && slot.x + slot.width > turkeyLeft + 6;
  }

  /**
   * One fixed step. `controls` carries laneDir (-1/0/1, edge-triggered lane
   * changes), nudge (-1/0/1), jump and dash presses. With `harmless` set (the
   * title screen's backdrop) things scroll and spawn but nothing can hit
   * the turkey and the farmer never catches it.
   */
  function step(dt, controls, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (turkey.invulnerable > 0) turkey.invulnerable = Math.max(0, turkey.invulnerable - dt);
    if (turkey.hidden > 0) turkey.hidden = Math.max(0, turkey.hidden - dt);
    if (state.dashCooldown > 0) state.dashCooldown = Math.max(0, state.dashCooldown - dt);
    if (state.dashTime > 0) state.dashTime = Math.max(0, state.dashTime - dt);

    // Lane changes happen on a held key with a short cooldown between them:
    // a quick tap moves one lane, holding the key keeps moving, and a
    // steering command that stays on for several steps never double-fires.
    // The turkey's feet snap to the new lane at once (the renderer smooths
    // the slide for the eye), so a switch is a real dodge, not a slow climb
    // through the fence in the lane it just left.
    if (controls.laneDir !== 0 && state.elapsed - lastLaneChangeAt >= 0.18) {
      const nextLane = Math.min(2, Math.max(0, turkey.lane + controls.laneDir));
      if (nextLane !== turkey.lane) {
        turkey.lane = nextLane;
        lastLaneChangeAt = state.elapsed;
        if (!turkey.jumping) turkey.y = LANES[nextLane];
      }
    }

    // Jump, dash and the left/right nudge.
    if (controls.jump && !turkey.jumping) {
      turkey.jumping = true;
      turkey.vy = TURKEY.jumpVelocity;
    }
    if (controls.dash && state.dashCooldown <= 0 && state.dashTime <= 0) {
      state.dashTime = RUN.dashTime;
      state.dashCooldown = RUN.dashCooldown;
      farmer.x = Math.max(FARMER.startX, farmer.x - FARMER.dashPushback);
      events |= EVENT_DASH;
    }
    turkey.x = Math.min(
      TURKEY.maxX,
      Math.max(TURKEY.minX, turkey.x + controls.nudge * TURKEY.nudge * dt),
    );

    // Vertical motion: jump arc, then settle back onto the current lane.
    const laneY = LANES[turkey.lane];
    if (turkey.jumping) {
      turkey.vy -= TURKEY.gravity * dt;
      turkey.y -= turkey.vy * dt;
      if (turkey.y >= laneY) {
        turkey.y = laneY;
        turkey.vy = 0;
        turkey.jumping = false;
      }
    } else if (turkey.y !== laneY) {
      const stepY = TURKEY.laneMove * dt;
      turkey.y += turkey.y < laneY
        ? Math.min(stepY, laneY - turkey.y)
        : -Math.min(stepY, turkey.y - laneY);
    }
    turkey.runPhase += dt * (turkey.jumping ? 6 : 14);

    // The world scrolls; the turkey's escape distance and stage grow with it.
    const dashing = state.dashTime > 0;
    state.runSpeed = RUN.startSpeed + RUN.speedPerStage * state.stage;
    const speed = state.runSpeed * (dashing ? RUN.dashSpeed : 1);
    state.distancePx += speed * dt;
    state.distanceMetres = Math.floor(state.distancePx * RUN.metresPerPx);
    state.score += speed * dt * RUN.metresPerPx;
    const stage = Math.min(2, Math.floor(state.distanceMetres / RUN.stageLength));
    if (stage !== state.stage) {
      state.stage = stage;
      state.stageAnnounced = stage;
      events |= EVENT_STAGE;
    }

    // The farmer gains ground while the turkey runs — unless it is hidden.
    if (!harmless && turkey.hidden <= 0) {
      farmer.x += (FARMER.baseGain + FARMER.gainPerStage * state.stage) * dt;
    }
    farmer.lane += (turkey.lane - farmer.lane) * Math.min(1, dt * 3);
    farmer.y = LANES[1] + (LANES[Math.round(farmer.lane)] - LANES[1]);
    farmer.phase += dt * 13;

    // Spawn waves and scroll everything left.
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnWave();
      state.spawnTimer = spawnGap();
    }
    for (const slot of obstacles) {
      if (!slot.active) continue;
      slot.x -= speed * dt;
      slot.spin += dt * 9;
      if (slot.kind === KIND_KNIFE_FALL) {
        slot.y += OBSTACLE.fallSpeed * dt;
        if (slot.y >= LANES[slot.lane] - 10) slot.active = false;
      }
      if (slot.x + slot.width < -140) slot.active = false;
    }
    for (const slot of pickups) {
      if (!slot.active) continue;
      slot.x -= speed * dt;
      slot.spin += dt * 3;
      if (slot.x + slot.width < -140) slot.active = false;
    }

    if (harmless) return events;

    // Collisions with hazards, judged in the turkey's own lane: its feet and
    // head against each hazard's vertical span, so a jump that lifts the
    // turkey clear of a fence or a low knife really clears it, and an oven —
    // too tall to jump — can only be dodged by changing lanes. (A jump never
    // changes lanes, so the lane above's fences cannot clip a jumping bird.)
    const bodyTop = turkey.y - TURKEY.height;
    for (const slot of obstacles) {
      if (!slot.active || slot.lane !== turkey.lane || !overlapsTurkey(slot)) continue;
      const laneY = LANES[slot.lane];
      let hit = false;
      if (slot.kind === KIND_FENCE) {
        // Cleared only when the turkey's feet are above the fence top.
        hit = turkey.y > laneY - OBSTACLE.fenceHeight - 4 && bodyTop < laneY;
      } else if (slot.kind === KIND_OVEN) {
        hit = bodyTop < laneY && turkey.y > laneY - OBSTACLE.ovenHeight;
      } else if (slot.kind === KIND_KNIFE_FLY) {
        // A blade skimming the ground: jump it or change lanes.
        hit = turkey.y > laneY - 34 && bodyTop < laneY;
      } else if (slot.kind === KIND_KNIFE_FALL) {
        hit = slot.y + slot.height > bodyTop + 8 && slot.y < turkey.y;
      }
      if (!hit || turkey.invulnerable > 0 || turkey.hidden > 0) continue;
      state.lives -= 1;
      turkey.invulnerable = 1.5;
      farmer.x += FARMER.lungeOnHit;
      events |= EVENT_HIT;
      if (slot.kind !== KIND_OVEN) slot.active = false;
      if (state.lives <= 0) {
        events |= EVENT_OVER_CAUGHT;
        return events;
      }
    }

    // Pickups: corn, pumpkin, a feather that refills the dash, hay to hide in.
    for (const slot of pickups) {
      if (!slot.active || slot.lane !== turkey.lane || !overlapsTurkey(slot)) continue;
      const top = turkey.y - TURKEY.height;
      if (slot.y + slot.height < top || slot.y > turkey.y) continue;
      slot.active = false;
      if (slot.kind === KIND_CORN) {
        state.score += PICKUP.cornPoints;
        events |= EVENT_PICKUP;
      } else if (slot.kind === KIND_PUMPKIN) {
        state.score += PICKUP.pumpkinPoints;
        events |= EVENT_PICKUP;
      } else if (slot.kind === KIND_FEATHER) {
        state.dashCooldown = 0;
        state.score += 5;
        events |= EVENT_PICKUP;
      } else if (slot.kind === KIND_HAY) {
        turkey.hidden = 2.5;
        farmer.x = Math.max(FARMER.startX, farmer.x - FARMER.hidePushback);
        events |= EVENT_HIDE;
      }
    }

    // Caught by the farmer, or escaped to the forest gate.
    if (farmer.x >= turkey.x - FARMER.catchGap) events |= EVENT_OVER_CAUGHT;
    else if (state.distanceMetres >= RUN.escapeMetres) {
      state.score += 500;
      events |= EVENT_OVER_ESCAPED;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
