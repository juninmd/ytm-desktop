import { useCatalog } from "../hooks/useCatalog";
import { CollectionCard } from "./CollectionCard";
import { usePlayCollection } from "../hooks/usePlayCollection";
import { heroStyle } from "../lib/cover";
import { Cover } from "./Cover";
import { Play, TriangleAlert } from "lucide-react";
import { Button, EmptyState, Skeleton } from "@juninmd/sonido";
import { useI18n, type MessageKey } from "../lib/i18n";
import { useListening } from "../hooks/useListening";
import { usePlayer } from "../hooks/usePlayer";
import { recentTracks } from "../lib/listening";
import type { Collection } from "../types";

function greetingKey(hour: number): MessageKey {
  if (hour < 12) return "home.morning";
  if (hour < 18) return "home.afternoon";
  return "home.evening";
}

export function HomeView({ onOpen }: { onOpen: (collection: Collection) => void }) {
  const playCollection = usePlayCollection();
  const { quickPicks, shelves, getCollection, status, error, refresh } = useCatalog();
  const { t } = useI18n();

  if (status === "loading") {
    return (
      <div className="px-6 pt-6">
        <Skeleton rows={6} media label={t("home.loading")} />
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="px-6 py-12">
        <EmptyState
          icon={<TriangleAlert className="size-7" />}
          title={t("home.error")}
          description={error}
          action={
            <Button variant="secondary" onClick={() => void refresh()}>
              {t("common.retry")}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="relative pb-8">
      {quickPicks[0] && (
        <div
          className="fade-bottom pointer-events-none absolute inset-x-0 top-0 h-72"
          style={heroStyle(quickPicks[0])}
        />
      )}
      <div className="relative px-6 pt-2">
        <h1 className="text-2xl font-bold tracking-tight">{t(greetingKey(new Date().getHours()))}</h1>

        <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {quickPicks.slice(0, 6).map((id) => {
            const collection = getCollection(id);
            if (!collection) return null;
            return (
              <button
                key={id}
                type="button"
                onClick={() => void playCollection(collection)}
                className="group flex items-center gap-4 overflow-hidden rounded-md bg-white/6 pr-4 text-left transition-colors hover:bg-white/12"
              >
                <Cover
                  seed={id}
                  title={collection.title}
                  src={collection.thumbnail}
                  className="size-[68px]"
                />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {collection.title}
                </span>
                <span className="bg-accent grid size-10 shrink-0 place-items-center rounded-full text-white opacity-0 shadow-[0_8px_20px_rgb(0_0_0/0.55)] transition group-hover:opacity-100">
                  <Play className="size-4 fill-current" />
                </span>
              </button>
            );
          })}
        </div>

        <RecentTracks />

        {shelves.map((shelf) => (
          <section key={shelf.title} className="mt-10">
            <div className="flex items-end justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight">{shelf.title}</h2>
                {shelf.subtitle && <p className="text-xs text-muted">{shelf.subtitle}</p>}
              </div>
            </div>

            <div className="no-scrollbar -mx-2 mt-3 flex gap-1 overflow-x-auto px-2 pb-1">
              {shelf.ids.map((id) => {
                const collection = getCollection(id);
                if (!collection) return null;
                return (
                  <CollectionCard
                    key={`${shelf.title}-${id}`}
                    collection={collection}
                    onOpen={onOpen}
                    className="w-[172px] shrink-0"
                  />
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

const RECENT = 10;

/** The last tracks heard here, one click away. Absent until there are any. */
function RecentTracks() {
  const recent = recentTracks(useListening(), RECENT);
  const { play } = usePlayer();
  const { t } = useI18n();
  if (recent.length === 0) return null;

  return (
    <section className="mt-10">
      <h2 className="text-xl font-bold tracking-tight">{t("home.recent")}</h2>
      <div className="no-scrollbar -mx-2 mt-3 flex gap-1 overflow-x-auto px-2 pb-1">
        {recent.map((track, index) => (
          <button
            key={track.id}
            type="button"
            onClick={() => play(recent, index)}
            aria-label={t("track.play", { title: track.title })}
            className="group w-[132px] shrink-0 rounded-lg p-2.5 text-left transition-colors hover:bg-white/6"
          >
            <span className="relative block">
              <Cover
                seed={track.albumId || track.album}
                title={track.album}
                src={track.thumbnail}
                className="aspect-square w-full rounded-lg"
              />
              <span className="absolute right-1.5 bottom-1.5 grid size-8 place-items-center rounded-full bg-accent text-white opacity-0 shadow-[0_8px_20px_rgb(0_0_0/0.55)] transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <Play className="size-3.5 fill-current" />
              </span>
            </span>
            <span className="mt-2 block truncate text-sm font-medium">{track.title}</span>
            <span className="block truncate text-xs text-muted">{track.artist}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
