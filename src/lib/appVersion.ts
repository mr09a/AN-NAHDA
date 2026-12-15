const env: Record<string, string | undefined> =
  ((import.meta as unknown as { env?: Record<string, string | undefined> }).env) || {};

export const APP_ID = env.VITE_APP_ID || 'com.annahda.madrasa.portal';
export const APP_VERSION = env.VITE_APP_VERSION || '1.0.0';
export const BUILD_NUMBER = Number(env.VITE_BUILD_NUMBER || '0') || 0;
export const BUILD_EPOCH = Number(env.VITE_BUILD_EPOCH || '0') || 0;
export const BUILD_DATE = env.VITE_BUILD_DATE || '';
export const BUILT_GITHUB_REPO = env.VITE_GITHUB_REPO || '';
export const BUILT_GIT_SHA = env.VITE_GIT_SHA || '';
export const BUILT_CERT_SHA256 = env.VITE_APK_CERT_SHA256 || '';

export function isNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export function isRunningInsideBundledApk(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    isNativeAndroidApp() &&
    (window.location.hostname === 'localhost' || window.location.protocol === 'capacitor:')
  );
}

export function inferGithubRepoFromLocation(): string {
  if (typeof window === 'undefined') return '';
  const host = window.location.hostname.toLowerCase();
  if (!host.endsWith('.github.io')) return '';
  const owner = host.replace(/\.github\.io$/, '').trim();
  const pathParts = window.location.pathname.split('/').filter(Boolean);
  if (!owner || pathParts.length === 0) return '';
  return `${owner}/${pathParts[0]}`;
}

export function getAssetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relativePath.replace(/^\/+/, '')}`;
}

export function normalizeGithubRepo(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const withoutOrigin = trimmed
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = withoutOrigin.split('/').filter(Boolean);
  if (parts.length < 2) return '';
  return `${parts[0]}/${parts[1]}`.slice(0, 160);
}

export function getGithubPagesUrl(repoSlug: string): string {
  const clean = normalizeGithubRepo(repoSlug);
  if (!clean) return '';
  const [owner, repo] = clean.split('/');
  return `https://${owner.toLowerCase()}.github.io/${repo}/`;
}

export function getGithubPagesDomain(repoSlug: string): string {
  const clean = normalizeGithubRepo(repoSlug);
  if (!clean) return '';
  const [owner] = clean.split('/');
  return `${owner.toLowerCase()}.github.io`;
}

export function getGithubLatestApkUrl(repoSlug: string): string {
  const clean = normalizeGithubRepo(repoSlug);
  if (!clean) return '';
  return `https://github.com/${clean}/releases/latest/download/An-Nahda-Madrasa.apk`;
}

export function parseVersionBuildNumber(tagOrVersion: string): number {
  const cleaned = tagOrVersion.trim().replace(/^v/i, '');
  const parts = cleaned.split('.');
  if (parts.length >= 3) {
    const n = parseInt(parts[2], 10);
    if (!Number.isNaN(n)) return n;
  }
  const match = cleaned.match(/(\d+)$/);
  return match ? parseInt(match[1], 10) : 0;
}

const REMEMBERED_GITHUB_REPO_KEY = 'annahda_github_repo_v1';
const SEEN_COMMIT_SHA_KEY = 'annahda_seen_commit_sha_v1';

export function getRememberedGithubRepo(): string {
  if (typeof window === 'undefined') return '';
  try {
    return normalizeGithubRepo(localStorage.getItem(REMEMBERED_GITHUB_REPO_KEY) || '');
  } catch {
    return '';
  }
}

export function saveRememberedGithubRepo(rawRepo: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = normalizeGithubRepo(rawRepo);
    if (clean) {
      localStorage.setItem(REMEMBERED_GITHUB_REPO_KEY, clean);
    }
  } catch {
    // ignore storage errors
  }
}

export interface GithubReleaseInfo {
  tagName: string;
  version: string;
  buildNumber: number;
  apkDownloadUrl: string;
  releasePageUrl: string;
  publishedAt: string;
  releaseBody: string;
  hasApkAsset: boolean;
  hasNewerBuild: boolean;
}

export interface LiveWebUpdateInfo {
  version: string;
  buildNumber: number;
  buildEpoch: number;
  gitSha: string;
  pagesUrl: string;
  hasNewerWebBuild: boolean;
}

export interface GithubCommitUpdateInfo {
  sha: string;
  shortSha: string;
  message: string;
  committedAt: string;
  commitUrl: string;
  hasNewerCommit: boolean;
}

