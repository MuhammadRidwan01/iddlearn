-- ============================================================================
-- SQL Live-Scripting Studio — Database Seed: rental_mobil
-- Sumber Data: Live MySQL MCP `rental_mobil` (9 Tabel, 254 Baris, 6 View Bawaan)
-- Kompatibel dengan sql.js (SQLite WASM) + MySQL Compatibility Shim
-- ============================================================================

PRAGMA foreign_keys = ON;

-- ----------------------------------------------------------------------------
-- 1. KLASTER MASTER (5 Tabel)
-- ----------------------------------------------------------------------------

CREATE TABLE kategori_mobil (
  id_kategori INTEGER PRIMARY KEY AUTOINCREMENT,
  nama_kategori TEXT NOT NULL UNIQUE,
  deskripsi TEXT
);

CREATE TABLE petugas (
  id_petugas INTEGER PRIMARY KEY AUTOINCREMENT,
  nama_petugas TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'kasir' CHECK(role IN ('admin', 'kasir'))
);

CREATE TABLE pelanggan (
  id_pelanggan INTEGER PRIMARY KEY AUTOINCREMENT,
  nama_pelanggan TEXT NOT NULL,
  nik TEXT NOT NULL UNIQUE,
  no_sim TEXT NOT NULL UNIQUE,
  alamat TEXT,
  no_telp TEXT NOT NULL,
  email TEXT
);

CREATE TABLE sopir (
  id_sopir INTEGER PRIMARY KEY AUTOINCREMENT,
  nama_sopir TEXT NOT NULL,
  no_sim TEXT NOT NULL UNIQUE,
  no_telp TEXT NOT NULL,
  tarif_per_hari NUMERIC NOT NULL,
  status TEXT NOT NULL DEFAULT 'Tersedia' CHECK(status IN ('Tersedia', 'Bertugas'))
);

CREATE TABLE mobil (
  id_mobil INTEGER PRIMARY KEY AUTOINCREMENT,
  id_kategori INTEGER NOT NULL,
  plat_nomor TEXT NOT NULL UNIQUE,
  merek TEXT NOT NULL,
  tipe TEXT NOT NULL,
  tahun INTEGER NOT NULL,
  warna TEXT,
  transmisi TEXT NOT NULL CHECK(transmisi IN ('Manual', 'Matic')),
  kapasitas_penumpang INTEGER NOT NULL,
  harga_sewa_per_hari NUMERIC NOT NULL,
  status TEXT NOT NULL DEFAULT 'Tersedia' CHECK(status IN ('Tersedia', 'Disewa', 'Perawatan')),
  CONSTRAINT fk_mobil_kategori FOREIGN KEY (id_kategori)
    REFERENCES kategori_mobil(id_kategori)
    ON UPDATE CASCADE ON DELETE RESTRICT
);

-- ----------------------------------------------------------------------------
-- 2. KLASTER OPERASIONAL (1 Tabel)
-- ----------------------------------------------------------------------------

CREATE TABLE perawatan (
  id_perawatan INTEGER PRIMARY KEY AUTOINCREMENT,
  id_mobil INTEGER NOT NULL,
  tanggal TEXT NOT NULL,
  jenis_perawatan TEXT NOT NULL,
  bengkel TEXT,
  biaya NUMERIC NOT NULL DEFAULT 0.00,
  keterangan TEXT,
  CONSTRAINT fk_perawatan_mobil FOREIGN KEY (id_mobil)
    REFERENCES mobil(id_mobil)
    ON UPDATE CASCADE ON DELETE CASCADE
);

-- ----------------------------------------------------------------------------
-- 3. KLASTER TRANSAKSI INTI (3 Tabel)
-- ----------------------------------------------------------------------------

