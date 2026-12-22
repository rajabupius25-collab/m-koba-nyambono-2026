import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  Announcement,
  AnnouncementCategory,
  CalendarEvent,
  MeetingMinute,
  PublicFeedItem,
} from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';

function createGoogleProvider(options?: {
  forceConsent?: boolean;
  loginHint?: string | null;
}): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.addScope(GMAIL_SEND_SCOPE);
  if (options?.loginHint) {
    provider.setCustomParameters({
      login_hint: options.loginHint,
      prompt: 'consent',
    });
  } else {
    provider.setCustomParameters({
      prompt: options?.forceConsent ? 'select_account consent' : 'select_account',
    });
  }
  return provider;
}

// Kept strictly in memory — never persisted to localStorage or sessionStorage
let cachedGmailAccessToken: string | null = null;
let cachedGmailTokenExpiresAt = 0;
let isGoogleSigningIn = false;

export function getGmailAccessToken(): string | null {
  if (!cachedGmailAccessToken) return null;
  if (cachedGmailTokenExpiresAt > 0 && Date.now() >= cachedGmailTokenExpiresAt) {
    cachedGmailAccessToken = null;
    cachedGmailTokenExpiresAt = 0;
    return null;
  }
  return cachedGmailAccessToken;
}

export function clearGmailAccessToken(): void {
  cachedGmailAccessToken = null;
  cachedGmailTokenExpiresAt = 0;
}

export function isAuthSignInInProgress(): boolean {
  return isGoogleSigningIn;
}

async function verifyGmailScope(accessToken: string): Promise<'ok' | 'scope_missing'> {
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    if (!res.ok) {
      return 'ok';
    }
    const info = (await res.json()) as { scope?: string; expires_in?: string | number };
    const scopes = String(info.scope || '').split(/\s+/);
    const expiresInSec = Number(info.expires_in || 0);
    if (expiresInSec > 120) {
      cachedGmailTokenExpiresAt = Date.now() + (expiresInSec - 60) * 1000;
    } else {
      cachedGmailTokenExpiresAt = Date.now() + 50 * 60 * 1000;
    }
    if (!scopes.includes(GMAIL_SEND_SCOPE)) {
      return 'scope_missing';
    }
    return 'ok';
  } catch {
    cachedGmailTokenExpiresAt = Date.now() + 50 * 60 * 1000;
    return 'ok';
  }
}

export function mapGoogleAuthErrorMessage(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const message = error instanceof Error ? error.message : '';

  if (code === 'auth/popup-blocked') {
    return 'Kivinjari kimezuia dirisha la Google (pop-up). Ruhusu pop-ups kwenye kivinjari chako kisha bonyeza "Washa Gmail" tena.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Umefunga dirisha la Google kabla ya kukamilisha. Bonyeza "Washa Gmail" na ukubali ruhusa ya Gmail.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Dirisha la kuingia Google tayari limefunguliwa. Kamilisha au funga dirisha hilo kisha jaribu tena.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Anwani hii ya tovuti haijaruhusiwa bado kwenye mipangilio ya Firebase Auth (Authorized Domains).';
  }
  if (code === 'auth/network-request-failed') {
    return 'Imeshindikana kufikia Google/Firebase. Hakikisha una intaneti, zima ad-blocker au VPN ikiwa ipo, kisha jaribu tena kwenye Chrome au Safari.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'Akaunti hii ya barua pepe tayari inatumia njia nyingine ya kuingia.';
  }
  if (code === 'auth/operation-not-supported-in-this-environment') {
    return 'Kivinjari hiki hakiruhusu dirisha la kuingia Google hapa. Fungua mfumo kwenye Chrome/Safari nje ya programu nyingine.';
  }
  if (message === 'GMAIL_SCOPE_MISSING') {
    return 'Umeingia Google, lakini ruhusa ya kutuma Gmail haikutolewa. Bonyeza "Washa Gmail" na uweke tiki kwenye ruhusa ya Gmail.';
  }
  return 'Imeshindikana kuunganisha Google / Gmail. Ruhusu pop-ups na ujaribu tena.';
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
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

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

export async function signInLeaderWithGoogle(options?: {
  forceConsent?: boolean;
  preferCurrentEmail?: boolean;
}): Promise<{
  user: User;
  hasGmailToken: boolean;
  gmailIssue?: 'scope_missing' | 'no_token';
}> {
  if (isGoogleSigningIn) {
    const busyErr = new Error('SIGN_IN_IN_PROGRESS') as Error & { code?: string };
    busyErr.code = 'auth/cancelled-popup-request';
    throw busyErr;
  }
  isGoogleSigningIn = true;
  try {
    const loginHint =
      options?.preferCurrentEmail && auth.currentUser?.email
        ? auth.currentUser.email
        : null;
    const provider = createGoogleProvider({
      forceConsent: options?.forceConsent ?? true,
      loginHint,
    });
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken || null;

    if (!accessToken) {
      clearGmailAccessToken();
      return {
        user: result.user,
        hasGmailToken: false,
        gmailIssue: 'no_token',
      };
    }

    const scopeStatus = await verifyGmailScope(accessToken);
    if (scopeStatus === 'scope_missing') {
      clearGmailAccessToken();
      return {
        user: result.user,
        hasGmailToken: false,
        gmailIssue: 'scope_missing',
      };
    }

    cachedGmailAccessToken = accessToken;
    return {
      user: result.user,
      hasGmailToken: true,
    };
  } finally {
    isGoogleSigningIn = false;
  }
}

export async function signOutLeaderGoogle(): Promise<void> {
  clearGmailAccessToken();
  await signOut(auth);
}

export async function getCurrentIdToken(): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  return result.user;
}

