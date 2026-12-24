/**
 * The catalogue region: YouTube Music serves a different market per country
 * (which tracks are available, the charts, what Home suggests).
 */

/** Markets offered in the UI, as ISO 3166-1 alpha-2 codes. */
export const REGIONS = ["BR", "PT", "US", "AR", "MX", "ES", "GB", "FR", "DE", "IT", "JP", "KR"] as const;
export type Region = (typeof REGIONS)[number];

const STORAGE_KEY = "ytm-desktop:region";
const FALLBACK: Region = "US";

const isRegion = (value: unknown): value is Region => REGIONS.some((region) => region === value);

/** The country in the system's languages (`pt-BR` -> `BR`), when it is one we offer. */
export function regionFromLanguages(languages: readonly string[]): Region {
  for (const language of languages) {
    const country = /[-_]([A-Za-z]{2})\b/.exec(language)?.[1].toUpperCase();
    if (isRegion(country)) return country;
  }
  return FALLBACK;
}

/** The region the user chose, or the one the system suggests. */
export function loadRegion(): Region {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isRegion(stored)) return stored;
  } catch {
    // Private mode: the system's region still applies.
  }
  return regionFromLanguages(navigator.languages ?? [navigator.language]);
}

export function saveRegion(region: Region): void {
  try {
    localStorage.setItem(STORAGE_KEY, region);
  } catch {
    // Remembering the choice is a nicety, never a failure.
  }
}

/** The country's name in the interface language. */
export function regionName(region: Region, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(region) ?? region;
  } catch {
    return region;
  }
}
