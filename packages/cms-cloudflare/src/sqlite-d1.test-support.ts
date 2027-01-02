/// <reference types="node" />
/** A D1 database over in-memory SQLite (node:sqlite), with what the adapter uses: prepare, bind, all, first, run and batch. */
import { DatabaseSync } from "node:sqlite";

type Row = Record<string, unknown>;

export function sqliteD1() {
  const sqlite = new DatabaseSync(":memory:");
  const statement = (sql: string, args: unknown[] = []) => {
    const rows = () =>
      sqlite.prepare(sql).all(...(args as never[])) as unknown as Row[];
    return {
      bind: (...a: unknown[]) => statement(sql, a),
      rows,
      all: async () => ({ results: rows() }),
      first: async () =>
        (sqlite.prepare(sql).get(...(args as never[])) as Row | undefined) ??
        null,
      run: async () => {
        sqlite.prepare(sql).run(...(args as never[]));
        return { success: true };
      },
    };
  };
  const db = {
    prepare: (sql: string) => statement(sql),
    // All or nothing and one batch at a time, as in D1
    batch: async (list: { rows(): Row[] }[]) => {
      sqlite.exec("BEGIN");
      try {
        const out = list.map((s) => ({ results: s.rows() }));
        sqlite.exec("COMMIT");
        return out;
      } catch (e) {
        sqlite.exec("ROLLBACK");
        throw e;
      }
    },
  } as unknown as D1Database;
  return { db, sqlite };
}
