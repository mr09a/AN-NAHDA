import { describe, expect, it } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  clearBackStackForTests,
  ensureBackHistoryGuard,
  getBackStackDepth,
  getBackStackIds,
  markBackGuardConsumed,
  restoreScrollAndOrigin,
  subscribeBackStack,
} from '../src/lib/backNavigation';

const ROOT = path.resolve(import.meta.dir, '..');

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Back navigation & scroll/origin restoration', () => {
  it('supports back stack subscriptions and clean reset', () => {
    clearBackStackForTests();
    expect(getBackStackDepth()).toBe(0);
    expect(getBackStackIds()).toEqual([]);

    const unsub = subscribeBackStack(() => {});
    expect(typeof unsub).toBe('function');
    unsub();
    ensureBackHistoryGuard('test');
    markBackGuardConsumed();
  });

  it('restoreScrollAndOrigin scrolls immediately to the exact saved non-zero Y position and focuses connected origin', async () => {
    const originalWindow = (globalThis as Record<string, unknown>).window;
    const scrollCalls: Array<{ top: number; behavior?: string }> = [];
    const listeners = new Map<string, Set<EventListener>>();
    let focusCalls = 0;

    const fakeWindow = {
      innerHeight: 800,
      scrollTo(opts: { top: number; behavior?: string } | number, y?: number) {
        if (typeof opts === 'number') {
          scrollCalls.push({ top: y ?? 0 });
        } else {
          scrollCalls.push(opts);
        }
      },
      addEventListener(type: string, fn: EventListener) {
        const set = listeners.get(type) || new Set();
        set.add(fn);
        listeners.set(type, set);
      },
      removeEventListener(type: string, fn: EventListener) {
        listeners.get(type)?.delete(fn);
      },
      setTimeout: (fn: () => void, ms?: number) => setTimeout(fn, Math.min(ms ?? 0, 5)),
      clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
      requestAnimationFrame: (fn: () => void) => {
        const id = setTimeout(fn, 0) as unknown as number;
        return id;
      },
      cancelAnimationFrame: (id: number) => clearTimeout(id as unknown as ReturnType<typeof setTimeout>),
    };

    const fakeOrigin = {
      isConnected: true,
      focus(opts?: { preventScroll?: boolean }) {
        if (opts?.preventScroll) focusCalls += 1;
      },
      getBoundingClientRect() {
        return { top: 200, bottom: 260 };
      },
      scrollIntoView() {
        // should not be needed when inside viewport
      },
    } as unknown as HTMLElement;

    (globalThis as Record<string, unknown>).window = fakeWindow;
    try {
      const cancel = restoreScrollAndOrigin(742.4, fakeOrigin);
      expect(scrollCalls[0]).toEqual({ top: 742, behavior: 'auto' });
      await new Promise((r) => setTimeout(r, 20));
      expect(focusCalls).toBeGreaterThanOrEqual(1);
      expect(scrollCalls.every((c) => c.top === 742 && c.behavior === 'auto')).toBe(true);
      cancel();
    } finally {
      (globalThis as Record<string, unknown>).window = originalWindow;
    }
  });

  it('App.tsx saves scrollY/settingsSection, exposes window.__annahdaHandleBack, guards hashchange, and never forces top:0 on back', () => {
    const navBackSrc = readText('src/hooks/app/useAppNavigationAndBack.ts');
    const coreSyncSrc = readText('src/hooks/app/useAppCoreSync.ts');

    // Gesture-blessed guard & native bridge
    expect(navBackSrc).toContain('installGestureHistoryGuard');
    expect(navBackSrc).toContain('win.__annahdaHandleBack = () => handleBackRef.current(true, \'native\')');
    expect(navBackSrc).toContain('attachCapacitorBack');

    // Hashchange suppressed during internal replaceState
    expect(coreSyncSrc).toContain('if (suppressHashChangeRef.current) return;');

    // History captures exact scrollY, settingsSection, and origin element
    expect(navBackSrc).toContain('scrollY: currentScrollY');
    expect(navBackSrc).toContain('getLastInteractionElement()');
    expect(navBackSrc).toContain('lastTabScrollRef.current.set(activeTab, currentScrollY)');

    // Back handler restores scroll & origin, and never calls scrollTo({ top: 0 })
    const backStart = navBackSrc.indexOf('const handleGlobalBack =');
    const backEnd = navBackSrc.indexOf('handleBackRef.current = handleGlobalBack;');
    expect(backStart).toBeGreaterThan(0);
    expect(backEnd).toBeGreaterThan(backStart);
    const backBody = navBackSrc.slice(backStart, backEnd);
    expect(backBody).toContain('restoreScrollAndOrigin(prev.scrollY, originEl)');
    expect(backBody).toContain('restoreScrollAndOrigin(overviewScrollY, null)');
    expect(backBody).not.toContain('scrollTo({ top: 0');
    expect(backBody).toContain('অ্যাপ থেকে বের হতে আবার ব্যাক চাপুন');
    expect(backBody).toContain("if (source === 'native')");
  });

  it('StudentsAndMissingView registers class drill-down on the back stack and restores All Classes scroll position', () => {
    const stuSrc = readText('src/components/StudentsAndMissingView.tsx');
    expect(stuSrc).toContain("'students-class-drilldown'");
    expect(stuSrc).toContain('enteredClassFromAll');
    expect(stuSrc).toContain('allClassesScrollYRef.current');
    expect(stuSrc).toContain('restoreScrollAndOrigin(allClassesScrollYRef.current, lastClassTriggerRef.current)');
    expect(stuSrc).toContain('onClick={returnToAllClasses}');
  });

  it('Android APK MainActivity.java routes hardware Back through window.__annahdaHandleBack before exiting', () => {
    const zipSrc = readText('src/lib/androidApkProjectZip.ts');
    const mainIdx = zipSrc.indexOf('MainActivity.java');
    expect(mainIdx).toBeGreaterThan(0);
    const java = zipSrc.slice(mainIdx, zipSrc.indexOf('.github/workflows/build-apk.yml', mainIdx));
    expect(java).toContain('window.__annahdaHandleBack');
    expect(java).toContain('"\\"handled\\"".equals(value)');
    expect(java).toContain('"\\"exit\\"".equals(value)');
    expect(java).toContain('OnBackPressedCallback');
  });

  it('Capacitor native plugin AnNahdaGoogleAuthPlugin.java guards hardware Back with window.__annahdaHandleBack and double-back fallback', () => {
    const pluginJava = readText(
      'plugins/annahda-google-auth/android/src/main/java/com/annahda/googleauth/AnNahdaGoogleAuthPlugin.java'
    );
    expect(pluginJava).toContain('registerNativeBackGuard(activity, webView)');
    expect(pluginJava).toContain('OnBackPressedCallback');
    expect(pluginJava).toContain('window.__annahdaHandleBack');
    expect(pluginJava).toContain('lastFallbackBackAtMs');
    expect(pluginJava).toContain('অ্যাপ থেকে বের হতে আবার ব্যাক চাপুন');
  });
});
