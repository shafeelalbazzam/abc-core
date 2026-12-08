/**
 * Lightweight Web Audio API alert chime (no external audio assets required).
 * Safely no-ops if AudioContext is blocked or unavailable.
 */
export function playAlertSound(type = 'info') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq, startOffset, duration, gainVal = 0.08) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type === 'error' || type === 'warning' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (type === 'error' || type === 'delete') {
      playTone(440, 0, 0.14, 0.09);
      playTone(349.23, 0.12, 0.18, 0.08);
    } else if (type === 'warning') {
      playTone(587.33, 0, 0.12, 0.08);
      playTone(587.33, 0.15, 0.14, 0.07);
    } else {
      // Pleasant two-note chime
      playTone(659.25, 0, 0.12, 0.07);
      playTone(880, 0.1, 0.2, 0.07);
    }

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore autoplay / audio context restrictions
  }
}
