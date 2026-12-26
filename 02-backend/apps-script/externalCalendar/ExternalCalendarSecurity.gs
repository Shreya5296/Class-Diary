/**
 * ExternalCalendarSecurity: Feed URL validation, host allowlist, and safe fetching.
 * Never logs, returns, or embeds full feed URLs or tokens in error messages.
 */

var _ecSecConst = typeof EXT_FEED_ALLOWED_HOSTS_PROP !== 'undefined'
  ? {
      PROP: EXT_FEED_ALLOWED_HOSTS_PROP,
      MAX_BYTES: EXT_MAX_FEED_BYTES
    }
  : (function() {
      var c = require('./ExternalCalendarConstants.gs');
      return { PROP: c.EXT_FEED_ALLOWED_HOSTS_PROP, MAX_BYTES: c.EXT_MAX_FEED_BYTES };
    })();

function _extParseAllowedHosts() {
  var raw = '';
  if (typeof PropertiesService !== 'undefined' && PropertiesService.getScriptProperties) {
    try {
      var val = PropertiesService.getScriptProperties().getProperty(_ecSecConst.PROP);
      if (val) raw = String(val);
    } catch (e) {}
  }
  var parts = raw.split(',');
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var h = parts[i].trim().toLowerCase();
    if (h) out.push(h);
  }
  return out;
}

