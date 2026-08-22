import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";

/**
 * Reproduction for excalidraw issue #9317.
 *
 * Simulates an app that bundles @excalidraw/excalidraw where the worker chunk
 * cannot be constructed (wrong origin / pruned node_modules) — the reporter's
 * TriliumNext setup. We force `new Worker()` to throw the same SecurityError
 * the browser throws, then call font subsetting and record which console
 * method reports the fallback.
 *
 *   upstream master -> console.error  (BUG: red error for a handled condition)
 *   our fork branch -> console.warn   (FIXED)
 */
describe("#9317 — worker subsetting fallback severity", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("reports the recovered fallback as a warning, not an error", async () => {
    vi.stubGlobal(
      "Worker",
      class {
        constructor() {
          throw new DOMException(
            "Failed to construct 'Worker'",
            "SecurityError",
          );
        }
      },
    );

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    const { subsetWoff2GlyphsByCodepoints } = await import(
      "../../packages/excalidraw/subset/subset-main"
    );

    const result = await subsetWoff2GlyphsByCodepoints(new ArrayBuffer(8), [
      65,
    ]);

    const MSG =
      "Failed to use workers for subsetting, falling back to the main thread.";
    const asError = error.mock.calls.some((c) => c[0] === MSG);
    const asWarn = warn.mock.calls.some((c) => c[0] === MSG);

    /* eslint-disable no-console */
    const log = console.log;
    log("");
    log("  +--- #9317 reproduction ------------------------------+");
    log(`  |  worker construction .....  FAILED (SecurityError)`);
    log(`  |  font still subsetted ....  ${typeof result === "string" ? "YES - fallback worked" : "NO"}`);
    log(`  |  logged via console.error   ${asError ? "YES   <-- the bug" : "no"}`);
    log(`  |  logged via console.warn    ${asWarn ? "YES   <-- the fix" : "no"}`);
    log(`  |  VERDICT .................  ${asWarn && !asError ? "FIXED" : "BUG PRESENT"}`);
    log("  +-----------------------------------------------------+");
    log("");
    /* eslint-enable no-console */

    // the fallback must still produce a font
    expect(typeof result).toBe("string");
    // and it must be reported as a warning, not an error
    expect(asError).toBe(false);
    expect(asWarn).toBe(true);
  });
});
