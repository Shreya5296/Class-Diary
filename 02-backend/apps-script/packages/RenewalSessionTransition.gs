/**
 * RenewalSessionTransition: Handles safe future session transition and renewal generation.
 * Canonical schema: student_id, student_name, schedule_date, schedule_time, attendance_status, session_status, cancellation_reason, deduct_class
 */

var _rstClsRepo = typeof Classes_repoUpdate === 'function' ? { Classes_getAll: Classes_getAll, Classes_insert: Classes_insert, Classes_update: Classes_repoUpdate } : (typeof Classes_getAll === 'function' ? { Classes_getAll: Classes_getAll, Classes_insert: Classes_insert, Classes_update: Classes_update } : (typeof require !== 'undefined' ? require('../classes/ClassRepository.gs') : null));
var _rstAtt = typeof attendanceIsUnmarked === 'function'
  ? { attendanceIsUnmarked: attendanceIsUnmarked, attendanceIsNotAttended: attendanceIsNotAttended }
  : (typeof require !== 'undefined' ? require('../classes/AttendanceStatus.gs') : null);
var _rstFmtCache = null;
function _getRstFmt() {
  if (_rstFmtCache) return _rstFmtCache;
  if (typeof normalizeDate === 'function' && typeof normalizeTime === 'function') {
    _rstFmtCache = { normalizeDate: normalizeDate, normalizeTime: normalizeTime, todayIstIso: typeof todayIstIso === 'function' ? todayIstIso : null };
  } else if (typeof require !== 'undefined') {
    _rstFmtCache = require('../shared/ClassDateTimeFormat.gs');
  }
  return _rstFmtCache;
}

function _isRstSyntheticPkgId(pkgId, studentId) {
  if (!pkgId) return true;
  var s = String(pkgId).trim();
  if (!s || s === 'pkg_unknown') return true;
  if (studentId && s === ('pkg_' + String(studentId).trim())) return true;
  return false;
}

function _parseOldScheduleSlots(oldScheduleStr) {
  var oldSlots = {};
  if (!oldScheduleStr || typeof oldScheduleStr !== 'string' || oldScheduleStr.trim() === '') return oldSlots;
  var DAY_MAP = { SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6 };
  var ABBR = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 };
  var tokens = oldScheduleStr.split(/[,;]/);
  for (var t = 0; t < tokens.length; t++) {
    var tok = tokens[t].trim().toUpperCase(); if (!tok) continue;
    var dow = null;
    for (var a in ABBR) { if (tok.indexOf(a) !== -1) { dow = ABBR[a]; break; } }
    if (dow === null) { for (var d in DAY_MAP) { if (tok.indexOf(d) !== -1) { dow = DAY_MAP[d]; break; } } }
    if (dow === null) continue;
    var tm = tok.match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
    if (tm) {
      var h = Number(tm[1]), m = Number(tm[2]), mer = tm[3] ? tm[3].toUpperCase() : '';
      if (!mer) {
        var tail = tok.slice(tok.indexOf(tm[0]) + tm[0].length);
        var rm = tail.match(/^\s*[-–—]\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i);
        if (rm) {
          var endH = Number(rm[1]), endMer = rm[3].toUpperCase();
          if (h === 12 || (h <= endH && endH < 12)) mer = endMer;
          else mer = endMer === 'PM' ? 'AM' : 'PM';
        }
      }
      if (mer === 'PM' && h < 12) h += 12; else if (mer === 'AM' && h === 12) h = 0;
      oldSlots[dow + '@' + (h < 10 ? '0' + h : String(h)) + ':' + (m < 10 ? '0' + m : String(m))] = true;
    }
  }
  return oldSlots;
}

