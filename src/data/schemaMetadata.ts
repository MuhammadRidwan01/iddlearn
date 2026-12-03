export type ClusterId = 'master' | 'transaksi' | 'operasional';

export interface ForeignKeyMeta {
  targetTable: string;
  targetColumn: string;
  onDelete: 'RESTRICT' | 'CASCADE' | 'SET NULL';
  onUpdate: 'CASCADE';
  cardinality?: '1:1' | 'N:1';
}

export interface ColumnMeta {
  name: string;
  mysqlType: string;
  sqliteType: string;
  isPk?: boolean;
  isUnique?: boolean;
  isNullable?: boolean;
  defaultValue?: string;
  enumValues?: string[];
  fk?: ForeignKeyMeta;
  note?: string;
}

export interface TableMeta {
  name: string;
  cluster: ClusterId;
  summary: string;
  columns: ColumnMeta[];
}

export interface BuiltinViewMeta {
  name: string;
  title: string;
  purpose: string;
  tablesUsed: string[];
  keyTechniques: string[];
  sampleFilterPrompt: string;
  sampleFilterQuery: string;
}

export const CLUSTER_INFO: Record<
  ClusterId,
  { label: string; badge: string; description: string }
> = {
  master: {
    label: 'Klaster master',
    badge: '5 tabel',
    description: 'Entitas referensi utama: kategori armada, unit mobil, pelanggan, sopir, dan petugas',
  },
  transaksi: {
    label: 'Klaster transaksi inti',
    badge: '3 tabel',
    description: 'Siklus penyewaan: rental sebagai pusat relasi, pembayaran bertahap (1:N), dan pengembalian (1:1 UNIQUE)',
  },
  operasional: {
    label: 'Klaster operasional',
    badge: '1 tabel',
    description: 'Catatan servis rutin dan perbaikan kerusakan unit armada di bengkel',
  },
};

