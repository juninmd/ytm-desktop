import { useEffect, useMemo, useState } from "react";
import { AudioLines, Play } from "lucide-react";
import { EmptyState } from "@juninmd/sonido";
import { Cover } from "./Cover";
import { Eq } from "./ui/Eq";
import { useListening } from "../hooks/useListening";
import { usePlayer } from "../hooks/usePlayer";
import { cn } from "../lib/cn";
import { heroStyle } from "../lib/cover";
import { useI18n, type MessageKey } from "../lib/i18n";
import { byDay, dayStart, formatListened, streak, summarise, type Summary, type TrackTotal } from "../lib/listening";
import { listeningStore } from "../lib/listeningStore";

const RANGES = [
  { days: 7, label: "listening.range7" },
  { days: 30, label: "listening.range30" },
] as const satisfies { days: number; label: MessageKey }[];

const PAGE = 30;
/** Cover sizes of the ranking: the more played, the larger. */
const PODIUM = ["size-[176px]", "size-[144px]", "size-[120px]", "size-[104px]", "size-[92px]"];
/** How many of the most played tracks the play button queues. */
const TOP_QUEUE = 50;

function partOfDay(hour: number): MessageKey {
  if (hour < 5) return "listening.peakLate";
  if (hour < 12) return "listening.peakMorning";
  if (hour < 18) return "listening.peakAfternoon";
  return "listening.peakEvening";
}

/**
 * "Your sound": how much was heard and what, from the log kept on this computer.
 * YouTube Music only shows this once a year.
 */
