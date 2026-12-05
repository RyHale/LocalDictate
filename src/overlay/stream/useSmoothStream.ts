import { useEffect, useMemo, useRef, useState } from "react";
import type { StreamTextEvent, WidgetAnimation } from "@/bindings";

/**
 * Smooth streaming text.
 *
 * The engine emits `{ committed, tentative }` snapshots in bursts of 1–4
 * words. Rendering each snapshot directly makes the transcript "chunk" in.
 * This hook keeps a keyed token model of the text and reveals it word by word
 * on a rAF pacer, so the display flows at speech rate and is never more than
 * ~350 ms behind the engine.
 *
 * Identity rules (see `diffStreamTokens`):
 * - Tokens are diffed by absolute index. A token whose normalized text is
 *   unchanged keeps its key, so a tentative word that crystallizes into
 *   committed text never remounts — only its colour transitions.
 * - A token whose text changed gets a freshly minted key. If it was already
 *   on screen it re-enters with a soft in-place "revise" (no slide, no
 *   reflow); otherwise it waits for the pacer and "reveal"s.
 * - Whitespace runs are their own tokens and render as plain text nodes.
 */

export interface StreamToken {
  key: string;
  text: string;
  state: "committed" | "tentative";
  enter: "reveal" | "revise" | null;
}

export interface SmoothStreamResult {
  tokens: StreamToken[];
  /** Words received from the engine but not yet revealed. */
  backlog: number;
}

/** One entry in the keyed token model. */
export interface ModelToken {
  key: string;
  text: string;
  state: "committed" | "tentative";
  /** True for a whitespace run (rendered as a text node, never animated). */
  space: boolean;
}

export type RawToken = Omit<ModelToken, "key">;

const TOKEN_PATTERN = /\S+|\s+/g;

const isSpace = (text: string): boolean => /^\s+$/.test(text);

/**
 * Split a snapshot into word and whitespace tokens: committed first, then
 * tentative. A single space is inserted between the two parts when neither
 * side already supplies one, adjacent whitespace runs are merged, and leading
 * whitespace is dropped, so the same words always land on the same indices
 * no matter how the engine spaces its parts.
 */
export const tokenizeStream = (target: StreamTextEvent): RawToken[] => {
  const split = (text: string, state: RawToken["state"]): RawToken[] =>
    (text.match(TOKEN_PATTERN) ?? []).map((part) => ({
      text: part,
      state,
      space: isSpace(part),
    }));

  const committed = split(target.committed ?? "", "committed");
  const tentative = split(target.tentative ?? "", "tentative");
  const joined: RawToken[] = [...committed];
  const lastCommitted = committed[committed.length - 1];
  if (
    lastCommitted &&
    tentative[0] &&
    !lastCommitted.space &&
    !tentative[0].space
  ) {
    joined.push({ text: " ", state: "committed", space: true });
  }
  joined.push(...tentative);

  const merged: RawToken[] = [];
  for (const token of joined) {
    const previous = merged[merged.length - 1];
    if (token.space) {
      if (!previous) continue; // drop leading whitespace
      if (previous.space) continue; // merge runs (first run wins)
    }
    merged.push(token);
  }
  return merged;
};

/**
 * Identity used to decide whether a token survived an update: case and
 * punctuation are ignored, so "fox" → "Fox." still crystallizes in place.
 */
export const normalizeToken = (text: string): string => {
  const letters = text.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  return letters.length > 0 ? letters : text;
};

const sameIdentity = (a: RawToken, b: RawToken): boolean =>
  a.space === b.space &&
  (a.space || normalizeToken(a.text) === normalizeToken(b.text));

/**
 * Diff a snapshot against the previous model by index. Keys survive when the
 * identity matches; otherwise `${index}.${mint()}` is assigned.
 */
export const diffStreamTokens = (
  previous: readonly ModelToken[],
  target: StreamTextEvent,
  mint: () => number,
): ModelToken[] =>
  tokenizeStream(target).map((token, index) => {
    const prior = previous[index];
    const key =
      prior && sameIdentity(prior, token) ? prior.key : `${index}.${mint()}`;
    return { ...token, key };
  });

