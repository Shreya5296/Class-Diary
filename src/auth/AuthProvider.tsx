import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { AuthState, AuthUser, AuthContextValue } from './authState';
import { getStoredToken, storeUserJson } from './identityToken';
import { handleSuccessfulSignIn, parseJwtPayload } from './signIn';
import { handleSignOut } from './signOut';
import { saveDisplayName } from './userProfileStorage';
import { onAuthFailure } from '../api/authFailure';

export const INVALID_STORED_KEY_MESSAGE = 'Your access key is no longer valid. Please sign in again.';
export const SESSION_EXPIRED_MESSAGE = 'Session expired, please sign in again.';
export const AuthContext = createContext<AuthContextValue | null>(null);

export function isTokenExpired(token: string, nowSec = Math.floor(Date.now() / 1000)): boolean {
  const payload = parseJwtPayload(token);
  if (!payload || typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    return false;
  }
  return payload.exp < nowSec;
}

function buildInitialAuthState(): AuthState {
  const existingToken = getStoredToken();
  if (!existingToken) {
    return { status: 'unauthenticated', user: null, token: null, errorMessage: null };
  }
  if (isTokenExpired(existingToken)) {
    handleSignOut();
    return { status: 'unauthenticated', user: null, token: null, errorMessage: SESSION_EXPIRED_MESSAGE };
  }
  try {
    const user = handleSuccessfulSignIn(existingToken);
    return { status: 'authenticated', user, token: existingToken, errorMessage: null };
  } catch {
    handleSignOut();
    return { status: 'unauthenticated', user: null, token: null, errorMessage: null };
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AuthState>(buildInitialAuthState);

  useEffect(() => {
    return onAuthFailure(() => {
      handleSignOut();
      setState((prev) =>
        prev.status === 'unauthenticated' && prev.errorMessage === INVALID_STORED_KEY_MESSAGE
          ? prev
          : { status: 'unauthenticated', user: null, token: null, errorMessage: INVALID_STORED_KEY_MESSAGE }
      );
    });
  }, []);

  const signInWithToken = (token: string, user: AuthUser, options?: { persist?: boolean }) => {
    const persist = options?.persist !== false;
    handleSuccessfulSignIn(token, persist);
    storeUserJson(JSON.stringify(user), persist);
    setState({
      status: 'authenticated',
      user,
      token,
      errorMessage: null,
    });
  };

  const signOut = () => {
    handleSignOut();
    setState({
      status: 'unauthenticated',
      user: null,
      token: null,
      errorMessage: null,
    });
  };

  const setError = (msg: string) => {
    setState((prev) => ({ ...prev, errorMessage: msg }));
  };

  const updateDisplayName = (newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    saveDisplayName(trimmed);
    setState((prev) => {
      if (!prev.user) return prev;
      return {
        ...prev,
        user: {
          ...prev.user,
          name: trimmed,
        },
      };
    });
  };

  const contextValue = useMemo<AuthContextValue>(
    () => ({
      ...state,
      signInWithToken,
      signOut,
      setError,
      updateDisplayName,
    }),
    [state]
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
