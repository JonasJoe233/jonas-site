import { simulationSource, drawSource, fragmentSource } from "./grass-shaders.js";

const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const preferences = { grass: true, wind: true };

export function mountGrass(entrance) {
  const canvas = entrance.querySelector("#grass-canvas");
  const cover = entrance.querySelector(".field-cover");
  const footer = entrance.querySelector(".cover-foot");
  const tools = entrance.querySelector(".field-tools");
  const toggle = tools.querySelector("#grass-toggle");
  const windToggle = tools.querySelector("#wind-toggle");
  const replay = tools.querySelector("#replay-entrance");
  const intro = document.querySelector(".intro-links");
  const meadow = document.querySelector(".meadow");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const controls = new AbortController();
  const { signal } = controls;
  let renderer;
  let gl;

  function updateTools() {
    toggle.hidden = windToggle.hidden = !renderer;
    toggle.setAttribute("aria-pressed", String(preferences.grass));
    toggle.title = preferences.grass ? "隐藏草地" : "显示草地";
    windToggle.disabled = reduced.matches || !preferences.grass;
    windToggle.setAttribute("aria-pressed", String(preferences.wind && !reduced.matches));
    windToggle.title = reduced.matches ? "已启用减少动态效果" : preferences.wind ? "暂停微风" : "开启微风";
  }

  function placeField() {
    const entered = entrance.hidden;
    const parent = entered ? meadow : cover;
    const toolbar = entered ? intro : footer;
    if (tools.parentNode !== toolbar) toolbar.append(tools);
    if (canvas.parentNode !== parent) parent.prepend(canvas);
    replay.hidden = !entered;
    canvas.hidden = !renderer || !preferences.grass;
    meadow.hidden = !entered || canvas.hidden;
    updateTools();
    renderer?.refresh();
  }

  function initialize() {
    try {
      gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
      if (gl) renderer = createRenderer(gl, reduced, () => entrance.hidden);
    } catch (error) {
      console.warn("Grass rendering unavailable", error);
    }
    canvas.dataset.renderer = renderer ? "webgl2" : "unavailable";
    placeField();
  }

  const entranceObserver = new MutationObserver(placeField);
  entranceObserver.observe(entrance, { attributes: true, attributeFilter: ["hidden"] });
  toggle.addEventListener("click", () => {
    preferences.grass = !preferences.grass;
    placeField();
  }, { signal });
  windToggle.addEventListener("click", () => {
    preferences.wind = !preferences.wind;
    updateTools();
    renderer?.refresh();
  }, { signal });
  reduced.addEventListener("change", placeField, { signal });
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    renderer?.destroy();
    renderer = undefined;
    canvas.dataset.renderer = "context-lost";
    placeField();
  }, { signal });
  canvas.addEventListener("webglcontextrestored", initialize, { signal });
  initialize();

  return () => {
    controls.abort();
    entranceObserver.disconnect();
    renderer?.destroy();
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  };
}

