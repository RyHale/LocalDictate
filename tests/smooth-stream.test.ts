import { describe, expect, test } from "bun:test";

import {
  countWords,
  diffStreamTokens,
  normalizeToken,
  revealRate,
  tokenizeStream,
  visibleTokenEnd,
} from "../src/overlay/stream/useSmoothStream";
import {
  buildStreamScript,
  sampleSimulatedSpectrum,
  simulationStateAt,
} from "../src/overlay/sim/simulate";
import { barHeight } from "../src/overlay/visualizers/bars";
import {
  createSpectrum,
  spectrumEnergy,
  stepEnvelope,
} from "../src/overlay/visualizers/useSpectrum";

describe("smooth streaming token engine", () => {
  test("tokenizes committed and tentative text with a clean single-space join", () => {
    const tokens = tokenizeStream({
      committed: "The quick",
      tentative: "brown fox",
    });

    expect(tokens.map((t) => `${t.state}:${t.text}`)).toEqual([
      "committed:The",
      "committed: ",
      "committed:quick",
      "committed: ",
      "tentative:brown",
      "tentative: ",
      "tentative:fox",
    ]);
    expect(countWords(tokens)).toBe(4);
  });

  test("preserves token keys when tentative words crystallize into committed text", () => {
    let seq = 0;
    const mint = () => ++seq;

    const initial = diffStreamTokens(
      [],
      { committed: "The", tentative: "quick brown" },
      mint,
    );
    const crystallized = diffStreamTokens(
      initial,
      { committed: "The quick", tentative: "brown fox" },
      mint,
    );

    // "quick" moved from tentative -> committed without remounting
    expect(crystallized[2].text).toBe("quick");
    expect(crystallized[2].state).toBe("committed");
    expect(crystallized[2].key).toBe(initial[2].key);

    // Punctuation/case normalization still crystallizes in place
    const punctuated = diffStreamTokens(
      crystallized,
      { committed: "The quick brown Fox.", tentative: "" },
      mint,
    );
    expect(normalizeToken("Fox.")).toBe("fox");
    expect(punctuated[6].key).toBe(crystallized[6].key);
  });

  test("mints a fresh key when a tentative word is revised", () => {
    let seq = 0;
    const mint = () => ++seq;

    const misheard = diffStreamTokens(
      [],
      { committed: "The quick", tentative: "brown fax" },
      mint,
    );
    const corrected = diffStreamTokens(
      misheard,
      { committed: "The quick", tentative: "brown fox" },
      mint,
    );

    expect(corrected[4].key).toBe(misheard[4].key); // "brown" preserved
    expect(corrected[6].key).not.toBe(misheard[6].key); // "fax" -> "fox" revised
  });

  test("computes visible token boundaries and bounded reveal rates", () => {
    const tokens = tokenizeStream({
      committed: "one two three",
      tentative: "",
    });
    expect(visibleTokenEnd(tokens, 0)).toBe(0);
    expect(visibleTokenEnd(tokens, 1)).toBe(1);
    expect(visibleTokenEnd(tokens, 2)).toBe(3);
    expect(visibleTokenEnd(tokens, 3)).toBe(5);
    expect(visibleTokenEnd(tokens, 99)).toBe(tokens.length);

    expect(revealRate(1, "full", false)).toBe(8);
    expect(revealRate(100, "full", false)).toBe(45);
    expect(revealRate(4, "reduced", false)).toBe(60);
    expect(revealRate(4, "full", true)).toBe(90);
  });
});

describe("overlay simulator and spectrum envelope", () => {
  test("script includes a tentative revision and finishes fully committed", () => {
    const script = buildStreamScript(
      "The quick brown fox jumps over the lazy dog",
    );
    expect(script.length).toBeGreaterThan(2);
    const hasRevision = script.some((s) => s.tentative.includes("fax"));
    expect(hasRevision).toBe(true);
    const last = script[script.length - 1];
    expect(last.tentative).toBe("");
    expect(last.committed).toBe("The quick brown fox jumps over the lazy dog");

    const arming = simulationStateAt("live", 0.1, script, 1);
    expect(arming.phase).toBe("arming");
    const listening = simulationStateAt("live", 1.2, script, 1);
    expect(listening.phase).toBe("listening");
    const working = simulationStateAt("live", 20, script, 1);
    expect(working.phase).toBe("working");
    expect(working.finalizing).toBe(true);
  });

  test("envelope rises fast and falls smoothly, and bars mirror symmetrically", () => {
    const raw = createSpectrum();
    const env = createSpectrum();
    sampleSimulatedSpectrum(0.5, raw, true);

    stepEnvelope(env, raw, 1 / 60);
    const afterAttack = spectrumEnergy(env);
    expect(afterAttack).toBeGreaterThan(0);

    raw.fill(0);
    stepEnvelope(env, raw, 1 / 60);
    const afterRelease = spectrumEnergy(env);
    expect(afterRelease).toBeGreaterThan(0);
    expect(afterRelease).toBeLessThan(afterAttack);

    const symmetric = createSpectrum();
    symmetric.fill(0.5);
    expect(barHeight(symmetric, 0, 11)).toBeCloseTo(
      barHeight(symmetric, 10, 11),
      4,
    );
    expect(barHeight(symmetric, 5, 11)).toBeGreaterThan(
      barHeight(symmetric, 0, 11),
    );
  });
});
