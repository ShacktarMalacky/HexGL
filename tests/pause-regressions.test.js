'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
function source(file) {
  return fs.readFileSync(path.join(root, file), 'utf8');
}
function context(extra) {
  return vm.createContext(Object.assign({ console, setTimeout, clearTimeout }, extra || {}));
}

// A pause/resume that happens before the queued frame runs must leave one RAF chain.
{
  let nextId = 1;
  const frames = new Map();
  const browser = { location: { href: '' } };
  const ctx = context({
    window: browser,
    requestAnimationFrame(callback) {
      const id = nextId++;
      frames.set(id, callback);
      return id;
    },
    cancelAnimationFrame(id) { frames.delete(id); }
  });
  vm.runInContext(source('bkcore/hexgl/HexGL.js'), ctx);
  const game = Object.create(ctx.bkcore.hexgl.HexGL.prototype);
  let updates = 0;
  game.active = true;
  game.paused = false;
  game._rafId = null;
  game.manager = { setCurrent() {} };
  game.gameplay = { timer: { pause() {} } };
  game._rafGeneration = 0;
  game.components = {
    shipControls: {
      active: true,
      key: { forward: true },
      clearKeys() { this.key.forward = false; }
    }
  };
  game.initGameplay = function() {};
  game.update = function() { updates++; };
  game.start();
  assert.strictEqual(frames.size, 1, 'start schedules one frame');
  game.pause();
  assert.strictEqual(frames.size, 0, 'pause cancels the outstanding frame');
  assert.strictEqual(game.components.shipControls.key.forward, false, 'pause clears held keys');
  game.resume();
  assert.strictEqual(frames.size, 1, 'quick resume schedules exactly one frame');
  const [id, callback] = frames.entries().next().value;
  frames.delete(id);
  callback();
  assert.strictEqual(updates, 1, 'one RAF callback performs one update');
  assert.strictEqual(frames.size, 1, 'the callback schedules only one successor');
  game.pause();
  assert.strictEqual(frames.size, 0, 'a later pause also stops the chain');
}

// A stale callback is harmless even if the host lacks cancelAnimationFrame.
{
  let nextId = 1;
  const frames = new Map();
  const ctx = context({
    window: { location: { href: '' } },
    requestAnimationFrame(callback) {
      const id = nextId++;
      frames.set(id, callback);
      return id;
    }
  });
  vm.runInContext(source('bkcore/hexgl/HexGL.js'), ctx);
  const game = Object.create(ctx.bkcore.hexgl.HexGL.prototype);
  game.active = true;
  game.paused = false;
  game._rafId = null;
  game._rafGeneration = 0;
  game.gameplay = null;
  game.components = {};
  let updates = 0;
  game.update = function() { updates++; };
  game.scheduleFrame();
  const stale = frames.entries().next().value;
  game.pause();
  game.resume();
  const current = Array.from(frames.entries()).find(([id]) => id !== stale[0]);
  stale[1]();
  assert.strictEqual(updates, 0, 'a pre-pause callback cannot update after refocus');
  assert.strictEqual(game._rafId, current[0], 'a stale callback cannot overwrite the live RAF id');
  current[1]();
  assert.strictEqual(updates, 1, 'the resumed frame chain updates once');
}

// Both standard and WebKit AudioContext expose the game pause/resume behavior.
{
  let suspended = 0;
  let resumed = 0;
  function WebkitAudioContext() {
    this.destination = {};
    this.createPanner = () => ({ connect() {} });
    this.suspend = () => { suspended++; };
    this.resume = () => { resumed++; };
  }
  const ctx = context({ window: { webkitAudioContext: WebkitAudioContext } });
  vm.runInContext(source('bkcore/Audio.js'), ctx);
  ctx.bkcore.Audio.pauseAll();
  ctx.bkcore.Audio.resumeAll();
  assert.strictEqual(suspended, 1, 'webkitAudioContext is suspended');
  assert.strictEqual(resumed, 1, 'webkitAudioContext is resumed');
}

