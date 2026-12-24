// Playback against real audio: the desktop path e2e.mjs cannot reach, because its
// stub has no resolver. Here the stubbed backend answers with urls that serve
// generated WAV files, so a real <audio> element plays, seeks and fails, and the
// checks compare what the bar shows with what the element is doing.
//
// Runs as part of `npm run e2e`.

const TRACKS = ["Primeira", "Segunda", "Terceira"].map((title, index) => ({
  id: `playback-0${index + 1}`,
  title,
  artist: "Artista Real",
  album: "Álbum Real",
  albumId: "",
  duration: 120,
  year: 2024,
  plays: "",
}));
const [FIRST, SECOND] = TRACKS;

/** A quiet 8-bit mono tone, small enough to serve whole. */
function wav(seconds, rate = 4000) {
  const samples = seconds * rate;
  const file = Buffer.alloc(44 + samples);
  file.write("RIFF", 0);
  file.writeUInt32LE(36 + samples, 4);
  file.write("WAVEfmt ", 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(rate, 24);
  file.writeUInt32LE(rate, 28);
  file.writeUInt16LE(1, 32);
  file.writeUInt16LE(8, 34);
  file.write("data", 36);
  file.writeUInt32LE(samples, 40);
  for (let i = 0; i < samples; i += 1) file[44 + i] = 128 + 20 * Math.sin((2 * Math.PI * 220 * i) / rate);
  return file;
}
const AUDIO = wav(FIRST.duration);

/**
 * Opens the workspace on a fresh profile.
 *   delay    ms the resolver takes
 *   fail     { trackId: message } the resolver rejects
 *   refused  track ids whose first url answers 403, as an expired one does
 *   session  what the previous run left in localStorage
 */
async function open(browser, base, { delay = 0, fail = {}, refused = [], preferences } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  await context.route("https://audio.stub/**", (route) => {
    const url = new URL(route.request().url());
    const id = url.pathname.slice(1);
    if (refused.includes(id) && url.searchParams.get("fresh") === "0") return route.fulfill({ status: 403 });
    const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? "");
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Number(range[2]) : AUDIO.length - 1;
    return route.fulfill({
      status: range ? 206 : 200,
      headers: {
        "content-type": "audio/wav",
        "accept-ranges": "bytes",
        "content-range": `bytes ${start}-${end}/${AUDIO.length}`,
      },
      body: AUDIO.subarray(start, end + 1),
    });
  });

  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.addInitScript(
    ({ tracks, delay, fail, preferences }) => {
      if (preferences) localStorage.setItem("ytm-desktop:preferences", JSON.stringify(preferences));
      const elements = [];
      const NativeAudio = window.Audio;
      window.Audio = function Audio(...args) {
        const element = new NativeAudio(...args);
        elements.push(element);
        return element;
      };
      window.__sound = () => {
        const element = elements.find((item) => item.src && !item.paused && !item.ended && item.volume > 0);
        return element ? { id: new URL(element.src).pathname.slice(1), at: element.currentTime } : null;
      };
      const calls = (window.__calls = []);
      const forgotten = new Set();
      window.__TAURI_INTERNALS__ = {
        metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main", windowLabel: "main" } },
        transformCallback: () => 0,
        unregisterCallback: () => {},
        convertFileSrc: (path) => path,
        invoke: async (cmd, args) => {
          calls.push(cmd);
          switch (cmd) {
            case "music_home":
              return {
                quickPicks: ["al"],
                shelves: [],
                collections: [
                  { id: "al", kind: "album", format: "album", title: "Álbum Real", subtitle: "", trackIds: tracks.map((track) => track.id) },
                ],
              };
            case "music_library":
              return { available: true, collections: [], tracks };
            case "music_resolver_status":
              return { available: true, binary: "yt-dlp", detail: null };
            case "music_stream":
            case "music_remote_stream":
              await new Promise((resolve) => setTimeout(resolve, delay));
              if (fail[args.trackId]) throw fail[args.trackId];
              return {
                url: `https://audio.stub/${args.trackId}?fresh=${forgotten.has(args.trackId) ? 1 : 0}`,
                ext: "wav",
                expiresIn: 21600,
                trackId: args.trackId,
                local: false,
              };
            case "music_invalidate_stream":
              forgotten.add(args.trackId);
              return null;
            case "music_radio":
            case "music_downloads":
            case "cookie_browsers":
              return [];
            default:
              return null;
          }
        },
      };
    },
    { tracks: TRACKS, delay, fail, preferences },
  );
  await page.goto(base);
  await page.getByRole("button", { name: "Explorar em modo demonstração" }).click();
  await page.waitForSelector("text=Álbum Real");

  const sound = () => page.evaluate(() => window.__sound());
  return {
    page,
    errors,
    sound,
    playAlbum: () => page.getByRole("button", { name: "Álbum Real" }).first().click(),
    /** Waits until `id` is audible (past `after` seconds); resolves false on timeout. */
    hears: (id, after = 0) =>
      page
        .waitForFunction(
          ([wanted, from]) => {
            const now = window.__sound();
            return now?.id === wanted && now.at > from;
          },
          [id, after],
          { timeout: 6000 },
        )
        .then(() => true, () => false),
    shown: () =>
      page
        .locator('footer input[type="range"]')
        .first()
        .evaluate((input) => Number(input.value)),
    close: () => context.close(),
  };
}

