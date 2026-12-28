// Ekspor CSV di browser untuk halaman admin.
// Pengambilan data dilakukan pemanggil secara bertahap (range),
// util ini hanya membentuk + mengunduh berkasnya.

function escapeCsv(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  // Netralkan formula injection: sel yang diawali = + - @ tab CR
  // (nama/sekolah siswa) diberi awalan apostrof agar Excel/Sheets
  // membacanya sebagai teks, bukan rumus.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: unknown[][],
) {
  const lines = [
    headers.map(escapeCsv).join(","),
    ...rows.map((row) => row.map(escapeCsv).join(",")),
  ];
  // BOM agar Excel membaca UTF-8 (nama Indonesia) dengan benar.
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function csvDateStamp(): string {
  return new Date().toISOString().slice(0, 10);
}
