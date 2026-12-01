import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore, enableIndexedDbPersistence } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

function normalizeStorageBucket(rawBucket: string, projectId: string): string {
  const bucket = (rawBucket || '').trim();
  const pid = (projectId || '').trim();

  // If bucket is omitted, fall back to the default Firebase bucket convention.
  if (!bucket) return pid ? `${pid}.appspot.com` : '';

  // Accept gs://bucket-name
  if (bucket.startsWith('gs://')) return bucket.slice('gs://'.length);

  // If someone pasted the console URL form (rare), try to extract /b/{bucket}/
  const match = bucket.match(/\/b\/([^/]+)\//);
  if (match?.[1]) return match[1];

  // Common misconfiguration: using hosting domain instead of bucket name.
  // For Firebase Storage, the default bucket is typically {projectId}.appspot.com
  if (bucket.endsWith('.firebasestorage.app') && pid) return `${pid}.appspot.com`;

  return bucket;
}

const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID || '';
const rawStorageBucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '';
const storageBucket = normalizeStorageBucket(rawStorageBucket, projectId);

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId,
  storageBucket,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

// Initialize Firebase
let app: FirebaseApp;
let auth: Auth;
let db: Firestore;
let storage: FirebaseStorage;

try {
  if (rawStorageBucket && rawStorageBucket !== storageBucket) {
    // eslint-disable-next-line no-console
    console.warn(
      `[firebase] Normalized storageBucket from "${rawStorageBucket}" to "${storageBucket}". ` +
        `If uploads still fail, verify your Firebase Storage bucket name in .env.`,
    );
  }

  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  storage = getStorage(app);

  // Enable offline persistence for Firestore
  if (typeof window !== 'undefined') {
    enableIndexedDbPersistence(db).catch((err) => {
      if (err.code === 'failed-precondition') {
        // Multiple tabs open, persistence can only be enabled in one tab at a time
        console.warn('[firebase] Persistence failed: multiple tabs open');
      } else if (err.code === 'unimplemented') {
        // Browser doesn't support persistence
        console.warn('[firebase] Persistence not supported in this browser');
      } else {
        console.error('[firebase] Persistence error:', err);
      }
    });
  }
} catch (error) {
  console.error('Firebase initialization error:', error);
  throw error;
}

export { app, auth, db, storage };
export type { FirebaseApp, Auth, Firestore, FirebaseStorage };





