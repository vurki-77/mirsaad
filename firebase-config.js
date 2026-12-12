/*
 * إعدادات Firebase للمزامنة بين الأجهزة.
 *
 * من Firebase Console:
 *   Project settings ← General ← Your apps ← Web app ← SDK setup and configuration
 * انسخ كائن firebaseConfig والصقه مكان القيمة أدناه.
 *
 * مثال:
 * window.MARSAD_FIREBASE_CONFIG = {
 *   apiKey: "AIzaSy...",
 *   authDomain: "marsad-sync.firebaseapp.com",
 *   projectId: "marsad-sync",
 *   storageBucket: "marsad-sync.appspot.com",
 *   messagingSenderId: "1234567890",
 *   appId: "1:1234567890:web:abcdef123456"
 * };
 *
 * ملاحظة: هذه الإعدادات ليست سرية. الحماية تأتي من قواعد Firestore
 * ومن رمز المزامنة العشوائي الذي يولّده التطبيق.
 * يمكنك أيضاً ترك هذا الملف فارغاً ولصق الإعدادات من داخل التطبيق:
 * الإعدادات ← المزامنة ← إعداد Firebase.
 */
window.MARSAD_FIREBASE_CONFIG = null;
