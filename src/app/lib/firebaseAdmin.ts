import 'server-only';
import { getApps, initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

function loadServiceAccount() {
  const json = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (json) { try { return JSON.parse(json); } catch {} }

  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  if (b64) { try { return JSON.parse(Buffer.from(b64, 'base64').toString('utf8')); } catch {} }

  const projectId   = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  let privateKey    = process.env.FIREBASE_PRIVATE_KEY || '';
  privateKey = privateKey.replace(/\\n/g, '\n');   // <— critical to fix PEM newlines

  if (projectId && clientEmail && privateKey) {
    return { project_id: projectId, client_email: clientEmail, private_key: privateKey };
  }
  return null;
}

const svc = loadServiceAccount();

const app = getApps()[0] || initializeApp(
  svc
    ? { credential: cert({
        projectId: (svc as any).project_id,
        clientEmail: (svc as any).client_email,
        privateKey: (svc as any).private_key,
      }) }
    : { credential: applicationDefault() } // works if GOOGLE_APPLICATION_CREDENTIALS is set
);

export const adminAuth = getAuth(app);
export const adminDb   = getFirestore(app);
