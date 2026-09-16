import { readFile } from 'node:fs/promises'

// Nuxt を経由しない実行なので .env は明示的に読み込む
// CI などで環境変数が直接渡されている場合は .env が無いので無視する
try {
  process.loadEnvFile()
} catch {}

const { applicationDefault, cert, initializeApp } = await import(
  'firebase-admin/app'
)
const { getSecurityRules } = await import('firebase-admin/security-rules')

const RULES_FILE = 'storage.rules'

// upload-songs-json.ts と同じ解決順
// リポジトリが public なので、鍵はファイルではなく環境変数から受け取れるようにする
const resolveCredential = () => {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) {
    return applicationDefault()
  }
  // CI のシークレットは改行を含められないことがあるので base64 も受け付ける
  const json = raw.trimStart().startsWith('{')
    ? raw
    : Buffer.from(raw, 'base64').toString('utf8')
  return cert(JSON.parse(json))
}

const resolveBucketName = () => {
  const bucketName =
    process.env.FIREBASE_STORAGE_BUCKET ??
    process.env.VITE_FIREBASE_STORAGE_BUCKET
  if (!bucketName) {
    throw new Error(
      'FIREBASE_STORAGE_BUCKET （または VITE_FIREBASE_STORAGE_BUCKET）が未設定です',
    )
  }
  return bucketName
}

const main = async () => {
  const bucketName = resolveBucketName()
  const app = initializeApp({ credential: resolveCredential() }, 'deploy-rules')
  const securityRules = getSecurityRules(app)

  const source = await readFile(RULES_FILE, 'utf8')
  const rulesFile = securityRules.createRulesFileFromSource(RULES_FILE, source)

  // createRuleset の時点で構文エラーは弾かれる
  const ruleset = await securityRules.createRuleset(rulesFile)
  await securityRules.releaseStorageRuleset(ruleset, bucketName)

  console.log(
    `released ${RULES_FILE} to ${bucketName} (ruleset=${ruleset.name})`,
  )
}

await main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
