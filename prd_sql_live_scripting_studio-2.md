# PRD: SQL Live-Scripting Studio (`rental_mobil`)

**Versi:** 1.1 (Next.js Static Web App — Team Edition)

**Target Selesai & Pakai:** Persiapan Live Scripting MySQL (11 Desember 2026)

**Target Build Environment:** Antigravity dengan akses MCP ke database MySQL `rental_mobil`

## 1. Ringkasan Produk & Tujuan

Aplikasi web statis (*client-side*) berbasis **Next.js** untuk melatih kecepatan, ketelitian sintaks, dan pemahaman relasi database `rental_mobil` bagi seluruh anggota tim menjelang sesi presentasi dan *live scripting* MySQL.

Setiap anggota tim cukup membuka satu link aplikasi di browser. Seluruh engine SQL berjalan secara lokal di browser masing-masing menggunakan `sql.js` (WebAssembly) dengan penyimpanan otomatis di **IndexedDB**, sehingga perubahan data (`INSERT`, `UPDATE`, `DELETE`, `CREATE VIEW`) tersimpan independen per orang tanpa saling merusak data dan bisa di-reset ke kondisi awal dalam satu klik.

### Metrik Keberhasilan

* Seluruh anggota tim dapat mengerjakan minimal 26 skenario query (Read, JOIN, Agregasi, DML, dan `CREATE VIEW`) secara mandiri dari browser tanpa instalasi MySQL lokal.
* Tidak ada kebingungan nama kolom, nilai `ENUM`, atau relasi FK saat mengetik query dari nol dalam simulasi tanpa *autocomplete* dan tanpa *hint*.
* Waktu rata-rata menyelesaikan 1 soal *live scripting* (multi-table JOIN / agregasi / `CREATE VIEW`) di bawah 3 menit.

## 2. Arsitektur Teknis & Tech Stack

| Komponen | Spesifikasi | Alasan Pemilihan |
| :--- | :--- | :--- |
| **Framework** | Next.js 14/15 (App Router + TypeScript) dengan `output: 'export'` | Familiar, siap di-deploy 100% statis ke Vercel / Cloudflare Pages tanpa butuh backend server |
| **Styling** | Tailwind CSS + Lucide Icons | Cepat dibangun dengan estetika *clean developer workspace* |
| **SQL Engine** | `sql.js` (SQLite WASM, dimuat client-side via `useEffect` / `dynamic(..., { ssr: false })`) | Menjalankan SQL nyata di browser dengan `PRAGMA foreign_keys = ON` tanpa error SSR |
| **Code Editor** | CodeMirror 6 (`@codemirror/lang-sql` dialek MySQL) | Ringan, *syntax highlighting* akurat, mendukung toggle *autocomplete* on/off untuk mode ujian |
| **Persistence** | IndexedDB (snapshot binary DB) + `localStorage` (progres & nama user) | Setiap teman punya *save state* DB sendiri yang bertahan saat refresh |
| **Build-Time Data** | MCP MySQL di Antigravity → diekspor menjadi `src/data/seed.sql` & `src/data/scenarios.ts` | Data dan skenario dibundel langsung saat build, tanpa perlu AI API key di production |

### Catatan Konfigurasi Next.js (`next.config.mjs` / `next.config.ts`)
* Aktifkan `output: 'export'` dan `images: { unoptimized: true }` agar hasil build menjadi static bundle murni.
* Konfigurasikan `webpack` fallback (`fs: false`, `path: false`, `crypto: false`) agar `sql.js` tidak mengalami error modul Node.js saat proses bundling browser.
* Salin file `node_modules/sql.js/dist/sql-wasm.wasm` ke folder `public/wasm/sql-wasm.wasm` dan arahkan `locateFile: () => '/wasm/sql-wasm.wasm'`.

## 3. Spesifikasi Database & MySQL Compatibility Shim

### 3.1 Pemetaan Skema `rental_mobil` (9 Tabel + 6 View)

Database dibagi ke dalam 3 klaster fungsional untuk ditampilkan di UI:

* **Klaster Master (5 Tabel):** `kategori_mobil`, `mobil`, `pelanggan`, `sopir`, `petugas`
* **Klaster Transaksi Inti (3 Tabel):** `rental` (pusat relasi), `pembayaran` (1-to-many ke `rental`), `pengembalian` (1-to-1 `UNIQUE` ke `rental`)
* **Klaster Operasional (1 Tabel):** `perawatan` (menempel ke `mobil`)
* **6 View Bawaan:** `v_rental_lengkap`, `v_ketersediaan_armada_aktif`, `v_tagihan_pembayaran_rental`, `v_riwayat_pengembalian_denda`, `v_aktivitas_pelanggan`, `v_kinerja_sopir`

