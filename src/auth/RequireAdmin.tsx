import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthProvider';
import { rememberDeepLink, setLoginHash } from './loginRoute';
import { getRuntimeConfig } from '../config/runtimeConfig';
import { sendApiRequest } from '../api/apiClient';
import { AuthUser } from './authState';
import { resolveDisplayName } from './userProfileStorage';
import { useOptionalAppData } from '../context/AppDataContext';
import { DashboardCombinedData } from '../api/combinedApi';
import { Button } from '../components/buttons/Button';
import { AppShell } from '../layout/AppShell';
import { DashboardSkeleton } from '../components/feedback/Skeleton';
import authStyles from './requireAdmin.module.css';
import { LoginDoodles } from './LoginDoodles';
import { LOGIN_BLOCK_SHIFT_CSS } from './loginDoodleSlotGeometry';
import { PasswordField } from './PasswordField';
import { srOnlyStyle } from './requireAdminStyles';

type LoginPayload = { token?: string; sessionToken?: string; user: AuthUser; dashboard?: DashboardCombinedData; app?: DashboardCombinedData };

export const RequireAdmin: React.FC<{ children: React.ReactNode; doodleRandom?: () => number }> = ({ children, doodleRandom }) => {
  const { status, user, errorMessage, signInWithToken, setError } = useAuth();
  const appData = useOptionalAppData();
  const config = getRuntimeConfig();
  const [accessKey, setAccessKey] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [errorShakeKey, setErrorShakeKey] = useState(0);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (status === 'unauthenticated' || (status !== 'loading' && !user)) {
      if (typeof window !== 'undefined') {
        rememberDeepLink(window.location.hash);
      }
      setLoginHash();
    }
  }, [status, user]);

  if (status === 'loading') {
    return (
      <AppShell activeSection="dashboard" onNavigate={() => {}}>
        <DashboardSkeleton />
      </AppShell>
    );
  }

  if (status === 'unauthenticated' || !user) {
    const handleLogin = async (e: React.FormEvent) => {
      e.preventDefault();
      const key = accessKey.trim();
      if (!key) {
        setLoginError('Please enter the administrator password.');
        setErrorShakeKey((k) => k + 1);
        passwordInputRef.current?.focus();
        return;
      }
      setIsSubmitting(true);
      setLoginError(null);
      if (errorMessage) setError('');
      try {
        if (config.useMockData || (!config.appsScriptUrl && config.enableMockAuth)) {
          const email = 'ashreya0502@gmail.com';
          signInWithToken('mock_admin_token', { email, name: resolveDisplayName('Authorized Administrator', email), isAdmin: true });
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
          signInWithToken(res.data.token || res.data.sessionToken || '', { ...res.data.user, name: resolveDisplayName(res.data.user.name, res.data.user.email) });
        } else {
          setLoginError(res?.error?.message || 'Invalid administrator access key');
          setErrorShakeKey((k) => k + 1);
        }
      } catch (err: unknown) {
        setLoginError((err as Error)?.message || 'Authentication request failed');
        setErrorShakeKey((k) => k + 1);
      } finally {
        setIsSubmitting(false);
      }
    };

    const visibleError = loginError || errorMessage;
    const isBtnDisabled = isSubmitting;
    const cardMotionClass =
      errorShakeKey === 0
        ? authStyles.cardEnter
        : errorShakeKey % 2 === 1
          ? authStyles.cardShakeA
          : authStyles.cardShakeB;

    return (
      <div className={authStyles.page}>
        <LoginDoodles random={doodleRandom} />
        <div
          className={authStyles.container}
          style={{ '--block-shift': LOGIN_BLOCK_SHIFT_CSS } as React.CSSProperties}
        >
          <div className={authStyles.logoRow}>
            <img src="/icons/icon-320.png" alt="Class Diary" className={authStyles.logoImg} />
            <img src="/icons/wordmark-login.png" alt="Class Diary" className={authStyles.wordmarkImg} />
          </div>
          <h1 style={srOnlyStyle}>Class Diary</h1>

          <div className={`${authStyles.card} ${cardMotionClass}`}>
            <p className={authStyles.cardTagline}>Teach More. Worry Less.</p>
            <form noValidate onSubmit={handleLogin} className={authStyles.cardForm}>
              <PasswordField ref={passwordInputRef} value={accessKey} onChange={(v) => { setAccessKey(v); if (loginError) setLoginError(null); if (errorMessage) setError(''); }} disabled={isSubmitting} invalid={Boolean(visibleError)} describedBy={visibleError ? 'admin-login-error' : undefined} />
              {visibleError && <div id="admin-login-error" role="alert" className={authStyles.errorBox}>{visibleError}</div>}
              <Button
                type="submit"
                variant="primary"
                className={`${authStyles.submitBtn} ${isSubmitting ? authStyles.submitBtnLoading : ''}`.trim()}
                disabled={isBtnDisabled}
                isLoading={isSubmitting}
                data-loading={isSubmitting ? 'true' : undefined}
              >
                Sign In as Administrator
              </Button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  if (!user.isAdmin) {
    return (
      <div style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
        <h2>Access Denied</h2>
        <p>Your identity ({user.email}) is not on the administrator allowlist.</p>
      </div>
    );
  }

  return <>{children}</>;
};