CREATE TABLE rental (
  id_rental INTEGER PRIMARY KEY AUTOINCREMENT,
  id_pelanggan INTEGER NOT NULL,
  id_mobil INTEGER NOT NULL,
  id_petugas INTEGER NOT NULL,
  id_sopir INTEGER DEFAULT NULL,
  tanggal_pesan TEXT NOT NULL,
  tanggal_mulai TEXT NOT NULL,
  tanggal_selesai TEXT NOT NULL,
  lama_sewa INTEGER NOT NULL,
  harga_per_hari NUMERIC NOT NULL,
  biaya_sopir NUMERIC NOT NULL DEFAULT 0.00,
  total_biaya NUMERIC NOT NULL,
  status TEXT NOT NULL DEFAULT 'Dipesan' CHECK(status IN ('Dipesan', 'Berjalan', 'Selesai', 'Dibatalkan')),
  CONSTRAINT fk_rental_pelanggan FOREIGN KEY (id_pelanggan)
    REFERENCES pelanggan(id_pelanggan)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_rental_mobil FOREIGN KEY (id_mobil)
    REFERENCES mobil(id_mobil)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_rental_petugas FOREIGN KEY (id_petugas)
    REFERENCES petugas(id_petugas)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_rental_sopir FOREIGN KEY (id_sopir)
    REFERENCES sopir(id_sopir)
    ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE TABLE pembayaran (
  id_pembayaran INTEGER PRIMARY KEY AUTOINCREMENT,
  id_rental INTEGER NOT NULL,
  tanggal_bayar TEXT NOT NULL,
  jumlah_bayar NUMERIC NOT NULL,
  metode TEXT NOT NULL CHECK(metode IN ('Tunai', 'Transfer', 'E-Wallet', 'Kartu Debit')),
  jenis TEXT NOT NULL CHECK(jenis IN ('DP', 'Pelunasan', 'Denda')),
  keterangan TEXT,
  CONSTRAINT fk_bayar_rental FOREIGN KEY (id_rental)
    REFERENCES rental(id_rental)
    ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE TABLE pengembalian (
  id_pengembalian INTEGER PRIMARY KEY AUTOINCREMENT,
  id_rental INTEGER NOT NULL UNIQUE,
  id_petugas INTEGER NOT NULL,
  tanggal_kembali_aktual TEXT NOT NULL,
  kondisi_mobil TEXT NOT NULL DEFAULT 'Baik' CHECK(kondisi_mobil IN ('Baik', 'Rusak Ringan', 'Rusak Berat')),
  jumlah_hari_telat INTEGER NOT NULL DEFAULT 0,
  denda NUMERIC NOT NULL DEFAULT 0.00,
  catatan TEXT,
  CONSTRAINT fk_kembali_rental FOREIGN KEY (id_rental)
    REFERENCES rental(id_rental)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_kembali_petugas FOREIGN KEY (id_petugas)
    REFERENCES petugas(id_petugas)
    ON UPDATE CASCADE ON DELETE RESTRICT
);

-- ============================================================================
-- DATA SEED (Urutan FK: kategori_mobil -> petugas -> pelanggan -> sopir -> mobil -> perawatan -> rental -> pembayaran -> pengembalian)
-- ============================================================================

INSERT INTO kategori_mobil (id_kategori, nama_kategori, deskripsi) VALUES
  (1, 'City Car', 'Mobil kecil, irit, cocok untuk dalam kota'),
  (2, 'MPV', 'Mobil keluarga kapasitas 6-7 penumpang'),
  (3, 'SUV', 'Mobil bertenaga dengan ground clearance tinggi'),
  (4, 'Sedan', 'Mobil nyaman untuk perjalanan bisnis'),
  (5, 'Hatchback', 'Mobil ringkas 5 pintu dengan bagasi belakang fleksibel'),
  (6, 'Minibus', 'Kendaraan rombongan berkapasitas 12-15 penumpang'),
  (7, 'Pick Up', 'Kendaraan niaga bak terbuka untuk angkut barang'),
  (8, 'Mobil Listrik', 'Kendaraan ramah lingkungan bertenaga baterai (EV)'),
  (9, 'Luxury', 'Mobil mewah untuk kebutuhan VIP, eksekutif, dan pernikahan'),
  (10, 'Crossover', 'Perpaduan kenyamanan city car dengan ketangguhan SUV');

INSERT INTO petugas (id_petugas, nama_petugas, username, password, role) VALUES
  (1, 'Rina Kusuma', 'admin', 'admin123', 'admin'),
  (2, 'Joko Widodo', 'kasir1', 'kasir123', 'kasir'),
  (3, 'Dedi Kurniawan', 'admin2', 'admin234', 'admin'),
  (4, 'Maya Sari', 'kasir2', 'kasir234', 'kasir'),
  (5, 'Arif Rahman', 'kasir3', 'kasir345', 'kasir'),
  (6, 'Siska Amelia', 'kasir4', 'kasir456', 'kasir'),
  (7, 'Yusuf Maulana', 'kasir5', 'kasir567', 'kasir'),
  (8, 'Intan Permata', 'admin3', 'admin345', 'admin'),
  (9, 'Reza Pahlevi', 'kasir6', 'kasir678', 'kasir'),
  (10, 'Wulan Oktaviani', 'kasir7', 'kasir789', 'kasir');

INSERT INTO pelanggan (id_pelanggan, nama_pelanggan, nik, no_sim, alamat, no_telp, email) VALUES
  (1, 'Budi Santoso', '3171010101900001', 'SIM-A-0001', 'Jl. Merdeka No. 10, Jakarta', '081211110001', 'budi@example.com'),
  (2, 'Siti Aminah', '3171010202910002', 'SIM-A-0002', 'Jl. Sudirman No. 25, Depok', '081211110002', 'siti@example.com'),
  (3, 'Andi Pratama', '3171010303920003', 'SIM-A-0003', 'Jl. Melati No. 7, Bekasi', '081211110003', 'andi@example.com'),
  (4, 'Dewi Lestari', '3171010404930004', 'SIM-A-0004', 'Jl. Kenanga No. 3, Bogor', '081211110004', 'dewi@example.com'),
  (5, 'Rizky Hidayat', '3171010505940005', 'SIM-A-0005', 'Jl. Tebet Raya No. 18, Jakarta Selatan', '081211110005', 'rizky.hidayat@example.com'),
  (6, 'Nadia Putri', '3171010606950006', 'SIM-A-0006', 'Jl. Margonda Raya No. 42, Depok', '081211110006', 'nadia.putri@example.com'),
  (7, 'Hendra Wijaya', '3171010707880007', 'SIM-A-0007', 'Jl. Ahmad Yani No. 88, Bekasi', '081211110007', 'hendra.wijaya@example.com'),
  (8, 'Fitriani Rahma', '3171010808960008', 'SIM-A-0008', 'Jl. Pajajaran No. 15, Bogor', '081211110008', 'fitriani.rahma@example.com'),
  (9, 'Fajar Nugroho', '3171010909910009', 'SIM-A-0009', 'Jl. BSD Boulevard No. 12, Tangerang Selatan', '081211110009', 'fajar.nugroho@example.com'),
  (10, 'Kartika Sari', '3171011010930010', 'SIM-A-0010', 'Jl. Kemang Timur No. 29, Jakarta Selatan', '081211110010', 'kartika.sari@example.com'),
  (11, 'Dimas Saputra', '3171011111970011', 'SIM-A-0011', 'Jl. Raya Serpong No. 54, Tangerang', '081211110011', 'dimas.saputra@example.com'),
  (12, 'Ayu Wulandari', '3171011212920012', 'SIM-A-0012', 'Jl. Kelapa Gading Permai No. 9, Jakarta Utara', '081211110012', 'ayu.wulandari@example.com'),
  (13, 'Teguh Prasetyo', '3171011301890013', 'SIM-A-0013', 'Jl. Kalimalang No. 63, Jakarta Timur', '081211110013', 'teguh.prasetyo@example.com'),
  (14, 'Lestari Handayani', '3171011402940014', 'SIM-A-0014', 'Jl. Bintaro Jaya Sektor 7 No. 21, Tangerang Selatan', '081211110014', 'lestari.handayani@example.com'),
  (15, 'Bagus Setiawan', '3171011503980015', 'SIM-A-0015', 'Jl. Cibubur Country No. 4, Depok', '081211110015', 'bagus.setiawan@example.com');

INSERT INTO sopir (id_sopir, nama_sopir, no_sim, no_telp, tarif_per_hari, status) VALUES
  (1, 'Slamet Riyadi', 'SIM-B-1001', '081322220001', 150000.00, 'Tersedia'),
  (2, 'Agus Salim', 'SIM-B-1002', '081322220002', 150000.00, 'Tersedia'),
  (3, 'Bambang Sutrisno', 'SIM-B-1003', '081322220003', 150000.00, 'Bertugas'),
  (4, 'Heri Susanto', 'SIM-B-1004', '081322220004', 175000.00, 'Tersedia'),
  (5, 'Darmawan Putra', 'SIM-B-1005', '081322220005', 175000.00, 'Bertugas'),
  (6, 'Sugeng Wahyudi', 'SIM-B-1006', '081322220006', 200000.00, 'Tersedia'),
  (7, 'Mulyadi Hasan', 'SIM-B-1007', '081322220007', 200000.00, 'Tersedia'),
  (8, 'Eko Purnomo', 'SIM-B-1008', '081322220008', 150000.00, 'Tersedia'),
  (9, 'Rudi Hartono', 'SIM-B-1009', '081322220009', 250000.00, 'Tersedia'),
  (10, 'Taufik Hidayat', 'SIM-B-1010', '081322220010', 150000.00, 'Tersedia');

INSERT INTO mobil (id_mobil, id_kategori, plat_nomor, merek, tipe, tahun, warna, transmisi, kapasitas_penumpang, harga_sewa_per_hari, status) VALUES
  (1, 1, 'B 1234 ABC', 'Honda', 'Brio', 2022, 'Putih', 'Matic', 5, 300000.00, 'Tersedia'),
  (2, 2, 'B 2345 BCD', 'Toyota', 'Avanza', 2021, 'Silver', 'Manual', 7, 400000.00, 'Tersedia'),
  (3, 2, 'B 3456 CDE', 'Mitsubishi', 'Xpander', 2023, 'Hitam', 'Matic', 7, 500000.00, 'Disewa'),
  (4, 3, 'B 4567 DEF', 'Toyota', 'Fortuner', 2022, 'Hitam', 'Matic', 7, 900000.00, 'Tersedia'),
  (5, 4, 'B 5678 EFG', 'Honda', 'Civic', 2021, 'Merah', 'Matic', 5, 700000.00, 'Perawatan'),
  (6, 1, 'B 6789 FGH', 'Toyota', 'Agya', 2022, 'Kuning', 'Matic', 5, 280000.00, 'Tersedia'),
  (7, 1, 'B 7890 GHI', 'Daihatsu', 'Ayla', 2021, 'Merah', 'Manual', 5, 250000.00, 'Tersedia'),
  (8, 1, 'B 8901 HIJ', 'Suzuki', 'Ignis', 2023, 'Biru', 'Matic', 5, 320000.00, 'Tersedia'),
  (9, 2, 'B 9012 IJK', 'Toyota', 'Innova Zenix', 2024, 'Hitam', 'Matic', 7, 750000.00, 'Disewa'),
  (10, 2, 'B 1122 JKL', 'Suzuki', 'Ertiga', 2022, 'Putih', 'Manual', 7, 380000.00, 'Tersedia'),
  (11, 2, 'B 2233 KLM', 'Daihatsu', 'Xenia', 2021, 'Abu-abu', 'Manual', 7, 350000.00, 'Tersedia'),
  (12, 2, 'B 3344 LMN', 'Hyundai', 'Stargazer', 2023, 'Silver', 'Matic', 7, 520000.00, 'Tersedia'),
  (13, 3, 'B 4455 MNO', 'Mitsubishi', 'Pajero Sport', 2023, 'Putih', 'Matic', 7, 950000.00, 'Disewa'),
  (14, 3, 'B 5566 NOP', 'Honda', 'CR-V', 2023, 'Hitam', 'Matic', 5, 850000.00, 'Tersedia'),
  (15, 3, 'B 6677 OPQ', 'Toyota', 'Rush', 2022, 'Silver', 'Manual', 7, 450000.00, 'Perawatan'),
  (16, 4, 'B 7788 PQR', 'Toyota', 'Camry', 2023, 'Hitam', 'Matic', 5, 1100000.00, 'Tersedia'),
  (17, 4, 'B 8899 QRS', 'Toyota', 'Vios', 2022, 'Putih', 'Matic', 5, 480000.00, 'Tersedia'),
  (18, 5, 'B 1357 RST', 'Toyota', 'Yaris', 2022, 'Merah', 'Matic', 5, 420000.00, 'Tersedia'),
  (19, 5, 'B 2468 STU', 'Honda', 'City Hatchback', 2023, 'Abu-abu', 'Matic', 5, 460000.00, 'Tersedia'),
  (20, 5, 'B 3579 TUV', 'Mazda', '2', 2022, 'Putih', 'Matic', 5, 500000.00, 'Tersedia'),
  (21, 6, 'B 4680 UVW', 'Toyota', 'Hiace Commuter', 2023, 'Putih', 'Manual', 15, 1200000.00, 'Disewa'),
  (22, 6, 'B 5791 VWX', 'Toyota', 'Hiace Premio', 2024, 'Silver', 'Manual', 12, 1400000.00, 'Tersedia'),
  (23, 6, 'B 6802 WXY', 'Isuzu', 'Elf Long', 2022, 'Putih', 'Manual', 19, 1300000.00, 'Perawatan'),
  (24, 7, 'B 7913 XYZ', 'Suzuki', 'Carry Pick Up', 2022, 'Hitam', 'Manual', 3, 275000.00, 'Tersedia'),
  (25, 7, 'B 8024 YZA', 'Daihatsu', 'Gran Max PU', 2023, 'Putih', 'Manual', 3, 290000.00, 'Tersedia'),
  (26, 8, 'B 9135 ZAB', 'Hyundai', 'Ioniq 5', 2024, 'Silver', 'Matic', 5, 1250000.00, 'Tersedia'),
  (27, 8, 'B 1046 ABC', 'Wuling', 'Air EV', 2023, 'Biru Muda', 'Matic', 4, 350000.00, 'Tersedia'),
  (28, 9, 'B 2157 BCD', 'Toyota', 'Alphard', 2024, 'Hitam', 'Matic', 7, 2500000.00, 'Tersedia'),
  (29, 9, 'B 3268 CDE', 'Mercedes-Benz', 'E300', 2023, 'Hitam', 'Matic', 5, 3200000.00, 'Tersedia'),
  (30, 10, 'B 4379 DEF', 'Honda', 'HR-V', 2024, 'Putih', 'Matic', 5, 650000.00, 'Tersedia');

INSERT INTO perawatan (id_perawatan, id_mobil, tanggal, jenis_perawatan, bengkel, biaya, keterangan) VALUES
  (1, 2, '2026-10-15', 'Ganti oli & filter', 'Bengkel Maju Jaya', 450000.00, 'Servis rutin 10.000 km'),
  (2, 5, '2026-11-20', 'Perbaikan AC', 'Auto Service 88', 850000.00, 'AC kurang dingin'),
  (3, 2, '2026-11-09', 'Perbaikan bumper', 'Bengkel Maju Jaya', 600000.00, 'Akibat lecet sewa terakhir'),
  (4, 1, '2026-08-10', 'Ganti oli & tune up', 'Honda Permata Service', 550000.00, 'Servis berkala 20.000 km'),
  (5, 3, '2026-08-18', 'Spooring & balancing', 'Auto Service 88', 350000.00, 'Setel kestabilan roda'),
  (6, 4, '2026-08-25', 'Ganti oli mesin & filter solar', 'Auto2000 Tebet', 1250000.00, 'Servis berkala diesel'),
  (7, 5, '2026-11-14', 'Cat ulang fender kanan', 'Bengkel Body Prima', 900000.00, 'Perbaikan lecet pasca rental #30'),
  (8, 6, '2026-08-12', 'Ganti oli & cek rem', 'Bengkel Maju Jaya', 420000.00, 'Servis rutin 10.000 km'),
  (9, 7, '2026-08-20', 'Ganti kampas rem depan', 'Bengkel Maju Jaya', 480000.00, 'Kampas rem mulai tipis'),
  (10, 8, '2026-09-01', 'Servis berkala & filter udara', 'Suzuki Restu Mahkota', 510000.00, 'Servis 15.000 km'),
  (11, 9, '2026-09-05', 'Servis hybrid & ganti oli', 'Auto2000 Tebet', 1150000.00, 'Inspeksi baterai hybrid & oli'),
  (12, 10, '2026-08-19', 'Poles & cat baret pintu kiri', 'Bengkel Body Prima', 450000.00, 'Perbaikan baret pasca rental #8'),
  (13, 11, '2026-09-10', 'Ganti aki kering', 'Shop & Drive Bekasi', 950000.00, 'Aki lemah saat starter'),
  (14, 12, '2026-09-14', 'Ganti oli & cek kelistrikan', 'Hyundai Simprug', 780000.00, 'Servis rutin 10.000 km'),
  (15, 13, '2026-09-18', 'Ganti 4 ban AT & balancing', 'Bridgestone Tomo', 4800000.00, 'Penggantian ban aus'),
  (16, 14, '2026-09-22', 'Ganti oli transmisi CVT', 'Honda Permata Service', 920000.00, 'Perawatan transmisi rutin'),
  (17, 15, '2026-09-04', 'Ganti bumper depan & headlamp', 'Auto2000 Tebet', 2850000.00, 'Perbaikan kerusakan berat pasca rental #13'),
  (18, 15, '2026-11-26', 'Overhaul kaki-kaki & shockbreaker', 'Auto2000 Tebet', 2100000.00, 'Unit sedang dalam perawatan bengkel'),
  (19, 16, '2026-09-28', 'Servis berkala & detailing interior', 'Auto2000 Tebet', 1450000.00, 'Persiapan tamu eksekutif'),
  (20, 17, '2026-09-09', 'Ganti kaca spion kiri elektrik', 'Bengkel Maju Jaya', 380000.00, 'Penggantian spion retak pasca rental #15'),
  (21, 18, '2026-10-03', 'Ganti oli & wiper', 'Bengkel Maju Jaya', 490000.00, 'Persiapan musim hujan'),
  (22, 19, '2026-10-06', 'Ganti oli & filter kabin', 'Honda Permata Service', 640000.00, 'Servis berkala 15.000 km'),
  (23, 20, '2026-10-10', 'Flush minyak rem & tune up', 'Mazda Menteng', 890000.00, 'Servis berkala 20.000 km'),
  (24, 21, '2026-10-12', 'Servis berkala diesel & AC double blower', 'Auto2000 Tebet', 1650000.00, 'Perawatan armada minibus'),
  (25, 22, '2026-10-16', 'Ganti oli & cek suspensi', 'Auto2000 Tebet', 1350000.00, 'Servis rutin jarak jauh'),
  (26, 23, '2026-10-04', 'Perbaikan suspensi & ketok magic bodi', 'Bengkel Niaga Jaya', 4200000.00, 'Perbaikan kerusakan berat pasca rental #21'),
  (27, 23, '2026-11-25', 'Penggantian kopling set', 'Bengkel Niaga Jaya', 2600000.00, 'Unit sedang perawatan transmisi'),
  (28, 24, '2026-10-19', 'Ganti oli & per daun belakang', 'Bengkel Niaga Jaya', 680000.00, 'Perawatan kendaraan niaga'),
  (29, 25, '2026-10-22', 'Perbaikan penyok bak belakang', 'Bengkel Body Prima', 400000.00, 'Perbaikan pasca rental #23'),
  (30, 26, '2026-10-25', 'Inspeksi baterai EV & rotasi ban', 'Hyundai Simprug', 750000.00, 'Servis berkala kendaraan listrik');

INSERT INTO rental (id_rental, id_pelanggan, id_mobil, id_petugas, id_sopir, tanggal_pesan, tanggal_mulai, tanggal_selesai, lama_sewa, harga_per_hari, biaya_sopir, total_biaya, status) VALUES
  (1, 1, 1, 2, NULL, '2026-11-01', '2026-11-02', '2026-11-04', 3, 300000.00, 0.00, 900000.00, 'Selesai'),
  (2, 2, 2, 2, 1, '2026-11-05', '2026-11-06', '2026-11-07', 2, 400000.00, 300000.00, 1100000.00, 'Selesai'),
  (3, 3, 3, 1, NULL, '2026-11-24', '2026-11-25', '2026-11-28', 4, 500000.00, 0.00, 2000000.00, 'Berjalan'),
  (4, 4, 4, 1, 2, '2026-11-26', '2026-12-01', '2026-12-03', 3, 900000.00, 450000.00, 3150000.00, 'Dipesan'),
  (5, 5, 6, 3, NULL, '2026-08-01', '2026-08-02', '2026-08-04', 3, 280000.00, 0.00, 840000.00, 'Selesai'),
  (6, 6, 7, 4, NULL, '2026-08-04', '2026-08-05', '2026-08-06', 2, 250000.00, 0.00, 500000.00, 'Selesai'),
  (7, 7, 9, 5, 4, '2026-08-07', '2026-08-08', '2026-08-10', 3, 750000.00, 525000.00, 2775000.00, 'Selesai'),
  (8, 8, 10, 2, 1, '2026-08-11', '2026-08-12', '2026-08-15', 4, 380000.00, 600000.00, 2120000.00, 'Selesai'),
  (9, 9, 11, 6, NULL, '2026-08-15', '2026-08-16', '2026-08-17', 2, 350000.00, 0.00, 700000.00, 'Selesai'),
  (10, 10, 12, 7, 2, '2026-08-18', '2026-08-19', '2026-08-21', 3, 520000.00, 450000.00, 2010000.00, 'Selesai'),
  (11, 11, 13, 1, 6, '2026-08-22', '2026-08-23', '2026-08-25', 3, 950000.00, 600000.00, 3450000.00, 'Selesai'),
  (12, 12, 14, 8, NULL, '2026-08-26', '2026-08-27', '2026-08-28', 2, 850000.00, 0.00, 1700000.00, 'Selesai'),
  (13, 13, 15, 9, 8, '2026-08-29', '2026-08-30', '2026-09-01', 3, 450000.00, 450000.00, 1800000.00, 'Selesai'),
  (14, 1, 16, 3, 9, '2026-09-02', '2026-09-03', '2026-09-04', 2, 1100000.00, 500000.00, 2700000.00, 'Selesai'),
  (15, 2, 17, 4, NULL, '2026-09-05', '2026-09-06', '2026-09-08', 3, 480000.00, 0.00, 1440000.00, 'Selesai'),
  (16, 3, 18, 5, NULL, '2026-09-09', '2026-09-10', '2026-09-11', 2, 420000.00, 0.00, 840000.00, 'Selesai'),
  (17, 4, 19, 6, NULL, '2026-09-12', '2026-09-13', '2026-09-15', 3, 460000.00, 0.00, 1380000.00, 'Selesai'),
  (18, 5, 20, 7, 1, '2026-09-16', '2026-09-17', '2026-09-18', 2, 500000.00, 300000.00, 1300000.00, 'Selesai'),
  (19, 6, 21, 1, 6, '2026-09-19', '2026-09-20', '2026-09-22', 3, 1200000.00, 600000.00, 4200000.00, 'Selesai'),
  (20, 7, 22, 8, 7, '2026-09-23', '2026-09-24', '2026-09-25', 2, 1400000.00, 400000.00, 3200000.00, 'Selesai'),
  (21, 8, 23, 9, 7, '2026-09-26', '2026-09-27', '2026-09-29', 3, 1300000.00, 600000.00, 4500000.00, 'Selesai'),
  (22, 9, 24, 10, NULL, '2026-10-01', '2026-10-02', '2026-10-03', 2, 275000.00, 0.00, 550000.00, 'Selesai'),
  (23, 10, 25, 2, NULL, '2026-10-04', '2026-10-05', '2026-10-07', 3, 290000.00, 0.00, 870000.00, 'Selesai'),
  (24, 1, 26, 3, 9, '2026-10-08', '2026-10-09', '2026-10-10', 2, 1250000.00, 500000.00, 3000000.00, 'Selesai'),
  (25, 5, 27, 4, NULL, '2026-10-11', '2026-10-12', '2026-10-14', 3, 350000.00, 0.00, 1050000.00, 'Selesai'),
  (26, 7, 28, 1, 9, '2026-10-15', '2026-10-16', '2026-10-17', 2, 2500000.00, 500000.00, 5500000.00, 'Selesai'),
  (27, 11, 8, 5, NULL, '2026-10-18', '2026-10-19', '2026-10-21', 3, 320000.00, 0.00, 960000.00, 'Selesai'),
  (28, 12, 2, 6, 4, '2026-10-22', '2026-10-23', '2026-10-26', 4, 400000.00, 700000.00, 2300000.00, 'Selesai'),
  (29, 1, 4, 7, 6, '2026-10-27', '2026-10-28', '2026-10-30', 3, 900000.00, 600000.00, 3300000.00, 'Selesai'),
  (30, 6, 5, 8, NULL, '2026-11-08', '2026-11-09', '2026-11-11', 3, 700000.00, 0.00, 2100000.00, 'Selesai'),
  (31, 7, 1, 9, NULL, '2026-11-12', '2026-11-13', '2026-11-15', 3, 300000.00, 0.00, 900000.00, 'Selesai'),
  (32, 1, 14, 10, 8, '2026-11-16', '2026-11-17', '2026-11-19', 3, 850000.00, 450000.00, 3000000.00, 'Selesai'),
  (33, 5, 9, 2, 3, '2026-11-27', '2026-11-28', '2026-12-01', 4, 750000.00, 600000.00, 3600000.00, 'Berjalan'),
  (34, 7, 13, 3, 5, '2026-11-28', '2026-11-29', '2026-12-02', 4, 950000.00, 700000.00, 4500000.00, 'Berjalan'),
  (35, 10, 21, 4, NULL, '2026-11-29', '2026-11-30', '2026-12-02', 3, 1200000.00, 0.00, 3600000.00, 'Berjalan'),
  (36, 2, 28, 1, 9, '2026-11-28', '2026-12-05', '2026-12-06', 2, 2500000.00, 500000.00, 5500000.00, 'Dipesan'),
  (37, 8, 26, 5, NULL, '2026-11-29', '2026-12-07', '2026-12-09', 3, 1250000.00, 0.00, 3750000.00, 'Dipesan'),
  (38, 13, 12, 6, 2, '2026-11-30', '2026-12-10', '2026-12-12', 3, 520000.00, 450000.00, 2010000.00, 'Dipesan'),
  (39, 9, 16, 7, NULL, '2026-10-10', '2026-10-15', '2026-10-16', 2, 1100000.00, 0.00, 2200000.00, 'Dibatalkan'),
  (40, 11, 22, 8, 7, '2026-11-10', '2026-11-20', '2026-11-21', 2, 1400000.00, 400000.00, 3200000.00, 'Dibatalkan');

INSERT INTO pembayaran (id_pembayaran, id_rental, tanggal_bayar, jumlah_bayar, metode, jenis, keterangan) VALUES
  (1, 1, '2026-11-01', 300000.00, 'Tunai', 'DP', 'DP 1/3 saat pemesanan'),
  (2, 1, '2026-11-02', 600000.00, 'Tunai', 'Pelunasan', 'Pelunasan saat serah terima'),
  (3, 2, '2026-11-05', 500000.00, 'Transfer', 'DP', 'DP via transfer BCA'),
  (4, 2, '2026-11-06', 600000.00, 'Transfer', 'Pelunasan', NULL),
  (5, 2, '2026-11-08', 400000.00, 'Tunai', 'Denda', 'Denda keterlambatan 1 hari'),
  (6, 3, '2026-11-24', 1000000.00, 'E-Wallet', 'DP', 'DP 50%'),
  (7, 4, '2026-11-26', 1500000.00, 'Transfer', 'DP', 'DP untuk booking Fortuner'),
  (8, 5, '2026-08-01', 300000.00, 'E-Wallet', 'DP', 'DP booking Agya'),
  (9, 5, '2026-08-02', 540000.00, 'E-Wallet', 'Pelunasan', 'Pelunasan saat ambil unit'),
  (10, 6, '2026-08-04', 200000.00, 'Tunai', 'DP', 'DP awal'),
  (11, 6, '2026-08-05', 300000.00, 'Tunai', 'Pelunasan', 'Pelunasan sewa Ayla'),
  (12, 6, '2026-08-07', 250000.00, 'Tunai', 'Denda', 'Denda telat 1 hari'),
  (13, 7, '2026-08-07', 1000000.00, 'Transfer', 'DP', 'DP transfer BCA'),
  (14, 7, '2026-08-08', 1775000.00, 'Transfer', 'Pelunasan', 'Pelunasan sewa Innova Zenix + sopir'),
  (15, 8, '2026-08-11', 800000.00, 'Transfer', 'DP', 'DP transfer Mandiri'),
  (16, 8, '2026-08-12', 1320000.00, 'Kartu Debit', 'Pelunasan', 'Pelunasan sewa Ertiga'),
  (17, 8, '2026-08-16', 630000.00, 'Transfer', 'Denda', 'Denda telat + baret pintu'),
  (18, 9, '2026-08-15', 300000.00, 'Tunai', 'DP', 'DP Xenia'),
  (19, 9, '2026-08-16', 400000.00, 'Tunai', 'Pelunasan', 'Pelunasan Xenia'),
  (20, 10, '2026-08-18', 700000.00, 'E-Wallet', 'DP', 'DP via QRIS'),
  (21, 10, '2026-08-19', 1310000.00, 'Transfer', 'Pelunasan', 'Pelunasan Stargazer'),
  (22, 11, '2026-08-22', 1500000.00, 'Transfer', 'DP', 'DP Pajero Sport'),
  (23, 11, '2026-08-23', 1950000.00, 'Kartu Debit', 'Pelunasan', 'Pelunasan sewa Pajero'),
  (24, 11, '2026-08-27', 1900000.00, 'Transfer', 'Denda', 'Denda telat 2 hari'),
  (25, 12, '2026-08-26', 700000.00, 'Kartu Debit', 'DP', 'DP CR-V'),
  (26, 12, '2026-08-27', 1000000.00, 'Kartu Debit', 'Pelunasan', 'Pelunasan CR-V'),
  (27, 13, '2026-08-29', 600000.00, 'Transfer', 'DP', 'DP Rush'),
  (28, 13, '2026-08-30', 1200000.00, 'Transfer', 'Pelunasan', 'Pelunasan sewa Rush'),
  (29, 13, '2026-09-02', 2450000.00, 'Transfer', 'Denda', 'Denda telat & ganti rugi kerusakan bumper'),
  (30, 14, '2026-09-02', 1200000.00, 'Transfer', 'DP', 'DP Camry VIP'),
  (31, 14, '2026-09-03', 1500000.00, 'Transfer', 'Pelunasan', 'Pelunasan Camry VIP'),
  (32, 15, '2026-09-05', 500000.00, 'E-Wallet', 'DP', 'DP Vios'),
  (33, 15, '2026-09-06', 940000.00, 'E-Wallet', 'Pelunasan', 'Pelunasan Vios'),
  (34, 15, '2026-09-08', 300000.00, 'Tunai', 'Denda', 'Biaya penggantian spion'),
  (35, 16, '2026-09-09', 340000.00, 'Tunai', 'DP', 'DP Yaris'),
  (36, 16, '2026-09-10', 500000.00, 'Tunai', 'Pelunasan', 'Pelunasan Yaris'),
  (37, 17, '2026-09-12', 500000.00, 'Transfer', 'DP', 'DP City Hatchback'),
  (38, 17, '2026-09-13', 880000.00, 'Transfer', 'Pelunasan', 'Pelunasan City Hatchback'),
  (39, 17, '2026-09-16', 460000.00, 'E-Wallet', 'Denda', 'Denda telat 1 hari'),
  (40, 18, '2026-09-16', 500000.00, 'Kartu Debit', 'DP', 'DP Mazda 2'),
  (41, 18, '2026-09-17', 800000.00, 'Kartu Debit', 'Pelunasan', 'Pelunasan Mazda 2'),
  (42, 19, '2026-09-19', 2000000.00, 'Transfer', 'DP', 'DP Hiace Commuter'),
  (43, 19, '2026-09-20', 2200000.00, 'Transfer', 'Pelunasan', 'Pelunasan Hiace Commuter'),
  (44, 20, '2026-09-23', 1500000.00, 'Transfer', 'DP', 'DP Hiace Premio'),
  (45, 20, '2026-09-24', 1700000.00, 'Transfer', 'Pelunasan', 'Pelunasan Hiace Premio'),
  (46, 21, '2026-09-26', 2000000.00, 'Transfer', 'DP', 'DP Isuzu Elf Long'),
  (47, 21, '2026-09-27', 2500000.00, 'Transfer', 'Pelunasan', 'Pelunasan Isuzu Elf Long'),
  (48, 21, '2026-10-02', 5100000.00, 'Transfer', 'Denda', 'Pelunasan denda telat & klaim kerusakan'),
  (49, 22, '2026-10-01', 250000.00, 'Tunai', 'DP', 'DP Carry Pick Up'),
  (50, 22, '2026-10-02', 300000.00, 'Tunai', 'Pelunasan', 'Pelunasan Carry Pick Up'),
  (51, 23, '2026-10-04', 370000.00, 'Tunai', 'DP', 'DP Gran Max'),
  (52, 23, '2026-10-05', 500000.00, 'Tunai', 'Pelunasan', 'Pelunasan Gran Max'),
  (53, 23, '2026-10-07', 350000.00, 'Tunai', 'Denda', 'Ganti rugi penyok bak'),
  (54, 24, '2026-10-08', 1500000.00, 'Kartu Debit', 'DP', 'DP Hyundai Ioniq 5'),
  (55, 24, '2026-10-09', 1500000.00, 'Kartu Debit', 'Pelunasan', 'Pelunasan Ioniq 5'),
  (56, 25, '2026-10-11', 450000.00, 'E-Wallet', 'DP', 'DP Wuling Air EV'),
  (57, 25, '2026-10-12', 600000.00, 'E-Wallet', 'Pelunasan', 'Pelunasan Air EV'),
  (58, 25, '2026-10-15', 350000.00, 'E-Wallet', 'Denda', 'Denda telat 1 hari'),
  (59, 26, '2026-10-15', 2500000.00, 'Transfer', 'DP', 'DP Alphard VIP'),
  (60, 26, '2026-10-16', 3000000.00, 'Transfer', 'Pelunasan', 'Pelunasan Alphard VIP'),
  (61, 27, '2026-10-18', 460000.00, 'E-Wallet', 'DP', 'DP Ignis'),
  (62, 27, '2026-10-19', 500000.00, 'E-Wallet', 'Pelunasan', 'Pelunasan Ignis'),
  (63, 28, '2026-10-22', 1000000.00, 'Transfer', 'DP', 'DP Avanza + sopir'),
  (64, 28, '2026-10-23', 1300000.00, 'Transfer', 'Pelunasan', 'Pelunasan Avanza'),
  (65, 28, '2026-10-27', 650000.00, 'Transfer', 'Denda', 'Denda telat & perbaikan velg'),
  (66, 29, '2026-10-27', 1500000.00, 'Transfer', 'DP', 'DP Fortuner'),
  (67, 29, '2026-10-28', 1800000.00, 'Kartu Debit', 'Pelunasan', 'Pelunasan Fortuner'),
  (68, 30, '2026-11-08', 1000000.00, 'Transfer', 'DP', 'DP Honda Civic'),
  (69, 30, '2026-11-09', 1100000.00, 'Transfer', 'Pelunasan', 'Pelunasan sewa Civic (denda belum dibayar)'),
  (70, 31, '2026-11-12', 400000.00, 'Tunai', 'DP', 'DP Brio'),
  (71, 31, '2026-11-13', 500000.00, 'Tunai', 'Pelunasan', 'Pelunasan Brio'),
  (72, 32, '2026-11-16', 1500000.00, 'Transfer', 'DP', 'DP CR-V'),
  (73, 32, '2026-11-17', 1500000.00, 'Transfer', 'Pelunasan', 'Pelunasan sewa CR-V'),
  (74, 32, '2026-11-21', 400000.00, 'Transfer', 'Denda', 'Cicilan denda tahap 1 (sisa 450rb)'),
  (75, 33, '2026-11-27', 1800000.00, 'Transfer', 'DP', 'DP 50% Innova Zenix'),
  (76, 34, '2026-11-28', 2250000.00, 'Kartu Debit', 'DP', 'DP 50% Pajero Sport'),
  (77, 35, '2026-11-29', 1800000.00, 'Transfer', 'DP', 'DP 50% Hiace Commuter'),
  (78, 36, '2026-11-28', 2500000.00, 'Transfer', 'DP', 'DP booking Alphard Desember'),
  (79, 37, '2026-11-29', 1500000.00, 'E-Wallet', 'DP', 'DP booking Ioniq 5 Desember');

INSERT INTO pengembalian (id_pengembalian, id_rental, id_petugas, tanggal_kembali_aktual, kondisi_mobil, jumlah_hari_telat, denda, catatan) VALUES
  (1, 1, 2, '2026-11-04', 'Baik', 0, 0.00, 'Dikembalikan tepat waktu'),
  (2, 2, 2, '2026-11-08', 'Rusak Ringan', 1, 400000.00, 'Terlambat 1 hari, lecet kecil di bumper'),
  (3, 5, 3, '2026-08-04', 'Baik', 0, 0.00, 'Dikembalikan tepat waktu, kondisi bersih'),
  (4, 6, 4, '2026-08-07', 'Baik', 1, 250000.00, 'Terlambat 1 hari, kondisi fisik baik'),
  (5, 7, 5, '2026-08-10', 'Baik', 0, 0.00, 'Tepat waktu, BBM penuh'),
  (6, 8, 2, '2026-08-16', 'Rusak Ringan', 1, 630000.00, 'Telat 1 hari dan baret halus pintu kiri'),
  (7, 9, 6, '2026-08-17', 'Baik', 0, 0.00, 'Dikembalikan sesuai jadwal'),
  (8, 10, 7, '2026-08-21', 'Baik', 0, 0.00, 'Kondisi sangat baik'),
  (9, 11, 1, '2026-08-27', 'Baik', 2, 1900000.00, 'Terlambat 2 hari dari jadwal'),
  (10, 12, 8, '2026-08-28', 'Baik', 0, 0.00, 'Tepat waktu tanpa kendala'),
  (11, 13, 9, '2026-09-02', 'Rusak Berat', 1, 2450000.00, 'Telat 1 hari, bumper depan & lampu kiri pecah'),
  (12, 14, 3, '2026-09-04', 'Baik', 0, 0.00, 'Tepat waktu, layanan VIP lancar'),
  (13, 15, 4, '2026-09-08', 'Rusak Ringan', 0, 300000.00, 'Tepat waktu, kaca spion kiri retak'),
  (14, 16, 5, '2026-09-11', 'Baik', 0, 0.00, 'Dikembalikan tepat waktu'),
  (15, 17, 6, '2026-09-16', 'Baik', 1, 460000.00, 'Terlambat 1 hari, interior bersih'),
  (16, 18, 7, '2026-09-18', 'Baik', 0, 0.00, 'Tepat waktu'),
  (17, 19, 1, '2026-09-22', 'Baik', 0, 0.00, 'Perjalanan rombongan selesai tepat waktu'),
  (18, 20, 8, '2026-09-25', 'Baik', 0, 0.00, 'Tepat waktu, AC dan kabin baik'),
  (19, 21, 9, '2026-10-01', 'Rusak Berat', 2, 5100000.00, 'Telat 2 hari, kerusakan suspensi belakang & bodi kanan'),
  (20, 22, 10, '2026-10-03', 'Baik', 0, 0.00, 'Dikembalikan tepat waktu'),
  (21, 23, 2, '2026-10-07', 'Rusak Ringan', 0, 350000.00, 'Tepat waktu, penyok ringan pada bak belakang'),
  (22, 24, 3, '2026-10-10', 'Baik', 0, 0.00, 'Tepat waktu, baterai terisi 85%'),
  (23, 25, 4, '2026-10-15', 'Baik', 1, 350000.00, 'Terlambat 1 hari, charger lengkap'),
  (24, 26, 1, '2026-10-17', 'Baik', 0, 0.00, 'Tepat waktu, kondisi prima'),
  (25, 27, 5, '2026-10-21', 'Baik', 0, 0.00, 'Dikembalikan tepat waktu'),
  (26, 28, 6, '2026-10-27', 'Rusak Ringan', 1, 650000.00, 'Telat 1 hari, velg depan kanan lecet'),
  (27, 29, 7, '2026-10-30', 'Baik', 0, 0.00, 'Tepat waktu tanpa kendala'),
  (28, 30, 8, '2026-11-12', 'Rusak Ringan', 1, 1050000.00, 'Telat 1 hari dan lecet fender kanan, denda belum dibayar'),
  (29, 31, 9, '2026-11-15', 'Baik', 0, 0.00, 'Dikembalikan tepat waktu'),
  (30, 32, 10, '2026-11-20', 'Baik', 1, 850000.00, 'Terlambat 1 hari, pelanggan minta tempo denda');

-- ============================================================================
-- 4. ENAM VIEW BAWAAN (`rental_mobil`)
-- ============================================================================

CREATE VIEW v_rental_lengkap AS
SELECT
  r.id_rental,
  pl.nama_pelanggan,
  CONCAT(m.merek, ' ', m.tipe, ' (', m.plat_nomor, ')') AS mobil,
  k.nama_kategori,
  sp.nama_sopir,
  pt.nama_petugas,
  r.tanggal_mulai,
  r.tanggal_selesai,
  r.lama_sewa,
  r.total_biaya,
  r.status
FROM rental r
JOIN pelanggan pl ON r.id_pelanggan = pl.id_pelanggan
JOIN mobil m ON r.id_mobil = m.id_mobil
JOIN kategori_mobil k ON m.id_kategori = k.id_kategori
JOIN petugas pt ON r.id_petugas = pt.id_petugas
LEFT JOIN sopir sp ON r.id_sopir = sp.id_sopir;

CREATE VIEW v_ketersediaan_armada_aktif AS
SELECT
  m.id_mobil,
  m.plat_nomor,
  CONCAT(m.merek, ' ', m.tipe) AS nama_mobil,
  k.nama_kategori,
  m.transmisi,
  m.kapasitas_penumpang,
  m.harga_sewa_per_hari,
  m.status AS status_mobil,
  CASE
    WHEN m.status = 'Perawatan' THEN 'Sedang di Bengkel'
    WHEN r.status = 'Berjalan' THEN 'Sedang Disewa'
    WHEN r.status = 'Dipesan' THEN 'Sudah Dipesan (Booking)'
    ELSE 'Siap Sewa'
  END AS status_operasional,
  r.id_rental AS id_rental_aktif,
  pl.nama_pelanggan AS penyewa,
  pl.no_telp AS telp_penyewa,
  CASE
    WHEN r.id_rental IS NULL THEN NULL
    WHEN s.id_sopir IS NULL THEN 'Lepas Kunci'
    ELSE s.nama_sopir
  END AS layanan_sopir,
  r.tanggal_mulai,
  r.tanggal_selesai
FROM mobil m
JOIN kategori_mobil k ON m.id_kategori = k.id_kategori
LEFT JOIN rental r ON m.id_mobil = r.id_mobil AND r.status IN ('Berjalan', 'Dipesan')
LEFT JOIN pelanggan pl ON r.id_pelanggan = pl.id_pelanggan
LEFT JOIN sopir s ON r.id_sopir = s.id_sopir;

CREATE VIEW v_tagihan_pembayaran_rental AS
SELECT
  r.id_rental,
  pl.nama_pelanggan,
  pl.no_telp,
  CONCAT(m.merek, ' ', m.tipe, ' (', m.plat_nomor, ')') AS mobil,
  r.tanggal_mulai,
  r.tanggal_selesai,
  r.status AS status_rental,
  r.total_biaya AS biaya_sewa,
  COALESCE(pg.denda, 0.00) AS denda_pengembalian,
  CASE
    WHEN r.status = 'Dibatalkan' THEN 0.00
    ELSE (r.total_biaya + COALESCE(pg.denda, 0.00))
  END AS total_tagihan,
  COALESCE(pb.total_dibayar, 0.00) AS total_dibayar,
  CASE
    WHEN r.status = 'Dibatalkan' THEN 0.00
    ELSE GREATEST((r.total_biaya + COALESCE(pg.denda, 0.00)) - COALESCE(pb.total_dibayar, 0.00), 0.00)
  END AS sisa_tagihan,
  CASE
    WHEN r.status = 'Dibatalkan' THEN 'Dibatalkan'
    WHEN COALESCE(pb.total_dibayar, 0.00) = 0 THEN 'Belum Bayar'
    WHEN COALESCE(pb.total_dibayar, 0.00) >= (r.total_biaya + COALESCE(pg.denda, 0.00)) THEN 'Lunas'
    ELSE 'Belum Lunas'
  END AS status_pembayaran
FROM rental r
JOIN pelanggan pl ON r.id_pelanggan = pl.id_pelanggan
JOIN mobil m ON r.id_mobil = m.id_mobil
LEFT JOIN pengembalian pg ON r.id_rental = pg.id_rental
LEFT JOIN (
  SELECT id_rental, SUM(jumlah_bayar) AS total_dibayar
  FROM pembayaran
  GROUP BY id_rental
) pb ON r.id_rental = pb.id_rental;

CREATE VIEW v_riwayat_pengembalian_denda AS
SELECT
  pg.id_pengembalian,
  pg.id_rental,
  pl.nama_pelanggan,
  CONCAT(m.merek, ' ', m.tipe, ' (', m.plat_nomor, ')') AS mobil,
  r.tanggal_selesai AS jadwal_kembali,
  pg.tanggal_kembali_aktual,
  pg.jumlah_hari_telat,
  pg.kondisi_mobil,
  pg.denda AS nominal_denda,
  COALESCE(pd.denda_dibayar, 0.00) AS denda_dibayar,
  GREATEST(pg.denda - COALESCE(pd.denda_dibayar, 0.00), 0.00) AS sisa_denda,
  CASE
    WHEN pg.denda = 0 THEN 'Tidak Ada Denda'
    WHEN COALESCE(pd.denda_dibayar, 0.00) >= pg.denda THEN 'Denda Lunas'
    ELSE 'Denda Belum Lunas'
  END AS status_denda,
  pt.nama_petugas AS petugas_pemeriksa,
  pg.catatan
FROM pengembalian pg
JOIN rental r ON pg.id_rental = r.id_rental
JOIN pelanggan pl ON r.id_pelanggan = pl.id_pelanggan
JOIN mobil m ON r.id_mobil = m.id_mobil
JOIN petugas pt ON pg.id_petugas = pt.id_petugas
LEFT JOIN (
  SELECT id_rental, SUM(jumlah_bayar) AS denda_dibayar
  FROM pembayaran
  WHERE jenis = 'Denda'
  GROUP BY id_rental
) pd ON pg.id_rental = pd.id_rental;

CREATE VIEW v_aktivitas_pelanggan AS
SELECT
  pl.id_pelanggan,
  pl.nama_pelanggan,
  pl.no_telp,
  pl.email,
  COUNT(CASE WHEN r.status <> 'Dibatalkan' THEN r.id_rental END) AS total_transaksi,
  SUM(CASE WHEN r.status = 'Selesai' THEN 1 ELSE 0 END) AS transaksi_selesai,
  COALESCE(SUM(CASE WHEN r.status <> 'Dibatalkan' THEN r.total_biaya ELSE 0.00 END), 0.00) AS total_nilai_sewa,
  SUM(CASE WHEN pg.jumlah_hari_telat > 0 THEN 1 ELSE 0 END) AS kali_terlambat,
  COALESCE(SUM(pg.denda), 0.00) AS total_denda,
  MAX(r.tanggal_mulai) AS tanggal_sewa_terakhir,
  CASE
    WHEN COUNT(CASE WHEN r.status <> 'Dibatalkan' THEN r.id_rental END) = 0 THEN 'Belum Transaksi'
    WHEN COUNT(CASE WHEN r.status <> 'Dibatalkan' THEN r.id_rental END) = 1 THEN 'Pelanggan Baru'
    WHEN COUNT(CASE WHEN r.status <> 'Dibatalkan' THEN r.id_rental END) BETWEEN 2 AND 3 THEN 'Pelanggan Reguler'
    ELSE 'Pelanggan Loyal'
  END AS segmen_pelanggan
FROM pelanggan pl
LEFT JOIN rental r ON pl.id_pelanggan = r.id_pelanggan
LEFT JOIN pengembalian pg ON r.id_rental = pg.id_rental
GROUP BY pl.id_pelanggan, pl.nama_pelanggan, pl.no_telp, pl.email;

CREATE VIEW v_kinerja_sopir AS
SELECT
  s.id_sopir,
  s.nama_sopir,
  s.no_sim,
  s.no_telp,
  s.tarif_per_hari,
  s.status AS status_sopir,
  COUNT(CASE WHEN r.status <> 'Dibatalkan' THEN r.id_rental END) AS total_penugasan,
  SUM(CASE WHEN r.status = 'Selesai' THEN 1 ELSE 0 END) AS trip_selesai,
  SUM(CASE WHEN r.status = 'Berjalan' THEN 1 ELSE 0 END) AS trip_berjalan,
  COALESCE(SUM(CASE WHEN r.status <> 'Dibatalkan' THEN r.lama_sewa ELSE 0 END), 0) AS total_hari_tugas,
  COALESCE(SUM(CASE WHEN r.status <> 'Dibatalkan' THEN r.biaya_sopir ELSE 0.00 END), 0.00) AS total_pendapatan_jasa
FROM sopir s
LEFT JOIN rental r ON r.id_sopir = s.id_sopir
GROUP BY s.id_sopir, s.nama_sopir, s.no_sim, s.no_telp, s.tarif_per_hari, s.status;

