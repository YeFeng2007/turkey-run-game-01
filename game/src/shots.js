// The screenshot scenes behind ?shot=start|play|kitchen|end. Each one plays
// the real rules forward from a fresh world for a fixed number of steps,
// steered by a simple autopilot — it leaves a lane when an oven or a falling
// knife is coming down it, jumps the fences and the low knives, chases the
// corn when the way is clear and dashes when the farmer gets too close — so
// every frame is what a real run looks like, and the same seed always gives
// the same frame.
import { LANES, STEP, TURKEY } from './config.js';
import {
  EVENT_OVER_CAUGHT, EVENT_OVER_ESCAPED, KIND_FENCE, KIND_KNIFE_FLY,
  KIND_KNIFE_FALL, KIND_OVEN,
} from './world.js';
import {
  SCREEN_OVER_CAUGHT, SCREEN_OVER_ESCAPED, SCREEN_PLAY, SCREEN_TITLE,
} from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 20;
const KITCHEN_METRES = 850;
const LIMIT_SECONDS = 170;
const LOOKAHEAD = 430;

/** The nearest hazard ahead of the turkey in `lane`, or null. A hazard
 * counts while any of it still overlaps the turkey's ground — one whose
 * front has passed but whose tail is still at the turkey's beak is not
 * "behind" it yet. */
function hazardAhead(state, lane, range) {
  let nearest = null;
  for (const slot of state.obstacles) {
    if (!slot.active || slot.lane !== lane) continue;
    if (slot.x + slot.width < state.turkey.x - 60 || slot.x > state.turkey.x + range) continue;
    const ahead = slot.x - state.turkey.x;
    if (nearest === null || slot.x < nearest.x) nearest = slot;
  }
  return nearest;
}

/** True when `lane` is safe to flee into: no oven or falling knife coming
 * down it for the next stretch, and no hazard of any kind right on top of
 * it — a fence or a low knife further out can still be jumped after the
 * switch, but one already at the turkey's beak cannot. */
function laneClear(state, lane, range) {
  for (const slot of state.obstacles) {
    if (!slot.active || slot.lane !== lane) continue;
    if (slot.x + slot.width < state.turkey.x - 60 || slot.x > state.turkey.x + range) continue;
    const ahead = slot.x - state.turkey.x;
    if (slot.kind === KIND_OVEN || slot.kind === KIND_KNIFE_FALL) return false;
    if (ahead < 200) return false;
  }
  return true;
}

function cornLane(state) {
  for (const slot of state.pickups) {
    if (!slot.active || slot.kind === 'hay') continue;
    const ahead = slot.x - state.turkey.x;
    if (ahead > 0 && ahead < LOOKAHEAD && hazardAhead(state, slot.lane, ahead + 60) === null) {
      return slot.lane;
    }
  }
  return null;
}

/** The lane of a haystack ahead, for hiding when the farmer is close. */
function hayLane(state) {
  for (const slot of state.pickups) {
    if (!slot.active || slot.kind !== 'hay') continue;
    const ahead = slot.x - state.turkey.x;
    if (ahead > 0 && ahead < LOOKAHEAD) return slot.lane;
  }
  return null;
}

