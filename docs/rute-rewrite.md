# Catatan rute dan rewrite (vercel.json)

Sejak halaman 404 asli (PR #101), `vercel.json` tidak lagi me-rewrite semua
alamat ke `/index.html`. Hanya rute yang dikenal yang di-rewrite; alamat lain
menjawab 404 sungguhan.

**Aturan penting:** setiap menambah rute halaman baru di aplikasi, rute itu
WAJIB ditambah juga ke daftar `rewrites` di `vercel.json`. Kalau lupa, halaman
baru akan menjawab 404 saat dibuka langsung atau di-refresh, walaupun
navigasi dari dalam aplikasi tetap jalan.

Daftar rute yang dikenal saat ini ada di `vercel.json` bagian `rewrites`
(beranda, halaman publik, `/dashboard/*`, `/admin/*`, `/laporan/*`,
`/berhenti-pengingat/*`, `/verifikasi-sertifikat/*`).
