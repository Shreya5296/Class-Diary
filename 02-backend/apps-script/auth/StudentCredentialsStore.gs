/**
 * StudentCredentialsStore: Stores per-student salted password hashes in two columns
 * (password_hash, password_salt) appended to the end of the existing Students sheet.
 * Never creates a separate sheet and never touches or reorders existing columns/rows.
 */

var STUDENT_PW_HASH_COL = 'password_hash';
var STUDENT_PW_SALT_COL = 'password_salt';
var STUDENT_PW_VERSION_COL = 'password_version';
var STUDENT_PW_ITERATIONS = 200;
var STUDENT_PW_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';

function _scsRandomBytes(count) {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    var arr = new Uint8Array(count);
    crypto.getRandomValues(arr);
    return arr;
  }
  if (typeof require !== 'undefined') {
    return require('crypto').randomBytes(count);
  }
  if (typeof Utilities !== 'undefined' && typeof Utilities.getUuid === 'function') {
    var bytes = [];
    while (bytes.length < count) {
      var hex = Utilities.getUuid().replace(/-/g, '');
      for (var i = 0; i < hex.length && bytes.length < count; i += 2) {
        bytes.push(parseInt(hex.slice(i, i + 2), 16));
      }
    }
    return bytes;
  }
  throw new Error('No cryptographically random source available');
}

function StudentCredentials_generatePassword(length) {
  var len = length || 6;
  var alpha = STUDENT_PW_ALPHABET;
  var limit = 256 - (256 % alpha.length);
  var out = '';
  while (out.length < len) {
    var bytes = _scsRandomBytes((len - out.length) * 2);
    for (var i = 0; i < bytes.length && out.length < len; i++) {
      var b = bytes[i];
      if (b < limit) out += alpha.charAt(b % alpha.length);
    }
  }
  return out;
}

function _scsGetStudentsSheetName() {
  if (typeof SHEET_NAMES !== 'undefined' && SHEET_NAMES && SHEET_NAMES.STUDENTS) return SHEET_NAMES.STUDENTS;
  if (typeof require !== 'undefined') {
    try { return require('../sheets/SheetRegistry.gs').SHEET_NAMES.STUDENTS; } catch (e) {}
  }
  return 'Students';
}

function _scsSha256Hex(val) {
  if (typeof Utilities !== 'undefined' && typeof Utilities.computeDigest === 'function' && Utilities.DigestAlgorithm) {
    var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(val), Utilities.Charset.UTF_8);
    var hex = '';
    for (var i = 0; i < digest.length; i++) {
      var b = digest[i];
      if (b < 0) b += 256;
      var h = b.toString(16);
      if (h.length === 1) hex += '0';
      hex += h;
    }
    return hex;
  }
  if (typeof require !== 'undefined') {
    return require('crypto').createHash('sha256').update(String(val), 'utf8').digest('hex');
  }
  return '';
}

