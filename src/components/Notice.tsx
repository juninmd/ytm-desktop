import { CircleCheck, TriangleAlert } from "lucide-react";
import { cn } from "../lib/cn";
import { useI18n } from "../lib/i18n";

/** The player's short-lived message. Above everything, the lyrics cinema included. */
export function Notice({
  notice,
  tone,
  onDismiss,
  className,
}: {
  notice: string | null;
  tone: "info" | "warn";
  onDismiss: () => void;
  className: string;
}) {
  const { t } = useI18n();
  if (!notice) return null;
  const Icon = tone === "info" ? CircleCheck : TriangleAlert;
  return (
    <div className={cn("pointer-events-none fixed inset-x-0 z-[70] flex justify-center px-4", className)}>
      <div className="pointer-events-auto flex items-center gap-3 rounded-[18px] border border-line bg-raised px-4 py-2 text-xs text-fg shadow-[0_10px_30px_rgb(0_0_0/0.5)]">
        <Icon className="size-3.5 shrink-0 text-accent" />
        <span role={tone === "warn" ? "alert" : "status"}>{notice}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t("app.dismiss")}
          className="text-subtle transition-colors hover:text-fg"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
