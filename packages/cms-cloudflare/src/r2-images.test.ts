/** The promotion's images in R2: the real API over an in-memory database and bucket. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createPromotionSchemas,
  destination,
} from "@majornutcracker/cms/schema";
import { d1Store } from "./d1-store.ts";
import { createPagesCms } from "./pages.ts";
import { imageKey } from "./r2-images.ts";
import { memoryR2 } from "./memory-r2.test-support.ts";
import { sqliteD1 } from "./sqlite-d1.test-support.ts";

const cms = createPagesCms({
  documents: [],
  schemaVersion: 1,
  migrate: (_id, doc) => doc,
  promotion: createPromotionSchemas(
    destination({ whatsappMessages: ["general"], contacts: [] }),
  ),
});

let database: ReturnType<typeof sqliteD1>;
let r2: ReturnType<typeof memoryR2>;

type Side = { en: string; promocion: { elementos: { id?: string }[] } } | null;
type State = {
  publicada: Side;
  edicion: Side;
  imagenes: Record<string, { tipo: string; datos: string }>;
};

const call = async (f: unknown, init?: RequestInit, bucket = true) => {
  const r = await (f as (c: unknown) => Promise<Response>)({
    env: { DB: database.db, ...(bucket ? { BUCKET: r2.bucket } : {}) },
    request: new Request("https://cms.test/api/promocion", init),
    data: { user: "ana@test" },
    params: {},
  });
  return { status: r.status, body: (await r.json()) as State };
};

const save = async (action: string, elements: unknown[], bucket = true) => {
  const { body } = await call(cms.promotion.get, undefined, bucket);
  const stamp = `${body.publicada?.en ?? 0}|${body.edicion?.en ?? 0}`;
  return call(
    cms.promotion.save,
    {
      method: "PUT",
      headers: { "X-Sello": stamp },
      body: JSON.stringify({
        accion: action,
        promocion: {
          activa: action !== "guardar",
          indicador: "debajo",
          automatico: true,
          elementos: elements,
        },
      }),
    },
    bucket,
  );
};

// More bytes than fit in the arguments of one call, to go through the pieces of the base64
const bytes = new Uint8Array(100_000).map((_, i) => i % 251);
bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const png = Buffer.from(bytes).toString("base64");
const image = { tipo: "imagen", alt: "Flyer", ancho: 10, alto: 10 };
const newImage = { ...image, datos: png, formato: "image/png" };
const text = { tipo: "texto", titulo: "Aviso", cuerpo: "Texto" };
const firstId = (s: Side) => s!.promocion.elementos[0].id!;
const rows = () =>
  database.sqlite.prepare("SELECT id, datos FROM cms_imagen").all() as {
    id: string;
    datos: string;
  }[];

beforeEach(() => {
  database = sqliteD1();
  r2 = memoryR2();
});

describe("images with a bucket", () => {
  it("the bytes go to R2 and D1 keeps the row", async () => {
    const { status, body } = await save("publicar", [newImage]);
    expect(status).toBe(200);
    const id = firstId(body.publicada);
    expect(rows()).toEqual([{ id, datos: "" }]);
    expect([...r2.objects.keys()]).toEqual([imageKey(id)]);
    expect(r2.objects.get(imageKey(id))!.contentType).toBe("image/png");
    // The editor still gets it in base64
    expect(body.imagenes[id]).toEqual({ tipo: "image/png", datos: png });
  });

  it("the site gets the bytes", async () => {
    const { body } = await save("publicar", [newImage]);
    const store = d1Store(database.db, r2.bucket);
    const stored = (await store.images.get(firstId(body.publicada)))!;
    expect(stored.type).toBe("image/png");
    const served = await new Response(
      stored.data as unknown as BodyInit,
    ).arrayBuffer();
    expect(new Uint8Array(served)).toEqual(bytes);
  });

  it("the object goes only when neither side uses it", async () => {
    await save("publicar", [newImage]);
    await save("corregir", [text]);
    expect(r2.objects.size).toBe(1);
    await save("guardar", [text]);
    expect(r2.objects.size).toBe(0);
    expect(rows()).toEqual([]);
  });

  it("images saved in D1 before the bucket keep working, and leave when unused", async () => {
    const before = await save("publicar", [newImage], false);
    const id = firstId(before.body.publicada);
    expect(rows()[0].datos).toBe(png);
    const { body } = await save("publicar", [{ ...image, id }, newImage]);
    expect(body.imagenes[id].datos).toBe(png);
    expect(Object.keys(body.imagenes)).toHaveLength(2);
    expect(r2.objects.size).toBe(1);
    await save("publicar", [text]);
    expect(rows()).toEqual([]);
    expect(r2.objects.size).toBe(0);
  });
});

describe("when R2 fails", () => {
  it("an image that cannot be stored saves nothing", async () => {
    await save("publicar", [text]);
    r2.bucket.put = async () => {
      throw new Error("R2 is down");
    };
    await expect(save("publicar", [newImage])).rejects.toThrow("R2 is down");
    expect(rows()).toEqual([]);
    const { body } = await call(cms.promotion.get);
    expect(body.publicada!.promocion.elementos).toMatchObject([
      { titulo: "Aviso" },
    ]);
  });

  it("an object that cannot be deleted does not undo what was saved", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await save("publicar", [newImage]);
    await save("guardar", [text]);
    r2.bucket.delete = async () => {
      throw new Error("R2 is down");
    };
    expect((await save("corregir", [text])).status).toBe(200);
    expect(rows()).toEqual([]);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it("without the bucket, an image in R2 is an error and not a missing image", async () => {
    const { body } = await save("publicar", [newImage]);
    await expect(
      d1Store(database.db).images.get(firstId(body.publicada)),
    ).rejects.toThrow("BUCKET");
  });

  it("an image whose object is gone does not exist", async () => {
    const { body } = await save("publicar", [newImage]);
    r2.objects.clear();
    const store = d1Store(database.db, r2.bucket);
    const id = firstId(body.publicada);
    expect(await store.images.get(id)).toBeNull();
    expect(await store.images.getMany([id])).toEqual([]);
  });
});
