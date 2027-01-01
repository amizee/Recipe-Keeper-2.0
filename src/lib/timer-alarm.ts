/** Four quick beeps. In the 1 to 3 kHz range, where phone speakers are loudest and ears most sensitive. */
const BEEP_HZ = 2400;
/** When each beep starts within a ring, and how long it lasts, in seconds. */
const BEEP_STARTS = [0, 0.13, 0.26, 0.39];
const BEEP_LENGTH = 0.09;
/** Loudness, up to 1. */
const BEEP_LEVEL = 0.85;
/** Milliseconds from the start of one ring to the next. */
const RING_EVERY = 900;
/** Buzz, then pause, in milliseconds. Websites can't buzz harder, only for longer. */
const BUZZ = [500, 150];

let context: AudioContext | null = null;
/** The ring that's playing. Disconnecting it cuts off its remaining beeps. */
let output: GainNode | null = null;
let ringing = false;
let timeout: ReturnType<typeof setTimeout> | undefined;

/** Whether this is a device that can buzz. iPhones don't let websites do it. */
const canVibrate = () => "vibrate" in navigator && navigator.maxTouchPoints > 0;

/** On iPhones, "playback" sounds even in silent mode; "auto" leaves other apps' audio alone. */
function setAudioSession(type: "playback" | "auto") {
  const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
  if (audioSession) audioSession.type = type;
}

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

function silence() {
  clearTimeout(timeout);
  output?.disconnect();
  output = null;
  if (canVibrate()) navigator.vibrate(0);
}

function playSound() {
  setAudioSession("playback");
  unlockAlarm();
  if (!context) return;
  output?.disconnect();
  output = context.createGain();
  output.connect(context.destination);

  for (const at of BEEP_STARTS) {
    const start = context.currentTime + at;
    const end = start + BEEP_LENGTH;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.type = "square";
    tone.frequency.value = BEEP_HZ;
    // Short ramps at both ends, or each beep starts and stops with a click.
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(BEEP_LEVEL, start + 0.005);
    volume.gain.setValueAtTime(BEEP_LEVEL, end - 0.01);
    volume.gain.exponentialRampToValueAtTime(0.0001, end);
    tone.connect(volume).connect(output);
    tone.start(start);
    tone.stop(end);
  }
}

function ring() {
  playSound();
  if (canVibrate()) navigator.vibrate(BUZZ);
  timeout = setTimeout(ring, RING_EVERY);
}

/** Rings until stopAlarm. Does nothing if it's already going. */
export function startAlarm() {
  if (ringing) return;
  silence();
  ringing = true;
  ring();
}

export function stopAlarm() {
  if (!ringing) return;
  ringing = false;
  silence();
  setAudioSession("auto");
}
