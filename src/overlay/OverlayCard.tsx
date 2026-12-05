import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import "./RecordingOverlay.css";
import type {
  OverlayVisualizer,
  StreamTextEvent,
  WidgetAnimation,
} from "@/bindings";
import { getLanguageDirection } from "@/lib/utils/rtl";
import { useSmoothStream } from "./stream/useSmoothStream";
import { stepSpring } from "./visualizers/orb";
import { useEffectiveMotion, Visualizer } from "./visualizers/Visualizer";

export interface OverlayCardProps {
  mode: "idle" | "compact" | "live";
  phase: "arming" | "listening" | "working";
  workLabel: string;
  visualizer: OverlayVisualizer;
  spectrumRef: React.RefObject<Float32Array>;
  stream?: StreamTextEvent;
  finalizing?: boolean;
  elapsed?: number;
  position: "top" | "bottom";
  motion: WidgetAnimation;
  sessionKey: number;
  /** Omitted (e.g. in the settings preview): the cancel button is inert. */
  onCancel?: () => void;
  /**
   * Render inline (no fixed, full-window stage) for the Appearance preview.
   * The card inherits the document's current surface/accent/mode tokens.
   */
  embedded?: boolean;
}

const EMPTY_STREAM: StreamTextEvent = { committed: "", tentative: "" };
const WHITESPACE = /^\s+$/;

const formatElapsed = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
};

interface CancelButtonProps {
  onCancel?: () => void;
}

const CancelButton: React.FC<CancelButtonProps> = ({ onCancel }) => {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className="sx"
      aria-label={t("common.cancel")}
      tabIndex={onCancel ? undefined : -1}
      onClick={onCancel}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M4 4 L12 12 M12 4 L4 12"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
};

interface RowProps {
  phase: OverlayCardProps["phase"];
  visualizer: OverlayVisualizer;
  spectrumRef: React.RefObject<Float32Array>;
  motion: WidgetAnimation;
  onCancel?: () => void;
}

/** status dot | visualizer | (timer) + cancel — one grid for pill and panel. */
const ListeningRow: React.FC<RowProps & { timer?: string }> = ({
  phase,
  visualizer,
  spectrumRef,
  motion,
  onCancel,
  timer,
}) => {
  const ready = phase !== "arming";
  return (
    <div className="sbase">
      <div className="sbase-l">
        {/* The orb is its own status indicator. */}
        {visualizer !== "orb" && (
          <span className={`sdot ${ready ? "ready" : "arming"}`} />
        )}
      </div>
      <Visualizer
        visualizer={visualizer}
        frame={ready ? "listening" : "arming"}
        spectrumRef={spectrumRef}
        motion={motion}
        className="sviz"
      />
      <div className="sbase-r">
        {timer !== undefined && <span className="stimer">{timer}</span>}
        <CancelButton onCancel={onCancel} />
      </div>
    </div>
  );
};

/** working visualizer | shimmer label | cancel */
const WorkingRow: React.FC<RowProps & { label: string }> = ({
  visualizer,
  spectrumRef,
  motion,
  onCancel,
  label,
}) => (
  <div className="sbase">
    <div className="sbase-l">
      <Visualizer
        visualizer={visualizer}
        frame="working"
        spectrumRef={spectrumRef}
        motion={motion}
        compact
      />
    </div>
    <span className="swork-label" role="status">
      {label}
    </span>
    <div className="sbase-r">
      <CancelButton onCancel={onCancel} />
    </div>
  </div>
);

interface LiveCardProps extends RowProps {
  workLabel: string;
  stream: StreamTextEvent;
  finalizing: boolean;
  elapsed: number;
  sessionKey: number;
}

/**
 * Live panel: a pill that sculpts open into a transcript card. Text flows in
 * word by word (useSmoothStream); the text region eases its height line by
 * line and follows new lines on a critically damped scroll spring, pausing
 * auto-follow while the user scrolls back through history.
 */
