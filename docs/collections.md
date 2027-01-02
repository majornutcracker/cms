# Collections

A **collection** is a set of entries with the same fields, each one with its own page: news
(`/noticias/<address>`), a blog, events, case studies. A site declares as many as it wants, with its own
fields, or none. The package does not know what they are about, and the site paints them with its own
components.

Documents and collections are different things:

|               | Documents (a page, the header…)               | Entries of a collection                             |
| ------------- | --------------------------------------------- | --------------------------------------------------- |
| Which ones    | A fixed set, declared in the code             | Created and deleted by the people who edit          |
| Draft         | In the browser                                | On the server: from any computer, by several people |
| In the site   | In its build, and downloaded when they change | Asked to the API: lists by pages, or one entry      |
| Older version | Restoring it publishes it                     | It becomes the draft, to review before publishing   |

> The panel does not have a tab for the collections yet: this guide covers their definition and their API.

## Define one

```ts
// src/content/collections.ts
import { z } from "zod";
import { collection, line, type EntryOf } from "@majornutcracker/cms/schema";

export const news = collection({
  id: "noticias",
  route: "/noticias",
  names: { plural: "Noticias", singular: "noticia" },
  fields: {
    categoria: z.enum(["novedades", "eventos"]),
    autor: line(60).optional(),
  },
  card: ["categoria"],
});
export type News = EntryOf<typeof news>;
```

| Option               | What it is                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------- |
| `id`                 | Stored with each entry: **never change it once in use**                                                   |
| `route`              | The page its entries hang from                                                                            |
| `names`              | How the panel calls it, and one of its entries                                                            |
| `fields`             | The site's own fields, in zod                                                                             |
| `card`               | Which of `fields` the lists get too. The others only come with the whole entry                            |
| `pageSize`           | Entries on each page of the public list, 1 to 50. Default: 12                                             |
| `version`, `migrate` | When `fields` breaks the entries already stored ([migrations.md](./migrations.md#entries-of-collections)) |

Every entry also has these, whatever its collection:

| Field       | What it is                                                                                         |
| ----------- | -------------------------------------------------------------------------------------------------- |
| `esquema`   | Version of its structure: the collection's `version`                                               |
| `titulo`    | Up to 120 characters                                                                               |
| `direccion` | The last part of its URL. `addressFrom(title)` proposes one: «Año Nuevo» → `ano-nuevo`             |
| `resumen`   | Up to 300 characters: for the lists, search engines and social networks                            |
| `fecha`     | `YYYY-MM-DD`, what readers see. Lists go from the newest to the oldest. It does not delay anything |
| `portada`   | Optional: `{ id, alt, ancho, alto }` of an uploaded image                                          |
| `cuerpo`    | Markdown                                                                                           |

Pass the same collections to both APIs: `collections` in `CmsConfig` and in `PublicConfig`. Their routes
are in [cloudflare.md](./cloudflare.md).

## The life of an entry

- **`borrador`**: only in the panel. It can be saved incomplete.
- **`publicada`**: on the site. Later changes are kept as a draft (`cambios: true`) and the site does not see
  them until they are published.
- **`retirada`**: it was on the site. It keeps its history and can be published again, or deleted.

Publishing validates the entry with its schema, stores a version in its history (up to 100) and, with a
deploy hook, rebuilds the site. Only the fields of the schema are published.

An entry keeps the addresses it had: asked by an old one, the API answers with the entry and its current
`direccion`, and the site redirects there. Two published entries of a collection cannot share an address;
another entry can take one that is no longer used.

Every change sends the stamp of the entry (`X-Sello`, its `sello`). If someone else changed it first, the
API answers 409 and nothing is lost.

## What the site reads

- `GET /api/entradas/<collection>?pagina=<n>`: `{ entradas, pagina, paginas, total }` (`EntriesPage`), with
  the fields of a card.
- `GET /api/entradas/<collection>/<address>`: the whole entry, with `id`, `version` and `publicadoEn`
  (`PublicEntry`).

Both stay in the CDN for 30 s. Who wrote or published an entry is never in them.

## The body

`markdownBlocks(body)` turns the body into blocks (`heading`, `paragraph`, `list`, `quote`, `image` and
`divider`) that the site paints with its own components. It never gives HTML: raw HTML, code and links to
destinations that are not allowed stay as text, so an entry cannot inject code in the page.

- Headings have two levels, 2 and 3: the page's `h1` is the title of the entry.
- Images are uploaded ones: `![alt](imagen:<id>/<width>x<height> "caption")`.
- It brings a Markdown parser (around 16 KB gzipped): import it only in the page of the entry.