export async function registerWithEmail(email: string, password: string): Promise<User> {
  const result = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  try {
    await sendEmailVerification(result.user);
  } catch {
    // User can still verify later if sending verification fails temporarily
  }
  return result.user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

export async function resendCurrentEmailVerification(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('NO_CURRENT_USER');
  }
  await sendEmailVerification(auth.currentUser);
}

export function mapEmailAuthErrorMessage(error: unknown, lang: 'sw' | 'en' = 'sw'): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const en = lang === 'en';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return en
        ? 'Incorrect email address or password.'
        : 'Barua pepe au neno la siri (password) si sahihi.';
    case 'auth/invalid-email':
      return en
        ? 'Please enter a valid email address.'
        : 'Barua pepe uliyoingiza si sahihi.';
    case 'auth/email-already-in-use':
      return en
        ? 'This email is already registered. Choose "Sign In" or use "Forgot password?".'
        : 'Barua pepe hii tayari imesajiliwa. Chagua "Ingia" au tumia "Umesahau password?".';
    case 'auth/weak-password':
      return en
        ? 'Password is too short. Use at least 6 characters.'
        : 'Neno la siri ni fupi sana. Tumia angalau herufi/namba 6.';
    case 'auth/too-many-requests':
      return en
        ? 'Too many attempts. Please wait a moment and try again.'
        : 'Umejaribu mara nyingi kwa muda mfupi. Subiri kidogo kabla ya kujaribu tena.';
    case 'auth/operation-not-allowed':
      return en
        ? 'Email & Password sign-in is not enabled yet in Firebase Console (Authentication → Sign-in method → Email/Password).'
        : 'Njia ya Email na Password haijawashwa bado kwenye Firebase Console (Authentication → Sign-in method → Email/Password).';
    case 'auth/network-request-failed':
      return en
        ? 'Could not reach the sign-in service. Check your internet connection and try again.'
        : 'Imeshindikana kufikia huduma ya kuingia. Hakikisha una intaneti kisha jaribu tena.';
    case 'auth/user-disabled':
      return en
        ? 'This account has been disabled. Please contact the chairperson.'
        : 'Akaunti hii imefungwa kwa muda. Wasiliana na mwenyekiti.';
    default:
      return en
        ? 'Could not complete the email & password request. Please try again.'
        : 'Imeshindikana kukamilisha ombi la barua pepe na password. Jaribu tena.';
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeMimeSubject(subject: string): string {
  const cleaned = subject.replace(/[\r\n]/g, ' ').trim();
  const bytes = new TextEncoder().encode(cleaned);
  return `=?UTF-8?B?${bytesToBase64(bytes)}?=`;
}

