import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    target: "esnext",
    minify: "esbuild",
    rollupOptions: {
      output: {
        // Vendor stabil antar-deploy: hash-nya tidak berubah saat
        // kode aplikasi berubah, jadi HP pengunjung lama tidak
        // mengunduh ulang React/Supabase (±192 KB) tiap deploy.
        manualChunks: {
          "vendor-react": ["react", "react-dom", "react-router-dom"],
          "vendor-supabase": ["@supabase/supabase-js"],
          // Recharts (±410 kB, gzip ±114 kB) hanya dipakai halaman
          // grafik lazy (overview/laporan admin, statistik siswa).
          // Chunk vendor terpisah membuat hash-nya stabil antar-deploy
          // sehingga tidak diunduh ulang saat kode aplikasi berubah.
          "vendor-recharts": ["recharts"],
        },
      },
    },
  },
});