export interface VersionComparisonInput {
  localVersion: string;
  localBuildNumber: number;
  localBuildEpoch: number;
  localGitSha: string;
  isBundledApk: boolean;
  isGithubPagesHost: boolean;
}

export function evaluateLiveWebUpdate(
  remote: {
    version?: string;
    buildNumber?: number;
    buildEpoch?: number;
    gitSha?: string;
  },
  local: VersionComparisonInput
): boolean {
  const remoteEpoch = Number(remote.buildEpoch || 0);
  const remoteBuild = Number(remote.buildNumber || 0);
  const remoteSha = (remote.gitSha || '').trim();
  const localSha = local.localGitSha.trim();

  // Exact commit match: Pages & APK built from the same commit never trigger false updates
  if (localSha && remoteSha && localSha === remoteSha) {
    return false;
  }

  // Only detect OTA web updates when running on GitHub Pages or inside the bundled APK
  if (!local.isBundledApk && !local.isGithubPagesHost) {
    return false;
  }

  // When unversioned inside APK (rare manual build), offer live Pages OTA if Pages exists
  if (local.localBuildEpoch === 0 && local.localBuildNumber === 0) {
    return local.isBundledApk && (remoteBuild > 0 || remoteEpoch > 0);
  }

  // Inside bundled APK, buildNumber belongs to build-apk workflow while remoteBuild belongs to deploy-pages workflow.
  // Compare gitSha + buildEpoch (> 5 min margin) so parallel runs on the same push never false-trigger.
  if (local.isBundledApk) {
    if (localSha && remoteSha && localSha !== remoteSha && remoteEpoch >= local.localBuildEpoch) {
      return true;
    }
    return local.localBuildEpoch > 0 && remoteEpoch > local.localBuildEpoch + 300_000;
  }

  // On GitHub Pages itself, buildNumber & gitSha come from the exact same workflow
  if (localSha && remoteSha && localSha !== remoteSha) {
    return remoteEpoch >= local.localBuildEpoch;
  }
  return (
    (local.localBuildNumber > 0 && remoteBuild > local.localBuildNumber) ||
    (local.localBuildEpoch > 0 && remoteEpoch > local.localBuildEpoch + 120_000)
  );
}

export function evaluateGithubReleaseNewer(
  remote: {
    version: string;
    remoteBuild: number;
    publishedEpoch: number;
  },
  local: {
    localVersion: string;
    localBuildNumber: number;
    localBuildEpoch: number;
  }
): boolean {
  // Primary authoritative check: sequential GitHub Actions run_number
  if (local.localBuildNumber > 0 && remote.remoteBuild > 0) {
    if (remote.remoteBuild > local.localBuildNumber) return true;
    // Allow 15+ min margin only if workflow run numbers were ever reset across a fork/new repo
    return (
      local.localBuildEpoch > 0 &&
      remote.publishedEpoch > 0 &&
      remote.publishedEpoch > local.localBuildEpoch + 900_000
    );
  }

  if (remote.remoteBuild > 0 && remote.version !== local.localVersion) {
    return true;
  }

  return (
    local.localBuildEpoch > 0 &&
    remote.publishedEpoch > 0 &&
    remote.publishedEpoch > local.localBuildEpoch + 900_000
  );
}

