// A second clipboard for dictation: the latest transcript is kept here, in memory
// only, instead of on the system clipboard, and its shortcut (Control+V by
// default) pastes it again as often as needed. The shortcut is registered once a
// transcript is held, so from then on Control+V no longer reaches the focused app
// (Terminal's quoted insert, Emacs-style page down).

const DEFAULT_PASTE_HELD_TRANSCRIPT_HOTKEY = "Control+V";
// null = held until the next transcript replaces it.
const HELD_TRANSCRIPT_TTL_MS = null;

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
    this.timer = null;
    if (this.ttlMs) {
      this.timer = setTimeout(() => this.clear(), this.ttlMs);
      this.timer.unref?.();
    }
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

  // Reusable like a clipboard: the transcript stays held after a paste.
  async _fire() {
    if (this.text) await this.onPaste(this.text);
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
