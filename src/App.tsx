import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LeaderPortal } from './components/LeaderPortal';
import { LoginScreen } from './components/LoginScreen';
import { MemberPortal } from './components/MemberPortal';
import { PoliciesModal, type PolicyTab } from './components/PoliciesModal';
import { ReceiptModal } from './components/ReceiptModal';
import { ToastContainer } from './components/ToastContainer';
import { LanguageProvider } from './lib/i18n';
import {
  calcMemberStats,
  fmtTSh,
  loadState,
  MONTH_LABEL,
  MONTHS,
  persistState,
  shortDateSw,
  STORAGE_KEY,
} from './data/store';
import {
  auth,
  clearGmailAccessToken,
  deleteAnnouncementFromCloud,
  deleteCalendarEventFromCloud,
  deleteFeedEntryFromCloud,
  deleteMinuteFromCloud,
  getGmailAccessToken,
  isAuthSignInInProgress,
  mapGoogleAuthErrorMessage,
  publishAnnouncementToCloud,
  publishCalendarEventToCloud,
  publishFeedEntryToCloud,
  publishMinuteToCloud,
  saveConstitutionToCloud,
  signInLeaderWithGoogle,
  signOutLeaderGoogle,
  subscribeAnnouncements,
  subscribeCalendar,
  subscribeConstitution,
  subscribeMinutes,
  subscribePublicFeed,
  testConnection,
  toggleAnnouncementPinInCloud,
  updateAnnouncementInCloud,
} from './lib/firebase';
import { fetchServerEmailStatus, type ServerEmailStatus } from './lib/emailService';
import {
  buildTransactionEventKey,
  findDuplicateTransaction,
} from './lib/paymentSmsParser';
import {
  INACTIVITY_TIMEOUT_MS,
  isValidPinFormat,
  sanitizeEmail,
  sanitizeImageSrc,
  sanitizeImportedState,
  sanitizePhone,
} from './lib/security';
import type { AnnouncementUpdatePayload } from './components/AnnouncementsBoard';
import type {
  NewMemberPayload,
  TransactionUpdatePayload,
} from './components/LeaderEditModals';
import type {
  Announcement,
  AnnouncementCategory,
  AppState,
  Member,
  MemberRequest,
  MonthKey,
  PaymentMethod,
  PaymentType,
  PrintableDocument,
  PublicFeedItem,
  RequestStatus,
  ToastItem,
  TransactionRecord,
} from './types';

const LAST_SEEN_KEY = 'mkoba_last_seen_ann_ms';

