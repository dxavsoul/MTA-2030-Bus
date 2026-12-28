import React, { createContext, useContext, useEffect, useState } from 'react';
import { User as FirebaseUser, onAuthStateChanged } from 'firebase/auth';
import {
  LogIn,
  UserPlus,
  LogOut,
  AlertTriangle,
  X,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Bus,
} from 'lucide-react';
import {
  auth,
  isAuthorizedAdminEmail,
  isUserAdmin,
  loginWithGoogle,
  loginWithEmail,
  registerWithEmail,
  logOut,
  syncUserProfile,
  updateUserProfileSettings,
} from '../services/firebaseClient';
import { HomeBoroughPreference, UserProfile, UserProfileSettingsUpdate } from '../types/admin';

export type AuthModalMode = 'login' | 'register';

interface LocalRegisteredAccount {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  avatarPresetId?: string;
  homeBorough?: HomeBoroughPreference;
  homeDepotId?: string;
  favoriteRouteIds?: string[];
  defaultAlertMinutes?: number;
  alertSoundEnabled?: boolean;
  passwordHash: string;
  createdAt: string;
}

const LOCAL_ACCOUNTS_STORAGE_KEY = 'metroglass_registered_accounts_v1';
const LOCAL_ACTIVE_SESSION_KEY = 'metroglass_active_session_v1';

function getLocalAccounts(): LocalRegisteredAccount[] {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalAccounts(accounts: LocalRegisteredAccount[]) {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage quota errors
  }
}

function buildSyntheticFirebaseUser(acct: {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
}): FirebaseUser {
  return {
    uid: acct.uid,
    email: acct.email,
    displayName: acct.displayName,
    photoURL: acct.photoURL || null,
    emailVerified: true,
    isAnonymous: false,
    metadata: {},
    providerData: [
      {
        providerId: 'password',
        uid: acct.email,
        displayName: acct.displayName,
        email: acct.email,
        phoneNumber: null,
        photoURL: acct.photoURL || null,
      },
    ],
    refreshToken: '',
    tenantId: null,
    delete: async () => {},
    getIdToken: async () => 'local-token',
    getIdTokenResult: async () => ({} as any),
    reload: async () => {},
    toJSON: () => ({ uid: acct.uid, email: acct.email, displayName: acct.displayName }),
    phoneNumber: null,
    providerId: 'firebase',
  } as unknown as FirebaseUser;
}

function buildLocalUserProfile(acct: Partial<LocalRegisteredAccount> & { uid: string; email: string; displayName: string }): UserProfile {
  return {
    uid: acct.uid,
    email: acct.email,
    displayName: acct.displayName,
    photoURL: acct.photoURL || '',
    avatarPresetId: acct.avatarPresetId || '',
    homeBorough: acct.homeBorough || 'ALL',
    homeDepotId: acct.homeDepotId || '',
    favoriteRouteIds: Array.isArray(acct.favoriteRouteIds) ? acct.favoriteRouteIds.slice(0, 12) : [],
    defaultAlertMinutes:
      typeof acct.defaultAlertMinutes === 'number' ? acct.defaultAlertMinutes : 5,
    alertSoundEnabled:
      typeof acct.alertSoundEnabled === 'boolean' ? acct.alertSoundEnabled : true,
    role: isAuthorizedAdminEmail(acct.email) ? 'admin' : 'user',
    isBlocked: false,
    createdAt: acct.createdAt || new Date().toISOString(),
  };
}

function formatFirebaseAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password') || msg.includes('auth/user-not-found')) {
    return 'Invalid email or password. Please check your credentials or register a new account.';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Please switch to Log In.';
  }
  if (msg.includes('auth/weak-password')) {
    return 'Password must be at least 6 characters long.';
  }
  if (msg.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in popup was closed before completing.';
  }
  return msg.replace(/^Firebase:\s*/i, '');
}

