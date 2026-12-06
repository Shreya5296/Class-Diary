import React, { useState } from 'react';
import { useAuth } from './AuthProvider';
import { getRuntimeConfig } from '../config/runtimeConfig';
import { sendApiRequest } from '../api/apiClient';
import { AuthUser } from './authState';
import { resolveDisplayName } from './userProfileStorage';
import { useOptionalAppData } from '../context/AppDataContext';
import { DashboardCombinedData } from '../api/combinedApi';
import { Button } from '../components/buttons/Button';
import authStyles from './requireAdmin.module.css';
import { LoginDoodles } from './LoginDoodles';
import { PasswordField } from './PasswordField';
import { useLoginAvoidRects } from './useLoginAvoidRects';
import { srOnlyStyle, errorStyle } from './requireAdminStyles';

type LoginPayload = { token?: string; sessionToken?: string; user: AuthUser; dashboard?: DashboardCombinedData };

export const RequireAdmin: React.FC<{ children: React.ReactNode; doodleRandom?: () => number }> = ({ children, doodleRandom }) => {
  const { status, user, signInWithToken } = useAuth();
  const appData = useOptionalAppData();
  const config = getRuntimeConfig();
  const [accessKey, setAccessKey] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [errorShakeKey, setErrorShakeKey] = useState(0);
  const isLoginVisible = status !== 'loading' && (status === 'unauthenticated' || !user);
  const { layerRef, logoRowRef, taglineRef, cardRef, placements, isMeasured } = useLoginAvoidRects(doodleRandom, isLoginVisible);

  if (status === 'loading') {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', fontFamily: 'var(--font-sans)', color: 'var(--color-text-muted)' }}>
        <p>Loading application session…</p>
      </div>
    );
  }

  if (status === 'unauthenticated' || !user) {
    const handleLogin = async (e: React.FormEvent) => {
      e.preventDefault();
      const key = accessKey.trim();
      if (!key) return;
      setIsSubmitting(true);
      setLoginError(null);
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
          if (res.data.dashboard && appData?.bootstrapDashboard) appData.bootstrapDashboard(res.data.dashboard);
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

    const isBtnDisabled = isSubmitting || !accessKey.trim();
    const cardMotionClass =
      errorShakeKey === 0
        ? authStyles.cardEnter
        : errorShakeKey % 2 === 1
          ? authStyles.cardShakeA
          : authStyles.cardShakeB;

    return (
      <div className={authStyles.page}>
        <LoginDoodles layerRef={layerRef} placements={placements} isMeasured={isMeasured} />
        <div className={authStyles.container}>
          <div ref={logoRowRef} className={authStyles.logoRow}>
            <img src="/icons/icon-320.png" alt="Class Diary" className={authStyles.logoImg} />
            <img src="/icons/wordmark-login.png" alt="Class Diary" className={authStyles.wordmarkImg} />
          </div>
          <h1 style={srOnlyStyle}>Class Diary</h1>
          <p ref={taglineRef} className={authStyles.tagline}>Teach more. Track less.</p>

          <div ref={cardRef} className={`${authStyles.card} ${cardMotionClass}`}>
            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', position: 'relative', zIndex: 1 }}>
              <PasswordField
                value={accessKey}
                onChange={setAccessKey}
                disabled={isSubmitting}
              />
              {loginError && (
                <div style={errorStyle}>
                  {loginError}
                </div>
              )}
              <Button
                type="submit"
                variant="primary"
                className={authStyles.submitBtn}
                disabled={isBtnDisabled}
                isLoading={isSubmitting}
                style={{
                  width: '100%', height: '42px', fontSize: 'var(--font-size-sm)', fontWeight: 600,
                  background: isBtnDisabled ? 'linear-gradient(135deg, rgba(37, 99, 235, 0.55) 0%, rgba(29, 78, 216, 0.55) 100%)' : 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                  color: isBtnDisabled ? 'rgba(255, 255, 255, 0.85)' : '#ffffff',
                  border: '1px solid rgba(255, 255, 255, 0.22)',
                  boxShadow: isBtnDisabled ? 'none' : '0 4px 12px rgba(37, 99, 235, 0.35), inset 0 1px 1px rgba(255, 255, 255, 0.3)',
                  cursor: isBtnDisabled ? 'not-allowed' : 'pointer', opacity: isBtnDisabled ? 0.8 : 1, transition: 'all 140ms ease',
                }}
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
