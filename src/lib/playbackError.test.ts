import { describe, expect, it } from "vitest";
import { playbackCause } from "./playbackError";

const PREFIX = "yt-dlp não conseguiu resolver a faixa: ERROR: [youtube] dQw4w9WgXcQ: ";

describe("playbackCause", () => {
  it.each([
    ["Video unavailable", "player.causeUnavailable"],
    ["This video is not available", "player.causeUnavailable"],
    ["The uploader has not made this video available in your country", "player.causeRegion"],
    ["Sign in to confirm you’re not a bot. Use --cookies-from-browser", "player.causeRefused"],
    ["Sign in to confirm your age", "player.causeAge"],
    ["Private video. Sign in if you've been granted access", "player.causePrivate"],
    ["Requested format is not available. Use --list-formats", "player.causeOutdated"],
    ["Unable to download webpage: HTTP Error 403: Forbidden", "player.causeRefused"],
    ["Unable to download API page: HTTP Error 400: Bad Request", "player.causeRefused"],
    [
      "Video unavailable. This content isn't available, try again later. The current session has been rate-limited by YouTube",
      "player.causeRefused",
    ],
    ["Unable to download API page: <urlopen error [Errno 11001] getaddrinfo failed>", "player.causeNetwork"],
  ])("recognises %s", (message, key) => {
    expect(playbackCause(PREFIX + message)).toEqual({ key });
  });

  it("keeps the reason of an unknown error, without the yt-dlp prefix", () => {
    expect(playbackCause(`${PREFIX}Something new`)).toEqual({ text: "Something new" });
    expect(playbackCause("yt-dlp não devolveu uma URL de áudio.")).toEqual({
      text: "yt-dlp não devolveu uma URL de áudio",
    });
    expect(playbackCause(new Error("Falha ao executar yt-dlp"))).toEqual({ text: "Falha ao executar yt-dlp" });
  });

  it("shortens a long detail and never returns an empty one", () => {
    const cause = playbackCause("x".repeat(400));
    expect("text" in cause && cause.text.length).toBe(120);
    expect(playbackCause(undefined)).toEqual({ key: "player.causeUnknown" });
  });
});
