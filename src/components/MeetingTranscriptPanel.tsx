import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronLeft, ChevronRight, Copy, MessageSquareText } from "./icons";
import { Button } from "./ui/button";
import { useCopyFeedback } from "../hooks/useCopyFeedback";
import { useStickToBottom } from "../hooks/useStickToBottom";
import { formatMeetingTranscriptLines } from "../utils/meetingTranscriptPanel";
import type { MeetingTranscriptPanelSnapshot } from "../types/electron";

const RECENT_WINDOW_MS = 2 * 60 * 1000;
const EMPTY: MeetingTranscriptPanelSnapshot = { lines: [], partial: "" };

function CopyButton({ label, getText }: { label: string; getText: () => string }) {
  const { t } = useTranslation();
  const { copied, copyText, confirmCopied } = useCopyFeedback("");
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        const text = getText();
        if (await copyText(text)) confirmCopied(text);
      }}
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {copied ? t("common.copied") : label}
    </Button>
  );
}

/** The right-edge tab and its slide-out live transcript (`?meeting-transcript-panel=true`). */
export default function MeetingTranscriptPanel() {
  const { t } = useTranslation();
  const [snapshot, setSnapshot] = useState(EMPTY);
  const [expanded, setExpanded] = useState(false);
  const { scrollRef, handleScroll, handleWheel } = useStickToBottom<HTMLDivElement>(snapshot);

  useEffect(() => {
    const unsubscribe = window.electronAPI?.onMeetingTranscriptPanelUpdate?.(setSnapshot);
    void window.electronAPI?.getMeetingTranscriptPanel?.().then((initial) => {
      if (initial) setSnapshot(initial);
    });
    return unsubscribe;
  }, []);

  const toggle = async () => {
    const next = !expanded;
    // Grow the window before showing the transcript; hide it before shrinking.
    if (next) await window.electronAPI?.setMeetingTranscriptPanelExpanded?.(true);
    setExpanded(next);
    if (!next) await window.electronAPI?.setMeetingTranscriptPanelExpanded?.(false);
  };

  const hasText = snapshot.lines.length > 0 || Boolean(snapshot.partial);

  return (
    <div className="meeting-transcript-panel-window flex h-screen w-screen select-none items-center">
      <button
        type="button"
        onClick={() => void toggle()}
        aria-expanded={expanded}
        aria-label={t(expanded ? "meetingTranscriptPanel.close" : "meetingTranscriptPanel.open")}
        title={t(expanded ? "meetingTranscriptPanel.close" : "meetingTranscriptPanel.open")}
        className="flex h-[120px] w-9 shrink-0 flex-col items-center justify-center gap-2 rounded-l-xl border border-r-0 border-default bg-surface-primary text-secondary shadow-[var(--shadow-card)] transition-colors hover:text-primary"
      >
        <MessageSquareText className="size-4" />
        {expanded ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
      </button>
      {expanded && (
        <section className="flex h-full min-w-0 flex-1 animate-in slide-in-from-right-4 fade-in flex-col border border-r-0 border-default bg-surface-primary shadow-[var(--shadow-card)] duration-200">
          <header className="shrink-0 px-4 pb-2 pt-4 text-sm font-semibold text-primary">
            {t("meetingTranscriptPanel.title")}
          </header>
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            onWheel={handleWheel}
            aria-live="polite"
            className="min-h-0 flex-1 select-text overflow-y-auto overscroll-contain px-4"
          >
            {hasText ? (
              <div className="space-y-2.5 pb-3 text-sm leading-relaxed">
                {snapshot.lines.map((line) => (
                  <p key={line.id} dir="auto" className="break-words text-primary">
                    <span className="font-semibold">{line.speaker}: </span>
                    {line.text}
                  </p>
                ))}
                {snapshot.partial && (
                  <p dir="auto" className="inline-response-shimmer break-words text-secondary">
                    {snapshot.partial}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-secondary">{t("transcriptionPreview.waitingForInput")}</p>
            )}
          </div>
          <footer className="flex shrink-0 gap-2 border-t border-default px-4 py-3">
            <CopyButton
              label={t("meetingTranscriptPanel.copyAll")}
              getText={() => formatMeetingTranscriptLines(snapshot.lines)}
            />
            <CopyButton
              label={t("meetingTranscriptPanel.copyRecent")}
              getText={() =>
                formatMeetingTranscriptLines(snapshot.lines, Date.now() - RECENT_WINDOW_MS)
              }
            />
          </footer>
        </section>
      )}
    </div>
  );
}
