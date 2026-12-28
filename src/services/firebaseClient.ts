import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut as firebaseSignOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  collection,
  setDoc,
  getDoc,
  getDocs,
  deleteDoc,
  onSnapshot,
  getDocFromServer,
  query,
  where,
  limit,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  AdWordsCampaign,
  DepotRouteOverride,
  HomeBoroughPreference,
  RouteSubscription,
  TransitAlert,
  UserProfile,
  UserProfileSettingsUpdate,
} from '../types/admin';

// Initialize Firebase
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Connection test
export async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firebase client appears offline. Check connectivity/config.');
    }
  }
}
testConnection();

// Strictly allowlisted administrator emails (all other accounts are normal commuter users)
export const AUTHORIZED_ADMIN_EMAILS = [
  'mxsarmiento@gmail.com',
  'mxsarmiento@live.com',
] as const;

export const BOOTSTRAP_ADMIN_EMAIL = AUTHORIZED_ADMIN_EMAILS[0];

export function isAuthorizedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return (AUTHORIZED_ADMIN_EMAILS as readonly string[]).includes(normalized);
}

export function isUserAdmin(user: FirebaseUser | null, _profile?: UserProfile | null): boolean {
  if (!user) return false;
  return isAuthorizedAdminEmail(user.email);
}

const VALID_BOROUGHS: readonly HomeBoroughPreference[] = ['ALL', 'Queens', 'Brooklyn', 'Manhattan'];

function sanitizeProfileUpdate(updates: UserProfileSettingsUpdate): Partial<UserProfile> {
  const clean: Partial<UserProfile> = {
    updatedAt: new Date().toISOString(),
  };

  if (typeof updates.displayName === 'string') {
    const trimmed = updates.displayName.trim().slice(0, 128);
    if (trimmed.length > 0) {
      clean.displayName = trimmed;
    }
  }

  if (typeof updates.photoURL === 'string') {
    const trimmedUrl = updates.photoURL.trim();
    if (
      trimmedUrl === '' ||
      ((trimmedUrl.startsWith('https://') || trimmedUrl.startsWith('data:image/')) &&
        trimmedUrl.length <= 45000)
    ) {
      clean.photoURL = trimmedUrl;
    }
  }

  if (typeof updates.avatarPresetId === 'string') {
    clean.avatarPresetId = updates.avatarPresetId.trim().slice(0, 48);
  }

  if (updates.homeBorough && VALID_BOROUGHS.includes(updates.homeBorough)) {
    clean.homeBorough = updates.homeBorough;
  }

  if (typeof updates.homeDepotId === 'string') {
    clean.homeDepotId = updates.homeDepotId.trim().slice(0, 64);
  }

  if (Array.isArray(updates.favoriteRouteIds)) {
    clean.favoriteRouteIds = Array.from(
      new Set(
        updates.favoriteRouteIds
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .map((id) => id.trim().slice(0, 64))
      )
    ).slice(0, 12);
  }

  if (
    typeof updates.defaultAlertMinutes === 'number' &&
    Number.isFinite(updates.defaultAlertMinutes)
  ) {
    clean.defaultAlertMinutes = Math.min(60, Math.max(1, Math.round(updates.defaultAlertMinutes)));
  }

  if (typeof updates.alertSoundEnabled === 'boolean') {
    clean.alertSoundEnabled = updates.alertSoundEnabled;
  }

  return clean;
}

// ==================== AUTH HELPERS ====================

export async function loginWithGoogle(): Promise<FirebaseUser | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const user = result.user;
    await syncUserProfile(user);
    return user;
  } catch (error) {
    console.error('Error signing in with Google:', error);
    throw error;
  }
}

export async function loginWithEmail(email: string, password: string): Promise<FirebaseUser> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  await syncUserProfile(result.user);
  return result.user;
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<FirebaseUser> {
  const cleanName = displayName.trim().slice(0, 128) || email.split('@')[0] || 'Commuter';
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(result.user, { displayName: cleanName });
  await syncUserProfile(result.user, cleanName);
  return result.user;
}

export async function logOut(): Promise<void> {
  await firebaseSignOut(auth);
}

