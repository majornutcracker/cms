import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ADDRESS, addressFrom, MAX_ADDRESS } from "./collection.ts";
import {
  collection,
  type Collection,
  type EntryOf,
} from "./collection-schema.ts";
import { line } from "./fields.ts";

describe("address of an entry", () => {
  it.each([
    ["¡Abrimos en Año Nuevo!", "abrimos-en-ano-nuevo"],
    ["  Café & té: **2 x 1**  ", "cafe-te-2-x-1"],
    ["Niñez, güiro y acción", "ninez-guiro-y-accion"],
    ["¿?", ""],
    ["日本", ""],
  ])("%s → %s", (title, address) => {
    expect(addressFrom(title)).toBe(address);
  });

  it("a long title is cut between words", () => {
    const address = addressFrom("una palabra y otra ".repeat(12));
    expect(address.length).toBeLessThanOrEqual(MAX_ADDRESS);
    expect(address).toMatch(ADDRESS);
    expect(address).toMatch(/(una|palabra|y|otra)$/);
    expect(addressFrom("a".repeat(200))).toBe("a".repeat(MAX_ADDRESS));
  });
});

const names = { plural: "Noticias", singular: "noticia" };
const news = collection({
  id: "noticias",
  route: "/noticias",
  names,
  fields: { autor: line(60).optional() },
  card: ["autor"],
});

describe("collection", () => {
  const entry: EntryOf<typeof news> = {
    esquema: 1,
    titulo: "Abrimos",
    direccion: "abrimos",
    resumen: "Un resumen",
    fecha: "2027-01-02",
    cuerpo: "Un texto",
    autor: "Ana",
  };

  it("has the common fields and its own", () => {
    expect(news.schema.parse(entry)).toEqual(entry);
    expect(news.card).toEqual(
      expect.arrayContaining(["titulo", "portada", "autor"]),
    );
    // A list of collections does not know the fields of each one
    const all: Collection[] = [news];
    expect(all).toHaveLength(1);
  });

  it("a date must exist in the calendar", () => {
    const valid = (fecha: string) =>
      news.schema.safeParse({ ...entry, fecha }).success;
    expect(valid("2028-02-29")).toBe(true);
    for (const f of ["2027-02-29", "2027-13-01", "2-1-2027", ""])
      expect(valid(f)).toBe(false);
  });

  it("a mistake in the definition shows at once", () => {
    const make = (o: object) => () =>
      collection({ id: "noticias", route: "/noticias", names, ...o });
    expect(make({ id: "Mis noticias" })).toThrow();
    for (const route of ["/", "noticias", "/noticias/", "/{id}"])
      expect(make({ route })).toThrow();
    for (const f of ["titulo", "id", "publicadoEn"])
      expect(make({ fields: { [f]: z.string() } })).toThrow(f);
    expect(make({ pageSize: 0 })).toThrow();
  });
});
