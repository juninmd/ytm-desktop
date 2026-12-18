import { describe, expect, it } from "vitest";
import { formatBytes, formatTime } from "./format";

describe("formatTime", () => {
  it("formats whole seconds and clamps negative values", () => {
    expect(formatTime(213)).toBe("3:33");
    expect(formatTime(-4)).toBe("0:00");
  });

  it("never renders NaN or Infinity for a bad playhead", () => {
    expect(formatTime(Number.NaN)).toBe("0:00");
    expect(formatTime(Number.POSITIVE_INFINITY)).toBe("0:00");
  });
});

describe("formatBytes", () => {
  it("scales through the binary units", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(2659947)).toBe("2.5 MB");
    expect(formatBytes(5 * 1024 ** 3)).toBe("5.0 GB");
  });

  it("never prints nonsense for bad input", () => {
    expect(formatBytes(-1)).toBe("0 B");
    expect(formatBytes(Number.NaN)).toBe("0 B");
  });
});
