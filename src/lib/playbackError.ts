import type { MessageKey } from "./i18n";

/** Consecutive tracks that may fail before the player stops instead of skipping again. */
export const MAX_FAILED_IN_A_ROW = 3;

/** What to say about a failure: a known cause in the user's language, or the raw detail. */
export type PlaybackCause = { key: MessageKey } | { text: string };

const KNOWN: { pattern: RegExp; key: MessageKey }[] = [
  // Order matters: "Unable to download webpage: HTTP Error 403" is a refusal, not a missing network,
  // and the rate limit also says "Video unavailable".
  { pattern: /not a bot|rate-limited|try again later|HTTP Error \d{3}/i, key: "player.causeRefused" },
  { pattern: /confirm your age|age[- ]restricted/i, key: "player.causeAge" },
  { pattern: /in your country|geo[- ]?restrict/i, key: "player.causeRegion" },
  { pattern: /private video|members[- ]only|join this channel/i, key: "player.causePrivate" },
  { pattern: /video (?:is )?(?:unavailable|not available)|has been removed|no longer available/i, key: "player.causeUnavailable" },
  { pattern: /requested format is not available/i, key: "player.causeOutdated" },
  { pattern: /timed? ?out|tempo limite|getaddrinfo|name or service|failed to resolve|network is unreachable|connection (?:refused|reset|aborted)|urlopen error|unable to download/i, key: "player.causeNetwork" },
];

const MAX_DETAIL = 120;

/** Turns a backend error (usually the last line yt-dlp printed) into something readable. */
export function playbackCause(cause: unknown): PlaybackCause {
  const raw = (cause instanceof Error ? cause.message : typeof cause === "string" ? cause : "").trim();
  const known = KNOWN.find(({ pattern }) => pattern.test(raw));
  if (known) return { key: known.key };
  // "…: ERROR: [youtube] dQw4w9WgXcQ: Reason" -> "Reason"
  const detail = raw.replace(/^.*?ERROR:\s*(?:\[[^\]]+\]\s*)?(?:[\w-]{11}:\s*)?/, "").trim().replace(/[.\s]+$/, "");
  if (!detail) return { key: "player.causeUnknown" };
  return { text: detail.length > MAX_DETAIL ? `${detail.slice(0, MAX_DETAIL - 1)}…` : detail };
}
