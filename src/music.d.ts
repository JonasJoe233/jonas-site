/** Browser module served verbatim from public/music/homepage.js. */
export function createHomepageLoop(): Promise<{
  start(): Promise<void>;
  mute(on: boolean): void;
  followPointer(): void;
  setBend(cents: number, smooth?: number): void;
  setScene(gains: number[]): void;
  readonly cents: number;
  readonly playing: boolean;
  readonly ctx: AudioContext;
  setReadingDepth(depth: number): void;
  readonly arrangement: number[];
  readonly elapsed: number;
  destroy(): Promise<void>;
}>;
