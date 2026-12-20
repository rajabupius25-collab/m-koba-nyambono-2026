import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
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
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export async function signInLeaderWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutLeaderGoogle(): Promise<void> {
  await signOut(auth);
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
