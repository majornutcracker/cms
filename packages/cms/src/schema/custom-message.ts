/** The own message of a WhatsApp button. No zod: the site reads it to build the link. */
import { schemaMessages as m } from "./messages.ts";

/**
 * A WhatsApp button sends one of the site's shared messages (by name) or its own: «texto:» followed by
 * the message.
 */
export const CUSTOM_MESSAGE = "texto:";
export const MAX_CUSTOM_MESSAGE = 400;
export type CustomMessage = `texto:${string}`;
export const isCustomMessage = (message: string): message is CustomMessage =>
  message.startsWith(CUSTOM_MESSAGE);

/** What is wrong with a custom message (empty or too long), or null. */
export const customMessageProblem = (text: string) =>
  !text.trim()
    ? m().emptyCustomMessage
    : text.length > MAX_CUSTOM_MESSAGE
      ? m().maxCharacters(MAX_CUSTOM_MESSAGE)
      : null;
