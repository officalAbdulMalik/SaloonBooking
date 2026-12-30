/** Quoted, and with a leading apostrophe where a spreadsheet would otherwise run the cell as a formula. */
const cell = (v: string | number) => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;

export const csv = (name: string, rows: (string | number)[][]) =>
  new Response("\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"` } });