// The HTML Audio fallback resumes only sounds that were playing when paused.
{
  const ctx = context({ window: {} });
  vm.runInContext(source('bkcore/Audio.js'), ctx);
  let playCount = 0;
  let pauseCount = 0;
  const playing = {
    paused: false,
    pause() { pauseCount++; this.paused = true; },
    play() { playCount++; this.paused = false; }
  };
  const alreadyPaused = {
    paused: true,
    pause() { throw new Error('already-paused audio must not be paused'); },
    play() { throw new Error('audio paused before the game pause must not be resumed'); }
  };
  ctx.bkcore.Audio.sounds = { music: playing, silent: alreadyPaused };
  ctx.bkcore.Audio.pauseAll();
  assert.strictEqual(pauseCount, 1);
  ctx.bkcore.Audio.resumeAll();
  assert.strictEqual(playCount, 1);
  assert.strictEqual(playing.paused, false);
}

// Paused time is excluded, repeated pause calls are safe, and frame delta resumes cleanly.
{
  let now = 1000;
  class FakeDate { getTime() { return now; } }
  const ctx = context({ Date: FakeDate });
  vm.runInContext(source('bkcore.coffee/Timer.js'), ctx);
  const timer = new ctx.bkcore.Timer();
  timer.start();
  now += 1000;
  timer.update();
  assert.strictEqual(timer.time.elapsed, 1000);
  timer.pause(true);
  timer.pause(true);
  now += 5000;
  timer.update();
  assert.strictEqual(timer.time.elapsed, 1000, 'updates during pause do not advance elapsed time');
  timer.pause(false);
  timer.pause(false);
  assert.strictEqual(timer.time.current, 7000, 'resume shifts the stored current time past the pause');
  now += 100;
  timer.update();
  assert.strictEqual(timer.time.elapsed, 1100, 'background duration is excluded after resume');
  assert.strictEqual(timer.time.delta, 100, 'resume does not produce a pause-sized frame delta');
  const coffee = source('bkcore.coffee/Timer.coffee');
  assert.match(coffee, /@time\.start \+= pausedFor/);
  assert.match(coffee, /@time\.current \+= pausedFor/);
  assert.match(coffee, /@time\.previous \+= pausedFor/);
}

// Held keys are zeroed and input is ignored while the controls are inactive.
{
  const ctx = context({});
  vm.runInContext(source('bkcore/hexgl/ShipControls.js'), ctx);
  const controls = Object.create(ctx.bkcore.hexgl.ShipControls.prototype);
  controls.key = { forward: true, backward: true, left: true, right: true, ltrigger: true, rtrigger: true, use: true };
  controls.clearKeys();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(controls.key)), {
    forward: false, backward: false, left: false, right: false,
    ltrigger: false, rtrigger: false, use: false
  });
  assert.match(source('bkcore/hexgl/ShipControls.js'), /function onKeyDown\(event\)\s*\{\s*if\(!self\.active\) return;/);
}

// Loading status has a contrasting panel above the progress bar; docs use actual bindings.
{
  const css = source('css/multi.css');
  const status = css.match(/#step-3 #load-status\s*\{([^}]+)\}/);
  assert(status, 'loading status has a dedicated style');
  assert.match(status[1], /z-index:\s*1/);
  assert.match(status[1], /background:\s*rgba\(0,\s*0,\s*0,\s*0\.9\)/);
  assert.match(status[1], /color:\s*#fff/);
  const readme = source('README.md');
  assert.match(readme, /Arrow Left \/ Right\s*\| Steer/);
  assert.match(readme, /Arrow Up\s*\| Accelerate/);
  assert.match(readme, /Arrow Down\s*\| Brake/);
  assert.doesNotMatch(readme, /Arrow Up or W|Arrow Down or S|Arrow keys or A\/D/);
}

console.log('HexGL pause/resume regression tests passed (7 groups).');