function createRenderer(gl, reduced, isEntered) {
  const canvas = gl.canvas;
  const listeners = new AbortController();
  const { signal } = listeners;
  const capacity = 115000;
  let bladeCount = 0;
  const segments = 5;
  const vertexCount = (segments + 1) * 2;
  function shader(type, source) {
    const compiled = gl.createShader(type);
    gl.shaderSource(compiled, source);
    gl.compileShader(compiled);
    if (!gl.getShaderParameter(compiled, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(compiled);
      gl.deleteShader(compiled);
      throw new Error(message);
    }
    return compiled;
  }
  function program(vertexSource, feedback) {
    const linked = gl.createProgram();
    const vertex = shader(gl.VERTEX_SHADER, vertexSource);
    const fragment = shader(gl.FRAGMENT_SHADER, feedback ? `#version 300 es
precision highp float;
out vec4 outputColor;
void main() { outputColor = vec4(0.0); }` : fragmentSource);
    for (const part of [vertex, fragment]) {
      gl.attachShader(linked, part);
      gl.deleteShader(part);
    }
    gl.bindAttribLocation(linked, 0, "a_blade");
    gl.bindAttribLocation(linked, 1, "a_state");
    gl.bindAttribLocation(linked, 2, "a_strip");
    if (feedback) gl.transformFeedbackVaryings(linked, ["nextState"], gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(linked);
    if (!gl.getProgramParameter(linked, gl.LINK_STATUS)) {
      const message = gl.getProgramInfoLog(linked);
      gl.deleteProgram(linked);
      throw new Error(message);
    }
    return linked;
  }
  const simulation = program(simulationSource, true);
  const drawing = program(drawSource, false);
  const uniforms = (linked, names) => Object.fromEntries(names.map(name => [name, gl.getUniformLocation(linked, `u_${name}`)]));
  const simUniforms = uniforms(simulation, ["delta", "time", "aspect", "overhang", "wind", "pressure", "radius", "pointer", "previous", "velocity"]);
  const drawUniforms = uniforms(drawing, ["time", "aspect", "overhang", "pixels", "scale", "strip", "dark"]);
  let randomSeed = 20261222;
  const random = () => ((randomSeed = (randomSeed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const blades = new Float32Array(capacity * 4);
  for (let index = 0; index < blades.length; index++) blades[index] = random();
  const strip = new Float32Array(vertexCount * 2);
  for (let index = 0; index <= segments; index++) {
    strip.set([index / segments, -1, index / segments, 1], index * 4);
  }
  function buffer(data, usage = gl.STATIC_DRAW) {
    const result = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, result);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    return result;
  }
  const bladeBuffer = buffer(blades);
  const stripBuffer = buffer(strip);
  const stateBuffers = [buffer(capacity * 16, gl.DYNAMIC_COPY), buffer(capacity * 16, gl.DYNAMIC_COPY)];
  function vao(state, instanced) {
    const result = gl.createVertexArray();
    gl.bindVertexArray(result);
    for (const [location, source, size, divisor] of [
      [0, bladeBuffer, 4, instanced ? 1 : 0],
      [1, state, 4, instanced ? 1 : 0],
      [2, stripBuffer, 2, 0],
    ]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, source);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(location, divisor);
    }
    gl.bindVertexArray(null);
    return result;
  }
  const simArrays = stateBuffers.map(state => vao(state, false));
  const drawArrays = stateBuffers.map(state => vao(state, true));
  let stateIndex = 0;
  let width = 1;
  let height = 1;
  let aspect = 1;
  let frameId = 0;
  let lastTime = 0;
  let clock = 0;
  let bladeScale = 1;
  let visible = true;
  let dark = 0;
  let settleUntil = 0;
  const pointer = { x: -5, y: -5, previousX: -5, previousY: -5, velocityX: 0, velocityY: 0, pressure: 0, at: 0 };

  function resize() {
    if (signal.aborted || !canvas.clientWidth || !canvas.clientHeight) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    aspect = width / height;
    const area = width * height;
    bladeCount = Math.min(capacity, Math.ceil(area / (isEntered() ? 2.65 : 6.6)));
    bladeScale = isEntered() ? 0.64 : Math.max(0.96, Math.sqrt(area / (capacity * 7)));
    const scale = Math.min(devicePixelRatio || 1, isEntered() ? 2 : 1.5);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const overhang = isEntered() ? 0 : 44 * bladeScale / height;
    gl.useProgram(simulation);
    gl.uniform1f(simUniforms.overhang, overhang);
    gl.useProgram(drawing);
    gl.uniform1f(drawUniforms.overhang, overhang);
    gl.viewport(0, 0, canvas.width, canvas.height);
    leave();
    resume();
  }

  function simulate(delta, now) {
    gl.useProgram(simulation);
    gl.uniform1f(simUniforms.delta, delta);
    gl.uniform1f(simUniforms.time, clock);
    gl.uniform1f(simUniforms.aspect, aspect);
    gl.uniform1f(simUniforms.wind, preferences.wind ? 1 : 0);
    gl.uniform1f(simUniforms.pressure, reduced.matches ? 0 : pointer.pressure);
    gl.uniform1f(simUniforms.radius, isEntered() ? 60 / height : clamp(105 / height, 0.065, 0.24));
    gl.uniform2f(simUniforms.pointer, pointer.x, pointer.y);
    gl.uniform2f(simUniforms.previous, pointer.previousX, pointer.previousY);
    gl.uniform2f(simUniforms.velocity, pointer.velocityX, pointer.velocityY);
    gl.bindVertexArray(simArrays[stateIndex]);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, stateBuffers[1 - stateIndex]);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS, 0, bladeCount);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    stateIndex = 1 - stateIndex;
    pointer.previousX = pointer.x;
    pointer.previousY = pointer.y;
    if (now - pointer.at > 40) {
      pointer.pressure *= Math.exp(-delta * 10);
      pointer.velocityX *= Math.exp(-delta * 12);
      pointer.velocityY *= Math.exp(-delta * 12);
    }
  }

  function paint() {
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(drawing);
    gl.uniform1f(drawUniforms.time, clock);
    gl.uniform1f(drawUniforms.aspect, aspect);
    gl.uniform1f(drawUniforms.pixels, height);
    gl.uniform1i(drawUniforms.strip, isEntered() ? 1 : 0);
    gl.uniform1f(drawUniforms.scale, bladeScale);
    gl.uniform1f(drawUniforms.dark, dark);
    gl.bindVertexArray(drawArrays[stateIndex]);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, vertexCount, bladeCount);
    gl.bindVertexArray(null);
  }

  function canDraw() {
    return !signal.aborted && !document.hidden && visible && !canvas.hidden;
  }

  function animate(now) {
    frameId = 0;
    if (!canDraw() || reduced.matches) return;
    const delta = clamp((now - lastTime) / 1000, 0, 0.033);
    lastTime = now;
    if (preferences.wind) clock += delta;
    simulate(delta, now);
    paint();
    if (preferences.wind || now < settleUntil) frameId = requestAnimationFrame(animate);
    else canvas.dataset.paused = "true";
  }

  function resume() {
    cancelAnimationFrame(frameId);
    frameId = 0;
    lastTime = performance.now();
    const paused = !canDraw() || reduced.matches || (!preferences.wind && lastTime >= settleUntil);
    canvas.dataset.paused = String(paused);
    if (!paused) frameId = requestAnimationFrame(animate);
    else if (canDraw()) paint();
  }

  function move(event) {
    if (reduced.matches || !canDraw()) return;
    const bounds = canvas.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) return;
    const now = performance.now();
    const nextX = (event.clientX - bounds.left) / height;
    const nextY = (event.clientY - bounds.top) / height;
    const elapsed = Math.max((now - pointer.at) / 1000, 0.016);
    if (pointer.x < 0 || elapsed > 0.25) {
      pointer.x = pointer.previousX = nextX;
      pointer.y = pointer.previousY = nextY;
    }
    const velocityScale = isEntered() ? height / 420 : 1;
    const velocityX = clamp((nextX - pointer.x) * velocityScale / elapsed, -6, 6);
    const velocityY = clamp((nextY - pointer.y) * velocityScale / elapsed, -6, 6);
    pointer.velocityX = pointer.velocityX * 0.35 + velocityX * 0.65;
    pointer.velocityY = pointer.velocityY * 0.35 + velocityY * 0.65;
    pointer.x = nextX;
    pointer.y = nextY;
    pointer.at = now;
    pointer.pressure = clamp(Math.hypot(velocityX, velocityY) * 0.55 + 0.14, 0, 1.7);
    settleUntil = now + 2000;
    if (!frameId) resume();
  }

  function leave() {
    pointer.pressure = 0;
    pointer.velocityX = pointer.velocityY = 0;
    pointer.x = pointer.previousX = -5;
    pointer.y = pointer.previousY = -5;
  }

  function refreshTheme() {
    dark = document.documentElement.dataset.theme === "dark" ? 1 : 0;
    if (canDraw()) paint();
  }

  const themeObserver = new MutationObserver(refreshTheme);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const sizing = new ResizeObserver(resize);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) leave();
    resume();
  });
  window.addEventListener("pointermove", move, { passive: true, signal });
  window.addEventListener("pointerdown", move, { passive: true, signal });
  document.documentElement.addEventListener("pointerleave", leave, { signal });
  window.addEventListener("blur", leave, { signal });
  document.addEventListener("visibilitychange", resume, { signal });
  gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  dark = document.documentElement.dataset.theme === "dark" ? 1 : 0;
  sizing.observe(canvas);
  visibility.observe(canvas);
  return {
    refresh() {
      if (canvas.hidden) resume();
      else resize();
    },
    destroy() {
      listeners.abort();
      cancelAnimationFrame(frameId);
      themeObserver.disconnect();
      visibility.disconnect();
      sizing.disconnect();
      gl.useProgram(null);
      for (const source of [bladeBuffer, stripBuffer, ...stateBuffers]) gl.deleteBuffer(source);
      for (const array of [...simArrays, ...drawArrays]) gl.deleteVertexArray(array);
      gl.deleteProgram(simulation);
      gl.deleteProgram(drawing);
    },
  };
}