const LiveCard: React.FC<LiveCardProps> = ({
  phase,
  visualizer,
  spectrumRef,
  motion,
  onCancel,
  workLabel,
  stream,
  finalizing,
  elapsed,
  sessionKey,
}) => {
  const working = phase === "working";
  const { tokens } = useSmoothStream(stream, {
    motion,
    finalizing: finalizing || working,
    sessionKey,
  });
  const hasText =
    stream.committed.trim().length > 0 || stream.tentative.trim().length > 0;
  // Keep the panel open whenever there is text — even while finalizing — so
  // the transcript stays put under the working row instead of collapsing.
  const open = hasText;
  const collapsed = working && !hasText;

  const capRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLParagraphElement>(null);
  const pinnedRef = useRef(true);
  const programmaticTopRef = useRef(-1);
  const springRef = useRef({ raf: 0 });
  const [capHeight, setCapHeight] = useState<number>();
  const [overflowing, setOverflowing] = useState(false);

  const stopSpring = useCallback(() => {
    if (springRef.current.raf) cancelAnimationFrame(springRef.current.raf);
    springRef.current.raf = 0;
  }, []);

  const follow = useCallback(() => {
    const el = capRef.current;
    if (!el || !pinnedRef.current) return;
    if (motion !== "full") {
      el.scrollTop = el.scrollHeight;
      programmaticTopRef.current = el.scrollTop;
      return;
    }
    if (springRef.current.raf) return;
    let position = el.scrollTop;
    let velocity = 0;
    const started = performance.now();
    let last = started;
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const target = Math.max(0, el.scrollHeight - el.clientHeight);
      [position, velocity] = stepSpring(position, velocity, target, dt, 18, 1);
      el.scrollTop = position;
      programmaticTopRef.current = el.scrollTop;
      // Keep tracking while the height transition (240 ms) is still moving
      // the target; settle once both have come to rest.
      const settled =
        Math.abs(target - position) < 0.5 &&
        Math.abs(velocity) < 4 &&
        now - started > 300;
      if (settled || !pinnedRef.current) {
        if (settled) {
          el.scrollTop = target;
          programmaticTopRef.current = el.scrollTop;
        }
        springRef.current.raf = 0;
        return;
      }
      springRef.current.raf = requestAnimationFrame(tick);
    };
    springRef.current.raf = requestAnimationFrame(tick);
  }, [motion]);

  // Fresh session: pinned, no fade, no stale height.
  useEffect(() => {
    pinnedRef.current = true;
    setOverflowing(false);
    setCapHeight(undefined);
    return stopSpring;
  }, [sessionKey, stopSpring]);

  // Measure the transcript and drive the cap height up to its maximum.
  useLayoutEffect(() => {
    const el = capRef.current;
    const text = textRef.current;
    if (!el || !text) return;
    const measure = () => {
      const style = getComputedStyle(el);
      const padding =
        parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const max = parseFloat(style.maxHeight);
      const natural = text.offsetHeight + padding;
      const limit = Number.isFinite(max) ? max : natural;
      setOverflowing(natural > limit + 1);
      setCapHeight(Math.min(natural, limit));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      measure();
      follow();
    });
    observer.observe(text);
    return () => observer.disconnect();
  }, [follow]);

  useLayoutEffect(() => {
    follow();
  }, [tokens, capHeight, follow]);

  const handleScroll = () => {
    const el = capRef.current;
    if (!el) return;
    // Ignore the scroll events our own spring produces.
    if (Math.abs(el.scrollTop - programmaticTopRef.current) < 2) return;
    pinnedRef.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 16;
    if (!pinnedRef.current) stopSpring();
  };

  const rowProps: RowProps = {
    phase,
    visualizer,
    spectrumRef,
    motion,
    onCancel,
  };

  return (
    <div
      className={`scard live ${open ? "open" : ""} ${collapsed ? "working" : ""}`}
    >
      <div className="stext">
        <div className="stext-clip">
          <div
            ref={capRef}
            className={`stext-cap ${overflowing ? "overflowing" : ""}`}
            style={capHeight === undefined ? undefined : { height: capHeight }}
            onScroll={handleScroll}
          >
            <p ref={textRef}>
              {tokens.map((token) =>
                WHITESPACE.test(token.text) ? (
                  <React.Fragment key={token.key}>{token.text}</React.Fragment>
                ) : (
                  <span
                    key={token.key}
                    className={`tk ${token.state}${token.enter ? ` ${token.enter}` : ""}`}
                  >
                    {token.text}
                  </span>
                ),
              )}
              {!working && !finalizing && <span className="scaret" />}
            </p>
          </div>
        </div>
      </div>
      {working ? (
        <WorkingRow {...rowProps} label={workLabel} />
      ) : (
        <ListeningRow
          {...rowProps}
          timer={open ? formatElapsed(elapsed) : undefined}
        />
      )}
    </div>
  );
};

/**
 * The Classic recording overlay card — presentational and shared by the live
 * overlay window and the Appearance Studio preview. Everything visual comes
 * from `--ov-*` tokens, so it follows surface, accent and light/dark mode.
 */
export const OverlayCard: React.FC<OverlayCardProps> = ({
  mode,
  phase,
  workLabel,
  visualizer,
  spectrumRef,
  stream,
  finalizing = false,
  elapsed = 0,
  position,
  motion,
  sessionKey,
  onCancel,
  embedded = false,
}) => {
  const { i18n } = useTranslation();
  const direction = getLanguageDirection(i18n.language);
  const effectiveMotion = useEffectiveMotion(motion);
  const rowProps: RowProps = {
    phase,
    visualizer,
    spectrumRef,
    motion: effectiveMotion,
    onCancel,
  };

  let card: React.ReactNode;
  if (mode === "idle") {
    // Always-on ready state: the chosen visualizer's static rest frame.
    card = (
      <div className="scard idle" aria-hidden="true">
        <Visualizer
          visualizer={visualizer}
          frame="rest"
          spectrumRef={spectrumRef}
          motion={effectiveMotion}
          compact
        />
      </div>
    );
  } else if (mode === "live") {
    card = (
      <LiveCard
        key={sessionKey}
        {...rowProps}
        workLabel={workLabel}
        stream={stream ?? EMPTY_STREAM}
        finalizing={finalizing}
        elapsed={elapsed}
        sessionKey={sessionKey}
      />
    );
  } else {
    // Compact: exactly one row at a time. The pill morphs its width between
    // listening and working; cancel stays put in both.
    const working = phase === "working";
    card = (
      <div
        key={sessionKey}
        className={`scard compact ${working ? "cworking" : ""}`}
      >
        {working ? (
          <WorkingRow {...rowProps} label={workLabel} />
        ) : (
          <ListeningRow {...rowProps} />
        )}
      </div>
    );
  }

  return (
    <div
      dir={direction}
      className={`${embedded ? "ov-embedded" : "ov-stage"} ${position}`}
      data-motion={effectiveMotion}
      data-visualizer={visualizer}
    >
      {card}
    </div>
  );
};

export default OverlayCard;
