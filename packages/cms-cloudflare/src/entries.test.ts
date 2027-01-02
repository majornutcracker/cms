/**
 * Entries of the collections: drafts, publishing, addresses and what the site gets. Runs the real APIs
 * (core handlers on the D1 store) over an in-memory SQLite database.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { collection, createMigration, line } from "@majornutcracker/cms/schema";
import { createPagesCms, createPagesPublicApi } from "./pages.ts";
import { sqliteD1 } from "./sqlite-d1.test-support.ts";

const news = collection({
  id: "noticias",
  route: "/noticias",
  names: { plural: "Noticias", singular: "noticia" },
  fields: { categoria: z.enum(["eventos", "avisos"]), autor: line(60) },
  card: ["categoria"],
  pageSize: 2,
});
const events = collection({
  id: "eventos",
  route: "/eventos",
  names: { plural: "Eventos", singular: "evento" },
});

const editor = (collections = [news, events]) =>
  createPagesCms({
    documents: [],
    schemaVersion: 1,
    migrate: (_id, doc) => doc,
    collections,
  });
const site = (collections = [news, events]) =>
  createPagesPublicApi({ timeZone: "UTC", collections });
const cms = editor();

let database: ReturnType<typeof sqliteD1>;
let deploys: number;
let cdn: Map<string, Response>;

beforeEach(() => {
  database = sqliteD1();
  deploys = 0;
  cdn = new Map();
  vi.stubGlobal("caches", {
    default: {
      match: async (key: string) => cdn.get(key)?.clone(),
      put: async (key: string, r: Response) => void cdn.set(key, r),
    },
  });
  vi.stubGlobal("fetch", async () => {
    deploys++;
    return new Response();
  });
});

type Entry = {
  id: string;
  estado: string;
  cambios: boolean;
  version: number;
  sello: string;
  direccion: string | null;
  titulo: string;
  fecha: string;
  guardadoPor: string | null;
  borrador: Record<string, unknown> | null;
  publicado: Record<string, unknown> | null;
  contenido: Record<string, unknown>;
  error?: string;
  errores?: { ruta: string; mensaje: string }[];
};

/** Calls a handler of the editor's API. */
async function call<T = Entry>(
  f: unknown,
  params: Record<string, string>,
  {
    body,
    stamp,
    user = "ana@test",
  }: {
    body?: unknown;
    stamp?: string;
    user?: string;
  } = {},
) {
  const r = await (f as (c: unknown) => Promise<Response>)({
    env: { DB: database.db, DEPLOY_HOOK_URL: "https://hook.test" },
    request: new Request("https://cms.test/api/entradas", {
      method: "POST",
      headers: stamp === undefined ? {} : { "X-Sello": stamp },
      body: typeof body === "string" ? body : JSON.stringify(body ?? null),
    }),
    data: { user },
    params: { coleccion: "noticias", ...params },
    waitUntil: () => {},
  });
  return { status: r.status, body: (await r.json()) as T };
}

/** Asks the site's API. */
async function visit<T = Record<string, unknown>>(
  path: string,
  { api = site(), noStore = false } = {},
) {
  const url = new URL(`https://example.com/api/entradas/${path}`);
  const [coleccion, direccion] = url.pathname.split("/").slice(3);
  const handler =
    direccion === undefined ? api.entries.list : api.entries.entry;
  const r = await (handler as unknown as (c: unknown) => Promise<Response>)({
    env: noStore ? {} : { DB: database.db },
    request: new Request(url),
    params: { coleccion, direccion },
    waitUntil: (task: Promise<unknown>) => task,
  });
  return { status: r.status, body: (await r.json()) as T };
}
type List = {
  entradas: Record<string, unknown>[];
  pagina: number;
  paginas: number;
  total: number;
};

const content = (titulo: string, more: object = {}) => ({
  esquema: 1,
  titulo,
  direccion: titulo.toLowerCase().replaceAll(" ", "-"),
  resumen: "Un resumen",
  fecha: "2027-01-02",
  cuerpo: "Un **texto**.",
  categoria: "avisos",
  autor: "Ana",
  ...more,
});

const create = async (body: object = content("Hola"), user?: string) =>
  (await call(cms.entries.create, {}, { body, user })).body;
const get = async (id: string) => (await call(cms.entries.get, { id })).body;
const publish = async (e: Entry, body: object) =>
  call(cms.entries.publish, { id: e.id }, { body, stamp: e.sello });
/** A new entry, already on the site. */
const published = async (titulo: string, more?: object) => {
  const body = content(titulo, more);
  return (await publish(await create(body), body)).body;
};
const rows = (table: string) =>
  database.sqlite.prepare(`SELECT * FROM ${table}`).all().length;

