const test = require("node:test");
const assert = require("node:assert/strict");

const load = () => import("../../src/utils/meetingTranscriptPanel.ts");

const t = (key, options) => {
  if (key === "notes.speaker.label") return `Speaker ${options.n}`;
  if (key === "notes.speaker.them") return "Them";
  if (key === "notes.speaker.you") return "You";
  return key;
};

test("snapshot labels speakers, drops empty lines and joins partials", async () => {
  const { buildMeetingTranscriptPanelSnapshot } = await load();
  const snapshot = buildMeetingTranscriptPanelSnapshot(
    [
      { id: "a", source: "mic", text: " hello ", timestamp: 1000 },
      { id: "b", source: "system", text: "   ", timestamp: 2000 },
      { id: "c", source: "system", speaker: "speaker_1", text: "hi there", timestamp: 3000 },
      { id: "d", source: "system", speakerName: "Dana", text: "agenda?" },
    ],
    "and then",
    "so",
    t
  );
  assert.deepEqual(snapshot, {
    lines: [
      { id: "a", speaker: "You", text: "hello", timestamp: 1000 },
      { id: "c", speaker: "Speaker 2", text: "hi there", timestamp: 3000 },
      { id: "d", speaker: "Dana", text: "agenda?" },
    ],
    partial: "so and then",
  });
});

test("copy text is one 'Speaker: text' line each, optionally since a time", async () => {
  const { formatMeetingTranscriptLines } = await load();
  const lines = [
    { id: "a", speaker: "You", text: "old", timestamp: 1000 },
    { id: "b", speaker: "Dana", text: "new", timestamp: 5000 },
    { id: "c", speaker: "Them", text: "undated" },
  ];
  assert.equal(formatMeetingTranscriptLines(lines), "You: old\nDana: new\nThem: undated");
  assert.equal(formatMeetingTranscriptLines(lines, 5000), "Dana: new");
  assert.equal(formatMeetingTranscriptLines([], 0), "");
});
