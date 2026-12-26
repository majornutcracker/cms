/**
 * Icon picker: a button with the icon and its name that opens a panel with search and groups. Icons
 * show in a single color, as they end up in the circle.
 */
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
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
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (ev: MouseEvent) => {
      if (!box.current?.contains(ev.target as Node)) setOpen(false);
    };
    const esc = (ev: KeyboardEvent) => ev.key === "Escape" && setOpen(false);
    addEventListener("mousedown", outside);
    addEventListener("keydown", esc);
    return () => {
      removeEventListener("mousedown", outside);
      removeEventListener("keydown", esc);
    };
  }, [open]);

  // A site icon with the same drawing as a catalog one shows with its name
  const chosen = fromCatalog(value);
  const current = ICON_CATALOG().find((i) => i.key === chosen);
  const q = withoutAccents(query.trim());
  const list = ICON_CATALOG().filter(
    (i) => !q || withoutAccents(`${i.name} ${i.group}`).includes(q),
  );
  const groups = [...new Set(list.map((i) => i.group))];

  return (
    <div ref={box} className="relative">
      <span id={id} className="mb-1 block text-sm font-medium">
        {label}
      </span>
      <button
        type="button"
        aria-labelledby={id}
        aria-expanded={open}
        onClick={() => setOpen((a) => !a)}
        className="flex h-9 w-full items-center gap-2 rounded-md border border-panel-line bg-white px-2 text-sm"
      >
        <Glyph icon={value} className="size-5 text-panel-ink" />
        <span className="flex-1 truncate text-left">
          {current?.name ?? value}
        </span>
        <ChevronDown aria-hidden className="size-4" />
      </button>
      {open && (
        <div className="absolute inset-x-0 top-full z-50 mt-1 rounded-lg border border-panel-line bg-white p-2 shadow-[0_8px_24px_rgb(28_36_48/0.16)]">
          <input
            type="search"
            autoFocus
            placeholder="Buscar ícono"
            aria-label="Buscar ícono"
            value={query}
            onChange={(ev) => setQuery(ev.target.value)}
            className="h-8 w-full rounded-md border border-panel-line px-2 text-sm"
          />
          <div className="mt-2 max-h-64 overflow-y-auto">
            {groups.map((g) => (
              <div key={g} role="group" aria-label={g} className="mb-2">
                <p className="px-1 text-xs text-panel-gray">{g}</p>
                <div className="mt-1 grid grid-cols-4 gap-1">
                  {list
                    .filter((i) => i.group === g)
                    .map((i) => (
                      <button
                        key={i.key}
                        type="button"
                        aria-pressed={chosen === i.key}
                        onClick={() => {
                          change(i.key);
                          setOpen(false);
                        }}
                        className={cn(
                          "flex flex-col items-center gap-1 rounded-md p-1.5 text-[11px] leading-tight",
                          chosen === i.key
                            ? "bg-panel-highlight"
                            : "hover:bg-panel-sheet",
                        )}
                      >
                        <Glyph icon={i.key} className="size-5" />
                        {i.name}
                      </button>
                    ))}
                </div>
              </div>
            ))}
            {!list.length && (
              <p className="p-2 text-sm text-panel-gray">
                No hay íconos con ese nombre.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
