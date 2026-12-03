import type { Scenario, TrackMeta } from '@/types/studio';

export const TRACKS: TrackMeta[] = [
  {
    id: 'track-1',
    shortLabel: 'Track 1 (Read)',
    title: 'Track 1: Fundamental Read',
    focus: 'SELECT, WHERE, IN, BETWEEN, LIKE, ORDER BY, LIMIT',
  },
  {
    id: 'track-2',
    shortLabel: 'Track 2 (JOIN)',
    title: 'Track 2: Relasi & Jebakan JOIN',
    focus: 'INNER JOIN, Multi-Table JOIN, LEFT JOIN, IS NULL, COALESCE',
  },
  {
    id: 'track-3',
    shortLabel: 'Track 3 (Agregasi)',
    title: 'Track 3: Agregasi & Reporting',
    focus: 'COUNT, SUM, AVG, GROUP BY, HAVING, Subquery Anti Double-Counting',
  },
  {
    id: 'track-4',
    shortLabel: 'Track 4 (DML)',
    title: 'Track 4: DML & Constraint',
    focus: 'INSERT, UPDATE, DELETE, Validasi ENUM, UNIQUE, ON DELETE CASCADE',
  },
  {
    id: 'track-5',
    shortLabel: 'Track 5 (VIEW)',
    title: 'Track 5: CREATE VIEW & Bedah 6 View',
    focus: 'CREATE OR REPLACE VIEW, Alias Kolom, Agregasi View & Audit View Bawaan',
  },
];

