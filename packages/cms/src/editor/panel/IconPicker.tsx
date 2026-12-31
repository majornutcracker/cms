/**
 * Icon picker: a button with the icon and its name that opens a panel with search and groups. Icons
 * show in a single color, as they end up in the circle.
 */
import { useId, useState } from "react";
import {
  OptionTile,
  OptionTileGroup,
  OptionTileSection,
  Popover,
  TextField,
} from "@majornutcracker/design-system-react";
import { IconChevronDown, IconSearch } from "@tabler/icons-react";
import { cn } from "../cn.ts";
import { config } from "../config.ts";

const ICONS = () => config().icons.files;
const ICON_CATALOG = () => config().icons.catalog;
const fromCatalog = (key: string) => config().icons.fromSite(key);

/** The icon's drawing as a mask, in the text color. (`key` would not do as a prop: React keeps it.) */
function Glyph({ icon, className }: { icon: string; className?: string }) {
  const url = ICONS()[icon];
  if (!url) return <span className={className} />;
  return (
    <span
      aria-hidden
      className={cn("inline-block bg-current", className)}
      style={{
        mask: `url("${url}") center / contain no-repeat`,
        WebkitMask: `url("${url}") center / contain no-repeat`,
      }}
    />
  );
}

const withoutAccents = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

export function IconPicker({
  value,
  change,
  label,
}: {
  value: string;
  change: (v: string) => void;
  label: string;
}) {
  const [query, setQuery] = useState("");
  const id = useId();

  // A site icon with the same drawing as a catalog one shows with its name
  const chosen = fromCatalog(value);
  const current = ICON_CATALOG().find((i) => i.key === chosen);
  const q = withoutAccents(query.trim());
  const list = ICON_CATALOG().filter(
    (i) => !q || withoutAccents(`${i.name} ${i.group}`).includes(q),
  );
  const groups = [...new Set(list.map((i) => i.group))];

  return (
    <div>
      <span id={id} className="mb-2 block text-sm font-medium">
        {label}
      </span>
      <Popover
        label={label}
        width="trigger"
        className="block"
        onOpenChange={() => setQuery("")}
        trigger={
          <button
            type="button"
            aria-labelledby={`${id} ${id}-value`}
            className="flex h-8 w-full items-center gap-2 rounded-md border border-panel-control bg-panel-bg px-3 text-sm hover:border-panel-ink"
          >
            <Glyph icon={value} className="size-5" />
            <span id={`${id}-value`} className="flex-1 truncate text-left">
              {current?.name ?? value}
            </span>
            <IconChevronDown aria-hidden className="size-4" />
          </button>
        }
      >
        {({ close }) => (
          <>
            <TextField
              size="sm"
              type="search"
              startIcon={<IconSearch />}
              label="Buscar ícono"
              value={query}
              onChange={(ev) => setQuery(ev.target.value)}
              onClear={() => setQuery("")}
            />
            {/* The arrows choose while they move: only a click or Enter chooses and closes */}
            <div
              className="mt-3"
              onClick={(ev) => {
                const tile = (ev.target as Element).closest("label");
                if (tile && ev.detail > 0) setTimeout(close);
              }}
              onKeyDown={(ev) => {
                if (ev.key === "Enter") close();
              }}
            >
              <OptionTileGroup
                label="Íconos"
                hideLabel
                columns={3}
                value={chosen}
                onValueChange={change}
              >
                {groups.map((g) => (
                  <OptionTileSection key={g} label={g}>
                    {list
                      .filter((i) => i.group === g)
                      .map((i) => (
                        <OptionTile
                          key={i.key}
                          value={i.key}
                          label={i.name}
                          icon={<Glyph icon={i.key} className="size-5" />}
                        />
                      ))}
                  </OptionTileSection>
                ))}
              </OptionTileGroup>
              {!list.length && (
                <p className="text-sm text-panel-gray">
                  No hay íconos con ese nombre.
                </p>
              )}
            </div>
          </>
        )}
      </Popover>
    </div>
  );
}
