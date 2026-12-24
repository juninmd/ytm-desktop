import { afterEach, describe, expect, it, vi } from "vitest";
import { loadRegion, regionFromLanguages, regionName, saveRegion } from "./region";

afterEach(() => vi.unstubAllGlobals());

function storage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

describe("regionFromLanguages", () => {
  it("reads the country of the first language that has one we offer", () => {
    expect(regionFromLanguages(["pt-BR", "en-US"])).toBe("BR");
    expect(regionFromLanguages(["pt", "en-GB"])).toBe("GB");
    expect(regionFromLanguages(["zh-Hans-JP"])).toBe("JP");
  });

  it("keeps the previous default when nothing matches", () => {
    expect(regionFromLanguages(["en-US"])).toBe("US");
    expect(regionFromLanguages(["en-ZW", "pt"])).toBe("US");
    expect(regionFromLanguages([])).toBe("US");
  });
});

describe("loadRegion", () => {
  it("prefers the saved choice over the system language", () => {
    vi.stubGlobal("localStorage", storage());
    vi.stubGlobal("navigator", { languages: ["pt-BR"] });
    expect(loadRegion()).toBe("BR");
    saveRegion("PT");
    expect(loadRegion()).toBe("PT");
  });

  it("ignores a stored value that is not a region we offer", () => {
    vi.stubGlobal("localStorage", storage({ "ytm-desktop:region": "br; DROP" }));
    vi.stubGlobal("navigator", { languages: ["ja-JP"] });
    expect(loadRegion()).toBe("JP");
  });
});

it("names the country in the interface language", () => {
  expect(regionName("BR", "pt")).toBe("Brasil");
  expect(regionName("DE", "en")).toBe("Germany");
});
