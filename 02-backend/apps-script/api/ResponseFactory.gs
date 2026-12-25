/**
 * ResponseFactory: Creates canonical API success and error envelopes.
 */

var BACKEND_CAPABILITIES_VERSION = 'v2.1';

function createSuccessResponse(requestId, data, meta) {
  var responseMeta = Object.assign({ capabilitiesVersion: BACKEND_CAPABILITIES_VERSION }, meta || {});
  var envelope = {
    apiVersion: '1',
    capabilitiesVersion: BACKEND_CAPABILITIES_VERSION,
    requestId: requestId || 'req_unknown',
    success: true,
    ok: true,
    data: data !== undefined ? data : {},
    error: null,
    meta: responseMeta
  };
  if (meta && meta.warning) {
    envelope.warning = meta.warning;
  }
  return createJsonResponse(envelope);
}

function createErrorResponse(requestId, code, message, details, retryable, meta) {
  var safeCode = code || 'INTERNAL_ERROR';
  var safeMsg = message || 'An error occurred';
  var envelope = {
    apiVersion: '1',
    requestId: requestId || 'req_unknown',
    success: false,
    ok: false,
    data: null,
    error: {
      code: safeCode,
      message: safeMsg,
      details: details || null,
      fieldErrors: (details && typeof details === 'object' && !Array.isArray(details)) ? details : null,
      retryable: Boolean(retryable)
    }
  };
  if (meta) envelope.meta = meta;
  return createJsonResponse(envelope);
}

function createJsonResponse(envelope) {
  var jsonStr = JSON.stringify(envelope);
  if (typeof ContentService !== 'undefined') {
    return ContentService.createTextOutput(jsonStr)
      .setMimeType(ContentService.MimeType.JSON);
  }
  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: jsonStr,
    payload: envelope
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    createSuccessResponse: createSuccessResponse,
    createErrorResponse: createErrorResponse,
    createJsonResponse: createJsonResponse
  };
}