/** One autopilot decision. `memory` holds the lane change it is mid-pulse. */
function autopilot(state, memory) {
  const turkey = state.turkey;
  const controls = { laneDir: 0, nudge: 0, jump: false, dash: false };
  // Finish a lane change pulse before deciding again.
  if (memory.pulse !== 0) {
    controls.laneDir = memory.pulse;
    memory.pulse = 0;
    return controls;
  }
  const danger = hazardAhead(state, turkey.lane, LOOKAHEAD);
  // Dash first: when the farmer is close, a dash is worth more than a
  // perfect line — unless a hazard is right on top of the turkey, when the
  // extra speed would only rush the collision.
  if (turkey.x - state.farmer.x < 170 && state.dashCooldown <= 0
    && (danger === null || danger.x - turkey.x > 300)) {
    controls.dash = true;
  }
  if (danger !== null) {
    if (danger.kind === KIND_OVEN || danger.kind === KIND_KNIFE_FALL) {
      // Leave the lane: pick the nearest lane with no oven or falling knife.
      const options = [0, 1, 2].filter((lane) => lane !== turkey.lane);
      options.sort((a, b) => Math.abs(a - turkey.lane) - Math.abs(b - turkey.lane));
      for (const lane of options) {
        if (laneClear(state, lane, LOOKAHEAD)) {
          memory.pulse = lane > turkey.lane ? 1 : -1;
          controls.laneDir = memory.pulse;
          memory.pulse = 0;
          return controls;
        }
      }
      // No clear lane: jump anyway and hope the fall misses.
      controls.jump = !turkey.jumping;
      return controls;
    }
    if (danger.kind === KIND_FENCE || danger.kind === KIND_KNIFE_FLY) {
      // Jump late, so the turkey is still high when the hazard reaches it.
      const ahead = danger.x - turkey.x;
      if (ahead < 100 && !turkey.jumping) {
        controls.jump = true;
        return controls;
      }
      if (turkey.jumping && ahead < 260) {
        // Already airborne and this one will still be there at landing:
        // slip into a clear lane instead of landing on it.
        const options = [0, 1, 2].filter((lane) => lane !== turkey.lane);
        options.sort((a, b) => Math.abs(a - turkey.lane) - Math.abs(b - turkey.lane));
        for (const lane of options) {
          if (laneClear(state, lane, LOOKAHEAD)) {
            controls.laneDir = lane > turkey.lane ? 1 : -1;
            return controls;
          }
        }
      }
      return controls;
    }
  }
  // The farmer is close and a haystack is ahead: run for it and hide.
  if (turkey.x - state.farmer.x < 200) {
    const hay = hayLane(state);
    if (hay !== null && hay !== turkey.lane && hazardAhead(state, hay, 420) === null) {
      controls.laneDir = hay > turkey.lane ? 1 : -1;
      return controls;
    }
  }
  // No danger: drift toward the corn, or back to the middle lane — but only
  // into a lane with nothing at all coming down it for the next stretch.
  const target = cornLane(state) ?? 1;
  if (target !== turkey.lane && hazardAhead(state, target, 420) === null) {
    controls.laneDir = target > turkey.lane ? 1 : -1;
    return controls;
  }
  return controls;
}

function runForward(world, seconds, pilot) {
  const memory = { pulse: 0 };
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const controls = pilot ? autopilot(world.state, memory) : { laneDir: 0, nudge: 0, jump: false, dash: false };
    const events = world.step(STEP, controls, false);
    if (events & (EVENT_OVER_CAUGHT | EVENT_OVER_ESCAPED)) return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. Unknown names stage the title screen.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    runForward(world, PLAY_SECONDS, true);
    const over = world.state.lives === 0;
    return { screen: over ? SCREEN_OVER_CAUGHT : SCREEN_PLAY, best: Math.floor(world.state.score) };
  }
  if (name === 'kitchen') {
    const memory = { pulse: 0 };
    const steps = Math.floor(LIMIT_SECONDS / STEP);
    for (let index = 0; index < steps; index += 1) {
      const events = world.step(STEP, autopilot(world.state, memory), false);
      if (events & (EVENT_OVER_CAUGHT | EVENT_OVER_ESCAPED)) break;
      if (world.state.distanceMetres >= KITCHEN_METRES) break;
    }
    const over = world.state.lives === 0;
    return { screen: over ? SCREEN_OVER_CAUGHT : SCREEN_PLAY, best: Math.floor(world.state.score) };
  }
  if (name === 'end') {
    const events = runForward(world, LIMIT_SECONDS, true);
    const escaped = (events & EVENT_OVER_ESCAPED) !== 0
      || world.state.distanceMetres >= 1200;
    return {
      screen: escaped ? SCREEN_OVER_ESCAPED : SCREEN_OVER_CAUGHT,
      best: Math.floor(world.state.score),
    };
  }
  for (let index = 0; index < START_SECONDS / STEP; index += 1) {
    world.step(STEP, { laneDir: 0, nudge: 0, jump: false, dash: false }, true);
  }
  return { screen: SCREEN_TITLE, best: 0 };
}

// Re-exported for the play-test harness: how far the turkey got.
export function shotSummary(world) {
  return {
    score: Math.floor(world.state.score),
    distanceMetres: world.state.distanceMetres,
    lives: world.state.lives,
    stage: world.state.stage,
    farmerGap: Math.round(world.state.turkey.x - world.state.farmer.x),
  };
}
