/**
 * Choose a photo from the site's catalog (no files are uploaded). Only those that fit that section
 * type are offered (`photos.fits` of the configuration: a cover needs its framing, for example).
 */
import { useId } from "react";
import { cn } from "../cn.ts";
import { config } from "../config.ts";

export function PhotoPicker({
  label,
  value,
  type,
  change,
}: {
  label: string;
  value: string;
  /** Type of the section */
  type: string;
  change: (key: string) => void;
}) {
  const id = useId();
  const { keys, fits, src } = config().photos;
  const options = keys.filter((c) => c === value || fits(type, c));
  return (
    <div role="radiogroup" aria-labelledby={id}>
      <p id={id} className="mb-1 text-sm font-medium">
        {label}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {options.map((c) => (
          <label
            key={c}
            className={cn(
              "relative cursor-pointer overflow-hidden rounded-md border-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-panel-highlight",
              c === value
                ? "border-panel-ink"
                : "border-transparent hover:border-panel-line",
            )}
            title={c}
          >
            <input
              type="radio"
              name={id}
              className="sr-only"
              checked={c === value}
              onChange={() => change(c)}
            />
            <img
              src={src(c)}
              alt={c.replace(/-/g, " ")}
              className="aspect-square w-full object-cover"
            />
          </label>
        ))}
      </div>
    </div>
  );
}
