import { describe, expect, it } from "vitest";
import { destination, line, whatsappMessage } from "./fields.ts";
import { setSchemaMessages, SPANISH_SCHEMA_MESSAGES } from "./messages.ts";

const messagesOf = (r: {
  success: boolean;
  error?: { issues: { message: string }[] };
}) => (r.success ? [] : r.error!.issues.map((i) => i.message));

describe("destination", () => {
  const d = destination({
    whatsappMessages: ["general"],
    contacts: ["correo"],
  });

  it.each([
    "/ruta",
    "/ruta#seccion",
    "#seccion",
    "https://a.b/c",
    "whatsapp:general",
    "whatsapp:texto:hola",
    "contacto:correo",
  ])("accepts %s", (x) => expect(d.safeParse(x).success).toBe(true));

  it.each(["whatsapp:otro", "contacto:otro", "https://ab", "mailto:a@b.c"])(
    "rejects %s",
    (x) => expect(d.safeParse(x).success).toBe(false),
  );

  it("checks a custom message", () => {
    expect(messagesOf(d.safeParse("whatsapp:texto: "))).toEqual([
      "Escribe el mensaje",
    ]);
  });
});

describe("WhatsApp message", () => {
  const m = whatsappMessage(["general"]);
  it("one of the list, or a custom one", () => {
    expect(m.safeParse("general").success).toBe(true);
    expect(m.safeParse("texto:hola").success).toBe(true);
    expect(messagesOf(m.safeParse("otro"))).toEqual(["Mensaje no válido"]);
  });
});

describe("messages", () => {
  it("a site can replace them, even after building its schemas", () => {
    const s = line(3);
    setSchemaMessages({ maxCharacters: (n) => `At most ${n}` });
    try {
      expect(messagesOf(s.safeParse("**abcd**"))).toEqual(["At most 3"]);
    } finally {
      setSchemaMessages(SPANISH_SCHEMA_MESSAGES);
    }
    expect(messagesOf(s.safeParse("abcd"))).toEqual(["Máximo 3 caracteres"]);
  });
});
