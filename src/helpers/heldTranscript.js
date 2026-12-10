// A second clipboard for dictation: a transcript that had nowhere to go (Finder in
// front, no text field) is kept here, in memory only, instead of on the system
// clipboard. Its shortcut (Control+V by default) is registered only while a
// transcript is held, so Control+V keeps its usual meaning (Terminal's quoted
// insert, Emacs-style page down) the rest of the time.

const DEFAULT_PASTE_HELD_TRANSCRIPT_HOTKEY = "Control+V";
// ponytail: fixed lifetime; make it a setting if five minutes proves wrong.
const HELD_TRANSCRIPT_TTL_MS = 5 * 60 * 1000;

class HeldTranscript {
  constructor({ globalShortcut, onPaste, ttlMs = HELD_TRANSCRIPT_TTL_MS, log = () => {} }) {
    this.globalShortcut = globalShortcut;
    this.onPaste = onPaste;
    this.ttlMs = ttlMs;
    this.log = log;
    this.hotkey = DEFAULT_PASTE_HELD_TRANSCRIPT_HOTKEY;
    this.text = null;
    this.registered = null;
    this.timer = null;
  }

  // Replaces whatever was held and (re)starts the lifetime.
  hold(text) {
    if (typeof text !== "string" || !text) return false;
    this.text = text;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.clear(), this.ttlMs);
    this.timer.unref?.();
    return this._register();
  }

  clear() {
    this.text = null;
    clearTimeout(this.timer);
    this.timer = null;
    this._unregister();
  }

  isHolding() {
    return this.text !== null;
  }

  setHotkey(hotkey) {
    const next = typeof hotkey === "string" && hotkey.trim() ? hotkey.trim() : null;
    if (!next) return false;
    this._unregister();
    this.hotkey = next;
    return this.text === null ? true : this._register();
  }

  // One use per hold: Control+V goes back to the focused app right after.
  async _fire() {
    const text = this.text;
    this.clear();
    if (text) await this.onPaste(text);
  }

  _register() {
    if (this.registered === this.hotkey) return true;
    this._unregister();
    let ok = false;
    try {
      ok = this.globalShortcut.register(this.hotkey, () => {
        this._fire().catch((error) => this.log("Held transcript paste failed", error));
      });
    } catch (error) {
      this.log("Held transcript hotkey rejected", error);
    }
    if (ok) this.registered = this.hotkey;
    return ok;
  }

  _unregister() {
    if (!this.registered) return;
    try {
      this.globalShortcut.unregister(this.registered);
    } catch {}
    this.registered = null;
  }
}

module.exports = { HeldTranscript, DEFAULT_PASTE_HELD_TRANSCRIPT_HOTKEY, HELD_TRANSCRIPT_TTL_MS };
