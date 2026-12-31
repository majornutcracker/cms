/**
 * Choose a photo from the site's catalog (no files are uploaded). Only those that fit that section
 * type are offered (`photos.fits` of the configuration: a cover needs its framing, for example).
 */
import {
  OptionTile,
  OptionTileGroup,
} from "@majornutcracker/design-system-react";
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
  const { keys, fits, src } = config().photos;
  const options = keys.filter((c) => c === value || fits(type, c));
  return (
    <OptionTileGroup
      label={label}
      columns={3}
      value={value}
      onValueChange={change}
    >
      {options.map((c) => (
        <OptionTile
          key={c}
          value={c}
          label={c.replace(/-/g, " ")}
          hideLabel
          image={src(c)}
        />
      ))}
    </OptionTileGroup>
  );
}
