/**
 * A button or link with a destination of the content (`destino`): a page, a section, an external
 * link, WhatsApp with a shared message or a custom one, or the email of the shared information.
 */
import type { ComponentProps, ReactNode } from "react";
import { Link } from "react-router-dom";
import { CUSTOM_MESSAGE, isCustomMessage } from "@majornutcracker/cms/schema";
import { general } from "../content/store.ts";
import type { General } from "../content/schema.ts";

/** The URL of a destination. */
export function urlOf(destination: string, g: General): string {
  if (destination.startsWith("whatsapp:")) {
    const message = destination.slice("whatsapp:".length);
    const text = isCustomMessage(message)
      ? message.slice(CUSTOM_MESSAGE.length)
      : (g.mensajes[message as keyof General["mensajes"]] ?? "");
    return `https://wa.me/${g.contacto.whatsapp}?text=${encodeURIComponent(text)}`;
  }
  if (destination === "contacto:correo") return `mailto:${g.contacto.correo}`;
  return destination;
}

export function Action({
  to,
  children,
  ...rest
}: { to: string; children: ReactNode } & Omit<
  ComponentProps<"a">,
  "href" | "children"
>) {
  const url = urlOf(to, general());
  if (url.startsWith("/"))
    return (
      <Link to={url} {...rest}>
        {children}
      </Link>
    );
  const external = url.startsWith("https:");
  return (
    <a
      href={url}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      {...rest}
    >
      {children}
    </a>
  );
}