describe("drafts", () => {
  it("an entry starts as a draft, even incomplete, and the site does not see it", async () => {
    const e = await create({ titulo: "A medias" });
    expect(e).toMatchObject({
      estado: "borrador",
      version: 0,
      direccion: null,
    });
    expect((await get(e.id)).borrador).toEqual({ titulo: "A medias" });
    expect((await visit<List>("noticias")).body.total).toBe(0);
    expect(deploys).toBe(0);
  });

  it("saving changes the draft and who saved it", async () => {
    const e = await create();
    const r = await call(
      cms.entries.save,
      { id: e.id },
      { body: content("Otro"), stamp: e.sello, user: "luis@test" },
    );
    expect(r.body.guardadoPor).toBe("luis@test");
    expect(r.body.sello).not.toBe(e.sello);
    expect((await get(e.id)).borrador).toMatchObject({ titulo: "Otro" });
  });

  it("only takes a JSON object of a reasonable size", async () => {
    const send = async (body: unknown) =>
      (await call(cms.entries.create, {}, { body })).status;
    expect(await send("{no")).toBe(400);
    expect(await send([])).toBe(400);
    expect(await send(null)).toBe(400);
    expect(await send({ cuerpo: "a".repeat(300_000) })).toBe(413);
  });

  it("the list shows the draft's title, the last one changed first", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-02T10:00:00Z") });
    const first = await published("Primera");
    vi.setSystemTime(new Date("2027-01-02T10:01:00Z"));
    await create({ titulo: 7 });
    vi.setSystemTime(new Date("2027-01-02T10:02:00Z"));
    await call(
      cms.entries.save,
      { id: first.id },
      { body: content("Primera, otra vez"), stamp: first.sello },
    );
    vi.useRealTimers();
    const { body } = await call<Entry[]>(cms.entries.list, {});
    expect(body).toMatchObject([
      {
        titulo: "Primera, otra vez",
        fecha: "2027-01-02",
        estado: "publicada",
        cambios: true,
        direccion: "primera",
      },
      { titulo: "", estado: "borrador", cambios: false },
    ]);
  });
});

