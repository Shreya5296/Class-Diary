/**
 * AdminAuthorization: Verifies whether the authenticated caller is an authorized administrator.
 * Reads allowlist from Script Properties or runtime configuration.
 */

var _aaPropsService = null;
var _aaScriptProps = null;
var _aaAllowlist = null;

function _getAaScriptProps() {
  if (typeof PropertiesService === 'undefined') return null;
  if (typeof globalThis !== 'undefined' && globalThis.__cdScriptPropsSvc === PropertiesService && globalThis.__cdScriptProps) {
    return globalThis.__cdScriptProps;
  }
  if (_aaPropsService === PropertiesService && _aaScriptProps) return _aaScriptProps;
  var props = PropertiesService.getScriptProperties();
  _aaPropsService = PropertiesService;
  _aaScriptProps = props;
  if (typeof globalThis !== 'undefined') {
    globalThis.__cdScriptPropsSvc = PropertiesService;
    globalThis.__cdScriptProps = props;
  }
  return props;
}

function getAdminAllowlist() {
  if (typeof PropertiesService !== 'undefined') {
    if (_aaPropsService === PropertiesService && _aaAllowlist) {
      return _aaAllowlist;
    }
    var props = _getAaScriptProps();
    var emailStr = props ? (props.getProperty('ADMIN_EMAILS') || props.getProperty('ADMIN_EMAIL')) : null;
    if (emailStr) {
      _aaAllowlist = emailStr.split(',').map(function(e) { return e.trim().toLowerCase(); });
      _aaPropsService = PropertiesService;
      return _aaAllowlist;
    }
    _aaAllowlist = ['ashreya0502@gmail.com', 'admin@example.com', 'admin@synthetic-test.local'];
    _aaPropsService = PropertiesService;
    return _aaAllowlist;
  }
  // Default development/test fallback
  return ['ashreya0502@gmail.com', 'admin@example.com', 'admin@synthetic-test.local'];
}

function isAuthorizedAdmin(verifiedEmail) {
  if (!verifiedEmail || typeof verifiedEmail !== 'string') {
    return false;
  }
  var cleanEmail = verifiedEmail.trim().toLowerCase();
  var allowlist = getAdminAllowlist();
  return allowlist.indexOf(cleanEmail) !== -1;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    getAdminAllowlist: getAdminAllowlist,
    isAuthorizedAdmin: isAuthorizedAdmin
  };
}