export const TABLES_METADATA: TableMeta[] = [
  {
    name: 'kategori_mobil',
    cluster: 'master',
    summary: 'Master klasifikasi jenis mobil (City Car, MPV, SUV, Luxury, EV, dll).',
    columns: [
      { name: 'id_kategori', mysqlType: 'INT AUTO_INCREMENT', sqliteType: 'INTEGER', isPk: true },
      { name: 'nama_kategori', mysqlType: 'VARCHAR(50)', sqliteType: 'TEXT', isUnique: true },
      { name: 'deskripsi', mysqlType: 'VARCHAR(255)', sqliteType: 'TEXT', isNullable: true },
    ],
  },
  {
    name: 'mobil',
    cluster: 'master',
    summary: 'Daftar 30 unit kendaraan beserta tarif harian, transmisi, dan status ketersediaan.',
    columns: [
      { name: 'id_mobil', mysqlType: 'INT AUTO_INCREMENT', sqliteType: 'INTEGER', isPk: true },
      {
        name: 'id_kategori',
        mysqlType: 'INT',
        sqliteType: 'INTEGER',
        fk: { targetTable: 'kategori_mobil', targetColumn: 'id_kategori', onDelete: 'RESTRICT', onUpdate: 'CASCADE', cardinality: 'N:1' },
      },
      { name: 'plat_nomor', mysqlType: 'VARCHAR(12)', sqliteType: 'TEXT', isUnique: true },
      { name: 'merek', mysqlType: 'VARCHAR(50)', sqliteType: 'TEXT' },
      { name: 'tipe', mysqlType: 'VARCHAR(50)', sqliteType: 'TEXT' },
      { name: 'tahun', mysqlType: 'YEAR', sqliteType: 'INTEGER' },
      { name: 'warna', mysqlType: 'VARCHAR(30)', sqliteType: 'TEXT', isNullable: true },
      {
        name: 'transmisi',
        mysqlType: "ENUM('Manual','Matic')",
        sqliteType: 'TEXT',
        enumValues: ['Manual', 'Matic'],
      },
      { name: 'kapasitas_penumpang', mysqlType: 'TINYINT', sqliteType: 'INTEGER' },
      { name: 'harga_sewa_per_hari', mysqlType: 'DECIMAL(12,2)', sqliteType: 'NUMERIC' },
      {
        name: 'status',
        mysqlType: "ENUM('Tersedia','Disewa','Perawatan')",
        sqliteType: 'TEXT',
        defaultValue: "'Tersedia'",
        enumValues: ['Tersedia', 'Disewa', 'Perawatan'],
      },
    ],
  },
  {
    name: 'pelanggan',
    cluster: 'master',
    summary: 'Data identitas penyewa (NIK & nomor SIM A wajib unik).',
    columns: [
      { name: 'id_pelanggan', mysqlType: 'INT AUTO_INCREMENT', sqliteType: 'INTEGER', isPk: true },
      { name: 'nama_pelanggan', mysqlType: 'VARCHAR(100)', sqliteType: 'TEXT' },
      { name: 'nik', mysqlType: 'CHAR(16)', sqliteType: 'TEXT', isUnique: true },
      { name: 'no_sim', mysqlType: 'VARCHAR(20)', sqliteType: 'TEXT', isUnique: true },
      { name: 'alamat', mysqlType: 'TEXT', sqliteType: 'TEXT', isNullable: true },
      { name: 'no_telp', mysqlType: 'VARCHAR(15)', sqliteType: 'TEXT' },
      { name: 'email', mysqlType: 'VARCHAR(100)', sqliteType: 'TEXT', isNullable: true },
    ],
  },
  {
    name: 'sopir',
    cluster: 'master',
    summary: 'Daftar pengemudi resmi beserta tarif jasa harian dan status penugasan.',
    columns: [
      { name: 'id_sopir', mysqlType: 'INT AUTO_INCREMENT', sqliteType: 'INTEGER', isPk: true },
      { name: 'nama_sopir', mysqlType: 'VARCHAR(100)', sqliteType: 'TEXT' },
      { name: 'no_sim', mysqlType: 'VARCHAR(20)', sqliteType: 'TEXT', isUnique: true },
      { name: 'no_telp', mysqlType: 'VARCHAR(15)', sqliteType: 'TEXT' },
      { name: 'tarif_per_hari', mysqlType: 'DECIMAL(12,2)', sqliteType: 'NUMERIC' },
      {
        name: 'status',
        mysqlType: "ENUM('Tersedia','Bertugas')",
        sqliteType: 'TEXT',
        defaultValue: "'Tersedia'",
        enumValues: ['Tersedia', 'Bertugas'],
      },
    ],
  },
  {
    name: 'petugas',
    cluster: 'master',
    summary: 'Akun staf operasional (admin & kasir) yang melayani transaksi dan pengembalian.',
    columns: [
      { name: 'id_petugas', mysqlType: 'INT AUTO_INCREMENT', sqliteType: 'INTEGER', isPk: true },
      { name: 'nama_petugas', mysqlType: 'VARCHAR(100)', sqliteType: 'TEXT' },
      { name: 'username', mysqlType: 'VARCHAR(50)', sqliteType: 'TEXT', isUnique: true },
      { name: 'password', mysqlType: 'VARCHAR(255)', sqliteType: 'TEXT' },
      {
        name: 'role',
        mysqlType: "ENUM('admin','kasir')",
        sqliteType: 'TEXT',
        defaultValue: "'kasir'",
        enumValues: ['admin', 'kasir'],
      },
    ],
  },
  {
    name: 'rental',
    cluster: 'transaksi',
    summary: 'Tabel pusat transaksi sewa. Kolom id_sopir bernilai NULL untuk sewa lepas kunci.',
    columns: [
      { name: 'id_rental', mysqlType: 'INT AUTO_INCREMENT', sqliteType: 'INTEGER', isPk: true },
      {
        name: 'id_pelanggan',
        mysqlType: 'INT',
        sqliteType: 'INTEGER',
        fk: { targetTable: 'pelanggan', targetColumn: 'id_pelanggan', onDelete: 'RESTRICT', onUpdate: 'CASCADE', cardinality: 'N:1' },
      },
      {
        name: 'id_mobil',
        mysqlType: 'INT',
        sqliteType: 'INTEGER',
        fk: { targetTable: 'mobil', targetColumn: 'id_mobil', onDelete: 'RESTRICT', onUpdate: 'CASCADE', cardinality: 'N:1' },
      },
      {
        name: 'id_petugas',
        mysqlType: 'INT',
        sqliteType: 'INTEGER',
        fk: { targetTable: 'petugas', targetColumn: 'id_petugas', onDelete: 'RESTRICT', onUpdate: 'CASCADE', cardinality: 'N:1' },
      },
      {
        name: 'id_sopir',
        mysqlType: 'INT',
        sqliteType: 'INTEGER',
        isNullable: true,
        note: 'NULL berarti lepas kunci — gunakan LEFT JOIN ke sopir',
        fk: { targetTable: 'sopir', targetColumn: 'id_sopir', onDelete: 'SET NULL', onUpdate: 'CASCADE', cardinality: 'N:1' },
      },
      { name: 'tanggal_pesan', mysqlType: 'DATE', sqliteType: 'TEXT' },
      { name: 'tanggal_mulai', mysqlType: 'DATE', sqliteType: 'TEXT' },
      { name: 'tanggal_selesai', mysqlType: 'DATE', sqliteType: 'TEXT' },
      { name: 'lama_sewa', mysqlType: 'INT', sqliteType: 'INTEGER' },
      { name: 'harga_per_hari', mysqlType: 'DECIMAL(12,2)', sqliteType: 'NUMERIC' },
      { name: 'biaya_sopir', mysqlType: 'DECIMAL(12,2)', sqliteType: 'NUMERIC', defaultValue: '0.00' },
      { name: 'total_biaya', mysqlType: 'DECIMAL(12,2)', sqliteType: 'NUMERIC' },
      {
        name: 'status',
        mysqlType: "ENUM('Dipesan','Berjalan','Selesai','Dibatalkan')",
        sqliteType: 'TEXT',
        defaultValue: "'Dipesan'",
        enumValues: ['Dipesan', 'Berjalan', 'Selesai', 'Dibatalkan'],
      },
    ],
  },
  {
    name: 'pembayaran',
    cluster: 'transaksi',
    summary: 'Riwayat transaksi bayar (1 rental bisa punya banyak baris: DP, Pelunasan, Denda).',
    columns: [
      { name: 'id_pembayaran', mysqlType: 'INT AUTO_INCREMENT', sqliteType: 'INTEGER', isPk: true },
      {
        name: 'id_rental',
        mysqlType: 'INT',
        sqliteType: 'INTEGER',
        fk: { targetTable: 'rental', targetColumn: 'id_rental', onDelete: 'CASCADE', onUpdate: 'CASCADE', cardinality: 'N:1' },
      },
      { name: 'tanggal_bayar', mysqlType: 'DATE', sqliteType: 'TEXT' },
      { name: 'jumlah_bayar', mysqlType: 'DECIMAL(12,2)', sqliteType: 'NUMERIC' },
      {
        name: 'metode',
        mysqlType: "ENUM('Tunai','Transfer','E-Wallet','Kartu Debit')",
        sqliteType: 'TEXT',
        enumValues: ['Tunai', 'Transfer', 'E-Wallet', 'Kartu Debit'],
      },
      {
        name: 'jenis',
        mysqlType: "ENUM('DP','Pelunasan','Denda')",
        sqliteType: 'TEXT',
        enumValues: ['DP', 'Pelunasan', 'Denda'],
      },
      { name: 'keterangan', mysqlType: 'VARCHAR(255)', sqliteType: 'TEXT', isNullable: true },
    ],
  },
  {
    name: 'pengembalian',
    cluster: 'transaksi',
    summary: 'Berita acara pengembalian mobil (relasi 1-to-1 UNIQUE terhadap rental).',
    columns: [
      { name: 'id_pengembalian', mysqlType: 'INT AUTO_INCREMENT', sqliteType: 'INTEGER', isPk: true },
      {
        name: 'id_rental',
        mysqlType: 'INT',
        sqliteType: 'INTEGER',
        isUnique: true,
        note: '1-to-1 UNIQUE ke rental',
        fk: { targetTable: 'rental', targetColumn: 'id_rental', onDelete: 'CASCADE', onUpdate: 'CASCADE', cardinality: '1:1' },
      },
      {
        name: 'id_petugas',
        mysqlType: 'INT',
        sqliteType: 'INTEGER',
        fk: { targetTable: 'petugas', targetColumn: 'id_petugas', onDelete: 'RESTRICT', onUpdate: 'CASCADE', cardinality: 'N:1' },
      },
      { name: 'tanggal_kembali_aktual', mysqlType: 'DATE', sqliteType: 'TEXT' },
      {
        name: 'kondisi_mobil',
        mysqlType: "ENUM('Baik','Rusak Ringan','Rusak Berat')",
        sqliteType: 'TEXT',
        defaultValue: "'Baik'",
        enumValues: ['Baik', 'Rusak Ringan', 'Rusak Berat'],
      },
      { name: 'jumlah_hari_telat', mysqlType: 'INT', sqliteType: 'INTEGER', defaultValue: '0' },
      { name: 'denda', mysqlType: 'DECIMAL(12,2)', sqliteType: 'NUMERIC', defaultValue: '0.00' },
      { name: 'catatan', mysqlType: 'VARCHAR(255)', sqliteType: 'TEXT', isNullable: true },
    ],
  },
  {
    name: 'perawatan',
    cluster: 'operasional',
    summary: 'Riwayat servis berkala dan perbaikan unit mobil di bengkel rekanan.',
    columns: [
      { name: 'id_perawatan', mysqlType: 'INT AUTO_INCREMENT', sqliteType: 'INTEGER', isPk: true },
      {
        name: 'id_mobil',
        mysqlType: 'INT',
        sqliteType: 'INTEGER',
        fk: { targetTable: 'mobil', targetColumn: 'id_mobil', onDelete: 'CASCADE', onUpdate: 'CASCADE', cardinality: 'N:1' },
      },
      { name: 'tanggal', mysqlType: 'DATE', sqliteType: 'TEXT' },
      { name: 'jenis_perawatan', mysqlType: 'VARCHAR(100)', sqliteType: 'TEXT' },
      { name: 'bengkel', mysqlType: 'VARCHAR(100)', sqliteType: 'TEXT', isNullable: true },
      { name: 'biaya', mysqlType: 'DECIMAL(12,2)', sqliteType: 'NUMERIC', defaultValue: '0.00' },
      { name: 'keterangan', mysqlType: 'VARCHAR(255)', sqliteType: 'TEXT', isNullable: true },
    ],
  },
];

