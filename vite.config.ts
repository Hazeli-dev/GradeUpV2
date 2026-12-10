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
        // Bentuk fungsi (bukan objek): bentuk objek membuat Vite
        // mem-modulepreload SEMUA chunk manual di index.html, termasuk
        // vendor-recharts (±113 KB transfer) di beranda yang tidak
        // memakai grafik sama sekali — itu membebani LCP mobile.
        // Dengan fungsi, recharts hanya dimuat halaman grafik lazy,
        // sedangkan react/supabase tetap chunk vendor stabil antar-deploy.
        manualChunks(id: string) {
          if (id.includes("node_modules/recharts")) return "vendor-recharts";
          if (id.includes("node_modules/@supabase")) return "vendor-supabase";
          if (
            id.includes("node_modules/react/") ||
            id.includes("node_modules/react-dom/") ||
            id.includes("node_modules/react-router") ||
            id.includes("node_modules/scheduler/")
          )
            return "vendor-react";
          return undefined;
        },
      },
    },
  },
});