export function ListeningView() {
  const log = useListening();
  const { play, current, state } = usePlayer();
  const { t, locale } = useI18n();
  const [length, setLength] = useState<7 | 30>(7);
  const [shown, setShown] = useState(PAGE);
  const [confirming, setConfirming] = useState(false);

  // "Delete everything?" goes back to rest if it is left alone.
  useEffect(() => {
    if (!confirming) return;
    const timer = window.setTimeout(() => setConfirming(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirming]);

  // The player re-renders this page four times a second; the totals change with the log.
  const today = dayStart(Date.now());
  const summary = useMemo(() => summarise(log, length, Date.now()), [log, length, today]);
  const inARow = useMemo(() => streak(log, Date.now()), [log, today]);
  const groups = useMemo(() => byDay(log, shown), [log, shown]);

  if (log.length === 0) {
    return (
      <div className="px-6 py-6">
        <EmptyState
          icon={<AudioLines className="size-7" />}
          title={t("listening.title")}
          description={t("listening.empty")}
          titleAs="h1"
        />
      </div>
    );
  }

  const top = summary.tracks.slice(0, PODIUM.length);
  const topArtist = summary.artists[0];

  const dayName = (start: number) => {
    if (start === today) return t("listening.today");
    if (start === dayStart(today, 1)) return t("listening.yesterday");
    return new Date(start).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  };

  return (
    <div className="relative pb-10">
      <div
        className="fade-bottom pointer-events-none absolute inset-x-0 top-0 h-80"
        style={heroStyle(topArtist?.artist ?? "listening")}
      />
      <div className="relative px-6 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight">{t("listening.title")}</h1>
          <div className="flex gap-2">
            {RANGES.map(({ days, label }) => (
              <button
                key={days}
                type="button"
                onClick={() => setLength(days)}
                aria-pressed={length === days}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                  length === days ? "bg-fg text-canvas" : "bg-white/6 text-muted hover:bg-white/12 hover:text-fg",
                )}
              >
                {t(label)}
              </button>
            ))}
          </div>
        </div>

        {summary.plays === 0 ? (
          <p className="mt-10 text-sm text-muted">{t("listening.quietRange")}</p>
        ) : (
          <>
            <section className="mt-6 grid items-end gap-x-10 gap-y-6 lg:grid-cols-[auto_minmax(0,1fr)]">
              <div>
                <p className="text-7xl leading-none font-black tracking-tighter whitespace-nowrap">
                  {formatListened(summary.seconds)}
                </p>
                <p className="mt-3 text-sm text-fg/80">
                  {t(summary.plays === 1 ? "listening.total" : "listening.totals", { count: summary.plays })}
                  <Change summary={summary} length={length} />
                </p>
              </div>
              <DayBars days={summary.days} />
            </section>

            <dl className="mt-8 grid gap-x-10 gap-y-4 border-y border-white/10 py-4 sm:grid-cols-3">
              {topArtist && (
                <Fact label={t("listening.artist")} detail={formatListened(topArtist.seconds)}>
                  {topArtist.artist}
                </Fact>
              )}
              {summary.peakHour !== null && (
                <Fact label={t("listening.peak")} detail={t("listening.peakHour", { hour: summary.peakHour })}>
                  {t(partOfDay(summary.peakHour))}
                </Fact>
              )}
              {inARow > 0 && (
                <Fact label={t("listening.streak")} detail={t(inARow === 1 ? "listening.streakOne" : "listening.streakDetail")}>
                  {t(inARow === 1 ? "listening.day" : "listening.days", { count: inARow })}
                </Fact>
              )}
            </dl>

            <section className="mt-10">
              <div className="flex items-center gap-4">
                <h2 className="text-xl font-bold tracking-tight">{t("listening.top")}</h2>
                <button
                  type="button"
                  onClick={() => play(summary.tracks.slice(0, TOP_QUEUE).map((total) => total.track))}
                  className="flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-strong"
                >
                  <Play className="size-3.5 fill-current" />
                  {t("listening.playTop")}
                </button>
              </div>
              <ol className="no-scrollbar mt-5 flex items-end gap-5 overflow-x-auto pb-1">
                {top.map((total, index) => (
                  <RankedTrack
                    key={total.track.id}
                    total={total}
                    rank={index + 1}
                    size={PODIUM[index]}
                    onPlay={() => play(top.map((item) => item.track), index)}
                  />
                ))}
              </ol>
            </section>
          </>
        )}

        <section className="mt-12">
          <h2 className="text-xl font-bold tracking-tight">{t("listening.history")}</h2>
          {groups.map((group) => (
            <div key={group.start} className="mt-5">
              <h3 className="px-3 pb-1 text-xs font-semibold text-muted first-letter:uppercase">{dayName(group.start)}</h3>
              {group.listens.map((listen, index) => {
                const playing = current?.id === listen.track.id && state.isPlaying;
                return (
                  <button
                    key={listen.at}
                    type="button"
                    onClick={() => play(group.listens.map((item) => item.track), index)}
                    aria-label={t("track.play", { title: listen.track.title })}
                    className="group flex w-full items-center gap-3 rounded-md px-3 py-1.5 text-left transition-colors hover:bg-white/6"
                  >
                    <span className="relative shrink-0">
                      <Cover
                        seed={listen.track.albumId || listen.track.album}
                        title={listen.track.album}
                        src={listen.track.thumbnail}
                        className="size-10"
                      />
                      <span
                        className={cn(
                          "absolute inset-0 grid place-items-center rounded-md bg-black/60 text-white transition-opacity",
                          playing ? "opacity-100" : "opacity-0 group-hover:opacity-100",
                        )}
                      >
                        {playing ? <Eq /> : <Play className="size-4 fill-current" />}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate text-sm font-medium", playing && "text-accent")}>
                        {listen.track.title}
                      </span>
                      <span className="block truncate text-xs text-muted">{listen.track.artist}</span>
                    </span>
                    <time dateTime={new Date(listen.at).toISOString()} className="text-xs text-muted tabular-nums">
                      {new Date(listen.at).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}
                    </time>
                  </button>
                );
              })}
            </div>
          ))}

          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 px-3 text-xs text-muted">
            {log.length > shown && (
              <button
                type="button"
                onClick={() => setShown((count) => count + PAGE)}
                className="rounded-full bg-white/6 px-3.5 py-1.5 font-medium text-fg transition-colors hover:bg-white/12"
              >
                {t("listening.more")}
              </button>
            )}
            <p>{t("listening.local")}</p>
            <button
              type="button"
              onClick={() => {
                if (!confirming) return setConfirming(true);
                setConfirming(false);
                listeningStore.clear();
              }}
              className={cn("underline underline-offset-2 hover:text-fg", confirming && "font-semibold text-accent")}
            >
              {t(confirming ? "listening.clearConfirm" : "listening.clear")}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

/** How this window compares with the one just before it. */
function Change({ summary, length }: { summary: Summary; length: number }) {
  const { t } = useI18n();
  if (summary.previousSeconds === null) return null;
  const change = summary.seconds - summary.previousSeconds;
  if (Math.abs(change) < 60) return null;
  return (
    <span className="text-muted">
      {" · "}
      {t(change > 0 ? "listening.moreThan" : "listening.lessThan", {
        time: formatListened(Math.abs(change)),
        count: length,
      })}
    </span>
  );
}

function Fact({ label, detail, children }: { label: string; detail: string; children: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 truncate text-lg font-bold tracking-tight">{children}</dd>
      <dd className="truncate text-xs text-muted">{detail}</dd>
    </div>
  );
}

/** Minutes per day: one column each, today in the accent. */
function DayBars({ days }: { days: Summary["days"] }) {
  const { t, locale } = useI18n();
  const max = Math.max(...days.map((day) => day.seconds));
  const best = days.findIndex((day) => day.seconds === max);
  const week = days.length <= 7;

  return (
    <figure className="min-w-0">
      <figcaption className="sr-only">{t("listening.chart")}</figcaption>
      <ul className="flex h-36 items-end border-b border-white/15">
        {days.map((day, index) => {
          const date = new Date(day.start);
          const name = date.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
          const time = formatListened(day.seconds);
          return (
            <li key={day.start} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
              <span className="sr-only">{`${name}: ${time}`}</span>
              <span
                aria-hidden="true"
                className={cn(
                  "w-[70%] max-w-6 rounded-t-[4px] transition-colors",
                  index === days.length - 1 ? "bg-accent" : "bg-white/35 group-hover:bg-white/60",
                )}
                // Leaves room above the tallest column for its label.
                style={{ height: day.seconds > 0 ? `max(3px, ${(day.seconds / max) * 82}%)` : 0 }}
              />
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute z-10 rounded-md px-1.5 py-0.5 text-[11px] whitespace-nowrap transition-opacity group-hover:bg-raised group-hover:text-fg group-hover:opacity-100",
                  index === best ? "text-fg/80" : "opacity-0",
                  // The date makes the label wide: at the ends it opens inwards.
                  !week && index < 4 && "group-hover:left-0",
                  !week && index >= days.length - 4 && "group-hover:right-0",
                )}
                style={{ bottom: `calc(${(day.seconds / max) * 82}% + 4px)` }}
              >
                {!week && <span className="hidden group-hover:inline">{`${name} · `}</span>}
                {time}
              </span>
            </li>
          );
        })}
      </ul>
      <div aria-hidden="true" className="mt-1.5 flex text-[11px] text-muted">
        {days.map((day, index) => {
          const date = new Date(day.start);
          const label = week
            ? date.toLocaleDateString(locale, { weekday: "short" }).replace(".", "")
            : (days.length - 1 - index) % 7 === 0
              ? date.toLocaleDateString(locale, { day: "numeric", month: "numeric" })
              : "";
          return (
            <span
              key={day.start}
              className={cn(
                "flex min-w-0 flex-1 whitespace-nowrap",
                !week && index === days.length - 1 ? "justify-end" : "justify-center",
              )}
            >
              {label}
            </span>
          );
        })}
      </div>
    </figure>
  );
}