export const countWords = (tokens: readonly { space: boolean }[]): number => {
  let words = 0;
  for (const token of tokens) if (!token.space) words++;
  return words;
};

/**
 * Exclusive end index covering the first `words` words, including the
 * whitespace between them but not whitespace after the last visible word.
 */
export const visibleTokenEnd = (
  tokens: readonly { space: boolean }[],
  words: number,
): number => {
  if (words <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].space) continue;
    seen++;
    if (seen >= words) return i + 1;
  }
  return tokens.length;
};

/** Reveal rate in words per second. */
export const revealRate = (
  backlog: number,
  motion: WidgetAnimation,
  finalizing: boolean,
): number => {
  if (finalizing) return 90;
  if (motion === "reduced") return 60;
  return Math.min(45, Math.max(8, backlog / 0.35));
};

interface EngineState {
  session: number;
  model: ModelToken[];
  rev: number;
  /** Fractional words revealed. */
  visible: number;
  /** Words on screen at the last render (for revision detection). */
  shown: number;
  revised: Set<string>;
}

const freshState = (session: number): EngineState => ({
  session,
  model: [],
  rev: 0,
  visible: 0,
  shown: 0,
  revised: new Set(),
});

export function useSmoothStream(
  target: StreamTextEvent,
  options: { motion: WidgetAnimation; finalizing: boolean; sessionKey: number },
): SmoothStreamResult {
  const { motion, finalizing, sessionKey } = options;
  const stateRef = useRef<EngineState>(freshState(sessionKey));
  const motionRef = useRef(motion);
  motionRef.current = motion;
  // Words revealed, tagged with the session they belong to so a new session
  // never inherits the previous one's progress for a frame.
  const [revealed, setRevealed] = useState({ session: sessionKey, words: 0 });

  if (stateRef.current.session !== sessionKey) {
    stateRef.current = freshState(sessionKey);
  }
  const engine = stateRef.current;

  const committed = target.committed ?? "";
  const tentative = target.tentative ?? "";
  const model = useMemo(() => {
    const previous = engine.model;
    const next = diffStreamTokens(
      previous,
      { committed, tentative },
      () => ++engine.rev,
    );
    // Already-visible words whose identity changed re-enter in place.
    if (motionRef.current !== "off") {
      const end = Math.min(
        visibleTokenEnd(previous, engine.shown),
        next.length,
      );
      for (let i = 0; i < end; i++) {
        const token = next[i];
        if (!token.space && previous[i]?.key !== token.key) {
          engine.revised.add(token.key);
        }
      }
    }
    engine.model = next;
    return next;
  }, [committed, tentative, engine]);

  const totalWords = countWords(model);
  const shown = revealed.session === sessionKey ? revealed.words : 0;
  const shownWords = Math.min(
    motion === "off" ? totalWords : shown,
    totalWords,
  );
  engine.shown = shownWords;

  useEffect(() => {
    const state = engine;
    const setShown = (words: number) =>
      setRevealed((current) =>
        current.session === state.session && current.words === words
          ? current
          : { session: state.session, words },
      );
    if (motion === "off") {
      state.visible = totalWords;
      setShown(totalWords);
      return;
    }
    if (state.visible > totalWords) {
      state.visible = totalWords;
      setShown(totalWords);
    }
    if (state.visible >= totalWords) return;

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      const backlog = totalWords - state.visible;
      state.visible = Math.min(
        totalWords,
        state.visible + revealRate(backlog, motion, finalizing) * dt,
      );
      setShown(Math.floor(state.visible));
      if (state.visible < totalWords) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [engine, totalWords, motion, finalizing]);

  const tokens = useMemo<StreamToken[]>(() => {
    const end = visibleTokenEnd(model, shownWords);
    const defaultEnter: StreamToken["enter"] =
      motion === "off" ? null : "reveal";
    return model.slice(0, end).map((token) => ({
      key: token.key,
      text: token.text,
      state: token.state,
      enter: token.space
        ? null
        : engine.revised.has(token.key)
          ? "revise"
          : defaultEnter,
    }));
  }, [model, shownWords, motion, engine]);

  return { tokens, backlog: Math.max(0, totalWords - shownWords) };
}