Aturan konversi skema MySQL → `seed.sql` (`sql.js`):

* Aktifkan `PRAGMA foreign_keys = ON;` di setiap inisialisasi sesi database.
* Ubah `AUTO_INCREMENT` menjadi `INTEGER PRIMARY KEY AUTOINCREMENT`.
* Ubah tipe `ENUM(...)` pada kolom `mobil.transmisi`, `mobil.status`, `pembayaran.metode`, `pembayaran.jenis`, `pengembalian.kondisi_mobil`, `petugas.role`, `rental.status`, dan `sopir.status` menjadi `TEXT CHECK(<kolom> IN (...))` agar validasi error nilai tidak valid tetap identik dengan MySQL.
* Pertahankan seluruh `UNIQUE` (`nama_kategori`, `plat_nomor`, `nik`, `no_sim`, `username`, `pengembalian.id_rental`), nilai `DEFAULT`, dan aturan relasi (`ON DELETE RESTRICT`, `ON DELETE CASCADE`, `ON DELETE SET NULL`, `ON UPDATE CASCADE`).
* Petakan tipe `YEAR` (`mobil.tahun`) dan `TINYINT` (`mobil.kapasitas_penumpang`) ke `INTEGER`, serta `DECIMAL(12,2)` ke `NUMERIC`.

### 3.2 Lapisan Kompatibilitas MySQL (MySQL Shim)

Wajib dibangun di modul `src/engine/mysqlShim.ts` agar kebiasaan sintaks MySQL tetap bekerja mulus di atas `sql.js`:

1. **Query Rewriter (Pre-Processor sebelum eksekusi):**
   * `CREATE OR REPLACE VIEW <nama> AS <query>` → dipecah otomatis menjadi `DROP VIEW IF EXISTS <nama>; CREATE VIEW <nama> AS <query>;`.
   * `SHOW TABLES;` → `SELECT name AS Tables_in_rental_mobil FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name;`.
   * `SHOW FULL TABLES;` → menampilkan daftar `table` dan `view` beserta kolom `Table_type` (`BASE TABLE` / `VIEW`).
   * `DESCRIBE <tabel>;` atau `DESC <tabel>;` → `PRAGMA table_info(<tabel>);`.
   * `SHOW CREATE VIEW <nama>;` → mengambil kolom `sql` dari `sqlite_master WHERE type='view' AND name='<nama>'`.
2. **Custom SQL Functions (`db.create_function`):**
   * `CONCAT(...)` — wajib untuk menjalankan 4 view bawaan (`v_ketersediaan_armada_aktif`, `v_rental_lengkap`, `v_riwayat_pengembalian_denda`, `v_tagihan_pembayaran_rental`).
   * `GREATEST(a, b)` & `LEAST(a, b)` — wajib untuk perhitungan `sisa_denda` dan `sisa_tagihan` pada view bawaan.
   * `IF(cond, true_val, false_val)`, `NOW()`, `CURDATE()`, `DATEDIFF(d1, d2)`, `YEAR(date)`, `MONTH(date)`, `DAY(date)`.
3. **Safety Warning (Non-Blocking Confirmation):**
   * Jika user menjalankan `UPDATE` atau `DELETE` tanpa klausa `WHERE`, tampilkan banner peringatan jelas di panel output (tetap dieksekusi di sandbox agar user melihat dampaknya, disertai tombol cepat **Reset DB**).

## 4. Fitur Inti Aplikasi

### 4.1 Interactive Schema & 3-Cluster Mini-ERD Explorer (Panel Kiri)

* Menampilkan 9 tabel yang dikelompokkan dalam 3 klaster (*Master*, *Transaksi*, *Operasional*) plus seksi **Views** yang otomatis ter-refresh ketika user membuat atau menghapus view baru.
* Setiap kolom menampilkan badge metadata: `PK`, `FK → target`, `NULL` (menyorot `rental.id_sopir`), `UQ`, tipe data, dan daftar nilai `ENUM` saat di-hover/expand.
* **Click-to-Insert:** Klik nama tabel atau kolom untuk langsung menyisipkannya ke posisi kursor di SQL Editor.
* **Quick Data Peek:** Tombol ikon mata di samping setiap tabel/view untuk mengintip 5 baris data sampel (beserta total jumlah baris saat ini) dalam drawer/modal ringan.
* **Mini-ERD Modal:** Peta relasi visual 3 klaster yang memperjelas kardinalitas (misal `rental` 1-to-1 `pengembalian` vs `rental` 1-to-many `pembayaran`) dan label `RESTRICT` / `CASCADE` / `SET NULL`.

