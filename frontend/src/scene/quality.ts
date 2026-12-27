export type Graphics = "auto" | "high" | "fast";

export interface Level {
  pixelRatio: number;
  bloom: boolean;
  /** Whether cars and lights move while the camera is still. */
  ambient: boolean;
}

const LEVELS: Level[] = [
  { pixelRatio: 1.5, bloom: true, ambient: true },
  { pixelRatio: 1.2, bloom: true, ambient: true },
  { pixelRatio: 1, bloom: true, ambient: true },
  { pixelRatio: 0.8, bloom: true, ambient: true },
  { pixelRatio: 1, bloom: false, ambient: false },
];
const SAMPLE_FRAMES = 30;
const SLOW_FRAME = 1 / 40;
const MIN_GAIN = 0.07;

/** Watches the frame rate and lowers the quality step by step when it drops. */
export class Quality {
  private index = 0;
  private auto = true;
  private seconds = 0;
  private frames = 0;
  private beforeStep = 0;

  constructor(private readonly onChange: () => void) {}

  get level(): Level {
    return LEVELS[this.index];
  }

  setGraphics(graphics: Graphics): void {
    this.auto = graphics === "auto";
    this.seconds = this.frames = this.beforeStep = 0;
    this.moveTo(graphics === "fast" ? LEVELS.length - 1 : 0);
  }

  addFrame(seconds: number): void {
    if (!this.auto) return;
    this.seconds += seconds;
    if (++this.frames < SAMPLE_FRAMES) return;
    const average = this.seconds / this.frames;
    this.seconds = this.frames = 0;

    if (this.beforeStep && average > this.beforeStep * (1 - MIN_GAIN)) {
      // The step didn't help, so the GPU is not the bottleneck. Go back.
      this.auto = false;
      this.moveTo(this.index - 1);
      return;
    }
    const canStep = average > SLOW_FRAME && this.index < LEVELS.length - 1;
    this.beforeStep = canStep ? average : 0;
    if (canStep) this.moveTo(this.index + 1);
  }

  private moveTo(index: number): void {
    this.index = index;
    this.onChange();
  }
}