const preferences = (extra = {}) => ({ volume: 0.5, repeat: "off", liked: [], autoplay: false, rate: 1, crossfade: 0, ...extra });

export async function runPlayback(browser, base, check) {
  const scenario = async (options, run) => {
    const app = await open(browser, base, options);
    try {
      await run(app);
      if (app.errors.length > 0) check(`no page errors (${app.errors[0]})`, false);
    } finally {
      await app.close();
    }
  };

  await scenario({}, async ({ page, playAlbum, hears, sound, shown }) => {
    await playAlbum();
    check("a resolved track plays real audio", await hears(FIRST.id, 0.2));
    for (let i = 0; i < 6; i += 1) await page.keyboard.press("ArrowRight");
    await hears(FIRST.id, 25);
    await page.keyboard.press("p");
    await page.waitForTimeout(400);
    check("previous rewinds the sound, not only the bar", (await sound())?.at < 5 && (await shown()) < 5);
  });

  await scenario({ preferences: preferences({ repeat: "one" }) }, async ({ page, playAlbum, hears, sound }) => {
    await playAlbum();
    await hears(FIRST.id, 0.2);
    for (let i = 0; i < 6; i += 1) await page.keyboard.press("ArrowRight");
    await hears(FIRST.id, 25);
    await page.keyboard.press("n");
    await page.waitForTimeout(400);
    check("next under repeat one starts the track over", (await sound())?.at < 5);
  });

  const session = { queue: TRACKS, cursor: 1, position: 70, shuffle: false, savedAt: 1 };
  await scenario({ preferences: preferences({ session }) }, async ({ page, hears, shown }) => {
    await page.waitForSelector("text=áudio real");
    check("a restored session opens where it stopped", Math.abs((await shown()) - 70) < 1);
    await page.getByRole("button", { name: "Tocar", exact: true }).click();
    check("and plays from there", await hears(SECOND.id, 70));
  });

  await scenario({ delay: 1200 }, async ({ page, playAlbum, hears, shown }) => {
    await playAlbum();
    await page.waitForTimeout(800);
    check(
      "the bar waits while the audio is being fetched",
      (await shown()) === 0 && (await page.locator("text=carregando").count()) > 0,
    );
    check("and starts with the sound", await hears(FIRST.id, 0.1));
  });

  await scenario(
    { fail: { [FIRST.id]: `yt-dlp não conseguiu resolver a faixa: ERROR: [youtube] ${FIRST.id}: Video unavailable` } },
    async ({ page, playAlbum, hears }) => {
      await playAlbum();
      check("an unavailable track is skipped", await hears(SECOND.id));
      check("and the reason is shown", (await page.locator("text=não está mais disponível no YouTube Music").count()) === 1);
    },
  );

  const offline = Object.fromEntries(TRACKS.map((track) => [track.id, "ERROR: getaddrinfo failed"]));
  await scenario({ fail: offline }, async ({ page, playAlbum }) => {
    await playAlbum();
    await page.waitForSelector("text=3 faixas seguidas não tocaram");
    check(
      "with no network the player stops after three tracks",
      (await page.getByRole("button", { name: "Tocar", exact: true }).count()) === 1,
    );
    const tries = await page.evaluate(() => window.__calls.filter((cmd) => cmd === "music_stream").length);
    await page.getByRole("button", { name: "Tocar", exact: true }).click();
    await page.waitForSelector("text=não tocou: sem conexão");
    const after = await page.evaluate(() => window.__calls.filter((cmd) => cmd === "music_stream").length);
    check("pressing play tries the track again, once", after === tries + 1);
  });

  await scenario({ refused: [FIRST.id] }, async ({ page, playAlbum, hears }) => {
    await playAlbum();
    check("an expired url is replaced and the track plays", await hears(FIRST.id, 0.2));
    check(
      "the expired url is dropped from the cache",
      await page.evaluate(() => window.__calls.filter((cmd) => cmd === "music_invalidate_stream").length === 1),
    );
  });
}