function readLastSeenMs(): number {
  try {
    return Number(localStorage.getItem(LAST_SEEN_KEY) || 0);
  } catch {
    return 0;
  }
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [currentMemberId, setCurrentMemberId] = useState<string | null>(null);
  const [activeLeaderId, setActiveLeaderId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [modalDoc, setModalDoc] = useState<PrintableDocument | null>(null);
  const [openPolicyTab, setOpenPolicyTab] = useState<PolicyTab | null>(null);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [gmailConnected, setGmailConnected] = useState(false);
  const [gmailConnecting, setGmailConnecting] = useState(false);
  const [serverEmailStatus, setServerEmailStatus] = useState<ServerEmailStatus>({
    configured: false,
    provider: 'none',
  });
  const [lastSeenAnnMs, setLastSeenAnnMs] = useState<number>(() => readLastSeenMs());

  const initialCloudLoadRef = useRef(true);
  const hadCloudAnnouncementsRef = useRef(false);
  const hadCloudFeedRef = useRef(false);
  const hadCloudMinutesRef = useRef(false);
  const hadCloudCalendarRef = useRef(false);
  const knownAnnouncementIdsRef = useRef<Set<string>>(new Set());
  const skipNextPersistRef = useRef(false);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'success') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev, { id, message, type }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Persist local ledger state
  useEffect(() => {
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    const saved = persistState(state);
    if (!saved) {
      showToast('Hifadhi ya kifaa imejaa. Tumia Export JSON.', 'error');
    }
  }, [state, showToast]);

  // Automatic cross-tab synchronization with strict schema validation
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const parsed: unknown = JSON.parse(e.newValue);
          setState((prev) => {
            const sanitized = sanitizeImportedState(parsed, prev);
            if (!sanitized) return prev;
            skipNextPersistRef.current = true;
            return sanitized;
          });
        } catch {
          // ignore malformed storage event
        }
      } else if (e.key === LAST_SEEN_KEY && e.newValue) {
        setLastSeenAnnMs(Number(e.newValue) || 0);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Automatic inactivity lock to protect open member/leader sessions on shared devices
  useEffect(() => {
    if (!currentMemberId && !activeLeaderId) return;
    let timer = window.setTimeout(() => {
      setCurrentMemberId(null);
      setActiveLeaderId(null);
      setModalDoc(null);
      showToast('Umeondolewa kiotomatiki baada ya kutotumia mfumo kwa muda.', 'info');
    }, INACTIVITY_TIMEOUT_MS);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setCurrentMemberId(null);
        setActiveLeaderId(null);
        setModalDoc(null);
        showToast('Umeondolewa kiotomatiki baada ya kutotumia mfumo kwa muda.', 'info');
      }, INACTIVITY_TIMEOUT_MS);
    };

    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const;
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [currentMemberId, activeLeaderId, showToast]);

  // Boot Firebase connectivity check & auth listener
  useEffect(() => {
    let active = true;
    void testConnection().catch(() => {});
    void fetchServerEmailStatus()
      .then((status) => {
        if (active) setServerEmailStatus(status);
      })
      .catch(() => {});
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setCloudUser(user);
      if (!user && !isAuthSignInInProgress()) {
        clearGmailAccessToken();
        setGmailConnected(false);
      }
    });
    const syncTokenExpiry = () => {
      setGmailConnected((prev) => (prev ? Boolean(getGmailAccessToken()) : false));
    };
    window.addEventListener('focus', syncTokenExpiry);
    return () => {
      active = false;
      unsubAuth();
      window.removeEventListener('focus', syncTokenExpiry);
    };
  }, []);

  // Real-time Firestore listeners so every member receives leader updates instantly
  useEffect(() => {
    const unsubAnnouncements = subscribeAnnouncements((cloudItems) => {
      if (cloudItems.length === 0) {
        initialCloudLoadRef.current = false;
        if (hadCloudAnnouncementsRef.current) {
          setState((prev) => ({
            ...prev,
            announcements: prev.announcements.filter(
              (a) => a.id.startsWith('local-') || a.id === 'welcome-2026'
            ),
          }));
        }
        return;
      }

      hadCloudAnnouncementsRef.current = true;

      if (!initialCloudLoadRef.current) {
        const brandNew = cloudItems.find((item) => !knownAnnouncementIdsRef.current.has(item.id));
        if (brandNew) {
          showToast(`Taarifa mpya kutoka kwa viongozi: ${brandNew.title}`, 'info');
        }
      }

      knownAnnouncementIdsRef.current = new Set(cloudItems.map((item) => item.id));
      initialCloudLoadRef.current = false;

      setState((prev) => {
        const localOnly = prev.announcements.filter(
          (localItem) =>
            localItem.id.startsWith('local-') ||
            (localItem.id === 'welcome-2026' &&
              !cloudItems.some((c) => c.title === localItem.title))
        );
        const merged = [...cloudItems, ...localOnly];
        merged.sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return (b.createdAtMs || 0) - (a.createdAtMs || 0);
        });
        return {
          ...prev,
          announcements: merged,
        };
      });
    });

    const unsubFeed = subscribePublicFeed((cloudFeed) => {
      if (cloudFeed.length === 0) {
        if (hadCloudFeedRef.current) {
          setState((prev) => ({
            ...prev,
            publicFeed: prev.publicFeed.filter((item) => !item.cloudId),
          }));
        }
        return;
      }
      hadCloudFeedRef.current = true;
      setState((prev) => ({
        ...prev,
        publicFeed: cloudFeed,
      }));
    });

    const unsubMinutes = subscribeMinutes((cloudMinutes) => {
      if (cloudMinutes.length === 0) {
        if (hadCloudMinutesRef.current) {
          setState((prev) => ({
            ...prev,
            minutes: prev.minutes.filter((m) => !m.cloudId),
          }));
        }
        return;
      }
      hadCloudMinutesRef.current = true;
      setState((prev) => ({
        ...prev,
        minutes: cloudMinutes,
      }));
    });

    const unsubCalendar = subscribeCalendar((cloudEvents) => {
      if (cloudEvents.length === 0) {
        if (hadCloudCalendarRef.current) {
          setState((prev) => ({
            ...prev,
            calendar: prev.calendar.filter((c) => !c.cloudId),
          }));
        }
        return;
      }
      hadCloudCalendarRef.current = true;
      setState((prev) => ({
        ...prev,
        calendar: cloudEvents,
      }));
    });

    const unsubConstitution = subscribeConstitution((cloudText) => {
      setState((prev) => ({
        ...prev,
        constitution: cloudText,
      }));
    });

    return () => {
      unsubAnnouncements();
      unsubFeed();
      unsubMinutes();
      unsubCalendar();
      unsubConstitution();
    };
  }, [showToast]);

  const unreadCount = useMemo(() => {
    return state.announcements.filter((a) => (a.createdAtMs || 0) > lastSeenAnnMs).length;
  }, [state.announcements, lastSeenAnnMs]);

  const markAnnouncementsRead = useCallback(() => {
    const newest = Math.max(
      Date.now(),
      ...state.announcements.map((a) => a.createdAtMs || 0)
    );
    setLastSeenAnnMs(newest);
    try {
      localStorage.setItem(LAST_SEEN_KEY, String(newest));
    } catch {
      // ignore storage quota issue
    }
  }, [state.announcements]);

  const activeLeader = activeLeaderId
    ? state.members.find((m) => m.id === activeLeaderId && m.isLeader) || null
    : null;
  const currentMember = currentMemberId
    ? state.members.find((m) => m.id === currentMemberId) || null
    : null;

  const makeAuditEntry = (action: string) => ({
    id: Date.now() + Math.floor(Math.random() * 1000),
    time: new Date().toLocaleString('sw-TZ'),
    actor: activeLeader ? `${activeLeader.name} (${activeLeader.id})` : 'Mfumo',
    action,
  });

  const handleLogout = () => {
    setCurrentMemberId(null);
    setActiveLeaderId(null);
    setGmailConnected(false);
    if (auth.currentUser) {
      void signOutLeaderGoogle().catch(() => {
        clearGmailAccessToken();
      });
    }
  };

  const handleConnectCloud = async (options?: {
    preferCurrentEmail?: boolean;
  }): Promise<boolean> => {
    if (gmailConnecting) {
      showToast('Dirisha la kuingia Google tayari limefunguliwa. Subiri kidogo.', 'info');
      return false;
    }
    setGmailConnecting(true);
    try {
      const { user, hasGmailToken, gmailIssue } = await signInLeaderWithGoogle({
        forceConsent: true,
        preferCurrentEmail: Boolean(options?.preferCurrentEmail),
      });
      setGmailConnected(hasGmailToken);
      if (hasGmailToken) {
        showToast(`Umeunganisha Google Sync & Gmail kama ${user.email || user.displayName}!`);
        return true;
      }
      if (gmailIssue === 'scope_missing') {
        showToast(
          'Umeingia Google, lakini ruhusa ya kutuma Gmail haikutolewa. Bonyeza "Washa Gmail" na uweke tiki kwenye ruhusa ya Gmail.',
          'error'
        );
      } else {
        showToast(
          'Google haikurudisha ruhusa ya Gmail. Jaribu kubonyeza "Washa Gmail" tena.',
          'error'
        );
      }
      return false;
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      console.error('Google/Gmail connect error:', code || err, window.location.hostname);
      showToast(mapGoogleAuthErrorMessage(err), 'error');
      return false;
    } finally {
      setGmailConnecting(false);
    }
  };

  const handleDisconnectCloud = async () => {
    try {
      await signOutLeaderGoogle();
      setGmailConnected(false);
      showToast('Cloud Sync na Gmail vimetenganishwa.', 'info');
    } catch {
      showToast('Hitilafu wakati wa kutenganisha.', 'error');
    }
  };

  // ==================== ANNOUNCEMENTS (LIVE BROADCAST) ====================
  const handlePublishAnnouncement = async (payload: {
    title: string;
    body: string;
    category: AnnouncementCategory;
    pinned: boolean;
  }) => {
    const authorName = activeLeader ? `${activeLeader.name} (${activeLeader.id})` : 'Viongozi';
    const dateText = shortDateSw();

    if (cloudUser) {
      try {
        await publishAnnouncementToCloud({
          ...payload,
          authorName,
          dateText,
        });
        setState((prev) => ({
          ...prev,
          auditLog: [
            makeAuditEntry(`Tangazo la moja kwa moja (Live): ${payload.title}`),
            ...prev.auditLog,
          ].slice(0, 80),
        }));
        showToast('Taarifa imetumwa moja kwa moja kwa wanachama wote!');
        return;
      } catch {
        showToast(
          'Huna ruhusa ya kutuma Cloud kwa akaunti hii ya Google. Imehifadhiwa kwenye kifaa hiki.',
          'error'
        );
      }
    }

    // Local fallback when not signed in to Cloud Sync
    const localAnn: Announcement = {
      id: `local-${Date.now()}`,
      title: payload.title,
      body: payload.body,
      category: payload.category,
      pinned: payload.pinned,
      authorName,
      dateText,
      createdAtMs: Date.now(),
    };
    setState((prev) => {
      const next = [localAnn, ...prev.announcements];
      next.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (b.createdAtMs || 0) - (a.createdAtMs || 0);
      });
      return {
        ...prev,
        announcements: next,
        auditLog: [makeAuditEntry(`Tangazo (kifaa hiki): ${payload.title}`), ...prev.auditLog].slice(
          0,
          80
        ),
      };
    });
    showToast('Taarifa imehifadhiwa. Unganisha Google Sync ili iwafikie wote live.', 'info');
  };

  const handleUpdateAnnouncement = async (
    item: Announcement,
    updates: AnnouncementUpdatePayload
  ) => {
    const isCloudItem =
      Boolean(cloudUser) && !item.id.startsWith('local-') && item.id !== 'welcome-2026';

    if (isCloudItem) {
      try {
        await updateAnnouncementInCloud(item.id, updates);
        setState((prev) => ({
          ...prev,
          auditLog: [
            makeAuditEntry(`Taarifa imehaririwa (Live): ${updates.title}`),
            ...prev.auditLog,
          ].slice(0, 80),
        }));
        showToast('Taarifa imesasishwa na kuwafikia wanachama wote moja kwa moja!');
        return;
      } catch {
        showToast('Imeshindikana kuhariri tangazo kwenye wingu.', 'error');
        return;
      }
    }

    const nowMs = Date.now();
    setState((prev) => {
      const updated = prev.announcements.map((a) =>
        a.id === item.id
          ? {
              ...a,
              title: updates.title,
              body: updates.body,
              category: updates.category,
              pinned: updates.pinned,
              updatedAtMs: nowMs,
            }
          : a
      );
      updated.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (b.createdAtMs || 0) - (a.createdAtMs || 0);
      });
      return {
        ...prev,
        announcements: updated,
        auditLog: [
          makeAuditEntry(`Taarifa imehaririwa: ${updates.title}`),
          ...prev.auditLog,
        ].slice(0, 80),
      };
    });
    showToast('Taarifa imesasishwa kikamilifu!');
  };

  const handleToggleAnnouncementPin = async (item: Announcement) => {
    const nextPinned = !item.pinned;
    if (cloudUser && !item.id.startsWith('local-') && item.id !== 'welcome-2026') {
      try {
        await toggleAnnouncementPinInCloud(item.id, nextPinned);
        showToast(nextPinned ? 'Tangazo limebandikwa juu.' : 'Tangazo limebanduliwa.');
        return;
      } catch {
        showToast('Imeshindikana kusasisha tangazo kwenye wingu.', 'error');
        return;
      }
    }
    setState((prev) => {
      const updated = prev.announcements.map((a) =>
        a.id === item.id ? { ...a, pinned: nextPinned } : a
      );
      updated.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (b.createdAtMs || 0) - (a.createdAtMs || 0);
      });
      return { ...prev, announcements: updated };
    });
    showToast(nextPinned ? 'Tangazo limebandikwa juu.' : 'Tangazo limebanduliwa.');
  };

  const handleDeleteAnnouncement = async (item: Announcement) => {
    if (cloudUser && !item.id.startsWith('local-') && item.id !== 'welcome-2026') {
      try {
        await deleteAnnouncementFromCloud(item.id);
        setState((prev) => ({
          ...prev,
          auditLog: [makeAuditEntry(`Tangazo limefutwa: ${item.title}`), ...prev.auditLog].slice(
            0,
            80
          ),
        }));
        showToast('Tangazo limefutwa.');
        return;
      } catch {
        showToast('Imeshindikana kufuta tangazo kwenye wingu.', 'error');
        return;
      }
    }
    setState((prev) => ({
      ...prev,
      announcements: prev.announcements.filter((a) => a.id !== item.id),
    }));
    showToast('Tangazo limefutwa.');
  };

  // ==================== MEMBER ACTIONS ====================
  const handleUpdatePassport = (memberId: string, dataUrl: string) => {
    if (!dataUrl) {
      setState((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.id === memberId ? { ...m, passport: '' } : m)),
      }));
      showToast('Picha ya passport imeondolewa.');
      return;
    }
    const safeUrl = sanitizeImageSrc(dataUrl);
    if (!safeUrl) {
      showToast('Aina ya picha si salama au ni kubwa mno.', 'error');
      return;
    }
    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === memberId ? { ...m, passport: safeUrl } : m)),
    }));
    showToast('Picha ya passport imepangwa na kuhifadhiwa!');
  };

  const handleUpdateContact = (memberId: string, phone: string, email: string) => {
    const cleanPhone = sanitizePhone(phone);
    const cleanEmail = sanitizeEmail(email);
    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === memberId
          ? {
              ...m,
              phone: cleanPhone || undefined,
              email: cleanEmail || undefined,
            }
          : m
      ),
    }));
    showToast('Mawasiliano yako (Simu / Email) yamehifadhiwa!');
  };

  const handleChangeMemberPin = (memberId: string, oldPin: string, newPin: string): boolean => {
    const cleanedNew = newPin.trim();
    if (!isValidPinFormat(cleanedNew)) {
      showToast('PIN mpya iwe na tarakimu 4 hadi 8 pekee.', 'error');
      return false;
    }
    const target = state.members.find((m) => m.id === memberId);
    if (!target || String(target.pin) !== oldPin.trim()) {
      showToast('PIN ya sasa si sahihi.', 'error');
      return false;
    }
    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === memberId ? { ...m, pin: cleanedNew } : m)),
    }));
    showToast('PIN yako imebadilishwa!');
    return true;
  };

  const handleSubmitRequest = (
    payload: Omit<MemberRequest, 'id' | 'date' | 'status' | 'reply' | 'handledBy'>
  ) => {
    const newReq: MemberRequest = {
      ...payload,
      id: Date.now(),
      date: shortDateSw(),
      status: 'Inasubiri',
      reply: '',
      handledBy: '',
    };
    setState((prev) => ({
      ...prev,
      requests: [newReq, ...prev.requests],
    }));
    const leaderCount = state.members.filter((m) => m.isLeader).length;
    showToast(`Ombi lako limetumwa kwa viongozi wote ${leaderCount}!`);
  };

  // ==================== LEADER ACTIONS ====================
  const handleRecordPayment = (payload: {
    memberId: string;
    type: PaymentType;
    month: MonthKey;
    amount: number;
    method: PaymentMethod;
    ref: string;
    notes: string;
    senderPhone?: string;
    groupName?: string;
    txDateTime?: string;
    txKey?: string;
    smsHash?: string;
  }): boolean => {
    const target = state.members.find((m) => m.id === payload.memberId);
    if (!target) return false;

    const cleanRef = payload.ref.trim() || '—';
    const cleanPhone = sanitizePhone(payload.senderPhone);
    const cleanGroup = (payload.groupName || '').trim().slice(0, 80);
    const cleanDateTime = (payload.txDateTime || '').trim().slice(0, 40);
    const dateText = cleanDateTime || shortDateSw();
    const computedTxKey =
      payload.txKey ||
      buildTransactionEventKey({
        senderPhone: cleanPhone || target.phone,
        memberId: target.id,
        amount: payload.amount,
        dateText: cleanDateTime,
      });

    const duplicate = findDuplicateTransaction(state.transactions, {
      ref: cleanRef,
      smsHash: payload.smsHash,
      txKey: computedTxKey,
      senderPhone: cleanPhone,
      memberId: target.id,
      amount: payload.amount,
      dateText: cleanDateTime,
    });
    if (duplicate) {
      const existing = duplicate.matchedTx;
      const reasonText =
        duplicate.reason === 'sms'
          ? 'Ujumbe huu wa muamala tayari ulishaingizwa'
          : duplicate.reason === 'event'
            ? 'Muamala huu (simu/kiasi/tarehe & muda) tayari ulishaingizwa'
            : `Msimbo wa muamala (${cleanRef}) tayari ulishaingizwa`;
      showToast(
        `MUAMALA UMEKATALIWA: ${reasonText} kwa ${existing.memberName} (${existing.memberId}) — ${fmtTSh(existing.amount)} tarehe ${existing.dateText}.`,
        'error'
      );
      setState((prev) => ({
        ...prev,
        auditLog: [
          makeAuditEntry(
            `[ULINZI] Jaribio la kurudia muamala limekataliwa (${duplicate.reason}: ${cleanRef}) kwa ${target.name} (${target.id})`
          ),
          ...prev.auditLog,
        ].slice(0, 80),
      }));
      return false;
    }

    let label = '';
    let feedText = '';

    const updatedMember: Member = {
      ...target,
      months: { ...target.months },
      ...(!target.phone && cleanPhone ? { phone: cleanPhone } : {}),
    };

    if (payload.type === 'mchango') {
      updatedMember.months[payload.month] =
        Number(updatedMember.months[payload.month] || 0) + payload.amount;
      label = `Mchango wa ${MONTH_LABEL[payload.month]}`;
      feedText = `${target.id} (${target.name}) — Amelipa ${label} · ${dateText}`;
    } else if (payload.type === 'rejesho') {
      updatedMember.rejeshwa = Number(updatedMember.rejeshwa || 0) + payload.amount;
      label = 'Rejesho la Mkopo';
      feedText = `${target.id} (${target.name}) — Amefanya Rejesho la Mkopo · ${dateText}`;
    } else if (payload.type === 'mkopo') {
      updatedMember.chukuliwa = Number(updatedMember.chukuliwa || 0) + payload.amount;
      label = 'Mkopo Mpya';
      feedText = `${target.id} (${target.name}) — Amepokea Mkopo Mpya · ${dateText}`;
    } else {
      updatedMember.faini = Number(updatedMember.faini || 0) + payload.amount;
      label = 'Ada / Faini';
      feedText = `${target.id} (${target.name}) — Amelipa Ada / Faini · ${dateText}`;
    }

    const tx: TransactionRecord = {
      id: Date.now(),
      memberId: target.id,
      memberName: target.name,
      label,
      amount: payload.amount,
      method: payload.method,
      ref: cleanRef,
      notes: payload.notes,
      dateText,
      by: activeLeader ? activeLeader.name : 'Kiongozi',
      type: payload.type,
      month: payload.type === 'mchango' ? payload.month : undefined,
      ...(cleanPhone ? { senderPhone: cleanPhone } : {}),
      ...(cleanGroup ? { groupName: cleanGroup } : {}),
      ...(cleanDateTime ? { txDateTime: cleanDateTime } : {}),
      ...(computedTxKey ? { txKey: computedTxKey } : {}),
      ...(payload.smsHash ? { smsHash: payload.smsHash } : {}),
    };

    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === target.id ? updatedMember : m)),
      publicFeed: [{ id: tx.id, text: feedText }, ...prev.publicFeed].slice(0, 40),
      transactions: [tx, ...prev.transactions],
      auditLog: [
        makeAuditEntry(
          `${label}: ${fmtTSh(payload.amount)} kwa ${target.name} (${target.id}) kupitia ${payload.method}${cleanGroup ? ` [${cleanGroup}]` : ''} [Ref: ${cleanRef}]`
        ),
        ...prev.auditLog,
      ].slice(0, 80),
    }));

    if (cloudUser) {
      void publishFeedEntryToCloud(feedText).catch(() => {
        // non-blocking
      });
    }

    showToast('Malipo yamehifadhiwa na kuwekwa kwa mhusika moja kwa moja!');
    const st = calcMemberStats(updatedMember);
    setModalDoc({
      title: 'Risiti Rasmi ya Muamala',
      kind: 'tx-receipt',
      tx,
      member: updatedMember,
      waText: `RISITI YA M-KOBA NYAMBONO (2026/2027)\nMwanachama: ${updatedMember.name} (${updatedMember.id})${cleanPhone ? `\nSimu: ${cleanPhone}` : ''}\nMalipo: ${tx.label}\nKiasi: ${fmtTSh(tx.amount)}${cleanGroup ? `\nKikundi: ${cleanGroup}` : ''}\nNjia: ${tx.method}${cleanRef !== '—' ? ` | Ref: ${tx.ref}` : ''}\nTarehe: ${tx.dateText}\nBaki ya Deni Lote: ${fmtTSh(st.totalDebt)}`,
    });
    return true;
  };

  const handleUpdateMember = (updated: Member) => {
    const prevMember = state.members.find((m) => m.id === updated.id);
    if (!prevMember) return;
    const prevSt = calcMemberStats(prevMember);
    const nextSt = calcMemberStats(updated);

    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === updated.id ? updated : m)),
      auditLog: [
        makeAuditEntry(
          `Marekebisho ya taarifa za ${updated.name} (${updated.id}): Michango ${fmtTSh(prevSt.totalContrib)} → ${fmtTSh(nextSt.totalContrib)}, Deni ${fmtTSh(prevSt.totalDebt)} → ${fmtTSh(nextSt.totalDebt)}`
        ),
        ...prev.auditLog,
      ].slice(0, 80),
    }));
    showToast(`Taarifa za ${updated.name} zimesasishwa moja kwa moja!`);
  };

  const handleUpdateTransaction = (txId: number, updates: TransactionUpdatePayload) => {
    const oldTx = state.transactions.find((t) => t.id === txId);
    if (!oldTx) return;
    const target = state.members.find((m) => m.id === oldTx.memberId);
    if (!target) return;

    const duplicateRef = findDuplicateTransaction(
      state.transactions,
      { ref: updates.ref },
      txId
    );
    if (duplicateRef) {
      const existing = duplicateRef.matchedTx;
      showToast(
        `Imekataliwa: Msimbo (${updates.ref}) tayari unatumika na ${existing.memberName} (${existing.dateText}).`,
        'error'
      );
      return;
    }

    const updatedMember: Member = {
      ...target,
      months: { ...target.months },
    };

    // Reverse old transaction impact
    const oldMonth =
      oldTx.month || MONTHS.find((k) => oldTx.label.includes(MONTH_LABEL[k]));
    if (oldTx.type === 'mchango' && oldMonth) {
      updatedMember.months[oldMonth] = Math.max(
        0,
        Number(updatedMember.months[oldMonth] || 0) - oldTx.amount
      );
    } else if (oldTx.type === 'rejesho') {
      updatedMember.rejeshwa = Math.max(0, Number(updatedMember.rejeshwa || 0) - oldTx.amount);
    } else if (oldTx.type === 'mkopo') {
      updatedMember.chukuliwa = Math.max(0, Number(updatedMember.chukuliwa || 0) - oldTx.amount);
    } else if (oldTx.type === 'faini') {
      updatedMember.faini = Math.max(0, Number(updatedMember.faini || 0) - oldTx.amount);
    }

    // Apply corrected transaction impact
    let label = '';
    if (updates.type === 'mchango') {
      updatedMember.months[updates.month] =
        Number(updatedMember.months[updates.month] || 0) + updates.amount;
      label = `Mchango wa ${MONTH_LABEL[updates.month]}`;
    } else if (updates.type === 'rejesho') {
      updatedMember.rejeshwa = Number(updatedMember.rejeshwa || 0) + updates.amount;
      label = 'Rejesho la Mkopo';
    } else if (updates.type === 'mkopo') {
      updatedMember.chukuliwa = Number(updatedMember.chukuliwa || 0) + updates.amount;
      label = 'Mkopo Mpya';
    } else {
      updatedMember.faini = Number(updatedMember.faini || 0) + updates.amount;
      label = 'Ada / Faini';
    }

    const updatedTx: TransactionRecord = {
      ...oldTx,
      type: updates.type,
      month: updates.type === 'mchango' ? updates.month : undefined,
      label,
      amount: updates.amount,
      method: updates.method,
      ref: updates.ref,
      notes: updates.notes,
    };

    const feedText = `${target.id} (${target.name}) — Marekebisho ya ${label} · ${shortDateSw()}`;

    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === target.id ? updatedMember : m)),
      transactions: prev.transactions.map((t) => (t.id === txId ? updatedTx : t)),
      publicFeed: [{ id: Date.now(), text: feedText }, ...prev.publicFeed].slice(0, 40),
      auditLog: [
        makeAuditEntry(
          `Marekebisho ya muamala (${target.id}): ${oldTx.label} ${fmtTSh(oldTx.amount)} → ${label} ${fmtTSh(updates.amount)}`
        ),
        ...prev.auditLog,
      ].slice(0, 80),
    }));

    if (cloudUser) {
      void publishFeedEntryToCloud(feedText).catch(() => {
        // non-blocking
      });
    }

    showToast('Muamala na salio la mwanachama vimesasishwa moja kwa moja!');
  };

  const handleDeleteTransaction = (txId: number) => {
    const oldTx = state.transactions.find((t) => t.id === txId);
    if (!oldTx) return;
    const target = state.members.find((m) => m.id === oldTx.memberId);

    setState((prev) => {
      const nextMembers = target
        ? prev.members.map((m) => {
            if (m.id !== target.id) return m;
            const copy: Member = { ...m, months: { ...m.months } };
            const oldMonth =
              oldTx.month || MONTHS.find((k) => oldTx.label.includes(MONTH_LABEL[k]));
            if (oldTx.type === 'mchango' && oldMonth) {
              copy.months[oldMonth] = Math.max(
                0,
                Number(copy.months[oldMonth] || 0) - oldTx.amount
              );
            } else if (oldTx.type === 'rejesho') {
              copy.rejeshwa = Math.max(0, Number(copy.rejeshwa || 0) - oldTx.amount);
            } else if (oldTx.type === 'mkopo') {
              copy.chukuliwa = Math.max(0, Number(copy.chukuliwa || 0) - oldTx.amount);
            } else if (oldTx.type === 'faini') {
              copy.faini = Math.max(0, Number(copy.faini || 0) - oldTx.amount);
            }
            return copy;
          })
        : prev.members;

      return {
        ...prev,
        members: nextMembers,
        transactions: prev.transactions.filter((t) => t.id !== txId),
        auditLog: [
          makeAuditEntry(
            `Muamala umefutwa (${oldTx.memberId}): ${oldTx.label} ${fmtTSh(oldTx.amount)}`
          ),
          ...prev.auditLog,
        ].slice(0, 80),
      };
    });
    showToast('Muamala umefutwa na salio la mwanachama limerekebishwa.');
  };

  const handleDeleteFeedEntry = async (item: PublicFeedItem) => {
    if (cloudUser && item.cloudId) {
      try {
        await deleteFeedEntryFromCloud(item.cloudId);
        setState((prev) => ({
          ...prev,
          publicFeed: prev.publicFeed.filter((f) => f.id !== item.id),
          auditLog: [
            makeAuditEntry(`Ujumbe wa Live Feed umefutwa (Live): ${item.text}`),
            ...prev.auditLog,
          ].slice(0, 80),
        }));
        showToast('Ujumbe umefutwa kwenye Live Feed kwa wanachama wote.');
        return;
      } catch {
        showToast('Imeshindikana kufuta ujumbe kwenye wingu.', 'error');
        return;
      }
    }

    setState((prev) => ({
      ...prev,
      publicFeed: prev.publicFeed.filter((f) => f.id !== item.id),
      auditLog: [
        makeAuditEntry(`Ujumbe wa Live Feed umefutwa: ${item.text}`),
        ...prev.auditLog,
      ].slice(0, 80),
    }));
    showToast('Ujumbe umefutwa kwenye Live Feed.');
  };

  const handleUpdateRequest = (requestId: number, status: RequestStatus, reply: string) => {
    const req = state.requests.find((r) => r.id === requestId);
    if (!req) return;
    setState((prev) => ({
      ...prev,
      requests: prev.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status,
              reply,
              handledBy: activeLeader ? activeLeader.name : 'Kiongozi',
            }
          : r
      ),
      auditLog: [makeAuditEntry(`Ombi la ${req.memberId} -> ${status}`), ...prev.auditLog].slice(
        0,
        80
      ),
    }));
    showToast(`Ombi limesasishwa: ${status}`);
  };

  const handleAddMinute = (title: string, date: string, body: string) => {
    if (cloudUser) {
      void publishMinuteToCloud({ title, date, body })
        .then(() => showToast('Muhtasari umechapishwa live kwa wanachama wote!'))
        .catch(() => showToast('Imeshindikana kutuma muhtasari kwenye wingu.', 'error'));
    } else {
      setState((prev) => ({
        ...prev,
        minutes: [{ id: Date.now(), title, date, body }, ...prev.minutes],
      }));
      showToast('Muhtasari umehifadhiwa kwenye kifaa hiki.');
    }
    setState((prev) => ({
      ...prev,
      auditLog: [makeAuditEntry(`Muhtasari mpya: ${title} (${date})`), ...prev.auditLog].slice(
        0,
        80
      ),
    }));
  };

  const handleDeleteMinute = (id: number, cloudId?: string) => {
    if (cloudUser && cloudId) {
      void deleteMinuteFromCloud(cloudId)
        .then(() => {
          setState((prev) => ({
            ...prev,
            minutes: prev.minutes.filter((m) => m.id !== id),
            auditLog: [makeAuditEntry('Muhtasari umefutwa (Live).'), ...prev.auditLog].slice(0, 80),
          }));
          showToast('Muhtasari umefutwa.');
        })
        .catch(() => {
          showToast('Imeshindikana kufuta muhtasari kwenye wingu.', 'error');
        });
      return;
    }
    setState((prev) => ({
      ...prev,
      minutes: prev.minutes.filter((m) => m.id !== id),
      auditLog: [makeAuditEntry('Muhtasari umefutwa.'), ...prev.auditLog].slice(0, 80),
    }));
    showToast('Muhtasari umefutwa.');
  };

  const handleAddCalendar = (title: string, date: string, note: string) => {
    if (cloudUser) {
      void publishCalendarEventToCloud({ title, date, note })
        .then(() => showToast('Kikao kimetangazwa live kwa wanachama wote!'))
        .catch(() => showToast('Imeshindikana kutuma kalenda kwenye wingu.', 'error'));
    } else {
      setState((prev) => ({
        ...prev,
        calendar: [{ id: Date.now(), title, date, note }, ...prev.calendar],
      }));
      showToast('Kikao kimeongezwa kwenye kifaa hiki.');
    }
    setState((prev) => ({
      ...prev,
      auditLog: [makeAuditEntry(`Kalenda mpya: ${title} (${date})`), ...prev.auditLog].slice(
        0,
        80
      ),
    }));
  };

  const handleDeleteCalendar = (id: number, cloudId?: string) => {
    if (cloudUser && cloudId) {
      void deleteCalendarEventFromCloud(cloudId)
        .then(() => {
          setState((prev) => ({
            ...prev,
            calendar: prev.calendar.filter((c) => c.id !== id),
            auditLog: [
              makeAuditEntry('Kikao kimefutwa kwenye kalenda (Live).'),
              ...prev.auditLog,
            ].slice(0, 80),
          }));
          showToast('Kikao kimefutwa.');
        })
        .catch(() => {
          showToast('Imeshindikana kufuta kikao kwenye wingu.', 'error');
        });
      return;
    }
    setState((prev) => ({
      ...prev,
      calendar: prev.calendar.filter((c) => c.id !== id),
      auditLog: [makeAuditEntry('Kikao kimefutwa kwenye kalenda.'), ...prev.auditLog].slice(0, 80),
    }));
    showToast('Kikao kimefutwa.');
  };

  const handleSaveConstitution = (text: string) => {
    setState((prev) => ({
      ...prev,
      constitution: text,
      auditLog: [makeAuditEntry('Katiba na Kanuni zimesasishwa.'), ...prev.auditLog].slice(0, 80),
    }));
    if (cloudUser) {
      void saveConstitutionToCloud(text, activeLeader ? activeLeader.name : 'Kiongozi')
        .then(() => showToast('Katiba imesasishwa live kwa wanachama wote!'))
        .catch(() => showToast('Imeshindikana kuhifadhi katiba kwenye wingu.', 'error'));
    } else {
      showToast('Katiba imehifadhiwa!');
    }
  };

  const handleChangeLeaderPin = (oldPin: string, newPin: string): boolean => {
    if (!activeLeader) return false;
    const cleanedNew = newPin.trim();
    if (!isValidPinFormat(cleanedNew)) {
      showToast('PIN mpya iwe na tarakimu 4 hadi 8 pekee.', 'error');
      return false;
    }
    const expected = state.leaderPins[activeLeader.id] || '2026';
    if (oldPin.trim() !== expected) {
      showToast('PIN ya sasa si sahihi.', 'error');
      return false;
    }
    setState((prev) => ({
      ...prev,
      leaderPins: { ...prev.leaderPins, [activeLeader.id]: cleanedNew },
      auditLog: [
        makeAuditEntry('Amebadili PIN yake binafsi ya uongozi.'),
        ...prev.auditLog,
      ].slice(0, 80),
    }));
    showToast('PIN yako binafsi imebadilishwa!');
    return true;
  };

  const handleResetMemberPin = (targetId: string) => {
    const target = state.members.find((m) => m.id === targetId);
    if (!target) return;

    if (target.isLeader) {
      setState((prev) => ({
        ...prev,
        leaderPins: { ...prev.leaderPins, [target.id]: '2026' },
        auditLog: [
          makeAuditEntry(`Reset PIN ya kiongozi ${target.name} kwenda 2026.`),
          ...prev.auditLog,
        ].slice(0, 80),
      }));
      showToast(`PIN ya ${target.name} imerudi 2026.`);
    } else {
      setState((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.id === target.id ? { ...m, pin: '1234' } : m)),
        auditLog: [
          makeAuditEntry(`Reset PIN ya mwanachama ${target.name} kwenda 1234.`),
          ...prev.auditLog,
        ].slice(0, 80),
      }));
      showToast(`PIN ya ${target.name} imerudi 1234.`);
    }
  };

  const handleAddMember = (payload: NewMemberPayload): boolean => {
    const cleanedId = payload.id.trim().toUpperCase();
    const cleanedName = payload.name.trim();
    const cleanedPin = payload.pin.trim();
    const cleanedLeaderPin = payload.leaderPin.trim();

    if (!/^MK-\d{3}$/.test(cleanedId)) {
      showToast('ID lazima iwe katika muundo MK-XXX.', 'error');
      return false;
    }
    if (state.members.some((m) => m.id === cleanedId)) {
      showToast(`ID ${cleanedId} tayari inatumika.`, 'error');
      return false;
    }
    if (!cleanedName || !isValidPinFormat(cleanedPin)) {
      showToast('Jina au PIN ya mwanachama si sahihi.', 'error');
      return false;
    }
    if (payload.isLeader && !isValidPinFormat(cleanedLeaderPin)) {
      showToast('PIN ya kiongozi iwe na tarakimu 4 hadi 8 pekee.', 'error');
      return false;
    }

    const cleanPhone = sanitizePhone(payload.phone);
    const cleanEmail = sanitizeEmail(payload.email);

    const newMember: Member = {
      id: cleanedId,
      name: cleanedName,
      kingilio: Math.max(0, Number(payload.kingilio || 0)),
      months: {
        m8: Math.max(0, Number(payload.m8Paid || 0)),
        m9: 0,
        m10: 0,
        m11: 0,
        m12: 0,
        m1: 0,
        m2: 0,
        m3: 0,
        m4: 0,
      },
      chukuliwa: 0,
      rejeshwa: 0,
      faini: 0,
      pin: cleanedPin,
      passport: '',
      isLeader: payload.isLeader,
      ...(cleanPhone ? { phone: cleanPhone } : {}),
      ...(cleanEmail ? { email: cleanEmail } : {}),
    };

    setState((prev) => ({
      ...prev,
      members: [...prev.members, newMember].sort((a, b) => a.id.localeCompare(b.id)),
      leaderPins: payload.isLeader
        ? { ...prev.leaderPins, [cleanedId]: cleanedLeaderPin }
        : prev.leaderPins,
      auditLog: [
        makeAuditEntry(
          `Mwanachama mpya ameongezwa: ${cleanedName} (${cleanedId})${
            payload.isLeader ? ' [Ameteuliwa Kiongozi]' : ''
          }`
        ),
        ...prev.auditLog,
      ].slice(0, 80),
    }));

    showToast(`Mwanachama ${cleanedName} (${cleanedId}) ameongezwa!`);
    return true;
  };

  const handleRemoveMember = (memberId: string) => {
    const target = state.members.find((m) => m.id === memberId);
    if (!target) return;
    if (state.members.length <= 1) {
      showToast('Huwezi kuondoa mwanachama wa mwisho aliyebaki.', 'error');
      return;
    }
    if (activeLeader && target.id === activeLeader.id) {
      showToast('Huwezi kujiondoa wewe mwenyewe ukiwa umeingia kama kiongozi.', 'error');
      return;
    }
    const leaderCount = state.members.filter((m) => m.isLeader).length;
    if (target.isLeader && leaderCount <= 1) {
      showToast('Lazima abaki angalau kiongozi mmoja kwenye mfumo.', 'error');
      return;
    }

    setState((prev) => {
      const nextPins = { ...prev.leaderPins };
      delete nextPins[memberId];
      return {
        ...prev,
        members: prev.members.filter((m) => m.id !== memberId),
        leaderPins: nextPins,
        auditLog: [
          makeAuditEntry(`Mwanachama ameondolewa: ${target.name} (${target.id})`),
          ...prev.auditLog,
        ].slice(0, 80),
      };
    });

    showToast(`Mwanachama ${target.name} (${target.id}) ameondolewa.`);
  };

  const handlePromoteLeader = (memberId: string, leaderPin: string): boolean => {
    const target = state.members.find((m) => m.id === memberId);
    const cleanedPin = leaderPin.trim();
    if (!target) return false;
    if (target.isLeader) {
      showToast(`${target.name} tayari ni kiongozi.`, 'info');
      return false;
    }
    if (!isValidPinFormat(cleanedPin)) {
      showToast('PIN ya kiongozi iwe na tarakimu 4 hadi 8 pekee.', 'error');
      return false;
    }

    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === memberId ? { ...m, isLeader: true } : m)),
      leaderPins: { ...prev.leaderPins, [memberId]: cleanedPin },
      auditLog: [
        makeAuditEntry(`Uchaguzi: ${target.name} (${target.id}) ameteuliwa kuwa Kiongozi.`),
        ...prev.auditLog,
      ].slice(0, 80),
    }));

    showToast(`${target.name} ameteuliwa kuwa kiongozi mpya!`);
    return true;
  };

  const handleDemoteLeader = (memberId: string) => {
    const target = state.members.find((m) => m.id === memberId);
    if (!target || !target.isLeader) return;
    if (activeLeader && target.id === activeLeader.id) {
      showToast('Huwezi kujiondoa uongozi wewe mwenyewe ukiwa umeingia.', 'error');
      return;
    }
    const leaderCount = state.members.filter((m) => m.isLeader).length;
    if (leaderCount <= 1) {
      showToast('Lazima abaki angalau kiongozi mmoja kwenye mfumo.', 'error');
      return;
    }

    setState((prev) => {
      const nextPins = { ...prev.leaderPins };
      delete nextPins[memberId];
      return {
        ...prev,
        members: prev.members.map((m) => (m.id === memberId ? { ...m, isLeader: false } : m)),
        leaderPins: nextPins,
        auditLog: [
          makeAuditEntry(
            `Muda wa uongozi umekwisha: ${target.name} (${target.id}) ameondolewa kwenye uongozi (anaendelea kama mwanachama).`
          ),
          ...prev.auditLog,
        ].slice(0, 80),
      };
    });

    showToast(`${target.name} ameondolewa kwenye uongozi; rekodi zake zimehifadhiwa.`);
  };

  const handleImportJson = (imported: AppState) => {
    setState((prev) => ({
      ...imported,
      announcements: Array.isArray(imported.announcements)
        ? imported.announcements
        : prev.announcements,
    }));
    showToast('Backup imepakiwa kikamilifu!');
  };

  return (
    <LanguageProvider>
      <ErrorBoundary>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <ReceiptModal
        doc={modalDoc}
        logo={state.logo}
        members={state.members}
        onClose={() => setModalDoc(null)}
      />
      <PoliciesModal
        activeTab={openPolicyTab}
        onChangeTab={setOpenPolicyTab}
        onClose={() => setOpenPolicyTab(null)}
      />

      {!currentMember && !activeLeader && (
        <LoginScreen
          members={state.members}
          logo={state.logo}
          onMemberLogin={(m, opts) => {
            setCurrentMemberId(m.id);
            setActiveLeaderId(null);
            setState((prev) => ({
              ...prev,
              auditLog: [
                {
                  id: Date.now() + Math.floor(Math.random() * 1000),
                  time: new Date().toLocaleString('sw-TZ'),
                  actor: `${m.name} (${m.id})`,
                  action: `Ameingia kwenye mfumo (${opts?.viaEmail ? 'Email' : 'Akaunti'}).`,
                },
                ...prev.auditLog,
              ].slice(0, 80),
            }));
            showToast(`Karibu, ${m.name}!`);
          }}
          onLeaderLogin={(l, opts) => {
            setActiveLeaderId(l.id);
            setCurrentMemberId(null);
            setState((prev) => ({
              ...prev,
              auditLog: [
                {
                  id: Date.now() + Math.floor(Math.random() * 1000),
                  time: new Date().toLocaleString('sw-TZ'),
                  actor: `${l.name} (${l.id})`,
                  action: `Kiongozi ameingia kwenye dashibodi (${opts?.viaEmail ? 'Email' : 'Akaunti'}).`,
                },
                ...prev.auditLog,
              ].slice(0, 80),
            }));
            showToast(`Karibu Kiongozi ${l.name}!`);
          }}
          onOpenPolicy={setOpenPolicyTab}
          onError={(msg) => showToast(msg, 'error')}
          onInfo={(msg) => showToast(msg, 'info')}
        />
      )}

      {currentMember && (
        <MemberPortal
          member={currentMember}
          state={state}
          unreadCount={unreadCount}
          onMarkAnnouncementsRead={markAnnouncementsRead}
          onLogout={handleLogout}
          onOpenDoc={setModalDoc}
          onOpenPolicy={setOpenPolicyTab}
          onUpdatePassport={handleUpdatePassport}
          onUpdateContact={handleUpdateContact}
          onChangePin={handleChangeMemberPin}
          onSubmitRequest={handleSubmitRequest}
          onToast={showToast}
        />
      )}

      {activeLeader && (
        <LeaderPortal
          leader={activeLeader}
          state={state}
          cloudUser={cloudUser}
          gmailConnected={gmailConnected}
          gmailConnecting={gmailConnecting}
          serverEmailStatus={serverEmailStatus}
          onConnectCloud={() => void handleConnectCloud({ preferCurrentEmail: false })}
          onConnectGmail={(preferCurrentEmail = true) =>
            handleConnectCloud({ preferCurrentEmail })
          }
          onGmailAuthLost={() => {
            clearGmailAccessToken();
            setGmailConnected(false);
          }}
          onDisconnectCloud={() => void handleDisconnectCloud()}
          onLogout={handleLogout}
          onOpenDoc={setModalDoc}
          onOpenPolicy={setOpenPolicyTab}
          onPublishAnnouncement={handlePublishAnnouncement}
          onUpdateAnnouncement={handleUpdateAnnouncement}
          onToggleAnnouncementPin={handleToggleAnnouncementPin}
          onDeleteAnnouncement={handleDeleteAnnouncement}
          onRecordPayment={handleRecordPayment}
          onUpdateMember={handleUpdateMember}
          onAddMember={handleAddMember}
          onRemoveMember={handleRemoveMember}
          onPromoteLeader={handlePromoteLeader}
          onDemoteLeader={handleDemoteLeader}
          onUpdateTransaction={handleUpdateTransaction}
          onDeleteTransaction={handleDeleteTransaction}
          onDeleteFeedEntry={handleDeleteFeedEntry}
          onUpdateRequest={handleUpdateRequest}
          onAddMinute={handleAddMinute}
          onDeleteMinute={handleDeleteMinute}
          onAddCalendar={handleAddCalendar}
          onDeleteCalendar={handleDeleteCalendar}
          onSaveConstitution={handleSaveConstitution}
          onChangeLeaderPin={handleChangeLeaderPin}
          onResetMemberPin={handleResetMemberPin}
          onImportJson={handleImportJson}
          onToast={showToast}
        />
      )}
      </ErrorBoundary>
    </LanguageProvider>
  );
}
