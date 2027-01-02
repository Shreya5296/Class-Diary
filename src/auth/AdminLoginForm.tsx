import React, { useRef, useState } from 'react';
import { sendApiRequest } from '../api/apiClient';
import { AuthUser } from './authState';
import { resolveDisplayName } from './userProfileStorage';
import { useOptionalAppData } from '../context/AppDataContext';
import { DashboardCombinedData } from '../api/combinedApi';
import { Button } from '../components/buttons/Button';
import { PasswordField } from './PasswordField';
import authStyles from './requireAdmin.module.css';

type LoginPayload = { token?: string; sessionToken?: string; user: AuthUser; dashboard?: DashboardCombinedData; app?: DashboardCombinedData };

interface AdminLoginFormProps {
  useMockAuth: boolean;
  externalError?: string | null;
  onClearExternalError: () => void;
  onShake: () => void;
  onSignIn: (token: string, user: AuthUser) => void;
}

export const AdminLoginForm: React.FC<AdminLoginFormProps> = ({
  useMockAuth, externalError, onClearExternalError, onShake, onSignIn,
}) => {
  const appData = useOptionalAppData();
  const [accessKey, setAccessKey] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = accessKey.trim();
    if (!key) {
      setLoginError('Please enter the administrator password.');
      onShake();
      passwordInputRef.current?.focus();
      return;
    }
    setIsSubmitting(true);
    setLoginError(null);
    if (externalError) onClearExternalError();
    try {
      if (useMockAuth) {
        const email = 'ashreya0502@gmail.com';
        onSignIn('mock_admin_token', { email, name: resolveDisplayName('Authorized Administrator', email), isAdmin: true });
        return;
      }
      let res: any = null;
      try {
        res = await sendApiRequest<LoginPayload>('auth.loginWithDashboard', { key });
      } catch (err: unknown) {
        const c = (err as any)?.code || '';
        if (c === 'UNSUPPORTED_OPERATION' || c === 'NOT_FOUND' || /unknown|unsupported/i.test((err as Error)?.message || '')) {
          res = await sendApiRequest<LoginPayload>('auth.login', { key });
        } else throw err;
      }
      if (res?.ok && res.data) {
        if (res.data.app && appData?.bootstrapApp) appData.bootstrapApp(res.data.app);
        else if (res.data.dashboard && appData?.bootstrapDashboard) appData.bootstrapDashboard(res.data.dashboard);
        onSignIn(res.data.token || res.data.sessionToken || '', { ...res.data.user, name: resolveDisplayName(res.data.user.name, res.data.user.email) });
      } else {
        setLoginError(res?.error?.message || 'Invalid administrator access key');
        onShake();
      }
    } catch (err: unknown) {
      setLoginError((err as Error)?.message || 'Authentication request failed');
      onShake();
    } finally {
      setIsSubmitting(false);
    }
  };

  const visibleError = loginError || externalError;
  return (
    <form noValidate onSubmit={handleLogin} className={authStyles.cardForm}>
      <PasswordField
        ref={passwordInputRef}
        value={accessKey}
        onChange={(v) => { setAccessKey(v); if (loginError) setLoginError(null); if (externalError) onClearExternalError(); }}
        disabled={isSubmitting}
        invalid={Boolean(visibleError)}
        describedBy={visibleError ? 'admin-login-error' : undefined}
      />
      {visibleError && <div id="admin-login-error" role="alert" className={authStyles.errorBox}>{visibleError}</div>}
      <Button
        type="submit"
        variant="primary"
        className={`${authStyles.submitBtn} ${isSubmitting ? authStyles.submitBtnLoading : ''}`.trim()}
        disabled={isSubmitting}
        isLoading={isSubmitting}
        data-loading={isSubmitting ? 'true' : undefined}
      >
        Sign In as Administrator
      </Button>
    </form>
  );
};