export async function syncUserProfile(
  user: FirebaseUser,
  customDisplayName?: string
): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const resolvedRole: 'admin' | 'user' = isAuthorizedAdminEmail(user.email) ? 'admin' : 'user';

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      const mergedProfile: UserProfile = {
        uid: user.uid,
        email: data.email || user.email || '',
        displayName:
          customDisplayName || data.displayName || user.displayName || user.email?.split('@')[0] || 'Commuter',
        // Preserve user's customized avatar/preset instead of overwriting with provider photo
        photoURL:
          data.photoURL !== undefined
            ? data.photoURL
            : user.photoURL || '',
        avatarPresetId: data.avatarPresetId ?? '',
        homeBorough: data.homeBorough ?? 'ALL',
        homeDepotId: data.homeDepotId ?? '',
        favoriteRouteIds: Array.isArray(data.favoriteRouteIds) ? data.favoriteRouteIds.slice(0, 12) : [],
        defaultAlertMinutes:
          typeof data.defaultAlertMinutes === 'number' ? data.defaultAlertMinutes : 5,
        alertSoundEnabled:
          typeof data.alertSoundEnabled === 'boolean' ? data.alertSoundEnabled : true,
        role: resolvedRole,
        isBlocked: Boolean(data.isBlocked),
        createdAt: data.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // Only write if name changed or authorized admin role needs synchronization
      const needsUpdate =
        Boolean(customDisplayName && customDisplayName !== data.displayName) ||
        (resolvedRole === 'admin' && data.role !== 'admin');

      if (needsUpdate) {
        const patch: Partial<UserProfile> = {
          displayName: mergedProfile.displayName,
          updatedAt: mergedProfile.updatedAt,
        };
        if (resolvedRole === 'admin' && data.role !== 'admin') {
          patch.role = 'admin';
        }
        await setDoc(userRef, patch, { merge: true });
      }
      return mergedProfile;
    } else {
      const now = new Date().toISOString();
      const newProfile: UserProfile = {
        uid: user.uid,
        email: user.email || '',
        displayName: (
          customDisplayName ||
          user.displayName ||
          user.email?.split('@')[0] ||
          'Transit Rider'
        ).slice(0, 128),
        photoURL: user.photoURL || '',
        avatarPresetId: '',
        homeBorough: 'ALL',
        homeDepotId: '',
        favoriteRouteIds: [],
        defaultAlertMinutes: 5,
        alertSoundEnabled: true,
        role: resolvedRole,
        isBlocked: false,
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(userRef, newProfile);
      return newProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function updateUserProfileSettings(
  uid: string,
  updates: UserProfileSettingsUpdate
): Promise<Partial<UserProfile>> {
  const sanitized = sanitizeProfileUpdate(updates);
  const userRef = doc(db, 'users', uid);

  try {
    await setDoc(userRef, sanitized, { merge: true });

    // Also mirror displayName and compact https photoURL onto Firebase Auth profile
    if (auth.currentUser && auth.currentUser.uid === uid) {
      const authPatch: { displayName?: string; photoURL?: string | null } = {};
      if (sanitized.displayName) {
        authPatch.displayName = sanitized.displayName;
      }
      if (typeof sanitized.photoURL === 'string') {
        if (sanitized.photoURL === '' || sanitized.photoURL.startsWith('https://')) {
          authPatch.photoURL = sanitized.photoURL || null;
        }
      }
      if (Object.keys(authPatch).length > 0) {
        try {
          await updateProfile(auth.currentUser, authPatch);
        } catch {
          // Non-fatal: Firestore profile remains the source of truth
        }
      }
    }

    return sanitized;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

// ==================== DEPOT ROUTE OVERRIDES ====================

export function subscribeDepotRouteOverrides(
  callback: (overrides: Record<string, string>) => void
): () => void {
  const colRef = query(collection(db, 'depot_routes'), limit(200));
  return onSnapshot(
    colRef,
    (snapshot) => {
      const map: Record<string, string> = {};
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as DepotRouteOverride;
        if (data.routeId && data.depotId) {
          map[data.routeId] = data.depotId;
        }
      });
      callback(map);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'depot_routes');
    }
  );
}

export async function setDepotRouteOverride(
  routeId: string,
  depotId: string,
  assignedByEmail: string
): Promise<void> {
  const ref = doc(db, 'depot_routes', routeId);
  try {
    await setDoc(ref, {
      routeId: routeId.trim().slice(0, 64),
      depotId: depotId.trim().slice(0, 64),
      assignedBy: assignedByEmail.trim().slice(0, 128),
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `depot_routes/${routeId}`);
  }
}

// ==================== USER MODERATION (ADMIN ONLY) ====================

export function subscribeUsersList(callback: (users: UserProfile[]) => void): () => void {
  const colRef = query(collection(db, 'users'), limit(200));
  return onSnapshot(
    colRef,
    (snapshot) => {
      const list: UserProfile[] = [];
      snapshot.forEach((d) => {
        const profile = d.data() as UserProfile;
        list.push({
          ...profile,
          role: isAuthorizedAdminEmail(profile.email) ? 'admin' : 'user',
        });
      });
      callback(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
  );
}

export async function toggleUserBlockStatus(uid: string, isBlocked: boolean): Promise<void> {
  const ref = doc(db, 'users', uid);
  try {
    await setDoc(
      ref,
      {
        isBlocked,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function createManualCommuterUser(params: {
  email: string;
  displayName: string;
  role?: 'admin' | 'user';
}): Promise<void> {
  const mockUid = 'user_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6);
  const ref = doc(db, 'users', mockUid);
  const normalizedEmail = params.email.trim().toLowerCase().slice(0, 256);
  const now = new Date().toISOString();
  try {
    await setDoc(ref, {
      uid: mockUid,
      email: normalizedEmail,
      displayName: (params.displayName.trim() || normalizedEmail.split('@')[0] || 'Commuter').slice(
        0,
        128
      ),
      photoURL: '',
      avatarPresetId: '',
      homeBorough: 'ALL',
      homeDepotId: '',
      favoriteRouteIds: [],
      defaultAlertMinutes: 5,
      alertSoundEnabled: true,
      role: isAuthorizedAdminEmail(normalizedEmail) ? 'admin' : 'user',
      isBlocked: false,
      createdAt: now,
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${mockUid}`);
  }
}

// ==================== ADWORDS CAMPAIGNS ====================

export function subscribeAdWordsCampaigns(
  callback: (campaigns: AdWordsCampaign[]) => void
): () => void {
  const colRef = query(collection(db, 'adwords_campaigns'), limit(100));
  return onSnapshot(
    colRef,
    (snapshot) => {
      const list: AdWordsCampaign[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as AdWordsCampaign);
      });
      callback(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'adwords_campaigns');
    }
  );
}

export async function saveAdWordsCampaign(campaign: AdWordsCampaign): Promise<void> {
  const ref = doc(db, 'adwords_campaigns', campaign.id);
  try {
    await setDoc(ref, campaign);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `adwords_campaigns/${campaign.id}`);
  }
}

export async function deleteAdWordsCampaign(campaignId: string): Promise<void> {
  const ref = doc(db, 'adwords_campaigns', campaignId);
  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `adwords_campaigns/${campaignId}`);
  }
}

export async function recordCampaignClick(campaignId: string, currentClicks: number): Promise<void> {
  const ref = doc(db, 'adwords_campaigns', campaignId);
  try {
    await setDoc(ref, { clicks: currentClicks + 1 }, { merge: true });
  } catch {
    // Non-critical telemetry
  }
}

// ==================== TRANSIT ALERTS ====================

export function subscribeTransitAlerts(callback: (alerts: TransitAlert[]) => void): () => void {
  const colRef = query(collection(db, 'transit_alerts'), limit(50));
  return onSnapshot(
    colRef,
    (snapshot) => {
      const list: TransitAlert[] = [];
      snapshot.forEach((d) => {
        const item = d.data() as TransitAlert;
        if (item.isActive) {
          list.push(item);
        }
      });
      callback(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'transit_alerts');
    }
  );
}

export async function saveTransitAlert(alert: TransitAlert): Promise<void> {
  const ref = doc(db, 'transit_alerts', alert.id);
  try {
    await setDoc(ref, alert);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `transit_alerts/${alert.id}`);
  }
}

export async function deleteTransitAlert(alertId: string): Promise<void> {
  const ref = doc(db, 'transit_alerts', alertId);
  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `transit_alerts/${alertId}`);
  }
}

// ==================== COMMUTER ROUTE SUBSCRIPTIONS ====================

export function subscribeUserSubscriptions(
  userId: string,
  callback: (subs: RouteSubscription[]) => void
): () => void {
  const colRef = collection(db, 'subscriptions');
  const q = query(colRef, where('userId', '==', userId), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: RouteSubscription[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as RouteSubscription);
      });
      callback(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'subscriptions');
    }
  );
}

export async function saveRouteSubscription(sub: RouteSubscription): Promise<void> {
  const ref = doc(db, 'subscriptions', sub.id);
  try {
    await setDoc(ref, sub);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `subscriptions/${sub.id}`);
  }
}

export async function deleteRouteSubscription(subId: string): Promise<void> {
  const ref = doc(db, 'subscriptions', subId);
  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `subscriptions/${subId}`);
  }
}

// Explicit admin-only helper (no longer invoked automatically on login/mount so deleted demo alerts never reappear)
export async function seedInitialAdminDataIfNeeded() {
  if (!isAuthorizedAdminEmail(auth.currentUser?.email)) return;
  try {
    const adwordsSnap = await getDocs(query(collection(db, 'adwords_campaigns'), limit(1)));
    if (adwordsSnap.empty) {
      const initialCampaign: AdWordsCampaign = {
        id: 'ad-grand-ave-transitpass',
        sponsorName: 'TransitPass Pro NYC',
        headline: 'Unlimited Express & Local Bus Swipes with 15% Commuter Cash Back',
        targetDepotId: 'depot-grand-ave',
        targetRouteId: 'ALL',
        clickUrl: 'https://mta.info',
        status: 'active',
        impressions: 1420,
        clicks: 86,
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'adwords_campaigns', initialCampaign.id), initialCampaign);
    }
  } catch (err) {
    console.warn('Admin data seeding skipped:', err);
  }
}