function RankedTrack({
  total,
  rank,
  size,
  onPlay,
}: {
  total: TrackTotal;
  rank: number;
  size: string;
  onPlay: () => void;
}) {
  const { t } = useI18n();
  const { track, plays } = total;
  return (
    <li className="shrink-0">
      <button
        type="button"
        onClick={onPlay}
        aria-label={t("track.play", { title: track.title })}
        className="group block text-left"
      >
        <span className={cn("relative block", size)}>
          <Cover seed={track.albumId || track.album} title={track.album} src={track.thumbnail} quiet className="size-full rounded-lg" />
          <span className="absolute inset-0 rounded-lg bg-linear-to-t from-black/75 to-transparent to-60%" />
          <span
            aria-hidden="true"
            className="absolute bottom-0 left-2.5 text-6xl leading-none font-black tracking-tighter text-white"
          >
            {rank}
          </span>
          <span className="absolute right-2 bottom-2 grid size-9 place-items-center rounded-full bg-accent text-white opacity-0 shadow-[0_8px_20px_rgb(0_0_0/0.55)] transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            <Play className="size-4 fill-current" />
          </span>
        </span>
        <span className="mt-2.5 block w-0 min-w-full truncate text-sm font-medium">{track.title}</span>
        <span className="block w-0 min-w-full truncate text-xs text-muted">{track.artist}</span>
        <span className="block text-xs text-muted">{t(plays === 1 ? "listening.play" : "listening.plays", { count: plays })}</span>
      </button>
    </li>
  );
}
