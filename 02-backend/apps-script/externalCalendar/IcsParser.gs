/**
 * IcsParser: Hand-written dependency-free .ics parser for VEVENT blocks.
 */

var _icsConst = typeof EXT_MAX_VEVENTS !== 'undefined'
  ? { MAX_VEVENTS: EXT_MAX_VEVENTS, DEFAULT_DUR: EXT_DEFAULT_DURATION_MINUTES }
  : (function() {
      var c = require('./ExternalCalendarConstants.gs');
      return { MAX_VEVENTS: c.EXT_MAX_VEVENTS, DEFAULT_DUR: c.EXT_DEFAULT_DURATION_MINUTES };
    })();

var _icsDate = typeof parseIcsDateProp === 'function'
  ? {
      formatIstParts: formatIcsIstParts,
      parseDateProp: parseIcsDateProp,
      parseDurationMinutes: parseIcsDurationMinutes
    }
  : (function() {
      var d = require('./IcsDateUtils.gs');
      return {
        formatIstParts: d.formatIcsIstParts,
        parseDateProp: d.parseIcsDateProp,
        parseDurationMinutes: d.parseIcsDurationMinutes
      };
    })();

function unfoldIcsLines(rawText) {
  var normalized = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  var rawLines = normalized.split('\n');
  var out = [];
  for (var i = 0; i < rawLines.length; i++) {
    var line = rawLines[i];
    if ((line.charAt(0) === ' ' || line.charAt(0) === '\t') && out.length > 0) {
      out[out.length - 1] += line.slice(1);
    } else {
      out.push(line);
    }
  }
  return out;
}

function unescapeIcsText(rawValue, newlineReplacement) {
  var s = String(rawValue || ''), placeholder = '\u0000';
  while (s.indexOf(placeholder) !== -1) placeholder += '\u0000';
  return s
    .replace(/\\\\/g, placeholder)
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\[nN]/g, newlineReplacement)
    .replace(/\\(.)/g, '$1')
    .split(placeholder).join('\\');
}

function _parseVeventBlock(props) {
  if (!props.UID || !props.UID.value.trim() || !props.DTSTART) return { skip: true };
  if (props.STATUS && props.STATUS.value.trim().toUpperCase() === 'CANCELLED') return { cancelled: true };

  var start = _icsDate.parseDateProp(props.DTSTART.params, props.DTSTART.value);
  if (!start) return { skip: true };

  var end = props.DTEND ? _icsDate.parseDateProp(props.DTEND.params, props.DTEND.value) : null;
  if (props.DTEND && !end) return { skip: true };

  var durMins = props.DURATION ? _icsDate.parseDurationMinutes(props.DURATION.value) : null;
  var endObj = end ? end.dateObj : null;
  if (!endObj) {
    var fallbackMins = start.allDay ? 1440 : (durMins || _icsConst.DEFAULT_DUR);
    endObj = new Date(start.dateObj.getTime() + fallbackMins * 60 * 1000);
  }
  var diffMins = Math.round((endObj.getTime() - start.dateObj.getTime()) / 60000);
  if (diffMins <= 0) return { skip: true };

  var startParts = _icsDate.formatIstParts(start.dateObj);
  var endParts = _icsDate.formatIstParts(endObj);
  var event = {
    uid: props.UID.value.trim(),
    summary: props.SUMMARY ? unescapeIcsText(props.SUMMARY.value, ' ') : '',
    description: props.DESCRIPTION ? unescapeIcsText(props.DESCRIPTION.value, '\n') : '',
    start_utc: start.dateObj.toISOString(),
    end_utc: endObj.toISOString(),
    all_day: start.allDay ? 1 : 0,
    date_key: start.allDay ? start.dateKey : startParts.dateKey,
    start_time: start.allDay ? '' : startParts.timeHHmm,
    end_time: start.allDay ? '' : endParts.timeHHmm,
    duration_minutes: diffMins
  };
  if (props.LOCATION) event.location = unescapeIcsText(props.LOCATION.value, ' ');
  return { event: event };
}

function parseIcsCalendar(rawText) {
  var trimmed = String(rawText || '').trim();
  if (trimmed.indexOf('BEGIN:VCALENDAR') !== 0) {
    return { ok: false, code: 'INVALID_ICS', message: 'Feed does not start with BEGIN:VCALENDAR.' };
  }
  var lines = unfoldIcsLines(rawText);
  var events = [];
  var skipped = 0;
  var rawCount = 0;
  var current = null;

  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    if (!line) continue;
    var upper = line.trim().toUpperCase();
    if (upper === 'BEGIN:VEVENT') {
      if (current !== null) skipped++;
      rawCount++;
      if (rawCount > _icsConst.MAX_VEVENTS) {
        return { ok: false, code: 'FEED_TOO_LARGE', message: 'Feed exceeds the maximum of ' + _icsConst.MAX_VEVENTS + ' events.' };
      }
      current = {};
      continue;
    }
    if (upper === 'END:VEVENT') {
      if (current === null) continue;
      var parsed = _parseVeventBlock(current);
      if (parsed.event) events.push(parsed.event);
      else if (parsed.skip) skipped++;
      current = null;
      continue;
    }
    if (current === null) continue;
    var colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    var left = line.slice(0, colonIdx);
    var value = line.slice(colonIdx + 1);
    var semiIdx = left.indexOf(';');
    var name = (semiIdx === -1 ? left : left.slice(0, semiIdx)).trim().toUpperCase();
    var params = semiIdx === -1 ? '' : left.slice(semiIdx + 1);
    if (name === 'UID' || name === 'SUMMARY' || name === 'DESCRIPTION' || name === 'LOCATION' || name === 'DTSTART' || name === 'DTEND' || name === 'DURATION' || name === 'STATUS') {
      current[name] = { params: params, value: value };
    }
  }
  if (current !== null) skipped++;
  return { ok: true, events: events, skipped: skipped, rawCount: rawCount };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    unfoldIcsLines: unfoldIcsLines,
    unescapeIcsText: unescapeIcsText,
    parseIcsDurationMinutes: _icsDate.parseDurationMinutes,
    parseIcsCalendar: parseIcsCalendar
  };
}
