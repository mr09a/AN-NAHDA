export const APP_VERSION = (import.meta.env.VITE_APP_VERSION as string | undefined) || '1.0.0';
export const BUILD_NUMBER =
  Number((import.meta.env.VITE_BUILD_NUMBER as string | undefined) || '0') || 0;
export const BUILD_EPOCH =
  Number((import.meta.env.VITE_BUILD_EPOCH as string | undefined) || '0') || 0;
export const BUILD_DATE = (import.meta.env.VITE_BUILD_DATE as string | undefined) || '';
export const BUILT_GITHUB_REPO =
  (import.meta.env.VITE_GITHUB_REPO as string | undefined) || '';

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
  hasNewerBuild: boolean;
}

export interface LiveWebUpdateInfo {
  version: string;
  buildNumber: number;
  buildEpoch: number;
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
    };
    const remoteEpoch = Number(data.buildEpoch || 0);
    const remoteBuild = Number(data.buildNumber || 0);
    const version = (data.version || '1.0.0').trim();
    const hasNewerWebBuild =
      (BUILD_EPOCH > 0 && remoteEpoch > BUILD_EPOCH + 30_000) ||
      (BUILD_NUMBER > 0 && remoteBuild > BUILD_NUMBER) ||
      (BUILD_EPOCH === 0 && BUILD_NUMBER === 0 && (remoteBuild > 0 || remoteEpoch > 0));

    return {
      version,
      buildNumber: remoteBuild,
      buildEpoch: remoteEpoch,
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

    // Detect newer APK reliably using buildEpoch or buildNumber (or unversioned local preview builds)
    const newerByEpoch =
      BUILD_EPOCH > 0 && publishedEpoch > 0 && publishedEpoch > BUILD_EPOCH + 120_000;
    const newerByNumber =
      remoteBuild > 0 &&
      (BUILD_NUMBER > 0 ? remoteBuild > BUILD_NUMBER : version !== APP_VERSION);
    const hasNewerBuild = newerByEpoch || newerByNumber;

    return {
      tagName,
      version,
      buildNumber: remoteBuild,
      apkDownloadUrl,
      releasePageUrl: data.html_url || `https://github.com/${clean}/releases/latest`,
      publishedAt: data.published_at || '',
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

    const newerByEpoch =
      BUILD_EPOCH > 0 && commitEpoch > 0 && commitEpoch > BUILD_EPOCH + 120_000;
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
    localStorage.setItem('annahda_auto_sync_web', 'true');
    localStorage.setItem(PENDING_UPDATE_FLAG_KEY, String(Date.now()));
  } catch {
    // ignore
  }

  if (isRunningInsideBundledApk() && pagesUrl) {
    const sep = pagesUrl.includes('?') ? '&' : '?';
    window.location.replace(`${pagesUrl}${sep}_v=${Date.now()}`);
    return;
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
          await r.update().catch(() => undefined);
          if (r.waiting) {
            r.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        })
      );
    }
  } catch {
    // ignore SW errors
  }

  const targetUrl = new URL(window.location.href);
  targetUrl.searchParams.set('_upd', String(Date.now()));
  window.location.replace(targetUrl.toString());
}
