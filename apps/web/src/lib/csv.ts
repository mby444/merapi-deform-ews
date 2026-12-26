export type CsvValue = string | number | boolean | null;

/** Teks yang diawali karakter rumus diberi petik agar tidak dieksekusi aplikasi lembar kerja. */
export function csvCell(value: CsvValue): string {
  if (value === null) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(columns: readonly string[], rows: readonly Record<string, CsvValue>[]): string {
  const lines = [columns.join(","), ...rows.map((row) => columns.map((c) => csvCell(row[c] ?? null)).join(","))];
  return `${lines.join("\r\n")}\r\n`;
}