### 4.2 5 Track Latihan Terstruktur (Minimal 26 Skenario)

Setiap skenario dilengkapi: judul, konteks permintaan ala dosen, tingkat kesulitan, daftar konsep SQL yang diuji, *expected query* / *assertion query*, 3 tingkat *Hint* progresif (Hint 1: tabel & kolom target; Hint 2: kerangka klausa; Hint 3: solusi referensi), serta penjelasan singkat *kenapa query itu benar*.

| Track | Fokus Materi | Contoh Skenario Wajib pada Skema `rental_mobil` |
| :--- | :--- | :--- |
| **Track 1: Fundamental Read** (5 soal) | `SELECT`, `WHERE`, `IN`, `BETWEEN`, `LIKE`, `ORDER BY`, `LIMIT` | Filter mobil `Matic` yang `Tersedia` urut harga termurah (`LIMIT 3`); cari pelanggan dengan nomor telepon/alamat tertentu; transaksi `rental` dalam rentang tanggal tertentu |
| **Track 2: Relasi & Jebakan JOIN** (6 soal) | `INNER JOIN`, multi-table join (3–4 tabel), `LEFT JOIN`, `IS NULL`, `COALESCE` | Gabungkan `rental` + `pelanggan` + `mobil` + `kategori_mobil`; tampilkan semua `rental` termasuk lepas kunci (`LEFT JOIN sopir` + `COALESCE(nama_sopir, 'Lepas Kunci')`); cari `pelanggan` yang belum pernah menyewa; cari `mobil` yang belum pernah masuk `perawatan` |
| **Track 3: Agregasi & Reporting** (5 soal) | `COUNT`, `SUM`, `AVG`, `MIN/MAX`, `GROUP BY`, `HAVING`, *subquery/derived table* | Total omzet dan jumlah transaksi per `kategori_mobil` (kecualikan status `Dibatalkan`); mobil dengan total biaya perawatan > batas tertentu (`HAVING`); rekap pembayaran per `metode`; gabungkan total biaya rental dan total pembayaran tanpa *double-counting* |
| **Track 4: DML & Constraint** (5 soal) | `INSERT`, `UPDATE`, `DELETE`, pengujian `ENUM`, `UNIQUE`, `FK` | `INSERT` data pelanggan baru atau transaksi pembayaran `Pelunasan`; `UPDATE` status `mobil` menjadi `Perawatan` dan `harga_sewa_per_hari` untuk kategori tertentu (wajib pakai `WHERE`); `DELETE` riwayat perawatan tertentu; uji efek `ON DELETE RESTRICT` vs `CASCADE` |
| **Track 5: `CREATE VIEW` & Bedah 6 View** (5 soal bikin view + 1 modul inspeksi) | `CREATE OR REPLACE VIEW`, alias kolom, agregasi dalam view, query terhadap view | **Buat 5 View Baru:**<br>1. `v_armada_matic_tersedia` (mobil Matic tersedia + kategori)<br>2. `v_biaya_perawatan_mobil` (`LEFT JOIN` mobil → perawatan, hitung jumlah servis & total biaya)<br>3. `v_kinerja_petugas` (rekap transaksi & nilai sewa per petugas + role)<br>4. `v_omzet_per_kategori` (jumlah unit, jumlah sewa non-batal, total omzet per kategori)<br>5. `v_rekap_pembayaran_metode` (grouping per `metode` & `jenis`, `COUNT` & `SUM`)<br>**Sub-Mode Bedah 6 View Bawaan:** Inspeksi kode SQL asli dari 6 view bawaan dan latihan memfilter hasilnya (misal cari tagihan `Belum Lunas` dari `v_tagihan_pembayaran_rental`) |

### 4.3 Result-Based Auto-Grader

Validasi tidak boleh membandingkan string SQL secara mentah, melainkan berbasis **hasil eksekusi aktual**:

