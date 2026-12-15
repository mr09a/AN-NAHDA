#!/usr/bin/env node
// Starts ONLY local Firebase Auth + Firestore emulators with a demo project.
// It never logs in to Firebase and never deploys to production.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const projectId = 'demo-an-nahda';
const firebaseBin = join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'firebase.cmd' : 'firebase');

function findJavaHome() {
  const candidates = [
    process.env.JAVA_HOME,
    join(root, '.tools', 'jre25'),
    resolve(root, '..', '.tools', 'jre25'),
    join(root, '.tools', 'jre'),
    resolve(root, '..', '.tools', 'jre'),
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(join(candidate, 'bin', 'java')));
}

const javaHome = findJavaHome();
const env = { ...process.env };
// Local emulator traffic must never go through a corporate/runtime proxy.
for (const key of ['http_proxy','https_proxy','all_proxy','HTTP_PROXY','HTTPS_PROXY','ALL_PROXY']) delete env[key];
env.NO_PROXY = '127.0.0.1,localhost';
env.no_proxy = env.NO_PROXY;
env.NODE_USE_ENV_PROXY = '0';
env.NO_UPDATE_NOTIFIER = '1';
env.CI = env.CI || 'true';
// Some sandboxes break the emulator's native Netty transport; NIO is reliable.
const localHome = join('/tmp', 'an-nahda-firebase-home');
mkdirSync(localHome, { recursive: true });
env.HOME = localHome;
env.XDG_CONFIG_HOME = join(localHome, '.config');
env.FIREBASE_EMULATORS_PATH = env.FIREBASE_EMULATORS_PATH || join(process.env.HOME || localHome, '.cache', 'firebase', 'emulators');
env.JAVA_TOOL_OPTIONS = [env.JAVA_TOOL_OPTIONS, '-Djava.net.preferIPv4Stack=true', '-Dio.netty.transport.noNative=true'].filter(Boolean).join(' ');
if (javaHome) {
  env.JAVA_HOME = javaHome;
  env.PATH = `${join(javaHome, 'bin')}${delimiter}${env.PATH || ''}`;
}

const javaCheck = spawnSync('java', ['-version'], { env, encoding: 'utf8' });
if (javaCheck.status !== 0) {
  console.error('Java 21+ পাওয়া যায়নি। Firebase Firestore emulator চালাতে Java 21 বা নতুন version install করে JAVA_HOME set করুন।');
  process.exit(1);
}
if (!existsSync(firebaseBin)) {
  console.error('firebase-tools পাওয়া যায়নি। আগে `bun install` চালান।');
  process.exit(1);
}

console.log(`Starting local Auth + Firestore emulators for ${projectId} (no production access)...`);
const result = spawnSync(
  firebaseBin,
  [
    'emulators:exec',
    '--only', 'auth,firestore',
    '--project', projectId,
    'node tests/firestore-emulator.test.mjs',
  ],
  { cwd: root, env, stdio: 'inherit' },
);
process.exit(result.status ?? 1);
