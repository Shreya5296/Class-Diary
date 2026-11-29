import { describe, it, expect, beforeEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import SheetDataAuditService from '../../02-backend/apps-script/sheets/SheetDataAuditService.gs';

describe('Item 7: Sheet Data Audit & 1899 Repair Service', () => {
  let spreadsheet: any;

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    const provider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');
    provider.setMockSpreadsheet(spreadsheet);
  });

  it('scans spreadsheet and detects canonical tabs vs extra tabs', () => {
    // Add an extra tab
    spreadsheet.insertSheet('OldMeetingLinks');

    const auditRes = SheetDataAuditService.auditSpreadsheetData(spreadsheet);
    expect(auditRes.success).toBe(true);
    expect(auditRes.data.canonicalTabs.map((t: any) => t.name)).toContain('Students');
    expect(auditRes.data.canonicalTabs.map((t: any) => t.name)).toContain('ClassSessions');
    expect(auditRes.data.extraTabsCount).toBeGreaterThanOrEqual(1);
    expect(auditRes.data.extraTabs.some((t: any) => t.name === 'OldMeetingLinks')).toBe(true);
  });

  it('detects 1899 date objects or strings in schedule_time and ISO timestamps in schedule_date', () => {
    const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
    // Row 1: clean
    csSheet.appendRow(['STU_1', 'Stu 1', '2026-12-01', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);
    // Row 2: 1899 date object
    const legacyDate = new Date(1899, 11, 30, 14, 30);
    csSheet.appendRow(['STU_2', 'Stu 2', '2026-12-01T00:00:00.000Z', legacyDate, 'NOT_MARKED', 'SCHEDULED', false, '', '']);
    // Row 3: 1899 string
    csSheet.appendRow(['STU_3', 'Stu 3', '2026-12-02', '1899-12-30T16:00:00.000Z', 'NOT_MARKED', 'SCHEDULED', false, '', '']);

    const auditRes = SheetDataAuditService.auditSpreadsheetData(spreadsheet);
    expect(auditRes.success).toBe(true);
    expect(auditRes.data.legacy1899TimeCount).toBe(2);
    expect(auditRes.data.timestampDateCount).toBe(1);
    expect(auditRes.data.totalIssuesFound).toBe(3);
  });

  it('repairs 1899 date objects/strings into HH:MM and timestamp dates into YYYY-MM-DD', () => {
    const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
    const legacyDate = new Date(1899, 11, 30, 14, 30);
    csSheet.appendRow(['STU_2', 'Stu 2', '2026-12-01T00:00:00.000Z', legacyDate, 'NOT_MARKED', 'SCHEDULED', false, '', '']);
    csSheet.appendRow(['STU_3', 'Stu 3', '2026-12-02', '1899-12-30T16:00:00.000Z', 'NOT_MARKED', 'SCHEDULED', false, '', '']);

    const repairRes = SheetDataAuditService.repairClassSessionsLegacyValues(spreadsheet);
    expect(repairRes.success).toBe(true);
    expect(repairRes.repairedCount).toBe(2);

    // Re-audit should show zero legacy issues
    const auditAfter = SheetDataAuditService.auditSpreadsheetData(spreadsheet);
    expect(auditAfter.data.legacy1899TimeCount).toBe(0);
    expect(auditAfter.data.timestampDateCount).toBe(0);

    const rows = csSheet.getData();
    expect(rows[1][2]).toBe('2026-12-01');
    expect(rows[1][3]).toBe('14:30');
    expect(rows[2][2]).toBe('2026-12-02');
  });
});
