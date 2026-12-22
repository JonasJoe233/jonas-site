const shaderHeader = `#version 300 es
precision highp float;
uniform float u_overhang;
vec2 plant(vec2 point, float aspect) {
  return vec2(point.x * aspect + (point.x - 0.22) * u_overhang, point.y);
}
float hash(vec2 point) {
  return fract(sin(dot(point, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 point) {
  vec2 cell = floor(point);
  vec2 blend = fract(point);
  blend = blend * blend * (3.0 - 2.0 * blend);
  return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), blend.x),
    mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0)), blend.x), blend.y);
}
`;
export const simulationSource = `${shaderHeader}
in vec4 a_blade;
in vec4 a_state;
uniform float u_delta;
uniform float u_time;
uniform float u_aspect;
uniform float u_wind;
uniform float u_pressure;
uniform float u_radius;
uniform vec2 u_pointer;
uniform vec2 u_previous;
uniform vec2 u_velocity;
out vec4 nextState;
void main() {
  vec2 root = plant(a_blade.xy, u_aspect);
  vec2 movement = u_pointer - u_previous;
  float progress = clamp(dot(root - u_previous, movement) / max(dot(movement, movement), 0.000001), 0.0, 1.0);
  vec2 offset = root - mix(u_previous, u_pointer, progress);
  float distanceFromPointer = length(offset);
  float influence = exp(-pow(distanceFromPointer / u_radius, 2.0) * 2.0);
  float gust = 0.45 + 0.55 * noise(root * 3.0 - vec2(u_time * 0.24, u_time * 0.07));
  float sway = sin(u_time * 1.2 - root.x * 3.0 + root.y * 4.0 + a_blade.z * 1.7);
  vec2 wind = vec2(0.28 + gust * 0.8, -0.07 + sway * 0.13) * u_wind;
  vec2 push = (u_velocity * 0.08 + offset / max(distanceFromPointer, 0.015) * 0.32)
    * influence * u_pressure;
  float stiffness = 38.0 + a_blade.w * 32.0;
  vec2 velocity = a_state.zw;
  vec2 acceleration = wind + push * 100.0 - a_state.xy * stiffness - velocity * 8.5;
  velocity += acceleration * u_delta;
  vec2 lean = a_state.xy + velocity * u_delta;
  float magnitude = length(lean);
  if (magnitude > 1.8) lean *= 1.8 / magnitude;
  nextState = vec4(lean, velocity);
  gl_Position = vec4(0.0);
}
`;
export const drawSource = `${shaderHeader}
in vec2 a_strip;
in vec4 a_blade;
in vec4 a_state;
uniform float u_time;
uniform float u_aspect;
uniform float u_pixels;
uniform float u_scale;
uniform bool u_strip;
uniform float u_dark;
out vec3 v_color;
out float v_opacity;
out float v_side;
out float v_tip;
void main() {
  vec2 root = plant(a_blade.xy, u_aspect);
  vec2 sheet = a_blade.xy;
  vec2 landscape = (sheet - 0.5) * vec2(clamp(u_aspect, 0.85, 2.4), u_strip ? 0.62 : 1.0);
  vec2 drift = vec2(sin(u_time * 0.23), cos(u_time * 0.19)) * 0.105;
  vec2 sampleAt = landscape + vec2(3.26, 1.35) + drift * 0.29;
  float detail = noise(sampleAt * 12.0 + drift);
  float light = noise(sampleAt * 2.95) * 0.49 + noise(sampleAt * 6.1 + drift) * 0.30 + detail * 0.21;
  float shadeZone = 1.0 - smoothstep(0.16, 0.51, length((sheet - vec2(0.5, 0.425)) * vec2(1.0, 1.45)));
  float sun = smoothstep(0.24, 0.78, light + 0.025);
  if (!u_strip) sun *= 1.0 - 0.78 * shadeZone;
  vec3 shade = vec3(0.044, 0.22, 0.155);
  vec3 middle = vec3(0.285, 0.495, 0.255);
  vec3 sunshine = u_strip ? vec3(0.77, 0.79, 0.405) : vec3(0.91, 0.84, 0.365);
  vec3 color = sun < 0.48
    ? mix(shade, middle, sun / 0.48)
    : mix(middle, sunshine, (sun - 0.48) / 0.52);
  color *= 0.76 + a_blade.z * 0.5;
  color += min(length(a_state.xy), 1.0) * vec3(0.10, 0.085, 0.015);
  if (u_strip) color = mix(color, vec3(0.42, 0.56, 0.36), 0.15);
  v_color = mix(color, color * 0.62 + vec3(0.025, 0.055, 0.015), u_dark);
  float angle = -0.55 + (a_blade.z - 0.5) * 0.9 + (detail - 0.5) * 0.74;
  vec2 direction = vec2(sin(angle), -cos(angle));
  vec2 normal = vec2(-direction.y, direction.x);
  float bladeLength = (12.0 + a_blade.w * 31.0) * u_scale / u_pixels;
  float bladeWidth = (0.65 + a_blade.z * 1.35) * u_scale / u_pixels;
  float tip = a_strip.x;
  vec2 bend = a_state.xy * bladeLength * tip * tip * 1.5;
  vec2 position = root + direction * bladeLength * tip + bend;
  position += normal * sin(tip * 3.14159) * (a_blade.z - 0.5) * bladeLength * 0.32;
  position += normal * a_strip.y * bladeWidth * pow(1.0 - tip, 0.7);
  vec2 uv = vec2(position.x / u_aspect, position.y);
  float edgeNoise = (noise(landscape * 24.0) - 0.5) * 0.025;
  float shape;
  if (u_strip) {
    float horizon = 0.34 + 0.072 * sin(sheet.x * 8.6 - 1.3) + 0.048 * sin(sheet.x * 14.0);
    float ground = 0.89 + 0.04 * sin(sheet.x * 10.7 + 1.2);
    float edges = smoothstep(0.006, 0.047, sheet.x) * (1.0 - smoothstep(0.965, 0.998, sheet.x));
    shape = edges * smoothstep(horizon, horizon + 0.074, sheet.y + edgeNoise);
    shape *= 1.0 - smoothstep(ground - 0.04, ground + 0.03, sheet.y + edgeNoise);
  } else {
    float hem = 0.946 + 0.021 * sin(sheet.x * 6.3 + 1.3) + 0.012 * sin(sheet.x * 13.5);
    shape = 1.0 - smoothstep(hem - 0.028, hem + 0.016, sheet.y + edgeNoise);
  }
  v_opacity = shape * (0.79 + a_blade.w * 0.21);
  v_side = a_strip.y;
  v_tip = tip;
  gl_Position = vec4(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.0, 1.0);
}
`;
export const fragmentSource = `#version 300 es
precision highp float;
in vec3 v_color;
in float v_opacity;
in float v_side;
in float v_tip;
out vec4 outputColor;
void main() {
  float edge = 1.0 - smoothstep(0.64, 1.0, abs(v_side));
  float ends = smoothstep(0.0, 0.06, v_tip) * (1.0 - smoothstep(0.91, 1.0, v_tip));
  outputColor = vec4(v_color, v_opacity * edge * ends);
}
`;
