/**
 * StudentService: Business logic, validation, and lifecycle.
 */

var _stuIdGen = typeof generateStudentId === 'function' ? { generateStudentId: generateStudentId } : (typeof require !== 'undefined' ? require('../shared/IdGenerator.gs') : null);
var _stuVal = typeof validateStudentInput === 'function' ? { validateStudentInput: validateStudentInput } : (typeof require !== 'undefined' ? require('./StudentValidation.gs') : null);
var _stuRepo = typeof Students_getAll === 'function' ? {
  Students_getAll: Students_getAll,
  Students_getById: Students_getById,
  Students_insert: Students_insert,
  Students_update: typeof Students_repoUpdate === 'function' ? Students_repoUpdate : Students_update
} : (typeof require !== 'undefined' ? require('./StudentRepository.gs') : null);
var _stuLock = typeof withLock === 'function' ? { withLock: withLock } : (typeof require !== 'undefined' ? require('../sheets/LockManager.gs') : null);
var _stuSchedSvc = typeof Schedules_list === 'function' ? { Schedules_list: Schedules_list } : (typeof require !== 'undefined' ? require('../classes/ClassScheduleService.gs') : null);
var _stuClsRepo = typeof Classes_getAll === 'function' ? { Classes_getAll: Classes_getAll } : (typeof require !== 'undefined' ? require('../classes/ClassRepository.gs') : null);
var _stuStatusSync = typeof applyDerivedStatusToStudents === 'function' ? { applyDerivedStatusToStudents: applyDerivedStatusToStudents } : (typeof require !== 'undefined' ? require('./StudentStatusSync.gs') : null);
var _stuPendingStore = typeof PendingMakeups_getCount === 'function' ? { PendingMakeups_getCount: PendingMakeups_getCount } : (typeof require !== 'undefined' ? (function() { try { return require('../classes/PendingMakeupStore.gs'); } catch (e) { return null; } })() : null);
var _stuReg = {
  get SHEET_NAMES() {
    if (typeof SHEET_NAMES !== 'undefined' && SHEET_NAMES) return SHEET_NAMES;
    if (typeof require !== 'undefined') return require('../sheets/SheetRegistry.gs').SHEET_NAMES;
    return {};
  },
  getExpectedHeaders: function(name) {
    if (typeof getExpectedHeaders === 'function') return getExpectedHeaders(name);
    if (typeof require !== 'undefined') return require('../sheets/SheetRegistry.gs').getExpectedHeaders(name);
    return null;
  }
};
var _stuMap = typeof createHeaderMap === 'function' ? { createHeaderMap: createHeaderMap, rowToRecord: rowToRecord, recordToRow: recordToRow } : (typeof require !== 'undefined' ? require('../sheets/HeaderMapper.gs') : null);
var _stuCacheClear = typeof SheetCache_clear === 'function' ? SheetCache_clear : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_clear : null);
var _stuCacheGetRows = typeof SheetCache_getRows === 'function' ? SheetCache_getRows : (typeof require !== 'undefined' ? (function() { try { return require('../sheets/SheetCache.gs').SheetCache_getRows; } catch(e) { return null; } })() : null);
var _stuColorSvc = typeof recolorStudentsRow === 'function' ? {
  recolorStudentsRow: recolorStudentsRow,
  recolorStudentsSheet: recolorStudentsSheet,
  recolorClassSessionsRange: typeof recolorClassSessionsRange === 'function' ? recolorClassSessionsRange : null,
  recolorPaymentsSheet: typeof recolorPaymentsSheet === 'function' ? recolorPaymentsSheet : null
} : (typeof require !== 'undefined' ? (function() { try { return require('../sheets/SheetRowColorService.gs'); } catch(e) { return null; } })() : null);

function _stuRecolorAfterWrite(spreadsheet, rowIndex, precomputedStatus, precomputedLastCol) {
  try {
    var svc = (typeof recolorStudentsRow === 'function')
      ? { recolorStudentsRow: recolorStudentsRow, recolorStudentsSheet: recolorStudentsSheet }
      : _stuColorSvc;
    if (!svc || !spreadsheet) return;
    var sheet = spreadsheet.getSheetByName(_stuReg.SHEET_NAMES.STUDENTS || 'Students');
    if (!sheet) return;
    if (rowIndex && typeof svc.recolorStudentsRow === 'function') {
      svc.recolorStudentsRow(sheet, rowIndex, precomputedStatus, precomputedLastCol);
    } else if (typeof svc.recolorStudentsSheet === 'function') {
      svc.recolorStudentsSheet(sheet);
    }
  } catch (e) {
    var msg = '[SheetRowColor] Students recolor failed: ' + (e && e.message ? e.message : String(e));
    if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') Logger.log(msg);
    else if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn(msg);
  }
}

function _stuRecolorPaymentsAfterWrite(spreadsheet, studentId) {
  try {
    var sid = String(studentId || '').trim();
    if (!spreadsheet || !sid) return;
    var fn = typeof recolorPaymentsForStudent === 'function'
      ? recolorPaymentsForStudent
      : (typeof require !== 'undefined' ? require('../sheets/SheetRowColorService.gs').recolorPaymentsForStudent : null);
    if (fn) fn(spreadsheet, sid);
  } catch (e) {}
}

function _hasActiveSchedulesOrSessions(spreadsheet, studentId) {
  if (_stuSchedSvc && _stuSchedSvc.Schedules_list) {
    try {
      var res = _stuSchedSvc.Schedules_list(spreadsheet, studentId);
      var scheds = res && res.data ? res.data : [];
      if (scheds && scheds.length > 0 && scheds.some(function(s) { return s.is_active !== false && String(s.is_active) !== 'false'; })) {
        return { hasActive: true, reason: 'recurring schedules' };
      }
    } catch (e) {}
  }
  if (_stuClsRepo && _stuClsRepo.Classes_getAll) {
    try {
      var sessions = _stuClsRepo.Classes_getAll(spreadsheet);
      var nowTime = new Date().getTime() - 60000;
      for (var i = 0; i < sessions.length; i++) {
        var c = sessions[i];
        if (c.student_id === studentId) {
          var status = c.session_status || c.status;
          if (status === 'SCHEDULED') {
            var start = c.scheduled_start || c.start_time;
            if (start && new Date(start).getTime() >= nowTime) {
              return { hasActive: true, reason: 'active future class sessions' };
            }
          }
        }
      }
    } catch (e) {}
  }
  return { hasActive: false };
}

