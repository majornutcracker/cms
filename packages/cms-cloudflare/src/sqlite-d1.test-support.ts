/// <reference types="node" />
/** A D1 database over in-memory SQLite (node:sqlite), with what the adapter uses: prepare, bind, all, first, run and batch. */
import { DatabaseSync } from "node:sqlite";

type Row = Record<string, unknown>;

export function sqliteD1() {
  const sqlite = new DatabaseSync(":memory:");
  const statement = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => statement(sql, a),
    all: async () => ({
      results: sqlite.prepare(sql).all(...(args as never[])) as Row[],
    }),
    first: async () =>
      (sqlite.prepare(sql).get(...(args as never[])) as Row | undefined) ??
      null,
    run: async () => {
      sqlite.prepare(sql).run(...(args as never[]));
      return { success: true };
    },
  });
  const db = {
    prepare: (sql: string) => statement(sql),
    batch: async (list: { all(): Promise<unknown> }[]) => {
      const out = [];
      for (const s of list) out.push(await s.all());
      return out;
    },
  } as unknown as D1Database;
  return { db, sqlite };
}