* **Grading `SELECT`:** Menjalankan query user dan query referensi pada *clean snapshot* (salinan DB in-memory yang identik) lalu membandingkan kesesuaian jumlah kolom, nama alias (jika disyaratkan), jumlah baris, dan nilai tiap sel (toleransi pembulatan `0.01` untuk angka desimal). Urutan baris hanya diperiksa ketat apabila soal secara eksplisit meminta `ORDER BY`.
* **Grading `DML` (`INSERT` / `UPDATE` / `DELETE`):** Menjalankan query user pada DB, kemudian menjalankan `assertionQuery` untuk memverifikasi baris baru/terubah serta `affectedRows` sesuai target. Perubahan tetap disimpan di IndexedDB workspace user setelah lolos (atau bisa di-reset).
* **Grading `CREATE VIEW`:**
  1. Memverifikasi entri baru muncul di `sqlite_master` dengan `type = 'view'` dan nama sesuai permintaan soal.
  2. Menjalankan `SELECT * FROM <nama_view>` lalu membandingkan nama kolom dan seluruh barisnya terhadap output view referensi.
  3. Memicu *live refresh* pada panel Schema Sidebar agar view buatan user langsung terlihat.
* **Feedback Error yang Jelas:** Jika jawaban belum tepat, tampilkan ringkasan *diff* spesifik (misalnya *"Jumlah baris kamu 8, seharusnya 10 — cek apakah kamu memakai `INNER JOIN` pada `id_sopir` yang bernilai `NULL`"*).

### 4.4 Query Execution Breakdown (Opsional / Toggle)

