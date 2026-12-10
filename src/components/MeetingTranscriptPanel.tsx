import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  MessageSquareText,
} from "./icons";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { MarkdownRenderer } from "./ui/MarkdownRenderer";
import { useCopyFeedback } from "../hooks/useCopyFeedback";
import { useStickToBottom } from "../hooks/useStickToBottom";
import { mirrorActiveAccountScope } from "../lib/accountScopeMirror";
import { useChatStreaming } from "./chat/useChatStreaming";
import { buildOpenNoteContext } from "./chat/openNoteContext";
import type { Message } from "./chat/types";
import { openProviderSettings } from "../utils/describeProviderError";
import { getScrollBottomDistance } from "../utils/scrollFollowState";
import { formatMeetingTranscriptLines } from "../utils/meetingTranscriptPanel";
import type { MeetingTranscriptPanelSnapshot } from "../types/electron";

const RECENT_WINDOW_MS = 2 * 60 * 1000;
const EMPTY: MeetingTranscriptPanelSnapshot = { lines: [], partial: "" };
// Matches useStickToBottom's pin threshold: closer than this still follows.
const JUMP_THRESHOLD_PX = 40;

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
  const [scrolledUp, setScrolledUp] = useState(false);
  const { scrollRef, handleScroll, handleWheel } = useStickToBottom<HTMLDivElement>(snapshot);

  // "Ask about this meeting": the app's chat, answering from the live transcript.
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const { agentState, sendToAI } = useChatStreaming({
    setMessages,
    openNote: (maxTranscriptTokens) =>
      buildOpenNoteContext(
        {
          id: null,
          folderId: null,
          title: t("meetingTranscriptPanel.title"),
          content: "",
          summary: "",
          transcript: formatMeetingTranscriptLines(snapshotRef.current.lines),
        },
        maxTranscriptTokens
      ),
  });
  const answer = messages.at(-1)?.role === "assistant" ? messages.at(-1) : undefined;
  const asking = agentState !== "idle";

  // The sandboxed window can't resolve a session; policy follows main's account.
  useEffect(() => mirrorActiveAccountScope(), []);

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
    setScrolledUp(false);
    if (!next) await window.electronAPI?.setMeetingTranscriptPanelExpanded?.(false);
  };

  const onScroll = () => {
    handleScroll();
    const node = scrollRef.current;
    if (node) setScrolledUp(getScrollBottomDistance(node) > JUMP_THRESHOLD_PX);
  };

  const jumpToLatest = () => {
    const node = scrollRef.current;
    // Reaching the bottom by scroll re-pins useStickToBottom.
    if (node) node.scrollTop = node.scrollHeight;
  };

  const ask = (event: FormEvent) => {
    event.preventDefault();
    const text = question.trim();
    if (!text || asking) return;
    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
      isStreaming: false,
    };
    const history = [...messages, userMessage];
    setMessages(history);
    setQuestion("");
    // Read-only: a question about the meeting never edits a note.
    void sendToAI(text, history, { keepNotesUnchanged: true });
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
          <div className="relative min-h-0 flex-1">
            <div
              ref={scrollRef}
              onScroll={onScroll}
              onWheel={handleWheel}
              aria-live="polite"
              className="h-full select-text overflow-y-auto overscroll-contain px-4"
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
                <p className="text-sm text-secondary">
                  {t("transcriptionPreview.waitingForInput")}
                </p>
              )}
            </div>
            {scrolledUp && (
              <Button
                variant="outline"
                size="sm"
                onClick={jumpToLatest}
                className="absolute bottom-2 left-1/2 -translate-x-1/2 shadow-[var(--shadow-card)]"
              >
                <ChevronDown className="size-3.5" />
                {t("meetingTranscriptPanel.jumpToLatest")}
              </Button>
            )}
          </div>
          {answer && (
            <div
              aria-live="polite"
              className="max-h-48 shrink-0 select-text overflow-y-auto border-t border-default px-4 py-2"
            >
              {answer.content ? (
                <MarkdownRenderer
                  content={answer.content}
                  className="text-[13px] leading-relaxed [&_li]:text-[13px] [&_p]:text-[13px]"
                />
              ) : (
                <span className="thinking-shimmer-text text-[13px] font-medium">
                  {t("agentMode.input.thinking")}...
                </span>
              )}
              {answer.error?.settingsTarget && (
                <button
                  type="button"
                  onClick={() => openProviderSettings(answer.error!.settingsTarget!)}
                  className="mt-1.5 text-xs font-medium text-brand-solid hover:underline"
                >
                  {t("providerErrors.openSettings")}
                </button>
              )}
            </div>
          )}
          <form onSubmit={ask} className="flex shrink-0 gap-2 border-t border-default px-4 pt-3">
            <Input
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder={t("meetingTranscriptPanel.askPlaceholder")}
              aria-label={t("meetingTranscriptPanel.askPlaceholder")}
              dir="auto"
              className="h-8 min-w-0 flex-1"
            />
            <Button
              type="submit"
              size="sm"
              disabled={!question.trim() || asking}
              aria-label={t("meetingTranscriptPanel.ask")}
              title={t("meetingTranscriptPanel.ask")}
            >
              <ArrowUp className="size-3.5" />
            </Button>
          </form>
          <footer className="flex shrink-0 gap-2 px-4 py-3">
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
