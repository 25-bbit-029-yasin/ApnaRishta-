import { useServerSync, cancelled } from './lib/useServerSync.js';
import { accountAction } from './lib/account.js';
import { word, marriageInfo } from './lib/words.js';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { StoryCards, AdminStories, storyFlags } from './stories.jsx';
import { Splash } from './splash.jsx';
import {
  Heart, Search, User, Shield, Globe, Bell, LogIn, UserPlus, LogOut,
  Check, X, Eye, EyeOff, MapPin, Briefcase, GraduationCap, Ruler,
  Calendar, Phone, Mail, Lock, Sparkles, Filter, RotateCcw, ChevronDown,
  ChevronRight, ChevronLeft, Star, AlertTriangle, CheckCircle2, Clock,
  Trash2, Edit3, Upload, Image as ImageIcon, Users, Award, FileText,
  HelpCircle, MessageSquare, Menu, MoreVertical, ExternalLink, Database, Server, Key,
  Bookmark, Share2, Home, Info, Send, SlidersHorizontal, Ban, Unlock,
  ShieldCheck, Activity, BarChart3, CheckCheck, Sparkle
} from 'lucide-react';

// ============================================================================
// 1. GEOGRAPHIC DATA: CASCADING COUNTRY -> STATE/PROVINCE -> CITIES
// ============================================================================
import { GEO_DATA, QUALIFICATIONS_LIST, HEIGHT_OPTIONS, LANGUAGES, TRANSLATIONS, getT, calculateAge, containsRestrictedContactInfo, } from './data.js';
import { SearchableSelect, BrandEmblem, GlassPopup, GlassSelect, useStableComponent, useSyncedState } from './components.jsx';
import { blockedInChat, suspicious } from './lib/chatGuard.js';
import { visibleTo, deleteForMe, deleteForEveryone } from './lib/chatDelete.js';
import { AdminLogin, AdminCredentials } from './admin.jsx';
import { AdminAlerts } from './alerts.jsx';
import { Photo, useImageGuard } from './photo.jsx';
import { MyStats } from './myStats.jsx';
import { playTone, useSoundUnlock } from './lib/sound.js';
import { recordView } from './lib/views.js';
import { VoiceNote } from './chatVoice.jsx';
import { useMailLinks } from './lib/mail.js';
import { AdminStats, FeaturedPanel } from './adminStats.jsx';
import { AdminChats } from './adminChats.jsx';
import { AiSettings } from './aiSettings.jsx';
import { aiBlocks, reportAttempt, adminAlerts } from './lib/aiApi.js';
import { CodeEntry } from './verify.jsx';
import { InfoPage, PageEditor } from './pages.jsx';
import { SiteSettings } from './siteSettings.jsx';
import { ContactSideDock, ScrollArrowButton, SiteLinks } from './siteLinks.jsx';
import { SITE_DEFAULTS, checkSite } from './lib/site.js';
import { label, heightLabel, fill } from './labels.js';
import { fetchProfiles, upsertProfile, fetchCustomPages, writeLocalPages, readLocalProfiles, writeLocalProfiles, LOCAL_PROFILES_KEY, fetchSite, writeLocalSite } from './lib/db.js';
import { startRegistration, resendCode, verifyRegistration, loginMember, logoutMember, restoreProfile, startReset, finishReset } from './lib/auth.js';
import { uploadPhoto } from './lib/storage.js';
import { supabase } from './lib/supabaseClient.js';
import { LOCAL_MODE } from './lib/config.js';
import { adminAction } from './lib/adminApi.js';

const BLANK_PHOTO = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#FFF1F5"/><g fill="#D9B4C2"><circle cx="50" cy="38" r="17"/><path d="M18 90c3-24 16-32 32-32s29 8 32 32z"/></g></svg>')}`;
const dropAutoPhoto = (input) => {
  const p = input && input.maritalStatus === 'Never Married' ? { ...input, maritalStatus: 'Single' } : input;
  return p;
};

const FIELD_LABELS = { firstName: 'fFirstName', lastName: 'fLastName', area: 'fArea', majorCourse: 'fMajorCourse', profession: 'fProfession', caste: 'fCaste', houseSize: 'fHouseSize', reference: 'fReference', aboutMe: 'fAboutMe', familyDetails: 'fFamilyDetails', partnerPreferences: 'fPartnerPref' };

// Keep the current page and the admin login across a browser refresh (this tab only)
const VIEW_KEY = 'apna_rishta_view_v1';
const ADMIN_KEY = 'apna_rishta_admin_session_v1';
const RESTORABLE_VIEWS = ['home', 'browse', 'stories', 'how', 'about', 'contact', 'legal', 'register', 'login', 'dashboard', 'profile-detail'];
const readSavedView = () => { try { return JSON.parse(sessionStorage.getItem(VIEW_KEY)) || {}; } catch { return {}; } };
const readSavedAdmin = () => {
  try {
    const a = JSON.parse(sessionStorage.getItem(ADMIN_KEY));
    return a && a.token ? a : null;
  } catch { return null; }
};
const clearSavedAdmin = () => { try { sessionStorage.removeItem(ADMIN_KEY); } catch {} };

