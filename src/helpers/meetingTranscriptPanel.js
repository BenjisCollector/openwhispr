const { BrowserWindow, screen } = require("electron");
const debugLogger = require("./debugLogger");
const { isFromWindow } = require("./ipcSender");
const { NOTIFICATION_WINDOW_CONFIG, WindowPositionUtil } = require("./windowConfig");

const TAB_SIZE = { width: 36, height: 120 };
const PANEL_WIDTH = 400;
const PANEL_MAX_HEIGHT = 720;
const EDGE_MARGIN = 24;
// ponytail: polls the cursor; switch to a display/cursor event if Electron ever exposes one.
const FOLLOW_CURSOR_MS = 1000;

/**
 * Bounds of the transcript window on the right edge of `workArea`: just the
 * tab while collapsed, the tab plus the transcript while expanded. Both share
 * a vertical center so the tab stays put when the panel slides out.
 */
function meetingTranscriptPanelBounds(workArea, expanded) {
  const width = expanded ? Math.min(PANEL_WIDTH, workArea.width) : TAB_SIZE.width;
  const height = expanded
    ? Math.min(PANEL_MAX_HEIGHT, Math.max(TAB_SIZE.height, workArea.height - 2 * EDGE_MARGIN))
    : TAB_SIZE.height;
  return {
    x: workArea.x + workArea.width - width,
    y: Math.round(workArea.y + (workArea.height - height) / 2),
    width,
    height,
  };
}

/**
 * The live transcript tab on the right screen edge (`?meeting-transcript-panel=true`).
 * The control panel, which owns the recording, publishes a snapshot of the
 * transcript while a Note Recording runs and `null` when it ends; this window
 * exists only in between and only mirrors that snapshot.
 */
class MeetingTranscriptPanel {
  constructor(windowManager) {
    this.windowManager = windowManager;
    this.window = null;
    this.snapshot = null;
    this.expanded = false;
    this.displayId = null;
    this.followTimer = null;
  }

  publish(event, snapshot) {
    if (!isFromWindow(event, this.windowManager.controlPanelWindow)) return;
    if (!snapshot) {
      this.close();
      return;
    }
    this.snapshot = snapshot;
    if (!this.window) {
      this._open();
      return;
    }
    if (!this.window.webContents.isLoading()) {
      this.window.webContents.send("meeting-transcript-panel-update", snapshot);
    }
  }

  getSnapshot(event) {
    return this.window && isFromWindow(event, this.window) ? this.snapshot : null;
  }

  setExpanded(event, expanded) {
    if (!this.window || !isFromWindow(event, this.window)) return false;
    this.expanded = Boolean(expanded);
    // Windows takes keys only in a focusable window; only the open panel needs them.
    if (process.platform === "win32") this.window.setFocusable(this.expanded);
    this.window.setBounds(meetingTranscriptPanelBounds(this._workArea(), this.expanded), true);
    return true;
  }

  // Like the meeting prompt (#3707): the tab sits on the display under the cursor,
  // and moves with it while collapsed. An open panel stays where it is.
  _followCursor() {
    if (!this.window || this.window.isDestroyed() || this.expanded) return;
    const id = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id;
    if (id === this.displayId) return;
    this.displayId = id;
    this.window.setBounds(meetingTranscriptPanelBounds(this._workArea(), false));
  }

  close() {
    clearInterval(this.followTimer);
    this.followTimer = null;
    this.snapshot = null;
    this.expanded = false;
    const win = this.window;
    this.window = null;
    if (win && !win.isDestroyed()) win.close();
  }

  _workArea() {
    const display =
      screen.getAllDisplays().find((d) => d.id === this.displayId) || screen.getPrimaryDisplay();
    return display.workArea || display.bounds;
  }

  _open() {
    this.expanded = false;
    this.displayId = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id;
    const win = new BrowserWindow({
      ...NOTIFICATION_WINDOW_CONFIG,
      // The "Ask about this meeting" field types. A macOS panel stays focusable from
      // creation (like the agent window); Linux has no setFocusable (like the meeting prompt).
      ...(process.platform === "darwin" && { focusable: true }),
      ...(process.platform === "linux" && { focusable: true, type: "normal" }),
      ...meetingTranscriptPanelBounds(this._workArea(), false),
    });
    this.window = win;
    win.on("closed", () => {
      if (this.window !== win) return;
      this.window = null;
      clearInterval(this.followTimer);
      this.followTimer = null;
    });
    // Like the meeting prompt: keep the transcript out of screen shares.
    win.setContentProtection(true);
    // Links in an answer open in the browser, never in this window.
    this.windowManager.registerExternalLinkHandlers(win, false);
    WindowPositionUtil.setupAlwaysOnTop(win);
    win.once("ready-to-show", () => {
      if (this.window === win) win.showInactive();
    });
    clearInterval(this.followTimer);
    this.followTimer = setInterval(() => this._followCursor(), FOLLOW_CURSOR_MS);
    this.windowManager
      .loadWindowContent(win, false, { "meeting-transcript-panel": "true" })
      .catch((error) => {
        debugLogger.warn(
          "Meeting transcript panel failed to load",
          { error: error?.message },
          "meeting"
        );
        if (this.window === win) this.close();
      });
  }
}

module.exports = { MeetingTranscriptPanel, meetingTranscriptPanelBounds };
