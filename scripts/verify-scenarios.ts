import fs from 'node:fs';
import path from 'node:path';
import initSqlJs from 'sql.js';
import { SEED_SQL } from '../src/data/seedSql';
import { SCENARIOS, TRACKS } from '../src/data/scenarios';
import { BUILTIN_VIEWS_METADATA } from '../src/data/schemaMetadata';
import { gradeScenario, createCleanSnapshot } from '../src/engine/grader';
import { preprocessMySql } from '../src/engine/mysqlShim';

async function main() {
  const rootDir = process.cwd();
  const rawSeedFile = fs.readFileSync(path.join(rootDir, 'src/data/seed.sql'), 'utf8');

  if (rawSeedFile.trim() !== SEED_SQL.trim()) {
    throw new Error('Drift detected between src/data/seed.sql and src/data/seedSql.ts!');
  }

  if (SCENARIOS.length < 26) {
    throw new Error(`Expected at least 26 scenarios, found ${SCENARIOS.length}`);
  }

  const SQL = await initSqlJs();

  // 1. Verify edge cases in seed.sql per PRD Section 6.2
  const db = createCleanSnapshot(SQL);
  const edgeChecks = {
    lepasKunci: Number(db.exec('SELECT COUNT(*) FROM rental WHERE id_sopir IS NULL')[0].values[0][0]),
    pelangganTanpaRental: Number(
      db.exec('SELECT COUNT(*) FROM pelanggan pl LEFT JOIN rental r ON pl.id_pelanggan = r.id_pelanggan WHERE r.id_rental IS NULL')[0].values[0][0]
    ),
    mobilTanpaPerawatan: Number(
      db.exec('SELECT COUNT(*) FROM mobil m LEFT JOIN perawatan p ON m.id_mobil = p.id_mobil WHERE p.id_perawatan IS NULL')[0].values[0][0]
    ),
    mobilStatusPerawatan: Number(
      db.exec("SELECT COUNT(*) FROM mobil WHERE status = 'Perawatan'")[0].values[0][0]
    ),
    rentalDibatalkan: Number(
      db.exec("SELECT COUNT(*) FROM rental WHERE status = 'Dibatalkan'")[0].values[0][0]
    ),
    pengembalianBerdenda: Number(
      db.exec('SELECT COUNT(*) FROM pengembalian WHERE denda > 0')[0].values[0][0]
    ),
  };

  for (const [key, val] of Object.entries(edgeChecks)) {
    if (val < 1) {
      throw new Error(`Seed data failed required edge case "${key}": count=${val}`);
    }
  }

  // 2. Verify all 6 built-in views and sample filter queries
  for (const viewMeta of BUILTIN_VIEWS_METADATA) {
    const viewRes = db.exec(`SELECT * FROM \`${viewMeta.name}\`;`);
    if (viewRes.length === 0 || viewRes[0].values.length === 0) {
      throw new Error(`Built-in view ${viewMeta.name} returned 0 rows!`);
    }
    const samplePrep = preprocessMySql(viewMeta.sampleFilterQuery);
    const sampleRes = db.exec(samplePrep.rewrittenSql);
    if (sampleRes.length === 0 || sampleRes[0].values.length === 0) {
      throw new Error(`Sample filter query for ${viewMeta.name} returned 0 rows!`);
    }
  }
  db.close();

  // 3. Grade all 26+ scenarios against their referenceQuery using the real Result-Based Auto-Grader
  console.log(`\nVerifying ${SCENARIOS.length} scenarios across ${TRACKS.length} tracks...`);
  let passedCount = 0;

  for (const scenario of SCENARIOS) {
    const result = gradeScenario(SQL, scenario, scenario.referenceQuery);
    if (!result.passed) {
      console.error(`FAIL [${scenario.id}] ${scenario.title}:`, result.summary, result.details);
      process.exit(1);
    }
    passedCount++;
    console.log(
      `  PASS [${scenario.id}] ${scenario.title} -> ${result.summary}`
    );
  }

  // 4. Negative sanity checks on Auto-Grader diagnostics
  const t202 = SCENARIOS.find((s) => s.id === 't2-02')!;
  const badInnerJoin = gradeScenario(
    SQL,
    t202,
    `SELECT r.id_rental, pl.nama_pelanggan, CONCAT(m.merek, ' ', m.tipe) AS unit_mobil, s.nama_sopir AS layanan_sopir, r.status
     FROM rental r JOIN pelanggan pl ON r.id_pelanggan = pl.id_pelanggan JOIN mobil m ON r.id_mobil = m.id_mobil JOIN sopir s ON r.id_sopir = s.id_sopir;`
  );
  if (badInnerJoin.passed || !badInnerJoin.details.some((d) => d.includes('LEFT JOIN'))) {
    throw new Error('Negative test failed: t2-02 INNER JOIN trap was not diagnosed properly');
  }

  const t403 = SCENARIOS.find((s) => s.id === 't4-03')!;
  const unsafeUpdate = gradeScenario(SQL, t403, `UPDATE mobil SET status = 'Perawatan';`);
  if (unsafeUpdate.passed) {
    throw new Error('Negative test failed: t403 UPDATE without WHERE must be rejected');
  }

  console.log(
    `\nAll ${passedCount}/${SCENARIOS.length} scenarios + 6 built-in view challenges + negative trap checks PASSED!\n`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

