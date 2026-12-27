import initSqlJs, { SqlJsStatic } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { SqlQueryResult } from '../types/ide';

let sqlPromise: Promise<SqlJsStatic> | null = null;

async function getSql(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: () => wasmUrl,
    });
  }
  return sqlPromise;
}

export async function runSqliteScript(sqlCode: string): Promise<{
  results: SqlQueryResult[];
  tables: { name: string; columns: string[] }[];
  totalDurationMs: number;
}> {
  const startAll = performance.now();
  const SQL = await getSql();
  const db = new SQL.Database();
  const results: SqlQueryResult[] = [];

  try {
    const rawResults = db.exec(sqlCode);
    for (const r of rawResults) {
      results.push({
        columns: r.columns,
        values: r.values,
        statement: 'Query Result',
        durationMs: Math.round(performance.now() - startAll),
      });
    }

    const tableListRes = db.exec(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name;"
    );
    const tables: { name: string; columns: string[] }[] = [];
    if (tableListRes[0]) {
      for (const row of tableListRes[0].values) {
        const tableName = String(row[0]);
        const pragma = db.exec(`PRAGMA table_info("${tableName.replace(/"/g, '""')}");`);
        const cols = pragma[0] ? pragma[0].values.map((v) => `${String(v[1])} (${String(v[2])})`) : [];
        tables.push({ name: tableName, columns: cols });
      }
    }

    return {
      results,
      tables,
      totalDurationMs: Math.round(performance.now() - startAll),
    };
  } finally {
    db.close();
  }
}
