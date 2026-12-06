export const firebaseConfig = {
  apiKey: "AIzaSyD3rWogPgBnLdvkoG7cgYHYvPXuGSi_Kaw",
  authDomain: "installment-radar.firebaseapp.com",
  projectId: "installment-radar",
  storageBucket: "installment-radar.firebasestorage.app",
  messagingSenderId: "463849927907",
  appId: "1:463849927907:web:03e77f41c13cf256b101d6",
  measurementId: "G-WKQ7RCFVLW"
};

export const PALETTE = ['#18181b', '#3f3f46', '#52525b', '#27272a', '#18181b', '#3f3f46', '#18181b'];

export const MN = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

export const SETTINGS_STORAGE_KEY = 'installmentSettings';
export const LOCAL_SESSION_KEY = 'installmentLocalUser';
export const LOCAL_MODE_FLAG = 'installmentManualLocalMode';
export const CLOUD_DOC_BYTE_LIMIT = 800000;
export const localDataKey = uid => `installmentLocalData:${uid}`;