function _extExtractAuthorityAndScheme(rawUrl) {
  var s = String(rawUrl || '').trim();
  var m = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/([^/?#]*)(?:[/?#].*)?$/.exec(s);
  if (!m) return null;
  return { url: s, scheme: m[1].toLowerCase(), authority: m[2] };
}

function _extIsIpOrLocalHost(host) {
  var h = String(host || '').toLowerCase();
  if (!h) return true;
  if (h === 'localhost' || /\.local$/.test(h)) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return true;
  if (h.indexOf(':') !== -1 || h.indexOf('[') !== -1 || h.indexOf(']') !== -1) return true;
  if (/^0x[0-9a-f]+$/i.test(h) || /^\d+$/.test(h)) return true;
  return false;
}

function extRedactFeedUrl(rawUrl) {
  var parsed = _extExtractAuthorityAndScheme(rawUrl);
  if (!parsed || !parsed.authority) return 'https://(unknown)/...';
  var hostPart = parsed.authority.replace(/^.*@/, '').replace(/:\d+$/, '').toLowerCase();
  if (!hostPart) return 'https://(unknown)/...';
  return 'https://' + hostPart + '/...';
}

function extValidateFeedUrl(rawUrl) {
  var allowed = _extParseAllowedHosts();
  if (allowed.length === 0) {
    return {
      valid: false,
      code: 'FEED_HOST_NOT_ALLOWED',
      message: 'External calendar feeds are disabled. Set Script Property EXTERNAL_FEED_ALLOWED_HOSTS first.'
    };
  }
  var parsed = _extExtractAuthorityAndScheme(rawUrl);
  if (!parsed) {
    return { valid: false, code: 'INVALID_FEED_URL', message: 'Feed link must be a valid https:// URL.' };
  }
  if (parsed.scheme !== 'https') {
    return { valid: false, code: 'INVALID_FEED_URL', message: 'Only https:// calendar feed links are allowed.' };
  }
  if (parsed.authority.indexOf('@') !== -1) {
    return { valid: false, code: 'INVALID_FEED_URL', message: 'Feed URL must not include embedded credentials.' };
  }
  var portMatch = /^(.*):(\d+)$/.exec(parsed.authority);
  var host = (portMatch ? portMatch[1] : parsed.authority).toLowerCase();
  if (portMatch && portMatch[2] !== '443') {
    return {
      valid: false,
      code: 'INVALID_FEED_URL',
      message: 'Non-standard ports are not allowed for https://' + host + '/...'
    };
  }
  if (parsed.authority.indexOf('[') !== -1 || parsed.authority.indexOf(']') !== -1 || _extIsIpOrLocalHost(host)) {
    return { valid: false, code: 'FEED_HOST_NOT_ALLOWED', message: 'Local or IP-address feed hosts are not allowed.' };
  }
  var safeUrl = 'https://' + host + '/...';
  if (allowed.indexOf(host) === -1) {
    return {
      valid: false,
      code: 'FEED_HOST_NOT_ALLOWED',
      message: 'Feed host ' + safeUrl + ' is not permitted by EXTERNAL_FEED_ALLOWED_HOSTS.'
    };
  }
  return { valid: true, url: parsed.url, host: host, safeUrl: safeUrl };
}

function _extUtf8ByteLength(str) {
  var bytes = 0;
  for (var i = 0; i < str.length; i++) {
    var code = str.charCodeAt(i);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) { bytes += 4; i++; }
    else bytes += 3;
  }
  return bytes;
}

function _extReadHeaderCI(headers, name) {
  if (!headers || typeof headers !== 'object') return '';
  var target = String(name || '').toLowerCase();
  for (var k in headers) {
    if (Object.prototype.hasOwnProperty.call(headers, k) && String(k).toLowerCase() === target) {
      return headers[k] ? String(headers[k]).trim() : '';
    }
  }
  return '';
}

function extFetchFeedBody(url, safeUrl, conditional) {
  if (typeof UrlFetchApp === 'undefined' || typeof UrlFetchApp.fetch !== 'function') {
    return { ok: false, code: 'FETCH_UNAVAILABLE', message: 'Unable to fetch ' + safeUrl + ' in this environment.' };
  }
  var reqHeaders = {};
  if (conditional && conditional.etag) reqHeaders['If-None-Match'] = String(conditional.etag);
  if (conditional && conditional.lastModified) reqHeaders['If-Modified-Since'] = String(conditional.lastModified);
  var fetchOpts = { method: 'get', muteHttpExceptions: true, followRedirects: false };
  if (Object.keys(reqHeaders).length > 0) fetchOpts.headers = reqHeaders;
  var resp;
  try {
    resp = UrlFetchApp.fetch(url, fetchOpts);
  } catch (e) {
    return { ok: false, code: 'FETCH_FAILED', message: 'Could not reach ' + safeUrl + '.' };
  }
  var status = resp && typeof resp.getResponseCode === 'function' ? resp.getResponseCode() : 0;
  var respHeaders = (resp && typeof resp.getHeaders === 'function') ? (resp.getHeaders() || {}) : {};
  var etag = _extReadHeaderCI(respHeaders, 'etag');
  var lastModified = _extReadHeaderCI(respHeaders, 'last-modified');
  if (status === 304) {
    return { ok: true, notModified: true, etag: etag || (conditional && conditional.etag) || '', lastModified: lastModified || (conditional && conditional.lastModified) || '' };
  }
  if (status !== 200) {
    return {
      ok: false,
      code: status >= 300 && status < 400 ? 'REDIRECT_REJECTED' : 'FETCH_HTTP_ERROR',
      message: 'Feed ' + safeUrl + ' returned HTTP ' + status + '.'
    };
  }
  var body = resp && typeof resp.getContentText === 'function' ? String(resp.getContentText() || '') : '';
  if (_extUtf8ByteLength(body) > _ecSecConst.MAX_BYTES) {
    return { ok: false, code: 'FEED_TOO_LARGE', message: 'Feed ' + safeUrl + ' exceeds the 2 MB limit.' };
  }
  if (body.trim().indexOf('BEGIN:VCALENDAR') !== 0) {
    return { ok: false, code: 'INVALID_ICS', message: 'Feed ' + safeUrl + ' is not a valid iCalendar (.ics) file.' };
  }
  return { ok: true, body: body, etag: etag, lastModified: lastModified };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    extRedactFeedUrl: extRedactFeedUrl,
    extValidateFeedUrl: extValidateFeedUrl,
    extFetchFeedBody: extFetchFeedBody
  };
}