export const BUILTIN_VIEWS_METADATA: BuiltinViewMeta[] = [
  {
    name: 'v_rental_lengkap',
    title: 'Rekap Transaksi Rental 6 Tabel',
    purpose: 'Menyatukan informasi rental dengan nama pelanggan, identitas mobil + plat, kategori, petugas, dan sopir (LEFT JOIN agar lepas kunci tetap muncul).',
    tablesUsed: ['rental', 'pelanggan', 'mobil', 'kategori_mobil', 'petugas', 'sopir'],
    keyTechniques: ['5x JOIN + 1x LEFT JOIN (sopir)', 'CONCAT(merek, tipe, plat_nomor)'],
    sampleFilterPrompt: 'Tampilkan seluruh transaksi lepas kunci (nama_sopir IS NULL) yang sedang Berjalan dari v_rental_lengkap.',
    sampleFilterQuery: `SELECT id_rental, nama_pelanggan, mobil, tanggal_mulai, total_biaya\nFROM v_rental_lengkap\nWHERE nama_sopir IS NULL AND status = 'Berjalan';`,
  },
  {
    name: 'v_ketersediaan_armada_aktif',
    title: 'Status Operasional Real-Time Armada',
    purpose: 'Memantau seluruh 30 mobil beserta status operasional aktual (Siap Sewa, Sedang Disewa, Sudah Dipesan, atau Sedang di Bengkel) dan siapa penyewa aktifnya.',
    tablesUsed: ['mobil', 'kategori_mobil', 'rental', 'pelanggan', 'sopir'],
    keyTechniques: [
      "LEFT JOIN rental dengan kondisi ganda di ON (status IN ('Berjalan','Dipesan'))",
      'CASE WHEN berlapis untuk status_operasional & layanan_sopir',
    ],
    sampleFilterPrompt: 'Filter mobil yang berstatus operasional selain Siap Sewa untuk melihat unit yang sedang sibuk/dibooking/bengkel.',
    sampleFilterQuery: `SELECT id_mobil, plat_nomor, nama_mobil, status_operasional, penyewa, layanan_sopir\nFROM v_ketersediaan_armada_aktif\nWHERE status_operasional <> 'Siap Sewa'\nORDER BY status_operasional, id_mobil;`,
  },
  {
    name: 'v_tagihan_pembayaran_rental',
    title: 'Rekonsiliasi Tagihan, Denda & Sisa Pembayaran',
    purpose: 'Menghitung total tagihan (sewa + denda), total yang sudah dibayar, dan sisa tagihan tanpa jebakan double-counting pembayaran.',
    tablesUsed: ['rental', 'pelanggan', 'mobil', 'pengembalian', 'pembayaran (derived table)'],
    keyTechniques: [
      'Derived table (subquery GROUP BY id_rental) pada pembayaran sebelum LEFT JOIN',
      'GREATEST(..., 0.00) untuk sisa_tagihan',
      'Penanganan khusus status Dibatalkan → tagihan 0',
    ],
    sampleFilterPrompt: 'Cari daftar transaksi yang status_pembayaran-nya Belum Lunas atau Belum Bayar, urutkan dari sisa_tagihan terbesar.',
    sampleFilterQuery: `SELECT id_rental, nama_pelanggan, mobil, status_rental, total_tagihan, total_dibayar, sisa_tagihan, status_pembayaran\nFROM v_tagihan_pembayaran_rental\nWHERE status_pembayaran IN ('Belum Lunas', 'Belum Bayar')\nORDER BY sisa_tagihan DESC;`,
  },
  {
    name: 'v_riwayat_pengembalian_denda',
    title: 'Audit Pengembalian & Pelunasan Denda',
    purpose: 'Membandingkan nominal denda pada pengembalian dengan pembayaran khusus berjenis Denda untuk melacak denda yang masih menunggak.',
    tablesUsed: ['pengembalian', 'rental', 'pelanggan', 'mobil', 'petugas', 'pembayaran (derived table jenis=Denda)'],
    keyTechniques: [
      "Subquery agregasi terfilter WHERE jenis = 'Denda'",
      'GREATEST(denda - denda_dibayar, 0.00)',
      'Klasifikasi status_denda (Tidak Ada Denda / Denda Lunas / Denda Belum Lunas)',
    ],
    sampleFilterPrompt: 'Tampilkan pengembalian yang status_denda-nya masih Denda Belum Lunas.',
    sampleFilterQuery: `SELECT id_pengembalian, id_rental, nama_pelanggan, mobil, nominal_denda, denda_dibayar, sisa_denda, catatan\nFROM v_riwayat_pengembalian_denda\nWHERE status_denda = 'Denda Belum Lunas';`,
  },
  {
    name: 'v_aktivitas_pelanggan',
    title: 'Segmentasi & Nilai Transaksi Pelanggan',
    purpose: 'Merekap frekuensi sewa non-batal, total nilai sewa, keterlambatan, total denda, dan segmentasi loyalitas seluruh 15 pelanggan.',
    tablesUsed: ['pelanggan', 'rental', 'pengembalian'],
    keyTechniques: [
      "Conditional aggregation COUNT(CASE WHEN r.status <> 'Dibatalkan' ...)",
      'LEFT JOIN dari pelanggan agar pelanggan tanpa transaksi tetap muncul',
      'Segmentasi CASE WHEN (Belum Transaksi / Baru / Reguler / Loyal)',
    ],
    sampleFilterPrompt: 'Tampilkan pelanggan di segmen Pelanggan Loyal beserta total transaksi dan nilai sewanya.',
    sampleFilterQuery: `SELECT id_pelanggan, nama_pelanggan, total_transaksi, total_nilai_sewa, total_denda, segmen_pelanggan\nFROM v_aktivitas_pelanggan\nWHERE segmen_pelanggan = 'Pelanggan Loyal'\nORDER BY total_nilai_sewa DESC;`,
  },
  {
    name: 'v_kinerja_sopir',
    title: 'Evaluasi Penugasan & Pendapatan Jasa Sopir',
    purpose: 'Menghitung total penugasan aktif/selesai, akumulasi hari kerja, dan pendapatan biaya_sopir untuk seluruh 10 sopir.',
    tablesUsed: ['sopir', 'rental'],
    keyTechniques: [
      'LEFT JOIN dari sopir ke rental agar sopir dengan 0 trip (Taufik Hidayat) tetap tampil',
      'Conditional SUM/COUNT mengecualikan transaksi Dibatalkan',
    ],
    sampleFilterPrompt: 'Urutkan sopir berdasarkan total_pendapatan_jasa tertinggi ke terendah.',
    sampleFilterQuery: `SELECT id_sopir, nama_sopir, tarif_per_hari, total_penugasan, total_hari_tugas, total_pendapatan_jasa\nFROM v_kinerja_sopir\nORDER BY total_pendapatan_jasa DESC, id_sopir ASC;`,
  },
];

/**
 * Generates CodeMirror SQL schema completion map (table/view -> column names).
 */
export function buildEditorSchemaCompletion(
  dynamicViews: { name: string; columns: string[] }[] = []
): Record<string, string[]> {
  const schema: Record<string, string[]> = {};
  for (const t of TABLES_METADATA) {
    schema[t.name] = t.columns.map((c) => c.name);
  }
  for (const v of dynamicViews) {
    schema[v.name] = v.columns;
  }
  return schema;
}