export async function checkGithubPagesLiveVersion(
  repoSlug: string
): Promise<LiveWebUpdateInfo | null> {
  const clean = normalizeGithubRepo(repoSlug);
  const pagesUrl = getGithubPagesUrl(clean);
  if (!pagesUrl) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${pagesUrl}version.json?t=${Date.now()}`, {
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      version?: string;
      buildNumber?: number;
      buildEpoch?: number;
      gitSha?: string;
    };
    const remoteEpoch = Number(data.buildEpoch || 0);
    const remoteBuild = Number(data.buildNumber || 0);
    const version = (data.version || '1.0.0').trim();
    const gitSha = (data.gitSha || '').trim();
    const isGithubPagesHost =
      typeof window !== 'undefined' &&
      window.location.hostname.toLowerCase().endsWith('.github.io');

    const hasNewerWebBuild = evaluateLiveWebUpdate(
      { version, buildNumber: remoteBuild, buildEpoch: remoteEpoch, gitSha },
      {
        localVersion: APP_VERSION,
        localBuildNumber: BUILD_NUMBER,
        localBuildEpoch: BUILD_EPOCH,
        localGitSha: BUILT_GIT_SHA,
        isBundledApk: isRunningInsideBundledApk(),
        isGithubPagesHost,
      }
    );

    return {
      version,
      buildNumber: remoteBuild,
      buildEpoch: remoteEpoch,
      gitSha,
      pagesUrl,
      hasNewerWebBuild,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkGithubLatestRelease(
  repoSlug: string
): Promise<GithubReleaseInfo | null> {
  const clean = normalizeGithubRepo(repoSlug);
  if (!clean) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`https://api.github.com/repos/${clean}/releases/latest?t=${Date.now()}`, {
      signal: controller.signal,
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      tag_name?: string;
      html_url?: string;
      published_at?: string;
      body?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };
    const tagName = (data.tag_name || '').trim();
    if (!tagName) return null;
    const remoteBuild = parseVersionBuildNumber(tagName);
    const apkAsset = (data.assets || []).find((a) =>
      (a.name || '').toLowerCase().endsWith('.apk')
    );
    const apkDownloadUrl =
      apkAsset?.browser_download_url || getGithubLatestApkUrl(clean);
    const version = tagName.replace(/^v/i, '');
    const publishedEpoch = data.published_at ? Date.parse(data.published_at) : 0;

    const hasNewerBuild = evaluateGithubReleaseNewer(
      { version, remoteBuild, publishedEpoch },
      {
        localVersion: APP_VERSION,
        localBuildNumber: BUILD_NUMBER,
        localBuildEpoch: BUILD_EPOCH,
      }
    );

    return {
      tagName,
      version,
      buildNumber: remoteBuild,
      apkDownloadUrl,
      releasePageUrl: data.html_url || `https://github.com/${clean}/releases/latest`,
      publishedAt: data.published_at || '',
      releaseBody: data.body || '',
      hasApkAsset: Boolean(apkAsset),
      hasNewerBuild,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkGithubLatestCommit(
  repoSlug: string
): Promise<GithubCommitUpdateInfo | null> {
  const clean = normalizeGithubRepo(repoSlug);
  if (!clean) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`https://api.github.com/repos/${clean}/commits?per_page=1&t=${Date.now()}`, {
      signal: controller.signal,
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return null;
    const list = (await res.json()) as Array<{
      sha?: string;
      html_url?: string;
      commit?: {
        message?: string;
        committer?: { date?: string };
        author?: { date?: string };
      };
    }>;
    const latest = Array.isArray(list) ? list[0] : null;
    const sha = (latest?.sha || '').trim();
    if (!sha) return null;

    const committedAt =
      latest?.commit?.committer?.date || latest?.commit?.author?.date || '';
    const commitEpoch = committedAt ? Date.parse(committedAt) : 0;
    const rawMsg = (latest?.commit?.message || '').split('\n')[0].trim();

    let seenSha = '';
    try {
      seenSha = localStorage.getItem(SEEN_COMMIT_SHA_KEY) || '';
      if (!seenSha) {
        localStorage.setItem(SEEN_COMMIT_SHA_KEY, sha);
        seenSha = sha;
      }
    } catch {
      // ignore storage errors
    }

    if (BUILT_GIT_SHA && BUILT_GIT_SHA === sha) {
      return {
        sha,
        shortSha: sha.slice(0, 7),
        message: rawMsg.slice(0, 120) || 'Repository updated',
        committedAt,
        commitUrl: latest?.html_url || `https://github.com/${clean}`,
        hasNewerCommit: false,
      };
    }

    const newerByEpoch =
      BUILD_EPOCH > 0 && commitEpoch > 0 && commitEpoch > BUILD_EPOCH + 180_000;
    const newerBySha = Boolean(seenSha && seenSha !== sha);

    return {
      sha,
      shortSha: sha.slice(0, 7),
      message: rawMsg.slice(0, 120) || 'Repository updated',
      committedAt,
      commitUrl: latest?.html_url || `https://github.com/${clean}`,
      hasNewerCommit: newerByEpoch || newerBySha,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function markGithubCommitSeen(sha: string): void {
  if (typeof window === 'undefined' || !sha.trim()) return;
  try {
    localStorage.setItem(SEEN_COMMIT_SHA_KEY, sha.trim());
  } catch {
    // ignore
  }
}

const INSTALLED_BUILD_KEY = 'annahda_installed_build_v1';
const PENDING_UPDATE_FLAG_KEY = 'annahda_pending_update_flag_v1';

export function checkAndRecordPostUpdate(): { updatedToVersion: string } | null {
  if (typeof window === 'undefined') return null;
  try {
    const rawPrev = localStorage.getItem(INSTALLED_BUILD_KEY);
    const pendingFlag = localStorage.getItem(PENDING_UPDATE_FLAG_KEY);
    const currentSignature = {
      version: APP_VERSION,
      buildNumber: BUILD_NUMBER,
      buildEpoch: BUILD_EPOCH,
    };
    localStorage.setItem(INSTALLED_BUILD_KEY, JSON.stringify(currentSignature));
    if (pendingFlag) {
      localStorage.removeItem(PENDING_UPDATE_FLAG_KEY);
      return { updatedToVersion: APP_VERSION };
    }
    if (!rawPrev) return null;
    const prev = JSON.parse(rawPrev) as {
      version?: string;
      buildNumber?: number;
      buildEpoch?: number;
    };
    const isNewer =
      (BUILD_NUMBER > 0 && typeof prev.buildNumber === 'number' && BUILD_NUMBER > prev.buildNumber) ||
      (BUILD_EPOCH > 0 && typeof prev.buildEpoch === 'number' && BUILD_EPOCH > prev.buildEpoch + 30_000) ||
      (prev.version && prev.version !== APP_VERSION && BUILD_NUMBER >= (prev.buildNumber || 0));
    return isNewer ? { updatedToVersion: APP_VERSION } : null;
  } catch {
    return null;
  }
}

export async function applyCleanWebUpdateAndReload(pagesUrl?: string): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PENDING_UPDATE_FLAG_KEY, String(Date.now()));
  } catch {
    // ignore
  }

  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // ignore cache cleanup failures
  }

  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        regs.map(async (r) => {
          if (r.waiting) {
            r.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
          await r.unregister().catch(() => undefined);
        })
      );
    }
  } catch {
    // ignore SW errors
  }

  if (isRunningInsideBundledApk() && pagesUrl) {
    const sep = pagesUrl.includes('?') ? '&' : '?';
    window.location.replace(`${pagesUrl}${sep}_v=${Date.now()}`);
    return;
  }

  const targetUrl = new URL(window.location.href);
  targetUrl.searchParams.set('_upd', String(Date.now()));
  window.location.replace(targetUrl.toString());
}

