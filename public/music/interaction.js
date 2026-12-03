import { bendCurve } from "./endless-loop.js";

export const POINTER_RANGE = 200;
export const POINTER_DEAD_ZONE = .32;
export const POINTER_RETURN_MS = 1600;
export const SCROLL_QUIET_MS = 900;
export function homepagePointerBend(y,height) {
  if(height<=0)return 0;
  return bendCurve(Math.min(1,Math.max(0,y/height)),{
    range:POINTER_RANGE,deadZone:POINTER_DEAD_ZONE,
  });
}
