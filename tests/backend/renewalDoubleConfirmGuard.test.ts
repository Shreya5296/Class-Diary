import { describe, it, expect, beforeEach } from 'vitest';
import { createRequire } from 'module';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

const require = createRequire(import.meta.url);
const SheetRegistry = require('../../02-backend/apps-script/sheets/SheetRegistry.gs');
const SpreadsheetBootstrap = require('../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs');
const RenewalService = require('../../02-backend/apps-script/packages/RenewalService.gs');
const PackageRepository = require('../../02-backend/apps-script/packages/PackageRepository.gs');

describe('Item 1: Renewal idempotency across duplicate confirms', () => {
  let ss: MockSpreadsheet;
  const actor = { actorId: 'usr_admin', email: 'ashreya0502@gmail.com', role: 'admin', requestId: 'req_dup_ren' };

  beforeEach(() => {
    ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(ss);
    // @ts-ignore
    globalThis.__renewalIdempCache = {};
    // @ts-ignore
    globalThis.__mockPropertiesStore = {};
  });

  it('creates only one package and one payment when confirmed twice (same key OR different key)', () => {
    const stu = ss.getSheetByName('Students')!;
    stu.appendRow(['STU_T1', 'Test Renew', 'Parent', '9999999999', '', '', '', 'Math', 'INACTIVE', '']);
    const pkg = ss.getSheetByName('Packages')!;
    pkg.appendRow(['STU_T1', 'Test Renew', 'Per Class', 'INR', 8000, 1000, 8, '2026-10-01', '2026-11-26', '', 60, 'Mon - 4:00 PM']);

    const basePayload = {
      student_id: 'STU_T1',
      plan_type: 'Per Class',
      currency: 'INR',
      per_class: 1000,
      package_price: 16000,
      new_classes_purchased: 16,
      class_duration: 60,
      start_date: '2026-12-28',
      end_date: '2027-04-12',
      schedules: [{ day_of_week: 'MONDAY', start_time: '16:00', end_time: '17:00' }],
      payment: { record_payment: true, amount: 16000, currency: 'INR', payment_date: '2026-12-26' },
    };

    const r1 = RenewalService.Packages_renew(ss, { ...basePayload, idempotency_key: 'ren_confirm_1' }, actor);
    expect(r1.success).toBe(true);

    // Same idempotency key replay
    const r2 = RenewalService.Packages_renew(ss, { ...basePayload, idempotency_key: 'ren_confirm_1' }, actor);
    expect(r2.success).toBe(true);

    // Different idempotency key with identical confirmation payload (e.g. reopened modal / double confirm)
    const r3 = RenewalService.Packages_renew(ss, { ...basePayload, idempotency_key: 'ren_confirm_2' }, actor);
    expect(r3.success).toBe(true);
    expect(r3.data.idempotentRetry).toBe(true);

    const allPkgs = PackageRepository.Packages_getByStudentId(ss, 'STU_T1');
    expect(allPkgs.length).toBe(2); // original + exactly ONE renewal package
    const pays = ss.getSheetByName('Payments')!.getDataRange().getValues().slice(1);
    expect(pays.length).toBe(1); // exactly ONE payment
  });
});
