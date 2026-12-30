let context: AudioContext | null = null;
let ringing: ReturnType<typeof setInterval> | null = null;

/**
 * Lets the alarm make sound later. Phones only allow sound that starts from a
 * tap, so call this from the tap that starts cooking or a timer.
 */
export function unlockAlarm() {
  try {
    context ??= new AudioContext();
    if (context.state !== "running") void context.resume().catch(() => {});
  } catch {
    // No sound here; a finished timer still shows on screen.
  }
}

function beep() {
  if ("vibrate" in navigator) navigator.vibrate([200, 100, 200]);
  unlockAlarm();
  if (context?.state !== "running") return;
  for (const delay of [0, 0.25]) {
    const start = context.currentTime + delay;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = 880;
    // Fade in and out, or each beep starts and ends with a click.
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(0.4, start + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
    tone.connect(volume).connect(context.destination);
    tone.start(start);
    tone.stop(start + 0.2);
  }
}

/** Beeps until stopAlarm. Does nothing if it's already going. */
export function startAlarm() {
  if (ringing) return;
  beep();
  ringing = setInterval(beep, 1500);
}

export function stopAlarm() {
  if (!ringing) return;
  clearInterval(ringing);
  ringing = null;
  if ("vibrate" in navigator) navigator.vibrate(0);
}
