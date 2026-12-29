export type GlassomStyle = 'prism' | 'dew' | 'tactile';
export type GlassomEngine = 'webgl2' | 'canvas2d' | 'basic';
export type GlassomBackground = 'azure' | 'graphite' | HTMLImageElement | HTMLCanvasElement |
  ImageBitmap | ((ctx: CanvasRenderingContext2D, width: number, height: number, light: boolean) => void);

export interface GlassomUpdate {
  /** Defaults to the exported style (Prism without --style). */
  style?: GlassomStyle;
  theme?: 'light' | 'dark' | 'auto';
  /** 0–100. Defaults to 50, remembered separately for each style. */
  opacity?: number;
  background?: GlassomBackground;
  motion?: boolean;
  contrast?: boolean;
}

export interface GlassomOptions extends GlassomUpdate {
  /** Set once at mount. The container must have a size in local mode. */
  local?: boolean;
}

export interface GlassomInstance {
  readonly requestedStyle: GlassomStyle;
  /** Resolved style. Inspect engine for reduced or unavailable optics. */
  readonly style: GlassomStyle;
  readonly engine: GlassomEngine | undefined;
  readonly opacity: number;
  readonly contrast: boolean;
  readonly motion: boolean;
  update(patch?: GlassomUpdate): void;
  transition(patch: GlassomUpdate, from?: Element | { clientX: number; clientY: number }): void;
  /** Re-read DOM structure and geometry on the next frame. */
  refresh(): void;
  /** Redraw synchronously, e.g. immediately before a canvas copy. */
  render(): void;
  /** Rebuild a modified background on the next frame. */
  invalidate(): void;
  destroy(): void;
}

export const version: string;
export function mount(root: HTMLElement, options?: GlassomOptions): GlassomInstance;
declare const GlassomUI: Readonly<{ mount: typeof mount; version: typeof version }>;
export default GlassomUI;
