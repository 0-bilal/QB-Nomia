import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.qbsoftware.qbnomia',
  appName: 'QB-Nomia',
  webDir: 'dist',
  plugins: {
    // إخفاء التطبيق بالتطبيقات الأخيرة اختيار المستخدم (الأمان والخصوصية) — مطفأ عند البدء.
    PrivacyScreen: { enable: false },
    LocalNotifications: { smallIcon: 'ic_stat_qb', iconColor: '#F4F4F6' },
    // التحديث المباشر يدوي وذاتي الاستضافة (lib/liveUpdate): بدون فحص تلقائي من خوادم Capgo وبدون أي إحصاءات.
    CapacitorUpdater: { autoUpdate: false, statsUrl: '', updateUrl: '', channelUrl: '', resetWhenUpdate: true, appReadyTimeout: 10000 },
  },
}

export default config
