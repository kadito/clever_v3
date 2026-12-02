// Dry run: prices migrated work sheets (no pricingSnapshot) with the OLD app rates.
// Reads the local bucket backup, writes patched copies to a local folder. Never touches R2.
// Usage: node_modules/.bin/tsx scripts/backfill-folhas-obra.mjs [backupDir] [outDir]
import fs from 'node:fs';
import path from 'node:path';
import { recalculateWorkSheetPricingSnapshot } from '../packages/shared/src/types/work-sheets/validation.ts';

const BACKUP_DIR = process.argv[2] ?? 'scripts/clever-content-test-backup-2026-11-08T14-40-54';
const OUT_DIR =
  process.argv[3] ?? '/Users/kadito/.kiro/crew/workspace/exports/backfill-folhas-obra-test';
const CUTOFF = '2026-09-10';
const UPDATED_BY = 'backfill-2026-11-17';

// Old Vue 2 app (old_src/views/folhas-obra/FolhaObraForm.vue)
const OLD_RATES = {
  hourlyRateWeekday: 45,
  hourlyRateWeekendHoliday: 60,
  mileageRatePerKm: 0.4,
  travelFeeShort: 35,
  travelFeeLong: 50,
  travelFeeThresholdKm: 180,
  minimumHours: 1,
};

const now = new Date().toISOString();
const workSheetsDir = path.join(BACKUP_DIR, 'objects/content/work-sheets');
const indexKey = 'objects/indexes/work-sheets-index.json';

function round2(value) {
  return Math.round(value * 100) / 100;
}

function isWeekend(dateString) {
  const day = new Date(`${dateString}T12:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}

function checkRecord(record) {
  const issues = [];
  const request = record.data.request ?? {};
  const displacement = record.data.displacement ?? {};
  if (!request.arrivalTime || !request.departureTime) issues.push('missing arrival/departure time');
  else if (request.arrivalTime === request.departureTime) issues.push('zero duration (price 0)');
  if (displacement.hasDisplacement && !displacement.totalKms) issues.push('displacement with 0 km');
  if (displacement.hasDisplacement && displacement.totalKms !== 2 * (displacement.oneWayKms ?? 0)) {
    issues.push(`totalKms ${displacement.totalKms} != 2 x oneWayKms ${displacement.oneWayKms}`);
  }
  if (!displacement.hasDisplacement && displacement.totalKms) issues.push('km without displacement flag (km ignored)');
  const day = (request.assistanceDate ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day))) {
    issues.push(`odd assistanceDate "${request.assistanceDate}"`);
  } else if (isWeekend(day) && !displacement.weekendHoliday) {
    issues.push('assistanceDate on a weekend but weekendHoliday=false (flag kept)');
  }
  return issues;
}

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2) + '\n');
}

const manifest = [];
const skipped = [];
const issuesByUuid = {};
const patchedByUuid = {};
const samples = [];
const files = fs.readdirSync(workSheetsDir).filter((name) => name.endsWith('.json'));

for (const file of files) {
  const record = JSON.parse(fs.readFileSync(path.join(workSheetsDir, file), 'utf8'));
  const isMigrated = record.createdBy === 'migration';
  const isOld = record.createdAt < CUTOFF;
  if (record.data.pricingSnapshot || record.isDeleted || (!isMigrated && !isOld)) {
    skipped.push({ uuid: record.uuid, createdBy: record.createdBy, createdAt: record.createdAt, reason: record.data.pricingSnapshot ? 'has snapshot' : record.isDeleted ? 'deleted' : 'not migrated and created after cutoff, no snapshot' });
    continue;
  }

  const request = record.data.request ?? {};
  const displacement = record.data.displacement ?? {};
  const snapshot = recalculateWorkSheetPricingSnapshot(OLD_RATES, {
    weekendHoliday: displacement.weekendHoliday ?? false,
    hasDisplacement: displacement.hasDisplacement ?? false,
    totalKms: displacement.totalKms ?? 0,
    arrivalTime: request.arrivalTime ?? '',
    departureTime: request.departureTime ?? '',
  });

  const patched = {
    ...record,
    version: record.version + 1,
    updatedAt: now,
    updatedBy: UPDATED_BY,
    data: { ...record.data, pricingSnapshot: snapshot },
  };
  const key = `objects/content/work-sheets/${record.uuid}.json`;
  writeJson(path.join(OUT_DIR, key), patched);
  patchedByUuid[record.uuid] = snapshot.calculated;

  const issues = checkRecord(record);
  if (issues.length > 0) issuesByUuid[record.uuid] = issues;
  manifest.push({
    uuid: record.uuid,
    key,
    paymentMethod: displacement.paymentMethod ?? '(none)',
    warranty: record.data.otherData?.warranty ?? false,
    hours: snapshot.calculated.laborHours,
    totalKms: displacement.totalKms ?? 0,
    newTotalPrice: snapshot.calculated.totalPrice,
  });
  if (samples.length < 3) {
    samples.push({
      uuid: record.uuid,
      before: { version: record.version, updatedAt: record.updatedAt, updatedBy: record.updatedBy, pricingSnapshot: null },
      after: { version: patched.version, updatedAt: patched.updatedAt, updatedBy: patched.updatedBy, pricingSnapshot: snapshot },
    });
  }
}

// Index: the list/search entries carry laborPrice etc. (see extractIndexFields in routes/work-sheets.ts)
const index = JSON.parse(fs.readFileSync(path.join(BACKUP_DIR, indexKey), 'utf8'));
let indexPatched = 0;
const patchedIndex = {
  ...index,
  lastUpdated: now,
  items: index.items.map((item) => {
    const calculated = patchedByUuid[item.uuid];
    if (!calculated) return item;
    indexPatched += 1;
    return {
      ...item,
      updatedAt: now,
      displacementRate: calculated.travelFee,
      kmsPrice: calculated.mileagePrice,
      hourlyRate: calculated.hourlyRate,
      laborPrice: calculated.laborPrice,
      totalPrice: calculated.totalPrice,
    };
  }),
};
writeJson(path.join(OUT_DIR, indexKey), patchedIndex);
writeJson(path.join(OUT_DIR, 'manifest.json'), { generatedAt: now, rates: OLD_RATES, items: manifest, skipped });

// Summary
const totalEur = round2(manifest.reduce((sum, item) => sum + item.newTotalPrice, 0));
const byMethod = {};
for (const item of manifest) {
  const entry = (byMethod[item.paymentMethod] ??= { count: 0, total: 0 });
  entry.count += 1;
  entry.total = round2(entry.total + item.newTotalPrice);
}
console.log(`Patched records: ${manifest.length} (index entries patched: ${indexPatched})`);
console.log(`Total EUR: ${totalEur}`);
console.log('By payment method:', JSON.stringify(byMethod, null, 2));
console.log(`Zero hours: ${manifest.filter((item) => item.hours === 0).length}`);
console.log(`Zero km: ${manifest.filter((item) => item.totalKms === 0).length}`);
console.log('Skipped:', JSON.stringify(skipped, null, 2));
console.log('Records that do not fit the rules:', JSON.stringify(issuesByUuid, null, 2));
console.log('Samples:', JSON.stringify(samples, null, 2));
console.log(`Output: ${OUT_DIR}`);
