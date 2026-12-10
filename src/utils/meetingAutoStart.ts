import type { MeetingNotificationData } from "../types/electron";

export const MEETING_AUTO_START_DEFAULT_SECONDS = 10;
export const MEETING_AUTO_START_SECONDS_CHOICES = [5, 10, 15, 20, 30, 45, 60] as const;

/** Whole seconds from 5 to 60; the default when unset or unreadable (a hand-edited setting). */
export function clampMeetingAutoStartSeconds(value: unknown): number {
  if (value === null || value === undefined || value === "")
    return MEETING_AUTO_START_DEFAULT_SECONDS;
  const seconds = Number(value);
  if (!Number.isFinite(seconds)) return MEETING_AUTO_START_DEFAULT_SECONDS;
  return Math.min(60, Math.max(5, Math.round(seconds)));
}

/**
 * How long the "Meeting detected" card counts down before it takes notes by
 * itself, or null when it only asks. A calendar reminder can fire before the
 * meeting starts, and Join opens a link, so only a detected call starts itself.
 */
export function meetingAutoStartCountdown(
  data: Pick<MeetingNotificationData, "source"> | null,
  action: string,
  settings: { meetingAutoStart: boolean; meetingAutoStartSeconds: unknown }
): number | null {
  if (!data || !settings.meetingAutoStart || data.source === "calendar" || action !== "start")
    return null;
  return clampMeetingAutoStartSeconds(settings.meetingAutoStartSeconds);
}
