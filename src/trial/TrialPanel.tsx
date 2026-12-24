import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { listen } from "@tauri-apps/api/event";
import { useTranslation } from "react-i18next";
import type { RecordingStateEvent } from "@/bindings";

type PanelState = "ready" | "recording" | "transcribing";

interface TrialTranscriptionFinishedEvent {
  text: string | null;
}

export function TrialPanel() {
  const { t } = useTranslation();
  const [state, setState] = useState<PanelState>("ready");
  const [startFailed, setStartFailed] = useState(false);
  const transcriptForNextStage = useRef<string | null>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    let unlistenRecording: (() => void) | undefined;
    let unlistenFinished: (() => void) | undefined;
    let disposed = false;

    void Promise.all([
      listen<RecordingStateEvent>("recording-state-event", ({ payload }) => {
        switch (payload.phase) {
          case "started":
          case "locked":
            cancelledRef.current = false;
            transcriptForNextStage.current = null;
            setStartFailed(false);
            setState("recording");
            break;
          case "stopped":
            setState("transcribing");
            break;
          case "cancelled":
            cancelledRef.current = true;
            transcriptForNextStage.current = null;
            setState("ready");
            break;
        }
      }),
      listen<TrialTranscriptionFinishedEvent>(
        "trial-transcription-finished",
        ({ payload }) => {
          if (cancelledRef.current) return;
          transcriptForNextStage.current = payload.text;
          setState("ready");
        },
      ),
    ]).then(([recording, finished]) => {
      if (disposed) {
        recording();
        finished();
        return;
      }
      unlistenRecording = recording;
      unlistenFinished = finished;
    });

    return () => {
      disposed = true;
      unlistenRecording?.();
      unlistenFinished?.();
    };
  }, []);

  useEffect(() => {
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && state !== "ready") {
        event.preventDefault();
        void invoke("trial_cancel_operation").catch((error: unknown) => {
          console.error("Could not cancel trial dictation:", error);
        });
      }
    };
    window.addEventListener("keydown", cancelOnEscape);
    return () => window.removeEventListener("keydown", cancelOnEscape);
  }, [state]);

  const toggleDictation = async () => {
    if (state === "transcribing") return;
    try {
      setStartFailed(false);
      await invoke("trial_toggle_dictation");
    } catch (error) {
      setStartFailed(true);
      console.error("Could not toggle trial dictation:", error);
    }
  };

  const hidePanel = async () => {
    try {
      await invoke("trial_hide_panel");
    } catch (error) {
      console.error("Could not hide trial panel:", error);
    }
  };

  const beginDrag = () => {
    void getCurrentWindow()
      .startDragging()
      .catch((error: unknown) => {
        console.error("Could not move trial panel:", error);
      });
  };

  const recording = state === "recording";
  const status =
    startFailed
      ? t("trialPanel.startFailed", { defaultValue: "Не удалось начать диктовку" })
      : recording
        ? t("trialPanel.listening", { defaultValue: "Слушаю вас" })
        : state === "transcribing"
          ? t("trialPanel.transcribingStatus", { defaultValue: "Распознаю речь" })
          : t("trialPanel.ready", { defaultValue: "Готова к диктовке" });

  return (
    <main className={`trial-panel${recording ? " trial-panel--recording" : ""}`}>
      <div
        className="trial-panel__identity"
        data-tauri-drag-region
        onMouseDown={beginDrag}
      >
        <div className="trial-panel__name">
          {t("trialPanel.name", { defaultValue: "Машенька · Parakeet V3" })}
        </div>
        <div className="trial-panel__status" aria-live="polite">
          {status}
        </div>
      </div>
      <button
        className={`trial-panel__dictate${recording ? " trial-panel__dictate--recording" : ""}`}
        type="button"
        onClick={() => void toggleDictation()}
        disabled={state === "transcribing"}
      >
        {recording
          ? t("trialPanel.previewText", { defaultValue: "Предварительный текст" })
          : state === "transcribing"
            ? t("trialPanel.transcribing", { defaultValue: "Распознаю речь…" })
            : t("trialPanel.start", { defaultValue: "Начать диктовку" })}
      </button>
      <button className="trial-panel__inactive" type="button" disabled>
        {t("trialPanel.history", { defaultValue: "Журнал" })}
      </button>
      <button
        className="trial-panel__icon trial-panel__inactive"
        type="button"
        aria-label={t("trialPanel.help", { defaultValue: "Справка" })}
        disabled
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 8h.01" />
        </svg>
      </button>
      <button
        className="trial-panel__icon trial-panel__hide"
        type="button"
        aria-label={t("trialPanel.hide", { defaultValue: "Свернуть в трей" })}
        title={t("trialPanel.hide", { defaultValue: "Свернуть в трей" })}
        onClick={() => void hidePanel()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 10l7 7 7-7M12 17V4M4 20h16" />
        </svg>
      </button>
    </main>
  );
}
