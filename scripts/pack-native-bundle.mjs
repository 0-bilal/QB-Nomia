// يضغط بناء Capacitor (واجهة تطبيق الأندرويد) كحزمة تحديث مباشر داخل بناء GitHub Pages،
// ويضيف رابطها وبصمتها (SHA-256) لـ version.json — يقرأها التطبيق من lib/liveUpdate.
// الاستخدام: node scripts/pack-native-bundle.mjs <مجلد بناء الويب> <مجلد بناء Capacitor>
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const [webDir, nativeDir] = process.argv.slice(2).map((p) => resolve(p))
if (!webDir || !nativeDir) {
  console.error('usage: pack-native-bundle.mjs <webDist> <nativeDist>')
  process.exit(1)
}
const PAGES_BASE = process.env.PAGES_BASE ?? 'https://0-bilal.github.io/QB-Nomia/'

const versionPath = join(webDir, 'version.json')
const version = JSON.parse(readFileSync(versionPath, 'utf8'))
const nativeVersion = JSON.parse(readFileSync(join(nativeDir, 'version.json'), 'utf8'))
if (nativeVersion.buildId !== version.buildId || nativeVersion.nativeHash !== version.nativeHash) {
  console.error('web and native builds differ (buildId/nativeHash)')
  process.exit(1)
}

const name = `${version.version}-${version.buildId}.zip`
mkdirSync(join(webDir, 'native'), { recursive: true })
const zipPath = join(webDir, 'native', name)
// -X: بدون بيانات نظام الملفات الإضافية، والملفات بجذر الحزمة (index.html بالجذر).
execFileSync('zip', ['-q', '-r', '-X', zipPath, '.'], { cwd: nativeDir, stdio: 'inherit' })

const checksum = createHash('sha256').update(readFileSync(zipPath)).digest('hex')
version.bundle = { url: `${PAGES_BASE}native/${name}`, checksum }
writeFileSync(versionPath, JSON.stringify(version, null, 2))
console.log(`live bundle: native/${name} sha256=${checksum}`)
