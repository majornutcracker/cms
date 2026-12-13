/**
 * Promotion: the draft and what is published are independent, and images are only deleted when neither
 * uses them. Runs the real API (core handlers on the D1 store) over an in-memory SQLite database.
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  createPromotionSchemas,
  destination,
} from "@majornutcracker/cms/schema";
import { promotionStamp } from "@majornutcracker/cms/server";
import { createPagesCms } from "./pages.ts";
import { sqliteD1 } from "./sqlite-d1.test-support.ts";
import { TABLES } from "./tables.ts";

const cms = createPagesCms({
  documents: [],
  schemaVersion: 1,
  migrate: (_id, doc) => doc,
  promotion: createPromotionSchemas(
    destination({ whatsappMessages: ["general"], contacts: [] }),
  ),
});

let database: ReturnType<typeof sqliteD1>;

type State = {
  publicada: { en: string; promocion: { elementos: { id?: string }[] } } | null;
  edicion: { en: string; promocion: { elementos: { id?: string }[] } } | null;
  imagenes: Record<string, unknown>;
};

const call = async (
  f: unknown,
  path = "",
  init?: RequestInit,
): Promise<{ status: number; body: State }> => {
  const r = await (f as (c: unknown) => Promise<Response>)({
    env: { DB: database.db },
    request: new Request(`https://cms.test/api/promocion${path}`, init),
    data: { user: "ana@test" },
    params: {},
  });
  return { status: r.status, body: (await r.json()) as State };
};

const read = async () => (await call(cms.promotion.get)).body;

/** The stamp of what is on the server now, as a freshly opened editor has it */
const currentStamp = async () => {
  const e = await read();
  return promotionStamp({
    publicada: e.publicada?.en ?? null,
    edicion: e.edicion?.en ?? null,
  });
};

const remove = async (path = "", stamp?: string) =>
  call(cms.promotion.remove, path, {
    method: "DELETE",
    headers: { "X-Sello": stamp ?? (await currentStamp()) },
  });

const send = async (
  action: string,
  elements: unknown[],
  active?: boolean,
  stamp?: string,
) =>
  call(cms.promotion.save, "", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "X-Sello": stamp ?? (await currentStamp()),
    },
    body: JSON.stringify({
      accion: action,
      promocion: {
        activa: active ?? action !== "guardar",
        indicador: "debajo",
        automatico: true,
        elementos: elements,
      },
    }),
  });

// A PNG: its first bytes are enough
const png = btoa(
  String.fromCharCode(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0),
);
const image = { tipo: "imagen", alt: "Flyer", ancho: 10, alto: 10 };
const newImage = { ...image, datos: png, formato: "image/png" };
const byId = (id: string) => ({ ...image, id });
const text = (title: string) => ({
  tipo: "texto",
  titulo: title,
  cuerpo: "Texto",
});
const idsOf = (l: State["edicion"]) => l!.promocion.elementos.map((e) => e.id);
const storedImages = () =>
  database.sqlite.prepare("SELECT id FROM cms_imagen").all().length;

beforeEach(() => {
  database = sqliteD1();
});

describe("promotion: draft and published", () => {
  it("saving the draft does not change what is published", async () => {
    await send("publicar", [text("Publicado")]);
    await send("guardar", [text("Borrador")]);
    const r = await read();
    expect(r.publicada!.promocion.elementos).toMatchObject([
      { titulo: "Publicado" },
    ]);
    expect(r.edicion!.promocion.elementos).toMatchObject([
      { titulo: "Borrador" },
    ]);
  });

  it("correcting what is published does not change the draft", async () => {
    await send("publicar", [text("Uno")]);
    await send("guardar", [text("Borrador")]);
    await send("corregir", [text("Uno, corregido")]);
    const r = await read();
    expect(r.publicada!.promocion.elementos).toMatchObject([
      { titulo: "Uno, corregido" },
    ]);
    expect(r.edicion!.promocion.elementos).toMatchObject([
      { titulo: "Borrador" },
    ]);
  });

  it("an image is deleted only when neither side uses it", async () => {
    const [id] = idsOf((await send("publicar", [newImage])).body.publicada);
    // It leaves what is published, but the draft still uses it
    await send("corregir", [text("Sin imagen")]);
    expect(idsOf((await read()).edicion)).toEqual([id]);
    expect(storedImages()).toBe(1);
    // And it can be published again by its id
    expect((await send("publicar", [byId(id!)])).status).toBe(200);
    await send("guardar", [text("Otra cosa")]);
    expect(storedImages()).toBe(1);
    await send("corregir", [text("Fin")]);
    expect(storedImages()).toBe(0);
  });

  it("removing it from the site deletes what is published and keeps the draft", async () => {
    await send("publicar", [newImage]);
    await send("guardar", [newImage]);
    const before = await read();
    const r = (await remove()).body;
    expect(r.publicada).toBeNull();
    expect(idsOf(r.edicion)).toEqual(idsOf(before.edicion));
    expect(storedImages()).toBe(1);
  });

  it("removing it to the draft replaces what was there", async () => {
    const published = (await send("publicar", [newImage])).body.publicada;
    await send("guardar", [text("Borrador")]);
    const r = (await remove("?pasar=1")).body;
    expect(r.publicada).toBeNull();
    expect(idsOf(r.edicion)).toEqual(idsOf(published));
    expect(Object.keys(r.imagenes)).toEqual(idsOf(published));
  });

  it("what is published is active and the draft is not", async () => {
    expect((await send("guardar", [text("X")], true)).status).toBe(400);
    expect((await send("publicar", [text("X")], false)).status).toBe(400);
    expect((await send("publicar", [])).status).toBe(400);
    expect((await send("otra", [text("X")])).status).toBe(400);
  });

  it("an image must be what it says", async () => {
    const r = await send("publicar", [{ ...newImage, formato: "image/webp" }]);
    expect(r.status).toBe(400);
    expect(r.body).toMatchObject({
      errores: [
        {
          ruta: "elementos.0",
          mensaje: "El archivo no es una imagen WebP, JPEG o PNG",
        },
      ],
    });
    const gone = await send("publicar", [byId("a".repeat(32))]);
    expect(gone.body).toMatchObject({
      errores: [{ ruta: "elementos", mensaje: "Una imagen ya no existe" }],
    });
  });
});