function _scsGenerateSalt() {
  if (typeof Utilities !== 'undefined' && typeof Utilities.getUuid === 'function') {
    return Utilities.getUuid().replace(/-/g, '');
  }
  if (typeof require !== 'undefined') {
    return require('crypto').randomBytes(16).toString('hex');
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function _scsGeneratePasswordVersion() {
  return _scsGenerateSalt().slice(0, 16) + '_' + Date.now().toString(36);
}

function _scsHashPassword(password, salt) {
  var acc = String(salt) + ':' + String(password);
  for (var i = 0; i < STUDENT_PW_ITERATIONS; i++) {
    acc = _scsSha256Hex(acc + ':' + salt + ':' + i);
  }
  return acc;
}

function _scsConstantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function _scsClearCache(sheet, sheetName) {
  var clearFn = typeof SheetCache_clear === 'function'
    ? SheetCache_clear
    : (typeof require !== 'undefined' ? (function() { try { return require('../sheets/SheetCache.gs').SheetCache_clear; } catch (e) { return null; } })() : null);
  if (clearFn) {
    if (sheet) clearFn(sheet);
    if (sheetName) clearFn(sheetName);
  } else if (typeof SheetCache_invalidate === 'function' && sheetName) {
    SheetCache_invalidate(sheetName);
  }
}

function _scsReadRows(sheet) {
  if (!sheet) return [];
  var cacheGetRows = typeof SheetCache_getRows === 'function'
    ? SheetCache_getRows
    : (typeof require !== 'undefined' ? (function() { try { return require('../sheets/SheetCache.gs').SheetCache_getRows; } catch (e) { return null; } })() : null);
  if (cacheGetRows) return cacheGetRows(sheet) || [];
  if (typeof sheet.getDataRange === 'function') {
    var rng = sheet.getDataRange();
    if (rng && typeof rng.getValues === 'function') return rng.getValues() || [];
  }
  if (typeof sheet.getData === 'function') return sheet.getData() || [];
  if (Array.isArray(sheet.rows)) return sheet.rows;
  return [];
}

function _scsEnsurePasswordColumns(sheet, createIfMissing) {
  var rows = _scsReadRows(sheet);
  if (!rows || rows.length === 0) return null;
  var headers = rows[0].slice();
  var lower = headers.map(function(h) { return String(h || '').trim().toLowerCase(); });
  var idIdx = lower.indexOf('student_id');
  if (idIdx < 0) return null;

  var hashIdx = lower.indexOf(STUDENT_PW_HASH_COL);
  var saltIdx = lower.indexOf(STUDENT_PW_SALT_COL);
  var versionIdx = lower.indexOf(STUDENT_PW_VERSION_COL);

  var headerUpdated = false;
  if (createIfMissing && (hashIdx < 0 || saltIdx < 0)) {
    if (hashIdx < 0) {
      hashIdx = headers.length;
      headers.push(STUDENT_PW_HASH_COL);
      headerUpdated = true;
    }
    if (saltIdx < 0) {
      saltIdx = headers.length;
      headers.push(STUDENT_PW_SALT_COL);
      headerUpdated = true;
    }
  }
  if ((createIfMissing || hashIdx >= 0) && versionIdx < 0) {
    versionIdx = headers.length;
    headers.push(STUDENT_PW_VERSION_COL);
    headerUpdated = true;
  }
  if (headerUpdated) {
    if (typeof sheet.getRange === 'function') {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    } else if (Array.isArray(sheet.rows)) {
      sheet.rows[0] = headers;
    }
  }

  if (hashIdx >= 0 && versionIdx >= 0) {
    var backfilled = false;
    for (var r = 1; r < rows.length; r++) {
      var row = rows[r];
      if (!row) continue;
      var hasHash = String(row[hashIdx] || '').trim() !== '';
      var hasVer = String(row[versionIdx] || '').trim() !== '';
      if (hasHash && !hasVer) {
        var ver = _scsGeneratePasswordVersion();
        if (typeof sheet.getRange === 'function') {
          sheet.getRange(r + 1, versionIdx + 1, 1, 1).setValues([[ver]]);
        } else if (Array.isArray(sheet.rows)) {
          while (sheet.rows[r].length <= versionIdx) sheet.rows[r].push('');
          sheet.rows[r][versionIdx] = ver;
        }
        row[versionIdx] = ver;
        backfilled = true;
      }
    }
    if (headerUpdated || backfilled) {
      _scsClearCache(sheet, _scsGetStudentsSheetName());
    }
  }

  return { rows: rows, headers: lower, idIdx: idIdx, hashIdx: hashIdx, saltIdx: saltIdx, versionIdx: versionIdx };
}

function StudentCredentials_setPassword(spreadsheet, studentId, password) {
  var sid = String(studentId || '').trim().toUpperCase();
  if (!sid) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Missing studentId' };
  }
  if (typeof password !== 'string' || password.length < 4) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Password must be at least 4 characters' };
  }
  if (!spreadsheet || typeof spreadsheet.getSheetByName !== 'function') {
    return { success: false, code: 'CONFIGURATION_ERROR', message: 'Spreadsheet unavailable' };
  }
  var sheetName = _scsGetStudentsSheetName();
  var sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) {
    return { success: false, code: 'CONFIGURATION_ERROR', message: 'Students sheet not found' };
  }

  var info = _scsEnsurePasswordColumns(sheet, true);
  if (!info || info.hashIdx < 0 || info.saltIdx < 0 || info.versionIdx < 0) {
    return { success: false, code: 'CONFIGURATION_ERROR', message: 'Unable to resolve password columns in Students sheet' };
  }

  var foundRowIdx = -1;
  for (var r = 1; r < info.rows.length; r++) {
    if (String((info.rows[r] && info.rows[r][info.idIdx]) || '').trim().toUpperCase() === sid) {
      foundRowIdx = r;
      break;
    }
  }
  if (foundRowIdx < 1) {
    return { success: false, code: 'NOT_FOUND', message: 'Student not found: ' + sid };
  }

  var salt = _scsGenerateSalt();
  var hash = _scsHashPassword(password, salt);
  var version = _scsGeneratePasswordVersion();
  var sheetRow = foundRowIdx + 1;

  if (typeof sheet.getRange === 'function') {
    sheet.getRange(sheetRow, info.hashIdx + 1, 1, 1).setValues([[hash]]);
    sheet.getRange(sheetRow, info.saltIdx + 1, 1, 1).setValues([[salt]]);
    sheet.getRange(sheetRow, info.versionIdx + 1, 1, 1).setValues([[version]]);
  } else if (Array.isArray(sheet.rows)) {
    while (sheet.rows[foundRowIdx].length <= Math.max(info.hashIdx, info.saltIdx, info.versionIdx)) {
      sheet.rows[foundRowIdx].push('');
    }
    sheet.rows[foundRowIdx][info.hashIdx] = hash;
    sheet.rows[foundRowIdx][info.saltIdx] = salt;
    sheet.rows[foundRowIdx][info.versionIdx] = version;
  }

  _scsClearCache(sheet, sheetName);

  return {
    success: true,
    _password_version: version,
    data: {
      student_id: sid,
      updated_at: new Date().toISOString()
    }
  };
}

