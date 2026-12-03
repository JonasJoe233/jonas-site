/** Browser module served verbatim from public/music/homepage.js. */
export function createHomepageLoop(): Promise<{
  start(): Promise<void>;
  mute(on: boolean): void;
  followPointer(): void;
  destroy(): Promise<void>;
}>;
