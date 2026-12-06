import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig, type Plugin } from 'vite'

// بصمة بناء فريدة (git commit) تُعرض بشاشة "حول التطبيق" — تتغيّر تلقائيًا
// مع كل نشر بدون الحاجة لتذكّر رفع رقم الإصدار يدويًا في كل مرة.
function buildId(): string {
  try {
    return execSync('git rev-parse --short HEAD').toString().trim()
  } catch {
    return 'dev'
  }
}

/**
 * بصمة «الجزء الأصلي» من تطبيق الأندرويد: كل ما لا يقدر التحديث المباشر يغيّره
 * (ملفات android/ المتتبَّعة، إعداد Capacitor، وإصدارات إضافاته). أرقام الإصدار في
 * build.gradle مستثناة لأنها تتغيّر مع كل إصدار. لو تغيّرت البصمة، التحديث يحتاج APK جديد.
 */
function nativeHash(): string {
  const h = createHash('sha256')
  try {
    const files = execSync('git ls-files android capacitor.config.ts').toString().split('\n').filter(Boolean).sort()
    for (const f of files) {
      let content = readFileSync(f)
      if (f === 'android/app/build.gradle') {
        content = Buffer.from(content.toString('utf8').replace(/^\s*version(Code|Name)\b.*$/gm, ''))
      }
      h.update(f).update('\0').update(content).update('\0')
    }
  } catch {
    return 'dev'
  }
  const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { dependencies?: Record<string, string> }
  const plugins = Object.entries(pkg.dependencies ?? {})
    .filter(([name]) => /^@(capacitor|capgo|capacitor-community)\//.test(name))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, v]) => `${name}@${v}`)
  h.update(plugins.join('\n'))
  return h.digest('hex').slice(0, 16)
}

/** يُنشر version.json بجذر البناء — تقرأه شاشة "تحديث التطبيق" لمقارنة النسخة المثبّتة بأحدث نسخة منشورة. */
function versionJsonPlugin(build: string, native: string): Plugin {
  return {
    name: 'qb-version-json',
    generateBundle() {
      const release = JSON.parse(readFileSync(new URL('./src/release.json', import.meta.url), 'utf8')) as { version: string; notes: string[] }
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version: release.version, buildId: build, nativeHash: native, notes: release.notes }, null, 2),
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // نُشر التطبيق على GitHub Pages كموقع مشروع (project site) على
  // https://0-bilal.github.io/QB-Nomia/ — لذلك لازم base يطابق اسم المستودع
  // حتى تتحمّل كل الأصول (JS/CSS/الأيقونة) من المسار الصحيح. أما بناء
  // Capacitor (تطبيق أندرويد) فيُخدَّم من جذر WebView محلي، فيحتاج base
  // بجذر "/" وإلا كل الأصول تحاول تتحمّل من مسار غير موجود جوا التطبيق.
  const base = mode === 'capacitor' ? '/' : '/QB-Nomia/'
  const build = buildId()
  const native = nativeHash()

  return {
    base,
    define: {
      __BUILD_ID__: JSON.stringify(build),
      __NATIVE_HASH__: JSON.stringify(native),
    },
    // لوحة سطح المكتب (/dashboard/) صفحة ثانية بنفس البناء — ما تدخل بناء أندرويد.
    build:
      mode === 'capacitor'
        ? undefined
        : {
            rollupOptions: {
              input: {
                main: fileURLToPath(new URL('./index.html', import.meta.url)),
                dashboard: fileURLToPath(new URL('./dashboard/index.html', import.meta.url)),
              },
            },
          },
    plugins: [
      react(),
      versionJsonPlugin(build, native),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg'],
        manifest: {
          id: base,
          name: 'QB-Nomia',
          short_name: 'QB-Nomia',
          description: 'محفظتك المالية الشخصية',
          lang: 'ar',
          dir: 'rtl',
          theme_color: '#050506',
          background_color: '#050506',
          display: 'standalone',
          orientation: 'portrait',
          start_url: base,
          scope: base,
          icons: [
            {
              src: 'icon.svg',
              sizes: 'any',
              type: 'image/svg+xml',
              purpose: 'any',
            },
          ],
          shortcuts: [
            {
              name: 'إضافة حركة سريعة',
              short_name: 'إضافة',
              url: `${base}add`,
              icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' }],
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
          // اللوحة صفحة مستقلة: ما نرجّع لها index.html الخاص بالجوال من الكاش.
          navigateFallbackDenylist: [/\/dashboard\//],
          // exceljs وjspdf/html2canvas تُحمَّل فقط عند فتح شاشة "تصدير التقرير" فعليًا (dynamic import
          // بالكود بالفعل) — لكن precache الافتراضي لـ service worker يحمّلها لكل مستخدم بالخلفية
          // بمجرد أول زيارة حتى لو ما استخدم التصدير أبدًا. نستثنيها من precache ونكتفي بتخزينها
          // بالكاش أول مرة تُستخدم فعليًا (CacheFirst) — يوفّر أكثر من 1.5MB بأول تحميل لأغلب المستخدمين.
          globIgnores: [
            '**/exceljs.min-*.js',
            '**/exportExcel-*.js',
            '**/exportPdf-*.js',
            '**/htmlToPdf-*.js',
            '**/html2canvas-*.js',
            '**/purify.es-*.js',
            '**/index.es-*.js',
          ],
          runtimeCaching: [
            {
              urlPattern: /\/assets\/(exceljs\.min|exportExcel|exportPdf|htmlToPdf|html2canvas|purify\.es|index\.es)-.*\.js$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'export-tools',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
          ],
        },
      }),
    ],
  }
})