export async function sendEmailViaGmail(params: {
  to: string;
  subject: string;
  body: string;
}): Promise<void> {
  const token = getGmailAccessToken();
  if (!token) {
    throw new Error('GMAIL_AUTH_REQUIRED');
  }
  const safeTo = params.to.replace(/[\r\n]/g, '').trim();
  if (!safeTo || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(safeTo)) {
    throw new Error('Barua pepe ya mpokeaji si sahihi.');
  }

  const normalizedBody = params.body.replace(/\r?\n/g, '\r\n');

  const mime = [
    `To: ${safeTo}`,
    `Subject: ${encodeMimeSubject(params.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    normalizedBody,
  ].join('\r\n');

  const raw = toBase64Url(mime);

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  if (res.status === 401) {
    clearGmailAccessToken();
    throw new Error('GMAIL_AUTH_REQUIRED');
  }

  if (res.status === 403) {
    const errText = await res.text().catch(() => '');
    const lower = errText.toLowerCase();
    if (
      lower.includes('service_disabled') ||
      lower.includes('accessnotconfigured') ||
      lower.includes('has not been used in project') ||
      lower.includes('gmail api')
    ) {
      throw new Error('GMAIL_API_DISABLED');
    }
    if (lower.includes('ratelimitexceeded') || lower.includes('dailylimitexceeded')) {
      throw new Error('GMAIL_RATE_LIMIT');
    }
    clearGmailAccessToken();
    throw new Error('GMAIL_SCOPE_MISSING');
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `Imeshindikana kutuma barua pepe (${res.status}).`);
  }
}

function toSafeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function tsToMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return 0;
}

// ==================== REAL-TIME SUBSCRIPTIONS ====================

export function subscribeAnnouncements(
  onData: (items: Announcement[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'announcements';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const items: Announcement[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ''),
          body: String(data.body || ''),
          category: (data.category as AnnouncementCategory) || 'Taarifa',
          pinned: Boolean(data.pinned),
          authorName: String(data.authorName || 'Viongozi'),
          dateText: String(data.dateText || ''),
          createdAtMs: tsToMillis(data.createdAt),
          updatedAtMs: tsToMillis(data.updatedAt),
        };
      });
      items.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (b.createdAtMs || 0) - (a.createdAtMs || 0);
      });
      onData(items);
    },
    (error) => {
      console.error('Announcements listener error:', error);
      onError?.(error);
    }
  );
}

export function subscribePublicFeed(
  onData: (items: PublicFeedItem[]) => void
): Unsubscribe {
  const path = 'publicFeed';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: tsToMillis(data.createdAt) || Date.now(),
          cloudId: d.id,
          text: String(data.text || ''),
        };
      });
      rows.sort((a, b) => Number(b.id) - Number(a.id));
      onData(rows);
    },
    (error) => {
      console.error('PublicFeed listener error:', error);
    }
  );
}

export function subscribeMinutes(onData: (items: MeetingMinute[]) => void): Unsubscribe {
  const path = 'minutes';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: tsToMillis(data.createdAt) || Date.now(),
          cloudId: d.id,
          title: String(data.title || ''),
          date: String(data.date || ''),
          body: String(data.body || ''),
        };
      });
      rows.sort((a, b) => b.date.localeCompare(a.date));
      onData(rows);
    },
    (error) => {
      console.error('Minutes listener error:', error);
    }
  );
}

export function subscribeCalendar(onData: (items: CalendarEvent[]) => void): Unsubscribe {
  const path = 'calendar';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: tsToMillis(data.createdAt) || Date.now(),
          cloudId: d.id,
          title: String(data.title || ''),
          date: String(data.date || ''),
          note: String(data.note || ''),
        };
      });
      rows.sort((a, b) => a.date.localeCompare(b.date));
      onData(rows);
    },
    (error) => {
      console.error('Calendar listener error:', error);
    }
  );
}

export function subscribeConstitution(onData: (text: string) => void): Unsubscribe {
  const path = 'groupSettings/constitution';
  return onSnapshot(
    doc(db, 'groupSettings', 'constitution'),
    (snap) => {
      if (snap.exists()) {
        const text = snap.data()?.text;
        if (typeof text === 'string' && text.trim()) {
          onData(text);
        }
      }
    },
    (error) => {
      console.error(`Constitution listener error on ${path}:`, error);
    }
  );
}

// ==================== LEADER PUBLISH ACTIONS ====================

export async function publishAnnouncementToCloud(params: {
  title: string;
  body: string;
  category: AnnouncementCategory;
  pinned: boolean;
  authorName: string;
  dateText: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Tafadhali unganisha akaunti ya Google ya Kiongozi kwanza.');
  const docId = toSafeId('ann');
  const path = `announcements/${docId}`;
  try {
    await setDoc(doc(db, 'announcements', docId), {
      title: params.title.trim().slice(0, 160),
      body: params.body.trim().slice(0, 2000),
      category: params.category,
      pinned: Boolean(params.pinned),
      isPublic: true,
      authorName: params.authorName.trim().slice(0, 120),
      authorUid: uid,
      dateText: params.dateText.trim().slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAnnouncementInCloud(
  id: string,
  params: {
    title: string;
    body: string;
    category: AnnouncementCategory;
    pinned: boolean;
  }
): Promise<void> {
  const path = `announcements/${id}`;
  try {
    await updateDoc(doc(db, 'announcements', id), {
      title: params.title.trim().slice(0, 160),
      body: params.body.trim().slice(0, 2000),
      category: params.category,
      pinned: Boolean(params.pinned),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleAnnouncementPinInCloud(
  id: string,
  pinned: boolean
): Promise<void> {
  const path = `announcements/${id}`;
  try {
    await updateDoc(doc(db, 'announcements', id), {
      pinned: Boolean(pinned),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAnnouncementFromCloud(id: string): Promise<void> {
  const path = `announcements/${id}`;
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function publishFeedEntryToCloud(text: string): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  const docId = toSafeId('feed');
  const path = `publicFeed/${docId}`;
  try {
    await setDoc(doc(db, 'publicFeed', docId), {
      text: text.trim().slice(0, 300),
      isPublic: true,
      authorUid: uid,
      createdAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFeedEntryFromCloud(cloudId: string): Promise<void> {
  const path = `publicFeed/${cloudId}`;
  try {
    await deleteDoc(doc(db, 'publicFeed', cloudId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function publishMinuteToCloud(params: {
  title: string;
  date: string;
  body: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  const docId = toSafeId('min');
  const path = `minutes/${docId}`;
  try {
    await setDoc(doc(db, 'minutes', docId), {
      title: params.title.trim().slice(0, 160),
      date: params.date.trim().slice(0, 20),
      body: params.body.trim().slice(0, 4000),
      isPublic: true,
      authorUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMinuteFromCloud(cloudId: string): Promise<void> {
  const path = `minutes/${cloudId}`;
  try {
    await deleteDoc(doc(db, 'minutes', cloudId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function publishCalendarEventToCloud(params: {
  title: string;
  date: string;
  note: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  const docId = toSafeId('cal');
  const path = `calendar/${docId}`;
  try {
    await setDoc(doc(db, 'calendar', docId), {
      title: params.title.trim().slice(0, 160),
      date: params.date.trim().slice(0, 20),
      note: params.note.trim().slice(0, 500),
      isPublic: true,
      authorUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCalendarEventFromCloud(cloudId: string): Promise<void> {
  const path = `calendar/${cloudId}`;
  try {
    await deleteDoc(doc(db, 'calendar', cloudId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveConstitutionToCloud(
  text: string,
  updatedBy: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  const path = 'groupSettings/constitution';
  try {
    await setDoc(doc(db, 'groupSettings', 'constitution'), {
      text: text.trim().slice(0, 8000),
      isPublic: true,
      updatedBy: updatedBy.trim().slice(0, 120),
      authorUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