interface AuthContextType {
  currentUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  isBlocked: boolean;
  loading: boolean;
  signIn: (mode?: AuthModalMode) => void;
  openAuthModal: (mode: AuthModalMode) => void;
  signOut: () => void;
  updateProfileSettings: (updates: UserProfileSettingsUpdate) => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  currentUser: null,
  userProfile: null,
  isAdmin: false,
  isBlocked: false,
  loading: true,
  signIn: () => {},
  openAuthModal: () => {},
  signOut: () => {},
  updateProfileSettings: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // Auth Modal State (Login & Register)
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('login');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [displayName, setDisplayName] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);
  const [isSubmittingAuth, setIsSubmittingAuth] = useState<boolean>(false);

  // Sign-Out Confirmation Alert Modal State
  const [isSignOutAlertOpen, setIsSignOutAlertOpen] = useState<boolean>(false);
  const [isSigningOut, setIsSigningOut] = useState<boolean>(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setCurrentUser(user);
        try {
          const profile = await syncUserProfile(user);
          setUserProfile(profile);
        } catch {
          setUserProfile({
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || user.email?.split('@')[0] || 'Commuter',
            photoURL: user.photoURL || '',
            avatarPresetId: '',
            homeBorough: 'ALL',
            homeDepotId: '',
            favoriteRouteIds: [],
            defaultAlertMinutes: 5,
            alertSoundEnabled: true,
            role: isAuthorizedAdminEmail(user.email) ? 'admin' : 'user',
            isBlocked: false,
            createdAt: new Date().toISOString(),
          });
        }
        setLoading(false);
        return;
      }

      // Check if there is a persisted local commuter session
      try {
        const savedSessionRaw = localStorage.getItem(LOCAL_ACTIVE_SESSION_KEY);
        if (savedSessionRaw) {
          const savedSession = JSON.parse(savedSessionRaw) as LocalRegisteredAccount;
          const syntheticUser = buildSyntheticFirebaseUser(savedSession);
          setCurrentUser(syntheticUser);
          setUserProfile(buildLocalUserProfile(savedSession));
          setLoading(false);
          return;
        }
      } catch {
        // Ignore storage read issues
      }

      setCurrentUser(null);
      setUserProfile(null);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const resetAuthForm = (mode: AuthModalMode) => {
    setAuthModalMode(mode);
    setAuthError(null);
    setAuthSuccess(null);
    setPassword('');
    setConfirmPassword('');
  };

  const openAuthModal = (mode: AuthModalMode = 'login') => {
    resetAuthForm(mode);
    setIsAuthModalOpen(true);
  };

  const handleOpenSignIn = (mode?: AuthModalMode) => {
    const validMode: AuthModalMode = mode === 'register' ? 'register' : 'login';
    openAuthModal(validMode);
  };

  const handleGoogleAuth = async () => {
    setAuthError(null);
    setIsSubmittingAuth(true);
    try {
      const user = await loginWithGoogle();
      if (user) {
        try {
          localStorage.removeItem(LOCAL_ACTIVE_SESSION_KEY);
        } catch {
          // ignore
        }
        const profile = await syncUserProfile(user);
        setUserProfile(profile);
        setIsAuthModalOpen(false);
      }
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSuccess(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setAuthError('Please enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }

    if (authModalMode === 'register') {
      if (!displayName.trim()) {
        setAuthError('Please enter your full name or commuter handle.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Passwords do not match. Please verify both password fields.');
        return;
      }
    }

    setIsSubmittingAuth(true);
    try {
      if (authModalMode === 'register') {
        try {
          const user = await registerWithEmail(normalizedEmail, password, displayName.trim());
          const profile = await syncUserProfile(user, displayName.trim());
          setUserProfile(profile);
          setIsAuthModalOpen(false);
          return;
        } catch (firebaseErr: unknown) {
          const errStr = firebaseErr instanceof Error ? firebaseErr.message : String(firebaseErr);
          // Fallback if Email/Password provider is not enabled in Firebase console
          if (
            errStr.includes('auth/operation-not-allowed') ||
            errStr.includes('auth/configuration-not-found')
          ) {
            const accounts = getLocalAccounts();
            if (accounts.some((a) => a.email.toLowerCase() === normalizedEmail)) {
              setAuthError('An account with this email already exists. Please switch to Log In.');
              return;
            }
            const newAcct: LocalRegisteredAccount = {
              uid: `commuter_${Date.now().toString(36)}`,
              email: normalizedEmail,
              displayName: displayName.trim(),
              passwordHash: btoa(unescape(encodeURIComponent(password))),
              createdAt: new Date().toISOString(),
            };
            saveLocalAccounts([...accounts, newAcct]);
            localStorage.setItem(LOCAL_ACTIVE_SESSION_KEY, JSON.stringify(newAcct));
            const syntheticUser = buildSyntheticFirebaseUser(newAcct);
            setCurrentUser(syntheticUser);
            setUserProfile(buildLocalUserProfile(newAcct));
            setIsAuthModalOpen(false);
            return;
          }
          throw firebaseErr;
        }
      } else {
        // LOGIN MODE
        try {
          const user = await loginWithEmail(normalizedEmail, password);
          const profile = await syncUserProfile(user);
          setUserProfile(profile);
          setIsAuthModalOpen(false);
          return;
        } catch (firebaseErr: unknown) {
          // Check local registered accounts as fallback
          const accounts = getLocalAccounts();
          const encodedPass = btoa(unescape(encodeURIComponent(password)));
          const matched = accounts.find(
            (a) => a.email.toLowerCase() === normalizedEmail && a.passwordHash === encodedPass
          );
          if (matched) {
            localStorage.setItem(LOCAL_ACTIVE_SESSION_KEY, JSON.stringify(matched));
            const syntheticUser = buildSyntheticFirebaseUser(matched);
            setCurrentUser(syntheticUser);
            setUserProfile(buildLocalUserProfile(matched));
            setIsAuthModalOpen(false);
            return;
          }
          throw firebaseErr;
        }
      }
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleUpdateProfileSettings = async (updates: UserProfileSettingsUpdate) => {
    if (!currentUser) return;

    const isFirebaseSession = Boolean(auth.currentUser && auth.currentUser.uid === currentUser.uid);

    if (isFirebaseSession) {
      const sanitized = await updateUserProfileSettings(currentUser.uid, updates);
      setUserProfile((prev) =>
        prev
          ? {
              ...prev,
              ...sanitized,
              role: isAuthorizedAdminEmail(prev.email) ? 'admin' : 'user',
            }
          : null
      );
      return;
    }

    // Local commuter fallback session update
    const updatedTimestamp = new Date().toISOString();
    const nextProfile: UserProfile = {
      ...(userProfile ||
        buildLocalUserProfile({
          uid: currentUser.uid,
          email: currentUser.email || '',
          displayName: currentUser.displayName || 'Commuter',
        })),
      ...updates,
      updatedAt: updatedTimestamp,
      role: isAuthorizedAdminEmail(currentUser.email) ? 'admin' : 'user',
    };

    setUserProfile(nextProfile);
    setCurrentUser(
      buildSyntheticFirebaseUser({
        uid: nextProfile.uid,
        email: nextProfile.email,
        displayName: nextProfile.displayName,
        photoURL: nextProfile.photoURL,
      })
    );

    try {
      const accounts = getLocalAccounts();
      const updatedAccounts = accounts.map((acct) =>
        acct.uid === nextProfile.uid
          ? {
              ...acct,
              displayName: nextProfile.displayName,
              photoURL: nextProfile.photoURL,
              avatarPresetId: nextProfile.avatarPresetId,
              homeBorough: nextProfile.homeBorough,
              homeDepotId: nextProfile.homeDepotId,
              favoriteRouteIds: nextProfile.favoriteRouteIds,
              defaultAlertMinutes: nextProfile.defaultAlertMinutes,
              alertSoundEnabled: nextProfile.alertSoundEnabled,
            }
          : acct
      );
      saveLocalAccounts(updatedAccounts);
      const matched = updatedAccounts.find((a) => a.uid === nextProfile.uid);
      if (matched) {
        localStorage.setItem(LOCAL_ACTIVE_SESSION_KEY, JSON.stringify(matched));
      }
    } catch {
      // Ignore storage quota issues
    }
  };

  // Trigger the Sign-Out Confirmation Alert Modal instead of immediately logging out
  const handleRequestSignOut = () => {
    setIsSignOutAlertOpen(true);
  };

  const handleConfirmSignOut = async () => {
    setIsSigningOut(true);
    try {
      try {
        localStorage.removeItem(LOCAL_ACTIVE_SESSION_KEY);
      } catch {
        // ignore
      }
      await logOut();
      setCurrentUser(null);
      setUserProfile(null);
      setIsSignOutAlertOpen(false);
    } catch (err) {
      console.error('Sign out error:', err);
    } finally {
      setIsSigningOut(false);
    }
  };

  const admin = isUserAdmin(currentUser, userProfile);
  const blocked = userProfile?.isBlocked ?? false;

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        userProfile,
        isAdmin: admin,
        isBlocked: blocked,
        loading,
        signIn: handleOpenSignIn,
        openAuthModal,
        signOut: handleRequestSignOut,
        updateProfileSettings: handleUpdateProfileSettings,
      }}
    >
      {children}

      {/* ==================== LOGIN & REGISTER MODAL ==================== */}
      {isAuthModalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
        >
          <div className="w-full max-w-md bg-[#0F172A] border border-slate-800 rounded-xl shadow-2xl overflow-hidden text-slate-100">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-[#0B0F17] border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-sky-500/10 border border-sky-500/25 text-sky-400">
                  <Bus className="w-5 h-5" />
                </div>
                <div>
                  <h2 id="auth-modal-title" className="text-base font-bold text-slate-100">
                    {authModalMode === 'login'
                      ? 'Log In to MTA Bus 2030'
                      : 'Create Commuter Account'}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {authModalMode === 'login'
                      ? 'Access your saved MTA routes, live arrival alerts, and preferences'
                      : 'Register to save custom bus alerts and sync across devices'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAuthModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Close authentication modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Segmented Mode Switcher: Log In vs Register */}
            <div className="px-6 pt-5">
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => resetAuthForm('login')}
                  className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                    authModalMode === 'login'
                      ? 'bg-sky-400 text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Log In</span>
                </button>
                <button
                  type="button"
                  onClick={() => resetAuthForm('register')}
                  className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                    authModalMode === 'register'
                      ? 'bg-sky-400 text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Register</span>
                </button>
              </div>
            </div>

            {/* Auth Form Body */}
            <form onSubmit={handleEmailAuthSubmit} className="p-6 space-y-4">
              {authError && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              {authSuccess && (
                <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{authSuccess}</span>
                </div>
              )}

              {authModalMode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full pl-9 pr-3 py-2 text-xs bg-[#0B0F17] border border-slate-800 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="commuter@nyc.transit.org"
                    className="w-full pl-9 pr-3 py-2 text-xs bg-[#0B0F17] border border-slate-800 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      authModalMode === 'register'
                        ? 'At least 6 characters'
                        : 'Enter your password'
                    }
                    className="w-full pl-9 pr-9 py-2 text-xs bg-[#0B0F17] border border-slate-800 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {authModalMode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full pl-9 pr-3 py-2 text-xs bg-[#0B0F17] border border-slate-800 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmittingAuth}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {authModalMode === 'login' ? (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>{isSubmittingAuth ? 'Signing In...' : 'Log In with Email'}</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>{isSubmittingAuth ? 'Creating Account...' : 'Register Account'}</span>
                  </>
                )}
              </button>

              {/* Divider */}
              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-slate-800" />
                <span className="flex-shrink mx-3 text-[11px] uppercase tracking-wider text-slate-500 font-medium">
                  or continue with
                </span>
                <div className="flex-grow border-t border-slate-800" />
              </div>

              {/* Google OAuth Button */}
              <button
                type="button"
                disabled={isSubmittingAuth}
                onClick={handleGoogleAuth}
                className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 text-xs font-semibold text-slate-100 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#38bdf8"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span>
                  {authModalMode === 'login' ? 'Sign In with Google' : 'Register with Google'}
                </span>
              </button>

              {/* Footer Mode Toggle Prompt */}
              <div className="pt-2 text-center text-xs text-slate-400 border-t border-slate-800/80">
                {authModalMode === 'login' ? (
                  <span>
                    Don&apos;t have an account yet?{' '}
                    <button
                      type="button"
                      onClick={() => resetAuthForm('register')}
                      className="text-sky-400 hover:text-sky-300 font-semibold underline-offset-2 hover:underline cursor-pointer"
                    >
                      Register here
                    </button>
                  </span>
                ) : (
                  <span>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => resetAuthForm('login')}
                      className="text-sky-400 hover:text-sky-300 font-semibold underline-offset-2 hover:underline cursor-pointer"
                    >
                      Log In here
                    </button>
                  </span>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== SIGN OUT CONFIRMATION ALERT MODAL ==================== */}
      {isSignOutAlertOpen && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="signout-alert-title"
          aria-describedby="signout-alert-desc"
        >
          <div className="w-full max-w-md bg-[#0F172A] border border-slate-800 rounded-xl shadow-2xl overflow-hidden text-slate-100">
            <div className="px-6 py-4 bg-[#0B0F17] border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h2 id="signout-alert-title" className="text-base font-bold text-slate-100">
                    Sign Out Confirmation
                  </h2>
                  <p className="text-xs text-slate-400">
                    Confirm ending your active transit session
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSignOutAlertOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Cancel sign out"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p id="signout-alert-desc" className="text-xs leading-relaxed text-slate-300">
                Are you sure you want to sign out of{' '}
                <span className="font-semibold text-slate-100 font-mono">
                  {currentUser?.email || userProfile?.displayName || 'your account'}
                </span>
                ? Your live commuter route alerts and personalized depot settings will be paused
                until you log back in.
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSignOutAlertOpen(false)}
                  disabled={isSigningOut}
                  className="px-4 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSignOut}
                  disabled={isSigningOut}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{isSigningOut ? 'Signing Out...' : 'Yes, Sign Out'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