function StudentCredentials_verifyPassword(spreadsheet, studentId, password) {
  var sid = String(studentId || '').trim().toUpperCase();
  if (!sid || typeof password !== 'string' || !password || !spreadsheet) return false;
  var sheet = spreadsheet.getSheetByName(_scsGetStudentsSheetName());
  if (!sheet) return false;

  var info = _scsEnsurePasswordColumns(sheet, false);
  if (!info || info.hashIdx < 0 || info.saltIdx < 0) return false;

  for (var r = 1; r < info.rows.length; r++) {
    var row = info.rows[r];
    if (String((row && row[info.idIdx]) || '').trim().toUpperCase() === sid) {
      var storedHash = String(row[info.hashIdx] || '');
      var storedSalt = String(row[info.saltIdx] || '');
      if (!storedHash || !storedSalt) return false;
      var candidateHash = _scsHashPassword(password, storedSalt);
      return _scsConstantTimeEqual(candidateHash, storedHash);
    }
  }
  return false;
}

function StudentCredentials_getPasswordVersion(spreadsheet, studentId) {
  var sid = String(studentId || '').trim().toUpperCase();
  if (!sid || !spreadsheet) return '';
  var sheet = spreadsheet.getSheetByName(_scsGetStudentsSheetName());
  if (!sheet) return '';
  var info = _scsEnsurePasswordColumns(sheet, false);
  if (!info || info.versionIdx < 0) return '';
  for (var r = 1; r < info.rows.length; r++) {
    var row = info.rows[r];
    if (String((row && row[info.idIdx]) || '').trim().toUpperCase() === sid) {
      return String(row[info.versionIdx] || '').trim();
    }
  }
  return '';
}

function StudentCredentials_changePassword(spreadsheet, studentId, currentPassword, newPassword) {
  var sid = String(studentId || '').trim().toUpperCase();
  if (!sid) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Missing studentId' };
  }
  var cache = null;
  var lockKey = 'stu_pw_change_lockout_' + sid;
  var failKey = 'stu_pw_change_fails_' + sid;
  if (typeof CacheService !== 'undefined' && typeof CacheService.getScriptCache === 'function') {
    try {
      cache = CacheService.getScriptCache();
      if (cache && cache.get(lockKey)) {
        return { success: false, code: 'RATE_LIMITED', message: 'Too many failed password attempts. Please wait 60 seconds.' };
      }
    } catch (e) {}
  }
  if (typeof currentPassword !== 'string' || !currentPassword) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Current password is required' };
  }
  if (typeof newPassword !== 'string' || newPassword.length < 4) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Password must be at least 4 characters' };
  }
  if (!StudentCredentials_verifyPassword(spreadsheet, sid, currentPassword)) {
    if (cache) {
      try {
        var fails = Number(cache.get(failKey) || '0') + 1;
        if (fails >= 5) {
          cache.put(lockKey, '1', 60);
          cache.remove(failKey);
        } else {
          cache.put(failKey, String(fails), 60);
        }
      } catch (e) {}
    }
    return { success: false, code: 'VALIDATION_ERROR', message: 'Current password is incorrect' };
  }
  if (cache) {
    try {
      cache.remove(failKey);
      cache.remove(lockKey);
    } catch (e) {}
  }
  return StudentCredentials_setPassword(spreadsheet, sid, newPassword);
}