export const SCENARIOS: Scenario[] = [
  // ==========================================================================
  // TRACK 1: FUNDAMENTAL READ (5 Soal)
  // ==========================================================================
  {
    id: 't1-01',
    trackId: 'track-1',
    order: 1,
    title: '3 Armada Matic Termurah yang Siap Jalan',
    lecturerPrompt:
      "Calon penyewa mencari 3 mobil bertransmisi `'Matic'` yang statusnya sedang `'Tersedia'` dengan tarif sewa harian paling murah. Tampilkan kolom `id_mobil`, `plat_nomor`, `merek`, `tipe`, dan `harga_sewa_per_hari`. Urutkan dari `harga_sewa_per_hari` termurah (jika sama, urutkan `id_mobil ASC`) dan batasi hanya 3 baris teratas.",
    difficulty: 'Dasar',
    category: 'SELECT',
    concepts: ['SELECT', 'WHERE', 'AND', 'ORDER BY', 'LIMIT'],
    strictColumnNames: true,
    checkOrder: true,
    referenceQuery: `SELECT id_mobil, plat_nomor, merek, tipe, harga_sewa_per_hari
FROM mobil
WHERE transmisi = 'Matic' AND status = 'Tersedia'
ORDER BY harga_sewa_per_hari ASC, id_mobil ASC
LIMIT 3;`,
    hints: [
      "Gunakan tabel `mobil`. Kolom filter: `transmisi` (`'Matic'`) dan `status` (`'Tersedia'`).",
      'Susun klausa `WHERE transmisi = ... AND status = ...` lalu `ORDER BY harga_sewa_per_hari ASC, id_mobil ASC LIMIT 3`.',
      "SELECT id_mobil, plat_nomor, merek, tipe, harga_sewa_per_hari FROM mobil WHERE transmisi = 'Matic' AND status = 'Tersedia' ORDER BY harga_sewa_per_hari ASC, id_mobil ASC LIMIT 3;",
    ],
    explanation:
      'Menggabungkan dua kondisi filter ENUM (`transmisi` dan `status`) sebelum mengurutkan numerik `harga_sewa_per_hari` secara menaik dan memangkas 3 baris teratas dengan `LIMIT 3` (Agya 280rb, Brio 300rb, Ignis 320rb).',
    commonTrap: 'Lupa memfilter `status = \'Tersedia\'` atau salah mengurutkan `DESC` alih-alih `ASC`.',
  },
  {
    id: 't1-02',
    trackId: 'track-1',
    order: 2,
    title: 'Pencarian Pelanggan Area Depok & Bogor',
    lecturerPrompt:
      "Tim operasional ingin menghubungi pelanggan yang berdomisili di kota **Depok** atau **Bogor** berdasarkan teks pada kolom `alamat`. Tampilkan `id_pelanggan`, `nama_pelanggan`, `alamat`, dan `no_telp` urut berdasarkan `id_pelanggan ASC`.",
    difficulty: 'Dasar',
    category: 'SELECT',
    concepts: ['SELECT', 'WHERE', 'LIKE', 'OR', 'ORDER BY'],
    strictColumnNames: true,
    checkOrder: true,
    referenceQuery: `SELECT id_pelanggan, nama_pelanggan, alamat, no_telp
FROM pelanggan
WHERE alamat LIKE '%Depok%' OR alamat LIKE '%Bogor%'
ORDER BY id_pelanggan ASC;`,
    hints: [
      'Baca dari tabel `pelanggan` dan periksa pola string di kolom `alamat`.',
      "Gunakan operator wildcard `alamat LIKE '%Depok%' OR alamat LIKE '%Bogor%'` lalu urutkan `id_pelanggan ASC`.",
      "SELECT id_pelanggan, nama_pelanggan, alamat, no_telp FROM pelanggan WHERE alamat LIKE '%Depok%' OR alamat LIKE '%Bogor%' ORDER BY id_pelanggan ASC;",
    ],
    explanation:
      'Operator `LIKE` dengan wildcard `%...%` mencocokkan nama kota di bagian akhir maupun tengah alamat tanpa bergantung pada format jalan di depannya.',
    commonTrap: 'Memakai `=` alih-alih `LIKE`, atau memakai `AND` sehingga tidak ada baris yang cocok.',
  },
  {
    id: 't1-03',
    trackId: 'track-1',
    order: 3,
    title: 'Rekap Transaksi Selesai Bulan Oktober 2026',
    lecturerPrompt:
      "Tampilkan seluruh transaksi `rental` yang memiliki `tanggal_mulai` di bulan **Oktober 2026** (`'2026-10-01'` sampai `'2026-10-31'`) dan berstatus `'Selesai'`. Tampilkan kolom `id_rental`, `id_pelanggan`, `id_mobil`, `tanggal_mulai`, `lama_sewa`, dan `total_biaya`, urut dari `tanggal_mulai ASC` dan `id_rental ASC`.",
    difficulty: 'Dasar',
    category: 'SELECT',
    concepts: ['BETWEEN', 'WHERE', 'AND', 'ORDER BY'],
    strictColumnNames: true,
    checkOrder: true,
    referenceQuery: `SELECT id_rental, id_pelanggan, id_mobil, tanggal_mulai, lama_sewa, total_biaya
FROM rental
WHERE tanggal_mulai BETWEEN '2026-10-01' AND '2026-10-31'
  AND status = 'Selesai'
ORDER BY tanggal_mulai ASC, id_rental ASC;`,
    hints: [
      'Gunakan tabel `rental` dengan kolom `tanggal_mulai` dan `status`.',
      "Pakai `tanggal_mulai BETWEEN '2026-10-01' AND '2026-10-31' AND status = 'Selesai'`.",
      "SELECT id_rental, id_pelanggan, id_mobil, tanggal_mulai, lama_sewa, total_biaya FROM rental WHERE tanggal_mulai BETWEEN '2026-10-01' AND '2026-10-31' AND status = 'Selesai' ORDER BY tanggal_mulai ASC, id_rental ASC;",
    ],
    explanation:
      '`BETWEEN` bersifat inklusif (mencakup tanggal awal dan akhir). Filter tambahan `status = \'Selesai\'` penting karena ada transaksi Oktober (#39) yang berstatus `\'Dibatalkan\'`.',
    commonTrap: "Lupa menyaring `status = 'Selesai'` sehingga rental #39 yang dibatalkan ikut terbawa.",
  },
  {
    id: 't1-04',
    trackId: 'track-1',
    order: 4,
    title: 'Seleksi Mobil Keluarga Merek Jepang <= 1 Juta',
    lecturerPrompt:
      "Filter daftar `mobil` dari merek `'Toyota'`, `'Honda'`, atau `'Mitsubishi'` yang memiliki `kapasitas_penumpang >= 7` dan `harga_sewa_per_hari <= 1000000`. Tampilkan `plat_nomor`, `merek`, `tipe`, `kapasitas_penumpang`, `harga_sewa_per_hari`, dan `status`, urut dari `harga_sewa_per_hari DESC` lalu `plat_nomor ASC`.",
    difficulty: 'Dasar',
    category: 'SELECT',
    concepts: ['IN', 'Comparison Operators', 'ORDER BY'],
    strictColumnNames: true,
    checkOrder: true,
    referenceQuery: `SELECT plat_nomor, merek, tipe, kapasitas_penumpang, harga_sewa_per_hari, status
FROM mobil
WHERE merek IN ('Toyota', 'Honda', 'Mitsubishi')
  AND kapasitas_penumpang >= 7
  AND harga_sewa_per_hari <= 1000000
ORDER BY harga_sewa_per_hari DESC, plat_nomor ASC;`,
    hints: [
      'Semua kolom berada di tabel `mobil`: `merek`, `kapasitas_penumpang`, `harga_sewa_per_hari`.',
      "Gunakan `merek IN ('Toyota', 'Honda', 'Mitsubishi')` yang digabung `AND kapasitas_penumpang >= 7 AND harga_sewa_per_hari <= 1000000`.",
      "SELECT plat_nomor, merek, tipe, kapasitas_penumpang, harga_sewa_per_hari, status FROM mobil WHERE merek IN ('Toyota', 'Honda', 'Mitsubishi') AND kapasitas_penumpang >= 7 AND harga_sewa_per_hari <= 1000000 ORDER BY harga_sewa_per_hari DESC, plat_nomor ASC;",
    ],
    explanation:
      '`IN (...)` jauh lebih ringkas dan aman daripada deretan `OR` tanpa tanda kurung ketika digabung dengan klausa `AND` lainnya.',
    commonTrap: 'Menulis `OR` antar merek tanpa tanda kurung sehingga syarat kapasitas dan harga hanya menempel pada merek terakhir.',
  },
  {
    id: 't1-05',
    trackId: 'track-1',
    order: 5,
    title: 'Audit Pembayaran Cashless Minimal 1 Juta',
    lecturerPrompt:
      "Bagian keuangan meminta daftar pembayaran non-tunai melalui `'E-Wallet'` atau `'Kartu Debit'` dengan nominal `jumlah_bayar >= 1000000`. Tampilkan `id_pembayaran`, `id_rental`, `tanggal_bayar`, `metode`, `jenis`, dan `jumlah_bayar`, urutkan dari `jumlah_bayar DESC` kemudian `id_pembayaran ASC`.",
    difficulty: 'Dasar',
    category: 'SELECT',
    concepts: ['IN', 'WHERE', 'ORDER BY Multiple Columns'],
    strictColumnNames: true,
    checkOrder: true,
    referenceQuery: `SELECT id_pembayaran, id_rental, tanggal_bayar, metode, jenis, jumlah_bayar
FROM pembayaran
WHERE metode IN ('E-Wallet', 'Kartu Debit')
  AND jumlah_bayar >= 1000000
ORDER BY jumlah_bayar DESC, id_pembayaran ASC;`,
    hints: [
      'Gunakan tabel `pembayaran`. Perhatikan penulisan nilai ENUM `metode` yang peka spasi dan tanda hubung.',
      "Filter `WHERE metode IN ('E-Wallet', 'Kartu Debit') AND jumlah_bayar >= 1000000` lalu `ORDER BY jumlah_bayar DESC, id_pembayaran ASC`.",
      "SELECT id_pembayaran, id_rental, tanggal_bayar, metode, jenis, jumlah_bayar FROM pembayaran WHERE metode IN ('E-Wallet', 'Kartu Debit') AND jumlah_bayar >= 1000000 ORDER BY jumlah_bayar DESC, id_pembayaran ASC;",
    ],
    explanation:
      'Memastikan ketelitian penulisan nilai ENUM `\'E-Wallet\'` dan `\'Kartu Debit\'` serta pengurutan ganda saat ada nominal pembayaran yang bernilai sama.',
    commonTrap: "Salah mengetik `'Ewallet'` atau `'Debit'` (tidak cocok dengan nilai ENUM asli di skema).",
  },

  // ==========================================================================
  // TRACK 2: RELASI & JEBAKAN JOIN (6 Soal)
  // ==========================================================================
  {
    id: 't2-01',
    trackId: 'track-2',
    order: 1,
    title: 'Detail 4 Tabel Transaksi yang Sedang Berjalan',
    lecturerPrompt:
      "Tampilkan daftar penyewaan yang saat ini berstatus `'Berjalan'` lengkap dengan identitas pelanggan, unit mobil, dan kategorinya. Tampilkan kolom `id_rental`, `nama_pelanggan`, `merek`, `tipe`, `nama_kategori`, `tanggal_mulai`, `tanggal_selesai`, dan `total_biaya`. Urutkan berdasarkan `id_rental ASC`.",
    difficulty: 'Menengah',
    category: 'SELECT',
    concepts: ['INNER JOIN', 'Multi-Table JOIN (4 Tabel)', 'WHERE'],
    strictColumnNames: true,
    checkOrder: true,
    referenceQuery: `SELECT
  r.id_rental,
  pl.nama_pelanggan,
  m.merek,
  m.tipe,
  k.nama_kategori,
  r.tanggal_mulai,
  r.tanggal_selesai,
  r.total_biaya
FROM rental r
JOIN pelanggan pl ON r.id_pelanggan = pl.id_pelanggan
JOIN mobil m ON r.id_mobil = m.id_mobil
JOIN kategori_mobil k ON m.id_kategori = k.id_kategori
WHERE r.status = 'Berjalan'
ORDER BY r.id_rental ASC;`,
    hints: [
      'Hubungkan 4 tabel: `rental` → `pelanggan` (`id_pelanggan`), `rental` → `mobil` (`id_mobil`), lalu `mobil` → `kategori_mobil` (`id_kategori`).',
      "Gunakan alias tabel pada kolom `r.status = 'Berjalan'` karena baik `rental` maupun `mobil` sama-sama punya kolom bernama `status`.",
      "SELECT r.id_rental, pl.nama_pelanggan, m.merek, m.tipe, k.nama_kategori, r.tanggal_mulai, r.tanggal_selesai, r.total_biaya FROM rental r JOIN pelanggan pl ON r.id_pelanggan = pl.id_pelanggan JOIN mobil m ON r.id_mobil = m.id_mobil JOIN kategori_mobil k ON m.id_kategori = k.id_kategori WHERE r.status = 'Berjalan' ORDER BY r.id_rental ASC;",
    ],
    explanation:
      'Semua FK (`id_pelanggan`, `id_mobil`, `id_kategori`) bersifat `NOT NULL`, sehingga `INNER JOIN` aman digunakan. Kualifikasi `r.status` mencegah error *ambiguous column name* terhadap `m.status`.',
    commonTrap: 'Menulis `WHERE status = \'Berjalan\'` tanpa prefix `r.` sehingga bentrok (ambiguous) dengan kolom `mobil.status`.',
  },
  {
    id: 't2-02',
    trackId: 'track-2',
    order: 2,
    title: 'Jebakan Lepas Kunci: Tampilkan Seluruh 40 Rental',
    lecturerPrompt:
      "Dosen meminta daftar **seluruh transaksi** di tabel `rental` (seluruh 40 baris) beserta nama penyewa, nama mobil gabungan, dan nama sopir. Jika transaksi tidak memakai sopir (`id_sopir IS NULL`), tampilkan teks `'Lepas Kunci'`. Gunakan nama kolom persis: `id_rental`, `nama_pelanggan`, `unit_mobil` (`CONCAT(merek, ' ', tipe)`), `layanan_sopir`, dan `status`. Urutkan `id_rental ASC`.",
    difficulty: 'Menengah',
    category: 'SELECT',
    concepts: ['LEFT JOIN', 'COALESCE', 'CONCAT', 'Nullable FK'],
    strictColumnNames: true,
    checkOrder: true,
    referenceQuery: `SELECT
  r.id_rental,
  pl.nama_pelanggan,
  CONCAT(m.merek, ' ', m.tipe) AS unit_mobil,
  COALESCE(s.nama_sopir, 'Lepas Kunci') AS layanan_sopir,
  r.status
FROM rental r
JOIN pelanggan pl ON r.id_pelanggan = pl.id_pelanggan
JOIN mobil m ON r.id_mobil = m.id_mobil
LEFT JOIN sopir s ON r.id_sopir = s.id_sopir
ORDER BY r.id_rental ASC;`,
    hints: [
      'Kolom `rental.id_sopir` boleh `NULL` (ada 18 transaksi lepas kunci). Jangan gunakan `INNER JOIN` ke tabel `sopir`.',
      "Gunakan `LEFT JOIN sopir s ON r.id_sopir = s.id_sopir` dan bungkus nama sopir dengan `COALESCE(s.nama_sopir, 'Lepas Kunci') AS layanan_sopir`.",
      "SELECT r.id_rental, pl.nama_pelanggan, CONCAT(m.merek, ' ', m.tipe) AS unit_mobil, COALESCE(s.nama_sopir, 'Lepas Kunci') AS layanan_sopir, r.status FROM rental r JOIN pelanggan pl ON r.id_pelanggan = pl.id_pelanggan JOIN mobil m ON r.id_mobil = m.id_mobil LEFT JOIN sopir s ON r.id_sopir = s.id_sopir ORDER BY r.id_rental ASC;",
    ],
    explanation:
      'Karena `rental.id_sopir` bernilai `NULL` pada 18 transaksi lepas kunci, `INNER JOIN` akan membuang 18 baris tersebut (hanya tersisa 22 baris). `LEFT JOIN` menjaga ke-40 baris utuh dan `COALESCE` mengganti `NULL` menjadi label bisnis yang rapi.',
    commonTrap: 'Memakai `JOIN sopir` biasa sehingga hanya muncul 22 baris dan seluruh transaksi lepas kunci hilang.',
  },
  {
    id: 't2-03',
    trackId: 'track-2',
    order: 3,
    title: 'Mencari Pelanggan yang Belum Pernah Menyewa',
    lecturerPrompt:
      'Temukan data pelanggan yang sudah terdaftar di tabel `pelanggan`, tetapi **belum pernah** tercatat memiliki transaksi apa pun di tabel `rental`. Tampilkan kolom `id_pelanggan`, `nama_pelanggan`, `no_telp`, dan `email`, urut `id_pelanggan ASC`.',
    difficulty: 'Menengah',
    category: 'SELECT',
    concepts: ['LEFT JOIN', 'IS NULL (Anti-Join)'],
    strictColumnNames: true,
    checkOrder: true,
    referenceQuery: `SELECT
  pl.id_pelanggan,
  pl.nama_pelanggan,
  pl.no_telp,
  pl.email
FROM pelanggan pl
LEFT JOIN rental r ON pl.id_pelanggan = r.id_pelanggan
WHERE r.id_rental IS NULL
ORDER BY pl.id_pelanggan ASC;`,
    hints: [
      'Mulai dari `pelanggan pl` di sisi kiri lalu `LEFT JOIN` ke `rental r`.',
      'Pelanggan tanpa transaksi akan menghasilkan kolom `r.id_rental` bernilai `NULL`. Saring dengan `WHERE r.id_rental IS NULL`.',
      'SELECT pl.id_pelanggan, pl.nama_pelanggan, pl.no_telp, pl.email FROM pelanggan pl LEFT JOIN rental r ON pl.id_pelanggan = r.id_pelanggan WHERE r.id_rental IS NULL ORDER BY pl.id_pelanggan ASC;',
    ],
    explanation:
      'Pola *LEFT Anti-Join* (`LEFT JOIN ... WHERE pk_kanan IS NULL`) adalah cara paling standar di MySQL untuk menemukan entitas master yang belum punya relasi anak (Lestari Handayani #14 & Bagus Setiawan #15).',
    commonTrap: 'Menulis `WHERE r.id_rental = NULL` (di SQL perbandingan dengan NULL wajib memakai `IS NULL`, bukan `= NULL`).',
  },
  {
    id: 't2-04',
    trackId: 'track-2',
    order: 4,
    title: 'Armada yang Belum Pernah Masuk Bengkel Perawatan',
    lecturerPrompt:
      'Tampilkan daftar unit `mobil` yang **belum pernah** memiliki riwayat servis di tabel `perawatan`. Tampilkan kolom `id_mobil`, `plat_nomor`, `merek`, `tipe`, `tahun`, dan `status`, urut `id_mobil ASC`.',
    difficulty: 'Menengah',
    category: 'SELECT',
    concepts: ['LEFT JOIN', 'IS NULL (Anti-Join)'],
    strictColumnNames: true,
    checkOrder: true,
    referenceQuery: `SELECT
  m.id_mobil,
  m.plat_nomor,
  m.merek,
  m.tipe,
  m.tahun,
  m.status
FROM mobil m
LEFT JOIN perawatan p ON m.id_mobil = p.id_mobil
WHERE p.id_perawatan IS NULL
ORDER BY m.id_mobil ASC;`,
    hints: [
      'Pasangkan `mobil m` dengan `perawatan p` melalui `id_mobil`.',
      'Gunakan `LEFT JOIN perawatan p ON m.id_mobil = p.id_mobil` lalu filter `WHERE p.id_perawatan IS NULL`.',
      'SELECT m.id_mobil, m.plat_nomor, m.merek, m.tipe, m.tahun, m.status FROM mobil m LEFT JOIN perawatan p ON m.id_mobil = p.id_mobil WHERE p.id_perawatan IS NULL ORDER BY m.id_mobil ASC;',
    ],
    explanation:
      'Menghasilkan 4 unit terbaru (Wuling Air EV, Toyota Alphard, Mercedes-Benz E300, dan Honda HR-V) yang belum memiliki baris terkait di tabel `perawatan`.',
    commonTrap: 'Memfilter `m.status <> \'Perawatan\'` padahal banyak mobil berstatus `Tersedia` yang dulu pernah servis berkala.',
  },
  {
    id: 't2-05',
    trackId: 'track-2',
    order: 5,
    title: 'Audit Pengembalian Mobil yang Mengalami Kerusakan',
    lecturerPrompt:
      "Tampilkan laporan berita acara `pengembalian` yang kondisi mobilnya `'Rusak Ringan'` atau `'Rusak Berat'`. Gabungkan agar menampilkan `id_pengembalian`, `id_rental`, `nama_pelanggan`, `nama_petugas` (petugas pemeriksa pengembalian), `kondisi_mobil`, `jumlah_hari_telat`, dan `denda`. Urutkan dari `denda DESC` lalu `id_pengembalian ASC`.",
    difficulty: 'Menengah',
    category: 'SELECT',
    concepts: ['Multi-Table JOIN', 'FK Disambiguation', 'IN', 'ORDER BY'],
    strictColumnNames: true,
    checkOrder: true,
    referenceQuery: `SELECT
  pg.id_pengembalian,
  pg.id_rental,
  pl.nama_pelanggan,
  pt.nama_petugas,
  pg.kondisi_mobil,
  pg.jumlah_hari_telat,
  pg.denda
FROM pengembalian pg
JOIN rental r ON pg.id_rental = r.id_rental
JOIN pelanggan pl ON r.id_pelanggan = pl.id_pelanggan
JOIN petugas pt ON pg.id_petugas = pt.id_petugas
WHERE pg.kondisi_mobil IN ('Rusak Ringan', 'Rusak Berat')
ORDER BY pg.denda DESC, pg.id_pengembalian ASC;`,
    hints: [
      'Perhatikan relasi petugas: baik `rental` maupun `pengembalian` memiliki kolom `id_petugas` yang berbeda peran.',
      'Untuk petugas pemeriksa pengembalian, hubungkan `JOIN petugas pt ON pg.id_petugas = pt.id_petugas` (bukan `r.id_petugas`).',
      "SELECT pg.id_pengembalian, pg.id_rental, pl.nama_pelanggan, pt.nama_petugas, pg.kondisi_mobil, pg.jumlah_hari_telat, pg.denda FROM pengembalian pg JOIN rental r ON pg.id_rental = r.id_rental JOIN pelanggan pl ON r.id_pelanggan = pl.id_pelanggan JOIN petugas pt ON pg.id_petugas = pt.id_petugas WHERE pg.kondisi_mobil IN ('Rusak Ringan', 'Rusak Berat') ORDER BY pg.denda DESC, pg.id_pengembalian ASC;",
    ],
    explanation:
      'Menguji ketelitian membaca skema: `rental.id_petugas` adalah staf pembuat booking, sedangkan `pengembalian.id_petugas` adalah staf pemeriksa fisik mobil saat dikembalikan.',
    commonTrap: 'Salah menghubungkan `petugas` ke `r.id_petugas` alih-alih `pg.id_petugas`.',
  },
  {
    id: 't2-06',
    trackId: 'track-2',
    order: 6,
    title: 'Sopir Siaga yang Belum Pernah Mendapat Trip',
    lecturerPrompt:
      "Cari data `sopir` yang berstatus `'Tersedia'` namun **belum pernah** ditugaskan pada transaksi `rental` mana pun sejak terdaftar. Tampilkan `id_sopir`, `nama_sopir`, `no_sim`, dan `tarif_per_hari`, urut `id_sopir ASC`.",
    difficulty: 'Menengah',
    category: 'SELECT',
    concepts: ['LEFT JOIN', 'IS NULL', 'WHERE'],
    strictColumnNames: true,
    checkOrder: true,
    referenceQuery: `SELECT
  s.id_sopir,
  s.nama_sopir,
  s.no_sim,
  s.tarif_per_hari
FROM sopir s
LEFT JOIN rental r ON s.id_sopir = r.id_sopir
WHERE s.status = 'Tersedia'
  AND r.id_rental IS NULL
ORDER BY s.id_sopir ASC;`,
    hints: [
      'Mulai dari `sopir s` dan lakukan `LEFT JOIN` ke `rental r` pada `id_sopir`.',
      "Saring dengan `WHERE s.status = 'Tersedia' AND r.id_rental IS NULL`.",
      "SELECT s.id_sopir, s.nama_sopir, s.no_sim, s.tarif_per_hari FROM sopir s LEFT JOIN rental r ON s.id_sopir = r.id_sopir WHERE s.status = 'Tersedia' AND r.id_rental IS NULL ORDER BY s.id_sopir ASC;",
    ],
    explanation:
      'Menemukan sopir #10 (Taufik Hidayat) yang belum pernah tercatat pada kolom `rental.id_sopir`.',
    commonTrap: 'Menaruh filter di tempat yang salah atau lupa mengkualifikasi `s.status` (karena `rental` juga punya kolom `status`).',
  },

  // ==========================================================================
  // TRACK 3: AGREGASI & REPORTING (5 Soal)
  // ==========================================================================
  {
    id: 't3-01',
    trackId: 'track-3',
    order: 1,
    title: 'Total Omzet & Frekuensi Sewa Seluruh Kategori Mobil',
    lecturerPrompt:
      "Buat laporan performa untuk **seluruh 10 kategori mobil** (termasuk kategori yang belum punya transaksi sewa). Hitung `jumlah_transaksi` dan `total_omzet` dari transaksi `rental` dengan **mengecualikan** status `'Dibatalkan'`. Tampilkan kolom persis: `nama_kategori`, `jumlah_transaksi`, dan `total_omzet`. Urutkan dari `total_omzet DESC`, lalu `nama_kategori ASC`.",
    difficulty: 'Menengah',
    category: 'SELECT',
    concepts: ['LEFT JOIN', 'GROUP BY', 'Conditional Aggregation / ON Filter', 'COALESCE'],
    strictColumnNames: true,
    checkOrder: true,
    referenceQuery: `SELECT
  k.nama_kategori,
  COUNT(r.id_rental) AS jumlah_transaksi,
  COALESCE(SUM(r.total_biaya), 0) AS total_omzet
FROM kategori_mobil k
LEFT JOIN mobil m ON k.id_kategori = m.id_kategori
LEFT JOIN rental r ON m.id_mobil = r.id_mobil AND r.status <> 'Dibatalkan'
GROUP BY k.id_kategori, k.nama_kategori
ORDER BY total_omzet DESC, k.nama_kategori ASC;`,
    hints: [
      'Mulai dari `kategori_mobil k` lalu gunakan `LEFT JOIN` ke `mobil m` dan `LEFT JOIN` ke `rental r` agar kategori dengan 0 sewa (`Crossover`) tetap tampil.',
      "Taruh syarat `AND r.status <> 'Dibatalkan'` di dalam klausa `ON` pada `LEFT JOIN rental` (atau gunakan `CASE WHEN` di dalam `COUNT`/`SUM`), jangan di `WHERE` karena `WHERE r.status <> 'Dibatalkan'` akan menghapus baris `NULL` milik Crossover.",
      "SELECT k.nama_kategori, COUNT(r.id_rental) AS jumlah_transaksi, COALESCE(SUM(r.total_biaya), 0) AS total_omzet FROM kategori_mobil k LEFT JOIN mobil m ON k.id_kategori = m.id_kategori LEFT JOIN rental r ON m.id_mobil = r.id_mobil AND r.status <> 'Dibatalkan' GROUP BY k.id_kategori, k.nama_kategori ORDER BY total_omzet DESC, k.nama_kategori ASC;",
    ],
    explanation:
      'Menempatkan `r.status <> \'Dibatalkan\'` di klausa `ON` menjaga sifat `LEFT JOIN` tetap utuh sehingga ke-10 kategori tampil lengkap (Crossover = 0 transaksi, omzet 0), sementara 2 transaksi batal tidak ikut dihitung.',
    commonTrap: "Menulis `WHERE r.status <> 'Dibatalkan'` sesudah `LEFT JOIN` — ini mengubah `LEFT JOIN` menjadi `INNER JOIN` dan menghilangkan kategori Crossover.",
  },
  {
    id: 't3-02',
    trackId: 'track-3',
    order: 2,
    title: 'Armada dengan Akumulasi Biaya Perawatan > Rp 1,5 Juta',
    lecturerPrompt:
      'Manajemen ingin mengevaluasi mobil yang menguras biaya bengkel cukup besar, yaitu unit yang total akumulasi `biaya` di tabel `perawatan` **lebih dari `1500000`**. Tampilkan kolom persis: `id_mobil`, `plat_nomor`, `merek`, `tipe`, `frekuensi_servis`, dan `total_biaya_servis`. Urutkan dari `total_biaya_servis DESC`.',
    difficulty: 'Menengah',
    category: 'SELECT',
    concepts: ['JOIN', 'GROUP BY', 'HAVING', 'COUNT & SUM'],
    strictColumnNames: true,
    checkOrder: true,
    referenceQuery: `SELECT
  m.id_mobil,
  m.plat_nomor,
  m.merek,
  m.tipe,
  COUNT(p.id_perawatan) AS frekuensi_servis,
  SUM(p.biaya) AS total_biaya_servis
FROM mobil m
JOIN perawatan p ON m.id_mobil = p.id_mobil
GROUP BY m.id_mobil, m.plat_nomor, m.merek, m.tipe
HAVING SUM(p.biaya) > 1500000
ORDER BY total_biaya_servis DESC;`,
    hints: [
      'Gabungkan `mobil m` dan `perawatan p`, lalu kelompokkan (`GROUP BY`) per mobil.',
      'Untuk menyaring hasil penjumlahan `SUM(p.biaya) > 1500000`, gunakan klausa `HAVING` (bukan `WHERE`).',
      'SELECT m.id_mobil, m.plat_nomor, m.merek, m.tipe, COUNT(p.id_perawatan) AS frekuensi_servis, SUM(p.biaya) AS total_biaya_servis FROM mobil m JOIN perawatan p ON m.id_mobil = p.id_mobil GROUP BY m.id_mobil, m.plat_nomor, m.merek, m.tipe HAVING SUM(p.biaya) > 1500000 ORDER BY total_biaya_servis DESC;',
    ],
    explanation:
      'Berbeda dari `WHERE p.biaya > 1500000` yang menyaring per nota bengkel (sehingga Honda Civic dengan 2 servis @850rb + @900rb = 1,75jt akan terlewat), `HAVING SUM(p.biaya) > 1500000` mengevaluasi total akumulasi per mobil setelah `GROUP BY`.',
    commonTrap: 'Menulis `WHERE p.biaya > 1500000` sehingga Honda Civic (total 1.750.000 dari dua kali servis) gagal terjaring.',
  },
  {
    id: 't3-03',
    trackId: 'track-3',
    order: 3,
    title: 'Rekap Penerimaan Kas per Metode Pembayaran',
    lecturerPrompt:
      'Buat ringkasan kas masuk dari tabel `pembayaran` yang dikelompokkan berdasarkan `metode`. Tampilkan kolom persis: `metode`, `jumlah_pembayaran` (banyaknya transaksi bayar), `rata_rata_bayar`, dan `total_penerimaan`. Urutkan dari `total_penerimaan DESC`.',
    difficulty: 'Dasar',
    category: 'SELECT',
    concepts: ['GROUP BY', 'COUNT', 'AVG', 'SUM', 'ORDER BY'],
    strictColumnNames: true,
    checkOrder: true,
    referenceQuery: `SELECT
  metode,
  COUNT(id_pembayaran) AS jumlah_pembayaran,
  ROUND(AVG(jumlah_bayar), 2) AS rata_rata_bayar,
  SUM(jumlah_bayar) AS total_penerimaan
FROM pembayaran
GROUP BY metode
ORDER BY total_penerimaan DESC;`,
    hints: [
      'Cukup gunakan tabel `pembayaran` dengan `GROUP BY metode`.',
      'Hitung `COUNT(id_pembayaran) AS jumlah_pembayaran`, `AVG(jumlah_bayar) AS rata_rata_bayar`, dan `SUM(jumlah_bayar) AS total_penerimaan`.',
      'SELECT metode, COUNT(id_pembayaran) AS jumlah_pembayaran, ROUND(AVG(jumlah_bayar), 2) AS rata_rata_bayar, SUM(jumlah_bayar) AS total_penerimaan FROM pembayaran GROUP BY metode ORDER BY total_penerimaan DESC;',
    ],
    explanation:
      'Mengelompokkan 79 baris pembayaran ke dalam 4 metode (`Transfer`, `Kartu Debit`, `E-Wallet`, `Tunai`) beserta metrik frekuensi, rata-rata, dan total penerimaan.',
    commonTrap: 'Lupa menyertakan alias kolom persis sesuai instruksi (`jumlah_pembayaran`, `rata_rata_bayar`, `total_penerimaan`).',
  },
  {
    id: 't3-04',
    trackId: 'track-3',
    order: 4,
    title: 'Anti Double-Counting: Cari Rental Selesai yang Masih Kurang Bayar',
    lecturerPrompt:
      "Temukan transaksi `rental` berstatus `'Selesai'` yang masih memiliki tunggakan (`total_tagihan > total_dibayar`), di mana `total_tagihan = r.total_biaya + COALESCE(pg.denda, 0)`. Tampilkan kolom persis: `id_rental`, `nama_pelanggan`, `total_tagihan`, `total_dibayar`, dan `sisa_tagihan`. Urutkan berdasarkan `id_rental ASC`.",
    difficulty: 'Mahir',
    category: 'SELECT',
    concepts: ['Derived Table / Subquery', 'Anti Fan-Out / Double-Counting', 'LEFT JOIN', 'COALESCE'],
    strictColumnNames: true,
    checkOrder: true,
    referenceQuery: `SELECT
  r.id_rental,
  pl.nama_pelanggan,
  (r.total_biaya + COALESCE(pg.denda, 0)) AS total_tagihan,
  COALESCE(pb.total_dibayar, 0) AS total_dibayar,
  (r.total_biaya + COALESCE(pg.denda, 0)) - COALESCE(pb.total_dibayar, 0) AS sisa_tagihan
FROM rental r
JOIN pelanggan pl ON r.id_pelanggan = pl.id_pelanggan
LEFT JOIN pengembalian pg ON r.id_rental = pg.id_rental
LEFT JOIN (
  SELECT id_rental, SUM(jumlah_bayar) AS total_dibayar
  FROM pembayaran
  GROUP BY id_rental
) pb ON r.id_rental = pb.id_rental
WHERE r.status = 'Selesai'
  AND (r.total_biaya + COALESCE(pg.denda, 0)) > COALESCE(pb.total_dibayar, 0)
ORDER BY r.id_rental ASC;`,
    hints: [
      'Ingat: `pengembalian` bersifat 1-to-1 ke `rental`, sedangkan `pembayaran` bersifat 1-to-many (DP, Pelunasan, Denda). Jangan me-SUM `r.total_biaya` setelah JOIN langsung ke `pembayaran`.',
      'Buat subquery (derived table) `SELECT id_rental, SUM(jumlah_bayar) AS total_dibayar FROM pembayaran GROUP BY id_rental` lalu `LEFT JOIN` ke `rental r`.',
      "SELECT r.id_rental, pl.nama_pelanggan, (r.total_biaya + COALESCE(pg.denda, 0)) AS total_tagihan, COALESCE(pb.total_dibayar, 0) AS total_dibayar, (r.total_biaya + COALESCE(pg.denda, 0)) - COALESCE(pb.total_dibayar, 0) AS sisa_tagihan FROM rental r JOIN pelanggan pl ON r.id_pelanggan = pl.id_pelanggan LEFT JOIN pengembalian pg ON r.id_rental = pg.id_rental LEFT JOIN (SELECT id_rental, SUM(jumlah_bayar) AS total_dibayar FROM pembayaran GROUP BY id_rental) pb ON r.id_rental = pb.id_rental WHERE r.status = 'Selesai' AND (r.total_biaya + COALESCE(pg.denda, 0)) > COALESCE(pb.total_dibayar, 0) ORDER BY r.id_rental ASC;",
    ],
    explanation:
      'Dengan mengakumulasi `pembayaran` per `id_rental` di dalam derived table terlebih dahulu, rasio baris kembali menjadi 1-to-1 terhadap `rental` sehingga nilai sewa dan denda tidak terduplikasi (menemukan #30 Nadia Putri kurang 1.050.000 & #32 Budi Santoso kurang 450.000).',
    commonTrap: 'Melakukan `SUM(r.total_biaya)` bersamaan dengan `JOIN pembayaran` tanpa subquery — jika ada 3 cicilan bayar, `total_biaya` ikut terlipat 3 kali.',
  },
  {
    id: 't3-05',
    trackId: 'track-3',
    order: 5,
    title: 'Pelanggan Prioritas (Minimal 3x Sewa Non-Batal)',
    lecturerPrompt:
      "Identifikasi pelanggan yang sudah melakukan **minimal 3 transaksi** `rental` dengan status selain `'Dibatalkan'`. Tampilkan kolom persis: `id_pelanggan`, `nama_pelanggan`, `jumlah_sewa`, dan `total_belanja`. Urutkan dari `total_belanja DESC`, lalu `id_pelanggan ASC`.",
    difficulty: 'Menengah',
    category: 'SELECT',
    concepts: ['JOIN', 'WHERE vs HAVING', 'GROUP BY', 'COUNT & SUM'],
    strictColumnNames: true,
    checkOrder: true,
    referenceQuery: `SELECT
  pl.id_pelanggan,
  pl.nama_pelanggan,
  COUNT(r.id_rental) AS jumlah_sewa,
  SUM(r.total_biaya) AS total_belanja
FROM pelanggan pl
JOIN rental r ON pl.id_pelanggan = r.id_pelanggan
WHERE r.status <> 'Dibatalkan'
GROUP BY pl.id_pelanggan, pl.nama_pelanggan
HAVING COUNT(r.id_rental) >= 3
ORDER BY total_belanja DESC, pl.id_pelanggan ASC;`,
    hints: [
      'Gabungkan `pelanggan pl` dan `rental r`, lalu buang baris batal di `WHERE r.status <> \'Dibatalkan\'` sebelum dikelompokkan.',
      'Kelompokkan `GROUP BY pl.id_pelanggan, pl.nama_pelanggan` dan saring kelompok dengan `HAVING COUNT(r.id_rental) >= 3`.',
      "SELECT pl.id_pelanggan, pl.nama_pelanggan, COUNT(r.id_rental) AS jumlah_sewa, SUM(r.total_biaya) AS total_belanja FROM pelanggan pl JOIN rental r ON pl.id_pelanggan = r.id_pelanggan WHERE r.status <> 'Dibatalkan' GROUP BY pl.id_pelanggan, pl.nama_pelanggan HAVING COUNT(r.id_rental) >= 3 ORDER BY total_belanja DESC, pl.id_pelanggan ASC;",
    ],
    explanation:
      'Memisahkan peran `WHERE` (membuang transaksi batal seperti milik Dimas Saputra #40 dan Fajar Nugroho #39 di level baris) dan `HAVING` (menyaring pelanggan yang frekuensi sewa bersihnya >= 3).',
    commonTrap: "Lupa `WHERE r.status <> 'Dibatalkan'` sehingga Dimas Saputra (2 selesai + 1 batal) ikut dihitung 3 transaksi.",
  },

  // ==========================================================================
  // TRACK 4: DML & CONSTRAINT (5 Soal)
  // ==========================================================================
  {
    id: 't4-01',
    trackId: 'track-4',
    order: 1,
    title: 'INSERT Registrasi Pelanggan Baru (Uji Kolom UNIQUE)',
    lecturerPrompt:
      "Tambahkan 1 data pelanggan baru ke tabel `pelanggan` dengan detail berikut:\n- `nama_pelanggan`: `'Raka Pratama'`\n- `nik`: `'3171011604990016'`\n- `no_sim`: `'SIM-A-0016'`\n- `alamat`: `'Jl. Dago No. 77, Bandung'`\n- `no_telp`: `'081211110016'`\n- `email`: `'raka.pratama@example.com'`",
    difficulty: 'Dasar',
    category: 'DML',
    concepts: ['INSERT INTO', 'AUTO_INCREMENT', 'UNIQUE Constraint (nik, no_sim)'],
    expectedAffectedRows: 1,
    referenceQuery: `INSERT INTO pelanggan (nama_pelanggan, nik, no_sim, alamat, no_telp, email)
VALUES ('Raka Pratama', '3171011604990016', 'SIM-A-0016', 'Jl. Dago No. 77, Bandung', '081211110016', 'raka.pratama@example.com');`,
    assertionQuery: `SELECT nama_pelanggan, nik, no_sim, alamat, no_telp, email FROM pelanggan WHERE nik = '3171011604990016';`,
    hints: [
      'Sebutkan daftar kolom eksplisit pada `INSERT INTO pelanggan (...)` tanpa perlu mengisi `id_pelanggan` (otomatis terisi).',
      'Pastikan urutan nilai di `VALUES (...)` persis mengikuti urutan kolom yang kamu tulis.',
      "INSERT INTO pelanggan (nama_pelanggan, nik, no_sim, alamat, no_telp, email) VALUES ('Raka Pratama', '3171011604990016', 'SIM-A-0016', 'Jl. Dago No. 77, Bandung', '081211110016', 'raka.pratama@example.com');",
    ],
    explanation:
      'Kolom `id_pelanggan` menggunakan `AUTO_INCREMENT`, sementara `nik` dan `no_sim` dijaga oleh constraint `UNIQUE` agar tidak ada identitas ganda.',
    commonTrap: 'Tertukar urutan nilai `alamat` dan `no_telp`, atau mencoba memasukkan NIK yang sudah dipakai pelanggan lain.',
  },
  {
    id: 't4-02',
    trackId: 'track-4',
    order: 2,
    title: 'INSERT Pelunasan Sisa Denda Rental #32',
    lecturerPrompt:
      "Pada rental `#32` (Budi Santoso - Honda CR-V), denda keterlambatan Rp 850.000 baru dicicil Rp 400.000 sehingga tersisa **Rp 450.000**. Catat pembayaran pelunasan sisa denda tersebut ke tabel `pembayaran` dengan:\n- `id_rental`: `32`\n- `tanggal_bayar`: `'2026-12-02'`\n- `jumlah_bayar`: `450000`\n- `metode`: `'Transfer'`\n- `jenis`: `'Denda'`\n- `keterangan`: `'Pelunasan sisa denda tahap 2'`",
    difficulty: 'Dasar',
    category: 'DML',
    concepts: ['INSERT INTO', 'Foreign Key (id_rental)', 'ENUM Check (metode, jenis)'],
    expectedAffectedRows: 1,
    referenceQuery: `INSERT INTO pembayaran (id_rental, tanggal_bayar, jumlah_bayar, metode, jenis, keterangan)
VALUES (32, '2026-12-02', 450000, 'Transfer', 'Denda', 'Pelunasan sisa denda tahap 2');`,
    assertionQuery: `SELECT id_rental, status_pembayaran, sisa_tagihan FROM v_tagihan_pembayaran_rental WHERE id_rental = 32;`,
    hints: [
      'Masukkan baris baru ke tabel `pembayaran`. Perhatikan nilai sah ENUM `jenis` adalah `\'DP\'`, `\'Pelunasan\'`, atau `\'Denda\'`.',
      "Karena ini membayar denda keterlambatan, isi `jenis = 'Denda'` dan `metode = 'Transfer'`.",
      "INSERT INTO pembayaran (id_rental, tanggal_bayar, jumlah_bayar, metode, jenis, keterangan) VALUES (32, '2026-12-02', 450000, 'Transfer', 'Denda', 'Pelunasan sisa denda tahap 2');",
    ],
    explanation:
      'Begitu pembayaran `Denda` senilai `450000` masuk ke `id_rental = 32`, baik `v_tagihan_pembayaran_rental` maupun `v_riwayat_pengembalian_denda` secara reaktif langsung memperbarui statusnya menjadi Lunas.',
    commonTrap: "Mengisi `jenis = 'Pelunasan'` alih-alih `'Denda'`, sehingga `v_riwayat_pengembalian_denda` masih menganggap denda belum lunas.",
  },
  {
    id: 't4-03',
    trackId: 'track-4',
    order: 3,
    title: 'UPDATE Status Mobil Masuk Bengkel (Dengan Klausa WHERE)',
    lecturerPrompt:
      "Unit Honda HR-V dengan nomor polisi `'B 4379 DEF'` baru saja masuk bengkel untuk pengecekan berkala. Ubah kolom `status` pada tabel `mobil` menjadi `'Perawatan'` **hanya untuk unit tersebut**.",
    difficulty: 'Dasar',
    category: 'DML',
    concepts: ['UPDATE', 'SET', 'WHERE (Unique Key)', 'ENUM Validation'],
    expectedAffectedRows: 1,
    requireWhereClause: true,
    referenceQuery: `UPDATE mobil
SET status = 'Perawatan'
WHERE plat_nomor = 'B 4379 DEF';`,
    assertionQuery: `SELECT id_mobil, plat_nomor, status FROM mobil ORDER BY id_mobil ASC;`,
    hints: [
      'Gunakan `UPDATE mobil SET status = ...` dan pastikan nilai status sesuai ENUM (`\'Tersedia\'`, `\'Disewa\'`, `\'Perawatan\'`).',
      "Saring target secara spesifik menggunakan kolom unik `WHERE plat_nomor = 'B 4379 DEF'`.",
      "UPDATE mobil SET status = 'Perawatan' WHERE plat_nomor = 'B 4379 DEF';",
    ],
    explanation:
      'Memfilter `UPDATE` menggunakan kolom `UNIQUE` (`plat_nomor`) atau `PRIMARY KEY` (`id_mobil`) memastikan tepat 1 baris yang berubah dan mencegah seluruh armada ikut berubah menjadi `Perawatan`.',
    commonTrap: "Lupa menulis klausa `WHERE`, atau salah mengetik `'Servis'` / `'Bengkel'` yang ditolak oleh constraint ENUM `mobil.status`.",
  },
  {
    id: 't4-04',
    trackId: 'track-4',
    order: 4,
    title: 'UPDATE Kenaikan Tarif +10% Khusus Kategori Luxury',
    lecturerPrompt:
      "Menjelang libur akhir tahun, manajemen menaikkan `harga_sewa_per_hari` sebesar **10%** (`harga_sewa_per_hari * 1.10`) khusus untuk semua unit `mobil` yang berada di kategori `'Luxury'`. Jangan gunakan angka `id_kategori` secara *hardcode* — gunakan subquery ke tabel `kategori_mobil`.",
    difficulty: 'Menengah',
    category: 'DML',
    concepts: ['UPDATE dengan Subquery', 'Arithmetic Update', 'WHERE'],
    expectedAffectedRows: 2,
    requireWhereClause: true,
    referenceQuery: `UPDATE mobil
SET harga_sewa_per_hari = harga_sewa_per_hari * 1.10
WHERE id_kategori = (
  SELECT id_kategori
  FROM kategori_mobil
  WHERE nama_kategori = 'Luxury'
);`,
    assertionQuery: `SELECT id_mobil, merek, tipe, harga_sewa_per_hari FROM mobil ORDER BY id_mobil ASC;`,
    hints: [
      'Tabel `mobil` hanya menyimpan `id_kategori`, sedangkan teks `\'Luxury\'` berada di `kategori_mobil.nama_kategori`.',
      "Gunakan `WHERE id_kategori = (SELECT id_kategori FROM kategori_mobil WHERE nama_kategori = 'Luxury')`.",
      "UPDATE mobil SET harga_sewa_per_hari = harga_sewa_per_hari * 1.10 WHERE id_kategori = (SELECT id_kategori FROM kategori_mobil WHERE nama_kategori = 'Luxury');",
    ],
    explanation:
      'Subquery skalar mengambil `id_kategori` untuk `Luxury` secara dinamis dan memperbarui tarif Toyota Alphard (2,5jt → 2,75jt) serta Mercedes-Benz E300 (3,2jt → 3,52jt) sekaligus.',
    commonTrap: 'Menulis angka 10% sebagai `+ 0.10` alih-alih mengalikan `* 1.10` (atau `+ harga_sewa_per_hari * 0.10`).',
  },
  {
    id: 't4-05',
    trackId: 'track-4',
    order: 5,
    title: 'DELETE & Uji Efek ON DELETE CASCADE pada Transaksi Rental #22',
    lecturerPrompt:
      'Dosen meminta demonstrasi efek `ON DELETE CASCADE`. Hapus baris transaksi di tabel `rental` untuk `id_rental = 22` (gunakan klausa `WHERE` yang spesifik). Amati bagaimana riwayat `pembayaran` dan `pengembalian` milik rental `#22` ikut terhapus otomatis tanpa error Foreign Key.',
    difficulty: 'Menengah',
    category: 'DML',
    concepts: ['DELETE FROM', 'WHERE', 'ON DELETE CASCADE vs RESTRICT'],
    expectedAffectedRows: 1,
    requireWhereClause: true,
    referenceQuery: `DELETE FROM rental
WHERE id_rental = 22;`,
    assertionQuery: `SELECT
  (SELECT COUNT(*) FROM rental WHERE id_rental = 22) AS sisa_rental_22,
  (SELECT COUNT(*) FROM pembayaran WHERE id_rental = 22) AS sisa_bayar_22,
  (SELECT COUNT(*) FROM pengembalian WHERE id_rental = 22) AS sisa_kembali_22,
  (SELECT COUNT(*) FROM rental) AS total_rental_tersisa;`,
    hints: [
      'Berbeda dengan `pelanggan` → `rental` yang memakai `ON DELETE RESTRICT` (ditolak jika dihapus), relasi `rental` → `pembayaran` dan `rental` → `pengembalian` memakai `ON DELETE CASCADE`.',
      'Cukup jalankan `DELETE FROM rental WHERE id_rental = 22;` dalam satu perintah.',
      'DELETE FROM rental WHERE id_rental = 22;',
    ],
    explanation:
      'Karena `fk_bayar_rental` dan `fk_kembali_rental` didefinisikan dengan `ON DELETE CASCADE`, menghapus induk `rental` #22 otomatis membersihkan 2 baris anak di `pembayaran` (#49, #50) dan 1 baris di `pengembalian` (#20) dalam satu transaksi atomik.',
    commonTrap: 'Mencoba menghapus dari tabel `pelanggan` yang masih punya rental (akan ditolak oleh `ON DELETE RESTRICT`), atau lupa menulis `WHERE id_rental = 22`.',
  },

  // ==========================================================================
  // TRACK 5: CREATE VIEW & BEDAH 6 VIEW (5 Soal Bikin View Baru)
  // ==========================================================================
  {
    id: 't5-01',
    trackId: 'track-5',
    order: 1,
    title: 'CREATE VIEW: v_armada_matic_tersedia',
    lecturerPrompt:
      "Buat view bernama **`v_armada_matic_tersedia`** (gunakan `CREATE OR REPLACE VIEW`) yang menampilkan seluruh mobil bertransmisi `'Matic'` yang berstatus `'Tersedia'` beserta nama kategorinya. Susunan & nama kolom wajib persis: `id_mobil`, `plat_nomor`, `merek`, `tipe`, `nama_kategori`, `kapasitas_penumpang`, `harga_sewa_per_hari`.",
    difficulty: 'Dasar',
    category: 'VIEW',
    targetViewName: 'v_armada_matic_tersedia',
    strictColumnNames: true,
    checkOrder: false,
    concepts: ['CREATE OR REPLACE VIEW', 'JOIN', 'WHERE'],
    referenceQuery: `CREATE OR REPLACE VIEW v_armada_matic_tersedia AS
SELECT
  m.id_mobil,
  m.plat_nomor,
  m.merek,
  m.tipe,
  k.nama_kategori,
  m.kapasitas_penumpang,
  m.harga_sewa_per_hari
FROM mobil m
JOIN kategori_mobil k ON m.id_kategori = k.id_kategori
WHERE m.transmisi = 'Matic'
  AND m.status = 'Tersedia';`,
    hints: [
      'Awali dengan `CREATE OR REPLACE VIEW v_armada_matic_tersedia AS SELECT ...` menggabungkan `mobil m` dan `kategori_mobil k`.',
      "Pastikan urutan ke-7 kolom sesuai spesifikasi dan filter `WHERE m.transmisi = 'Matic' AND m.status = 'Tersedia'`.",
      "CREATE OR REPLACE VIEW v_armada_matic_tersedia AS\nSELECT m.id_mobil, m.plat_nomor, m.merek, m.tipe, k.nama_kategori, m.kapasitas_penumpang, m.harga_sewa_per_hari\nFROM mobil m\nJOIN kategori_mobil k ON m.id_kategori = k.id_kategori\nWHERE m.transmisi = 'Matic' AND m.status = 'Tersedia';",
    ],
    explanation:
      'Membungkus query katalog armada siap pakai ke dalam View memudahkan aplikasi kasir memanggil `SELECT * FROM v_armada_matic_tersedia` tanpa menulis ulang JOIN setiap kali.',
    commonTrap: 'Salah mengeja nama view atau melewatkan kolom `kapasitas_penumpang` / `nama_kategori`.',
  },
  {
    id: 't5-02',
    trackId: 'track-5',
    order: 2,
    title: 'CREATE VIEW: v_biaya_perawatan_mobil',
    lecturerPrompt:
      'Buat view bernama **`v_biaya_perawatan_mobil`** yang merekap riwayat perawatan untuk **seluruh 30 unit mobil** (termasuk mobil yang belum pernah servis, ditampilkan dengan nilai `0`). Nama kolom wajib persis: `id_mobil`, `plat_nomor`, `merek`, `tipe`, `status`, `jumlah_servis`, dan `total_biaya_perawatan`.',
    difficulty: 'Menengah',
    category: 'VIEW',
    targetViewName: 'v_biaya_perawatan_mobil',
    strictColumnNames: true,
    checkOrder: false,
    concepts: ['CREATE OR REPLACE VIEW', 'LEFT JOIN', 'COUNT(kolom)', 'COALESCE(SUM(...), 0)'],
    referenceQuery: `CREATE OR REPLACE VIEW v_biaya_perawatan_mobil AS
SELECT
  m.id_mobil,
  m.plat_nomor,
  m.merek,
  m.tipe,
  m.status,
  COUNT(p.id_perawatan) AS jumlah_servis,
  COALESCE(SUM(p.biaya), 0) AS total_biaya_perawatan
FROM mobil m
LEFT JOIN perawatan p ON m.id_mobil = p.id_mobil
GROUP BY m.id_mobil, m.plat_nomor, m.merek, m.tipe, m.status;`,
    hints: [
      'Gunakan `LEFT JOIN perawatan p ON m.id_mobil = p.id_mobil` agar ke-4 mobil tanpa riwayat servis tetap masuk ke dalam view (total 30 baris).',
      'Gunakan `COUNT(p.id_perawatan)` (bukan `COUNT(*)`, karena `COUNT(*)` pada baris NULL hasil LEFT JOIN akan bernilai `1`) serta `COALESCE(SUM(p.biaya), 0) AS total_biaya_perawatan`.',
      'CREATE OR REPLACE VIEW v_biaya_perawatan_mobil AS\nSELECT m.id_mobil, m.plat_nomor, m.merek, m.tipe, m.status, COUNT(p.id_perawatan) AS jumlah_servis, COALESCE(SUM(p.biaya), 0) AS total_biaya_perawatan\nFROM mobil m\nLEFT JOIN perawatan p ON m.id_mobil = p.id_mobil\nGROUP BY m.id_mobil, m.plat_nomor, m.merek, m.tipe, m.status;',
    ],
    explanation:
      'Dua detail krusial pada View agregasi dengan `LEFT JOIN`: (1) `COUNT(p.id_perawatan)` menghasilkan `0` saat tidak ada perawatan (sedangkan `COUNT(*)` salah menghitung `1`), dan (2) `COALESCE(SUM(p.biaya), 0)` mengubah `NULL` menjadi `0`.',
    commonTrap: 'Memakai `COUNT(*)` pada `LEFT JOIN` sehingga mobil yang belum pernah servis terbaca punya `1` servis.',
  },
  {
    id: 't5-03',
    trackId: 'track-5',
    order: 3,
    title: 'CREATE VIEW: v_kinerja_petugas',
    lecturerPrompt:
      "Buat view bernama **`v_kinerja_petugas`** untuk mengevaluasi transaksi `rental` yang ditangani oleh **seluruh 10 petugas** (kecualikan transaksi berstatus `'Dibatalkan'`). Nama kolom wajib persis: `id_petugas`, `nama_petugas`, `role`, `total_transaksi`, dan `total_nilai_sewa`.",
    difficulty: 'Menengah',
    category: 'VIEW',
    targetViewName: 'v_kinerja_petugas',
    strictColumnNames: true,
    checkOrder: false,
    concepts: ['CREATE OR REPLACE VIEW', 'LEFT JOIN', 'Conditional COUNT & SUM', 'GROUP BY'],
    referenceQuery: `CREATE OR REPLACE VIEW v_kinerja_petugas AS
SELECT
  pt.id_petugas,
  pt.nama_petugas,
  pt.role,
  COUNT(CASE WHEN r.status <> 'Dibatalkan' THEN r.id_rental END) AS total_transaksi,
  COALESCE(SUM(CASE WHEN r.status <> 'Dibatalkan' THEN r.total_biaya ELSE 0 END), 0) AS total_nilai_sewa
FROM petugas pt
LEFT JOIN rental r ON pt.id_petugas = r.id_petugas
GROUP BY pt.id_petugas, pt.nama_petugas, pt.role;`,
    hints: [
      'Gunakan `LEFT JOIN` dari `petugas pt` ke `rental r` pada `id_petugas`.',
      "Kecualikan status `'Dibatalkan'` menggunakan `ON pt.id_petugas = r.id_petugas AND r.status <> 'Dibatalkan'` atau `CASE WHEN r.status <> 'Dibatalkan'` di dalam agregasi.",
      "CREATE OR REPLACE VIEW v_kinerja_petugas AS\nSELECT pt.id_petugas, pt.nama_petugas, pt.role, COUNT(CASE WHEN r.status <> 'Dibatalkan' THEN r.id_rental END) AS total_transaksi, COALESCE(SUM(CASE WHEN r.status <> 'Dibatalkan' THEN r.total_biaya ELSE 0 END), 0) AS total_nilai_sewa\nFROM petugas pt\nLEFT JOIN rental r ON pt.id_petugas = r.id_petugas\nGROUP BY pt.id_petugas, pt.nama_petugas, pt.role;",
    ],
    explanation:
      'Pola agregasi bersyarat (`CASE WHEN r.status <> \'Dibatalkan\'`) sejalan dengan gaya penulisan view bawaan `v_kinerja_sopir` dan `v_aktivitas_pelanggan` di database `rental_mobil`.',
    commonTrap: 'Ikut menghitung transaksi `Dibatalkan` pada petugas #7 (Yusuf Maulana) dan #8 (Intan Permata).',
  },
  {
    id: 't5-04',
    trackId: 'track-5',
    order: 4,
    title: 'CREATE VIEW: v_omzet_per_kategori (Anti Duplikasi Unit)',
    lecturerPrompt:
      "Buat view bernama **`v_omzet_per_kategori`** yang merangkum performa seluruh 10 `kategori_mobil`. Nama kolom wajib persis:\n- `id_kategori`\n- `nama_kategori`\n- `jumlah_unit` (banyaknya unit mobil unik di kategori tersebut)\n- `jumlah_sewa` (banyaknya transaksi `rental` non-batal)\n- `total_omzet` (total `total_biaya` dari `rental` non-batal, `0` jika belum ada)",
    difficulty: 'Mahir',
    category: 'VIEW',
    targetViewName: 'v_omzet_per_kategori',
    strictColumnNames: true,
    checkOrder: false,
    concepts: ['CREATE OR REPLACE VIEW', 'COUNT(DISTINCT ...)', 'Multi-Level LEFT JOIN', 'COALESCE'],
    referenceQuery: `CREATE OR REPLACE VIEW v_omzet_per_kategori AS
SELECT
  k.id_kategori,
  k.nama_kategori,
  COUNT(DISTINCT m.id_mobil) AS jumlah_unit,
  COUNT(r.id_rental) AS jumlah_sewa,
  COALESCE(SUM(r.total_biaya), 0) AS total_omzet
FROM kategori_mobil k
LEFT JOIN mobil m ON k.id_kategori = m.id_kategori
LEFT JOIN rental r ON m.id_mobil = r.id_mobil AND r.status <> 'Dibatalkan'
GROUP BY k.id_kategori, k.nama_kategori;`,
    hints: [
      'Ketika `kategori_mobil` di-JOIN ke `mobil` lalu di-JOIN lagi ke `rental`, satu mobil yang disewa 3 kali akan muncul di 3 baris.',
      'Gunakan `COUNT(DISTINCT m.id_mobil) AS jumlah_unit` agar jumlah unit armada tidak membengkak mengikuti jumlah sewa, serta `LEFT JOIN rental r ON m.id_mobil = r.id_mobil AND r.status <> \'Dibatalkan\'`.',
      "CREATE OR REPLACE VIEW v_omzet_per_kategori AS\nSELECT k.id_kategori, k.nama_kategori, COUNT(DISTINCT m.id_mobil) AS jumlah_unit, COUNT(r.id_rental) AS jumlah_sewa, COALESCE(SUM(r.total_biaya), 0) AS total_omzet\nFROM kategori_mobil k\nLEFT JOIN mobil m ON k.id_kategori = m.id_kategori\nLEFT JOIN rental r ON m.id_mobil = r.id_mobil AND r.status <> 'Dibatalkan'\nGROUP BY k.id_kategori, k.nama_kategori;",
    ],
    explanation:
      'Soal favorit dosen saat menguji pemahaman kardinalitas 1-to-N bertingkat: `COUNT(m.id_mobil)` biasa akan menghitung Honda Brio atau Toyota Fortuner berkali-kali sesuai jumlah sewanya, sedangkan `COUNT(DISTINCT m.id_mobil)` menghitung jumlah fisik unit secara akurat.',
    commonTrap: 'Memakai `COUNT(m.id_mobil)` tanpa `DISTINCT` sehingga City Car terbaca memiliki 6 unit padahal aslinya 4 unit.',
  },
  {
    id: 't5-05',
    trackId: 'track-5',
    order: 5,
    title: 'CREATE VIEW: v_rekap_pembayaran_metode',
    lecturerPrompt:
      'Buat view bernama **`v_rekap_pembayaran_metode`** yang mengelompokkan data tabel `pembayaran` berdasarkan kombinasi `metode` dan `jenis` pembayaran. Nama kolom wajib persis: `metode`, `jenis`, `jumlah_transaksi`, dan `total_nominal`.',
    difficulty: 'Dasar',
    category: 'VIEW',
    targetViewName: 'v_rekap_pembayaran_metode',
    strictColumnNames: true,
    checkOrder: false,
    concepts: ['CREATE OR REPLACE VIEW', 'Multi-Column GROUP BY', 'COUNT & SUM'],
    referenceQuery: `CREATE OR REPLACE VIEW v_rekap_pembayaran_metode AS
SELECT
  metode,
  jenis,
  COUNT(id_pembayaran) AS jumlah_transaksi,
  SUM(jumlah_bayar) AS total_nominal
FROM pembayaran
GROUP BY metode, jenis;`,
    hints: [
      'Kelompokkan tabel `pembayaran` pada dua kolom sekaligus: `GROUP BY metode, jenis`.',
      'Beri alias `COUNT(id_pembayaran) AS jumlah_transaksi` dan `SUM(jumlah_bayar) AS total_nominal`.',
      'CREATE OR REPLACE VIEW v_rekap_pembayaran_metode AS\nSELECT metode, jenis, COUNT(id_pembayaran) AS jumlah_transaksi, SUM(jumlah_bayar) AS total_nominal\nFROM pembayaran\nGROUP BY metode, jenis;',
    ],
    explanation:
      'Pengelompokan komposit (`GROUP BY metode, jenis`) menghasilkan matriks kasir yang memisahkan berapa DP, Pelunasan, dan Denda yang masuk di setiap kanal pembayaran.',
    commonTrap: 'Hanya melakukan `GROUP BY metode` tanpa menyertakan kolom `jenis`.',
  },
];