function _cleanPhone(p) {
  if (!p) return '';
  var s = String(p).trim();
  return s.charAt(0) === "'" ? s.substring(1) : s;
}

function Students_enrich(s) {
  if (!s) return s;
  var copy = Object.assign({}, s);
  copy.has_password = Boolean(s.password_hash && String(s.password_hash).trim() !== '');
  delete copy.password_hash;
  delete copy.password_salt;
  delete copy.password_version;
  copy.student_name = s.student_name || s.full_name || (s.first_name ? (s.first_name + (s.last_name ? ' ' + s.last_name : '')).trim() : '');
  copy.full_name = copy.student_name;
  copy.parent_name = s.parent_name || s.parent_guardian_name || '';
  copy.parent_phone = _cleanPhone(s.parent_phone || s.primary_phone || s.phone || '');
  copy.student_phone = _cleanPhone(s.student_phone || s.secondary_phone || '');
  copy.parent_email = s.parent_email || s.email || '';
  copy.student_email = s.student_email || '';
  copy.phone = copy.parent_phone;
  copy.email = copy.parent_email;
  copy.subject = s.subject || '';
  copy.subjects = s.subjects || (copy.subject ? copy.subject.split(',').map(function(item) { return item.trim(); }).filter(Boolean) : []);
  copy.status = String(s.status || s.student_status || 'ACTIVE').trim().toUpperCase();
  copy.student_status = copy.status;
  copy.notes = s.notes || '';
  copy.primary_meeting_link = s.primary_meeting_link || s.meeting_link || '';
  var pCountFn = typeof PendingMakeups_getCount === 'function' ? PendingMakeups_getCount : (_stuPendingStore && _stuPendingStore.PendingMakeups_getCount);
  if (pCountFn && s.student_id) {
    var pCount = pCountFn(s.student_id);
    if (pCount > 0) copy.pending_makeups_count = pCount;
  }
  return copy;
}

function Students_create(spreadsheet, data, actor) {
  var rawName = data.student_name || data.full_name || (data.first_name ? (data.first_name + (data.last_name ? ' ' + data.last_name : '')).trim() : '');
  var rawParent = data.parent_name || data.parent_guardian_name || '';
  var rawParentPhone = data.parent_phone || data.primary_phone || data.phone || '';
  var rawStudentPhone = data.student_phone || data.secondary_phone || '';
  var rawParentEmail = data.parent_email || data.email || '';
  var rawStudentEmail = data.student_email || '';
  var rawSubject = data.subject !== undefined ? data.subject : (data.subjects !== undefined ? data.subjects : '');
  if (Array.isArray(rawSubject)) {
    rawSubject = rawSubject.join(', ');
  } else {
    rawSubject = String(rawSubject || '').trim();
  }
  var rawNotes = data.notes !== undefined ? String(data.notes).trim() : (data.internal_summary !== undefined ? String(data.internal_summary).trim() : '');
  var rawMeetingLink = data.primary_meeting_link !== undefined ? String(data.primary_meeting_link).trim() : (data.meeting_link !== undefined ? String(data.meeting_link).trim() : '');

  var normalized = {
    student_name: String(rawName || '').trim(),
    parent_name: String(rawParent || '').trim(),
    parent_phone: String(rawParentPhone || '').trim(),
    student_phone: String(rawStudentPhone || '').trim(),
    parent_email: String(rawParentEmail || '').trim(),
    student_email: String(rawStudentEmail || '').trim(),
    subject: rawSubject,
    status: data.status ? String(data.status).trim().toUpperCase() : (data.student_status ? String(data.student_status).trim().toUpperCase() : 'ACTIVE'),
    notes: rawNotes,
    primary_meeting_link: rawMeetingLink
  };

  var v = _stuVal.validateStudentInput(normalized, false);
  if (!v.valid) {
    var errMsgs = Object.keys(v.errors).map(function(k) { return v.errors[k]; }).join(', ');
    return { success: false, code: 'VALIDATION_ERROR', message: 'Student validation failed: ' + errMsgs, details: v.errors };
  }

  var now = new Date().toISOString();
  var lockFn = _stuLock && _stuLock.withLock ? _stuLock.withLock : function(timeout, fn) { return { success: true, result: fn() }; };
  var lockRes = lockFn(10000, function() {
    var existingStudents = Array.isArray(data._preloadedExistingStudents)
      ? data._preloadedExistingStudents
      : (_stuRepo.Students_getAll(spreadsheet) || []);
    var existingIds = existingStudents.map(function(s) { return s.student_id; });
    var studentId = _stuIdGen.generateStudentId(existingIds);

    if (existingIds.indexOf(studentId) !== -1 || (!Array.isArray(data._preloadedExistingStudents) && _stuRepo.Students_getById(spreadsheet, studentId))) {
      throw new Error('Collision detected for student ID: ' + studentId);
    }

    var record = {
      student_id: studentId,
      student_name: normalized.student_name,
      parent_name: normalized.parent_name,
      parent_phone: normalized.parent_phone,
      student_phone: normalized.student_phone,
      parent_email: normalized.parent_email,
      student_email: normalized.student_email,
      subject: normalized.subject,
      status: normalized.status,
      notes: normalized.notes,
      primary_meeting_link: normalized.primary_meeting_link,
      created_at: now,
      updated_at: now,
      archived_at: ''
    };

    _stuRepo.Students_insert(spreadsheet, record);
    var stuSheetNew = spreadsheet.getSheetByName(_stuReg.SHEET_NAMES.STUDENTS || 'Students');
    if (stuSheetNew) {
      var insertedRow = stuSheetNew._lastInsertedRow || stuSheetNew.getLastRow();
      record._rowIndex = insertedRow;
      _stuRecolorAfterWrite(
        spreadsheet,
        insertedRow,
        normalized.status,
        stuSheetNew._lastHeaderLength
      );
    }

    return { success: true, data: Students_enrich(record) };
  });

  if (!lockRes.success) {
    return {
      success: false,
      code: lockRes.code || 'CONFLICT',
      message: lockRes.message || 'Could not acquire lock to create student'
    };
  }

  return lockRes.result;
}

