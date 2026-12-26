// এই ফাইলটি Firebase Auth সেশন শোনা, ক্যাশড অ্যাক্সেস লোড ও ওয়ার্কস্পেস অনুমতি যাচাই পরিচালনা করে।
import { useEffect } from 'react';
import { authEmailVerified } from '../../lib/authAccess';
import { consumePendingGoogleRedirect, subscribeAuthState } from '../../lib/firebase';
import {
  formatFirestoreLoadError,
  isSameAccessProfile,
  readCachedAccess,
  withTimeout,
  writeCachedAccess,
} from '../../lib/v2/fastLoad';
import {
  bootstrapDefaultWorkspace,
  bootstrapFirstAdmin,
  claimLegacyWorkspaceOwnership,
  claimWorkspaceMemberInvite,
  repairOwnMemberRecord,
  resolveWorkspaceAccess,
} from '../../lib/workspaceService';
import type { AppStateBag } from './useAppState';

export function useAppAuthSession(state: AppStateBag) {
  const {
    lang,
    workspace,
    setWorkspace,
    authUser,
    setAuthUser,
    setAuthResolved,
    setAccess,
    setAccessLoading,
    setAccessError,
    verifiedAccessKeyRef,
    verifyInFlightKeyRef,
    accessRefreshNonce,
    isOnline,
    setPreviewRole,
    guardianSignInInFlightRef,
    workspaceIdRef,
    quotaExhaustedUntilRef,
  } = state;

  useEffect(() => {
    let active = true;
    let resolvedOnce = false;
    void consumePendingGoogleRedirect().catch(() => null);
    const authSafetyTimer = window.setTimeout(() => {
      if (active && !resolvedOnce) {
        setAuthResolved(true);
      }
    }, 5_000);
    const unsub = subscribeAuthState((user) => {
      if (!active) return;
      resolvedOnce = true;
      window.clearTimeout(authSafetyTimer);
      setAuthUser(user);
      setAuthResolved(true);
      if (!user) {
        verifiedAccessKeyRef.current = null;
        verifyInFlightKeyRef.current = null;
        setAccess(null);
        setAccessError(null);
        setPreviewRole(null);
        return;
      }
      const cached = readCachedAccess(workspaceIdRef.current, user.uid);
      if (cached) {
        setAccess((prev) => (isSameAccessProfile(prev, cached) ? prev : cached));
        setAccessError(null);
      }
    });
    return () => {
      active = false;
      window.clearTimeout(authSafetyTimer);
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!workspace || !authUser) return;
    if (authUser.isAnonymous && guardianSignInInFlightRef.current) return;

    const verificationKey = `${workspace.id}:${authUser.uid}:${accessRefreshNonce}`;
    if (
      verifiedAccessKeyRef.current === verificationKey ||
      verifyInFlightKeyRef.current === verificationKey
    ) {
      return;
    }

    let active = true;
    const isExplicitRecheck = accessRefreshNonce > 0;
    const cachedRaw = readCachedAccess(workspace.id, authUser.uid);
    const cached = authUser.isAnonymous && cachedRaw?.kind === 'none' ? null : cachedRaw;
    const recheckKey = `annahda_access_recheck_ts:${workspace.id}:${authUser.uid}`;
    const RECHECK_INTERVAL_MS = 6 * 60 * 60_000;

    if (cached && cached.kind !== 'none' && !isExplicitRecheck) {
      verifiedAccessKeyRef.current = verificationKey;
      setAccess((prev) => (isSameAccessProfile(prev, cached) ? prev : cached));
      setAccessLoading(false);
      setAccessError(null);

      let needsQuietRefresh = false;
      if (Date.now() >= quotaExhaustedUntilRef.current) {
        try {
          const lastTs = Number(localStorage.getItem(recheckKey) || 0);
          needsQuietRefresh = !lastTs || Date.now() - lastTs >= RECHECK_INTERVAL_MS;
        } catch {
          needsQuietRefresh = false;
        }
      }
      if (!needsQuietRefresh || !isOnline) {
        return;
      }

      verifyInFlightKeyRef.current = verificationKey;
      void resolveWorkspaceAccess(workspace.id, authUser, { preferCache: true })
        .then((fresh) => {
          if (!active) return;
          if (fresh.kind !== 'none' || fresh.status === 'suspended') {
            writeCachedAccess(workspace.id, authUser.uid, fresh);
            setAccess((prev) => (isSameAccessProfile(prev, fresh) ? prev : fresh));
            try {
              localStorage.setItem(recheckKey, String(Date.now()));
            } catch {
              // ignore storage errors
            }
          }
        })
        .catch((recheckErr) => {
          const formatted = formatFirestoreLoadError(recheckErr, 'members', lang);
          if (formatted.code === 'resource-exhausted') {
            quotaExhaustedUntilRef.current = Date.now() + 5 * 60_000;
          }
        })
        .finally(() => {
          if (verifyInFlightKeyRef.current === verificationKey) {
            verifyInFlightKeyRef.current = null;
          }
        });
      return () => {
        active = false;
      };
    }

    verifyInFlightKeyRef.current = verificationKey;
    if (!cached || isExplicitRecheck) {
      setAccessLoading(true);
    }
    setAccessError(null);
    void (async () => {
      try {
        let ws = workspace;
        const timeoutMsg =
          lang === 'bn'
            ? 'অনুমতি যাচাই হতে বেশি সময় লাগছে — ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
            : 'Access verification timed out — check your connection and try again.';
        let resolved = await withTimeout(
          resolveWorkspaceAccess(ws.id, authUser, { preferCache: !isExplicitRecheck }),
          15_000,
          timeoutMsg
        );

        const isAlreadyActiveOwnerAdmin =
          ws.ownerId && ws.ownerId === authUser.uid && resolved.kind === 'admin';
        const needsOwnerBootstrap =
          !authUser.isAnonymous &&
          Boolean(ws.ownerId) &&
          ws.ownerId === authUser.uid &&
          resolved.kind !== 'admin';

        const isSuspended =
          resolved.status === 'suspended' ||
          resolved.reason === 'member_suspended' ||
          resolved.reason === 'guardian_suspended';

        if (needsOwnerBootstrap) {
          await bootstrapFirstAdmin(ws.id, authUser).catch(() => null);
          resolved = await resolveWorkspaceAccess(ws.id, authUser, { preferCache: false });
        } else if (resolved.kind === 'none' && !isSuspended && !authUser.isAnonymous && !isAlreadyActiveOwnerAdmin) {
          let changed = false;
          const userEmail = (authUser.email || '').trim().toLowerCase();
          const wsOwnerEmail = (ws.ownerEmail || '').trim().toLowerCase();

          if (!ws.ownerId) {
            try {
              ws = await bootstrapDefaultWorkspace(authUser);
              if (active) setWorkspace(ws);
              changed = true;
            } catch {
              // Existing workspace may simply not be readable yet.
            }
          }

          const isEmailVerified = await authEmailVerified(authUser);

          if (isEmailVerified && (!ws.ownerId || (wsOwnerEmail && wsOwnerEmail === userEmail))) {
            try {
              const claimed = await claimLegacyWorkspaceOwnership(ws.id, authUser);
              if (claimed) {
                ws = claimed;
                if (active) setWorkspace(ws);
                changed = true;
              }
            } catch {
              // Not the verified legacy owner; continue with invite claim below.
            }
          }

          if (isEmailVerified) {
            const repaired = await repairOwnMemberRecord(ws.id, authUser).catch(() => null);
            if (repaired) changed = true;
          }

          let claimErrorMsg: string | null = null;
          if (!changed) {
            const claimedMember = await claimWorkspaceMemberInvite(ws.id, authUser).catch((err) => {
              claimErrorMsg = err instanceof Error ? err.message : null;
              return null;
            });
            if (claimedMember) changed = true;
          }

          if (changed) {
            resolved = await resolveWorkspaceAccess(ws.id, authUser, { preferCache: false });
          } else if (claimErrorMsg && active) {
            setAccessError(claimErrorMsg);
          }
        }

        if (active) {
          verifiedAccessKeyRef.current = verificationKey;
          writeCachedAccess(ws.id, authUser.uid, resolved);
          try {
            localStorage.setItem(recheckKey, String(Date.now()));
          } catch {
            // ignore storage errors
          }
          setAccess((prev) => (isSameAccessProfile(prev, resolved) ? prev : resolved));
        }
      } catch (err) {
        if (active) {
          const formatted = formatFirestoreLoadError(err, 'members', lang);
          if (formatted.code === 'resource-exhausted') {
            quotaExhaustedUntilRef.current = Date.now() + 5 * 60_000;
          }
          if (!cached) {
            setAccess(null);
          }
          setAccessError(`${formatted.title} — ${formatted.detail} (${formatted.code})`);
        }
      } finally {
        if (verifyInFlightKeyRef.current === verificationKey) {
          verifyInFlightKeyRef.current = null;
        }
        if (active) setAccessLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace?.id, authUser?.uid, accessRefreshNonce]);
}
