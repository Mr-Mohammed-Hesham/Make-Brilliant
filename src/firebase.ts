import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId || '(default)';

const app = initializeApp(firebaseConfig);

export const db = initializeFirestore(
  app,
  {
    experimentalAutoDetectLongPolling: true,
    experimentalLongPollingOptions: { timeoutSeconds: 20 },
    ignoreUndefinedProperties: true,
  },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

if (typeof window !== 'undefined' && firebaseConfig.measurementId) {
  void isSupported()
    .then((supported) => {
      if (supported) {
        getAnalytics(app);
      }
    })
    .catch(() => {});
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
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

export function isTransientFirestoreError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    message.includes('the client is offline') ||
    message.includes('code=unavailable') ||
    message.includes('Could not reach Cloud Firestore backend') ||
    message.includes('unavailable')
  );
}

export async function retryFirestoreOp<T>(
  operation: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 900
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isTransientFirestoreError(error) || attempt === maxAttempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, baseDelayMs * attempt));
    }
  }
  throw lastError;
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

export type FirestoreConnectionStatus =
  | 'checking'
  | 'connected'
  | 'offline'
  | 'webchannel-blocked'
  | 'permission-denied';

let currentStatus: FirestoreConnectionStatus = 'checking';
const statusListeners = new Set<(status: FirestoreConnectionStatus) => void>();
let activeConnectionCheck: Promise<FirestoreConnectionStatus> | null = null;

function setConnectionStatus(next: FirestoreConnectionStatus) {
  currentStatus = next;
  statusListeners.forEach((cb) => cb(next));
}

export function subscribeFirestoreStatus(
  cb: (status: FirestoreConnectionStatus) => void
): () => void {
  statusListeners.add(cb);
  cb(currentStatus);
  return () => {
    statusListeners.delete(cb);
  };
}

async function probeFirestoreRestReachability(): Promise<boolean> {
  if (typeof fetch !== 'function' || !firebaseConfig.projectId || !firebaseConfig.apiKey) {
    return false;
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4500);
  try {
    const encodedDb = encodeURIComponent(FIRESTORE_DATABASE_ID);
    const encodedKey = encodeURIComponent(firebaseConfig.apiKey);
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${encodedDb}/documents/test/connection?key=${encodedKey}`;
    const res = await fetch(url, { method: 'GET', signal: controller.signal });
    return res.status === 200 || res.status === 403 || res.status === 404;
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function testConnection(): Promise<FirestoreConnectionStatus> {
  if (activeConnectionCheck) {
    return activeConnectionCheck;
  }
  setConnectionStatus('checking');
  activeConnectionCheck = (async () => {
    try {
      await retryFirestoreOp(
        async () => {
          await getDocFromServer(doc(db, 'test', 'connection'));
        },
        2,
        800
      );
      setConnectionStatus('connected');
      return 'connected';
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (isTransientFirestoreError(error)) {
        const restReachable = await probeFirestoreRestReachability();
        if (restReachable) {
          console.warn(
            'Firestore HTTPS REST is reachable, but the live WebChannel stream was blocked by the browser, extension, VPN, or proxy.'
          );
          setConnectionStatus('webchannel-blocked');
          return 'webchannel-blocked';
        }
        console.warn(
          'Browser could not reach firestore.googleapis.com. Check internet connection, VPN, firewall, or ad-blocker.'
        );
        setConnectionStatus('offline');
        return 'offline';
      }
      if (
        message.includes('Missing or insufficient permissions') ||
        message.includes('permission-denied')
      ) {
        setConnectionStatus('permission-denied');
        return 'permission-denied';
      }
      setConnectionStatus('connected');
      return 'connected';
    } finally {
      activeConnectionCheck = null;
    }
  })();
  return activeConnectionCheck;
}

void testConnection();
