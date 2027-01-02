/**
 * StudentCredentialsStore: Manages hashed student passwords in a dedicated
 * StudentCredentials sheet tab without modifying existing canonical sheet columns.
 */

var STUDENT_CREDENTIALS_SHEET = 'StudentCredentials';
var STUDENT_CREDENTIALS_HEADERS = ['student_id', 'password_hash', 'password_salt', 'updated_at'];
var STUDENT_PW_ITERATIONS = 200;

var _scsComputeHmac = typeof computeHmacSignature === 'function'
  ? computeHmacSignature
  : (typeof require !== 'undefined' ? require('./TokenValidation.gs').computeHmacSignature : null);

function _scsResolveSpreadsheet(spreadsheet) {
  if (spreadsheet && typeof spreadsheet.getSheetByName === 'function') return spreadsheet;
  if (typeof getSpreadsheet === 'function') {
    try { var gs = getSpreadsheet(); if (gs && typeof gs.getSheetByName === 'function') return gs; } catch (e) {}
  }
  if (typeof require !== 'undefined') {
    try {
      var prov = require('../sheets/SpreadsheetProvider.gs');
      if (prov && typeof prov.getSpreadsheet === 'function') return prov.getSpreadsheet();
    } catch (e) {}
  }
  return null;
}

function _scsGetPepper() {
  var pepper = null;
  if (typeof PropertiesService !== 'undefined') {
    try {
      var props = PropertiesService.getScriptProperties();
      if (props) pepper = props.getProperty('ADMIN_AUTH_KEY') || props.getProperty('ADMIN_SECRET_KEY');
    } catch (e) {}
  }
  if (!pepper && typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test') {
    pepper = 'test_admin_secret_key_123';
  }
  return pepper || 'cd_student_pw_pepper_v1';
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

function _scsHashPassword(password, salt) {
  var pepper = _scsGetPepper();
  var acc = String(salt) + ':' + String(password);
  for (var i = 0; i < STUDENT_PW_ITERATIONS; i++) {
    acc = _scsComputeHmac(acc + ':' + i, pepper);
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

function _scsEnsureSheet(spreadsheet, createIfMissing) {
  var ss = _scsResolveSpreadsheet(spreadsheet);
  if (!ss) return null;
  var sheet = ss.getSheetByName(STUDENT_CREDENTIALS_SHEET);
  if (!sheet && createIfMissing && typeof ss.insertSheet === 'function') {
    sheet = ss.insertSheet(STUDENT_CREDENTIALS_SHEET);
    if (sheet && typeof sheet.getRange === 'function') {
      sheet.getRange(1, 1, 1, STUDENT_CREDENTIALS_HEADERS.length).setValues([STUDENT_CREDENTIALS_HEADERS]);
    } else if (sheet && typeof sheet.appendRow === 'function') {
      sheet.appendRow(STUDENT_CREDENTIALS_HEADERS);
    }
  }
  if (sheet && typeof sheet.getLastRow === 'function' && sheet.getLastRow() === 0 && typeof sheet.appendRow === 'function') {
    sheet.appendRow(STUDENT_CREDENTIALS_HEADERS);
  }
  return sheet;
}

function _scsReadRows(sheet) {
  if (!sheet) return [];
  if (typeof sheet.getDataRange === 'function') {
    var rng = sheet.getDataRange();
    if (rng && typeof rng.getValues === 'function') return rng.getValues() || [];
  }
  if (typeof sheet.getData === 'function') return sheet.getData() || [];
  if (Array.isArray(sheet.rows)) return sheet.rows;
  return [];
}

function StudentCredentials_setPassword(spreadsheet, studentId, password) {
  var sid = String(studentId || '').trim().toUpperCase();
  if (!sid) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Missing studentId' };
  }
  if (typeof password !== 'string' || password.length < 4) {
    return { success: false, code: 'VALIDATION_ERROR', message: 'Password must be at least 4 characters' };
  }
  var sheet = _scsEnsureSheet(spreadsheet, true);
  if (!sheet) {
    return { success: false, code: 'CONFIGURATION_ERROR', message: 'Unable to access StudentCredentials sheet' };
  }

  var salt = _scsGenerateSalt();
  var hash = _scsHashPassword(password, salt);
  var nowIso = new Date().toISOString();
  var rows = _scsReadRows(sheet);
  var hdrs = (rows[0] || STUDENT_CREDENTIALS_HEADERS).map(function(h) { return String(h || '').trim().toLowerCase(); });
  var idIdx = hdrs.indexOf('student_id');
  var hashIdx = hdrs.indexOf('password_hash');
  var saltIdx = hdrs.indexOf('password_salt');
  var updIdx = hdrs.indexOf('updated_at');

  var foundRowIndex = -1;
  for (var r = 1; r < rows.length; r++) {
    if (String((rows[r] && rows[r][idIdx]) || '').trim().toUpperCase() === sid) {
      foundRowIndex = r + 1; // 1-indexed sheet row
      break;
    }
  }

  var rowValues = [sid, hash, salt, nowIso];
  if (foundRowIndex > 1) {
    if (typeof sheet.getRange === 'function') {
      sheet.getRange(foundRowIndex, 1, 1, STUDENT_CREDENTIALS_HEADERS.length).setValues([rowValues]);
    } else if (Array.isArray(sheet.rows)) {
      sheet.rows[foundRowIndex - 1] = rowValues;
    }
  } else {
    if (typeof sheet.appendRow === 'function') {
      sheet.appendRow(rowValues);
    } else if (Array.isArray(sheet.rows)) {
      sheet.rows.push(rowValues);
    }
  }

  if (typeof SheetCache_invalidate === 'function') {
    SheetCache_invalidate(STUDENT_CREDENTIALS_SHEET);
  }

  return {
    success: true,
    data: {
      student_id: sid,
      updated_at: nowIso
    }
  };
}

function StudentCredentials_verifyPassword(spreadsheet, studentId, password) {
  var sid = String(studentId || '').trim().toUpperCase();
  if (!sid || typeof password !== 'string' || !password) return false;
  var sheet = _scsEnsureSheet(spreadsheet, false);
  if (!sheet) return false;
  var rows = _scsReadRows(sheet);
  if (rows.length <= 1) return false;
  var hdrs = (rows[0] || []).map(function(h) { return String(h || '').trim().toLowerCase(); });
  var idIdx = hdrs.indexOf('student_id');
  var hashIdx = hdrs.indexOf('password_hash');
  var saltIdx = hdrs.indexOf('password_salt');
  if (idIdx < 0 || hashIdx < 0 || saltIdx < 0) return false;

  for (var r = 1; r < rows.length; r++) {
    var row = rows[r];
    if (String((row && row[idIdx]) || '').trim().toUpperCase() === sid) {
      var storedHash = String(row[hashIdx] || '');
      var storedSalt = String(row[saltIdx] || '');
      if (!storedHash || !storedSalt) return false;
      var candidateHash = _scsHashPassword(password, storedSalt);
      return _scsConstantTimeEqual(candidateHash, storedHash);
    }
  }
  return false;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    STUDENT_CREDENTIALS_SHEET: STUDENT_CREDENTIALS_SHEET,
    STUDENT_CREDENTIALS_HEADERS: STUDENT_CREDENTIALS_HEADERS,
    StudentCredentials_setPassword: StudentCredentials_setPassword,
    StudentCredentials_verifyPassword: StudentCredentials_verifyPassword
  };
}
