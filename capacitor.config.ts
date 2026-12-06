import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.qbsoftware.qbnomia',
  appName: 'QB-Nomia',
  webDir: 'dist',
  plugins: {
    // إخفاء التطبيق بالتطبيقات الأخيرة اختيار المستخدم (الأمان والخصوصية) — مطفأ عند البدء.
    PrivacyScreen: { enable: false },
    LocalNotifications: { smallIcon: 'ic_stat_qb', iconColor: '#F4F4F6' },
  },
}

export default config
