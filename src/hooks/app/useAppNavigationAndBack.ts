// এই ফাইলটি অ্যাপের ন্যাভিগেশন মেনু, হিস্টরি, সিস্টেম ব্যাক বাটন ও অ্যান্ড্রয়েড/ব্রাউজার পপস্টেট পরিচালনা করে।
import { useEffect, useMemo } from 'react';
import type { SettingsSection } from '../../components/SettingsView';
import {
  ensureBackHistoryGuard,
  getBackStackDepth,
  getLastInteractionElement,
  installGestureHistoryGuard,
  markBackGuardArmed,
  markBackGuardConsumed,
  popTopBackLayer,
  restoreScrollAndOrigin,
  subscribeBackStack,
  useBackLayer,
  type NavHistoryEntry,
} from '../../lib/backNavigation';
import { getPortalRoleMeta, UI_TEXT } from '../../lib/i18n';
import type { ActivePortalRole, ActiveTab, StudentAdmission } from '../../types/madrasa';
import { buildAllNavItems, getAllowedTabsForRole } from './navMenuConfig';
import type { AppStateBag } from './useAppState';

export function useAppNavigationAndBack(
  state: AppStateBag,
  roles: {
    portalRole: ActivePortalRole;
    displayRole: ActivePortalRole;
    effectiveCanAdmin: boolean;
    unreadMessageCount: number;
    activeStudents: StudentAdmission[];
    missingDocsCount: number;
  }
) {
  const {
    lang,
    authResolved,
    accessLoading,
    authUser,
    access,
    routines,
    holidays,
    accessRequests,
    activeTab,
    setActiveTab,
    navHistory,
    setNavHistory,
    backStackDepth,
    setBackStackDepth,
    mobileMenuOpen,
    setMobileMenuOpen,
    filterClassId,
    setFilterClassId,
    filterMissingDocId,
    setFilterMissingDocId,
    setFilterResetNonce,
    settingsSection,
    setSettingsSection,
    setSettingsSectionNonce,
    modalOpen,
    setModalOpen,
    pinModalOpen,
    setPinModalOpen,
    androidGuideOpen,
    setAndroidGuideOpen,
    notificationsOpen,
    setNotificationsOpen,
    handleBackRef,
    exitConfirmUntilRef,
    lastBackHandledAtRef,
    programmaticExitRef,
    suppressHashChangeRef,
    navHistorySeqRef,
    originElMapRef,
    lastTabScrollRef,
    showToast,
  } = state;

  const {
    portalRole,
    displayRole,
    effectiveCanAdmin,
    unreadMessageCount,
    activeStudents,
    missingDocsCount,
  } = roles;

  useEffect(() => {
    try {
      const currentState = window.history.state as { annahdaRoot?: boolean } | null;
      if (!currentState?.annahdaRoot) {
        window.history.replaceState({ annahdaRoot: true }, '');
      }
      ensureBackHistoryGuard('rootGuard');
    } catch {
      // ignore restricted history environments
    }

    const cleanupGestureGuard = installGestureHistoryGuard(() => 'gestureRootGuard');
    const unsubscribeStack = subscribeBackStack(() => {
      setBackStackDepth(getBackStackDepth());
    });

    const onPopState = () => {
      if (programmaticExitRef.current) return;
      markBackGuardConsumed();
      handleBackRef.current(true, 'popstate');
    };
    window.addEventListener('popstate', onPopState);

    const win = window as unknown as {
      __annahdaHandleBack?: () => boolean;
      Capacitor?: {
        Plugins?: {
          App?: {
            addListener?: (
              event: string,
              cb: () => void
            ) => Promise<{ remove: () => void }> | { remove: () => void };
            exitApp?: () => void;
          };
        };
      };
    };

    win.__annahdaHandleBack = () => handleBackRef.current(true, 'native');

    let disposed = false;
    let capRemove: (() => void) | null = null;
    let retryTimer: number | null = null;
    let retryCount = 0;

    const attachCapacitorBack = () => {
      if (disposed || capRemove) return true;
      const capAppPlugin = win.Capacitor?.Plugins?.App;
      if (!capAppPlugin?.addListener) return false;

      const maybePromise = capAppPlugin.addListener('backButton', () => {
        handleBackRef.current(true, 'capacitor');
      });
      if (
        maybePromise &&
        typeof (maybePromise as Promise<{ remove: () => void }>).then === 'function'
      ) {
        void (maybePromise as Promise<{ remove: () => void }>).then((handle) => {
          if (disposed) {
            handle.remove();
          } else {
            capRemove = () => handle.remove();
          }
        });
      } else if (
        maybePromise &&
        typeof (maybePromise as { remove: () => void }).remove === 'function'
      ) {
        capRemove = () => (maybePromise as { remove: () => void }).remove();
      }
      return true;
    };

    if (!attachCapacitorBack()) {
      retryTimer = window.setInterval(() => {
        retryCount += 1;
        if (attachCapacitorBack() || retryCount >= 20) {
          if (retryTimer !== null) {
            window.clearInterval(retryTimer);
            retryTimer = null;
          }
        }
      }, 400);
    }

    return () => {
      disposed = true;
      if (retryTimer !== null) {
        window.clearInterval(retryTimer);
      }
      window.removeEventListener('popstate', onPopState);
      cleanupGestureGuard();
      unsubscribeStack();
      capRemove?.();
      delete win.__annahdaHandleBack;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useBackLayer(notificationsOpen, 'header-notifications-drawer', () =>
    setNotificationsOpen(false)
  );
  useBackLayer(pinModalOpen, 'unlock-pin-modal', () => setPinModalOpen(false));
  useBackLayer(mobileMenuOpen, 'mobile-sidebar-drawer', () =>
    setMobileMenuOpen(false)
  );

  const allowedTabsForRole = useMemo<ActiveTab[]>(
    () => getAllowedTabsForRole(displayRole),
    [displayRole]
  );

  useEffect(() => {
    if (!authResolved || accessLoading || (authUser && !access)) return;
    if (!allowedTabsForRole.includes(activeTab)) {
      setActiveTab('overview');
      setNavHistory([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authResolved, accessLoading, authUser, access, allowedTabsForRole, activeTab]);

  const t = UI_TEXT[lang];

  const allNavItems = buildAllNavItems({
    lang,
    displayRole,
    effectiveCanAdmin,
    routines,
    holidays,
    activeStudents,
    missingDocsCount,
    unreadMessageCount,
    accessRequests,
  });

  const navItems = allNavItems.filter((item) => allowedTabsForRole.includes(item.id));
  const roleMeta = getPortalRoleMeta(portalRole, lang);
  const displayRoleMeta = getPortalRoleMeta(displayRole, lang);
  const activeNavTitle = navItems.find((n) => n.id === activeTab)?.label || t.navOverview;

  const navigateTo = (
    nextTab: ActiveTab,
    opts?: {
      classId?: string;
      missingDocId?: string;
      resetFilters?: boolean;
      settingsSec?: SettingsSection;
    }
  ) => {
    if (!allowedTabsForRole.includes(nextTab)) {
      showToast(lang === 'bn' ? 'এই পেজ এই রোলের জন্য নয়' : 'This page is not available for this role');
      return;
    }
    const sameSpot =
      nextTab === activeTab &&
      (opts?.classId === undefined || opts.classId === filterClassId) &&
      (opts?.missingDocId === undefined || opts.missingDocId === filterMissingDocId);

    const currentScrollY = typeof window !== 'undefined' ? window.scrollY || 0 : 0;
    lastTabScrollRef.current.set(activeTab, currentScrollY);

    if (!sameSpot) {
      const entryId = navHistorySeqRef.current++;
      const originEl = getLastInteractionElement();
      if (originEl) {
        originElMapRef.current.set(entryId, originEl);
      }
      setNavHistory((prev) => {
        const nextList: Array<NavHistoryEntry<ActiveTab, SettingsSection>> = [
          ...prev.slice(-19),
          {
            id: entryId,
            tab: activeTab,
            filterClassId,
            filterMissingDocId,
            settingsSection,
            scrollY: currentScrollY,
            ts: Date.now(),
          },
        ];
        const keptIds = new Set(nextList.map((item) => item.id));
        originElMapRef.current.forEach((_el, key) => {
          if (!keptIds.has(key)) originElMapRef.current.delete(key);
        });
        return nextList;
      });
      try {
        window.history.pushState(
          { annahdaGuard: true, annahdaNav: true, tag: nextTab, ts: Date.now() },
          ''
        );
        markBackGuardArmed();
      } catch {
        // ignore history error
      }
    }

    if (opts?.classId !== undefined) setFilterClassId(opts.classId);
    if (opts?.missingDocId !== undefined) setFilterMissingDocId(opts.missingDocId);
    if (opts?.resetFilters) setFilterResetNonce((n) => n + 1);
    if (opts?.settingsSec !== undefined) {
      setSettingsSection(opts.settingsSec);
      setSettingsSectionNonce((n) => n + 1);
    }
    exitConfirmUntilRef.current = 0;
    setActiveTab(nextTab);
    suppressHashChangeRef.current = true;
    try {
      window.history.replaceState(window.history.state, '', `#/${nextTab}`);
    } catch {
      /* ignore */
    }
    window.setTimeout(() => {
      suppressHashChangeRef.current = false;
    }, 0);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleGlobalBack = (
    fromSystemBack = false,
    source: 'ui' | 'popstate' | 'capacitor' | 'native' = fromSystemBack ? 'popstate' : 'ui'
  ): boolean => {
    const ts = Date.now();
    if (fromSystemBack && ts - lastBackHandledAtRef.current < 220) {
      return true;
    }
    lastBackHandledAtRef.current = ts;
    const needsGuardRearm = source === 'popstate';

    const replaceHashSilently = (tab: ActiveTab) => {
      suppressHashChangeRef.current = true;
      try {
        window.history.replaceState(window.history.state, '', `#/${tab}`);
      } catch {
        /* ignore */
      }
      window.setTimeout(() => {
        suppressHashChangeRef.current = false;
      }, 0);
    };

    if (popTopBackLayer()) {
      if (needsGuardRearm) ensureBackHistoryGuard('layerUnwind');
      return true;
    }
    if (modalOpen) {
      setModalOpen(false);
      if (needsGuardRearm) ensureBackHistoryGuard('modalUnwind');
      return true;
    }
    if (notificationsOpen) {
      setNotificationsOpen(false);
      if (needsGuardRearm) ensureBackHistoryGuard('notifyUnwind');
      return true;
    }
    if (pinModalOpen) {
      setPinModalOpen(false);
      if (needsGuardRearm) ensureBackHistoryGuard('pinUnwind');
      return true;
    }
    if (androidGuideOpen) {
      setAndroidGuideOpen(false);
      if (needsGuardRearm) ensureBackHistoryGuard('guideUnwind');
      return true;
    }
    if (mobileMenuOpen) {
      setMobileMenuOpen(false);
      if (needsGuardRearm) ensureBackHistoryGuard('drawerUnwind');
      return true;
    }

    if (navHistory.length > 0) {
      exitConfirmUntilRef.current = 0;
      const prev = navHistory[navHistory.length - 1];
      const originEl = originElMapRef.current.get(prev.id) || null;
      originElMapRef.current.delete(prev.id);
      setNavHistory((list) => list.slice(0, -1));
      setActiveTab(prev.tab);
      setFilterClassId(prev.filterClassId);
      setFilterMissingDocId(prev.filterMissingDocId);
      if (prev.settingsSection !== undefined) {
        setSettingsSection(prev.settingsSection);
      }
      replaceHashSilently(prev.tab);
      restoreScrollAndOrigin(prev.scrollY, originEl);
      if (needsGuardRearm) ensureBackHistoryGuard('tabStepBack');
      return true;
    }

    if (activeTab !== 'overview') {
      exitConfirmUntilRef.current = 0;
      const overviewScrollY = lastTabScrollRef.current.get('overview') ?? 0;
      setActiveTab('overview');
      setFilterClassId('all');
      setFilterMissingDocId('all');
      replaceHashSilently('overview');
      restoreScrollAndOrigin(overviewScrollY, null);
      if (needsGuardRearm) ensureBackHistoryGuard('returnToOverview');
      return true;
    }

    if (fromSystemBack) {
      if (ts <= exitConfirmUntilRef.current) {
        const capAppPlugin = (window as unknown as {
          Capacitor?: { Plugins?: { App?: { exitApp?: () => void } } };
        }).Capacitor?.Plugins?.App;
        if (capAppPlugin?.exitApp) {
          capAppPlugin.exitApp();
          return false;
        }
        if (source === 'native') {
          return false;
        }
        programmaticExitRef.current = true;
        window.history.go(-2);
        return false;
      }

      exitConfirmUntilRef.current = ts + 2500;
      if (needsGuardRearm) ensureBackHistoryGuard('overviewExitConfirm');
      showToast(
        lang === 'bn'
          ? 'অ্যাপ থেকে বের হতে আবার ব্যাক চাপুন'
          : 'Press Back again to exit app'
      );
      return true;
    }
    return false;
  };

  handleBackRef.current = handleGlobalBack;

  const showGlobalBackButton =
    activeTab !== 'overview' || navHistory.length > 0 || backStackDepth > 0;

  return {
    t,
    allowedTabsForRole,
    allNavItems,
    navItems,
    roleMeta,
    displayRoleMeta,
    activeNavTitle,
    navigateTo,
    handleGlobalBack,
    showGlobalBackButton,
  };
}
