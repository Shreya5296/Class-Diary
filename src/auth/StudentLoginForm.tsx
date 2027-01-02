import React, { useEffect, useRef, useState } from 'react';
import { sendApiRequest } from '../api/apiClient';
import { AuthUser } from './authState';
import { Button } from '../components/buttons/Button';
import { PasswordField, shouldAutoFocusField } from './PasswordField';
import authStyles from './requireAdmin.module.css';
import stuStyles from './studentLogin.module.css';

interface StudentLoginFormProps {
  useMockAuth: boolean;
  externalError?: string | null;
  onClearExternalError: () => void;
  onShake: () => void;
  onSignIn: (token: string, user: AuthUser, options?: { persist?: boolean }) => void;
}

type StudentLoginPayload = { token?: string; sessionToken?: string; user: AuthUser };

export const StudentLoginForm: React.FC<StudentLoginFormProps> = ({
  useMockAuth, externalError, onClearExternalError, onShake, onSignIn,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const idInputRef = useRef<HTMLInputElement | null>(null);
  const pwInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isSubmitting && shouldAutoFocusField()) idInputRef.current?.focus();
  }, []);

  const visibleError = loginError || externalError;
  const clearErrors = () => {
    if (loginError) setLoginError(null);
    if (externalError) onClearExternalError();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawIdent = identifier.trim();
    if (!rawIdent) {
      setLoginError('Please enter your Student ID, phone number, or email.');
      onShake();
      idInputRef.current?.focus();
      return;
    }
    if (!password) {
      setLoginError('Please enter your password.');
      onShake();
      pwInputRef.current?.focus();
      return;
    }
    setIsSubmitting(true);
    setLoginError(null);
    if (externalError) onClearExternalError();
    try {
      if (useMockAuth) {
        const cleanId = rawIdent.toUpperCase();
        onSignIn(`mock_student_token_${cleanId}`, {
          email: '', studentId: cleanId, name: cleanId, role: 'student', isAdmin: false,
        }, { persist: rememberMe });
        return;
      }
      const res = await sendApiRequest<StudentLoginPayload>('auth.studentLogin', {
        identifier: rawIdent, studentId: rawIdent, password,
      });
      if (res?.ok && res.data) {
        const tok = res.data.token || res.data.sessionToken || '';
        const sid = res.data.user?.studentId || rawIdent.toUpperCase();
        onSignIn(tok, {
          email: '', studentId: sid, name: res.data.user?.name || sid, role: 'student', isAdmin: false,
        }, { persist: rememberMe });
      } else {
        setLoginError(res?.error?.message || 'Invalid credentials or password');
        onShake();
      }
    } catch (err: unknown) {
      setLoginError((err as Error)?.message || 'Authentication request failed');
      onShake();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit} className={authStyles.cardForm}>
      <div className={stuStyles.studentIdWrap}>
        <input
          ref={idInputRef}
          type="text"
          value={identifier}
          onChange={(e) => { setIdentifier(e.target.value); clearErrors(); }}
          placeholder="Student ID, phone, or email"
          aria-label="Student ID, phone, or email"
          autoComplete="username"
          disabled={isSubmitting}
          className={`${stuStyles.studentIdInput} ${visibleError ? stuStyles.studentIdInputInvalid : ''}`.trim()}
        />
      </div>
      <PasswordField
        ref={pwInputRef}
        value={password}
        onChange={(v) => { setPassword(v); clearErrors(); }}
        disabled={isSubmitting}
        invalid={Boolean(visibleError)}
        describedBy={visibleError ? 'student-login-error' : undefined}
        placeholder="Enter student password"
        focusOnMount={false}
        showLabel="Show password"
        hideLabel="Hide password"
      />
      <label className={stuStyles.rememberRow}>
        <input
          type="checkbox"
          className={stuStyles.rememberCheck}
          checked={rememberMe}
          onChange={(e) => setRememberMe(e.target.checked)}
          disabled={isSubmitting}
        />
        <span>Keep me signed in on this device</span>
      </label>
      {visibleError && (
        <div id="student-login-error" role="alert" className={authStyles.errorBox}>
          {visibleError}
        </div>
      )}
      <Button
        type="submit"
        variant="primary"
        className={`${authStyles.submitBtn} ${isSubmitting ? authStyles.submitBtnLoading : ''}`.trim()}
        disabled={isSubmitting}
        isLoading={isSubmitting}
        data-loading={isSubmitting ? 'true' : undefined}
      >
        Sign In as Student
      </Button>
    </form>
  );
};
