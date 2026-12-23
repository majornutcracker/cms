/**
 * The promotion in the editor (the «Avisos» tab): what is published and the draft (Edición) are
 * independent, and there is no history. Images are deleted only when neither side uses them.
 */
import {
  detectImageType,
  fromBase64,
  imageIds,
  MAX_IMAGE_BYTES,
  normalizePromotion,
  PROMOTION_ACTIONS,
  type Promotion,
  type PromotionAction,
  type PromotionElement,
} from "../schema/promotion.ts";
import type { CmsConfig } from "./config.ts";
import type { Handler } from "./context.ts";
import { json } from "./http.ts";
import { SPANISH_SERVER_MESSAGES } from "./messages.ts";
import type { NewImage, PromotionRow, Store } from "./ports.ts";
import { LOG_MAX, LOG_REMOVE, LOG_REMOVE_TO_DRAFT } from "./protocol.ts";

/** 4 images of 1 MB in base64, plus the texts */
const MAX_BYTES = 6 * 1024 * 1024;

type Side = { promocion: Promotion; en: string; por: string };
type Sides = { publicada: Side | null; edicion: Side | null };
type SideName = keyof Sides;

/** What is published and what is in the draft, in the current shape. */
async function sides(store: Store): Promise<Sides> {
  let rows = await store.promotion.read();
  // There used to be a single row for what was saved and what was published: if it is not published,
  // it moves to the draft
  if (
    rows.published &&
    !rows.draft &&
    !normalizePromotion(JSON.parse(rows.published.content)).activa
  ) {
    await store.promotion.moveLegacyToDraft();
    rows = await store.promotion.read();
  }
  const side = (r: PromotionRow | null) =>
    r && {
      promocion: normalizePromotion(JSON.parse(r.content)),
      en: r.at,
      por: r.by,
    };
  const published = side(rows.published);
  return {
    publicada: published?.promocion.activa ? published : null,
    edicion: side(rows.draft) ?? null,
  };
}

/** What is published and the draft, with the data of their images (to edit them). */
async function read(store: Store) {
  const { publicada: published, edicion: draft } = await sides(store);
  const ids = [
    ...new Set(
      [published, draft].flatMap((s) => (s ? imageIds(s.promocion) : [])),
    ),
  ];
  const images = ids.length ? await store.images.getMany(ids) : [];
  return {
    publicada: published,
    edicion: draft,
    imagenes: Object.fromEntries(
      images.map((r) => [r.id, { tipo: r.type, datos: r.data }]),
    ),
  };
}

/** Images still used by any of these sides (the rest are deleted). */
const keepImages = (list: (Promotion | undefined)[]) => [
  ...new Set(list.flatMap((p) => (p ? imageIds(p) : []))),
];

/** The draft never shows on the site. */
const draftRow = (p: Promotion, at: string, by: string): PromotionRow => ({
  content: JSON.stringify({ ...p, activa: false }),
  at,
  by,
});

/**
 * Checks that the sides about to be replaced are still as the editor knows them (X-Sello header, see
 * `promotionStamp`). Returns the 409 response if someone else changed one (428 without the header), or
 * null to go on.
 */
function conflict(request: Request, current: Sides, replaces: SideName[]) {
  const stamp = request.headers.get("X-Sello")?.split("|");
  if (stamp?.length !== 2) return json(428, { error: "sello" });
  const known: Record<SideName, string> = {
    publicada: stamp[0],
    edicion: stamp[1],
  };
  const changed = replaces.find(
    (s) => known[s] !== String(current[s]?.en ?? 0),
  );
  if (!changed) return null;
  return json(409, {
    error: "conflicto",
    por: current[changed]?.por ?? null,
    en: current[changed]?.en ?? null,
  });
}