function _isSupersededByRenewal(session, studentId, effectiveStartDate, oldSlots, fmt, newPackageIds) {
  if (!session || session.student_id !== studentId) return false;
  if (!_rstAtt.attendanceIsUnmarked(session.attendance_status, session.session_status || session.status)) return false;
  var sDate = (fmt && fmt.normalizeDate ? fmt.normalizeDate(session.schedule_date || session.class_date) : '') || String(session.schedule_date || session.class_date || '').trim().replace(/^'/, '').slice(0, 10);
  var cleanStart = (fmt && fmt.normalizeDate ? fmt.normalizeDate(effectiveStartDate) : '') || _normEndDate(effectiveStartDate);
  if (cleanStart && (!sDate || sDate < cleanStart)) return false;

  var sPkg = session.package_id ? String(session.package_id).trim() : '';
  if (sPkg && !_isRstSyntheticPkgId(sPkg, studentId)) {
    return !(newPackageIds && newPackageIds[sPkg]);
  }

  var sNorm = (fmt && fmt.normalizeTime ? fmt.normalizeTime(session.schedule_time || session.start_time) : '') || String(session.schedule_time || session.start_time || '').trim().slice(0, 5);
  var sParts = sDate.split('-').map(Number);
  if (!sParts[0] || !sParts[1] || !sParts[2]) return false;
  var sDow = new Date(Date.UTC(sParts[0], sParts[1] - 1, sParts[2], 12, 0, 0)).getUTCDay();
  return Boolean(oldSlots && oldSlots[sDow + '@' + sNorm]);
}

function _cancelFutureSessionsOnRenewal(spreadsheet, sessions, studentId, effectiveStartDate, oldScheduleStr, targetSlots, newPackageIds) {
  var oldSlots = _parseOldScheduleSlots(oldScheduleStr);
  var fmt = _getRstFmt();
  var cancelledIds = [];

  for (var i = 0; i < sessions.length; i++) {
    var s = sessions[i];
    if (!_isSupersededByRenewal(s, studentId, effectiveStartDate, oldSlots, fmt, newPackageIds)) continue;
    var sDate = (fmt && fmt.normalizeDate ? fmt.normalizeDate(s.schedule_date || s.class_date) : '') || String(s.schedule_date || s.class_date || '').trim().replace(/^'/, '');
    var sNorm = (fmt && fmt.normalizeTime ? fmt.normalizeTime(s.schedule_time || s.start_time) : '') || String(s.schedule_time || s.start_time || '').trim().slice(0, 5);
    var sid = s.class_session_id || s.session_id || (studentId + '__' + sDate + '__' + sNorm);
    var cancelUpdates = { session_status: 'COMPLETED', attendance_status: 'Not Attended', cancellation_reason: 'Superseded by renewal schedule', deduct_class: false };
    if (s._rowIndex) { cancelUpdates._rowIndex = s._rowIndex; cancelUpdates.student_id = studentId; }
    _rstClsRepo.Classes_update(spreadsheet, sid, cancelUpdates);
    cancelledIds.push(sid);
  }
  return cancelledIds;
}

function _normEndDate(endDate) {
  var clean = String(endDate || '').trim().replace(/^'/, '');
  if (!clean) return '';
  if (clean.indexOf('T') !== -1) {
    var dt = new Date(clean);
    if (!isNaN(dt.getTime())) {
      var rstFmt = _getRstFmt();
      return (rstFmt && rstFmt.todayIstIso) ? rstFmt.todayIstIso(dt.getTime()) : clean.slice(0, 10);
    }
  }
  return clean.slice(0, 10);
}

function _formatDmyForMsg(iso) {
  var p = String(iso || '').slice(0, 10).split('-');
  return p.length === 3 ? (p[2] + '/' + p[1] + '/' + p[0]) : String(iso || '');
}

function _planRenewalSlotsDetailed(existingSessions, studentId, schedules, startDate, count, endDate, oldScheduleStr, newPackageIds) {
  if (!schedules || !schedules.length || !startDate || count <= 0) return { slots: [], skippedDates: [] };
  var DAY_MAP = {
    SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6,
    SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6
  };
  var sortedScheds = schedules.slice().sort(function(a, b) { return String(a.start_time || '').localeCompare(String(b.start_time || '')); });
  var fmtP = _getRstFmt();
  var cleanStart = (fmtP && fmtP.normalizeDate ? fmtP.normalizeDate(startDate) : '') || _normEndDate(startDate);
  var oldSlots = _parseOldScheduleSlots(oldScheduleStr);
  var occMap = {};
  for (var i = 0; i < (existingSessions || []).length; i++) {
    var ex = existingSessions[i];
    if (ex && ex.student_id === studentId && !_rstAtt.attendanceIsNotAttended(ex.attendance_status, ex.session_status || ex.status)) {
      // Any scheduled session on or after startDate not belonging to the new package frees its slot.
      if (_isSupersededByRenewal(ex, studentId, cleanStart, oldSlots, fmtP, newPackageIds)) continue;
      var ed = (fmtP && fmtP.normalizeDate ? fmtP.normalizeDate(ex.schedule_date || ex.class_date) : '') || String(ex.schedule_date || ex.class_date || '').trim().replace(/^'/, '');
      var et = (fmtP && fmtP.normalizeTime ? fmtP.normalizeTime(ex.schedule_time || ex.start_time) : '') || String(ex.schedule_time || ex.start_time || '').slice(0, 5);
      occMap[ed + '__' + et] = true;
    }
  }

  var cleanEnd = _normEndDate(endDate);
  var parts = cleanStart.split('-').map(Number);
  if (!parts[0] || !parts[1] || !parts[2]) return { slots: [], skippedDates: [] };
  var curr = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0)), slots = [], skippedDates = [], safety = 0;
  while (slots.length < count && safety < 730) {
    var dow = curr.getUTCDay(), cy = curr.getUTCFullYear(), cm = String(curr.getUTCMonth() + 1), cd = String(curr.getUTCDate());
    var dStr = cy + '-' + (cm.length < 2 ? '0' + cm : cm) + '-' + (cd.length < 2 ? '0' + cd : cd);
    if (cleanEnd && dStr > cleanEnd) break;
    for (var s = 0; s < sortedScheds.length; s++) {
      if (slots.length >= count) break;
      var entry = sortedScheds[s];
      var entryDay = String(entry.day_of_week || '').trim().toUpperCase();
      if (DAY_MAP[entryDay] === dow) {
        var tStr = String(entry.start_time || '00:00').slice(0, 5);
        if (!occMap[dStr + '__' + tStr]) {
          slots.push({ schedule_date: dStr, schedule_time: tStr, target_key: studentId + '__' + dStr + '__' + tStr });
          occMap[dStr + '__' + tStr] = true;
        } else {
          skippedDates.push(dStr);
        }
      }
    }
    curr.setUTCDate(curr.getUTCDate() + 1); safety++;
  }
  return { slots: slots, skippedDates: skippedDates };
}

function _planRenewalSlots(existingSessions, studentId, schedules, startDate, count, endDate, oldScheduleStr, newPackageIds) {
  return _planRenewalSlotsDetailed(existingSessions, studentId, schedules, startDate, count, endDate, oldScheduleStr, newPackageIds).slots;
}

function _generateNewRenewalSessionsDetailed(spreadsheet, studentId, studentName, schedules, startDate, count, duration, endDate, alreadyCreatedIds, targetSlots, packageId) {
  var allSessions = _rstClsRepo.Classes_getAll(spreadsheet) || [], existingMap = {};
  var fmtG = _getRstFmt();
  for (var e = 0; e < allSessions.length; e++) {
    var ex = allSessions[e];
    if (ex && ex.student_id === studentId && !_rstAtt.attendanceIsNotAttended(ex.attendance_status, ex.session_status || ex.status)) {
      var ed = (fmtG && fmtG.normalizeDate ? fmtG.normalizeDate(ex.schedule_date || ex.class_date) : '') || String(ex.schedule_date || ex.class_date || '').trim().replace(/^'/, '');
      var et = (fmtG && fmtG.normalizeTime ? fmtG.normalizeTime(ex.schedule_time || ex.start_time) : '') || String(ex.schedule_time || ex.start_time || '').slice(0, 5);
      existingMap[studentId + '__' + ed + '__' + et] = ex;
    }
  }
  var renDurRaw = Number(duration);
  var renDur = (renDurRaw === 30 || renDurRaw === 40 || renDurRaw === 60) ? renDurRaw : 60;
  var createdSessions = [];
  if (targetSlots && targetSlots.length > 0) {
    var created = 0, existing = 0;
    for (var i = 0; i < targetSlots.length; i++) {
      var slot = targetSlots[i];
      var sDateRaw = slot.schedule_date || (typeof slot === 'string' ? slot.split('__')[1] : '');
      var sTimeRaw = slot.schedule_time || (typeof slot === 'string' ? slot.split('__')[2] : '');
      var sDate = (fmtG && fmtG.normalizeDate ? fmtG.normalizeDate(sDateRaw) : '') || sDateRaw;
      var sTime = (fmtG && fmtG.normalizeTime ? fmtG.normalizeTime(sTimeRaw) : '') || sTimeRaw;
      var compKey = studentId + '__' + sDate + '__' + sTime;
      if (existingMap[compKey]) { existing++; createdSessions.push(existingMap[compKey]); } else {
        var renRec = { student_id: studentId, student_name: studentName, schedule_date: sDate, schedule_time: sTime, attendance_status: 'Not Marked', session_status: 'SCHEDULED', cancellation_reason: '', deduct_class: false, duration_minutes: renDur };
        if (packageId) renRec.package_id = packageId;
        var inserted = _rstClsRepo.Classes_insert(spreadsheet, renRec);
        var stored = (inserted && typeof inserted === 'object') ? inserted : Object.assign({ session_id: compKey, class_session_id: compKey }, renRec);
        existingMap[compKey] = stored; createdSessions.push(stored); created++;
      }
    }
    return { count: created + existing, createdSessions: createdSessions };
  }
  var alreadyScheduled = (alreadyCreatedIds && Array.isArray(alreadyCreatedIds)) ? alreadyCreatedIds.length : 0;
  var planned = _planRenewalSlots(allSessions, studentId, schedules, startDate, Math.max(0, count - alreadyScheduled), endDate), createdCount = 0;
  for (var j = 0; j < planned.length; j++) {
    var p = planned[j];
    var pKey = studentId + '__' + p.schedule_date + '__' + p.schedule_time;
    var renPlanRec = { student_id: studentId, student_name: studentName, schedule_date: p.schedule_date, schedule_time: p.schedule_time, attendance_status: 'Not Marked', session_status: 'SCHEDULED', cancellation_reason: '', deduct_class: false, duration_minutes: renDur };
    if (packageId) renPlanRec.package_id = packageId;
    var insPlan = _rstClsRepo.Classes_insert(spreadsheet, renPlanRec);
    createdSessions.push((insPlan && typeof insPlan === 'object') ? insPlan : Object.assign({ session_id: pKey, class_session_id: pKey }, renPlanRec));
    createdCount++;
  }
  return { count: createdCount + alreadyScheduled, createdSessions: createdSessions };
}

function _generateNewRenewalSessions(spreadsheet, studentId, studentName, schedules, startDate, count, duration, endDate, alreadyCreatedIds, targetSlots, packageId) {
  return _generateNewRenewalSessionsDetailed(spreadsheet, studentId, studentName, schedules, startDate, count, duration, endDate, alreadyCreatedIds, targetSlots, packageId).count;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    _setClassRepo: function(cr) { _rstClsRepo = cr; },
    _cancelFutureSessionsOnRenewal: _cancelFutureSessionsOnRenewal,
    _planRenewalSlots: _planRenewalSlots,
    _planRenewalSlotsDetailed: _planRenewalSlotsDetailed,
    _formatDmyForMsg: _formatDmyForMsg,
    _generateNewRenewalSessions: _generateNewRenewalSessions,
    _generateNewRenewalSessionsDetailed: _generateNewRenewalSessionsDetailed
  };
}
