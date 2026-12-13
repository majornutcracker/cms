import type { ReactNode } from "react";
import { cn } from "../cn.ts";
import { Help } from "./Help.tsx";

/** Segmented control: one option among a few (alignment, columns, the promotion's arrows). */
export function Segments<T extends string>({
  label,
  value,
  options,
  change,
  help,
}: {
  label: string;
  value: T;
  options: { value: T; name: string; preview?: ReactNode }[];
  change: (v: T) => void;
  /** Explanation, in a tooltip next to the label */
  help?: string;
}) {
  return (
    <div role="group" aria-label={label}>
      <div className="mb-1 flex items-center gap-1 text-sm font-medium">
        <p>{label}</p>
        {help && <Help over={label} text={help} />}
      </div>
      <div className="flex gap-1 rounded-sm bg-panel-sheet p-0.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => change(o.value)}
            className={cn(
              "flex h-8 flex-1 items-center justify-center gap-2 rounded-[6px] text-sm",
              value === o.value
                ? "bg-white font-medium shadow-[0_1px_2px_rgb(28_36_48/0.12)]"
                : "text-panel-gray hover:text-panel-ink",
            )}
          >
            {o.preview}
            {o.name}
          </button>
        ))}
      </div>
    </div>
  );
}
