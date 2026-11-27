// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 playfield is scaled to fit the window and centred. Every
// sprite is flat canvas shapes — the turkey, the farmer, the ovens, the
// carving knives, the farm and the kitchen — in one autumn palette, so the
// game needs no image, font or sound file at all.
import {
  FIELD, FONT, LANES, LIVES, OBSTACLE, PALETTE, RUN, STAGES, TURKEY,
} from './config.js';
import {
  KIND_CORN, KIND_FENCE, KIND_FEATHER, KIND_HAY, KIND_KNIFE_FALL,
  KIND_KNIFE_FLY, KIND_OVEN, KIND_PUMPKIN,
} from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER_CAUGHT = 'overCaught';
export const SCREEN_OVER_ESCAPED = 'overEscaped';

const PANEL = { width: 640, top: 150, line: 34, bottom: 84 };
const ESCAPE_PX = RUN.escapeMetres / RUN.metresPerPx;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const distanceLabel = cachedLabel('');
  const bestLabel = cachedLabel('BEST ');
  const finalLabel = cachedLabel('SCORE ');
  const buttons = { start: null, again: null };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** Convert a click in CSS pixels to playfield coordinates. */
  function toLogical(cssX, cssY) {
    const ratio = window.devicePixelRatio || 1;
    return {
      x: (cssX * ratio - view.x) / view.scale,
      y: (cssY * ratio - view.y) / view.scale,
    };
  }

  const fonts = new Map();
  // The turkey's feet snap between lanes in the rules, but the eye wants a
  // slide: the drawn height chases the real one. In a screenshot the clock
  // does not advance between paints, so the first paint snaps straight to it.
  let shownY = LANES[1];
  let lastTime = 0;
  function smoothY(target, time) {
    if (time <= lastTime) {
      shownY = target;
      lastTime = time;
      return shownY;
    }
    const step = 900 * Math.min(0.1, time - lastTime);
    lastTime = time;
    shownY += Math.abs(target - shownY) <= step
      ? target - shownY
      : Math.sign(target - shownY) * step;
    return shownY;
  }
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function heart(x, y, size, filled) {
    context.fillStyle = filled ? PALETTE.wattle : 'rgba(0,0,0,0.35)';
    context.beginPath();
    context.moveTo(x, y + size * 0.35);
    context.bezierCurveTo(x - size * 0.6, y - size * 0.25, x - size * 0.25, y - size * 0.7, x, y - size * 0.2);
    context.bezierCurveTo(x + size * 0.25, y - size * 0.7, x + size * 0.6, y - size * 0.25, x, y + size * 0.35);
    context.closePath();
    context.fill();
  }

  /** The turkey: fanned tail, plump body, head, beak and wattle, legs pumping. */
  function drawTurkey(turkey, time) {
    const cx = turkey.x;
    const feet = smoothY(turkey.y, time);
    const bob = turkey.jumping ? 0 : Math.sin(turkey.runPhase) * 3;
    const lean = turkey.jumping ? -0.12 : 0.06;
    context.save();
    context.translate(cx, feet + bob);
    context.rotate(lean);
    // Tail fan, five feathers in autumn colours.
    for (let index = 0; index < 5; index += 1) {
      const angle = -Math.PI / 2 + (index - 2) * 0.42;
      context.fillStyle = PALETTE.tail[index];
      context.beginPath();
      context.ellipse(
        Math.cos(angle) * 34, -34 + Math.sin(angle) * 30,
        13, 30, angle + Math.PI / 2, 0, Math.PI * 2,
      );
      context.fill();
    }
    // Legs, alternating with the run phase.
    const legSwing = turkey.jumping ? 14 : Math.sin(turkey.runPhase) * 12;
    context.strokeStyle = PALETTE.beak;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(-8, -14);
    context.lineTo(-8 + legSwing, 0);
    context.moveTo(8, -14);
    context.lineTo(8 - legSwing, 0);
    context.stroke();
    // Body and belly.
    context.fillStyle = PALETTE.turkeyBody;
    context.beginPath();
    context.ellipse(0, -34, 40, 34, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.turkeyBelly;
    context.beginPath();
    context.ellipse(8, -24, 24, 20, 0, 0, Math.PI * 2);
    context.fill();
    // Wing.
    context.fillStyle = PALETTE.turkeyDark;
    context.beginPath();
    context.ellipse(-6, -32, 22, 13, -0.4, 0, Math.PI * 2);
    context.fill();
    // Head, beak, wattle, eye — looking right, toward freedom.
    context.fillStyle = PALETTE.head;
    context.beginPath();
    context.arc(30, -66, 15, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.beak;
    context.beginPath();
    context.moveTo(42, -70);
    context.lineTo(58, -64);
    context.lineTo(42, -59);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.wattle;
    context.beginPath();
    context.ellipse(40, -54, 5, 9, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.eye;
    context.beginPath();
    context.arc(34, -70, 3, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  /** The farmer: straw hat, red shirt, blue overalls, running hard, knife in hand. */
  function drawFarmer(farmer, gap) {
    const cx = farmer.x;
    const feet = farmer.y;
    const swing = Math.sin(farmer.phase) * 10;
    context.save();
    context.translate(cx, feet);
    // Legs.
    context.strokeStyle = PALETTE.farmerOveralls;
    context.lineWidth = 9;
    context.beginPath();
    context.moveTo(-6, -34);
    context.lineTo(-6 + swing, 0);
    context.moveTo(6, -34);
    context.lineTo(6 - swing, 0);
    context.stroke();
    // Overalls and shirt.
    context.fillStyle = PALETTE.farmerShirt;
    context.fillRect(-20, -78, 40, 46);
    context.fillStyle = PALETTE.farmerOveralls;
    context.fillRect(-18, -52, 36, 22);
    context.fillRect(-18, -78, 8, 26);
    context.fillRect(10, -78, 8, 26);
    // Arms pumping; one hand holds a carving knife.
    context.strokeStyle = PALETTE.farmerSkin;
    context.lineWidth = 7;
    context.beginPath();
    context.moveTo(-20, -72);
    context.lineTo(-32, -52 - swing);
    context.moveTo(20, -72);
    context.lineTo(34, -56 + swing);
    context.stroke();
    context.fillStyle = PALETTE.knifeBlade;
    context.beginPath();
    context.moveTo(34, -56 + swing);
    context.lineTo(52, -66 + swing);
    context.lineTo(36, -48 + swing);
    context.closePath();
    context.fill();
    // Head and straw hat.
    context.fillStyle = PALETTE.farmerSkin;
    context.beginPath();
    context.arc(0, -92, 16, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.farmerHat;
    context.beginPath();
    context.ellipse(0, -102, 26, 7, 0, 0, Math.PI * 2);
    context.fill();
    context.fillRect(-13, -116, 26, 15);
    // Angry eyebrows.
    context.strokeStyle = '#3a2410';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(-10, -98);
    context.lineTo(-2, -94);
    context.moveTo(10, -98);
    context.lineTo(2, -94);
    context.stroke();
    context.restore();
    if (gap < 170) {
      text('!', cx, feet - 132, 44, PALETTE.danger, 'center');
      text('HE IS RIGHT BEHIND YOU!', FIELD.width / 2, 108, 26, PALETTE.danger, 'center');
    }
  }

  function drawFence(slot) {
    context.fillStyle = '#8a5a2b';
    context.fillRect(slot.x, slot.y, 8, slot.height);
    context.fillRect(slot.x + slot.width - 8, slot.y, 8, slot.height);
    context.fillRect(slot.x - 4, slot.y + 12, slot.width + 8, 9);
    context.fillRect(slot.x - 4, slot.y + 32, slot.width + 8, 9);
  }

  function drawOven(slot, time) {
    // Steel body, glowing door, chimney smoke — the kitchen's hot heart.
    context.fillStyle = PALETTE.ovenBody;
    context.fillRect(slot.x, slot.y, slot.width, slot.height);
    context.fillStyle = '#22222a';
    context.fillRect(slot.x + 8, slot.y + 10, slot.width - 16, slot.height - 20);
    const flicker = 0.75 + Math.sin(time * 6 + slot.x) * 0.25;
    context.fillStyle = PALETTE.ovenDoor;
    context.globalAlpha = flicker;
    context.fillRect(slot.x + 16, slot.y + 34, slot.width - 32, 62);
    context.globalAlpha = 1;
    context.fillStyle = PALETTE.ovenGlow;
    context.fillRect(slot.x + 16, slot.y + 34, slot.width - 32, 10);
    context.fillStyle = '#c9ced6';
    context.fillRect(slot.x + 14, slot.y + 104, slot.width - 28, 8);
    // Heat shimmer and smoke.
    context.strokeStyle = 'rgba(255, 179, 71, 0.7)';
    context.lineWidth = 3;
    for (let index = 0; index < 3; index += 1) {
      const waveX = slot.x + 22 + index * 26;
      context.beginPath();
      context.moveTo(waveX, slot.y - 6);
      context.quadraticCurveTo(waveX + 6, slot.y - 18, waveX, slot.y - 30);
      context.stroke();
    }
    context.fillStyle = 'rgba(220, 220, 220, 0.55)';
    context.beginPath();
    context.arc(slot.x + slot.width / 2, slot.y - 44 - (time * 12 % 30), 10, 0, Math.PI * 2);
    context.fill();
    text('HOT!', slot.x + slot.width / 2, slot.y - 52, 18, PALETTE.danger, 'center');
  }

  function drawKnife(slot, flying) {
    context.save();
    context.translate(slot.x + slot.width / 2, slot.y + slot.height / 2);
    if (flying) context.rotate(slot.spin);
    context.fillStyle = PALETTE.knifeBlade;
    context.beginPath();
    context.moveTo(-slot.width / 2, 0);
    context.lineTo(slot.width / 2 - 12, -slot.height / 2);
    context.lineTo(slot.width / 2, 0);
    context.lineTo(slot.width / 2 - 12, slot.height / 2);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.knifeHandle;
    context.fillRect(-slot.width / 2 - 12, -5, 14, 10);
    context.restore();
  }

  function drawPickup(slot) {
    const cx = slot.x + slot.width / 2;
    const cy = slot.y + slot.height / 2;
    if (slot.kind === KIND_CORN) {
      context.fillStyle = PALETTE.cornHusk;
      context.beginPath();
      context.ellipse(cx - 12, cy + 6, 7, 14, 0.5, 0, Math.PI * 2);
      context.ellipse(cx + 12, cy + 6, 7, 14, -0.5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.corn;
      context.beginPath();
      context.ellipse(cx, cy, 11, 17, 0, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#d9a91f';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(cx - 6, cy - 10);
      context.lineTo(cx - 6, cy + 10);
      context.moveTo(cx, cy - 12);
      context.lineTo(cx, cy + 12);
      context.moveTo(cx + 6, cy - 10);
      context.lineTo(cx + 6, cy + 10);
      context.stroke();
    } else if (slot.kind === KIND_PUMPKIN) {
      context.fillStyle = PALETTE.pumpkin;
      context.beginPath();
      context.ellipse(cx, cy, 17, 15, 0, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#b34d12';
      context.lineWidth = 2;
      context.beginPath();
      context.ellipse(cx, cy, 9, 15, 0, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = PALETTE.cornHusk;
      context.fillRect(cx - 2, cy - 20, 4, 8);
    } else if (slot.kind === KIND_FEATHER) {
      context.fillStyle = PALETTE.feather;
      context.beginPath();
      context.ellipse(cx, cy, 7, 16, 0.6, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#c98f1f';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(cx, cy + 16);
      context.lineTo(cx - 8, cy - 14);
      context.stroke();
    } else if (slot.kind === KIND_HAY) {
      context.fillStyle = PALETTE.hay;
      context.beginPath();
      context.arc(cx, cy + 10, 26, Math.PI, 0);
      context.closePath();
      context.fill();
      context.strokeStyle = '#b98f1f';
      context.lineWidth = 2;
      for (let index = -2; index <= 2; index += 1) {
        context.beginPath();
        context.moveTo(cx + index * 9, cy - 8);
        context.lineTo(cx + index * 9, cy + 8);
        context.stroke();
      }
      text('HIDE!', cx, cy - 22, 16, PALETTE.text, 'center');
    }
  }

  function drawScenery(state, time) {
    const stage = STAGES[state.stage];
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.groundTop);
    gradient.addColorStop(0, stage.skyTop);
    gradient.addColorStop(1, stage.sky);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.groundTop);
    // Sun and drifting clouds.
    context.fillStyle = '#fff3c9';
    context.beginPath();
    context.arc(1120, 84, 42, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (let index = 0; index < 3; index += 1) {
      const cloudX = ((index * 460 + 120 - state.distancePx * 0.08) % 1400 + 1400) % 1400 - 60;
      context.beginPath();
      context.ellipse(cloudX, 90 + index * 46, 62, 20, 0, 0, Math.PI * 2);
      context.fill();
    }
    if (state.stage < 2) {
      // Barn and trees on the horizon.
      const barnX = 880 - (state.distancePx * 0.15 % 1280);
      context.fillStyle = '#a03a24';
      context.fillRect(barnX, 268, 150, 112);
      context.fillStyle = '#7a2a18';
      context.beginPath();
      context.moveTo(barnX - 12, 268);
      context.lineTo(barnX + 75, 216);
      context.lineTo(barnX + 162, 268);
      context.closePath();
      context.fill();
      context.fillStyle = '#5a8a3c';
      for (let index = 0; index < 5; index += 1) {
        const treeX = ((index * 300 + 200 - state.distancePx * 0.2) % 1400 + 1400) % 1400 - 60;
        context.beginPath();
        context.moveTo(treeX, 300);
        context.lineTo(treeX + 26, 350);
        context.lineTo(treeX - 26, 350);
        context.closePath();
        context.fill();
        context.fillRect(treeX - 3, 350, 6, 30);
      }
    } else {
      // Kitchen stage: tiled wall, a window, hanging pans.
      context.fillStyle = '#8a4a3a';
      context.fillRect(0, 0, FIELD.width, FIELD.groundTop);
      context.strokeStyle = 'rgba(255,255,255,0.18)';
      context.lineWidth = 2;
      for (let y = 40; y < FIELD.groundTop; y += 56) {
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(FIELD.width, y);
        context.stroke();
      }
      for (let x = 0; x < FIELD.width; x += 84) {
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x, FIELD.groundTop);
        context.stroke();
      }
      context.fillStyle = '#ffe9a8';
      context.fillRect(180, 60, 150, 120);
      context.strokeStyle = '#7a4a1f';
      context.lineWidth = 6;
      context.strokeRect(180, 60, 150, 120);
      context.beginPath();
      context.moveTo(255, 60);
      context.lineTo(255, 180);
      context.moveTo(180, 120);
      context.lineTo(330, 120);
      context.stroke();
      context.fillStyle = '#3c3c46';
      for (let index = 0; index < 3; index += 1) {
        context.beginPath();
        context.arc(560 + index * 120, 130, 30, 0, Math.PI * 2);
        context.fill();
        context.fillRect(556 + index * 120, 96, 8, 12);
      }
    }
    // Ground and the three running lanes.
    context.fillStyle = stage.ground;
    context.fillRect(0, FIELD.groundTop, FIELD.width, FIELD.height - FIELD.groundTop);
    context.fillStyle = stage.track;
    context.fillRect(0, 396, FIELD.width, 290);
    context.strokeStyle = 'rgba(255, 246, 224, 0.35)';
    context.lineWidth = 3;
    context.setLineDash([26, 30]);
    context.lineDashOffset = -(state.distancePx % 56);
    for (const lane of LANES) {
      context.beginPath();
      context.moveTo(0, lane + 52);
      context.lineTo(FIELD.width, lane + 52);
      context.stroke();
    }
    context.setLineDash([]);
    context.lineDashOffset = 0;
    // The forest gate, rolling in as the escape nears.
    const gateOffset = ESCAPE_PX - state.distancePx;
    if (gateOffset < 1500) {
      const gateX = state.turkey.x + gateOffset;
      context.fillStyle = '#3c6b2f';
      context.beginPath();
      context.moveTo(gateX - 60, 700);
      context.lineTo(gateX - 60, 420);
      context.lineTo(gateX + 60, 420);
      context.lineTo(gateX + 60, 700);
      context.closePath();
      context.fill();
      context.fillStyle = '#2c5223';
      context.fillRect(gateX - 78, 400, 156, 26);
      text('FOREST — FREEDOM!', gateX, 392, 24, PALETTE.good, 'center');
    }
  }

  function drawField(state, time) {
    drawScenery(state, time);
    for (const slot of state.pickups) {
      if (slot.active) drawPickup(slot);
    }
    for (const slot of state.obstacles) {
      if (!slot.active) continue;
      if (slot.kind === KIND_FENCE) drawFence(slot);
      else if (slot.kind === KIND_OVEN) drawOven(slot, time);
      else if (slot.kind === KIND_KNIFE_FLY) drawKnife(slot, true);
      else if (slot.kind === KIND_KNIFE_FALL) drawKnife(slot, false);
    }
    const gap = state.turkey.x - state.farmer.x;
    drawFarmer(state.farmer, gap);
    const turkey = state.turkey;
    if (turkey.hidden > 0) {
      // Hidden in a haystack: only the tail feathers poke out.
      context.fillStyle = PALETTE.hay;
      context.beginPath();
      context.arc(turkey.x, turkey.y + 4, 34, Math.PI, 0);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.tail[1];
      context.beginPath();
      context.ellipse(turkey.x - 12, turkey.y - 30, 9, 20, -0.4, 0, Math.PI * 2);
      context.ellipse(turkey.x + 12, turkey.y - 30, 9, 20, 0.4, 0, Math.PI * 2);
      context.fill();
      text('HIDDEN!', turkey.x, turkey.y - 66, 20, PALETTE.text, 'center');
    } else if (turkey.invulnerable === 0 || Math.floor(turkey.invulnerable * 10) % 2 === 1) {
      drawTurkey(turkey, time);
    }
  }

  function drawHud(state, best) {
    context.fillStyle = 'rgba(20, 12, 4, 0.72)';
    context.fillRect(0, 0, FIELD.width, 64);
    context.textBaseline = 'top';
    text(scoreLabel(Math.floor(state.score)), 24, 18, 28, PALETTE.text, 'left');
    text('STAGE ' + STAGES[state.stage].name, 24, 44, 14, PALETTE.muted, 'left');
    // Distance progress: a bar from the farm to the forest gate.
    const progress = Math.min(1, state.distanceMetres / RUN.escapeMetres);
    const barX = 420;
    const barW = 440;
    text(distanceLabel(state.distanceMetres + 'm / ' + RUN.escapeMetres + 'm'), FIELD.width / 2, 14, 22, PALETTE.text, 'center');
    context.fillStyle = 'rgba(255,255,255,0.25)';
    context.fillRect(barX, 42, barW, 12);
    context.fillStyle = PALETTE.good;
    context.fillRect(barX, 42, barW * progress, 12);
    context.fillStyle = PALETTE.text;
    context.beginPath();
    context.moveTo(barX + barW + 16, 40);
    context.lineTo(barX + barW + 26, 54);
    context.lineTo(barX + barW + 6, 54);
    context.closePath();
    context.fill();
    // Lives as hearts, dash meter, best score.
    text('LIVES', FIELD.width - 268, 18, 20, PALETTE.text, 'left');
    for (let life = 0; life < LIVES; life += 1) {
      heart(FIELD.width - 196 + life * 30, 34, 22, life < state.lives);
    }
    const dashReady = state.dashCooldown <= 0;
    context.fillStyle = 'rgba(255,255,255,0.25)';
    context.fillRect(FIELD.width - 268, 46, 120, 8);
    context.fillStyle = dashReady ? PALETTE.feather : PALETTE.muted;
    const dashFill = dashReady ? 1 : 1 - state.dashCooldown / RUN.dashCooldown;
    context.fillRect(FIELD.width - 268, 46, 120 * dashFill, 8);
    text(dashReady ? 'DASH READY (Shift)' : 'DASH…', FIELD.width - 140, 42, 13, PALETTE.muted, 'left');
    text(bestLabel(best), FIELD.width - 24, 18, 16, PALETTE.muted, 'right');
  }

  function drawButton(label, cx, y, width) {
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(cx - width / 2, y, width, 52);
    context.fillStyle = '#7a2a18';
    context.fillRect(cx - width / 2 + 3, y + 3, width - 6, 46);
    text(label, cx, y + 34, 26, PALETTE.text, 'center');
    return { x: cx - width / 2, y, width, height: 52 };
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 4;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.corn, 'center');
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen. */
  function draw(state, screen, best, time) {
    buttons.start = null;
    buttons.again = null;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state, time);
    if (screen === SCREEN_TITLE) {
      const lines = [
        'Thanksgiving dinner is coming — and YOU are the main course!',
        'Outrun the farmer from the farmyard to the kitchen and slip',
        'through the forest gate. Dodge ovens and carving knives,',
        'jump the fences, grab the corn — and hide in the haystacks.',
        '',
        'Move: ↑ ↓ or W S   •   Jump: Space or click   •   Dash: Shift',
        'Pause: P   •   Mute: M',
        bestLabel(best),
      ];
      drawPanel('GOBBLE DASH', lines, 'Press Space or click START to run!');
      buttons.start = drawButton('▶  START THE ESCAPE', FIELD.width / 2, 622, 340);
      return;
    }
    drawHud(state, best);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The farmer waits. The oven stays hot.'], 'Press P to keep running');
    } else if (screen === SCREEN_OVER_CAUGHT) {
      const lines = [
        finalLabel(Math.floor(state.score)),
        'Distance ' + state.distanceMetres + 'm  •  ' + bestLabel(best),
        'The farmer caught you — dinner is served.',
      ];
      drawPanel('CAUGHT FOR DINNER!', lines, 'Press Space or click PLAY AGAIN');
      buttons.again = drawButton('↻  PLAY AGAIN', FIELD.width / 2, 556, 300);
    } else if (screen === SCREEN_OVER_ESCAPED) {
      const lines = [
        finalLabel(Math.floor(state.score)),
        'Distance ' + state.distanceMetres + 'm  •  ' + bestLabel(best),
        'You slipped the forest gate — no dinner tonight!',
      ];
      drawPanel('ESCAPED!', lines, 'Press Space or click PLAY AGAIN');
      buttons.again = drawButton('↻  RUN AGAIN', FIELD.width / 2, 556, 300);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, buttons, toLogical };
}
