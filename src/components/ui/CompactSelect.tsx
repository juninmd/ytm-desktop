import type { ReactNode } from "react";

/** A small native select with an icon in place of its visible label. */
export function CompactSelect({
  id,
  icon,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  icon: ReactNode;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative min-w-0" title={label}>
      <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1.5 -translate-y-1/2 text-subtle">
        {icon}
      </span>
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full truncate rounded-md border border-line bg-canvas py-1.5 pr-0 pl-5.5 text-xs text-fg outline-none focus-visible:border-line-strong"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
