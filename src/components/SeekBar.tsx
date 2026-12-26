import { usePlayer, usePlayhead } from "../hooks/usePlayer";
import { cn } from "../lib/cn";
import { formatTime } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { Slider } from "./ui/Slider";

/**
 * Elapsed time, seek rail and duration of the current track. It is its own
 * component because it is the part of a player that changes while music plays:
 * the bar around it stays put.
 */
export function SeekBar({ timeClassName }: { timeClassName: string }) {
  const { current, seek } = usePlayer();
  const position = usePlayhead();
  const { t } = useI18n();
  const elapsed = formatTime(position);
  const duration = formatTime(current?.duration ?? 0);
  const time = cn("text-subtle tabular-nums", timeClassName);

  return (
    <>
      <span className={cn(time, "text-right")}>{elapsed}</span>
      <Slider
        label={t("player.position")}
        valueText={`${elapsed} / ${duration}`}
        value={position}
        max={current && current.duration > 0 ? current.duration : 1}
        onChange={seek}
        disabled={!current}
      />
      <span className={time}>{duration}</span>
    </>
  );
}
