/**
 * Collapsible card of an element of a list (a button of the ribbon, an option of a dropdown): folded,
 * it is a row with its text and what it does; unfolded, it shows all its settings. The row keeps the
 * controls to reorder and remove it.
 */
import type { ReactNode } from "react";
import {
  CollapsibleItem,
  IconButton,
} from "@majornutcracker/design-system-react";
import { IconArrowDown, IconArrowUp, IconX } from "@tabler/icons-react";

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
    <CollapsibleItem
      title={title || "Sin texto"}
      summary={summary}
      error={withError && "Hay algo por corregir"}
      open={open}
      onOpenChange={toggle}
      actions={
        <>
          <IconButton
            size="sm"
            label={`Subir ${name}`}
            disabled={!moveUp}
            onClick={moveUp}
          >
            <IconArrowUp />
          </IconButton>
          <IconButton
            size="sm"
            label={`Bajar ${name}`}
            disabled={!moveDown}
            onClick={moveDown}
          >
            <IconArrowDown />
          </IconButton>
          {remove !== undefined && (
            <IconButton
              size="sm"
              label={`Quitar ${name}`}
              disabled={!remove}
              onClick={remove ?? undefined}
            >
              <IconX />
            </IconButton>
          )}
        </>
      }
    >
      {children}
    </CollapsibleItem>
  );
}