function Students_update(spreadsheet, studentId, updates, actor) {
  var existing = _stuRepo.Students_getById(spreadsheet, studentId);
  if (!existing) {
    return { success: false, code: 'RECORD_NOT_FOUND', message: 'Student not found: ' + studentId };
  }

  var normalized = Object.assign({}, updates);
  if (updates.full_name !== undefined && updates.student_name === undefined) {
    normalized.student_name = updates.full_name;
  }
  if (updates.parent_guardian_name !== undefined && updates.parent_name === undefined) {
    normalized.parent_name = updates.parent_guardian_name;
  }
  if (updates.primary_phone !== undefined && updates.parent_phone === undefined) {
    normalized.parent_phone = updates.primary_phone;
  }
  if (updates.email !== undefined && updates.parent_email === undefined) {
    normalized.parent_email = updates.email;
  }
  if (updates.subjects !== undefined && updates.subject === undefined) {
    normalized.subject = Array.isArray(updates.subjects) ? updates.subjects.join(', ') : updates.subjects;
  } else if (Array.isArray(updates.subject)) {
    normalized.subject = updates.subject.join(', ');
  }
  if (updates.status !== undefined && updates.status !== null) {
    normalized.status = String(updates.status).trim().toUpperCase();
  }
  if (updates.student_status !== undefined && updates.student_status !== null) {
    normalized.student_status = String(updates.student_status).trim().toUpperCase();
  }

  var v = _stuVal.validateStudentInput(normalized, true);
  if (!v.valid) {
    var errMsgs = Object.keys(v.errors).map(function(k) { return v.errors[k]; }).join(', ');
    return { success: false, code: 'VALIDATION_ERROR', message: 'Validation failed: ' + errMsgs, details: v.errors };
  }

  var safeUpdates = {};
  var allowedFields = [
    'student_name', 'parent_name', 'parent_phone', 'student_phone',
    'parent_email', 'student_email', 'subject', 'status', 'notes', 'primary_meeting_link'
  ];

  for (var i = 0; i < allowedFields.length; i++) {
    var f = allowedFields[i];
    if (normalized[f] !== undefined) {
      var val = normalized[f] !== null ? String(normalized[f]).trim() : '';
      if ((f === 'student_phone' || f === 'student_email') && val === '' && existing[f]) {
        safeUpdates[f] = existing[f];
      } else if (f === 'status') {
        safeUpdates[f] = String(val).trim().toUpperCase();
      } else {
        safeUpdates[f] = val;
      }
    }
  }

  if (normalized.student_status !== undefined && safeUpdates.status === undefined) {
    safeUpdates.status = String(normalized.student_status).trim();
  }

  if (safeUpdates.status === 'INACTIVE' || safeUpdates.status === 'ARCHIVED') {
    var activeCheck = _hasActiveSchedulesOrSessions(spreadsheet, studentId);
    if (activeCheck.hasActive) {
      return {
        success: false,
        code: 'ACTIVE_SCHEDULE_EXISTS',
        message: 'Cannot deactivate student: Student has ' + activeCheck.reason + '. Please cancel or remove all future sessions and recurring schedules before setting student to inactive.'
      };
    }
  }

  safeUpdates.updated_at = new Date().toISOString();

  var updated = _stuRepo.Students_update(spreadsheet, studentId, safeUpdates);
  if (safeUpdates.status !== undefined) {
    var stuSheetUpd = spreadsheet.getSheetByName(_stuReg.SHEET_NAMES.STUDENTS || 'Students');
    _stuRecolorAfterWrite(spreadsheet, existing._rowIndex, safeUpdates.status, stuSheetUpd ? stuSheetUpd._lastHeaderLength : null);
  }
  _stuRecolorPaymentsAfterWrite(spreadsheet, studentId);

  return { success: true, data: Students_enrich(updated) };
}

function Students_archive(spreadsheet, studentId, actor) {
  var existing = _stuRepo.Students_getById(spreadsheet, studentId);
  if (!existing) {
    return { success: false, code: 'RECORD_NOT_FOUND', message: 'Student not found: ' + studentId };
  }
  var activeCheck = _hasActiveSchedulesOrSessions(spreadsheet, studentId);
  if (activeCheck.hasActive) {
    return {
      success: false,
      code: 'ACTIVE_SCHEDULE_EXISTS',
      message: 'Cannot deactivate student: Student has ' + activeCheck.reason + '. Please cancel or remove all future sessions and recurring schedules before setting student to inactive.'
    };
  }
  var now = new Date().toISOString();
  var updated = _stuRepo.Students_update(spreadsheet, studentId, {
    status: 'INACTIVE',
    archived_at: now,
    updated_at: now
  });
  _stuRecolorAfterWrite(spreadsheet, existing._rowIndex);

  return { success: true, data: Students_enrich(updated) };
}

function Students_reactivate(spreadsheet, studentId, actor) {
  var existing = _stuRepo.Students_getById(spreadsheet, studentId);
  if (!existing) {
    return { success: false, code: 'RECORD_NOT_FOUND', message: 'Student not found: ' + studentId };
  }
  var now = new Date().toISOString();
  var updated = _stuRepo.Students_update(spreadsheet, studentId, {
    status: 'ACTIVE',
    updated_at: now
  });
  _stuRecolorAfterWrite(spreadsheet, existing._rowIndex);

  return { success: true, data: Students_enrich(updated) };
}

