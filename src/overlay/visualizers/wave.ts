import type {
  VisualizerDriver,
  VisualizerFrame,
  VisualizerFrameInput,
} from "./useSpectrum";

export const WAVE_SIZE = { width: 88, height: 24 } as const;
export const WAVE_COMPACT_SIZE = { width: 30, height: 14 } as const;

interface Ribbon {
  frequency: number;
  /** Phase speed in rad/s. */
  speed: number;
  lineWidth: number;
  alpha: number;
}

const RIBBONS: readonly Ribbon[] = [
  { frequency: 1.2, speed: 2.2, lineWidth: 1.75, alpha: 1 },
  { frequency: 1.6, speed: 3.1, lineWidth: 1.25, alpha: 0.5 },
  { frequency: 2.1, speed: 1.7, lineWidth: 1, alpha: 0.3 },
];

const SAMPLES = 48;
const SWEEP_PERIOD = 1.4;

/** Tapered sine: `A · sin(2πfx + φ) · sin(πx)^1.5`, x in 0..1. */
export const waveY = (
  x: number,
  amplitude: number,
  frequency: number,
  phase: number,
): number =>
  amplitude *
  Math.sin(2 * Math.PI * frequency * x + phase) *
  Math.pow(Math.sin(Math.PI * x), 1.5);

const highBandEnergy = (env: ArrayLike<number>): number => {
  let sum = 0;
  for (let i = 8; i < 16; i++) sum += Number(env[i]) || 0;
  return Math.min(1, sum / 8);
};

/**
 * Canvas ribbons for the Wave visualizer. Colour comes from the canvas's own
 * computed CSS `color` (bound to `--ov-viz` / `--ov-muted` by frame), so the
 * canvas follows surface, accent and mode without a React render.
 */
export const createWaveDriver = (
  canvas: HTMLCanvasElement,
  compact = false,
): VisualizerDriver & { drawStatic(frame: VisualizerFrame): void } => {
  const size = compact ? WAVE_COMPACT_SIZE : WAVE_SIZE;
  const ctx = canvas.getContext("2d");
  let color = "currentColor";
  let dpr = 1;
  let phases = RIBBONS.map((_, i) => i * 1.3);
  let amplitude = 0;
  let framesSinceColor = 0;

  const fit = () => {
    const nextDpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    if (nextDpr === dpr && canvas.width > 0) return;
    dpr = nextDpr;
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);
  };

  const refreshColor = () => {
    color = getComputedStyle(canvas).color || color;
  };

  const begin = () => {
    if (!ctx) return false;
    fit();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    return true;
  };

  // Horizontal 60% → 100% → 60% alpha (or a moving highlight) applied as a
  // destination-in mask, independent of how the colour string is serialised.
  const mask = (stops: Array<[number, number]>) => {
    if (!ctx) return;
    const gradient = ctx.createLinearGradient(0, 0, size.width, 0);
    for (const [offset, alpha] of stops) {
      gradient.addColorStop(
        Math.min(1, Math.max(0, offset)),
        `rgba(0,0,0,${alpha})`,
      );
    }
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.globalCompositeOperation = "source-over";
  };

  const strokeRibbon = (
    amp: number,
    frequency: number,
    phase: number,
    lineWidth: number,
    alpha: number,
  ) => {
    if (!ctx) return;
    const mid = size.height / 2;
    const inset = lineWidth;
    const span = size.width - inset * 2;
    ctx.beginPath();
    for (let s = 0; s <= SAMPLES; s++) {
      const x = s / SAMPLES;
      const y = mid + waveY(x, amp, frequency, phase);
      if (s === 0) ctx.moveTo(inset + x * span, y);
      else ctx.lineTo(inset + x * span, y);
    }
    ctx.globalAlpha = alpha;
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.globalAlpha = 1;
  };

  const drawFlat = (alpha: number) => {
    strokeRibbon(0, 1, 0, compact ? 1.5 : 1.75, alpha);
  };

  const scale = size.height / WAVE_SIZE.height;

  const drawStatic = (frame: VisualizerFrame) => {
    refreshColor();
    if (!begin()) return;
    drawFlat(frame === "arming" ? 0.4 : 0.5);
    mask([
      [0, 0],
      [0.2, 1],
      [0.8, 1],
      [1, 0],
    ]);
  };

  const frame = ({
    env,
    energy,
    dt,
    frameTime,
    frame: f,
  }: VisualizerFrameInput) => {
    if (++framesSinceColor > 30) {
      framesSinceColor = 0;
      refreshColor();
    }
    if (!begin()) return;

    if (f === "listening") {
      const target = (2 + 10 * energy) * scale;
      amplitude += (target - amplitude) * Math.min(1, dt * 18);
      const lift = 0.3 * highBandEnergy(env);
      phases = phases.map((p, i) => p + RIBBONS[i].speed * dt);
      RIBBONS.forEach((ribbon, i) =>
        strokeRibbon(
          amplitude,
          ribbon.frequency + lift,
          phases[i],
          ribbon.lineWidth * (compact ? 0.8 : 1),
          ribbon.alpha,
        ),
      );
      mask([
        [0, 0.6],
        [0.5, 1],
        [1, 0.6],
      ]);
      return;
    }

    if (f === "arming") {
      phases = phases.map((p) => p + 0.9 * dt);
      strokeRibbon(0.75 * scale, 1.2, phases[0], 1.5, 0.4);
      mask([
        [0, 0],
        [0.2, 1],
        [0.8, 1],
        [1, 0],
      ]);
      return;
    }

    if (f === "working") {
      // Settle to a flat line over 300 ms, then sweep a highlight along it.
      amplitude *= Math.exp(-dt / 0.1);
      if (frameTime < 0.3 && amplitude > 0.05) {
        phases = phases.map((p, i) => p + RIBBONS[i].speed * dt);
        strokeRibbon(amplitude, RIBBONS[0].frequency, phases[0], 1.75, 1);
        return;
      }
      const sweep = ((frameTime % SWEEP_PERIOD) / SWEEP_PERIOD) * 1.4 - 0.2;
      strokeRibbon(0, 1, 0, compact ? 1.5 : 1.75, 1);
      mask([
        [0, 0.3],
        [sweep - 0.18, 0.3],
        [sweep, 1],
        [sweep + 0.18, 0.3],
        [1, 0.3],
      ]);
      return;
    }

    drawStatic("rest");
  };

  return { frame, refreshColor, drawStatic };
};