export interface UpdateSafetySelfCheckReport {
  checkedAt: string;
  packageId: string;
  localVersion: string;
  localBuildNumber: number;
  localGitSha: string;
  localCertSha256: string;
  runtimeEnvironment: 'bundled_apk' | 'github_pages' | 'web_portal';
  releaseCheck: {
    ok: boolean;
    tagName?: string;
    hasApkAsset?: boolean;
    releaseVersionCode?: string;
    releaseCertSha256?: string;
  };
  pagesCheck: {
    ok: boolean;
    version?: string;
    gitSha?: string;
    pagesUrl?: string;
  };
  cacheCleanReady: boolean;
}

export async function runUpdateSafetySelfCheck(
  repoSlug: string
): Promise<UpdateSafetySelfCheckReport> {
  const clean = normalizeGithubRepo(repoSlug);
  const [rel, web] = clean
    ? await Promise.all([
        checkGithubLatestRelease(clean),
        checkGithubPagesLiveVersion(clean),
      ])
    : [null, null];

  const versionCodeMatch = rel?.releaseBody.match(/Version Code:\s*`?(\d+)`?/i);
  const certMatch = rel?.releaseBody.match(/Signing SHA-256:\s*`?([A-F0-9:]+)`?/i);

  const runtimeEnvironment = isRunningInsideBundledApk()
    ? 'bundled_apk'
    : typeof window !== 'undefined' && window.location.hostname.toLowerCase().endsWith('.github.io')
      ? 'github_pages'
      : 'web_portal';

  return {
    checkedAt: new Date().toISOString(),
    packageId: APP_ID,
    localVersion: APP_VERSION,
    localBuildNumber: BUILD_NUMBER,
    localGitSha: BUILT_GIT_SHA ? BUILT_GIT_SHA.slice(0, 7) : '',
    localCertSha256: BUILT_CERT_SHA256,
    runtimeEnvironment,
    releaseCheck: {
      ok: Boolean(rel && rel.hasApkAsset),
      tagName: rel?.tagName,
      hasApkAsset: rel?.hasApkAsset,
      releaseVersionCode: versionCodeMatch?.[1],
      releaseCertSha256: certMatch?.[1],
    },
    pagesCheck: {
      ok: Boolean(web),
      version: web?.version,
      gitSha: web?.gitSha ? web.gitSha.slice(0, 7) : '',
      pagesUrl: web?.pagesUrl || getGithubPagesUrl(clean),
    },
    cacheCleanReady:
      typeof window !== 'undefined' &&
      ('caches' in window || 'serviceWorker' in navigator),
  };
}
