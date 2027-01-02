import React, { useEffect, useState } from 'react';
import { useAuth } from './AuthProvider';
import { rememberDeepLink, setLoginHash } from './loginRoute';
import { getRuntimeConfig } from '../config/runtimeConfig';
import { AppShell } from '../layout/AppShell';
import { DashboardSkeleton } from '../components/feedback/Skeleton';
import authStyles from './requireAdmin.module.css';
import stuStyles from './studentLogin.module.css';
import { LoginDoodles } from './LoginDoodles';
import { LOGIN_BLOCK_SHIFT_CSS } from './loginDoodleSlotGeometry';
import { AdminLoginForm } from './AdminLoginForm';
import { StudentLoginForm } from './StudentLoginForm';
import { srOnlyStyle } from './requireAdminStyles';
import { usePageTitle } from '../hooks/usePageTitle';

const SignInTitle: React.FC<{ mode: 'admin' | 'student' }> = ({ mode }) => {
  usePageTitle(mode === 'student' ? 'Student Login' : '');
  return null;
};

export const RequireAdmin: React.FC<{ children: React.ReactNode; studentView?: React.ReactNode; doodleRandom?: () => number }> = ({
  children, studentView, doodleRandom,
}) => {
  const { status, user, errorMessage, signInWithToken, setError } = useAuth();
  const config = getRuntimeConfig();
  const useMockAuth = Boolean(config.useMockData || (!config.appsScriptUrl && config.enableMockAuth));
  const [loginMode, setLoginMode] = useState<'admin' | 'student'>('student');
  const [errorShakeKey, setErrorShakeKey] = useState(0);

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
    const cardMotionClass =
      errorShakeKey === 0
        ? authStyles.cardEnter
        : errorShakeKey % 2 === 1
          ? authStyles.cardShakeA
          : authStyles.cardShakeB;

    return (
      <div className={authStyles.page}>
        <SignInTitle mode={loginMode} />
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
            <div className={stuStyles.modeToggle} role="tablist" aria-label="Sign in mode">
              <button
                type="button"
                role="tab"
                aria-selected={loginMode === 'admin'}
                className={`${stuStyles.modeBtn} ${loginMode === 'admin' ? stuStyles.modeBtnActive : ''}`.trim()}
                onClick={() => { setLoginMode('admin'); if (errorMessage) setError(''); }}
              >
                Teacher
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={loginMode === 'student'}
                className={`${stuStyles.modeBtn} ${loginMode === 'student' ? stuStyles.modeBtnActive : ''}`.trim()}
                onClick={() => { setLoginMode('student'); if (errorMessage) setError(''); }}
              >
                Student
              </button>
            </div>
            {loginMode === 'student' ? (
              <StudentLoginForm
                useMockAuth={useMockAuth}
                externalError={errorMessage}
                onClearExternalError={() => setError('')}
                onShake={() => setErrorShakeKey((k) => k + 1)}
                onSignIn={signInWithToken}
              />
            ) : (
              <AdminLoginForm
                useMockAuth={useMockAuth}
                externalError={errorMessage}
                onClearExternalError={() => setError('')}
                onShake={() => setErrorShakeKey((k) => k + 1)}
                onSignIn={signInWithToken}
              />
            )}
          </div>
        </div>
      </div>
    );
  }

  if (user.role === 'student' && !user.isAdmin && studentView) {
    return <>{studentView}</>;
  }

  if (!user.isAdmin) {
    return (
      <div style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
        <h2>Access Denied</h2>
        <p>Your identity ({user.email}) is not on the teacher allowlist.</p>
      </div>
    );
  }

  return <>{children}</>;
};
