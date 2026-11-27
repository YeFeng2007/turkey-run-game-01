// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// play, paused, caught and escaped.
//
// ?seed=N fixes the obstacle pattern. ?shot=start|play|kitchen|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, LIVES, STEP } from './config.js';
import { createRandom } from './random.js';
import { createSound } from './audio.js';
import { createWorld, EVENT_DASH, EVENT_HIDE, EVENT_HIT, EVENT_OVER_CAUGHT, EVENT_OVER_ESCAPED, EVENT_PICKUP, EVENT_STAGE } from './world.js';
import {
  ACTION_CONFIRM, ACTION_DASH, ACTION_JUMP, ACTION_MUTE, ACTION_PAUSE, createInput,
} from './input.js';
import {
  createRenderer, SCREEN_OVER_CAUGHT, SCREEN_OVER_ESCAPED, SCREEN_PAUSED,
  SCREEN_PLAY, SCREEN_TITLE,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world.state.elapsed);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  // Jump and dash presses are queued here by handleActions and spent by the
  // next world step, so a press is never eaten by the screen handling.
  let pendingJump = false;
  let pendingDash = false;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.unlock();
    sound.gobble();
    announce('Running! Dodge the ovens and knives. Reach the forest gate.');
  }

  function endGame(escaped) {
    screen = escaped ? SCREEN_OVER_ESCAPED : SCREEN_OVER_CAUGHT;
    const score = Math.floor(world.state.score);
    if (score > best) {
      best = score;
      saveBest(best);
    }
    if (escaped) sound.escaped();
    else sound.caught();
    announce(escaped
      ? `Escaped! Score ${score}. Best ${best}.`
      : `Caught for dinner. Score ${score}. Best ${best}.`);
  }

  function buttonClicked() {
    const click = input.takeClick();
    if (click.x < 0) return false;
    const point = renderer.toLogical(click.x, click.y);
    const button = screen === SCREEN_TITLE ? renderer.buttons.start : renderer.buttons.again;
    if (button === null) return false;
    return point.x >= button.x && point.x <= button.x + button.width
      && point.y >= button.y && point.y <= button.y + button.height;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_JUMP) pendingJump = true;
    if (actions & ACTION_DASH) pendingDash = true;
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    const clickedButton = buttonClicked();
    if ((actions & ACTION_CONFIRM || clickedButton)
      && (screen === SCREEN_TITLE || screen === SCREEN_OVER_CAUGHT || screen === SCREEN_OVER_ESCAPED)) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Running!');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { laneDir: 0, nudge: 0, jump: false, dash: false }, true);
      return;
    }
    const actions = { laneDir: 0, nudge: 0, jump: false, dash: false };
    // Re-read the live input each step so a held key steers every step.
    actions.laneDir = input.laneDirection();
    actions.nudge = input.nudgeDirection();
    actions.jump = pendingJump;
    actions.dash = pendingDash;
    pendingJump = false;
    pendingDash = false;
    const events = world.step(STEP, actions, false);
    if (events & EVENT_HIT) {
      sound.hit();
      announce(world.state.lives === 1 ? 'Hit! 1 life left — the farmer is closing in!' : `Hit! ${world.state.lives} lives left.`);
    }
    if (events & EVENT_PICKUP) sound.corn();
    if (events & EVENT_DASH) sound.dash();
    if (events & EVENT_HIDE) {
      sound.hide();
      announce('Hidden in the haystack — the farmer lost you!');
    }
    if (events & EVENT_STAGE) {
      sound.spotted();
      announce(world.state.stage === 1 ? 'Into the barn — watch for the ovens!' : 'The kitchen! Ovens everywhere — almost home!');
    }
    if (events & EVENT_OVER_ESCAPED) endGame(true);
    else if (events & EVENT_OVER_CAUGHT) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, world.state.elapsed);
  }

  // Leaving the tab pauses a running game rather than letting the farmer catch the turkey unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A small handle for scripted play-tests: state, screen and a way to start.
  window.__gobble = {
    world,
    start: startGame,
    get screen() { return screen; },
    get best() { return best; },
  };

  announce('Gobble Dash. Press Space or click to start the escape.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
