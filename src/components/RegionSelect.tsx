import { Globe } from "lucide-react";
import { useCatalog } from "../hooks/useCatalog";
import { useI18n } from "../lib/i18n";
import { REGIONS, regionName, type Region } from "../lib/region";
import { CompactSelect } from "./ui/CompactSelect";

/** Picks the market the catalogue comes from. */
export function RegionSelect() {
  const { region, setRegion } = useCatalog();
  const { t, locale } = useI18n();
  return (
    <CompactSelect
      id="region"
      icon={<Globe className="size-3.5" />}
      label={t("app.region")}
      value={region}
      options={REGIONS.map((code) => ({ value: code, label: regionName(code, locale) }))}
      onChange={(next) => setRegion(next as Region)}
    />
  );
}
