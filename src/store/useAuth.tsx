import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { loadWorkspaceFromCloud, saveWorkspaceToCloud, syncUserProfile } from '../lib/cloudSync';
import { useAppStore } from './useAppStore';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: (silent?: boolean) => Promise<void>;
  pushToCloud: () => Promise<void>;
  pullFromCloud: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { state, importFullState, notify } = useAppStore();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setIsSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await syncUserProfile(cred.user);
      return cred.user;
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        notify('Login dibatalkan.', 'info');
      } else {
        notify('Gagal masuk dengan Google. Silakan coba lagi.', 'error');
      }
      return null;
    } finally {
      setIsSigningIn(false);
    }
  }, [notify]);

  const signOutUser = useCallback(async (silent = false) => {
    try {
      await signOut(auth);
      setLastSyncedAt(null);
      if (!silent) {
        notify('Anda telah keluar. Data lokal tetap tersedia di browser.', 'info');
      }
    } catch {
      if (!silent) {
        notify('Gagal keluar dari akun.', 'error');
      }
    }
  }, [notify]);

  const pushToCloud = useCallback(async () => {
    if (!user) {
      notify('Silakan masuk terlebih dahulu untuk menyimpan ke cloud.', 'warning');
      return;
    }
    setIsSyncing(true);
    try {
      await saveWorkspaceToCloud(user.uid, state);
      const stamp = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      setLastSyncedAt(stamp);
      notify('Data bisnis berhasil dicadangkan ke cloud.');
    } catch {
      notify('Gagal menyimpan data ke cloud. Periksa koneksi Anda.', 'error');
    } finally {
      setIsSyncing(false);
    }
  }, [user, state, notify]);

  const pullFromCloud = useCallback(async () => {
    if (!user) {
      notify('Silakan masuk terlebih dahulu untuk memuat dari cloud.', 'warning');
      return;
    }
    setIsSyncing(true);
    try {
      const cloudState = await loadWorkspaceFromCloud(user.uid, state.settings.logoDataUrl);
      if (!cloudState) {
        notify('Belum ada backup data di cloud untuk akun ini.', 'info');
        return;
      }
      importFullState({
        ...cloudState,
        scenarios: cloudState.scenarios.length === 3 ? cloudState.scenarios : state.scenarios,
      });
      const stamp = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      setLastSyncedAt(stamp);
    } catch {
      notify('Gagal memuat data dari cloud.', 'error');
    } finally {
      setIsSyncing(false);
    }
  }, [user, state.settings.logoDataUrl, state.scenarios, importFullState, notify]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isSigningIn,
        isSyncing,
        lastSyncedAt,
        signInWithGoogle,
        signOutUser,
        pushToCloud,
        pullFromCloud,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider');
  }
  return ctx;
}
