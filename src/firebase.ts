import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  initializeFirestore,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyDpgNwm5oZm6SlGggmgCOtx9nZ5kfB53iE',
  authDomain: 'make-brilliant.firebaseapp.com',
  projectId: 'make-brilliant',
  storageBucket: 'make-brilliant.firebasestorage.app',
  messagingSenderId: '181111302191',
  appId: '1:181111302191:web:b8af0a812fa4986ac33eda',
  measurementId: 'G-EMYD5P5EK4',
};

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

const app = initializeApp(firebaseConfig);

export const db = initializeFirestore(app, {
  experimentalAutoDetectLongPolling: true,
});
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

if (typeof window !== 'undefined') {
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
  | 'permission-denied';

let currentStatus: FirestoreConnectionStatus = 'checking';
const statusListeners = new Set<(status: FirestoreConnectionStatus) => void>();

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

export async function testConnection(): Promise<FirestoreConnectionStatus> {
  setConnectionStatus('checking');
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    setConnectionStatus('connected');
    return 'connected';
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      setConnectionStatus('offline');
      return 'offline';
    }
    if (message.includes('Missing or insufficient permissions') || message.includes('permission-denied')) {
      setConnectionStatus('permission-denied');
      return 'permission-denied';
    }
    setConnectionStatus('connected');
    return 'connected';
  }
}

void testConnection();