Untuk query `SELECT`, sediakan tab **Alur Eksekusi** di samping tab **Hasil Tabel** yang memvisualisasikan urutan logis SQL secara bertahap (`FROM` → `JOIN` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT` → `ORDER BY` → `LIMIT`) beserta perkiraan jumlah baris per tahap. Ini membantu tim menjelaskan cara kerja query saat sesi tanya jawab dosen.

### 4.5 Tiga Mode Kerja & Manajemen State

1. **Drill Mode (Default):** Mengerjakan 5 track secara berurutan dengan akses 3-tier Hint, penjelasan solusi, dan *autocomplete* aktif.
2. **Live-Scripting Exam Mode:**
   * User memilih durasi timer (misal 3 menit/soal atau 15 menit untuk 5 soal acak lintas track).
   * *Autocomplete* editor dan tombol *Hint* **otomatis dimatikan** untuk mensimulasikan tekanan presentasi.
   * Menampilkan skor akhir, durasi pengerjaan per soal, dan daftar soal yang gagal untuk diulang.
3. **Free Sandbox Mode:** Editor bebas tanpa batasan soal, dilengkapi *Query History* lokal dan tombol *Reset DB* instan.

### 4.6 Tracking Progres Tim (100% Statis)

* Saat pertama kali membuka app, user cukup mengisi **Nama Panggilan** (disimpan di `localStorage`, bisa diganti kapan saja tanpa login).
* Progres centang per soal, skor tertinggi *Exam Mode*, dan *save state* DB tersimpan otomatis di browser masing-masing.
* **Tombol "Copy Ringkasan Progres":** Menghasilkan teks ringkas terformat siap tempel ke grup WhatsApp/Discord tim:

```text
[SQL Prep - rental_mobil] Rian
Progres: 21/26 soal selesai (81%)
- Track 1 (Read): 5/5 | Track 2 (JOIN): 6/6 | Track 3 (Agregasi): 4/5
- Track 4 (DML): 3/5 | Track 5 (VIEW): 3/5
Skor Exam Terakhir: 4/5 (11m 24s)
```

## 5. Arahan Desain UI/UX

* **Gaya Visual:** *Editorial developer workspace* yang tajam, minimalis, dan fungsional—hindari tampilan template generik atau gradien mencolok. Gunakan palet warna netral hangat/slate dengan kontras tinggi (dukungan Light/Dark mode) serta pembedaan warna halus untuk status (`Pass` hijau emerald, `Fail` merah rose, `Warning` amber).
* **Tipografi:** Font sans-serif bersih untuk antarmuka (`Plus Jakarta Sans` atau `Inter` via `next/font/google`) dipadukan dengan `JetBrains Mono` untuk SQL Editor, nama kolom, dan hasil tabel angka (aktifkan `tabular-nums` agar nominal rupiah dan ID sejajar rapi).
* **Layout Split-Screen (Desktop-First):**
  * **Top Bar (52px):** Logo/judul app, switcher 3 Mode (*Drill* / *Exam* / *Sandbox*), indikator status DB (*Saved in Browser* + tombol **Reset DB**), tombol **Mini-ERD**, dan **Copy Progres**.
  * **Panel Kiri (~280px, resizable/collapsible):** Tab *Skenario* (daftar 5 track + indikator selesai) dan Tab *Skema DB* (3 klaster tabel + Views + Quick Peek).
  * **Panel Kanan Atas:** Deskripsi soal (dengan tombol Hint bertingkat di Drill Mode atau countdown timer di Exam Mode) + SQL Editor (`Cmd/Ctrl + Enter` untuk *Run*, `Cmd/Ctrl + Shift + Enter` untuk *Submit & Grade*).
  * **Panel Kanan Bawah:** Tab *Hasil Query* (tabel scrollable dengan badge `NULL` eksplisit dan jumlah baris + waktu eksekusi ms), Tab *Diff/Grading*, dan Tab *Alur Eksekusi*.

## 6. Instruksi Eksekusi Khusus untuk Agent (Antigravity + MCP)

> **Catatan untuk Agent Antigravity:** Ikuti urutan langkah berikut secara ketat sebelum mulai menulis komponen UI.

1. **Inspeksi Database via MCP (Wajib Pertama):**
   * Hubungkan ke database MySQL `rental_mobil` melalui tool MCP yang tersedia.
   * Jalankan `SHOW TABLES;` dan `SHOW FULL TABLES;` untuk memverifikasi seluruh 9 tabel dan 6 view.
   * Jalankan `SHOW CREATE TABLE` pada seluruh 9 tabel dan `SHOW CREATE VIEW` pada 6 view.
   * Ambil seluruh baris data aktual (`SELECT * FROM <tabel>`) dari ke-9 tabel.
2. **Audit & Penyiapan Data Seed (`src/data/seed.sql`):**
   * Konversi struktur tabel, constraint, `CHECK` (pengganti `ENUM`), dan 6 view ke format kompatibel `sql.js` sesuai Bagian 3.1.
   * Masukkan seluruh data aktual dari MCP ke dalam `seed.sql` dengan urutan `INSERT` yang mematuhi ketergantungan Foreign Key: `kategori_mobil` → `petugas` → `pelanggan` → `sopir` → `mobil` → `perawatan` → `rental` → `pembayaran` → `pengembalian`.
   * **Cek Edge Case Data:** Pastikan dataset memiliki minimal: (a) 1 transaksi `rental` dengan `id_sopir = NULL` (lepas kunci), (b) 1 `pelanggan` yang belum memiliki transaksi, (c) 1 `mobil` yang belum pernah masuk `perawatan` atau sedang berstatus `Perawatan`, (d) 1 `rental` dengan status `Dibatalkan`, dan (e) 1 `pengembalian` dengan `denda > 0`. Jika ada *edge case* yang belum ada di data MCP, tambahkan catatan di `README.md` atau lengkapi 1–2 baris dummy realistis yang konsisten agar seluruh soal `LEFT JOIN` dan `VIEW` menghasilkan data bermakna.
3. **Generasi & Verifikasi Skenario (`src/data/scenarios.ts`):**
   * Buat minimal 26 skenario yang tersebar di 5 Track (sesuai Bagian 4.2), menggunakan nilai filter nyata yang **terbukti ada** di `seed.sql` (misal nama merek mobil, rentang tanggal, atau nominal denda yang benar-benar cocok dengan isi data).
   * Tulis skrip verifikasi singkat (Node.js + `sql.js`) saat proses build untuk mengeksekusi seluruh 26 `referenceQuery` / `assertionQuery` terhadap `seed.sql` + `mysqlShim.ts`, dan pastikan **100% skenario lulus test** tanpa error SQL sebelum build selesai.
4. **Build & Final Check (Next.js Static Export):**
   * Pastikan komponen workspace SQL dimuat dengan `'use client'` dan tanpa SSR agar inisialisasi `sql.js` & IndexedDB tidak error saat `next build`.
   * Pastikan file `sql-wasm.wasm` tersedia di `public/wasm/sql-wasm.wasm` dan `next.config` sudah dikonfigurasi dengan `output: 'export'`.
   * Verifikasi fitur IndexedDB auto-save, tombol **Reset DB**, *Shim* `CREATE OR REPLACE VIEW`, refresh otomatis daftar View di sidebar, dan `npm run build` menghasilkan folder `out/` bersih tanpa error TypeScript.