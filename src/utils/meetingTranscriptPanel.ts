import type { TranscriptSegment } from "../stores/meetingRecordingStore";
import type { MeetingTranscriptPanelLine, MeetingTranscriptPanelSnapshot } from "../types/electron";
import { resolveLlmSpeakerLabel } from "./llmTranscript";

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** The live recording as the transcript tab shows it, with the same speaker labels as the AI payload. */
export function buildMeetingTranscriptPanelSnapshot(
  segments: TranscriptSegment[],
  micPartial: string,
  systemPartial: string,
  t: Translate
): MeetingTranscriptPanelSnapshot {
  const you = t("notes.speaker.you");
  const lines: MeetingTranscriptPanelLine[] = [];
  for (const segment of segments) {
    const text = segment.text.trim();
    if (!text) continue;
    lines.push({
      id: segment.id,
      speaker: resolveLlmSpeakerLabel(segment, {}, you, t),
      text,
      ...(typeof segment.timestamp === "number" && { timestamp: segment.timestamp }),
    });
  }
  return {
    lines,
    partial: [systemPartial, micPartial]
      .map((p) => p.trim())
      .filter(Boolean)
      .join(" "),
  };
}

/** "Speaker: text" per line, the format AI chats read best. With `sinceMs`, only lines captured from then on. */
export function formatMeetingTranscriptLines(
  lines: MeetingTranscriptPanelLine[],
  sinceMs?: number
): string {
  return lines
    .filter((line) => sinceMs === undefined || (line.timestamp ?? -Infinity) >= sinceMs)
    .map((line) => `${line.speaker}: ${line.text}`)
    .join("\n");
}
