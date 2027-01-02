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
  onSignIn: (token: string, user: AuthUser) => void;
}

type StudentLoginPayload = {
  token?: string;
  sessionToken?: string;
  user: AuthUser;
};

export const StudentLoginForm: React.FC<StudentLoginFormProps> = ({
  useMockAuth, externalError, onClearExternalError, onShake, onSignIn,
}) => {
  const [studentId, setStudentId] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const idInputRef = useRef<HTMLInputElement | null>(null);
  const pwInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isSubmitting && shouldAutoFocusField()) {
      idInputRef.current?.focus();
    }
  }, []);

  const visibleError = loginError || externalError;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = studentId.trim().toUpperCase();
    if (!cleanId) {
      setLoginError('Please enter your Student ID (e.g. STU_001).');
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
        onSignIn(`mock_student_token_${cleanId}`, {
          email: '',
          studentId: cleanId,
          name: cleanId,
          role: 'student',
          isAdmin: false,
        });
        return;
      }
      const res = await sendApiRequest<StudentLoginPayload>('auth.studentLogin', {
        studentId: cleanId,
        password,
      });
      if (res?.ok && res.data) {
        const tok = res.data.token || res.data.sessionToken || '';
        onSignIn(tok, {
          email: '',
          studentId: res.data.user?.studentId || cleanId,
          name: res.data.user?.name || cleanId,
          role: 'student',
          isAdmin: false,
        });
      } else {
        setLoginError(res?.error?.message || 'Invalid Student ID or password');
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
          value={studentId}
          onChange={(e) => {
            setStudentId(e.target.value);
            if (loginError) setLoginError(null);
            if (externalError) onClearExternalError();
          }}
          placeholder="Student ID (e.g. STU_001)"
          aria-label="Student ID"
          autoComplete="username"
          disabled={isSubmitting}
          className={`${stuStyles.studentIdInput} ${visibleError ? stuStyles.studentIdInputInvalid : ''}`.trim()}
        />
      </div>
      <PasswordField
        ref={pwInputRef}
        value={password}
        onChange={(v) => {
          setPassword(v);
          if (loginError) setLoginError(null);
          if (externalError) onClearExternalError();
        }}
        disabled={isSubmitting}
        invalid={Boolean(visibleError)}
        describedBy={visibleError ? 'student-login-error' : undefined}
        placeholder="Enter student password"
        focusOnMount={false}
        showLabel="Show password"
        hideLabel="Hide password"
      />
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
