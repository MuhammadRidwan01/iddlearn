# SQL Live-Scripting Studio (`rental_mobil`)

Workspace latihan *live-scripting* MySQL tim berbasis **Next.js Static Export (`output: 'export'`)**, **sql.js (SQLite WASM)**, **CodeMirror 6**, dan **IndexedDB**. Seluruh database berjalan 100% lokal di browser masing-masing anggota tim tanpa memerlukan backend maupun instalasi MySQL lokal.

## Audit Data Aktual MCP MySQL (`rental_mobil`)

Data pada [`src/data/seed.sql`](./src/data/seed.sql) diekspor langsung dari server MySQL `rental_mobil` melalui MCP:

- **9 Tabel Utama (254 Baris Aktual):**
  - **Klaster Master:** `kategori_mobil` (10), `mobil` (30), `pelanggan` (15), `sopir` (10), `petugas` (10)
  - **Klaster Transaksi Inti:** `rental` (40), `pembayaran` (79), `pengembalian` (30)
  - **Klaster Operasional:** `perawatan` (30)
- **6 View Bawaan:** `v_rental_lengkap`, `v_ketersediaan_armada_aktif`, `v_tagihan_pembayaran_rental`, `v_riwayat_pengembalian_denda`, `v_aktivitas_pelanggan`, `v_kinerja_sopir`
- **Verifikasi Edge Case Dataset (100% Terpenuhi dari Data Asli MCP):**
  1. `rental` lepas kunci (`id_sopir IS NULL`): **18 baris**
  2. `pelanggan` belum pernah menyewa: **2 baris** (`#14 Lestari Handayani`, `#15 Bagus Setiawan`)
  3. `mobil` belum pernah masuk `perawatan`: **4 baris** (`#27`–`#30`) & berstatus `'Perawatan'`: **3 baris** (`#5`, `#15`, `#23`)
  4. `rental` berstatus `'Dibatalkan'`: **2 baris** (`#39`, `#40`)
  5. `pengembalian` dengan `denda > 0`: **13 baris** (termasuk denda belum lunas pada `#30` dan cicilan denda parsial pada `#32`)

## Scoreboard Realtime (Convex) & Deploy ke Vercel

Scoreboard tim (peringkat **Exam** berdasarkan skor + durasi tercepat, progres **26 soal Drill** per 5 track, dan **Riwayat Exam Live** per kode ruang/kelas) berjalan real-time menggunakan **Convex**.

### 1. Hubungkan Proyek Convex (Lokal)

```bash
# Login & buat/tautkan proyek Convex (otomatis mengisi .env.local)
npx convex dev

# Di terminal terpisah, jalankan Next.js
npm run dev
```

### 2. Deploy ke Vercel

1. Push repo ini ke GitHub/GitLab lalu **Import Project** di Vercel.
2. Buat **Production Deploy Key** di Convex Dashboard (`Project Settings → URL & Deploy Key`).
3. Di **Vercel Project Settings → Environment Variables**, tambahkan:
   - `CONVEX_DEPLOY_KEY` = *(deploy key dari Convex Dashboard)*
4. Di **Vercel Project Settings → Build & Development Settings**, ubah **Build Command** menjadi:
   ```bash
   npm run build:vercel
   ```
   *(Menjalankan `npx convex deploy --cmd 'npm run build'`, yang otomatis men-deploy schema/fungsi Convex dan menyuntikkan `NEXT_PUBLIC_CONVEX_URL` ke build Next.js.)*

> **Alternatif manual:** Jalankan `npx convex deploy` dari lokal, lalu cukup pasang `NEXT_PUBLIC_CONVEX_URL` di Environment Variables Vercel dengan Build Command standar `npm run build`.

## Menjalankan Secara Lokal & Build Statis

```bash
# Jalankan mode development
npm run dev

# Jalankan verifikasi otomatis 26 skenario + 6 view bawaan
npm run verify

# Build bundle produksi ke folder out/
npm run build
```