export function promotionHandlers(
  config: CmsConfig,
): Record<"get" | "save" | "remove", Handler> {
  const schemas = config.promotion;
  if (!schemas) {
    const off: Handler = async () => json(404, { error: "not_found" });
    return { get: off, save: off, remove: off };
  }
  const messages = { ...SPANISH_SERVER_MESSAGES, ...config.messages };
  const invalid = (path: string, message: string) =>
    json(400, {
      error: "invalid",
      errores: [{ ruta: path, mensaje: message }],
    });

  /** GET /api/promocion · What is published and the draft, with their images. */
  const get: Handler = async (_request, { store }) => {
    if (!store) return json(500, { error: "config" });
    return json(200, await read(store));
  };

  /**
   * PUT /api/promocion { accion, promocion } · Saves to the draft (`guardar`), publishes the draft
   * (`publicar`) or changes what is published (`corregir`), without history: it replaces what was
   * there. X-Sello (required) checks that nobody changed what is replaced (409). New images come in
   * base64; their real format (first bytes) and size are checked, they are stored with a random id
   * and, in the same write, the images neither side uses any more are deleted.
   */
  const save: Handler = async (request, { store, user }) => {
    if (!store) return json(500, { error: "config" });
    const text = await request.text();
    if (text.length > MAX_BYTES) return json(413, { error: "too_large" });
    let body: { accion?: unknown; promocion?: unknown } | null;
    try {
      body = JSON.parse(text);
    } catch {
      return json(400, { error: "json" });
    }
    const action = body?.accion as PromotionAction;
    if (!PROMOTION_ACTIONS.includes(action))
      return json(400, { error: "accion" });
    const r = schemas.submission.safeParse(body?.promocion);
    if (!r.success)
      return json(400, {
        error: "invalid",
        errores: r.error.issues.map((e) => ({
          ruta: e.path.join("."),
          mensaje: e.message,
        })),
      });
    const submission = r.data;
    // What is published is always active (with some element); the draft, never
    if (submission.activa !== (action !== "guardar"))
      return json(400, { error: "accion" });
    const publishes = action !== "guardar";
    const edits = action !== "corregir";
    const before = await sides(store);
    const other = conflict(request, before, [
      ...(publishes ? (["publicada"] as const) : []),
      ...(edits ? (["edicion"] as const) : []),
    ]);
    if (other) return other;
    // Images that were already there must exist; new ones must really be an image of the declared format
    const previous = [
      ...new Set(
        submission.elementos.flatMap((e) =>
          e.tipo === "imagen" && e.id ? [e.id] : [],
        ),
      ),
    ];
    if (previous.length) {
      const found = await store.images.existing(previous);
      if (found.length !== previous.length)
        return invalid("elementos", messages.imageGone);
    }
    const now = new Date().toISOString();
    const added: NewImage[] = [];
    const elements: PromotionElement[] = [];
    for (const [n, e] of submission.elementos.entries()) {
      if (e.tipo === "texto") {
        elements.push(e);
        continue;
      }
      let id = e.id;
      if (e.datos) {
        let bytes: Uint8Array;
        try {
          bytes = fromBase64(e.datos);
        } catch {
          return invalid(`elementos.${n}`, messages.invalidImage);
        }
        if (bytes.length > MAX_IMAGE_BYTES)
          return invalid(`elementos.${n}`, messages.imageTooLarge);
        if (detectImageType(bytes) !== e.formato)
          return invalid(`elementos.${n}`, messages.notAnImage);
        id = crypto.randomUUID().replace(/-/g, "");
        added.push({
          id,
          type: e.formato!,
          data: e.datos,
          bytes: bytes.length,
          createdAt: now,
        });
      }
      elements.push({
        tipo: "imagen",
        id: id!,
        alt: e.alt,
        ancho: e.ancho,
        alto: e.alto,
        ...(e.tono ? { tono: e.tono } : {}),
        ...(e.boton ? { boton: e.boton } : {}),
        ...(e.hasta ? { hasta: e.hasta } : {}),
      });
    }
    const promotion: Promotion = {
      activa: submission.activa,
      indicador: submission.indicador,
      automatico: submission.automatico,
      elementos: elements,
    };
    await store.promotion.write({
      addImages: added,
      // The stamp (the date) changes with each publication: the site shows the popup again to whoever
      // closed it
      published: publishes
        ? { content: JSON.stringify(promotion), stamp: now, at: now, by: user }
        : undefined,
      draft: edits ? draftRow(promotion, now, user) : undefined,
      // No history: images neither side uses any more are deleted
      keepImages: keepImages([
        publishes ? promotion : before.publicada?.promocion,
        edits ? promotion : before.edicion?.promocion,
      ]),
      log: { at: now, by: user, action, keep: LOG_MAX },
    });
    return json(200, await read(store));
  };

  /**
   * DELETE /api/promocion · Removes the promotion from the site. With `?pasar=1`, what was published
   * goes to the draft (replacing whatever was there); without it, it is deleted. X-Sello, as in PUT.
   */
  const remove: Handler = async (request, { store, user }) => {
    if (!store) return json(500, { error: "config" });
    const before = await sides(store);
    const toDraft = new URL(request.url).searchParams.get("pasar") === "1";
    const other = conflict(request, before, [
      "publicada",
      ...(toDraft ? (["edicion"] as const) : []),
    ]);
    if (other) return other;
    if (!before.publicada) return json(200, await read(store));
    const now = new Date().toISOString();
    const { promocion: promotion } = before.publicada;
    await store.promotion.write({
      addImages: [],
      published: null,
      draft: toDraft ? draftRow(promotion, now, user) : undefined,
      keepImages: keepImages([toDraft ? promotion : before.edicion?.promocion]),
      log: {
        at: now,
        by: user,
        action: toDraft ? LOG_REMOVE_TO_DRAFT : LOG_REMOVE,
        keep: LOG_MAX,
      },
    });
    return json(200, await read(store));
  };

  return { get, save, remove };
}