export default function App() {
  // Language & Direction State (Default: English, LTR)
  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem('apna_rishta_lang') || 'en';
    } catch {
      return 'en';
    }
  });
  const [langDropdownOpen, setLangDropdownOpen] = useState(false);
  const [langSearch, setLangSearch] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const langButtonRef = useRef(null);

  // Navigation & Active View
  const [activeView, setActiveView] = useState(() => {
    if (window.location.hash === '#score-admin') return 'admin';
    const saved = readSavedView().view;
    return RESTORABLE_VIEWS.includes(saved) ? saved : 'home';
  }); // home | browse | profile-detail | register | login | dashboard | admin | about | how | contact | legal
  const [legalTab, setLegalTab] = useState(() => readSavedView().legalTab || 'privacy');
  const [selectedProfileId, setSelectedProfileId] = useState(() => readSavedView().profileId || null);
  const [authChecked, setAuthChecked] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Profiles: sample profiles until real members exist
  const [profiles, setProfiles] = useState(() => (LOCAL_MODE && readLocalProfiles()) || []);
  // Current Authenticated User (null = Public Visitor)
  const [currentUser, setCurrentUser] = useState(null);

  // refresh keeps the same page open
  useEffect(() => {
    if (activeView === 'admin') return;
    try { sessionStorage.setItem(VIEW_KEY, JSON.stringify({ view: activeView, legalTab, profileId: selectedProfileId })); } catch {}
  }, [activeView, legalTab, selectedProfileId]);
  // pages that need a signed-in member go home if nobody is signed in once the session check is done
  useEffect(() => {
    if (!authChecked || currentUser) return;
    setActiveView((v) => (v === 'dashboard' || v === 'profile-detail' ? 'home' : v));
  }, [authChecked]);

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      const list = await fetchProfiles();
      if (!cancelled && list.length) setProfiles(list.map(dropAutoPhoto));
    };
    const restore = async () => {
      const own = await restoreProfile().catch(() => null);
      if (cancelled) return;
      if (own && own.status === 'blocked') logoutMember();
      else if (own) setCurrentUser({ ...dropAutoPhoto(own), role: 'user' });
      setAuthChecked(true);
    };
    if (!LOCAL_MODE) refresh();
    restore();
    fetchCustomPages().then((pages) => { if (!cancelled && pages) setCustomPagesState(pages); });
    fetchSite().then((saved) => { if (!cancelled) setSite(saved); });
    const listener = supabase?.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setCurrentUser(null);
    });
    return () => {
      cancelled = true;
      listener?.data.subscription.unsubscribe();
    };
  }, []);

  // local test mode: keep profiles in the browser and share them between tabs
  useEffect(() => {
    if (LOCAL_MODE) writeLocalProfiles(profiles);
  }, [profiles]);
  useEffect(() => {
    if (!LOCAL_MODE) return undefined;
    const onStorage = (e) => {
      if (e.key !== LOCAL_PROFILES_KEY || !e.newValue) return;
      setProfiles((prev) => (JSON.stringify(prev) === e.newValue ? prev : JSON.parse(e.newValue)));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const [savedAdmin] = useState(readSavedAdmin);
  const [adminUnlocked, setAdminUnlocked] = useState(Boolean(savedAdmin));
  const [adminToken, setAdminToken] = useState(savedAdmin ? savedAdmin.token : null);
  const [adminName, setAdminName] = useState(savedAdmin ? savedAdmin.name || '' : '');
  const [customPages, setCustomPagesState] = useState({});
  const setCustomPages = (updater) => {
    setCustomPagesState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (LOCAL_MODE) writeLocalPages(next);
      else adminAction(adminToken, 'savePages', { pages: next }).then((r) => { if (r.error) notify(r.error, 'error'); });
      return next;
    });
  };
  const [site, setSite] = useState(SITE_DEFAULTS);
  const saveSite = async (input) => {
    const checked = checkSite(input);
    if (checked.error) return checked;
    if (LOCAL_MODE) {
      if (!writeLocalSite(checked.site)) return { error: 'Settings could not be saved.' };
    } else {
      const result = await adminAction(adminToken, 'saveSite', { site: checked.site });
      if (result.error) return result;
    }
    setSite(checked.site);
    return checked;
  };
  const [dashEditing, setDashEditing] = useState(false);
  // welcome screen once per visit (not on the admin page); a second one after login
  const [intro, setIntro] = useState(() => {
    if (window.location.hash === '#score-admin') return false;
    try { return !sessionStorage.getItem('apna_rishta_intro'); } catch { return true; }
  });
  const closeIntro = () => { try { sessionStorage.setItem('apna_rishta_intro', '1'); } catch {} setIntro(false); };
  const [greet, setGreet] = useState(null);
  const storyPeople = (where) => profiles.filter((p) => p.status === 'approved' && storyFlags(site, p)[where]);
  const deleteStoryProfile = async (p) => {
    if (!window.confirm(`Delete ${p.firstName} ${p.lastName} permanently?`)) return;
    const result = await adminAction(adminToken, 'delete', { profileId: p.id });
    if (result.error) return notify(result.error, 'error');
    setProfiles((prev) => prev.filter((x) => x.id !== p.id));
    const { [p.id]: removed, ...stories } = site.stories || {};
    saveSite({ ...site, stories });
  };
  const [loginPrefill, setLoginPrefill] = useState('');
  const [deletedMembers, setDeletedMembers] = useState([]);
  const [closing, setClosing] = useState(false); // the delete-account panel is open
  const [closePassword, setClosePassword] = useState('');
  const [accountBusy, setAccountBusy] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [adminTab, setAdminTab] = useState('dashboard');
  const [memberPage, setMemberPage] = useState(1);
  const threadRef = useRef(null);

  // Real-time Visitor & Platform Telemetry for Admin Portal

  // Interests, Favourites, Dual Notifications & In-App Chat Messages
  const [interests, setInterests] = useSyncedState('apna_rishta_interests_v1', [], LOCAL_MODE);

  const [favourites, setFavourites] = useSyncedState('apna_rishta_favs_v1', [], LOCAL_MODE);
  const [adminStats, setAdminStats] = useState([]); // filled from the server for the admin dashboard
  const [myStats, setMyStats] = useState([]); // visitors, interested and favourites of my own profile

  const [notifications, setNotifications] = useSyncedState('apna_rishta_notifications_v1', [], LOCAL_MODE);

  const [chatMessages, setChatMessages] = useSyncedState('apna_rishta_chat_v1', [], LOCAL_MODE);

  const [reports, setReports] = useState([]);

  const [auditLogs, setAuditLogs] = useState([]);

  // Quick-Access Side/Header Drawers (Favourites, Interests, Chat, Notifications)
  const [activeDrawer, setActiveDrawer] = useState(null); // null | 'favourites' | 'interests' | 'chat' | 'notifications'
  const [activeChatInterestId, setActiveChatInterestId] = useState('int-seed-2');
  const [chatInput, setChatInput] = useState('');
  const [, setChatPrivacyError] = useState(false);

  // Search & Filter State (Front & Center on Homepage)
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCountry, setFilterCountry] = useState('');
  const [filterState, setFilterState] = useState('');
  const [filterCity, setFilterCity] = useState('');
  const [filterQual, setFilterQual] = useState('');
  const [filterDegreeStatus, setFilterDegreeStatus] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterCaste, setFilterCaste] = useState('');
  const [filterMinAge, setFilterMinAge] = useState(18);
  const [filterMaxAge, setFilterMaxAge] = useState(45);
  const [sortBy, setSortBy] = useState('newest');
  const [visibleCount, setVisibleCount] = useState(8);

  // Modals & Toasts
  const [toast, setToast] = useState(null);
  const [loginGateModalOpen, setLoginGateModalOpen] = useState(false);
  const [reportModalProfile, setReportModalProfile] = useState(null);
  const [reportReason, setReportReason] = useState('');

  const currentLangObj = useMemo(
    () => LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0],
    [lang]
  );
  const t = useMemo(() => getT(lang), [lang]);
  const isRTL = currentLangObj.dir === 'rtl';

  useEffect(() => {
    try {
      localStorage.setItem('apna_rishta_lang', lang);
    } catch {}
    document.documentElement.dir = currentLangObj.dir;
    document.documentElement.lang = lang;
    document.title = activeView === 'admin' ? 'Admin Panel — Apna Rishta' : lang === 'ur' ? 'اپنا رشتہ' : 'Apna Rishta';
  }, [lang, currentLangObj, activeView]);

  // Profiles and the logged-in user are now written to Supabase at the exact
  // point they change (register, edit profile, admin actions, login) instead
  // of being bulk-synced here - see lib/db.js and lib/auth.js.

  // Visitor metrics: keep a local fallback copy too (so the admin dashboard
  // still has numbers to show instantly) and push to Supabase so every
  // visitor's counters are shared across everyone, not just their own browser.


  useImageGuard();
  useMailLinks(site.email);

  // live site: a member opened someone's profile
  useEffect(() => {
    if (LOCAL_MODE || activeView !== 'profile-detail' || !selectedProfileId || !currentUser?.id || selectedProfileId === currentUser.id) return;
    recordView(selectedProfileId).catch(() => {});
  }, [activeView, selectedProfileId, currentUser?.id]);

  // live site: count this visit once per browser session (the admin address is not counted)
  useEffect(() => {
    if (LOCAL_MODE || window.location.hash === '#score-admin') return;
    try {
      if (sessionStorage.getItem('apna_rishta_visit')) return;
      let id = localStorage.getItem('apna_rishta_visitor');
      if (!id) { id = `v-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`; localStorage.setItem('apna_rishta_visitor', id); }
      sessionStorage.setItem('apna_rishta_visit', '1');
      fetch('/api/social', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ visit: id }) }).catch(() => {});
    } catch {}
  }, []);

  // The owner's admin panel has no link anywhere; it opens from the address
  useEffect(() => {
    const checkHash = () => {
      if (window.location.hash === '#score-admin') {
        setActiveView('admin');
      } else {
        setActiveView((v) => (v === 'admin' ? 'home' : v));
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, []);

  useEffect(() => { if (activeView === 'stories' && site.showStories === false) setActiveView('home'); }, [activeView, site.showStories]);

  const notify = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4200);
  };

  // after a refresh, check the saved admin session is still valid; if it expired, ask to log in again
  useEffect(() => {
    if (!savedAdmin || LOCAL_MODE) return;
    adminAction(savedAdmin.token, 'list').then((r) => {
      if (r.error) {
        clearSavedAdmin();
        setAdminUnlocked(false);
        setAdminToken(null);
        notify('Admin session expired. Please log in again.', 'error');
      } else {
        setProfiles(r.profiles);
        setDeletedMembers(r.deleted || []);
      }
    });
  }, []);

  // ============================================================================
  // 9. STRICT GENDER-BASED PROFILE VISIBILITY ENGINE
  // ============================================================================

  const visibleApprovedProfiles = useMemo(() => {
    return profiles.filter((p) => {
      if (p.status !== 'approved') return false;
      if (currentUser && currentUser.role !== 'admin') {
        if (currentUser.gender === 'Male' && p.gender !== 'Female') return false;
        if (currentUser.gender === 'Female' && p.gender !== 'Male') return false;
      }
      return true;
    });
  }, [profiles, currentUser]);

  const doneLast = (list) => [...list].sort((a, b) => Number(Boolean(a.rishtaDone)) - Number(Boolean(b.rishtaDone)));
  const featuredProfiles = useMemo(
    () => doneLast(visibleApprovedProfiles.filter((p) => p.isFeatured)).slice(0, 4),
    [visibleApprovedProfiles]
  );

  const recentProfiles = useMemo(
    () => doneLast([...visibleApprovedProfiles].sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1))).slice(0, 4),
    [visibleApprovedProfiles]
  );

  const filteredBrowseProfiles = useMemo(() => {
    let list = visibleApprovedProfiles.filter((p) => {
      if (p.age < filterMinAge || p.age > filterMaxAge) return false;
      if (filterCountry && p.country !== filterCountry) return false;
      if (filterState && p.state !== filterState) return false;
      if (filterCity && p.city.toLowerCase() !== filterCity.toLowerCase()) return false;
      if (filterQual && !p.qualification.toLowerCase().includes(filterQual.toLowerCase())) return false;
      if (filterDegreeStatus && (p.degreeStatus || 'Completed') !== filterDegreeStatus) return false;
      if (filterStatus && p.maritalStatus !== filterStatus) return false;
      if (filterCaste && !p.caste.toLowerCase().includes(filterCaste.toLowerCase())) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${p.firstName} ${p.lastName} ${p.country} ${p.state} ${p.city} ${p.profession} ${p.qualification} ${p.degreeStatus || ''} ${p.majorCourse} ${p.caste} ${p.area}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'age-asc') list.sort((a, b) => a.age - b.age);
    else if (sortBy === 'age-desc') list.sort((a, b) => b.age - a.age);
    else list.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));

    return doneLast(list);
  }, [
    visibleApprovedProfiles,
    filterMinAge,
    filterMaxAge,
    filterCountry,
    filterState,
    filterCity,
    filterQual,
    filterDegreeStatus,
    filterStatus,
    filterCaste,
    searchQuery,
    sortBy,
  ]);

  const filterStateOptions = useMemo(
    () => (filterCountry ? Object.keys(GEO_DATA[filterCountry] || {}) : []),
    [filterCountry]
  );

  const filterCityOptions = useMemo(() => {
    if (filterCountry && filterState) {
      return GEO_DATA[filterCountry]?.[filterState] || [];
    }
    if (filterCountry) {
      return Object.values(GEO_DATA[filterCountry] || {}).flat();
    }
    return Array.from(new Set(profiles.map((p) => p.city))).sort();
  }, [filterCountry, filterState, profiles]);

  // ============================================================================
  // 10. ACTIONS: STRICT LOGIN GATE ON PROFILE VIEW, INTERESTS, FAVOURITES & CHAT
  // ============================================================================

  const handleOpenProfile = (profile) => {
    // STRICT RULE: Guests can filter/preview on homepage, but MUST log in to view full profiles
    if (!currentUser) {
      setLoginGateModalOpen(true);
      return;
    }

    if (
      currentUser.role !== 'admin' &&
      currentUser.id !== profile.id &&
      currentUser.gender === profile.gender
    ) {
      notify(
        t.msgOppositeOnly,
        'error'
      );
      return;
    }
    setSelectedProfileId(profile.id);
    setActiveView('profile-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getInterestRelation = (targetId) => {
    if (!currentUser) return null;
    return interests.find(
      (i) =>
        (i.senderId === currentUser.id && i.receiverId === targetId) ||
        (i.receiverId === currentUser.id && i.senderId === targetId)
    );
  };

  const toggleRishtaDone = async () => {
    let change;
    if (currentUser.rishtaDone) {
      if (currentUser.reopenRequest) { notify(word(lang, 'waiting')); return; }
      const reason = (window.prompt(word(lang, 'reason')) || '').trim();
      if (reason.length < 5) return;
      change = { reopenRequest: { reason: reason.slice(0, 500), at: Date.now() } };
    } else {
      if (!window.confirm(t.doneConfirm)) return;
      change = { rishtaDone: true, doneAt: Date.now(), reopenRequest: null };
    }
    const saved = await upsertProfile({ ...currentUser, ...change });
    if (!saved) { notify(t.serverError, 'error'); return; }
    setCurrentUser({ ...saved, role: 'user' });
    setProfiles((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
    notify(change.reopenRequest ? word(lang, 'sent') : t.msgUpdated);
  };

  const toggleActive = async () => {
    const off = currentUser.status !== 'deactivated';
    if (off && !window.confirm(word(lang, 'offConfirm'))) return;
    setAccountBusy(true);
    const result = await accountAction(off ? 'deactivate' : 'activate', currentUser.id);
    setAccountBusy(false);
    if (result.error) return notify(result.error, 'error');
    const status = off ? 'deactivated' : 'approved';
    setCurrentUser((u) => ({ ...u, status }));
    setProfiles((prev) => prev.map((p) => (p.id === currentUser.id ? { ...p, status } : p)));
    notify(word(lang, off ? 'offDone' : 'onDone'));
  };

  const deleteAccount = async (e) => {
    e.preventDefault();
    setAccountBusy(true);
    const result = await accountAction('delete', currentUser.id, closePassword);
    setAccountBusy(false);
    if (result.error) return notify(result.error === 'wrongPassword' ? t.errWrongPass : result.error, 'error');
    const gone = currentUser.id;
    await logoutMember();
    setClosing(false);
    setClosePassword('');
    setCurrentUser(null);
    setProfiles((prev) => prev.filter((p) => p.id !== gone));
    setActiveView('home');
    notify(word(lang, 'deleted'));
  };

  // the ready-made first message is shown in the reader's own language
  const interestText = (message) => (/^(Assalam-o-Alaikum [^,]*, I would like to connect|Hi, I would like to connect)/.test(message || '') ? t.interestMsg : message);

  const handleSendInterest = (targetProfile) => {
    if (!currentUser) {
      setLoginGateModalOpen(true);
      return;
    }
    if (currentUser.gender === targetProfile.gender) {
      notify(t.msgOppositeOnly, 'error');
      return;
    }
    const existing = getInterestRelation(targetProfile.id);
    if (existing) {
      notify(
        t.msgAlreadyInterest
      );
      return;
    }

    const newInt = {
      id: `int-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      senderId: currentUser.id,
      receiverId: targetProfile.id,
      status: 'pending',
      directContactUnlocked: false,
      createdAt: new Date().toISOString().split('T')[0],
      message: 'Hi, I would like to connect our family via Apna Rishta.',
    };
    setInterests((prev) => [newInt, ...prev]);

    // Dual Notifications: One for Receiver AND One Confirmation for Sender
    const nowTime = 'Just now';
    setNotifications((prev) => [
      {
        id: `notif-recv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        userId: targetProfile.id,
        titleEn: 'New Marriage Interest Received',
        titleUr: 'نیا رشتہ موصول ہوا ہے',
        bodyEn: `${currentUser.firstName} ${currentUser.lastName} (${currentUser.city}) sent you a marriage interest.`,
        bodyUr: `${currentUser.firstName} ${currentUser.lastName} (${currentUser.city}) نے آپ کو رشتے کی درخواست بھیجی ہے۔`,
        read: false,
        time: nowTime,
      },
      {
        id: `notif-send-${Date.now() + 1}-${Math.random().toString(36).slice(2, 8)}`,
        userId: currentUser.id,
        titleEn: 'Marriage Interest Sent',
        titleUr: 'رشتے کی درخواست بھیج دی گئی',
        bodyEn: `Your interest was delivered to ${targetProfile.firstName} ${targetProfile.lastName}. You will be notified once accepted.`,
        bodyUr: `آپ کی درخواست ${targetProfile.firstName} ${targetProfile.lastName} کو بھیج دی گئی ہے۔ منظوری پر آپ کو مطلع کیا جائے گا۔`,
        read: false,
        time: nowTime,
      },
      ...prev,
    ]);

    notify(
      fill(t.msgInterestSent, targetProfile.firstName)
    );
  };

  const handleInterestAction = (interestId, newStatus) => {
    const targetInterest = interests.find((i) => i.id === interestId);
    if (!targetInterest) return;

    if (newStatus === 'withdrawn') {
      if (!LOCAL_MODE) cancelled.add(interestId);
      setInterests((prev) => prev.filter((i) => i.id !== interestId));
      notify(t.msgWithdrawn);
      return;
    }

    setInterests((prev) =>
      prev.map((i) => (i.id === interestId ? { ...i, status: newStatus } : i))
    );

    const sender = profiles.find((p) => p.id === targetInterest.senderId);
    const receiver = profiles.find((p) => p.id === targetInterest.receiverId);

    if (newStatus === 'accepted' && sender && receiver) {
      setNotifications((prev) => [
        {
          id: `notif-acc-1-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          userId: sender.id,
          titleEn: 'Interest Accepted — Private Chat Unlocked!',
          titleUr: 'رشتہ قبول کر لیا گیا — نجی چیٹ کھل گئی!',
          bodyEn: `${receiver.firstName} ${receiver.lastName} accepted your interest. Open Chat to converse privately.`,
          bodyUr: `${receiver.firstName} ${receiver.lastName} نے آپ کا رشتہ قبول کر لیا ہے۔ اب آپ نجی چیٹ کر سکتے ہیں۔`,
          read: false,
          time: 'Just now',
        },
        {
          id: `notif-acc-2-${Date.now() + 1}-${Math.random().toString(36).slice(2, 8)}`,
          userId: receiver.id,
          titleEn: 'Connection Confirmed',
          titleUr: 'باہمی رابطہ بحال ہو گیا',
          bodyEn: `You accepted ${sender.firstName} ${sender.lastName}'s interest. Private chat is now open.`,
          bodyUr: `آپ نے ${sender.firstName} ${sender.lastName} کا رشتہ قبول کر لیا ہے۔ اب نجی چیٹ کھل گئی ہے۔`,
          read: false,
          time: 'Just now',
        },
        ...prev,
      ]);

      setActiveChatInterestId(interestId);
      setActiveDrawer('chat');
      notify(
        t.msgAccepted
      );
    } else {
      notify(t.msgDeclined);
    }
  };

  const toggleFavourite = (profileId) => {
    if (!currentUser) {
      setLoginGateModalOpen(true);
      return;
    }
    setFavourites((prev) => {
      const exists = prev.includes(profileId);
      notify(
        exists ? t.msgFavRemoved : t.msgFavAdded
      );
      return exists ? prev.filter((id) => id !== profileId) : [...prev, profileId];
    });
  };

  const [alerts, setAlerts] = useSyncedState('apna_rishta_alerts_v1', []);
  const [chatBans, setChatBans] = useSyncedState('apna_rishta_chat_bans_v1', [], LOCAL_MODE);
  const [chatLog, setChatLog] = useSyncedState('apna_rishta_chat_admin_log_v1', [], LOCAL_MODE);

  // live site: interests, chat, notifications and reports are shared through the server
  const syncAs = LOCAL_MODE ? '' : activeView === 'admin' ? (adminUnlocked && adminToken ? 'admin' : '') : (currentUser?.id || '');
  useServerSync(syncAs, adminToken, {
    interests: [interests, setInterests], messages: [chatMessages, setChatMessages], notifications: [notifications, setNotifications],
    reports: [reports, setReports], chatLog: [chatLog, setChatLog], chatBans: [chatBans, setChatBans],
    favourites: [favourites, setFavourites], stats: [adminStats, setAdminStats], mine: [myStats, setMyStats],
  }, (what) => {
    if (what.includes('message')) notify(t.chatBlockedWarning, 'error');
    if (what.includes('account')) notify('Another account is signed in on this browser. Refresh this page. Use a separate browser for each account.', 'error');
  });

  // live site: alerts are kept on the server, so the admin sees them from any device
  useEffect(() => {
    if (LOCAL_MODE || adminTab !== 'alerts' || !adminToken) return;
    const load = () => adminAlerts(adminToken).then((r) => r.alerts && setAlerts(r.alerts));
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [adminTab, adminToken]);
  const dismissAlert = (id) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
    if (!LOCAL_MODE) adminAlerts(adminToken, id);
  };

  // a member suspended while logged in is signed out at once
  useEffect(() => {
    if (currentUser && profiles.some((p) => p.id === currentUser.id && p.status === 'blocked')) {
      logoutMember();
      setCurrentUser(null);
      setActiveDrawer(null);
      setActiveView((v) => (v === 'admin' ? v : 'home'));
    }
  }, [profiles, currentUser]);

  const toggleFeatured = async (p) => {
    const featured = !p.isFeatured;
    const result = await adminAction(adminToken, 'feature', { profileId: p.id, featured });
    if (result.error) return notify(result.error, 'error');
    setProfiles((prev) => prev.map((item) => (item.id === p.id ? { ...item, isFeatured: featured } : item)));
    notify(featured ? `${p.firstName} is now featured on the home page.` : `${p.firstName} removed from featured.`);
  };

  const handleAlertAction = async (alert, kind) => {
    const id = alert.fromId;
    if (kind === 'suspend') {
      const result = await adminAction(adminToken, 'block', { profileId: id });
      if (result.error) return notify(result.error, 'error');
      setProfiles((prev) => prev.map((p) => (p.id === id ? { ...p, status: 'blocked' } : p)));
    }
    if (kind === 'ban') setChatBans((prev) => (prev.includes(id) ? prev : [...prev, id]));
    if (kind !== 'suspend') {
      const warn = kind === 'warn';
      setNotifications((prev) => [{
        id: `notif-admin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        userId: id,
        titleEn: warn ? 'Warning from admin' : 'Your chat has been closed',
        titleUr: warn ? 'ایڈمن کی طرف سے وارننگ' : 'آپ کی چیٹ بند کر دی گئی ہے',
        bodyEn: 'Sharing numbers, links or social IDs in chat is not allowed.',
        bodyUr: 'چیٹ میں نمبر، لنک یا سوشل آئی ڈی بھیجنا منع ہے۔',
        read: false,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }, ...prev]);
    }
    dismissAlert(alert.id);
    notify('Action applied.');
  };

  // Gemini and the rules also check what members write on their profile
  const watchProfile = async (p) => {
    for (const [key, value] of Object.entries(p)) {
      if (typeof value !== 'string' || value.length < 20 || /email|mobile|phone|password|photo|url|id$|At$/i.test(key)) continue;
      let bad = blockedInChat(value);
      if (!bad) try { bad = await aiBlocks(value, []); } catch {}
      if (!bad) continue;
      reportAttempt(value, '').catch(() => {});
      setAlerts((prev) => [{ id: `alert-${Date.now()}-${key}`, fromId: p.id, fromName: `${p.firstName} ${p.lastName}`, toId: '', toName: 'Profile page', text: value, at: new Date().toISOString() }, ...prev]);
    }
  };

  const sendingRef = useRef(false);
  const [editing, setEditing] = useState(null); // my own message being corrected
  const [replying, setReplying] = useState(null); // the message being answered
  const chatBox = useRef(null);
  const swipe = useRef(null);
  const replyWords = lang === 'ur' ? { reply: 'جواب دیں', to: 'کا جواب', you: 'آپ' } : lang === 'hi' ? { reply: 'जवाब दें', to: 'को जवाब', you: 'आप' } : { reply: 'Reply', to: 'Replying to', you: 'You' };
  const quoteText = (m) => (!m || m.deleted ? t.msgWasDeleted : m.voice ? '🎤 Voice message' : m.text);
  const startReply = (id) => {
    if (editing) { setEditing(null); setChatInput(''); }
    setReplying(id);
    chatBox.current?.focus();
  };
  const showOriginal = (id) => {
    const row = threadRef.current?.querySelector(`[data-msg="${id}"]`);
    if (!row) return;
    row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    row.classList.add('msg-flash');
    setTimeout(() => row.classList.remove('msg-flash'), 1200);
  };
  const sentAt = (m) => Number(String(m.id).split('-')[1]) || 0;
  const canEdit = (m) => m.senderId === currentUser?.id && !m.deleted && !m.voice && !m.editedByAdmin && Date.now() - sentAt(m) < 24 * 60 * 60 * 1000;


  const handleSendChatMessage = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || !currentUser || !activeChatInterestId) return;

    const activeRel = interests.find((i) => i.id === activeChatInterestId);
    if (!activeRel || activeRel.status !== 'accepted') return;

    if (chatBans.includes(currentUser.id)) {
      notify(lang === 'ur' ? 'ایڈمن نے آپ کی چیٹ بند کر دی ہے۔' : 'Admin has closed your chat.', 'error');
      return;
    }

    // Enforce Contact & Social Media Privacy Shield unless Direct Contact is unlocked
    if (sendingRef.current) return;
    const draft = chatInput;
    const target = editing && chatMessages.find((m) => m.id === editing && m.interestId === activeRel.id && canEdit(m));
    const recent = chatMessages.filter((m) => m.interestId === activeRel.id && m.senderId === currentUser.id && m.id !== target?.id).slice(-6).map((m) => m.guardText ?? m.text);
    let blocked = blockedInChat(draft, recent);
    // only doubtful messages wait for the AI; ordinary ones go at once
    if (!blocked && suspicious([...recent.slice(-2), draft].join(' '))) {
      sendingRef.current = true;
      try { blocked = await aiBlocks(draft.trim(), recent); } catch {} finally { sendingRef.current = false; }
    }

    if (blocked) {
      reportAttempt(draft.trim(), activeRel.senderId === currentUser.id ? activeRel.receiverId : activeRel.senderId).catch(() => {});
      setChatPrivacyError(true);
      const toId = activeRel.senderId === currentUser.id ? activeRel.receiverId : activeRel.senderId;
      const to = profiles.find((p) => p.id === toId);
      setAlerts((prev) => [{
        id: `alert-${Date.now()}`,
        fromId: currentUser.id,
        fromName: `${currentUser.firstName} ${currentUser.lastName}`,
        toId,
        toName: to ? `${to.firstName} ${to.lastName}` : toId,
        text: chatInput.trim(),
        at: new Date().toISOString(),
      }, ...prev]);
      notify(t.chatBlockedWarning, 'error');
      return;
    }

    setChatPrivacyError(false);
    if (target) {
      const text = draft.trim();
      if (text !== target.text) setChatMessages((prev) => prev.map((m) => (m.id === target.id ? { ...m, text, edited: true, editedAt: Date.now(), originalText: m.originalText ?? m.text } : m)));
      setEditing(null);
      setChatInput('');
      return;
    }
    if (editing) setEditing(null);
    const replyTo = replying && chatMessages.some((m) => m.id === replying && m.interestId === activeRel.id) ? replying : null;
    setReplying(null);
    playTone('sent');
    setChatMessages((prev) => [
      ...prev,
      {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        interestId: activeRel.id,
        senderId: currentUser.id,
        status: 'sent',
        text: chatInput.trim(),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        ...(replyTo && { replyTo }),
      },
    ]);
    setChatInput((v) => (v === draft ? '' : v));
  };

  const submitReport = () => {
    if (!reportReason.trim() || !reportModalProfile) return;
    setReports((prev) => [
      {
        id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        reporterName: currentUser ? `${currentUser.firstName} ${currentUser.lastName}` : 'Public Visitor',
        targetProfileId: reportModalProfile.id,
        targetName: `${reportModalProfile.firstName} ${reportModalProfile.lastName}`,
        reason: reportReason,
        status: 'open',
        createdAt: new Date().toISOString().split('T')[0],
      },
      ...prev,
    ]);
    setAuditLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        action: `Profile Reported: ${reportModalProfile.firstName} ${reportModalProfile.lastName}`,
        actor: currentUser ? currentUser.email : 'Visitor',
        time: 'Just now',
      },
      ...prev,
    ]);
    setReportModalProfile(null);
    setReportReason('');
    notify(
      t.msgReportThanks
    );
  };

  // ============================================================================
  // 11. SUB-COMPONENTS: PROFILE CARD (CLEAN — LOGIN-GATED)
  // ============================================================================

  const ProfileCard = useStableComponent(({ profile }) => {
    const relation = getInterestRelation(profile.id);
    const isFav = favourites.includes(profile.id);

    return (
      <div
        onClick={() => handleOpenProfile(profile)}
        className="group relative bg-white border border-[#F3E5EB] rounded-2xl overflow-hidden shadow-[0_8px_30px_rgba(73,59,66,0.05)] hover:shadow-[0_14px_38px_rgba(232,201,213,0.45)] transition-all duration-300 flex flex-col cursor-pointer"
      >
        <div className="relative h-64 w-full overflow-hidden bg-[#FFF1F5]">
          <Photo
            src={profile.photoUrl || BLANK_PHOTO}
            alt={`${profile.firstName} ${profile.lastName}`}
            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#493B42]/75 via-transparent to-transparent" />

          <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2">
            <div className="flex flex-col items-start gap-1">
              {profile.isFeatured && (
                <span data-featured-badge className="px-3 py-1 text-[11px] font-bold rounded-full bg-amber-400 text-[#3B2331] shadow">
                  ★ {lang === 'ur' ? 'نمایاں' : lang === 'hi' ? 'फ़ीचर्ड' : 'Featured'}
                </span>
              )}
              {profile.rishtaDone && (
                <span data-done className="px-3 py-1 text-[11px] font-bold rounded-full bg-emerald-600 text-white flex items-center gap-1 shadow">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {t.doneBadge}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleFavourite(profile.id);
              }}
              aria-label="Save to favourites"
              className={`p-2 rounded-full border transition shadow-xs ${
                isFav
                  ? 'bg-[#E8C9D5] border-[#493B42]/20 text-[#493B42]'
                  : 'bg-white border-[#F3E5EB] text-[#493B42]/70 hover:bg-[#FFF1F5]'
              }`}
            >
              <Heart className={`w-4 h-4 ${isFav ? 'fill-[#493B42]' : ''}`} />
            </button>
          </div>

          <div className="absolute bottom-3 inset-x-4 text-white">
            <div className="flex items-center gap-1.5">
              <h3 className="text-lg font-semibold tracking-tight truncate">
                {profile.firstName} {profile.lastName}
              </h3>
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            </div>
            <p className="text-xs text-white/95 flex items-center gap-2 mt-0.5">
              <span>{profile.age} {t.years}</span>
              <span>•</span>
              <span>{heightLabel(t, profile.height)}</span>
              <span>•</span>
              <span>{(profile.maritalStatus === 'Married' ? word(lang, 'married') : label(t, profile.maritalStatus))}</span>
            </p>
          </div>
        </div>

        <div className="p-4 flex-1 flex flex-col justify-between space-y-3 text-sm text-[#493B42] bg-white">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-[#493B42]/80">
              <MapPin className="w-3.5 h-3.5 text-[#493B42]/60 shrink-0" />
              <span className="truncate">{profile.city}, {profile.country} ({profile.caste})</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#493B42]/80">
              <GraduationCap className="w-3.5 h-3.5 text-[#493B42]/60 shrink-0" />
              <span className="truncate">
                {label(t, profile.qualification)}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#493B42]/80">
              <Briefcase className="w-3.5 h-3.5 text-[#493B42]/60 shrink-0" />
              <span className="truncate">{profile.profession}</span>
            </div>
            <p data-edu className="text-[11px] text-end text-[#493B42]/65">
              {t.fDegreeStatus}: <b className="text-[#493B42]">{profile.degreeStatus === 'Continuing' ? t.continuingStatus : t.completedStatus}</b>
            </p>
          </div>

          <div className="pt-2 border-t border-[#F3E5EB] grid grid-cols-2 gap-2" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => handleOpenProfile(profile)}
              className="px-3 py-2 rounded-xl text-xs font-medium bg-[#FFF1F5] hover:bg-[#E8C9D5]/60 text-[#493B42] border border-[#F3E5EB] transition flex items-center justify-center gap-1.5"
            >
              {currentUser ? <Eye className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{t.viewProfile}</span>
            </button>

            {relation ? (
              <button
                type="button"
                onClick={() => {
                  if (relation.status === 'accepted') {
                    setActiveChatInterestId(relation.id);
                    setActiveDrawer('chat');
                  } else {
                    handleOpenProfile(profile);
                  }
                }}
                className="px-3 py-2 rounded-xl text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center justify-center gap-1.5"
              >
                {relation.status === 'accepted' ? (
                  <>
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span className="truncate">{t.interestAccepted}</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span className="truncate">{t.interestSent}</span>
                  </>
                )}
              </button>
            ) : profile.rishtaDone ? (
              <span className="px-2 py-2 rounded-xl text-xs font-semibold text-center bg-emerald-50 text-emerald-800">{t.doneBadge}</span>
            ) : (
              <button
                type="button"
                onClick={() => handleSendInterest(profile)}
                className="px-3 py-2 rounded-xl text-xs font-semibold bg-[#E8C9D5] hover:bg-[#dfb6c6] text-[#493B42] transition flex items-center justify-center gap-1.5 shadow-xs"
              >
                <Heart className="w-3.5 h-3.5" />
                <span className="truncate">{currentUser ? t.sendInterest : t.loginToConnect}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  });

  // ============================================================================
  // 12. COMPLETE REGISTRATION & PROFILE FORM (ALL IMAGE FORMATS UP TO 10MB, DIRECT SUBMIT)
  // ============================================================================

  const RegistrationOrEditForm = useStableComponent(({ mode = 'register' }) => {
    const existing = mode === 'edit' && currentUser ? currentUser : null;
    const [form, setForm] = useState({
      gender: existing?.gender || 'Female',
      firstName: existing?.firstName || '',
      lastName: existing?.lastName || '',
      dob: existing?.dob || '1999-05-15',
      country: existing?.country || 'Pakistan',
      state: existing?.state || 'Punjab',
      city: existing?.city || 'Lahore',
      residenceStatus: existing?.residenceStatus || 'Own House',
      area: existing?.area || '',
      maritalStatus: existing?.maritalStatus || 'Single',
      mobile: existing?.mobile || '',
      email: existing?.email || '',
      majorCourse: existing?.majorCourse || '',
      qualification: existing?.qualification || 'Bachelors (BA / BSc / BS / BBA)',
      degreeStatus: existing?.degreeStatus || 'Completed',
      profession: existing?.profession || '',
      monthlyIncome: existing?.monthlyIncome || '',
      religion: existing?.religion || 'Islam (Sunni)',
      caste: existing?.caste || '',
      height: existing?.height || "5.5 ft (5'5\")",
      password: '',
      profileVisibility: existing?.profileVisibility || 'Public Approved Members',
      houseSize: existing?.houseSize || '',
      reference: existing?.reference || '',
      aboutMe: existing?.aboutMe || '',
      familyDetails: existing?.familyDetails || '',
      partnerPreferences: existing?.partnerPreferences || '',
      photoUrl: existing?.photoUrl || '',
      acceptedTerms: true,
    });

    const [errors, setErrors] = useState({});
    const [photoMeta, setPhotoMeta] = useState(null);
    const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
    const fileInputRef = useRef(null);

    const computedAge = useMemo(() => calculateAge(form.dob), [form.dob]);

    const countryOptions = useMemo(() => Object.keys(GEO_DATA), []);
    const stateOptions = useMemo(
      () => Object.keys(GEO_DATA[form.country] || {}),
      [form.country]
    );
    const cityOptions = useMemo(
      () => GEO_DATA[form.country]?.[form.state] || [],
      [form.country, form.state]
    );

    const handleCountryChange = (newCountry) => {
      const nextStates = Object.keys(GEO_DATA[newCountry] || {});
      const firstState = nextStates[0] || '';
      const firstCity = (GEO_DATA[newCountry]?.[firstState] || [])[0] || '';
      setForm((prev) => ({
        ...prev,
        country: newCountry,
        state: firstState,
        city: firstCity,
      }));
    };

    const handleStateChange = (newState) => {
      const firstCity = (GEO_DATA[form.country]?.[newState] || [])[0] || '';
      setForm((prev) => ({
        ...prev,
        state: newState,
        city: firstCity,
      }));
    };

    // Universal Image Processor: Accepts ANY image type up to 10 MB reliably & compresses for storage
    const processImageFile = (file) => {
      if (!file) return;
      const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
      if (file.size > MAX_BYTES) {
        notify(
          t.errPhotoSize,
          'error'
        );
        return;
      }

      const sizeInMB = (file.size / (1024 * 1024)).toFixed(2);
      setPhotoMeta({ name: file.name, sizeMB: sizeInMB });

      const reader = new FileReader();
      reader.onload = () => {
        const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!rawDataUrl) return;

        // Immediately show the raw image preview
        setForm((prev) => ({ ...prev, photoUrl: rawDataUrl }));

        // Optimize image dimensions/quality via HTML5 Canvas so it never overflows browser storage
        const img = new Image();
        img.onload = () => {
          try {
            const MAX_DIM = 800;
            let width = img.width;
            let height = img.height;
            if (width > MAX_DIM || height > MAX_DIM) {
              if (width > height) {
                height = Math.round((height * MAX_DIM) / width);
                width = MAX_DIM;
              } else {
                width = Math.round((width * MAX_DIM) / height);
                height = MAX_DIM;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, width, height);
              const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
              if (compressedDataUrl && compressedDataUrl.length > 50) {
                // Show the compressed preview immediately...
                setForm((prev) => ({ ...prev, photoUrl: compressedDataUrl }));
              }
            }
          } catch {
            // Keep rawDataUrl if canvas conversion isn't supported for exotic formats (e.g., SVG)
          }
        };
        img.onerror = () => {
          setForm((prev) => ({ ...prev, photoUrl: '' }));
          setPhotoMeta(null);
          notify(t.errPhotoOpen, 'error');
        };
        img.src = rawDataUrl;

        notify(
          t.msgPhotoOk
        );
      };
      reader.onerror = () => {
        notify(
          t.errPhotoRead,
          'error'
        );
      };
      reader.readAsDataURL(file);
    };

    const handlePhotoInputChange = (e) => {
      const file = e.target.files?.[0];
      if (file) {
        processImageFile(file);
      }
      e.target.value = '';
    };

    const validate = () => {
      // the second-marriage category is for men only
      delete form.nikahType;
      if (form.gender !== 'Male' && form.maritalStatus === 'Married') form.maritalStatus = 'Single';
      if (form.gender === 'Male' && form.maritalStatus === 'Khula') form.maritalStatus = 'Divorced';
      if (form.gender !== 'Male' || form.maritalStatus === 'Single') { delete form.marriages; delete form.wives; }
      else {
        form.marriages = form.marriages || '1';
        if (form.maritalStatus === 'Married') form.wives = form.wives || '1'; else delete form.wives;
      }
      const e = {};
      const requiredKeys = [
        'gender', 'firstName', 'lastName', 'dob', 'country', 'state', 'city',
        'residenceStatus', 'area', 'maritalStatus', 'mobile', 'email',
        'majorCourse', 'qualification', 'degreeStatus', 'profession', 'monthlyIncome',
        'religion', 'caste', 'height', 'profileVisibility'
      ];
      ['firstName', 'lastName', 'area', 'majorCourse', 'profession', 'caste', 'houseSize', 'reference', 'aboutMe', 'familyDetails', 'partnerPreferences'].forEach((k) => {
        if (containsRestrictedContactInfo(form[k])) e[k] = `${t.msgNoContact}: ${t[FIELD_LABELS[k]]}`;
      });
      if (/\d{10,}|0?3\d{2}[\s-]?\d{7}/.test(form.monthlyIncome || '')) e.monthlyIncome = `${t.msgNoContact}: ${t.fIncome}`;
      requiredKeys.forEach((k) => {
        if (!form[k] || String(form[k]).trim() === '') {
          e[k] = t.errRequired;
        }
      });
      if (mode === 'register' && (!form.password || form.password.length < 6)) {
        e.password = t.errPassMin;
      }
      if (computedAge < 18) {
        e.dob = t.errAge;
      }
      if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
        e.email = t.errEmail;
      }
      if (!form.acceptedTerms && mode === 'register') {
        e.acceptedTerms = t.errTerms;
      }
      const contact = Object.values(e).find((m) => String(m).startsWith(t.msgNoContact));
      if (contact) setTimeout(() => notify(contact, 'error'), 0);
      setErrors(e);
      return Object.keys(e).length === 0;
    };

    const [submitting, setSubmitting] = useState(false);
    const [verifying, setVerifying] = useState(null);

    const handleSubmit = async (ev) => {
      ev.preventDefault();
      if (!validate()) {
        notify(
          t.errFix,
          'error'
        );
        return;
      }
      if (mode === 'register') {
        setSubmitting(true);
        const result = await startRegistration(registrationData());
        setSubmitting(false);
        if (result.error === 'exists') { notify(t.emailExists, 'error'); return; }
        if (result.error) { notify(result.error === 'server' ? t.serverError : result.error, 'error'); return; }
        setVerifying({ testCode: result.code || '' });
        notify(t.codeSent);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (existing) {
        setSubmitting(true);
        const photo = form.photoUrl ? await uploadPhoto(form.photoUrl, form.firstName) : { url: '' };
        if (photo.error) notify(photo.error, 'error');
        const updated = { ...existing, ...form, photoUrl: photo.error ? existing.photoUrl : photo.url, age: computedAge };
        if (!LOCAL_MODE || !form.password) updated.password = LOCAL_MODE ? existing.password : undefined;
        const saved = await upsertProfile(updated);
        setSubmitting(false);
        if (!saved) { notify(t.serverError, 'error'); return; }
        setProfiles((prev) => prev.map((p) => (p.id === existing.id ? saved : p)));
        watchProfile(saved);
        setCurrentUser({ ...saved, role: 'user' });
        notify(t.msgUpdated);
        setDashEditing(false);
      }
    };

    const registrationData = () => ({
      ...form,
      email: form.email.trim().toLowerCase(),
      age: computedAge,
      isDemo: false,
      isFeatured: false,
      status: 'approved',
      createdAt: new Date().toISOString().split('T')[0],
    });

    const finishRegistration = async (code) => {
      const result = await verifyRegistration(registrationData(), code);
      if (result.error) { notify(result.error === 'code' ? t.codeWrong : t.serverError, 'error'); return; }
      const newProfile = result.profile;
      watchProfile(newProfile);
      setProfiles((prev) => [newProfile, ...prev]);
      setAuditLogs((prev) => [
        { id: `log-${Date.now()}`, action: `New Member Registered: ${newProfile.firstName} ${newProfile.lastName} (${newProfile.gender})`, actor: newProfile.email, time: 'Just now' },
        ...prev,
      ]);
      setLoginPrefill(newProfile.email);
      setActiveView('login');
      notify(result.photoError || t.verifiedMsg, result.photoError ? 'error' : 'success');
    };

    const inputClass =
      'w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E8C9D5] text-[#493B42] text-sm focus:outline-none focus:ring-2 focus:ring-[#E8C9D5]';
    const labelClass = 'block text-xs font-semibold text-[#493B42] mb-1.5';

    if (verifying) {
      return (
        <CodeEntry t={t} email={form.email.trim().toLowerCase()} testCode={verifying.testCode}
          onVerify={finishRegistration}
          onResend={async () => {
            const result = await resendCode(form.email);
            if (result.error) { notify(result.error === 'server' ? t.serverError : result.error, 'error'); return; }
            setVerifying({ testCode: result.code || '' });
            notify(t.codeSent);
          }} />
      );
    }

    return (
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="p-4 rounded-2xl bg-[#FFF1F5] border border-[#E8C9D5] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-[#493B42] text-base">
              {mode === 'register' ? t.formTitleRegister : t.formTitleEdit}
            </h3>
            <p className="text-xs text-[#493B42]/75 mt-0.5">{t.formSubtitle}</p>
          </div>
          <div className="px-3.5 py-1.5 rounded-full bg-white border border-[#E8C9D5] text-xs font-semibold text-[#493B42]">
            {t.calculatedAge}: {computedAge} {t.years} {computedAge < 18 && `(${t.mustBe18})`}
          </div>
        </div>

        {/* UNIVERSAL REAL IMAGE UPLOAD DROPZONE (ALL FORMATS UP TO 10 MB) */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingPhoto(true);
          }}
          onDragLeave={() => setIsDraggingPhoto(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingPhoto(false);
            const file = e.dataTransfer.files?.[0];
            processImageFile(file);
          }}
          className={`p-5 rounded-2xl border-2 border-dashed transition flex flex-col sm:flex-row items-center gap-4 ${
            isDraggingPhoto
              ? 'bg-[#FFF1F5] border-[#493B42]'
              : 'bg-white border-[#E8C9D5] hover:bg-[#FFFAFC]'
          }`}
        >
          <label
            htmlFor="apna-rishta-photo-upload"
            className="w-24 h-24 rounded-2xl bg-[#FFF1F5] border-2 border-[#E8C9D5] overflow-hidden flex items-center justify-center shrink-0 shadow-xs cursor-pointer"
          >
            {form.photoUrl ? (
              <Photo src={form.photoUrl} alt="Uploaded Preview" className="w-full h-full object-cover" />
            ) : (
              <ImageIcon className="w-9 h-9 text-[#493B42]/45" />
            )}
          </label>
          <label
            htmlFor="apna-rishta-photo-upload"
            className="flex-1 text-center sm:text-start space-y-1 cursor-pointer"
          >
            <h4 className="text-sm font-bold text-[#493B42]">{t.uploadPhotoTitle}</h4>
            <p className="text-xs text-[#493B42]/75">{t.uploadPhotoHint}</p>
            <p className="text-[11px] font-medium text-[#8C5869]">{t.dropZoneText}</p>
            {photoMeta && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" /> {photoMeta.name} ({photoMeta.sizeMB} MB)
              </span>
            )}
          </label>
          <label
            htmlFor="apna-rishta-photo-upload"
            className="px-4 py-2.5 rounded-xl bg-[#E8C9D5] hover:bg-[#dfb5c6] text-[#493B42] text-xs font-semibold flex items-center gap-2 shadow-xs shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{form.photoUrl ? t.changePhotoBtn : t.choosePhotoBtn}</span>
          </label>
          <input
            id="apna-rishta-photo-upload"
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoInputChange}
            className="sr-only"
          />
        </div>

        {/* ALL MANDATORY & OPTIONAL FIELDS FULLY LOCALIZED */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* 1. Gender* */}
          <div>
            <label className={labelClass}>1. {t.fGender} <span className="text-rose-600">*</span></label>
            <GlassSelect
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
              className={inputClass}
              disabled={mode === 'edit'}
            >
              <option value="Female">{t.optFemale}</option>
              <option value="Male">{t.optMale}</option>
            </GlassSelect>
          </div>

          {/* 2. First Name* */}
          <div>
            <label className={labelClass}>2. {t.fFirstName} <span className="text-rose-600">*</span></label>
            <input
              type="text"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              placeholder={t.phFirstName}
              className={inputClass}
            />
            {errors.firstName && <p className="text-[11px] text-rose-600 mt-1">{errors.firstName}</p>}
          </div>

          {/* 3. Last Name* */}
          <div>
            <label className={labelClass}>3. {t.fLastName} <span className="text-rose-600">*</span></label>
            <input
              type="text"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              placeholder={t.phLastName}
              className={inputClass}
            />
            {errors.lastName && <p className="text-[11px] text-rose-600 mt-1">{errors.lastName}</p>}
          </div>

          {/* 4. Date of Birth* */}
          <div>
            <label className={labelClass}>4. {t.fDob} <span className="text-rose-600">*</span></label>
            <input
              type="date"
              value={form.dob}
              onChange={(e) => setForm({ ...form, dob: e.target.value })}
              className={inputClass}
            />
            {errors.dob && <p className="text-[11px] text-rose-600 mt-1">{errors.dob}</p>}
          </div>

          {/* 5. Country* (Opaque Searchable Dropdown) */}
          <div>
            <label className={labelClass}>5. {t.fCountry} <span className="text-rose-600">*</span></label>
            <SearchableSelect
              options={countryOptions}
              value={form.country}
              onChange={handleCountryChange}
              searchPlaceholder={t.searchDropdownPlaceholder}
              noMatchText={t.noDropdownMatch}
            />
          </div>

          {/* 6. State / Province* (Opaque Cascading Searchable Dropdown) */}
          <div>
            <label className={labelClass}>6. {t.fState} <span className="text-rose-600">*</span></label>
            <SearchableSelect
              options={stateOptions}
              value={form.state}
              onChange={handleStateChange}
              searchPlaceholder={t.searchDropdownPlaceholder}
              noMatchText={t.noDropdownMatch}
            />
            {errors.state && <p className="text-[11px] text-rose-600 mt-1">{errors.state}</p>}
          </div>

          {/* 7. City* (Opaque Cascading Searchable Dropdown) */}
          <div>
            <label className={labelClass}>7. {t.fCity} <span className="text-rose-600">*</span></label>
            <SearchableSelect
              options={cityOptions}
              value={form.city}
              onChange={(val) => setForm({ ...form, city: val })}
              searchPlaceholder={t.searchDropdownPlaceholder}
              noMatchText={t.noDropdownMatch}
            />
            {errors.city && <p className="text-[11px] text-rose-600 mt-1">{errors.city}</p>}
          </div>

          {/* 8. Residence Status* */}
          <div>
            <label className={labelClass}>8. {t.fResidence} <span className="text-rose-600">*</span></label>
            <GlassSelect
              value={form.residenceStatus}
              onChange={(e) => setForm({ ...form, residenceStatus: e.target.value })}
              className={inputClass}
            >
              <option value="Own House">{t.optOwnHouse}</option>
              <option value="Family Joint House">{t.optJointHouse}</option>
              <option value="Rented">{t.optRented}</option>
              <option value="Overseas Residence">{t.optOverseas}</option>
            </GlassSelect>
          </div>

          {/* 9. Area* */}
          <div>
            <label className={labelClass}>9. {t.fArea} <span className="text-rose-600">*</span></label>
            <input
              type="text"
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
              placeholder={t.phArea}
              className={inputClass}
            />
            {errors.area && <p className="text-[11px] text-rose-600 mt-1">{errors.area}</p>}
          </div>

          {/* 10. Marital Status* */}
          <div>
            <label className={labelClass}>10. {t.fMarital} <span className="text-rose-600">*</span></label>
            <GlassSelect
              value={form.maritalStatus}
              onChange={(e) => setForm({ ...form, maritalStatus: e.target.value })}
              className={inputClass}
            >
              <option value="Single">{t.optNeverMarried}</option>
              <option value="Divorced">{t.optDivorced}</option>
              <option value="Widowed">{t.optWidowed}</option>
              {form.gender !== 'Male' && <option value="Khula">{t.optKhula}</option>}
              {form.gender === 'Male' && <option value="Married">{word(lang, 'married')}</option>}
            </GlassSelect>
            {form.gender === 'Male' && form.maritalStatus !== 'Single' && (
              <div className="mt-3 space-y-3" data-nikah>
                <div>
                  <label className={labelClass}>{word(lang, 'marriages')}</label>
                  <GlassSelect className={inputClass} value={form.marriages || '1'} onChange={(e) => setForm({ ...form, marriages: e.target.value })}>
                    {['1', '2', '3', '4+'].map((v) => <option key={v} value={v}>{v}</option>)}
                  </GlassSelect>
                </div>
                {form.maritalStatus === 'Married' && (
                  <div>
                    <label className={labelClass}>{word(lang, 'wives')}</label>
                    <GlassSelect className={inputClass} value={form.wives || '1'} onChange={(e) => setForm({ ...form, wives: e.target.value })}>
                      {['1', '2', '3'].map((v) => <option key={v} value={v}>{v}</option>)}
                    </GlassSelect>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 11. Mobile Number* */}
          <div>
            <label className={labelClass}>11. {t.fMobile} <span className="text-rose-600">*</span></label>
            <input
              type="tel"
              dir="ltr"
              value={form.mobile}
              onChange={(e) => setForm({ ...form, mobile: e.target.value })}
              placeholder={t.phMobile}
              className={inputClass}
            />
            {errors.mobile && <p className="text-[11px] text-rose-600 mt-1">{errors.mobile}</p>}
          </div>

          {/* 12. Email Address* */}
          <div>
            <label className={labelClass}>12. {t.fEmail} <span className="text-rose-600">*</span></label>
            <input
              type="email"
              dir="ltr"
              value={form.email}
              readOnly={mode === 'edit'}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder={t.phEmail}
              className={inputClass}
            />
            {errors.email && <p className="text-[11px] text-rose-600 mt-1">{errors.email}</p>}
          </div>

          {/* 13. Qualification* (Opaque Dropdown from Class 5 to PhD) */}
          <div>
            <label className={labelClass}>13. {t.fQualification} <span className="text-rose-600">*</span></label>
            <SearchableSelect
              options={QUALIFICATIONS_LIST.map((q) => ({
                value: q.value,
                label: label(t, q.value),
              }))}
              value={form.qualification}
              onChange={(val) => setForm({ ...form, qualification: val })}
              searchPlaceholder={t.searchDropdownPlaceholder}
              noMatchText={t.noDropdownMatch}
            />
          </div>

          {/* 14. Degree Status* (Completed vs Continuing) */}
          <div>
            <label className={labelClass}>14. {t.fDegreeStatus} <span className="text-rose-600">*</span></label>
            <GlassSelect
              value={form.degreeStatus}
              onChange={(e) => setForm({ ...form, degreeStatus: e.target.value })}
              className={inputClass}
            >
              <option value="Completed">{t.completedStatus}</option>
              <option value="Continuing">{t.continuingStatus}</option>
            </GlassSelect>
          </div>

          {/* 15. Major Course* */}
          <div>
            <label className={labelClass}>15. {t.fMajorCourse} <span className="text-rose-600">*</span></label>
            <input
              type="text"
              value={form.majorCourse}
              onChange={(e) => setForm({ ...form, majorCourse: e.target.value })}
              placeholder={t.phMajorCourse}
              className={inputClass}
            />
            {errors.majorCourse && <p className="text-[11px] text-rose-600 mt-1">{errors.majorCourse}</p>}
          </div>

          {/* 16. Post / Profession* */}
          <div>
            <label className={labelClass}>16. {t.fProfession} <span className="text-rose-600">*</span></label>
            <input
              type="text"
              value={form.profession}
              onChange={(e) => setForm({ ...form, profession: e.target.value })}
              placeholder={t.phProfession}
              className={inputClass}
            />
            {errors.profession && <p className="text-[11px] text-rose-600 mt-1">{errors.profession}</p>}
          </div>

          {/* 17. Monthly Income* */}
          <div>
            <label className={labelClass}>17. {t.fIncome} <span className="text-rose-600">*</span></label>
            <input
              type="text"
              value={form.monthlyIncome}
              onChange={(e) => setForm({ ...form, monthlyIncome: e.target.value })}
              placeholder={t.phIncome}
              className={inputClass}
            />
            {errors.monthlyIncome && <p className="text-[11px] text-rose-600 mt-1">{errors.monthlyIncome}</p>}
          </div>

          {/* 18. Religion* */}
          <div>
            <label className={labelClass}>18. {t.fReligion} <span className="text-rose-600">*</span></label>
            <GlassSelect
              value={form.religion}
              onChange={(e) => setForm({ ...form, religion: e.target.value })}
              className={inputClass}
            >
              <option value="Islam (Sunni)">{label(t, 'Islam (Sunni)')}</option>
              <option value="Islam (Shia)">{label(t, 'Islam (Shia)')}</option>
              <option value="Islam (Ahl-e-Hadith)">{label(t, 'Islam (Ahl-e-Hadith)')}</option>
              <option value="Islam">{label(t, 'Islam')}</option>
              <option value="Christianity">{label(t, 'Christianity')}</option>
              <option value="Hinduism">{label(t, 'Hinduism')}</option>
              <option value="Sikhism">{label(t, 'Sikhism')}</option>
              <option value="Other">{label(t, 'Other')}</option>
            </GlassSelect>
          </div>

          {/* 19. Caste* */}
          <div>
            <label className={labelClass}>19. {t.fCaste} <span className="text-rose-600">*</span></label>
            <input
              type="text"
              value={form.caste}
              onChange={(e) => setForm({ ...form, caste: e.target.value })}
              placeholder={t.phCaste}
              className={inputClass}
            />
            {errors.caste && <p className="text-[11px] text-rose-600 mt-1">{errors.caste}</p>}
          </div>

          {/* 20. Height* (Opaque Searchable Dropdown starting 3.0 ft) */}
          <div>
            <label className={labelClass}>20. {t.fHeight} <span className="text-rose-600">*</span></label>
            <SearchableSelect
              options={HEIGHT_OPTIONS.map((h) => ({
                value: h.value,
                label: heightLabel(t, h.value),
              }))}
              value={form.height}
              onChange={(val) => setForm({ ...form, height: val })}
              searchPlaceholder={t.searchDropdownPlaceholder}
              noMatchText={t.noDropdownMatch}
            />
          </div>

          {/* 21. Password* */}
          {mode === 'register' && (
            <div>
              <label className={labelClass}>21. {t.fPassword} <span className="text-rose-600">*</span></label>
              <input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder={t.phPassword}
                className={inputClass}
              />
              {errors.password && <p className="text-[11px] text-rose-600 mt-1">{errors.password}</p>}
            </div>
          )}

          {/* 22. Profile Visibility* */}
          <div>
            <label className={labelClass}>22. {t.fVisibility} <span className="text-rose-600">*</span></label>
            <GlassSelect
              value={form.profileVisibility}
              onChange={(e) => setForm({ ...form, profileVisibility: e.target.value })}
              className={inputClass}
            >
              <option value="Public Approved Members">{t.optVisPublic}</option>
              <option value="Verified Members Only">{t.optVisVerified}</option>
              <option value="Private / Hidden">{t.optVisPrivate}</option>
            </GlassSelect>
          </div>

          {/* Optional 1: House Size */}
          <div>
            <label className={labelClass}>{t.fHouseSize} <span className="text-[#493B42]/50 font-normal">{t.optionalTag}</span></label>
            <input
              type="text"
              value={form.houseSize}
              onChange={(e) => setForm({ ...form, houseSize: e.target.value })}
              placeholder={t.phHouseSize}
              className={inputClass}
            />
          </div>

          {/* Optional 2: Reference */}
          <div>
            <label className={labelClass}>{t.fReference} <span className="text-[#493B42]/50 font-normal">{t.optionalTag}</span></label>
            <input
              type="text"
              value={form.reference}
              onChange={(e) => setForm({ ...form, reference: e.target.value })}
              placeholder={t.phReference}
              className={inputClass}
            />
          </div>
        </div>

        {/* Narrative Bio & Family Details */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>{t.fAboutMe}</label>
            <textarea
              rows={3}
              value={form.aboutMe}
              onChange={(e) => setForm({ ...form, aboutMe: e.target.value })}
              placeholder={t.phAboutMe}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>{t.fFamilyDetails}</label>
            <textarea
              rows={3}
              value={form.familyDetails}
              onChange={(e) => setForm({ ...form, familyDetails: e.target.value })}
              placeholder={t.phFamilyDetails}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>{t.fPartnerPref}</label>
            <textarea
              rows={3}
              value={form.partnerPreferences}
              onChange={(e) => setForm({ ...form, partnerPreferences: e.target.value })}
              placeholder={t.phPartnerPref}
              className={inputClass}
            />
          </div>
        </div>

        {mode === 'register' && (
          <label className="flex items-center gap-2.5 text-xs text-[#493B42]">
            <input
              type="checkbox"
              checked={form.acceptedTerms}
              onChange={(e) => setForm({ ...form, acceptedTerms: e.target.checked })}
              className="rounded border-[#E8C9D5]"
            />
            <span>{t.termsCheck}</span>
          </label>
        )}

        <div className="flex justify-end gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="px-7 py-3 rounded-xl bg-[#E8C9D5] hover:bg-[#dfb5c6] text-[#493B42] font-bold text-sm shadow-md transition flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{submitting ? t.pleaseWait : mode === 'register' ? t.submitRegisterBtn : t.submitSaveBtn}</span>
          </button>
        </div>
      </form>
    );
  });

  // ============================================================================
  // 13. LOGIN & DIRECT FORGOT PASSWORD VIEW (EMAIL OR MOBILE + PASSWORD RESET)
  // ============================================================================

  const LoginAndRecoveryView = useStableComponent(() => {
    const [mode, setMode] = useState('login'); // 'login' | 'forgot' | 'reset' | 'unverified'
    const [identifier, setIdentifier] = useState(loginPrefill);
    const [password, setPassword] = useState('');
    const [showPass, setShowPass] = useState(false);
    const [recoveryTarget, setRecoveryTarget] = useState('');
    const [testCode, setTestCode] = useState('');
    const [busy, setBusy] = useState(false);

    const problem = (code) => ({
      noAccount: t.errNoAccount, suspended: t.errSuspended, wrongPassword: t.errWrongPass, code: t.codeWrong, server: t.serverError,
    }[code] || code);

    const handleLoginSubmit = async (e) => {
      e.preventDefault();
      setBusy(true);
      const result = await loginMember(identifier, password);
      setBusy(false);
      if (result.error === 'unverified') {
        setRecoveryTarget(result.email);
        const sent = await resendCode(result.email);
        setTestCode(sent.code || '');
        setMode('unverified');
        return;
      }
      if (result.error) return notify(problem(result.error), 'error');
      setLoginPrefill('');
      setCurrentUser({ ...result.profile, role: 'user' });
      setGreet(result.profile);
      setActiveView('home');
      window.scrollTo(0, 0);
      notify(fill(t.msgWelcomeBack, result.profile.firstName));
    };

    const sendResetCode = async (e) => {
      e?.preventDefault();
      setBusy(true);
      const result = await startReset(recoveryTarget);
      setBusy(false);
      if (result.error) return notify(problem(result.error), 'error');
      setTestCode(result.code || '');
      setMode('reset');
      notify(t.codeSent);
    };

    const completeReset = async (code, next, again) => {
      if (next.length < 6) return notify(t.errPassMin, 'error');
      if (next !== again) return notify(t.errMismatch, 'error');
      const result = await finishReset(recoveryTarget, code, next);
      if (result.error) return notify(problem(result.error), 'error');
      notify(t.msgPassChanged);
      setIdentifier(recoveryTarget);
      setPassword('');
      setMode('login');
    };

    const confirmLater = async (code) => {
      const result = await verifyRegistration({ email: recoveryTarget }, code);
      if (result.error) return notify(problem(result.error), 'error');
      notify(t.verifiedMsg);
      setMode('login');
    };

    return (
      <div className="max-w-md mx-auto px-4 py-14">
        <div className="p-8 rounded-3xl bg-white border border-[#E8C9D5] shadow-xl space-y-6">
          {mode === 'login' ? (
            <>
              <div className="text-center space-y-1.5">
                <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="Apna Rishta" className="w-20 h-20 mx-auto rounded-3xl shadow-[0_10px_24px_rgba(111,71,87,0.35)]" />
                <h1 className="text-2xl font-bold text-[#493B42] pt-1">{t.loginTitle}</h1>
                <p className="text-xs text-[#493B42]/70">{word(lang, 'loginHint')}</p>
              </div>

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">{t.fEmail}</label>
                  <input
                    type="email"
                    dir="ltr"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFAFC] border border-[#E8C9D5] text-sm focus:outline-none focus:ring-2 focus:ring-[#E8C9D5]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">{t.passwordLabel}</label>
                  <div className="relative">
                    <input
                      type={showPass ? 'text' : 'password'}
                      dir="ltr"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFAFC] border border-[#E8C9D5] text-sm focus:outline-none focus:ring-2 focus:ring-[#E8C9D5]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((s) => !s)}
                      className="absolute top-2.5 end-3 text-[#493B42]/60"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 rounded-xl bg-[#E8C9D5] hover:bg-[#dfb3c4] text-[#493B42] font-bold text-sm shadow-sm transition disabled:opacity-60"
                >
                  {busy ? t.pleaseWait : t.login}
                </button>
                <button type="button" onClick={() => setMode('forgot')} className="block mx-auto text-xs font-bold text-[#8C5869] hover:underline">
                  {t.forgotPasswordLink}
                </button>
              </form>

              <div className="pt-4 border-t border-[#F3E5EB] text-center text-xs text-[#493B42]/75">
                <span>{t.noAccountText} </span>
                <button
                  type="button"
                  onClick={() => setActiveView('register')}
                  className="font-bold text-[#493B42] underline"
                >
                  {t.registerNowLink}
                </button>
              </div>
            </>
          ) : mode === 'forgot' ? (
            <>
              <div className="text-center space-y-1.5">
                <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="Apna Rishta" className="w-20 h-20 mx-auto rounded-3xl shadow-[0_10px_24px_rgba(111,71,87,0.35)]" />
                <h1 className="text-xl font-bold text-[#493B42] pt-1">{t.forgotTitle}</h1>
                <p className="text-xs text-[#493B42]/70">{t.forgotEmailDesc}</p>
              </div>
              <form onSubmit={sendResetCode} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">{t.fEmail}</label>
                  <input type="email" dir="ltr" required value={recoveryTarget} onChange={(e) => setRecoveryTarget(e.target.value)} placeholder="name@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFAFC] border border-[#E8C9D5] text-sm" />
                </div>
                <button type="submit" disabled={busy} className="w-full py-3 rounded-xl bg-[#E8C9D5] hover:bg-[#dfb3c4] text-[#493B42] font-bold text-sm disabled:opacity-60">
                  {busy ? t.pleaseWait : t.sendCodeBtn}
                </button>
              </form>
              <button type="button" onClick={() => setMode('login')} className="w-full text-center text-xs font-semibold text-[#493B42]/75 hover:text-[#493B42] underline">
                {t.backToLoginBtn}
              </button>
            </>
          ) : (
            <CodeEntry key={mode} t={t} email={recoveryTarget} testCode={testCode} askPassword={mode === 'reset'}
              onVerify={mode === 'reset' ? completeReset : confirmLater}
              onResend={async () => {
                if (mode === 'reset') return sendResetCode();
                const sent = await resendCode(recoveryTarget);
                if (sent.error) return notify(problem(sent.error), 'error');
                setTestCode(sent.code || '');
                notify(t.codeSent);
              }}
              onBack={() => setMode('login')} />
          )}
        </div>
      </div>
    );
  });

  // ============================================================================
  // 14. COMPUTED USER LISTS FOR DRAWERS (FAVOURITES, INTERESTS, CHAT, NOTIFS)
  // ============================================================================

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.id === selectedProfileId),
    [profiles, selectedProfileId]
  );

  const userSentInterests = useMemo(
    () => (currentUser ? interests.filter((i) => i.senderId === currentUser.id) : []),
    [interests, currentUser]
  );
  const userReceivedInterests = useMemo(
    () => (currentUser ? interests.filter((i) => i.receiverId === currentUser.id) : []),
    [interests, currentUser]
  );
  const acceptedConnections = useMemo(
    () =>
      currentUser
        ? interests.filter(
            (i) =>
              i.status === 'accepted' &&
              (i.senderId === currentUser.id || i.receiverId === currentUser.id)
          )
        : [],
    [interests, currentUser]
  );

  const unreadByChat = chatMessages.filter(
    (m) => currentUser && m.senderId !== currentUser.id && m.status !== 'seen' && !m.deleted && !m.hiddenFor?.includes(currentUser.id) && acceptedConnections.some((c) => c.id === m.interestId)
  );
  const unreadMessages = unreadByChat.length;
  // open the conversation that has the newest unread message, so it gets marked as read
  const openChat = () => {
    if (unreadMessages) setActiveChatInterestId(unreadByChat[unreadByChat.length - 1].interestId);
    setActiveDrawer('chat');
  };

  const openThread = acceptedConnections.find((c) => c.id === activeChatInterestId) || acceptedConnections[0];
  const threadSize = openThread ? chatMessages.filter((m) => m.interestId === openThread.id).length : 0;
  useEffect(() => {
    const box = threadRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [activeDrawer, openThread?.id, threadSize]);

  const [tabVisible, setTabVisible] = useState(true);
  useEffect(() => {
    const check = () => setTabVisible(document.visibilityState === 'visible');
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);

  useSoundUnlock();
  const rung = useRef(new Set());

  // double tick: the receiver has the site open
  useEffect(() => {
    if (!currentUser) return;
    const isNew = (m) => m.senderId !== currentUser.id && (!m.status || m.status === 'sent') && acceptedConnections.some((c) => c.id === m.interestId);
    const fresh = chatMessages.filter((m) => isNew(m) && !rung.current.has(m.id));
    if (fresh.length) {
      fresh.forEach((m) => rung.current.add(m.id));
      // that chat on screen: a soft pop. Otherwise: a notification tone and the sender's name
      const away = fresh.find((m) => !(activeDrawer === 'chat' && tabVisible && m.interestId === activeChatInterestId));
      playTone(away ? 'alert' : 'open');
      if (away) {
        const name = profiles.find((p) => p.id === away.senderId)?.firstName;
        notify(lang === 'ur' ? `💬 ${name || ''} کا نیا پیغام` : lang === 'hi' ? `💬 ${name || ''} का नया संदेश` : `💬 New message${name ? ` from ${name}` : ''}`);
      }
    }
    if (chatMessages.some(isNew)) setChatMessages((prev) => prev.map((m) => (isNew(m) ? { ...m, status: 'delivered' } : m)));
  }, [chatMessages, currentUser, acceptedConnections]);

  // blue ticks: the receiver has the conversation open on screen
  useEffect(() => {
    if (activeDrawer !== 'chat' || !currentUser || !tabVisible) return;
    const current = acceptedConnections.find((c) => c.id === activeChatInterestId);
    if (!current) {
      if (acceptedConnections[0]) setActiveChatInterestId(acceptedConnections[0].id);
      return;
    }
    const isNew = (m) => m.interestId === current.id && m.senderId !== currentUser.id && m.status !== 'seen';
    if (chatMessages.some(isNew)) setChatMessages((prev) => prev.map((m) => (isNew(m) ? { ...m, status: 'seen' } : m)));
  }, [activeDrawer, activeChatInterestId, chatMessages, currentUser, tabVisible, acceptedConnections]);

  // the message whose delete menu is open
  const [msgMenu, setMsgMenu] = useState(null); // null | { id, mine, deleted, anchor }
  const closeMsgMenu = () => setMsgMenu(null);
  useEffect(() => { setMsgMenu(null); }, [activeDrawer, activeChatInterestId, currentUser?.id]);
  const removeMessage = (rule) => {
    setChatMessages((prev) => rule(prev, msgMenu.id, currentUser.id));
    setMsgMenu(null);
  };

  // a clicked page always comes into view (also from the footer)
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeView, legalTab, dashEditing, selectedProfileId]);
  useEffect(() => {
    if (activeView !== 'dashboard') setDashEditing(false);
  }, [activeView]);

  const userNotifications = useMemo(
    () =>
      currentUser
        ? notifications.filter((n) => n.userId === currentUser.id)
        : [],
    [notifications, currentUser]
  );
  const unreadNotifCount = useMemo(
    () => userNotifications.filter((n) => !n.read).length,
    [userNotifications]
  );

  const filteredLanguages = useMemo(() => {
    const q = langSearch.toLowerCase();
    return LANGUAGES.filter(
      (l) => l.name.toLowerCase().includes(q) || l.native.toLowerCase().includes(q)
    );
  }, [langSearch]);

  // ============================================================================
  // 15. MAIN RENDER
  // ============================================================================

  const activeFilterCount = [filterCountry, filterState, filterCity, filterQual, filterDegreeStatus, filterStatus, filterMinAge !== 18, filterMaxAge !== 45].filter(Boolean).length;

  const filterPanel = (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button type="button" data-filter-toggle aria-expanded={filtersOpen} onClick={() => setFiltersOpen((v) => !v)} className="water filter-btn">
          <span className="filter-orb"><SlidersHorizontal className="w-4 h-4" /></span>
          <span className="text-sm font-extrabold tracking-wide">{t.filterWord}</span>
          {activeFilterCount > 0 && <span className="msg-badge !static">{activeFilterCount}</span>}
          <ChevronDown className={`w-4 h-4 transition-transform duration-300 ${filtersOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {filtersOpen && (
        <div className="glass rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-[11px] font-semibold mb-1">{t.sortBy}</label>
              <GlassSelect value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8C9D5] text-xs font-semibold">
                <option value="newest">{t.newestFirst}</option>
                <option value="age-asc">{t.ageLowHigh}</option>
                <option value="age-desc">{t.ageHighLow}</option>
              </GlassSelect>
            </div>
            {/* Country Filter */}
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">{t.country}</label>
                    <GlassSelect
                      value={filterCountry}
                      onChange={(e) => {
                        setFilterCountry(e.target.value);
                        setFilterState('');
                        setFilterCity('');
                      }}
                      style={{ backgroundColor: '#FFFFFF' }}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8C9D5] text-xs"
                    >
                      <option value="">{t.allCountries}</option>
                      {Object.keys(GEO_DATA).map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </GlassSelect>
                  </div>

                  {/* Province / State Filter */}
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">{t.state}</label>
                    <GlassSelect
                      value={filterState}
                      onChange={(e) => {
                        setFilterState(e.target.value);
                        setFilterCity('');
                      }}
                      disabled={!filterCountry}
                      style={{ backgroundColor: '#FFFFFF' }}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8C9D5] text-xs disabled:opacity-60"
                    >
                      <option value="">{t.allStates}</option>
                      {filterStateOptions.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </GlassSelect>
                  </div>

                  {/* City Filter */}
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">{t.city}</label>
                    <GlassSelect
                      value={filterCity}
                      onChange={(e) => setFilterCity(e.target.value)}
                      style={{ backgroundColor: '#FFFFFF' }}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8C9D5] text-xs"
                    >
                      <option value="">{t.allCities}</option>
                      {filterCityOptions.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </GlassSelect>
                  </div>

                  {/* Qualification Filter */}
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">{t.education}</label>
                    <GlassSelect
                      value={filterQual}
                      onChange={(e) => setFilterQual(e.target.value)}
                      style={{ backgroundColor: '#FFFFFF' }}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8C9D5] text-xs"
                    >
                      <option value="">{t.allQualifications}</option>
                      {QUALIFICATIONS_LIST.map((q) => (
                        <option key={q.value} value={q.value}>
                          {lang === 'ur' ? q.ur : q.en}
                        </option>
                      ))}
                    </GlassSelect>
                  </div>

                  {/* Degree Status (Completed / Continuing) */}
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">{t.degreeStatusLabel}</label>
                    <GlassSelect
                      value={filterDegreeStatus}
                      onChange={(e) => setFilterDegreeStatus(e.target.value)}
                      style={{ backgroundColor: '#FFFFFF' }}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8C9D5] text-xs"
                    >
                      <option value="">{t.allDegreeStatuses}</option>
                      <option value="Completed">{t.completedStatus}</option>
                      <option value="Continuing">{t.continuingStatus}</option>
                    </GlassSelect>
                  </div>

                  {/* Marital status */}
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">{t.maritalStatus}</label>
                      <GlassSelect
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value)}
                        style={{ backgroundColor: '#FFFFFF' }}
                        className="w-full px-2.5 py-2 rounded-xl bg-white border border-[#E8C9D5] text-xs"
                      >
                        <option value="">{t.allStatuses}</option>
                        <option value="Single">{t.optNeverMarried}</option>
                        <option value="Divorced">{t.optDivorced}</option>
                        <option value="Widowed">{t.optWidowed}</option>
                        <option value="Married">{word(lang, 'married')}</option>
                      </GlassSelect>
                    </div>
                    <div>
            <label className="block text-[11px] font-semibold mb-1">{t.minAge}</label>
            <GlassSelect value={filterMinAge} onChange={(e) => setFilterMinAge(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8C9D5] text-xs">
              {Array.from({ length: 53 }, (_, n) => n + 18).map((n) => (<option key={n} value={n}>{n}</option>))}
            </GlassSelect>
          </div>
<div>
            <label className="block text-[11px] font-semibold mb-1">{t.maxAge}</label>
            <GlassSelect value={filterMaxAge} onChange={(e) => setFilterMaxAge(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-white border border-[#E8C9D5] text-xs">
              {Array.from({ length: 53 }, (_, n) => n + 18).map((n) => (<option key={n} value={n}>{n}</option>))}
            </GlassSelect>
          </div>

          </div>
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-white">
            <button type="button" onClick={() => { setSearchQuery(''); setFilterCountry(''); setFilterState(''); setFilterCity(''); setFilterQual(''); setFilterDegreeStatus(''); setFilterStatus(''); setFilterCaste(''); setFilterMinAge(18); setFilterMaxAge(45); setSortBy('newest'); }} className="px-5 py-2.5 rounded-full bg-white/80 border border-[#E8C9D5] text-xs font-semibold flex items-center gap-1.5">
              <RotateCcw className="w-3.5 h-3.5" />{t.resetFilters}
            </button>
            <button type="button" onClick={() => { setFiltersOpen(false); if (activeView === 'dashboard') setActiveView('browse'); }}
              className="px-7 py-2.5 rounded-full bg-[#8E6675] text-white text-xs font-bold flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" />{t.showResults} ({filteredBrowseProfiles.length})
            </button>
          </div>
        </div>
      )}
    </div>
  );

  const [meetBefore, meetAfter = ''] = t.meetNote.split('{email}');
  const meetNote = (
    <p data-meet className="text-[11px] leading-relaxed p-2.5 rounded-xl bg-[#FFF1F5] border border-[#E8C9D5] text-[#493B42]">
      {meetBefore}
      <a dir="ltr" className="font-bold underline break-all" href={`mailto:${site.email}?subject=${encodeURIComponent('We want to meet')}`}>{site.email}</a>
      {meetAfter}
    </p>
  );

  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#FFFAFC] text-[#493B42] relative selection:bg-[#E8C9D5] selection:text-[#493B42]"
      style={{
        fontFamily: isRTL
          ? "'Noto Nastaliq Urdu', 'Amiri', 'Segoe UI', serif"
          : "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
      }}
    >
      {intro && <Splash lang={lang} brand={t.brand} onDone={closeIntro} />}
      {greet && <Splash lang={lang} brand={t.brand} photo={greet.photoUrl || BLANK_PHOTO} name={greet.firstName} duration={3500} onDone={() => setGreet(null)} />}
      {/* Reception-Inspired Pastel Pink Translucent Backdrop */}
      <div
        className="fixed inset-0 pointer-events-none z-0"
        style={{
          background:
            'radial-gradient(circle at 12% 18%, rgba(255, 182, 193, 0.25), transparent 42%), radial-gradient(circle at 88% 82%, rgba(232, 201, 213, 0.30), transparent 45%), #FFFAFC',
        }}
      />

      {/* Toast Notification Banner */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-5 end-5 z-[10000] max-w-md px-4 py-3 rounded-2xl bg-white/95 backdrop-blur-md border border-[#E8C9D5] shadow-xl flex items-center gap-3">
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
              toast.type === 'error'
                ? 'bg-rose-100 text-rose-700'
                : 'bg-[#FFF1F5] text-[#493B42]'
            }`}
          >
            {toast.type === 'error' ? <AlertTriangle className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
          </div>
          <p className="text-xs font-medium text-[#493B42]">{toast.message}</p>
        </div>
      )}

      {/* ===================================================================== */}
      {/* GLASSMORPHIC MAIN NAVIGATION BAR (CLEAN — NO ROLE BAR, NO LOGO CLICK) */}
      {/* ===================================================================== */}
      {activeView !== 'admin' && (
      <header className="nav-glass sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-2 sm:px-6 py-2.5 flex items-center justify-between gap-1.5 sm:gap-3">
          {/* Non-Redirecting Bespoke Luxury Brand Emblem */}
          <BrandEmblem t={t} />

          {/* Desktop Navigation Links */}
          <nav className={`nav-pill hidden xl:flex items-center gap-0.5 text-[13px] font-medium whitespace-nowrap ${site.showStories !== false ? 'nav-tight' : ''}`}>
            {[
              { id: 'home', label: t.home },
              { id: 'browse', label: t.browseProfiles },
              ...(site.showStories !== false ? [{ id: 'stories', label: t.successStories }] : []),
              { id: 'how', label: t.howItWorks },
              { id: 'about', label: t.aboutUs },
              { id: 'contact', label: t.contactUs },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveView(item.id)}
                className={`nav-link ${
                  activeView === item.id
                    ? 'is-active'
                    : ''
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Right Controls: Language Selector + Favourites / Interests / Notifications / Auth */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 whitespace-nowrap">
            {/* Solid Opaque Worldwide Language Selector Dropdown */}
            <div className="relative z-[100]">
              <button ref={langButtonRef} type="button"
                onClick={() => setLangDropdownOpen((o) => !o)}
                className="water nav-water"
              >
                <Globe className="w-3.5 h-3.5" />
                <span className="max-sm:hidden">{currentLangObj.native}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              <GlassPopup anchorRef={langButtonRef} open={langDropdownOpen} onClose={() => setLangDropdownOpen(false)} minWidth={256}>
                <input type="text" value={langSearch} onChange={(e) => setLangSearch(e.target.value)} placeholder={t.searchDropdownPlaceholder}
                  className="w-full px-3 py-2 mb-1 rounded-xl bg-white/70 border border-[#E8C9D5] text-xs focus:outline-none" />
                {filteredLanguages.map((l) => (
                  <button key={l.code} type="button" className={`glass-option ${lang === l.code ? 'is-selected' : ''}`}
                    onClick={() => { setLang(l.code); setLangDropdownOpen(false); setLangSearch(''); }}>
                    <span>{l.native}</span>
                    <span className="text-[11px] opacity-70">{l.name}</span>
                  </button>
                ))}
              </GlassPopup>
            </div>

            {currentUser ? (
              <>
                {/* Dedicated Favourites Quick Button */}
                <button
                  onClick={() => setActiveDrawer('favourites')}
                  title={t.favouritesBtn}
                  className="water nav-icon max-md:!hidden"
                >
                  <Heart className="w-3.5 h-3.5 fill-[#E8C9D5]" />
                  
                  <span className="px-1.5 py-0.2 rounded-full bg-[#FFF1F5] text-[10px] font-bold">
                    {favourites.length}
                  </span>
                </button>

                {/* Dedicated Interests Quick Button */}
                <button
                  onClick={() => setActiveDrawer('interests')}
                  title={t.interestsBtn}
                  className="water nav-icon max-md:!hidden"
                >
                  <Users className="w-3.5 h-3.5" />
                  
                  <span className="px-1.5 py-0.2 rounded-full bg-[#E8C9D5] text-[10px] font-bold">
                    {userReceivedInterests.length + userSentInterests.length}
                  </span>
                </button>

                {/* Mutual Chat Quick Button */}
                <button
                  onClick={openChat}
                  title={t.messagesBtn}
                  data-chat
                  className="water nav-icon relative max-md:!hidden"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  {unreadMessages > 0 && (
                    <>
                      <span className="msg-badge">{unreadMessages}</span>
                      <span className="msg-note">{t.newMessage}</span>
                    </>
                  )}
                </button>

                {/* Dual Notifications Bell */}
                <button
                  onClick={() => {
                    setActiveDrawer('notifications');
                    setNotifications((prev) =>
                      prev.map((n) => (n.userId === currentUser.id ? { ...n, read: true } : n))
                    );
                  }}
                  title={t.notificationsBtn}
                  className="water nav-icon relative"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute -top-1 -end-1 px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                      {unreadNotifCount}
                    </span>
                  )}
                </button>

                {/* User Dashboard Button */}
                <button
                  onClick={() => setActiveView('dashboard')}
                  className="water nav-icon max-w-[110px]"
                >
                  {currentUser.photoUrl
                    ? <Photo src={currentUser.photoUrl} alt="" className="w-6 h-6 rounded-full object-cover" />
                    : <User className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline truncate">{currentUser.firstName}</span>
                </button>

                <button
                  onClick={() => {
                    logoutMember();
                    setCurrentUser(null);
                    setActiveDrawer(null);
                    setActiveView('home');
                    notify(t.msgLoggedOut);
                  }}
                  title={t.logout}
                  className="water nav-icon"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <button
                  onClick={() => setActiveView('login')}
                  className="water nav-water"
                >
                  {t.login}
                </button>
                <button
                  onClick={() => setActiveView('register')}
                  className="water nav-water"
                >
                  {t.register}
                </button>
              </div>
            )}

            <button
              onClick={() => setMobileMenuOpen((m) => !m)}
              className="xl:hidden water nav-icon relative"
              aria-label="Menu"
            >
              <Menu className="w-5 h-5" />
              
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="xl:hidden bg-white/95 backdrop-blur-xl border-b border-[#F3E5EB] px-4 py-3 space-y-2">
            {[
              { id: 'home', label: t.home },
              { id: 'browse', label: t.browseProfiles },
              ...(site.showStories !== false ? [{ id: 'stories', label: t.successStories }] : []),
              { id: 'how', label: t.howItWorks },
              { id: 'about', label: t.aboutUs },
              { id: 'contact', label: t.contactUs },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setActiveView(item.id);
                  setMobileMenuOpen(false);
                }}
                className="block w-full text-start px-3 py-2 rounded-xl hover:bg-[#FFF1F5] text-sm font-medium"
              >
                {item.label}
              </button>
            ))}
            {currentUser && (
              <button onClick={() => { setActiveView('dashboard'); setMobileMenuOpen(false); }} className="block w-full text-start px-3 py-2 rounded-xl hover:bg-[#FFF1F5] text-sm font-medium border-t border-[#F3E5EB]">
                {t.dashboard}
              </button>
            )}
            {!currentUser && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#F3E5EB]">
                <button
                  onClick={() => {
                    setActiveView('login');
                    setMobileMenuOpen(false);
                  }}
                  className="py-2 rounded-xl border border-[#F3E5EB] text-xs font-semibold"
                >
                  {t.login}
                </button>
                <button
                  onClick={() => {
                    setActiveView('register');
                    setMobileMenuOpen(false);
                  }}
                  className="py-2 rounded-xl bg-[#E8C9D5] text-xs font-semibold"
                >
                  {t.register}
                </button>
              </div>
            )}
          </div>
        )}
      </header>
      )}

      {/* ===================================================================== */}
      {/* FLOATING SIDE DOCK FOR LOGGED-IN MEMBERS (FAVOURITES / INTERESTS / CHAT) */}
      {/* ===================================================================== */}
      {currentUser && activeView !== 'admin' && (
        <div data-dock className="side-dock fixed z-30 flex flex-col gap-2 p-1.5 rounded-full end-1 md:end-3 top-1/2 -translate-y-1/2">
          <button
            onClick={() => setActiveDrawer('favourites')}
            title={t.favouritesBtn}
            className="water dock-btn"
          >
            <Heart className="w-4 h-4 fill-[#E8C9D5]" />
            <span className="text-[9px] font-bold">{favourites.length}</span>
          </button>
          <button
            onClick={() => setActiveDrawer('interests')}
            title={t.interestsBtn}
            className="water dock-btn"
          >
            <Users className="w-4 h-4" />
            <span className="text-[9px] font-bold">
              {userReceivedInterests.length + userSentInterests.length}
            </span>
          </button>
          <button
            onClick={openChat}
            title={t.messagesBtn}
            className="water dock-btn"
          >
            <MessageSquare className="w-4 h-4" />
            <span className="text-[9px] font-bold text-emerald-700">{acceptedConnections.length}</span>
            {unreadMessages > 0 && <span className="msg-badge">{unreadMessages}</span>}
          </button>
        </div>
      )}

      {/* Opposite-Side Translucent Contact Dock & Scroll Up/Down Arrow */}
      <ContactSideDock site={site} hidden={activeView === 'admin' || Boolean(activeDrawer)} />
      <ScrollArrowButton hidden={activeView === 'admin' || Boolean(activeDrawer)} />

      {/* ===================================================================== */}
      {/* GENDER-BASED VISIBILITY & PRIVACY STATUS STRIP                        */}
      {/* ===================================================================== */}
      <div className="relative z-20 bg-white/75 backdrop-blur-md border-b border-[#F3E5EB] px-4 py-2">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#493B42]">
            <Shield className="w-4 h-4 text-[#493B42] shrink-0" />
            <span>
              {currentUser?.gender === 'Male'
                ? t.genderBannerMale
                : currentUser?.gender === 'Female'
                ? t.genderBannerFemale
                : t.visitorBanner}
            </span>
          </div>
          <span className="water matches-pill">
            <Heart className="w-3.5 h-3.5 fill-[#C9708C] text-[#C9708C]" />
            <b>{visibleApprovedProfiles.length}</b>
            <span className="rishta-text">{t.approvedMatches}</span>
          </span>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MAIN VIEW ROUTER                                                      */}
      {/* ===================================================================== */}
      <main className="relative z-10">
        {/* ------------------------------------------------------------------- */}
        {/* 1. LUXURY WEDDING RECEPTION HOMEPAGE WITH FRONT-AND-CENTER FILTERS  */}
        {/* ------------------------------------------------------------------- */}
        {activeView === 'home' && (
          <div>
            <section className="border-b border-[#F3E5EB] bg-gradient-to-b from-[#F7E6EC] to-[#FFFAFC]">
              {/* The box keeps the photo's 16:9 shape, so it is never cropped or zoomed.
                  Phones: photo on top, text below. Desktop: text sits over the flowers, clear of the couple. */}
              <div className="relative max-w-[1440px] mx-auto lg:h-[480px] overflow-hidden">
                <img
                  src={`${import.meta.env.BASE_URL}hero.jpg`}
                  alt="Bride and groom sitting on a flower-decorated wedding stage"
                  className={`block w-full h-auto lg:absolute lg:inset-0 lg:h-full lg:object-cover lg:object-[50%_70%] ${isRTL ? '-scale-x-100' : ''}`}
                />
                <div className="relative px-4 sm:px-6 py-5 lg:py-0 lg:h-full lg:flex lg:items-center">
                <div className="hero-card side-dock max-w-2xl lg:w-[42%] lg:max-w-[580px] p-6 lg:p-7 rounded-3xl text-[#3B2331] space-y-3">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/60 border border-white text-xs font-semibold tracking-wide">
                    <Sparkles className="w-3.5 h-3.5 text-[#8C5869]" />
                    <span>{t.heroBadge}</span>
                  </div>

                  <h1 className="text-2xl sm:text-3xl lg:text-[28px] xl:text-[34px] font-bold tracking-tight leading-tight">
                    {t.heroTitle}
                  </h1>

                  <p className="text-sm xl:text-base leading-relaxed font-medium">
                    {t.heroDesc}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      onClick={() => {
                        setFiltersOpen(true);
                        const el = document.getElementById('front-search-filters');
                        el?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="water hero-btn"
                    >
                      <Heart className="w-5 h-5 fill-[#E8C9D5]" />
                      <span>{t.findPartner}</span>
                    </button>

                    <button
                      onClick={() => setActiveView(currentUser ? 'dashboard' : 'register')}
                      className="water hero-btn"
                    >
                      <UserPlus className="w-5 h-5" />
                      <span>{currentUser ? t.dashboard : t.createProfile}</span>
                    </button>
                  </div>
                </div>
              </div>
              </div>
            </section>

            {/* FRONT-AND-CENTER SEARCH & FILTER CONSOLE RIGHT BELOW HERO */}
            <div id="front-search-filters" className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
              {filterPanel}
            </div>

            {/* AUTOMATIC PROFILE LOADING SECTIONS */}
            {storyPeople('home').length > 0 && (
              <section data-home-stories className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 space-y-4">
                <h2 className="text-2xl font-bold text-[#493B42]">{t.successStories}</h2>
                <StoryCards t={t} people={storyPeople('home')} blank={BLANK_PHOTO} />
              </section>
            )}
            <div id="homepage-profiles" className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-14">
              {/* SECTION 1: MATCHING / BROWSE APPROVED PROFILES IMMEDIATELY */}
              <section className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-widest text-[#493B42]/60">
                      {t.registryKicker}
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-bold text-[#493B42] mt-1">
                      {t.browseAll} ({filteredBrowseProfiles.length})
                    </h2>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {filteredBrowseProfiles.map((profile) => (
                    <ProfileCard key={profile.id} profile={profile} />
                  ))}
                </div>
              </section>

              {/* SECTION 2: FEATURED PROFILES */}
              {featuredProfiles.length > 0 && <section className="space-y-6">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-widest text-[#493B42]/60">
                    {t.curatedKicker}
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#493B42] mt-1">
                    {t.featuredProfiles}
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {featuredProfiles.map((profile) => (
                    <ProfileCard key={profile.id} profile={profile} />
                  ))}
                </div>
              </section>}

              {/* SECTION 3: RECENTLY ADDED PROFILES */}
              <section className="space-y-6">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-widest text-[#493B42]/60">
                    {t.freshKicker}
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[#493B42] mt-1">
                    {t.recentlyAdded}
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {recentProfiles.map((profile) => (
                    <ProfileCard key={profile.id} profile={profile} />
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------- */}
        {/* 3. DETAILED PROFILE VIEW (LOGGED-IN MEMBERS ONLY)                   */}
        {/* ------------------------------------------------------------------- */}
        {activeView === 'profile-detail' && selectedProfile && currentUser && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
            <button
              onClick={() => setActiveView('home')}
              className="px-4 py-2 rounded-xl bg-white border border-[#E8C9D5] hover:bg-[#FFF1F5] text-xs font-semibold inline-flex items-center gap-2"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{t.backToProfiles}</span>
            </button>

            <div className="rounded-3xl bg-white border border-[#E8C9D5] overflow-hidden shadow-lg">
              <div className="grid grid-cols-1 md:grid-cols-3">
                <div className="relative h-80 md:h-auto bg-[#FFF1F5]">
                  <Photo
                    src={selectedProfile.photoUrl || BLANK_PHOTO}
                    alt={selectedProfile.firstName}
                    className="w-full h-full object-cover object-top"
                  />
                </div>

                <div className="md:col-span-2 p-6 sm:p-8 flex flex-col justify-between space-y-6">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h1 className="text-2xl sm:text-3xl font-bold text-[#493B42] flex items-center gap-2">
                        <span>{selectedProfile.firstName} {selectedProfile.lastName}</span>
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      </h1>
                      <span className="px-3 py-1 rounded-full bg-[#FFF1F5] border border-[#E8C9D5] text-xs font-semibold">
                        {(selectedProfile.maritalStatus === 'Married' ? word(lang, 'married') : label(t, selectedProfile.maritalStatus))}
                      </span>
                      {marriageInfo(lang, selectedProfile) && <span className="px-3 py-1 rounded-full bg-[#FFF1F5] border border-[#E8C9D5] text-xs font-semibold">{marriageInfo(lang, selectedProfile)}</span>}
                    </div>

                    <p className="text-sm text-[#493B42]/80 flex flex-wrap items-center gap-3">
                      <span>{selectedProfile.age} {t.years}</span>
                      <span>•</span>
                      <span>{heightLabel(t, selectedProfile.height)}</span>
                      <span>•</span>
                      <span>{label(t, selectedProfile.religion)} ({selectedProfile.caste})</span>
                      <span>•</span>
                      <span>{selectedProfile.city}, {selectedProfile.country}</span>
                    </p>

                    <p className="text-sm text-[#493B42]/90 leading-relaxed pt-2">
                      {selectedProfile.aboutMe}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#F3E5EB]">
                    {(() => {
                      const rel = getInterestRelation(selectedProfile.id);
                      if (rel?.status === 'accepted') {
                        return (
                          <button
                            onClick={() => {
                              setActiveChatInterestId(rel.id);
                              setActiveDrawer('chat');
                            }}
                            className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-2 shadow-sm"
                          >
                            <MessageSquare className="w-4 h-4" /> {t.interestAccepted}
                          </button>
                        );
                      }
                      if (rel) {
                        return (
                          <span className="px-5 py-2.5 rounded-xl bg-[#FFF1F5] text-[#493B42] border border-[#E8C9D5] text-xs font-semibold flex items-center gap-2">
                            <Clock className="w-4 h-4" /> {t.interestSent} ({label(t, rel.status)})
                          </span>
                        );
                      }
                      if (selectedProfile.rishtaDone) {
                        return <span className="px-5 py-2.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold">{t.doneBadge}</span>;
                      }
                      return (
                        <button
                          onClick={() => handleSendInterest(selectedProfile)}
                          className="px-6 py-2.5 rounded-xl bg-[#E8C9D5] hover:bg-[#dfb3c4] text-[#493B42] text-xs font-semibold flex items-center gap-2 shadow-sm"
                        >
                          <Heart className="w-4 h-4" />
                          <span>{t.sendInterest}</span>
                        </button>
                      );
                    })()}

                    <button
                      onClick={() => toggleFavourite(selectedProfile.id)}
                      className="px-4 py-2.5 rounded-xl bg-white hover:bg-[#FFF1F5] border border-[#F3E5EB] text-xs font-semibold flex items-center gap-2"
                    >
                      <Bookmark className="w-4 h-4" />
                      <span>{favourites.includes(selectedProfile.id) ? t.savedFav : t.addToFav}</span>
                    </button>

                    <button
                      onClick={() => setReportModalProfile(selectedProfile)}
                      className="px-4 py-2.5 rounded-xl bg-white hover:bg-rose-50 border border-[#F3E5EB] text-rose-700 text-xs font-medium flex items-center gap-1.5 ms-auto"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>{t.reportProfile}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-6 sm:p-8 border-t border-[#F3E5EB] grid grid-cols-1 md:grid-cols-2 gap-6 bg-[#FFFAFC]/70">
                <div className="p-5 rounded-2xl bg-white border border-[#F3E5EB] space-y-3">
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <GraduationCap className="w-4 h-4" /> {t.eduCareer}
                  </h3>
                  <dl className="grid grid-cols-2 gap-y-2 text-xs">
                    <dt className="text-[#493B42]/65">{t.fQualification}:</dt>
                    <dd className="font-semibold">{label(t, selectedProfile.qualification)}</dd>
                    <dt className="text-[#493B42]/65">{t.fDegreeStatus}:</dt>
                    <dd className="font-semibold">
                      {selectedProfile.degreeStatus === 'Continuing' ? t.continuingStatus : t.completedStatus}
                    </dd>
                    <dt className="text-[#493B42]/65">{t.fMajorCourse}:</dt>
                    <dd className="font-semibold">{selectedProfile.majorCourse}</dd>
                    <dt className="text-[#493B42]/65">{t.fProfession}:</dt>
                    <dd className="font-semibold">{selectedProfile.profession}</dd>
                    <dt className="text-[#493B42]/65">{t.fIncome}:</dt>
                    <dd className="font-semibold">{selectedProfile.monthlyIncome}</dd>
                  </dl>
                </div>

                <div className="p-5 rounded-2xl bg-white border border-[#F3E5EB] space-y-3">
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <Home className="w-4 h-4" /> {t.familyInfo}
                  </h3>
                  <dl className="grid grid-cols-2 gap-y-2 text-xs">
                    <dt className="text-[#493B42]/65">{t.fResidence}:</dt>
                    <dd className="font-semibold">{label(t, selectedProfile.residenceStatus)}</dd>
                    <dt className="text-[#493B42]/65">{t.fArea}:</dt>
                    <dd className="font-semibold">{currentUser ? selectedProfile.area : 'Visible to Members'}</dd>
                    <dt className="text-[#493B42]/65">{t.fCaste}:</dt>
                    <dd className="font-semibold">{selectedProfile.caste} • {label(t, selectedProfile.religion)}</dd>
                  </dl>
                  <p className="text-xs text-[#493B42]/80 pt-1">{selectedProfile.familyDetails}</p>
                </div>

                <div className="p-5 rounded-2xl bg-white border border-[#F3E5EB] space-y-2">
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <Sparkles className="w-4 h-4" /> {t.partnerPref}
                  </h3>
                  <p className="text-xs text-[#493B42]/85 leading-relaxed">
                    {selectedProfile.partnerPreferences}
                  </p>
                </div>

                
              </div>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------- */}
        {/* 4. BROWSE PROFILES VIEW                                             */}
        {/* ------------------------------------------------------------------- */}
        {activeView === 'browse' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#493B42]">{t.browseAll}</h1>
                <p className="text-xs text-[#493B42]/70 mt-1">
                  {filteredBrowseProfiles.length} {t.matchingProfiles}
                </p>
              </div>
              <button
                onClick={() => setActiveView('home')}
                className="px-4 py-2 rounded-xl bg-white border border-[#E8C9D5] text-xs font-semibold"
              >
                {t.home}
              </button>
            </div>
            {filterPanel}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {filteredBrowseProfiles.map((profile) => (
                <ProfileCard key={profile.id} profile={profile} />
              ))}
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------- */}
        {/* 5. REGISTRATION & LOGIN VIEWS                                       */}
        {/* ------------------------------------------------------------------- */}
        {activeView === 'register' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
            <div className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E8C9D5] shadow-xl">
              <RegistrationOrEditForm mode="register" />
            </div>
          </div>
        )}

        {activeView === 'login' && <LoginAndRecoveryView />}

        {/* ------------------------------------------------------------------- */}
        {/* 6. USER DASHBOARD (PROFILE EDIT, FAVOURITES, INTERESTS, CHAT)       */}
        {/* ------------------------------------------------------------------- */}
        {activeView === 'dashboard' && currentUser && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
            {dashEditing ? (
              <>
                <button onClick={() => setDashEditing(false)} className="water nav-water">
                  <ChevronLeft className="w-4 h-4 rtl:rotate-180" /> {t.backToProfile}
                </button>
                <div className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E8C9D5] shadow-sm">
                  <RegistrationOrEditForm mode="edit" />
                </div>
              </>
            ) : (
              <>
                <div className="grid sm:grid-cols-3 gap-3">
                  <button onClick={() => setActiveDrawer('favourites')} className="dash-btn dash-fav">
                    <span className="dash-ico"><Heart className="w-5 h-5" /></span><span>{t.favouritesBtn}</span><b>{favourites.length}</b>
                  </button>
                  <button onClick={() => setActiveDrawer('interests')} className="dash-btn dash-int">
                    <span className="dash-ico"><Users className="w-5 h-5" /></span><span>{t.interestsBtn}</span><b>{userReceivedInterests.length + userSentInterests.length}</b>
                  </button>
                  <button onClick={openChat} className="dash-btn dash-chat">
                    <span className="dash-ico"><MessageSquare className="w-5 h-5" /></span><span>{t.messagesBtn}</span><b>{unreadMessages || acceptedConnections.length}</b>
                  </button>
                </div>

                <div data-account className="rounded-3xl bg-white border border-[#E8C9D5] p-4 space-y-3">
                  {currentUser.status === 'deactivated' && <p className="text-sm font-semibold text-amber-800">{word(lang, 'offDone')}</p>}
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => setDashEditing(true)} className="flex-1 min-w-[10rem] py-2.5 rounded-xl border border-[#E8C9D5] text-sm font-bold">{t.editProfile}</button>
                    <button data-deactivate onClick={toggleActive} disabled={accountBusy || currentUser.status === 'blocked'} className="flex-1 min-w-[10rem] py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm font-bold disabled:opacity-50">
                      {word(lang, currentUser.status === 'deactivated' ? 'activate' : 'deactivate')}
                    </button>
                    <button data-delete-account onClick={() => { setClosing((v) => !v); setClosePassword(''); }} className="flex-1 min-w-[10rem] py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-bold">{word(lang, 'deleteAccount')}</button>
                  </div>
                  {closing && (
                    <form onSubmit={deleteAccount} className="space-y-2 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-sm">
                      <p className="font-bold text-rose-800">{word(lang, 'deleteSure')}</p>
                      <p>{word(lang, 'deleteInfo')}</p>
                      <input type="password" dir="ltr" required autoComplete="current-password" aria-label={t.passwordLabel} placeholder={t.passwordLabel} value={closePassword} onChange={(e) => setClosePassword(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-white border border-rose-200" />
                      <div className="flex gap-2">
                        <button type="submit" disabled={accountBusy} className="px-4 py-2 rounded-xl bg-rose-700 text-white font-bold disabled:opacity-50">{word(lang, 'deleteYes')}</button>
                        <button type="button" onClick={() => setClosing(false)} className="px-4 py-2 rounded-xl bg-white border border-[#E8C9D5]">{word(lang, 'cancel')}</button>
                      </div>
                    </form>
                  )}
                </div>

                <button data-done-btn onClick={toggleRishtaDone}
                  className={`w-full py-3.5 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 border transition ${currentUser.rishtaDone ? 'bg-white border-emerald-300 text-emerald-800' : 'bg-emerald-600 hover:bg-emerald-700 border-emerald-700 text-white shadow-lg'}`}>
                  <CheckCircle2 className="w-5 h-5" /> {currentUser.rishtaDone ? (currentUser.reopenRequest ? word(lang, 'waiting') : word(lang, 'ask')) : t.doneBtn}
                </button>

                <MyStats lang={lang} stats={LOCAL_MODE ? null : myStats} />

                <div data-my-profile className="glass-3d rounded-3xl overflow-hidden">
                  <div className="p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-5 border-b border-[#B8909E]/30">
                    <Photo src={currentUser.photoUrl || BLANK_PHOTO} alt={currentUser.firstName} className="w-32 h-32 rounded-3xl object-cover border-4 border-white shadow-lg" />
                    <div className="flex-1 text-center sm:text-start">
                      <p className="text-xs font-bold text-[#8C5869]">{t.myProfile}</p>
                      <h1 className="text-2xl font-bold text-[#493B42]">{currentUser.firstName} {currentUser.lastName}</h1>
                      <p className="text-sm text-[#493B42]/75">{currentUser.age || calculateAge(currentUser.dob)} {t.years} • {currentUser.city}, {currentUser.country}</p>
                    </div>
                    <button onClick={() => setDashEditing(true)} className="btn-3d px-6 py-3 rounded-full text-white text-sm font-bold inline-flex items-center gap-2">
                      <Edit3 className="w-4 h-4" /> {t.editProfile}
                    </button>
                  </div>
                  <dl className="p-6 sm:p-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                    {[
                      [t.fGender, label(t, currentUser.gender)], [t.fDob, currentUser.dob], [t.fMarital, (currentUser.maritalStatus === 'Married' ? word(lang, 'married') : label(t, currentUser.maritalStatus))],
                      [word(lang, 'history'), marriageInfo(lang, currentUser)], [t.fHeight, heightLabel(t, currentUser.height)], [t.fReligion, label(t, currentUser.religion)], [t.fCaste, currentUser.caste],
                      [t.fQualification, label(t, currentUser.qualification)], [t.fDegreeStatus, label(t, currentUser.degreeStatus)], [t.fMajorCourse, currentUser.majorCourse],
                      [t.fProfession, currentUser.profession], [t.fIncome, currentUser.monthlyIncome], [t.fResidence, label(t, currentUser.residenceStatus)],
                      [t.fState, currentUser.state], [t.fArea, currentUser.area], [t.fVisibility, label(t, currentUser.profileVisibility)],
                      [t.fMobile, currentUser.mobile], [t.fEmail, currentUser.email], [t.fHouseSize, currentUser.houseSize],
                      [t.fReference, currentUser.reference], [t.fAboutMe, currentUser.aboutMe], [t.fFamilyDetails, currentUser.familyDetails],
                      [t.fPartnerPref, currentUser.partnerPreferences],
                    ].filter(([, v]) => v).map(([k, v]) => (
                      <div key={k} className="p-3 rounded-2xl bg-white/70 border border-white">
                        <dt className="text-[11px] text-[#493B42]/60">{k}</dt>
                        <dd className="font-semibold break-words">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </>
            )}
          </div>
        )}

        {/* ------------------------------------------------------------------- */}
        {/* 7. PRIVATE PASSWORD-PROTECTED ADMIN PORTAL (WITH LIVE VISITOR LOG)  */}
        {/* ------------------------------------------------------------------- */}
        {activeView === 'admin' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
            <div className="flex justify-end">
              <a href={window.location.pathname} target="_blank" rel="noopener" className="px-4 py-2 rounded-xl bg-[#493B42] text-white text-sm font-semibold">
                Go to website
              </a>
            </div>
            {!adminUnlocked ? (
              <AdminLogin
                notify={notify}
                onUnlock={(token, username) => {
                  try { sessionStorage.setItem(ADMIN_KEY, JSON.stringify({ token, name: username })); } catch {}
                  setAdminName(username);
                  setAdminToken(token);
                  setAdminUnlocked(true);
                  if (!LOCAL_MODE) adminAction(token, 'list').then((r) => (r.error ? notify(r.error, 'error') : (setProfiles(r.profiles), setDeletedMembers(r.deleted || []))));
                }}
              />
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4 p-6 rounded-3xl bg-white border border-[#E8C9D5]">
                  <div>
                    <h1 className="text-2xl font-bold text-[#493B42]">
                      Admin Panel — Apna Rishta
                    </h1>
                    <p className="text-xs text-[#493B42]/70">
                      Registered members, profile approvals, return requests and security audit trail.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      clearSavedAdmin();
                      setAdminUnlocked(false);
                      setAdminToken(null);
                      window.history.replaceState(null, '', window.location.pathname);
                      setActiveView('home');
                    }}
                    className="px-4 py-2 rounded-xl bg-rose-50 text-rose-800 border border-rose-200 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Lock className="w-3.5 h-3.5" /> Lock & Exit Admin
                  </button>
                </div>

                <nav aria-label="Admin pages" className="flex gap-2 overflow-x-auto p-2 rounded-2xl bg-white border border-[#E8C9D5]">
                  {['dashboard', 'profiles', 'stories', 'chats', 'alerts', 'ai', 'settings'].map((tab) => (
                    <button key={tab} type="button" onClick={() => setAdminTab(tab)} aria-current={adminTab === tab ? 'page' : undefined}
                      className={`px-4 py-2 rounded-xl text-sm font-semibold capitalize shrink-0 ${adminTab === tab ? 'bg-[#493B42] text-white' : 'text-[#493B42] hover:bg-[#FFF1F5]'}`}>
                      {tab === 'ai' ? 'Gemini AI' : tab}{tab === 'alerts' && alerts.length > 0 ? ` (${alerts.length})` : ''}
                    </button>
                  ))}
                </nav>

                {adminTab === 'stories' && <AdminStories site={site} onSave={saveSite} profiles={profiles} onDelete={deleteStoryProfile} notify={notify} />}
                {adminTab === 'chats' && (
                  <AdminChats token={adminToken} messages={chatMessages} setMessages={setChatMessages} interests={interests} profiles={profiles}
                    log={chatLog} setLog={setChatLog} adminName={adminName} notify={notify} />
                )}
                {adminTab === 'alerts' && (
                  <AdminAlerts alerts={alerts} profiles={profiles} chatBans={chatBans} onAction={handleAlertAction}
                    onDismiss={dismissAlert}
                    onUnban={(id) => setChatBans((prev) => prev.filter((x) => x !== id))} />
                )}

                {adminTab === 'dashboard' && (<>
                {/* REAL-TIME VISITOR & PLATFORM ANALYTICS */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                  {[
                    { label: 'Registered Profiles', val: profiles.length },
                    { label: 'Male / Female Split', val: `${profiles.filter((p) => p.gender === 'Male').length}M / ${profiles.filter((p) => p.gender === 'Female').length}F` },
                    { label: 'Approved Profiles', val: profiles.filter((p) => p.status === 'approved').length },
                    { label: 'Pending Approval', val: profiles.filter((p) => p.status === 'pending').length },
                    { label: 'Rishta Done', val: profiles.filter((p) => p.rishtaDone).length },
                    { label: 'Return Requests', val: profiles.filter((p) => p.reopenRequest).length },
                    { label: 'Deactivated', val: profiles.filter((p) => p.status === 'deactivated').length },
                    { label: 'Deleted Accounts', val: deletedMembers.length },
                    { label: 'Blocked Accounts', val: profiles.filter((p) => p.status === 'blocked').length },
                  ].map((stat) => (
                    <div key={stat.label} className="p-4 rounded-2xl bg-white border border-[#E8C9D5] shadow-2xs">
                      <p className="text-[11px] text-[#493B42]/65">{stat.label}</p>
                      <p className="text-xl font-bold text-[#493B42] mt-1">{stat.val}</p>
                    </div>
                  ))}
                </div>

                <AdminStats stats={LOCAL_MODE ? null : adminStats} local={{ interests, messages: chatMessages, favourites }} />

                </>)}

                {adminTab === 'settings' && <SiteSettings site={site} onSave={saveSite} notify={notify} />}
                {adminTab === 'ai' && <AiSettings token={adminToken} notify={notify} activity={alerts.slice(0, 20).map((x) => ({ from: x.fromName, to: x.toName, text: x.text, at: x.at }))} />}
                {adminTab === 'settings' && <PageEditor pages={customPages} setPages={setCustomPages} notify={notify} />}

                {adminTab === 'profiles' && <FeaturedPanel profiles={profiles} onToggle={toggleFeatured} />}

                {/* Member Registry Moderation Table */}
                {adminTab === 'profiles' && (() => {
                  const found = profiles.filter((p) => `${p.firstName} ${p.lastName} ${p.city} ${p.email || ''} ${p.mobile || ''}`.toLowerCase().includes(memberSearch.trim().toLowerCase()));
                  return (
                <div className="p-6 rounded-3xl bg-white border border-[#E8C9D5] overflow-x-auto space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-bold text-base">All Registered Profiles & Governance</h2>
                    </div>
                    <input dir="ltr" value={memberSearch} onChange={(e) => { setMemberSearch(e.target.value); setMemberPage(1); }} placeholder="Search name, city, email or phone" aria-label="Search members"
                      className="w-full sm:w-72 px-3.5 py-2 rounded-xl bg-[#FFFAFC] border border-[#E8C9D5] text-xs" />
                  </div>
                  <table className="w-full text-xs text-start">
                    <thead>
                      <tr className="border-b border-[#F3E5EB] text-[#493B42]/70">
                        <th className="py-2.5 px-2 text-start">Member</th>
                        <th className="py-2.5 px-2 text-start">Gender / Age</th>
                        <th className="py-2.5 px-2 text-start">City & Qualification</th>
                        <th className="py-2.5 px-2 text-start">Contact (Admin Only)</th>
                        <th className="py-2.5 px-2 text-start">Status</th>
                        <th className="py-2.5 px-2 text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3E5EB]">
                      {found.map((p) => (
                        <tr key={p.id} className="hover:bg-[#FFFAFC]">
                          <td className="py-2.5 px-2 font-semibold flex items-center gap-2">
                            <Photo src={p.photoUrl || BLANK_PHOTO} alt={p.firstName} className="w-7 h-7 rounded-lg object-cover" />
                            <span>{p.firstName} {p.lastName}</span>
                          </td>
                          <td className="py-2.5 px-2">{p.gender} • {p.age}y</td>
                          <td className="py-2.5 px-2">{p.city} — {p.qualification}</td>
                          <td dir="ltr" className="py-2.5 px-2 font-mono text-[11px]">{p.mobile} • {p.email}</td>
                          <td className="py-2.5 px-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                                p.status === 'approved'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : p.status === 'blocked'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {p.status}
                            </span>
                            {p.rishtaDone && <span className="ms-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-600 text-white">Rishta done</span>}
                            {p.reopenRequest && <p dir="auto" className="mt-1 max-w-[16rem] whitespace-pre-wrap break-words text-amber-800">Return request: {p.reopenRequest.reason}</p>}
                            {marriageInfo('en', p) && <p className="mt-1">{p.maritalStatus} • {marriageInfo('en', p)}</p>}
                          </td>
                          <td className="py-2.5 px-2 text-end space-x-1.5">
                            {p.status === 'approved' && (
                              <button onClick={() => toggleFeatured(p)} className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${p.isFeatured ? 'bg-amber-400 text-[#3B2331]' : 'bg-[#FFF1F5] text-[#493B42]'}`}>
                                {p.isFeatured ? '★ Featured' : '☆ Feature'}
                              </button>
                            )}
                            {p.reopenRequest && [true, false].map((accept) => (
                              <button key={String(accept)}
                                onClick={async () => {
                                  const result = await adminAction(adminToken, 'reopen', { profileId: p.id, accept });
                                  if (result.error) return notify(result.error, 'error');
                                  setProfiles((prev) => prev.map((item) => (item.id === p.id ? { ...item, reopenRequest: null, ...(accept ? { rishtaDone: false, doneAt: null } : {}) } : item)));
                                  notify(accept ? `${p.firstName} is public again.` : `Request from ${p.firstName} rejected.`);
                                }}
                                className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${accept ? 'bg-emerald-600 text-white' : 'bg-rose-100 text-rose-800'}`}>
                                {accept ? 'Accept return' : 'Reject return'}
                              </button>
                            ))}
                            {p.status !== 'deactivated' && (
                            <button
                              onClick={async () => {
                                const result = await adminAction(adminToken, 'approve', { profileId: p.id });
                                if (result.error) return notify(result.error, 'error');
                                setProfiles((prev) =>
                                  prev.map((item) => (item.id === p.id ? { ...item, status: 'approved' } : item))
                                );
                                notify(`${p.firstName} approved.`);
                              }}
                              className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold"
                            >
                              Approve
                            </button>
                            )}
                            <button
                              onClick={async () => {
                                const nextAction = p.status === 'blocked' ? 'unblock' : 'block';
                                const result = await adminAction(adminToken, nextAction, { profileId: p.id });
                                if (result.error) return notify(result.error, 'error');
                                setProfiles((prev) =>
                                  prev.map((item) =>
                                    item.id === p.id
                                      ? { ...item, status: item.status === 'blocked' ? 'approved' : 'blocked' }
                                      : item
                                  )
                                );
                                notify(`Updated block state for ${p.firstName}.`);
                              }}
                              className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold"
                            >
                              {p.status === 'blocked' ? 'Unblock' : 'Block'}
                            </button>
                            <button
                              onClick={async () => {
                                if (!window.confirm(`Delete ${p.firstName} ${p.lastName} permanently?`)) return;
                                const result = await adminAction(adminToken, 'delete', { profileId: p.id });
                                if (result.error) return notify(result.error, 'error');
                                setProfiles((prev) => prev.filter((item) => item.id !== p.id));
                                notify(`Deleted profile ${p.firstName}.`);
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                  );
                })()}

                {adminTab === 'profiles' && (
                  <div data-deleted className="p-6 rounded-3xl bg-white border border-[#E8C9D5] space-y-2 text-xs">
                    <h3 className="font-bold text-sm">Deleted accounts ({deletedMembers.length})</h3>
                    {!deletedMembers.length && <p className="text-[#493B42]/65">None yet.</p>}
                    {deletedMembers.map((d) => <p key={d.id + d.at}><b>{d.name || 'Member'}</b>{d.city ? `, ${d.city}` : ''} • {new Date(d.at).toLocaleString()} • {d.by === 'admin' ? 'removed by admin' : 'deleted by member'}</p>)}
                  </div>
                )}

                {/* Reports, Admin Password & Audit Logs */}
                {(adminTab === 'dashboard' || adminTab === 'settings') && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {adminTab === 'dashboard' && <div className="p-6 rounded-3xl bg-white border border-[#E8C9D5] space-y-3">
                    <h3 className="font-bold text-sm">Reported Profiles Queue</h3>
                    {reports.map((r) => (
                      <div key={r.id} className="p-3 rounded-2xl bg-[#FFFAFC] border border-[#F3E5EB] text-xs space-y-1.5">
                        <div className="flex justify-between font-semibold">
                          <span>Target: {r.targetName}</span>
                          <span className="uppercase text-[10px]">{r.status}</span>
                        </div>
                        <p className="text-[#493B42]/75">{r.reason}</p>
                        {r.status === 'open' && (
                          <button
                            onClick={() => {
                              setReports((prev) =>
                                prev.map((item) => (item.id === r.id ? { ...item, status: 'resolved' } : item))
                              );
                              notify('Report marked resolved.');
                            }}
                            className="px-3 py-1 rounded-lg bg-[#E8C9D5] font-semibold text-[11px]"
                          >
                            Mark Resolved
                          </button>
                        )}
                      </div>
                    ))}
                  </div>}

                  {adminTab === 'settings' && <><AdminCredentials notify={notify} />

                  <div className="p-6 rounded-3xl bg-white border border-[#E8C9D5] space-y-3">
                    <h3 className="font-bold text-sm">Security Audit Log</h3>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {auditLogs.map((l) => (
                        <div key={l.id} className="p-2.5 rounded-xl bg-[#FFFAFC] border border-[#F3E5EB] text-xs flex justify-between gap-2">
                          <span>{l.action}</span>
                          <span className="text-[#493B42]/50 shrink-0">{l.time}</span>
                        </div>
                      ))}
                    </div>
                  </div></>}
                </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ------------------------------------------------------------------- */}
        {/* 8. FULLY TRANSLATED HOW IT WORKS / ABOUT US / CONTACT US / LEGAL    */}
        {/* ------------------------------------------------------------------- */}
        {activeView === 'stories' && site.showStories !== false && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6">
            <h1 className="text-2xl sm:text-3xl font-bold text-center text-[#493B42]">{t.successStories}</h1>
            <StoryCards t={t} people={storyPeople('page')} blank={BLANK_PHOTO} />
          </div>
        )}

        {(activeView === 'how' || activeView === 'about' || activeView === 'contact' || activeView === 'legal') && (
          <InfoPage t={t} lang={lang} view={activeView} legalTab={legalTab} setLegalTab={setLegalTab} custom={customPages} notify={notify} site={site}
            onStart={() => setActiveView(currentUser ? 'browse' : 'register')} />
        )}
      </main>

      {/* ===================================================================== */}
      {/* SIDE DRAWER FOR FAVOURITES, INTERESTS, MUTUAL CHAT & NOTIFICATIONS    */}
      {/* ===================================================================== */}
      {activeDrawer && currentUser && (
        <div className="fixed inset-0 z-[9998] bg-[#493B42]/35 backdrop-blur-xl flex justify-end">
          <div
            style={{ backgroundColor: '#FFFFFF' }}
            className="w-full max-w-lg h-[100dvh] bg-white border-s-2 border-[#E8C9D5] shadow-2xl flex flex-col"
          >
            <div className="p-5 border-b border-[#F3E5EB] flex items-center justify-between bg-[#FFF1F5]">
              <h3 className="font-bold text-base text-[#493B42]">
                {activeDrawer === 'favourites' && `${t.favouritesBtn} (${favourites.length})`}
                {activeDrawer === 'interests' && t.interestsBtn}
                {activeDrawer === 'chat' && t.chatTitle}
                {activeDrawer === 'notifications' && t.notificationsBtn}
              </h3>
              <button
                onClick={() => setActiveDrawer(null)}
                className="p-2 rounded-xl bg-white border border-[#E8C9D5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`flex-1 min-h-0 ${activeDrawer === 'chat' ? 'flex flex-col p-3 sm:p-4' : 'overflow-y-auto p-5 space-y-4'}`}>
              {activeDrawer === 'favourites' && (
                <>
                  {favourites.length === 0 ? (
                    <p className="text-xs text-[#493B42]/70 text-center py-10">{t.noFavouritesMsg}</p>
                  ) : (
                    favourites.map((favId) => {
                      const prof = profiles.find((p) => p.id === favId);
                      if (!prof) return null;
                      return (
                        <div
                          key={favId}
                          className="p-3.5 rounded-2xl bg-[#FFFAFC] border border-[#E8C9D5] flex items-center justify-between gap-3"
                        >
                          <div
                            onClick={() => {
                              setActiveDrawer(null);
                              handleOpenProfile(prof);
                            }}
                            className="flex items-center gap-3 cursor-pointer"
                          >
                            <Photo src={prof.photoUrl || BLANK_PHOTO} alt={prof.firstName} className="w-12 h-12 rounded-xl object-cover" />
                            <div>
                              <p className="font-bold text-xs text-[#493B42]">
                                {prof.firstName} {prof.lastName}, {prof.age}
                              </p>
                              <p className="text-[11px] text-[#493B42]/70">{prof.city} • {prof.profession}</p>
                            </div>
                          </div>
                          <button
                            onClick={() => toggleFavourite(prof.id)}
                            className="p-2 rounded-xl bg-rose-50 text-rose-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </>
              )}

              {activeDrawer === 'interests' && (
                <div className="space-y-5">
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#493B42]/70">
                      {t.receivedInterestsTitle} ({userReceivedInterests.length})
                    </h4>
                    {userReceivedInterests.length === 0 ? (
                      <p className="text-xs text-[#493B42]/65">{t.noInterestsMsg}</p>
                    ) : (
                      userReceivedInterests.map((item) => {
                        const sender = profiles.find((p) => p.id === item.senderId);
                        if (!sender) return null;
                        return (
                          <div key={item.id} className="p-3.5 rounded-2xl bg-[#FFF1F5] border border-[#E8C9D5] space-y-2 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-bold">{sender.firstName} {sender.lastName} ({sender.city})</span>
                              <span className="px-2 py-0.5 rounded-full bg-white text-[10px] font-semibold uppercase">{label(t, item.status)}</span>
                            </div>
                            <p className="text-[#493B42]/80">{interestText(item.message)}</p>
                            {item.status === 'accepted' && meetNote}
                            {item.status === 'pending' ? (
                              <div className="flex gap-2 pt-1">
                                <button
                                  onClick={() => handleInterestAction(item.id, 'accepted')}
                                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold"
                                >
                                  {t.acceptBtn}
                                </button>
                                <button
                                  onClick={() => handleInterestAction(item.id, 'rejected')}
                                  className="px-3 py-1.5 rounded-xl bg-white border border-[#E8C9D5]"
                                >
                                  {t.declineBtn}
                                </button>
                              </div>
                            ) : item.status === 'accepted' ? (
                              <button
                                onClick={() => {
                                  setActiveChatInterestId(item.id);
                                  setActiveDrawer('chat');
                                }}
                                className="px-3 py-1.5 rounded-xl bg-[#493B42] text-white font-semibold"
                              >
                                {t.openChatBtn}
                              </button>
                            ) : null}
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-[#F3E5EB]">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#493B42]/70">
                      {t.sentInterestsTitle} ({userSentInterests.length})
                    </h4>
                    {userSentInterests.length === 0 ? (
                      <p className="text-xs text-[#493B42]/65">{t.noInterestsMsg}</p>
                    ) : (
                      userSentInterests.map((item) => {
                        const receiver = profiles.find((p) => p.id === item.receiverId);
                        if (!receiver) return null;
                        return (
                          <div key={item.id} className="p-3.5 rounded-2xl bg-[#FFFAFC] border border-[#E8C9D5] flex items-center justify-between gap-2 text-xs">
                            <div>
                              <p className="font-bold">{receiver.firstName} {receiver.lastName}</p>
                              <p className="text-[11px] text-[#493B42]/65">{receiver.city} • {t.statusWord}: {label(t, item.status)}</p>
                            </div>
                            {item.status === 'accepted' ? (
                              <button
                                onClick={() => {
                                  setActiveChatInterestId(item.id);
                                  setActiveDrawer('chat');
                                }}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold"
                              >
                                {t.openChatBtn}
                              </button>
                            ) : (
                              <button
                                onClick={() => handleInterestAction(item.id, 'withdrawn')}
                                className="px-3 py-1.5 rounded-xl bg-white border border-[#E8C9D5]"
                              >
                                {t.withdrawBtn}
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {activeDrawer === 'chat' && (
                <div className="flex-1 min-h-0 flex flex-col gap-3">
                  {acceptedConnections.length === 0 ? (
                    <p className="text-xs text-[#493B42]/70 text-center py-10">{t.noInterestsMsg}</p>
                  ) : (
                    <>
                      <div className="flex gap-2 overflow-x-auto pb-1 shrink-0">
                        {acceptedConnections.map((conn) => {
                          const partnerId = conn.senderId === currentUser.id ? conn.receiverId : conn.senderId;
                          const partner = profiles.find((p) => p.id === partnerId);
                          if (!partner) return null;
                          return (
                            <button
                              key={conn.id}
                              onClick={() => { setActiveChatInterestId(conn.id); if (editing) { setEditing(null); setChatInput(''); } }}
                              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border shrink-0 ${
                                activeChatInterestId === conn.id
                                  ? 'bg-[#E8C9D5] border-[#493B42]/30'
                                  : 'bg-[#FFFAFC] border-[#F3E5EB]'
                              }`}
                            >
                              {partner.firstName} {partner.lastName}
                              {unreadByChat.some((m) => m.interestId === conn.id) && (
                                <span className="msg-badge !static ms-1.5">{unreadByChat.filter((m) => m.interestId === conn.id).length}</span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {(() => {
                        const activeRel =
                          acceptedConnections.find((c) => c.id === activeChatInterestId) ||
                          acceptedConnections[0];
                        if (!activeRel) return null;
                        const thread = visibleTo(chatMessages, currentUser.id).filter((m) => m.interestId === activeRel.id);
                        const menuItem = msgMenu && thread.find((m) => m.id === msgMenu.id);

                        return (
                          <div className="flex-1 min-h-0 flex flex-col gap-2">
                            {meetNote}
                            <div ref={threadRef} data-thread className="flex-1 min-h-0 overflow-y-auto p-3 rounded-2xl bg-[#FFFAFC] border border-[#F3E5EB] space-y-2.5">
                              {thread.map((msg) => {
                                const mine = msg.senderId === currentUser.id;
                                return (
                                  <div
                                    key={msg.id}
                                    data-msg={msg.id}
                                    // like WhatsApp: swipe a message sideways (or double-click it) to reply
                                    onTouchStart={(e) => { swipe.current = [e.touches[0].clientX, e.touches[0].clientY]; }}
                                    onTouchEnd={(e) => {
                                      const [x, y] = swipe.current || [];
                                      const dx = e.changedTouches[0].clientX - x;
                                      if (!msg.deleted && Math.abs(dx) > 60 && Math.abs(e.changedTouches[0].clientY - y) < 40) startReply(msg.id);
                                    }}
                                    onDoubleClick={() => { if (!msg.deleted) startReply(msg.id); }}
                                    className={`flex items-center gap-1 rounded-2xl ${mine ? 'flex-row-reverse' : ''}`}
                                  >
                                    <div
                                      className={`max-w-[80%] px-3.5 py-2 rounded-2xl text-xs ${
                                        mine
                                          ? 'bg-[#E8C9D5] text-[#493B42]'
                                          : 'bg-white border border-[#F3E5EB] text-[#493B42]'
                                      }`}
                                    >
                                      {msg.replyTo && !msg.deleted && (() => {
                                        const original = thread.find((m) => m.id === msg.replyTo);
                                        return (
                                          <button type="button" data-quote onClick={() => showOriginal(msg.replyTo)} className="block w-full min-w-32 mb-1.5 px-2.5 py-1.5 rounded-lg bg-white/70 border-s-4 border-[#8C5869] text-start">
                                            <b className="block text-[10px] text-[#8C5869]">{original?.senderId === currentUser.id ? replyWords.you : profiles.find((p) => p.id === original?.senderId)?.firstName}</b>
                                            <span dir="auto" className="block text-[11px] line-clamp-2 break-words">{quoteText(original)}</span>
                                          </button>
                                        );
                                      })()}
                                      {msg.deleted
                                        ? <span dir="auto" className="italic text-[#493B42]/55">{msg.deletedByAdmin ? t.msgAdminRemoved : t.msgWasDeleted}</span>
                                        : msg.voice ? <VoiceNote message={msg} /> : <span dir="auto">{msg.text}</span>}
                                      {msg.edited && !msg.deleted && <span data-edited className="ms-1.5 text-[9px] italic text-[#493B42]/55">{lang === 'ur' ? 'ترمیم شدہ' : lang === 'hi' ? 'संपादित' : 'edited'}</span>}
                                      {msg.editedByAdmin && !msg.deleted && <span data-admin-edited className="block mt-1 text-[10px] font-semibold text-[#8C5869]">{t.msgAdminEdited}</span>}
                                      <span dir="ltr" className="float-end ms-2 mt-1.5 inline-flex items-center gap-0.5 text-[9px] text-[#493B42]/55">
                                        {msg.time}
                                        {mine && !msg.deleted && (
                                          <span data-tick={msg.status || 'sent'} className={msg.status === 'seen' ? 'text-[#1596E8]' : 'text-[#6B6468]'}>
                                            {msg.status === 'seen' || msg.status === 'delivered' ? <CheckCheck className="w-3.5 h-3.5" strokeWidth={2.6} /> : <Check className="w-3.5 h-3.5" strokeWidth={2.6} />}
                                          </span>
                                        )}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      title={t.msgOptions}
                                      aria-label={t.msgOptions}
                                      aria-haspopup="true"
                                      aria-expanded={msgMenu?.id === msg.id}
                                      onClick={(e) => {
                                        const el = e.currentTarget;
                                        setMsgMenu((open) => (open?.id === msg.id ? null : { id: msg.id, anchor: { current: el } }));
                                      }}
                                      className="p-1.5 shrink-0 rounded-full text-[#493B42]/45 hover:bg-[#F3E5EB] hover:text-[#493B42]"
                                    >
                                      <MoreVertical className="w-4 h-4" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>

                            {menuItem && (
                              <GlassPopup anchorRef={msgMenu.anchor} open onClose={closeMsgMenu} minWidth={210}>
                                {!menuItem.deleted && (
                                  <button type="button" className="glass-option" data-reply onClick={() => { startReply(menuItem.id); closeMsgMenu(); }}>
                                    <span>{replyWords.reply}</span>
                                  </button>
                                )}
                                {canEdit(menuItem) && (
                                  <button type="button" className="glass-option" data-edit onClick={() => { setReplying(null); setEditing(menuItem.id); setChatInput(menuItem.text); closeMsgMenu(); }}>
                                    <span>{lang === 'ur' ? 'ترمیم کریں' : lang === 'hi' ? 'संपादित करें' : 'Edit message'}</span>
                                  </button>
                                )}
                                <button type="button" className="glass-option" data-delete="me" onClick={() => removeMessage(deleteForMe)}>
                                  <span>{t.deleteForMe}</span>
                                </button>
                                {menuItem.senderId === currentUser.id && !menuItem.deleted && (
                                  <button type="button" className="glass-option !text-[#B3261E]" data-delete="all" onClick={() => removeMessage(deleteForEveryone)}>
                                    <span>{t.deleteForAll}</span>
                                  </button>
                                )}
                              </GlassPopup>
                            )}

                            {editing && thread.some((m) => m.id === editing) && (
                              <div data-editing className="flex items-center justify-between gap-2 px-4 py-1.5 rounded-xl bg-[#FFF1F5] border border-[#E8C9D5] text-xs shrink-0">
                                <span>{lang === 'ur' ? 'پیغام میں ترمیم' : lang === 'hi' ? 'संदेश संपादित हो रहा है' : 'Editing message'}</span>
                                <button type="button" aria-label="Cancel editing" onClick={() => { setEditing(null); setChatInput(''); }} className="font-bold px-2">✕</button>
                              </div>
                            )}
                            {replying && thread.some((m) => m.id === replying) && (
                              <div data-replying className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FFF1F5] border-s-4 border-[#8C5869] text-xs shrink-0">
                                <div className="flex-1 min-w-0">
                                  <b className="block text-[10px] text-[#8C5869]">{replyWords.to} {thread.find((m) => m.id === replying).senderId === currentUser.id ? replyWords.you : profiles.find((p) => p.id === thread.find((m) => m.id === replying).senderId)?.firstName}</b>
                                  <span dir="auto" className="block truncate">{quoteText(thread.find((m) => m.id === replying))}</span>
                                </div>
                                <button type="button" aria-label="Cancel reply" onClick={() => setReplying(null)} className="font-bold px-2">✕</button>
                              </div>
                            )}
                            <form onSubmit={handleSendChatMessage} className="flex gap-2 shrink-0">
                              <input
                                ref={chatBox}
                                type="text"
                                value={chatInput}
                                onChange={(e) => setChatInput(e.target.value)}
                                placeholder={t.chatPlaceholder}
                                className="flex-1 min-w-0 px-4 py-3 rounded-full bg-white border border-[#E8C9D5] text-base sm:text-sm"
                              />
                              <button
                                type="submit"
                                title={t.sendBtn}
                                aria-label={t.sendBtn}
                                className="w-12 h-12 shrink-0 rounded-full bg-[#493B42] hover:bg-[#6F4757] text-white flex items-center justify-center"
                              >
                                <Send className="w-5 h-5 rtl:-scale-x-100" />
                              </button>
                            </form>
                          </div>
                        );
                      })()}
                    </>
                  )}
                </div>
              )}

              {activeDrawer === 'notifications' && (
                <div className="space-y-2.5">
                  {userNotifications.length === 0 ? (
                    <p className="text-xs text-[#493B42]/65 text-center py-8">{t.noNotifications}</p>
                  ) : (
                    userNotifications.map((n) => (
                      <div key={n.id} className="p-3.5 rounded-2xl bg-[#FFFAFC] border border-[#E8C9D5] text-xs space-y-1">
                        <div className="flex justify-between font-bold">
                          <span>{lang === 'ur' || lang === 'en' ? (lang === 'ur' ? n.titleUr : n.titleEn) : /accept|confirm/i.test(n.titleEn) ? t.msgAccepted : t.interestSent}</span>
                          <span className="text-[10px] text-[#493B42]/55">{n.time}</span>
                        </div>
                        {(lang === 'ur' || lang === 'en') && <p className="text-[#493B42]/80">{lang === 'ur' ? n.bodyUr : n.bodyEn}</p>}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MEMBER LOGIN REQUIRED GATE MODAL (WHEN GUEST CLICKS A PROFILE)        */}
      {/* ===================================================================== */}
      {loginGateModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-[#493B42]/35 backdrop-blur-xl flex items-center justify-center p-4">
          <div
            style={{ backgroundColor: '#FFFFFF' }}
            className="max-w-md w-full p-7 rounded-3xl bg-white border-2 border-[#E8C9D5] shadow-2xl space-y-5 text-center"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FFF1F5] border border-[#E8C9D5] flex items-center justify-center">
              <Lock className="w-7 h-7 text-[#493B42]" />
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-bold text-[#493B42]">{t.loginRequiredModalTitle}</h3>
              <p className="text-xs text-[#493B42]/80 leading-relaxed">
                {t.loginRequiredModalDesc}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setLoginGateModalOpen(false);
                  setActiveView('login');
                }}
                className="py-3 rounded-xl bg-[#E8C9D5] hover:bg-[#dfb3c4] text-[#493B42] font-bold text-xs shadow-xs"
              >
                {t.login}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginGateModalOpen(false);
                  setActiveView('register');
                }}
                className="py-3 rounded-xl bg-[#FFF1F5] hover:bg-[#E8C9D5]/50 text-[#493B42] border border-[#E8C9D5] font-bold text-xs"
              >
                {t.register}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setLoginGateModalOpen(false)}
              className="text-xs text-[#493B42]/65 hover:text-[#493B42] underline"
            >
              {t.backToProfiles}
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* REPORT PROFILE MODAL                                                  */}
      {/* ===================================================================== */}
      {reportModalProfile && (
        <div className="fixed inset-0 z-50 bg-[#493B42]/35 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-3xl bg-white border border-[#F3E5EB] shadow-2xl space-y-4">
            <h3 className="font-bold text-base text-[#493B42]">
              {t.reportProfile}: {reportModalProfile.firstName} {reportModalProfile.lastName}
            </h3>
            <textarea
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFAFC] border border-[#F3E5EB] text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setReportModalProfile(null)}
                className="px-4 py-2 rounded-xl border border-[#F3E5EB] text-xs"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                onClick={submitReport}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
              >
                {t.reportProfile}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* RECEPTION-THEMED LUXURY FOOTER (PAGE LINKS)    */}
      {/* ===================================================================== */}
      {activeView !== 'admin' && (
      <footer onClick={(e) => { if (e.target.closest('button')) window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="footer-wrap relative z-10 mt-16 overflow-hidden px-3 sm:px-6 pb-6 pt-10 bg-gradient-to-b from-transparent via-[#E8C9D5]/45 to-[#B8909E]/55 text-[#493B42]">
        <span aria-hidden="true" className="bubble w-44 h-44 -top-10 start-[8%]" />
        <span aria-hidden="true" className="bubble w-28 h-28 bottom-2 end-[6%]" />
        <div className="glass-3d relative max-w-7xl mx-auto rounded-[2rem] overflow-hidden">
          <div className="px-6 sm:px-10 py-10 grid grid-cols-2 md:grid-cols-4 gap-8">
            <div className="col-span-2 space-y-4">
              <BrandEmblem t={t} />
              <p className="text-xs max-w-md leading-relaxed">{t.footerTagline}</p>
              <button onClick={() => setActiveView(currentUser ? 'dashboard' : 'register')} className="btn-3d px-6 py-2.5 rounded-full text-white text-xs font-bold">
                {currentUser ? t.dashboard : t.createProfile}
              </button>
            </div>
            <div className="footer-card text-xs">
              <h4 className="font-bold mb-3 pb-2 border-b border-[#B8909E]/40">{t.platformWord}</h4>
              <ul className="space-y-1">
                <li><button onClick={() => setActiveView('home')} className="footer-link">{t.home}</button></li><li><button onClick={() => setActiveView('browse')} className="footer-link">{t.browseProfiles}</button></li><li><button onClick={() => setActiveView('how')} className="footer-link">{t.howItWorks}</button></li><li><button onClick={() => setActiveView('about')} className="footer-link">{t.aboutUs}</button></li>{site.showStories !== false && <li><button onClick={() => setActiveView('stories')} className="footer-link">{t.successStories}</button></li>}
              </ul>
            </div>
            <div className="footer-card text-xs">
              <h4 className="font-bold mb-3 pb-2 border-b border-[#B8909E]/40">{t.trustLegal}</h4>
              <ul className="space-y-1">
                <li><button onClick={() => { setLegalTab('privacy'); setActiveView('legal'); }} className="footer-link">{t.privacyPolicy}</button></li><li><button onClick={() => { setLegalTab('terms'); setActiveView('legal'); }} className="footer-link">{t.termsConditions}</button></li><li><button onClick={() => { setLegalTab('faq'); setActiveView('legal'); }} className="footer-link">{t.faq}</button></li><li><button onClick={() => setActiveView('contact')} className="footer-link">{t.contactUs}</button></li>
              </ul>
            </div>
          </div>
          <div className="px-6 sm:px-10 py-4 bg-[#B8909E]/25 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span>© {new Date().getFullYear()} {t.brand} • {t.rightsReserved}</span>
            <SiteLinks site={site} />
          </div>
        </div>
      </footer>
      )}
    </div>
  );
}