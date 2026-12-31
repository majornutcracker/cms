/**
 * A WhatsApp button's own message: the text that is sent, only for that button (instead of one of the
 * shared messages of «Información compartida»).
 */
import { TextArea } from "@majornutcracker/design-system-react";
import { MAX_CUSTOM_MESSAGE } from "../../schema/custom-message.ts";
import { config } from "../config.ts";

export function CustomMessage({
  value,
  change,
}: {
  value: string;
  change: (text: string) => void;
}) {
  return (
    <TextArea
      size="sm"
      rows={3}
      label="Mensaje que se envía"
      maxCount={MAX_CUSTOM_MESSAGE}
      help="Solo para este botón: no cambia con la información compartida."
      value={value}
      placeholder={config().copy.customMessageExample}
      onChange={(ev) => change(ev.target.value)}
    />
  );
}
