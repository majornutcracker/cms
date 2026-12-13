/**
 * Collapsible card of an element of a list (a button of the ribbon, an option of a dropdown): folded,
 * it is a row with its text and what it does; unfolded, it shows all its settings. The row keeps the
 * controls to reorder and remove it.
 */
import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronRight, X } from "lucide-react";
import { cn } from "../cn.ts";

const buttonIcon =
  "grid size-7 shrink-0 place-items-center rounded hover:bg-panel-sheet disabled:opacity-30 disabled:hover:bg-transparent";

export function CollapsibleCard({
  title,
  summary,
  open,
  toggle,
  withError,
  name,
  moveUp,
  moveDown,
  remove,
  children,
}: {
  title: string;
  /** What it does, in one line («Lleva a Conócenos») */
  summary: string;
  open: boolean;
  toggle: () => void;
  withError?: boolean;
  /** «botón 2», for the accessible names of the controls */
  name: string;
  moveUp?: () => void;
  moveDown?: () => void;
  /** Without the prop, there is no remove button; with null, the button is there but disabled (it is the minimum) */
  remove?: (() => void) | null;
  children: ReactNode;
}) {
  return (
    <li
      className={cn(
        "rounded-md border bg-white",
        open ? "border-panel-ink" : "border-panel-line",
        withError && !open && "border-panel-error",
      )}
    >
      <div className="flex items-center gap-1 py-1 pr-1 pl-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={toggle}
          className="flex min-w-0 flex-1 items-center gap-2 rounded py-1 text-left"
        >
          <ChevronRight
            aria-hidden
            className={cn(
              "size-4 shrink-0 text-panel-gray transition-transform",
              open && "rotate-90",
            )}
          />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">
              {title || "Sin texto"}
            </span>
            <span
              className={cn(
                "block truncate text-xs",
                withError ? "text-panel-error" : "text-panel-gray",
              )}
            >
              {withError ? "Hay algo por corregir" : summary}
            </span>
          </span>
        </button>
        <button
          type="button"
          aria-label={`Subir ${name}`}
          disabled={!moveUp}
          onClick={moveUp}
          className={buttonIcon}
        >
          <ArrowUp aria-hidden className="size-4" />
        </button>
        <button
          type="button"
          aria-label={`Bajar ${name}`}
          disabled={!moveDown}
          onClick={moveDown}
          className={buttonIcon}
        >
          <ArrowDown aria-hidden className="size-4" />
        </button>
        {remove !== undefined && (
          <button
            type="button"
            aria-label={`Quitar ${name}`}
            disabled={!remove}
            onClick={remove ?? undefined}
            className={buttonIcon}
          >
            <X aria-hidden className="size-4" />
          </button>
        )}
      </div>
      {open && (
        <div className="flex flex-col gap-3 border-t border-panel-line p-2">
          {children}
        </div>
      )}
    </li>
  );
}