function Students_list(spreadsheet, filter) {
  var rawRecords = _stuRepo.Students_getAll(spreadsheet);
  var applyStatusFn = typeof applyDerivedStatusToStudents === 'function' ? applyDerivedStatusToStudents : (_stuStatusSync && _stuStatusSync.applyDerivedStatusToStudents);
  var records = applyStatusFn ? applyStatusFn(spreadsheet, rawRecords) : rawRecords;
  var status = filter && filter.status ? String(filter.status).trim() : 'ALL';
  var search = filter && (filter.search || filter.query) ? String(filter.search || filter.query).toLowerCase().trim() : '';

  var filtered = records.filter(function(s) {
    var sStatus = s.status || s.student_status || 'ACTIVE';
    if (status && status !== 'ALL' && sStatus !== status) return false;
    if (search) {
      var sName = String(s.student_name || s.full_name || (s.first_name ? s.first_name + ' ' + (s.last_name || '') : '')).toLowerCase();
      var pName = String(s.parent_name || s.parent_guardian_name || '').toLowerCase();
      var phone = String(s.parent_phone || s.student_phone || s.primary_phone || '').toLowerCase();
      var email = String(s.parent_email || s.student_email || s.email || '').toLowerCase();
      var subj = String(s.subject || '').toLowerCase();
      var notes = String(s.notes || '').toLowerCase();
      if (sName.indexOf(search) === -1 &&
          pName.indexOf(search) === -1 &&
          phone.indexOf(search) === -1 &&
          email.indexOf(search) === -1 &&
          subj.indexOf(search) === -1 &&
          notes.indexOf(search) === -1) {
        return false;
      }
    }
    return true;
  });

  var enrichedList = filtered.map(function(s) {
    return Students_enrich(s);
  });

  return { success: true, data: enrichedList, meta: { total: filtered.length } };
}

function _deleteStudentRowsFromSheet(sheet, studentId, sheetName, notes, spreadsheet) {
  if (!sheet) {
    if (notes && sheetName) {
      notes.push(sheetName.toLowerCase() + ': sheet not found');
    }
    return 0;
  }
  var data = [];
  if (typeof sheet.getDataRange === 'function') {
    var dr = sheet.getDataRange();
    data = dr && typeof dr.getValues === 'function' ? dr.getValues() : [];
  } else if (typeof sheet.getData === 'function') {
    data = sheet.getData() || [];
  } else {
    var getRowsFn = typeof SheetCache_getRows === 'function' ? SheetCache_getRows : _stuCacheGetRows;
    data = getRowsFn ? getRowsFn(sheet) : [];
  }
  if (!data || data.length <= 1) return 0;

  var headerRow = data[0];
  var stuIdColIndex = -1;
  for (var c = 0; c < headerRow.length; c++) {
    var h = String(headerRow[c] || '').trim().toLowerCase().replace(/[\s_]+/g, '');
    if (h === 'studentid') {
      stuIdColIndex = c;
      break;
    }
  }
  if (stuIdColIndex === -1) {
    if (notes && sheetName) {
      notes.push(sheetName.toLowerCase() + ': no student_id column found');
    }
    return 0;
  }

  var targetSid = String(studentId || '').trim().replace(/^'/, '');
  var rowsToDelete = [];
  for (var r = 1; r < data.length; r++) {
    var val = String(data[r][stuIdColIndex] || '').trim().replace(/^'/, '');
    if (val === targetSid) {
      rowsToDelete.push(r + 1);
    }
  }

  if (rowsToDelete.length === 0) return 0;

  rowsToDelete.sort(function(a, b) { return b - a; });
  var blocks = [];
  if (typeof sheet.deleteRows === 'function') {
    var dIdx = 0;
    while (dIdx < rowsToDelete.length) {
      var bEnd = rowsToDelete[dIdx];
      var bStart = bEnd;
      while (dIdx + 1 < rowsToDelete.length && rowsToDelete[dIdx + 1] === bStart - 1) {
        dIdx++;
        bStart = rowsToDelete[dIdx];
      }
      blocks.push({ start: bStart, count: bEnd - bStart + 1 });
      dIdx++;
    }
  }

  if (typeof sheet.deleteRows === 'function' && blocks.length > 5 &&
      typeof sheet.getRange === 'function' && typeof sheet.getLastColumn === 'function') {
    var minRow = rowsToDelete[rowsToDelete.length - 1];
    var delSet = {};
    for (var di = 0; di < rowsToDelete.length; di++) delSet[rowsToDelete[di]] = true;
    var numCols = headerRow.length || sheet.getLastColumn();
    var keptTail = [];
    for (var kr = minRow - 1; kr < data.length; kr++) {
      if (!delSet[kr + 1]) {
        var rowCopy = data[kr].slice(0, numCols);
        while (rowCopy.length < numCols) rowCopy.push('');
        keptTail.push(rowCopy);
      }
    }
    if (keptTail.length > 0) {
      if (_stuMap) {
        var hMap = _stuMap.createHeaderMap(headerRow);
        if (sheetName === (_stuReg.SHEET_NAMES.CLASS_SESSIONS || 'ClassSessions') && typeof ensurePlainTextColumns === 'function') {
          ensurePlainTextColumns(sheet, hMap, minRow, keptTail.length);
        } else if (sheetName === (_stuReg.SHEET_NAMES.PACKAGES || 'Packages') && typeof ensurePackageDateColumns === 'function') {
          ensurePackageDateColumns(sheet, hMap, minRow, keptTail.length);
        }
      }
      sheet.getRange(minRow, 1, keptTail.length, numCols).setValues(keptTail);
    }
    sheet.deleteRows(minRow + keptTail.length, rowsToDelete.length);
    if (keptTail.length > 0 && _stuColorSvc) {
      try {
        if (sheetName === (_stuReg.SHEET_NAMES.CLASS_SESSIONS || 'ClassSessions') && typeof _stuColorSvc.recolorClassSessionsRange === 'function') {
          _stuColorSvc.recolorClassSessionsRange(sheet, minRow, keptTail.length);
        } else if (sheetName === (_stuReg.SHEET_NAMES.STUDENTS || 'Students') && typeof _stuColorSvc.recolorStudentsSheet === 'function') {
          _stuColorSvc.recolorStudentsSheet(sheet);
        } else if (sheetName === (_stuReg.SHEET_NAMES.PAYMENTS || 'Payments') && spreadsheet && typeof _stuColorSvc.recolorPaymentsSheet === 'function') {
          _stuColorSvc.recolorPaymentsSheet(spreadsheet, sheet);
        }
      } catch (recolorErr) {}
    }
  } else if (typeof sheet.deleteRows === 'function') {
    for (var bi = 0; bi < blocks.length; bi++) {
      sheet.deleteRows(blocks[bi].start, blocks[bi].count);
    }
  } else {
    for (var i = 0; i < rowsToDelete.length; i++) {
      if (typeof sheet.deleteRow === 'function') {
        sheet.deleteRow(rowsToDelete[i]);
      }
    }
  }

  delete sheet._cachedRows;
  var scClrStu = typeof SheetCache_clearLastRow === 'function' ? SheetCache_clearLastRow : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_clearLastRow : null);
  if (scClrStu) scClrStu(sheet); else delete sheet._cachedLastRow;
  if (typeof _stuCacheClear === 'function') {
    _stuCacheClear(sheet);
  }

  return rowsToDelete.length;
}

function Students_delete(spreadsheet, studentId, actor) {
  var sid = String(studentId || '').trim();
  if (!sid) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Student ID is required' };
  }

  var lockFn = _stuLock && _stuLock.withLock ? _stuLock.withLock : function(timeout, fn) { return { success: true, result: fn() }; };
  var lockRes = lockFn(30000, function() {
    var sheetNames = _stuReg.SHEET_NAMES;
    var stuSheetName = (sheetNames && sheetNames.STUDENTS) || 'Students';
    var pkgSheetName = (sheetNames && sheetNames.PACKAGES) || 'Packages';
    var paySheetName = (sheetNames && sheetNames.PAYMENTS) || 'Payments';
    var clsSheetName = (sheetNames && sheetNames.CLASS_SESSIONS) || 'ClassSessions';
    var feeSheetName = (sheetNames && sheetNames.FEE_OBLIGATIONS) || 'FeeObligations';

    var stuSheet = spreadsheet.getSheetByName(stuSheetName);
    var pkgSheet = spreadsheet.getSheetByName(pkgSheetName);
    var paySheet = spreadsheet.getSheetByName(paySheetName);
    var clsSheet = spreadsheet.getSheetByName(clsSheetName);
    var feeSheet = spreadsheet.getSheetByName(feeSheetName);

    var notes = [];
    var deletedClasses = _deleteStudentRowsFromSheet(clsSheet, sid, clsSheetName, notes, spreadsheet);
    var deletedPackages = _deleteStudentRowsFromSheet(pkgSheet, sid, pkgSheetName, notes, spreadsheet);
    var deletedPayments = _deleteStudentRowsFromSheet(paySheet, sid, paySheetName, notes, spreadsheet);
    var deletedFees = _deleteStudentRowsFromSheet(feeSheet, sid, feeSheetName, notes, spreadsheet);
    var deletedStudents = _deleteStudentRowsFromSheet(stuSheet, sid, stuSheetName, notes, spreadsheet);

    var msg = 'Student ' + sid + ' and associated records deleted successfully';
    if (notes.length > 0) {
      msg += ' (' + notes.join('; ') + ')';
    }

    return {
      success: true,
      data: {
        student_id: sid,
        deletedStudents: deletedStudents,
        deletedClasses: deletedClasses,
        deletedPackages: deletedPackages,
        deletedPayments: deletedPayments,
        deletedFees: deletedFees,
        notes: notes
      },
      message: msg
    };
  });

  if (!lockRes.success) {
    return {
      success: false,
      code: lockRes.code || 'CONFLICT',
      message: lockRes.message || 'Could not acquire lock to delete student'
    };
  }

  return lockRes.result;
}

