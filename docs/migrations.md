# Migrations

Two things can change shape over time: the **documents** a site stores (its sections and fields) and the
**tables** the adapter keeps them in.

## Documents

Every document carries the version of the structure it was written with, in its `esquema` field
(`VERSION_FIELD`). Published versions stay in the history, drafts stay in people's browsers and the site's
repository keeps its own copy: all of them must keep working after the structure changes.

When you change a schema in a way old documents do not satisfy (rename a field, split a section type,
turn a list into a dropdown):

1. Raise the site's schema version (`schemaVersion` in `CmsConfig`, and the `esquema` of the
   repository's JSON documents).
2. Add a step that turns a document of the previous version into the new one:

   ```ts
   import { createMigration } from "@majornutcracker/cms/schema";

   export const SCHEMA_VERSION = 3;

   export const migrate = createMigration({
     version: SCHEMA_VERSION,
     steps: {
       // 1 → 2: `ancla` becomes the section's `id`
       1: (_id, doc) => ({
         ...doc,
         esquema: 2,
         secciones: (doc.secciones as Record<string, unknown>[]).map(
           ({ ancla, ...s }) => ({ ...s, id: ancla ?? s.id }),
         ),
       }),
       // 2 → 3: …
       2: (_id, doc) => ({ ...doc, esquema: 3 }),
     },
   });
   ```

3. Pass the same `migrate` everywhere a document is read:
   - the API (`CmsConfig.migrate`): restoring an old version publishes it migrated;
   - the panel (`EditorConfig.migrate`): published documents, drafts and history versions;
   - the site, when it downloads published content (`createContentStore`) and at build time, if it
     prerenders with published content.
4. Test each step with a document of the old version.

Steps apply in order, so a document of version 1 goes through every step up to the current one. A
document of a version the function does not know comes back untouched (and fails validation, so it is
not published by accident). `createMigration` does not use zod: the site can run it without loading its
schemas.

Changes that old documents still satisfy (a new optional field, a longer limit) need no migration.

### Entries of collections

The entries of a [collection](./collections.md) have their own version: raise the `version` of the
collection and give it a `migrate` made with `createMigration`, with the steps of its entries. Both APIs
apply it when they read, so the site and the panel always get the current structure; what is stored changes
when the entry is saved or published again. In the public lists an entry comes with an empty `cuerpo`: a
step must not fail because of it.

## Tables

The adapter creates its tables with `CREATE TABLE IF NOT EXISTS` on the panel's first request (see
[cloudflare.md](./cloudflare.md#1-d1)). Their names and columns are part of the stored data: a release
that ever needs to change them will ship a migration that recognizes an existing database and upgrades
it in place, and will say so in the [changelog](../packages/cms/CHANGELOG.md).