describe("promotion: two people at once, and log", () => {
  // Dates are the stamp: without waiting, two changes could fall in the same millisecond
  const wait = () => new Promise((f) => setTimeout(f, 2));

  it("saving over a draft someone else changed answers 409 and does not overwrite it", async () => {
    const stamp = await currentStamp();
    await send("guardar", [newImage]);
    const r = await send("guardar", [text("Mío")], undefined, stamp);
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ error: "conflicto", por: "ana@test" });
    expect(idsOf((await read()).edicion)).toHaveLength(1);
    expect(storedImages()).toBe(1);
  });

  it("only the side being replaced counts", async () => {
    await send("publicar", [text("Uno")]);
    const stamp = await currentStamp();
    await wait();
    await send("guardar", [text("Borrador de otra persona")]);
    const status = async (action: string) =>
      (await send(action, [text("Dos")], undefined, stamp)).status;
    expect(await status("publicar")).toBe(409);
    expect((await remove("?pasar=1", stamp)).status).toBe(409);
    expect(await status("corregir")).toBe(200);
  });

  it("something someone else just published is not removed", async () => {
    const stamp = await currentStamp();
    await send("publicar", [text("Nuevo")]);
    expect((await remove("", stamp)).status).toBe(409);
    expect((await read()).publicada).not.toBeNull();
  });

  it("the stamp is required", async () => {
    for (const stamp of ["", "0"]) {
      const r = await send("guardar", [text("X")], undefined, stamp);
      expect(r.status).toBe(428);
    }
    expect((await call(cms.promotion.remove)).status).toBe(428);
  });

  it("who made each change is logged, and rejected changes do not count", async () => {
    await send("publicar", [text("Uno")]);
    await send("guardar", [text("X")], undefined, "viejo|viejo");
    await remove("?pasar=1");
    expect(
      database.sqlite
        .prepare("SELECT por, accion FROM cms_registro ORDER BY id")
        .all(),
    ).toMatchObject([
      { por: "ana@test", accion: "publicar" },
      { por: "ana@test", accion: "quitar (a Edición)" },
    ]);
  });
});

describe("promotions from before (one row for saved and published)", () => {
  const old = (active: boolean) => {
    for (const sql of TABLES) database.sqlite.exec(sql);
    database.sqlite
      .prepare("INSERT INTO cms_promocion VALUES (1, ?, 's', 'fecha', 'ana')")
      .run(
        JSON.stringify({
          activa: active,
          indicador: "flotante",
          automatico: false,
          elementos: [text("Viejo")],
        }),
      );
  };

  it("what was saved but not published goes to the draft", async () => {
    old(false);
    const r = await read();
    expect(r.publicada).toBeNull();
    expect(r.edicion).toMatchObject({
      en: "fecha",
      por: "ana",
      promocion: { indicador: "flotante", elementos: [{ titulo: "Viejo" }] },
    });
  });

  it("what was published stays published", async () => {
    old(true);
    const r = await read();
    expect(r.edicion).toBeNull();
    expect(r.publicada!.promocion.elementos).toMatchObject([
      { titulo: "Viejo" },
    ]);
  });
});