function _findStuIdColInRow(headerRow) {
  if (!headerRow || !headerRow.length) return -1;
  for (var c = 0; c < headerRow.length; c++) {
    var h = String(headerRow[c] || '').trim().toLowerCase().replace(/[\s_]+/g, '');
    if (h === 'studentid') return c;
  }
  return -1;
}

function _clearSheetCacheAll(sheet) {
  if (!sheet) return;
  delete sheet._cachedRows;
  var scClr = typeof SheetCache_clearLastRow === 'function' ? SheetCache_clearLastRow : (typeof require !== 'undefined' ? require('../sheets/SheetCache.gs').SheetCache_clearLastRow : null);
  if (scClr) scClr(sheet); else delete sheet._cachedLastRow;
  if (typeof _stuCacheClear === 'function') _stuCacheClear(sheet);
}

function _deleteRowIfStudentMatches(sheet, rowIndex, sid, sheetName, spreadsheet) {
  if (!sheet || !sid) return;
  try {
    if (rowIndex >= 2 && typeof sheet.getRange === 'function' && typeof sheet.getLastColumn === 'function' &&
        (typeof sheet.deleteRows === 'function' || typeof sheet.deleteRow === 'function')) {
      var lc = sheet.getLastColumn();
      var lr = typeof sheet.getLastRow === 'function' ? sheet.getLastRow() : 0;
      if (lc > 0 && rowIndex <= lr) {
        var hdr = sheet.getRange(1, 1, 1, lc).getValues()[0];
        var sidCol = _findStuIdColInRow(hdr);
        if (sidCol !== -1) {
          var cellVal = String(sheet.getRange(rowIndex, sidCol + 1, 1, 1).getValues()[0][0] || '').trim().replace(/^'/, '');
          if (cellVal === sid) {
            if (typeof sheet.deleteRows === 'function') sheet.deleteRows(rowIndex, 1);
            else sheet.deleteRow(rowIndex);
            _clearSheetCacheAll(sheet);
            return;
          }
        }
      }
    }
    _deleteStudentRowsFromSheet(sheet, sid, sheetName, null, spreadsheet);
  } catch (e) {
    try { _deleteStudentRowsFromSheet(sheet, sid, sheetName, null, spreadsheet); } catch (e2) {}
  }
}

function _deleteRowRangeIfStudentMatches(sheet, startRow, count, sid, sheetName, spreadsheet) {
  if (!sheet || !sid || !count || count <= 0) return;
  try {
    if (startRow >= 2 && typeof sheet.getRange === 'function' && typeof sheet.getLastColumn === 'function' &&
        typeof sheet.deleteRows === 'function') {
      var lc = sheet.getLastColumn();
      var lr = typeof sheet.getLastRow === 'function' ? sheet.getLastRow() : 0;
      if (lc > 0 && startRow + count - 1 <= lr) {
        var hdr = sheet.getRange(1, 1, 1, lc).getValues()[0];
        var sidCol = _findStuIdColInRow(hdr);
        if (sidCol !== -1) {
          var sidVals = sheet.getRange(startRow, sidCol + 1, count, 1).getValues();
          var allMatch = true;
          for (var i = 0; i < sidVals.length; i++) {
            if (String(sidVals[i][0] || '').trim().replace(/^'/, '') !== sid) { allMatch = false; break; }
          }
          if (allMatch) {
            sheet.deleteRows(startRow, count);
            _clearSheetCacheAll(sheet);
            return;
          }
        }
      }
    }
    _deleteStudentRowsFromSheet(sheet, sid, sheetName, null, spreadsheet);
  } catch (e) {
    try { _deleteStudentRowsFromSheet(sheet, sid, sheetName, null, spreadsheet); } catch (e2) {}
  }
}

function _validateRegisterInputs(stuInput, pkgInput, payInput, sessionsInput, isUpdate) {
  var rawName = stuInput.student_name || stuInput.full_name || (stuInput.first_name ? (stuInput.first_name + (stuInput.last_name ? ' ' + stuInput.last_name : '')).trim() : '');
  var rawSubject = stuInput.subject !== undefined ? stuInput.subject : (stuInput.subjects !== undefined ? stuInput.subjects : '');
  if (Array.isArray(rawSubject)) rawSubject = rawSubject.join(', ');
  var stuNorm = {
    student_name: String(rawName || '').trim(),
    parent_name: String(stuInput.parent_name || stuInput.parent_guardian_name || '').trim(),
    parent_phone: String(stuInput.parent_phone || stuInput.primary_phone || stuInput.phone || '').trim(),
    student_phone: String(stuInput.student_phone || stuInput.secondary_phone || '').trim(),
    parent_email: String(stuInput.parent_email || stuInput.email || '').trim(),
    student_email: String(stuInput.student_email || '').trim(),
    subject: String(rawSubject || '').trim(),
    status: stuInput.status ? String(stuInput.status).trim().toUpperCase() : (stuInput.student_status ? String(stuInput.student_status).trim().toUpperCase() : 'ACTIVE'),
    primary_meeting_link: stuInput.primary_meeting_link !== undefined ? String(stuInput.primary_meeting_link).trim() : (stuInput.meeting_link !== undefined ? String(stuInput.meeting_link).trim() : '')
  };
  var stuV = _stuVal.validateStudentInput(stuNorm, isUpdate);
  if (!stuV.valid) {
    var stuMsgs = Object.keys(stuV.errors).map(function(k) { return stuV.errors[k]; }).join(', ');
    return { success: false, code: 'VALIDATION_ERROR', message: 'Student validation failed: ' + stuMsgs, details: stuV.errors };
  }
  if (pkgInput) {
    var pkgValFn = typeof validatePackageInput === 'function'
      ? validatePackageInput
      : (typeof require !== 'undefined' ? require('../packages/PackageValidation.gs').validatePackageInput : null);
    if (pkgValFn) {
      var pkgToCheck = Object.assign({}, pkgInput, { student_id: pkgInput.student_id || '__PENDING__' });
      var pv = pkgValFn(pkgToCheck, false);
      if (!pv.valid) {
        var pkgMsgs = Object.keys(pv.errors).map(function(k) { return pv.errors[k]; }).join(', ');
        return { success: false, code: 'VALIDATION_ERROR', message: 'Package validation failed: ' + pkgMsgs, details: pv.errors };
      }
    }
  }
  if (payInput) {
    var payValFn = typeof validatePaymentRecordInput === 'function'
      ? validatePaymentRecordInput
      : (typeof require !== 'undefined' ? require('../payments/PaymentValidation.gs').validatePaymentRecordInput : null);
    if (payValFn) {
      var payToCheck = Object.assign({}, payInput, { student_id: payInput.student_id || '__PENDING__' });
      var payV = payValFn(payToCheck);
      if (!payV.valid) {
        var payMsgs = Object.keys(payV.errors).map(function(k) { return payV.errors[k]; }).join(', ');
        return { success: false, code: 'VALIDATION_ERROR', message: 'Payment validation failed: ' + payMsgs, details: payV.errors };
      }
    }
  }
  if (sessionsInput && sessionsInput.length > 0) {
    for (var i = 0; i < sessionsInput.length; i++) {
      var s = sessionsInput[i] || {};
      var hasDate = Boolean(s.schedule_date || s.class_date || s.scheduled_start);
      var hasTime = Boolean(s.schedule_time || s.start_time || (s.scheduled_start && String(s.scheduled_start).indexOf('T') !== -1));
      if (!hasDate || !hasTime) {
        return { success: false, code: 'VALIDATION_ERROR', message: 'Session date and time are required for all scheduled classes' };
      }
    }
  }
  return null;
}

function Students_register(spreadsheet, data, actor) {
  var stuInput = (data && data.student) ? data.student : (data || {});
  var pkgInput = data && data.package ? data.package : null;
  var payInput = data && data.payment ? data.payment : null;
  var schedInput = (data && Array.isArray(data.schedules)) ? data.schedules : [];
  var sessionsInput = (data && Array.isArray(data.sessions)) ? data.sessions : [];

  var lockFn = _stuLock && _stuLock.withLock ? _stuLock.withLock : function(timeout, fn) { return { success: true, result: fn() }; };
  var lockRes = lockFn(15000, function() {
    var existingStudents = _stuRepo.Students_getAll(spreadsheet) || [];
    var rawName = stuInput.student_name || stuInput.full_name || '';
    var normTarget = String(rawName).trim().toLowerCase();
    var matched = null;
    if (normTarget) {
      for (var i = 0; i < existingStudents.length; i++) {
        var esName = String(existingStudents[i].student_name || existingStudents[i].full_name || '').trim().toLowerCase();
        if (esName === normTarget) {
          matched = existingStudents[i];
          break;
        }
      }
    }

    var preErr = _validateRegisterInputs(stuInput, pkgInput, payInput, sessionsInput, Boolean(matched));
    if (preErr) return preErr;

    var sheetNames = _stuReg.SHEET_NAMES || {};
    var stuSheet = spreadsheet.getSheetByName(sheetNames.STUDENTS || 'Students');
    var pkgSheet = spreadsheet.getSheetByName(sheetNames.PACKAGES || 'Packages');
    var paySheet = spreadsheet.getSheetByName(sheetNames.PAYMENTS || 'Payments');
    var clsSheet = spreadsheet.getSheetByName(sheetNames.CLASS_SESSIONS || 'ClassSessions');

    var rb = {
      sid: '',
      stuInserted: false,
      stuRowIndex: 0,
      stuPrevRow: null,
      pkgInserted: false,
      pkgRowIndex: 0,
      pkgId: '',
      payInserted: false,
      payRowIndex: 0,
      payId: '',
      sessionsStartRow: 0,
      sessionsCount: 0
    };

    function _rollback() {
      if (rb.sessionsCount > 0) {
        _deleteRowRangeIfStudentMatches(clsSheet, rb.sessionsStartRow, rb.sessionsCount, rb.sid, sheetNames.CLASS_SESSIONS || 'ClassSessions', spreadsheet);
        rb.sessionsCount = 0;
      }
      if (rb.payInserted) {
        _deleteRowIfStudentMatches(paySheet, rb.payRowIndex, rb.sid, sheetNames.PAYMENTS || 'Payments', spreadsheet);
        rb.payInserted = false;
      }
      if (rb.pkgInserted) {
        _deleteRowIfStudentMatches(pkgSheet, rb.pkgRowIndex, rb.sid, sheetNames.PACKAGES || 'Packages', spreadsheet);
        if (rb.pkgId && typeof globalThis !== 'undefined' && globalThis.__pkgMemoryMap) {
          delete globalThis.__pkgMemoryMap[rb.pkgId];
        }
        rb.pkgInserted = false;
      }
      if (rb.stuInserted) {
        _deleteRowIfStudentMatches(stuSheet, rb.stuRowIndex, rb.sid, sheetNames.STUDENTS || 'Students', spreadsheet);
        rb.stuInserted = false;
      } else if (rb.stuPrevRow && rb.stuRowIndex >= 2 && stuSheet && typeof stuSheet.getRange === 'function') {
        try {
          stuSheet.getRange(rb.stuRowIndex, 1, 1, rb.stuPrevRow.length).setValues([rb.stuPrevRow]);
          _clearSheetCacheAll(stuSheet);
        } catch (restoreErr) {}
      }
    }

    try {
      var activeStudent = null;
      var isBrandNew = false;
      if (matched) {
        if (matched._rowIndex >= 2 && stuSheet && typeof stuSheet.getRange === 'function' && typeof stuSheet.getLastColumn === 'function') {
          var stuLc = stuSheet.getLastColumn();
          if (stuLc > 0) {
            rb.stuRowIndex = matched._rowIndex;
            rb.stuPrevRow = stuSheet.getRange(matched._rowIndex, 1, 1, stuLc).getValues()[0];
          }
        }
        var updRes = Students_update(spreadsheet, matched.student_id, stuInput, actor);
        if (!updRes || !updRes.success) return updRes || { success: false, code: 'UPDATE_FAILED', message: 'Failed to update existing student' };
        activeStudent = updRes.data;
        rb.sid = activeStudent.student_id;
      } else {
        var createPayload = Object.assign({}, stuInput, { _preloadedExistingStudents: existingStudents });
        var createRes = Students_create(spreadsheet, createPayload, actor);
        if (!createRes || !createRes.success) return createRes || { success: false, code: 'CREATE_FAILED', message: 'Failed to create student' };
        activeStudent = createRes.data;
        isBrandNew = true;
        rb.sid = activeStudent.student_id;
        rb.stuInserted = true;
        rb.stuRowIndex = stuSheet ? (stuSheet._lastInsertedRow || (typeof stuSheet.getLastRow === 'function' ? stuSheet.getLastRow() : 0)) : 0;
      }

      var sid = activeStudent.student_id;
      var createdPkg = null;
      if (pkgInput) {
        var pkgSvc = (typeof Packages_create === 'function')
          ? { Packages_create: Packages_create }
          : (typeof require !== 'undefined' ? require('../packages/PackageService.gs') : null);
        var pkgRepo = (typeof Packages_getByStudentId === 'function')
          ? { Packages_getByStudentId: Packages_getByStudentId }
          : (typeof require !== 'undefined' ? require('../packages/PackageRepository.gs') : null);
        var existingPkgs = (!isBrandNew && pkgRepo && pkgRepo.Packages_getByStudentId)
          ? (pkgRepo.Packages_getByStudentId(spreadsheet, sid) || [])
          : [];
        if (existingPkgs.length === 0 && pkgSvc && pkgSvc.Packages_create) {
          var pkgPrevLast = pkgSheet ? (pkgSheet._cachedLastRow || (typeof pkgSheet.getLastRow === 'function' ? pkgSheet.getLastRow() : 0)) : 0;
          if (pkgSheet) delete pkgSheet._lastInsertedRow;
          var pkgPayload = Object.assign({}, pkgInput, {
            student_id: sid,
            student_name: activeStudent.student_name,
            _preloadedStudent: activeStudent,
            _preloadedAllPackages: isBrandNew ? [] : undefined,
            _preloadedSessions: isBrandNew ? [] : undefined,
            _skipPaymentRecolor: Boolean(payInput)
          });
          var pkgRes = pkgSvc.Packages_create(spreadsheet, pkgPayload, actor);
          if (!pkgRes || !pkgRes.success) {
            _rollback();
            return {
              success: false,
              code: (pkgRes && pkgRes.code) || 'PACKAGE_CREATE_FAILED',
              message: (pkgRes && pkgRes.message) || 'Failed to create package'
            };
          }
          createdPkg = pkgRes.data;
          var pkgInsRow = pkgSheet ? (pkgSheet._lastInsertedRow || 0) : 0;
          if (pkgInsRow > pkgPrevLast) {
            rb.pkgInserted = true;
            rb.pkgRowIndex = pkgInsRow;
            rb.pkgId = createdPkg && createdPkg.package_id ? createdPkg.package_id : '';
          }
        }
      }

      var createdPayment = null;
      if (payInput) {
        var paySvc = (typeof Payments_record === 'function')
          ? { Payments_record: Payments_record }
          : (typeof require !== 'undefined' ? require('../payments/PaymentService.gs') : null);
        if (paySvc && paySvc.Payments_record) {
          var payPrevLast = paySheet ? (paySheet._cachedLastRow || (typeof paySheet.getLastRow === 'function' ? paySheet.getLastRow() : 0)) : 0;
          if (paySheet) delete paySheet._lastInsertedRow;
          var payPayload = Object.assign({}, payInput, {
            student_id: sid,
            student_name: activeStudent.student_name
          });
          var payRes = paySvc.Payments_record(spreadsheet, payPayload, actor);
          if (!payRes || !payRes.success) {
            _rollback();
            return {
              success: false,
              code: (payRes && payRes.code) || 'PAYMENT_CREATE_FAILED',
              message: (payRes && payRes.message) || 'Failed to record payment'
            };
          }
          createdPayment = payRes.data;
          var payInsRow = paySheet ? (paySheet._lastInsertedRow || 0) : 0;
          if (payInsRow > payPrevLast) {
            rb.payInserted = true;
            rb.payRowIndex = payInsRow;
            rb.payId = createdPayment && createdPayment.payment_id ? createdPayment.payment_id : '';
          }
        }
      }

      if (schedInput.length > 0 && !createdPkg) {
        var schedSvc = (typeof Schedules_save === 'function')
          ? { Schedules_save: Schedules_save }
          : (typeof require !== 'undefined' ? require('../classes/ClassScheduleService.gs') : null);
        if (schedSvc && schedSvc.Schedules_save) {
          try { schedSvc.Schedules_save(spreadsheet, sid, schedInput, actor); } catch (e) {}
        }
      }

      var createdSessions = [];
      if (sessionsInput.length > 0) {
        var clsSvc = (typeof Classes_batchSchedule === 'function')
          ? { Classes_batchSchedule: Classes_batchSchedule }
          : (typeof require !== 'undefined' ? require('../classes/ClassService.gs') : null);
        if (clsSvc && clsSvc.Classes_batchSchedule) {
          var maxSessDate = '';
          for (var si = 0; si < sessionsInput.length; si++) {
            var sd = String(sessionsInput[si].schedule_date || sessionsInput[si].class_date || '').slice(0, 10);
            if (sd && (!maxSessDate || sd > maxSessDate)) maxSessDate = sd;
          }
          var pkgEndKnown = createdPkg && createdPkg.end_date ? String(createdPkg.end_date).slice(0, 10) : '';
          var skipEndSync = Boolean(isBrandNew && pkgEndKnown && maxSessDate && pkgEndKnown === maxSessDate);
          if (clsSheet) {
            delete clsSheet._lastInsertedStartRow;
            delete clsSheet._lastInsertedCount;
          }
          var batchRes = clsSvc.Classes_batchSchedule(spreadsheet, {
            student_id: sid,
            package_id: createdPkg ? createdPkg.package_id : '',
            duration_minutes: createdPkg ? createdPkg.class_duration : undefined,
            sessions: sessionsInput,
            _preloadedStudent: activeStudent,
            _preloadedPackages: createdPkg ? [createdPkg] : undefined,
            _preloadedSessions: undefined,
            _skipEndSync: skipEndSync
          }, actor);
          if (!batchRes || !batchRes.success) {
            if (clsSheet && clsSheet._lastInsertedCount > 0) {
              rb.sessionsStartRow = clsSheet._lastInsertedStartRow || 0;
              rb.sessionsCount = clsSheet._lastInsertedCount || 0;
            }
            _rollback();
            return {
              success: false,
              code: (batchRes && batchRes.code) || 'BATCH_SCHEDULE_FAILED',
              message: (batchRes && batchRes.message) || 'Failed to schedule classes'
            };
          }
          if (clsSheet && clsSheet._lastInsertedCount > 0) {
            rb.sessionsStartRow = clsSheet._lastInsertedStartRow || 0;
            rb.sessionsCount = clsSheet._lastInsertedCount || 0;
          }
          createdSessions = batchRes.data || [];
        }
      }

      var resultData = {
        student: activeStudent,
        package: createdPkg,
        schedules: schedInput,
        sessions: createdSessions
      };
      if (createdPayment !== null) resultData.payment = createdPayment;
      return {
        success: true,
        data: resultData
      };
    } catch (err) {
      _rollback();
      return {
        success: false,
        code: 'INTERNAL_ERROR',
        message: (err && err.message) ? err.message : 'Student registration failed and was rolled back'
      };
    }
  });

  if (!lockRes.success) {
    return {
      success: false,
      code: lockRes.code || 'CONFLICT',
      message: lockRes.message || 'Could not acquire lock to register student'
    };
  }
  return lockRes.result;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    Students_enrich: Students_enrich,
    Students_create: Students_create,
    Students_register: Students_register,
    Students_update: Students_update,
    Students_archive: Students_archive,
    Students_reactivate: Students_reactivate,
    Students_delete: Students_delete,
    Students_getById: function(spreadsheet, id) { return _stuRepo.Students_getById(spreadsheet, id); },
    Students_list: Students_list
  };
}
