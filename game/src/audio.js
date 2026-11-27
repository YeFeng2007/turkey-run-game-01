// All sound is synthesized with WebAudio — no audio files, no network.
// Every effect is a short oscillator (or two) with an envelope, started only
// after the player has pressed something, so browsers allow it.

export function createSound() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context === null) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = null;
      }
    }
    if (context !== null && context.state === 'suspended') context.resume();
    return context;
  }

  /** One tone: frequency slides from `from` to `to` over `seconds`. */
  function tone(from, to, seconds, kind, loudness, when = 0) {
    const audio = ensure();
    if (audio === null || muted) return;
    const start = audio.currentTime + when;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = kind;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + seconds);
    gain.gain.setValueAtTime(loudness, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get isMuted() {
      return muted;
    },
    jump() {
      tone(280, 620, 0.16, 'sine', 0.16);
    },
    dash() {
      tone(900, 220, 0.28, 'sawtooth', 0.08);
      tone(1400, 300, 0.22, 'sine', 0.06);
    },
    corn() {
      tone(880, 880, 0.07, 'sine', 0.14);
      tone(1318, 1318, 0.12, 'sine', 0.14, 0.07);
    },
    pumpkin() {
      tone(660, 660, 0.08, 'triangle', 0.16);
      tone(990, 990, 0.1, 'triangle', 0.16, 0.08);
      tone(1320, 1320, 0.14, 'triangle', 0.14, 0.16);
    },
    hit() {
      tone(160, 55, 0.3, 'sawtooth', 0.22);
      tone(90, 45, 0.25, 'square', 0.1);
    },
    gobble() {
      // The turkey's own two-note gobble: a low cluck, then a higher one.
      tone(320, 180, 0.09, 'square', 0.07);
      tone(420, 220, 0.11, 'square', 0.07, 0.11);
    },
    spotted() {
      tone(220, 440, 0.18, 'sawtooth', 0.1);
    },
    hide() {
      tone(500, 900, 0.2, 'sine', 0.08);
    },
    caught() {
      tone(392, 392, 0.16, 'triangle', 0.16);
      tone(330, 330, 0.16, 'triangle', 0.16, 0.16);
      tone(262, 196, 0.4, 'triangle', 0.16, 0.32);
    },
    escaped() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((note, index) => tone(note, note, 0.22, 'triangle', 0.16, index * 0.13));
    },
    click() {
      tone(700, 700, 0.05, 'sine', 0.1);
    },
  };
}