describe("two people at once", () => {
  it("a change needs the stamp of the entry", async () => {
    const e = await create();
    for (const f of [
      cms.entries.save,
      cms.entries.publish,
      cms.entries.withdraw,
      cms.entries.discard,
      cms.entries.remove,
    ]) {
      const body = content("Hola");
      expect((await call(f, { id: e.id }, { body })).status).toBe(428);
      expect((await call(f, { id: e.id }, { body, stamp: "9" })).status).toBe(
        409,
      );
    }
    expect((await get(e.id)).sello).toBe(e.sello);
  });

  it("the second one to save gets who was first, and nothing is lost", async () => {
    const e = await create();
    const save = (titulo: string, user: string) =>
      call(
        cms.entries.save,
        { id: e.id },
        { body: content(titulo), stamp: e.sello, user },
      );
    const all = await Promise.all([
      save("De Ana", "ana@t"),
      save("De Luis", "luis@t"),
    ]);
    expect(all.map((r) => r.status).sort()).toEqual([200, 409]);
    const winner = all.find((r) => r.status === 200)!.body;
    expect(all.find((r) => r.status === 409)!.body).toMatchObject({
      error: "conflicto",
      por: winner.guardadoPor,
      sello: winner.sello,
    });
    expect(await get(e.id)).toMatchObject({ guardadoPor: winner.guardadoPor });
  });

  it("publishing at once makes one version, with its history", async () => {
    const e = await create();
    const all = await Promise.all([
      publish(e, content("Uno")),
      publish(e, content("Dos")),
    ]);
    expect(all.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(rows("cms_entrada_historial")).toBe(1);
    expect(rows("cms_entrada_ruta")).toBe(1);
  });
});

describe("publishing", () => {
  it("puts it on the site and drops the draft", async () => {
    const e = await published("Abrimos");
    expect(e).toMatchObject({
      estado: "publicada",
      cambios: false,
      version: 1,
      direccion: "abrimos",
    });
    expect((await get(e.id)).borrador).toBe(null);
    expect(deploys).toBe(1);
    const { body } = await visit("noticias/abrimos");
    expect(body).toMatchObject({
      id: e.id,
      version: 1,
      titulo: "Abrimos",
      cuerpo: "Un **texto**.",
      autor: "Ana",
    });
  });

  it("the site never learns who wrote it", async () => {
    await published("Abrimos");
    const all = [await visit("noticias"), await visit("noticias/abrimos")];
    expect(JSON.stringify(all)).not.toContain("@test");
  });

  it("an entry with errors is not published, and says which ones", async () => {
    const e = await create();
    const r = await publish(
      e,
      content("Hola", {
        fecha: "2027-02-30",
        direccion: "Con Espacios",
        categoria: "otra",
        resumen: "",
      }),
    );
    expect(r.status).toBe(400);
    expect(r.body.errores!.map((x) => x.ruta).sort()).toEqual([
      "categoria",
      "direccion",
      "fecha",
      "resumen",
    ]);
    expect((await get(e.id)).estado).toBe("borrador");
    expect(deploys).toBe(0);
  });

  it("fields the collection does not have are not published", async () => {
    await published("Abrimos", { interno: "no mostrar" });
    expect((await visit("noticias/abrimos")).body).not.toHaveProperty(
      "interno",
    );
  });

  it("changes to a published entry stay in the editor until they are published", async () => {
    const e = await published("Abrimos");
    const saved = await call(
      cms.entries.save,
      { id: e.id },
      { body: content("Cambiado"), stamp: e.sello },
    );
    expect(saved.body).toMatchObject({ estado: "publicada", cambios: true });
    expect((await visit("noticias/abrimos")).body.titulo).toBe("Abrimos");
    const back = await call(
      cms.entries.discard,
      { id: e.id },
      { stamp: saved.body.sello },
    );
    expect(back.body).toMatchObject({ estado: "publicada", cambios: false });
  });

  it("keeps its versions, and any of them can be read", async () => {
    const e = await published("Uno");
    await publish(e, content("Dos"));
    const history = await call<{ version: number }[]>(cms.entries.history, {
      id: e.id,
    });
    expect(history.body.map((v) => v.version)).toEqual([2, 1]);
    const version = (version: string) =>
      call(cms.entries.version, { id: e.id, version });
    expect((await version("1")).body.contenido.titulo).toBe("Uno");
    for (const v of ["0", "3", "x"])
      expect((await version(v)).status).toBe(404);
  });
});

describe("addresses", () => {
  it("an old address still finds the entry, with the current one", async () => {
    const e = await published("Abrimos");
    await publish(e, content("Abrimos", { direccion: "nueva-sede" }));
    for (const a of ["abrimos", "nueva-sede"])
      expect((await visit(`noticias/${a}`)).body).toMatchObject({
        id: e.id,
        direccion: "nueva-sede",
      });
  });

  it("two entries cannot share it, and nothing is left halfway", async () => {
    await published("Abrimos");
    const e = await create();
    const r = await publish(e, content("Abrimos"));
    expect(r.status).toBe(400);
    expect(r.body.errores).toMatchObject([{ ruta: "direccion" }]);
    expect(await get(e.id)).toMatchObject({
      estado: "borrador",
      sello: e.sello,
    });
    expect(rows("cms_entrada_historial")).toBe(1);
    expect(deploys).toBe(1);
  });

  it("two collections can", async () => {
    await published("Abrimos");
    const coleccion = "eventos";
    const body = content("Abrimos", { titulo: "El evento" });
    const e = (await call(cms.entries.create, { coleccion }, { body })).body;
    const r = await call(
      cms.entries.publish,
      { coleccion, id: e.id },
      { body, stamp: e.sello },
    );
    expect(r.status).toBe(200);
    expect((await visit("eventos/abrimos")).body.titulo).toBe("El evento");
    expect((await visit("noticias/abrimos")).body.titulo).toBe("Abrimos");
  });

  it("another entry can take one that is no longer used", async () => {
    const a = await published("Abrimos");
    await publish(a, content("Abrimos", { direccion: "nueva" }));
    const b = await published("Abrimos");
    expect((await visit("noticias/abrimos")).body.id).toBe(b.id);
    expect((await visit("noticias/nueva")).body.id).toBe(a.id);
  });
});

describe("taking it off the site", () => {
  const withdraw = (e: Entry) =>
    call(cms.entries.withdraw, { id: e.id }, { stamp: e.sello });

  it("it stays in the editor as a draft", async () => {
    const r = await withdraw(await published("Abrimos"));
    expect(r.body).toMatchObject({ estado: "retirada", direccion: null });
    expect((await get(r.body.id)).borrador).toMatchObject({
      titulo: "Abrimos",
    });
    expect((await visit("noticias/abrimos")).status).toBe(404);
    expect((await visit<List>("noticias")).body.total).toBe(0);
    expect(deploys).toBe(2);
  });

  it("with changes that were not published, they are the draft", async () => {
    const e = await published("Abrimos");
    const { body: saved } = await call(
      cms.entries.save,
      { id: e.id },
      { body: content("Cambiado"), stamp: e.sello },
    );
    const r = await withdraw(saved);
    expect((await get(r.body.id)).borrador).toMatchObject({
      titulo: "Cambiado",
    });
  });

  it("publishing it again goes on with its versions", async () => {
    const r = await withdraw(await published("Abrimos"));
    const again = await publish(r.body, content("Abrimos"));
    expect(again.body).toMatchObject({ estado: "publicada", version: 2 });
  });

  it("only what is not on the site can be deleted, with all it had", async () => {
    const e = await published("Abrimos");
    const remove = (x: Entry) =>
      call(cms.entries.remove, { id: x.id }, { stamp: x.sello });
    expect((await remove(e)).status).toBe(409);
    expect((await remove((await withdraw(e)).body)).status).toBe(200);
    for (const t of [
      "cms_entrada",
      "cms_entrada_historial",
      "cms_entrada_ruta",
    ])
      expect(rows(t)).toBe(0);
  });

  it("neither withdraws nor discards what was never published", async () => {
    const e = await create();
    expect((await withdraw(e)).status).toBe(409);
    const r = await call(cms.entries.discard, { id: e.id }, { stamp: e.sello });
    expect(r.status).toBe(409);
  });
});

describe("the public list", () => {
  it("goes by date in pages, only with what a card shows", async () => {
    await published("Vieja", { fecha: "2026-05-01" });
    await published("Nueva", { fecha: "2027-01-02" });
    await published("Media", { fecha: "2026-12-01" });
    const one = (await visit<List>("noticias")).body;
    expect(one).toMatchObject({ pagina: 1, paginas: 2, total: 3 });
    expect(one.entradas.map((e) => e.titulo)).toEqual(["Nueva", "Media"]);
    expect(Object.keys(one.entradas[0]).sort()).toEqual([
      "categoria",
      "direccion",
      "fecha",
      "id",
      "resumen",
      "titulo",
    ]);
    const two = (await visit<List>("noticias?pagina=2")).body;
    expect(two.entradas.map((e) => e.titulo)).toEqual(["Vieja"]);
  });

  it("a strange page number never ends up in the CDN as another page", async () => {
    await published("Vieja", { fecha: "2026-05-01" });
    await published("Nueva", { fecha: "2027-01-02" });
    await published("Media", { fecha: "2026-12-01" });
    for (const q of ["2.0", "99999", "%202", "-1", "x"])
      expect((await visit<List>(`noticias?pagina=${q}&x=1`)).body.pagina).toBe(
        1,
      );
    expect([...cdn.keys()]).toEqual([
      "https://example.com/api/entradas/noticias",
    ]);
  });

  it("without a database, or before anything was published, it is empty", async () => {
    expect((await visit<List>("noticias")).body).toMatchObject({
      entradas: [],
      total: 0,
    });
    expect((await visit("noticias/abrimos")).status).toBe(404);
    expect((await visit<List>("eventos", { noStore: true })).body.total).toBe(
      0,
    );
    expect((await visit("noticias/abrimos", { noStore: true })).status).toBe(
      503,
    );
  });
});

describe("collections", () => {
  it("one the site does not have does not exist, nor an entry of another one", async () => {
    const e = await create();
    const other = { id: e.id, coleccion: "eventos" };
    expect((await call(cms.entries.get, other)).status).toBe(404);
    for (const coleccion of ["blog", "constructor"]) {
      expect((await call(cms.entries.list, { coleccion })).status).toBe(404);
      expect((await visit(coleccion)).status).toBe(404);
    }
    const none = createPagesCms({
      documents: [],
      schemaVersion: 1,
      migrate: (_id, doc) => doc,
    });
    expect((await call(none.entries.list, {})).status).toBe(404);
  });

  it("entries of an older structure come in the current one, everywhere", async () => {
    const e = await published("Abrimos");
    const next = [
      collection({
        id: "noticias",
        route: "/noticias",
        names: news.names,
        fields: { tema: line(60) },
        card: ["tema"],
        version: 2,
        migrate: createMigration({
          version: 2,
          steps: {
            1: (_id, { categoria, ...d }) => ({
              ...d,
              esquema: 2,
              tema: categoria,
            }),
          },
        }),
      }),
    ] as unknown as Parameters<typeof editor>[0];
    const moved = { esquema: 2, tema: "avisos" };
    const now = editor(next);
    expect(
      (await call(now.entries.get, { id: e.id })).body.publicado,
    ).toMatchObject(moved);
    const old = await call(now.entries.version, { id: e.id, version: "1" });
    expect(old.body.contenido).toMatchObject(moved);
    const api = site(next);
    expect((await visit("noticias/abrimos", { api })).body).toMatchObject(
      moved,
    );
    const { entradas } = (await visit<List>("noticias", { api })).body;
    expect(entradas[0].tema).toBe("avisos");
  });
});
