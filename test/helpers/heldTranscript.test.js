const test = require("node:test");
const assert = require("node:assert/strict");
const { HeldTranscript } = require("../../src/helpers/heldTranscript");

function fakeShortcuts({ accept = () => true } = {}) {
  const registered = new Map();
  return {
    registered,
    register(accelerator, callback) {
      if (!accept(accelerator) || registered.has(accelerator)) return false;
      registered.set(accelerator, callback);
      return true;
    },
    unregister(accelerator) {
      registered.delete(accelerator);
    },
  };
}

function setup(t, options = {}) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const globalShortcut = fakeShortcuts(options);
  const pasted = [];
  const held = new HeldTranscript({
    globalShortcut,
    ttlMs: 1000,
    onPaste: async (text) => pasted.push(text),
  });
  return { held, globalShortcut, pasted };
}

test("Control+V is registered once a transcript is held", async (t) => {
  const { held, globalShortcut, pasted } = setup(t);
  assert.equal(globalShortcut.registered.size, 0);

  assert.equal(held.hold("first"), true);
  assert.deepEqual([...globalShortcut.registered.keys()], ["Control+V"]);

  held.hold("second");
  assert.equal(globalShortcut.registered.size, 1, "a newer hold replaces, never stacks");

  await globalShortcut.registered.get("Control+V")();
  await globalShortcut.registered.get("Control+V")();
  assert.deepEqual(pasted, ["second", "second"], "reusable, like a clipboard");
  assert.equal(held.isHolding(), true);
});

test("with no lifetime the transcript stays held", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const globalShortcut = fakeShortcuts();
  const held = new HeldTranscript({ globalShortcut, ttlMs: null, onPaste: async () => {} });
  held.hold("text");
  t.mock.timers.tick(24 * 60 * 60 * 1000);
  assert.equal(held.isHolding(), true);
});

test("a held transcript expires and frees the shortcut", (t) => {
  const { held, globalShortcut } = setup(t);
  held.hold("text");
  t.mock.timers.tick(999);
  assert.equal(held.isHolding(), true);
  t.mock.timers.tick(1);
  assert.equal(held.isHolding(), false);
  assert.equal(globalShortcut.registered.size, 0);
});

test("rebinding moves a live registration and rejects a refused accelerator", (t) => {
  const { held, globalShortcut } = setup(t, { accept: (a) => a !== "Bad+Key" });
  assert.equal(held.setHotkey("Control+Alt+V"), true);
  assert.equal(globalShortcut.registered.size, 0, "nothing registers without a transcript");

  held.hold("text");
  assert.deepEqual([...globalShortcut.registered.keys()], ["Control+Alt+V"]);
  assert.equal(held.setHotkey("Bad+Key"), false);
  assert.equal(held.setHotkey("Control+V"), true);
  assert.deepEqual([...globalShortcut.registered.keys()], ["Control+V"]);
  assert.equal(held.setHotkey(""), false);
});

test("empty text is never held", (t) => {
  const { held, globalShortcut } = setup(t);
  assert.equal(held.hold(""), false);
  assert.equal(globalShortcut.registered.size, 0);
});
