// এই ফাইলটি অ্যাপের GitHub রিলিজ, লাইভ ওয়েব বিল্ড এবং কমিট আপডেট যাচাই ও প্রয়োগ পরিচালনা করে।
import { useEffect, useMemo } from 'react';
import {
  applyCleanWebUpdateAndReload,
  BUILT_GITHUB_REPO,
  checkGithubLatestCommit,
  checkGithubLatestRelease,
  checkGithubPagesLiveVersion,
  DEFAULT_GITHUB_REPO,
  getRememberedGithubRepo,
  inferGithubRepoFromLocation,
  isRunningInsideBundledApk,
  markGithubCommitSeen,
  normalizeGithubRepo,
  saveRememberedGithubRepo,
} from '../../lib/appVersion';
import type { AppStateBag } from './useAppState';

export function useAppUpdateChecks(state: AppStateBag) {
  const {
    lang,
    authUser,
    setReleaseInfo,
    liveWebUpdate,
    setLiveWebUpdate,
    setCommitInfo,
    setDismissedCommitSha,
    autoSyncEnabled,
    setAutoSyncEnabled,
    setCheckingUpdate,
    setDismissedUpdateTag,
    setDismissedWebEpoch,
    showToast,
  } = state;

  const effectiveGithubRepo = useMemo(
    () =>
      normalizeGithubRepo(
        BUILT_GITHUB_REPO ||
          getRememberedGithubRepo() ||
          inferGithubRepoFromLocation() ||
          DEFAULT_GITHUB_REPO
      ),
    []
  );
  const verifiedEmail = authUser?.email?.trim().toLowerCase() || null;

  useEffect(() => {
    if (!effectiveGithubRepo) return;
    saveRememberedGithubRepo(effectiveGithubRepo);
    let active = true;
    let lastCheckAt = 0;

    const runUpdateChecks = async () => {
      const nowMs = Date.now();
      if (nowMs - lastCheckAt < 15 * 60_000) return;
      lastCheckAt = nowMs;
      const [rel, web, commit] = await Promise.all([
        checkGithubLatestRelease(effectiveGithubRepo),
        checkGithubPagesLiveVersion(effectiveGithubRepo),
        checkGithubLatestCommit(effectiveGithubRepo),
      ]);
      if (!active) return;
      if (rel) setReleaseInfo(rel);
      if (commit) setCommitInfo(commit);
      if (web) {
        setLiveWebUpdate(web);
        if (
          web.hasNewerWebBuild &&
          isRunningInsideBundledApk() &&
          autoSyncEnabled &&
          !document.querySelector('[role="dialog"], [data-unsaved-work="true"]')
        ) {
          void applyCleanWebUpdateAndReload(web.pagesUrl);
        }
      }
    };

    void runUpdateChecks();

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void runUpdateChecks();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveGithubRepo, autoSyncEnabled]);

  const handleMarkCommitSeen = (sha: string) => {
    markGithubCommitSeen(sha);
    setDismissedCommitSha(sha);
    setCommitInfo((cur) =>
      cur && cur.sha === sha ? { ...cur, hasNewerCommit: false } : cur
    );
  };

  const handleCheckGithubUpdate = async () => {
    if (!effectiveGithubRepo) {
      showToast(
        lang === 'bn'
          ? 'প্রথমে সেটিংসে আপনার GitHub রিপোজিটরি যুক্ত করুন'
          : 'Configure your GitHub repository in Settings first'
      );
      return;
    }
    setCheckingUpdate(true);
    try {
      const [info, webInfo, commit] = await Promise.all([
        checkGithubLatestRelease(effectiveGithubRepo),
        checkGithubPagesLiveVersion(effectiveGithubRepo),
        checkGithubLatestCommit(effectiveGithubRepo),
      ]);
      setReleaseInfo(info);
      if (webInfo) setLiveWebUpdate(webInfo);
      if (commit) setCommitInfo(commit);

      if (webInfo?.hasNewerWebBuild) {
        setDismissedWebEpoch(0);
        if (isRunningInsideBundledApk()) {
          await applyCleanWebUpdateAndReload(webInfo.pagesUrl);
          return;
        }
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          await reg?.update();
        }
        showToast(
          lang === 'bn'
            ? `নতুন ওয়েব আপডেট (v${webInfo.version}) পাওয়া গেছে — রিফ্রেশ করে নিন`
            : `New web update (v${webInfo.version}) ready — refresh to apply`
        );
      } else if (info?.hasNewerBuild) {
        setDismissedUpdateTag(null);
        showToast(
          lang === 'bn'
            ? `নতুন APK আপডেট v${info.version} পাওয়া গেছে!`
            : `New APK update v${info.version} available!`
        );
      } else if (commit?.hasNewerCommit) {
        setDismissedCommitSha('');
        showToast(
          lang === 'bn'
            ? `GitHub-এ নতুন কমিট (${commit.shortSha}) পাওয়া গেছে!`
            : `New GitHub commit (${commit.shortSha}) detected!`
        );
      } else if (!info && !webInfo && !commit) {
        showToast(
          lang === 'bn'
            ? 'আপডেট যাচাই করা যায়নি — ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন'
            : 'Could not check for updates — check your connection and try again'
        );
      } else {
        showToast(
          lang === 'bn'
            ? 'আপনার অ্যাপটি সর্বশেষ ভার্সনে আছে'
            : 'App is already up to date'
        );
      }
    } catch {
      showToast(
        lang === 'bn'
          ? 'আপডেট যাচাই করা যায়নি — ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন'
          : 'Could not check for updates — check your connection and try again'
      );
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleApplyLiveWebUpdate = async () => {
    try {
      localStorage.setItem('annahda_auto_sync_web', 'true');
      setAutoSyncEnabled(true);
    } catch {
      // ignore
    }
    await applyCleanWebUpdateAndReload(liveWebUpdate?.pagesUrl);
  };

  return {
    effectiveGithubRepo,
    verifiedEmail,
    handleMarkCommitSeen,
    handleCheckGithubUpdate,
    handleApplyLiveWebUpdate,
  };
}
