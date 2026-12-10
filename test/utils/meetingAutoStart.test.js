const test = require("node:test");
const assert = require("node:assert/strict");

const load = () => import("../../src/utils/meetingAutoStart.ts");

test("countdown seconds are whole, 5 to 60, and default to 10", async () => {
  const { clampMeetingAutoStartSeconds } = await load();
  assert.equal(clampMeetingAutoStartSeconds(10), 10);
  assert.equal(clampMeetingAutoStartSeconds(1), 5);
  assert.equal(clampMeetingAutoStartSeconds(600), 60);
  assert.equal(clampMeetingAutoStartSeconds(12.6), 13);
  assert.equal(clampMeetingAutoStartSeconds("30"), 30);
  for (const unreadable of [undefined, null, "", "abc", NaN, Infinity]) {
    assert.equal(clampMeetingAutoStartSeconds(unreadable), 10);
  }
});

test("only a detected call with the setting on counts down", async () => {
  const { meetingAutoStartCountdown } = await load();
  const on = { meetingAutoStart: true, meetingAutoStartSeconds: 15 };
  assert.equal(meetingAutoStartCountdown({ source: "process" }, "start", on), 15);
  assert.equal(meetingAutoStartCountdown({ source: "audio" }, "start", on), 15);
  assert.equal(
    meetingAutoStartCountdown({ source: "audio" }, "start", { ...on, meetingAutoStartSeconds: 0 }),
    5
  );
  assert.equal(
    meetingAutoStartCountdown({ source: "process" }, "start", { ...on, meetingAutoStart: false }),
    null
  );
  assert.equal(meetingAutoStartCountdown({ source: "calendar" }, "start", on), null);
  assert.equal(meetingAutoStartCountdown({ source: "process" }, "join", on), null);
  assert.equal(meetingAutoStartCountdown({ source: "process" }, "open", on), null);
  assert.equal(meetingAutoStartCountdown(null, "start", on), null);
});