function StudentCredentials_generateMissingPasswords(spreadsheet) {
  if (!spreadsheet || typeof spreadsheet.getSheetByName !== 'function') {
    return { success: false, code: 'CONFIGURATION_ERROR', message: 'Spreadsheet unavailable' };
  }
  var sheet = spreadsheet.getSheetByName(_scsGetStudentsSheetName());
  if (!sheet) {
    return { success: false, code: 'CONFIGURATION_ERROR', message: 'Students sheet not found' };
  }
  var info = _scsEnsurePasswordColumns(sheet, true);
  if (!info || info.hashIdx < 0) {
    return { success: false, code: 'CONFIGURATION_ERROR', message: 'Unable to resolve password columns in Students sheet' };
  }
  var nameIdx = info.headers ? info.headers.indexOf('student_name') : -1;
  if (nameIdx < 0 && info.headers) nameIdx = info.headers.indexOf('full_name');

  var targets = [];
  for (var r = 1; r < info.rows.length; r++) {
    var row = info.rows[r];
    if (!row) continue;
    var sid = String(row[info.idIdx] || '').trim().toUpperCase();
    if (!sid) continue;
    var existingHash = String(row[info.hashIdx] || '').trim();
    if (existingHash) continue;
    var sName = nameIdx >= 0 ? String(row[nameIdx] || '').trim() : '';
    targets.push({ student_id: sid, student_name: sName || sid });
  }

  var generated = [];
  for (var i = 0; i < targets.length; i++) {
    var t = targets[i];
    var pw = StudentCredentials_generatePassword(6);
    var res = StudentCredentials_setPassword(spreadsheet, t.student_id, pw);
    if (!res || !res.success) return res;
    generated.push({
      student_id: t.student_id,
      student_name: t.student_name,
      password: pw
    });
  }

  return {
    success: true,
    data: {
      generated: generated
    }
  };
}

function StudentCredentials_authenticate(spreadsheet, studentId, password) {
  var sid = String(studentId || '').trim().toUpperCase();
  if (!sid || typeof password !== 'string' || !password || !spreadsheet) {
    return { valid: false, student: null, passwordVersion: '' };
  }
  var sheet = spreadsheet.getSheetByName(_scsGetStudentsSheetName());
  if (!sheet) return { valid: false, student: null, passwordVersion: '' };
  var info = _scsEnsurePasswordColumns(sheet, false);
  if (!info || info.hashIdx < 0 || info.saltIdx < 0) {
    return { valid: false, student: null, passwordVersion: '' };
  }
  var headers = info.rows[0] || [];
  for (var r = 1; r < info.rows.length; r++) {
    var row = info.rows[r];
    if (String((row && row[info.idIdx]) || '').trim().toUpperCase() === sid) {
      var storedHash = String(row[info.hashIdx] || '');
      var storedSalt = String(row[info.saltIdx] || '');
      if (!storedHash || !storedSalt) return { valid: false, student: null, passwordVersion: '' };
      var candidateHash = _scsHashPassword(password, storedSalt);
      if (!_scsConstantTimeEqual(candidateHash, storedHash)) {
        return { valid: false, student: null, passwordVersion: '' };
      }
      var student = {};
      for (var c = 0; c < headers.length; c++) {
        var key = String(headers[c] || '').trim();
        if (key && key !== STUDENT_PW_HASH_COL && key !== STUDENT_PW_SALT_COL && key !== STUDENT_PW_VERSION_COL) {
          student[key] = row[c];
        }
      }
      var pwVer = info.versionIdx >= 0 ? String(row[info.versionIdx] || '').trim() : '';
      return { valid: true, student: student, passwordVersion: pwVer };
    }
  }
  return { valid: false, student: null, passwordVersion: '' };
}

function stripStudentPasswordFields(student) {
  if (!student || typeof student !== 'object') return student;
  if (student.password_hash !== undefined) delete student.password_hash;
  if (student.password_salt !== undefined) delete student.password_salt;
  if (student.password_version !== undefined) delete student.password_version;
  return student;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    STUDENT_PW_HASH_COL: STUDENT_PW_HASH_COL,
    STUDENT_PW_SALT_COL: STUDENT_PW_SALT_COL,
    STUDENT_PW_VERSION_COL: STUDENT_PW_VERSION_COL,
    StudentCredentials_setPassword: StudentCredentials_setPassword,
    StudentCredentials_generatePassword: StudentCredentials_generatePassword,
    StudentCredentials_generateMissingPasswords: StudentCredentials_generateMissingPasswords,
    StudentCredentials_authenticate: StudentCredentials_authenticate,
    StudentCredentials_verifyPassword: StudentCredentials_verifyPassword,
    StudentCredentials_getPasswordVersion: StudentCredentials_getPasswordVersion,
    StudentCredentials_changePassword: StudentCredentials_changePassword,
    stripStudentPasswordFields: stripStudentPasswordFields
  };
}
