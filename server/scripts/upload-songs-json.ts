import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

// Nuxt を経由しない実行なので .env は明示的に読み込む
// CI などで環境変数が直接渡されている場合は .env が無いので無視する
try {
  process.loadEnvFile()
} catch {}

const { cert, applicationDefault, initializeApp } = await import(
  'firebase-admin/app'
)
const { getStorage } = await import('firebase-admin/storage')

const DEFAULT_IN_DIR = '.data/json'
const PREFIX = 'songs/v1'

// storage.rules のパスと対応させること
const targets = [
  // 公開データなので共有キャッシュに載せてよい
  { fileName: 'public.json', cacheControl: 'public, max-age=300' },
  // 認証済みのみが読めるので private ディレクティブで共有キャッシュを禁止する
  { fileName: 'private.json', cacheControl: 'private, max-age=300' },
  // 更新検知に使うので毎回検証させる
  { fileName: 'meta.json', cacheControl: 'no-cache' },
] as const

// リポジトリが public なので、鍵はファイルではなく環境変数から受け取れるようにする
// FIREBASE_SERVICE_ACCOUNT : サービスアカウント JSON そのもの、または base64
// 未設定時は GOOGLE_APPLICATION_CREDENTIALS（ローカル開発用）にフォールバックする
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

const resolveCorsOrigins = () =>
  (process.env.STORAGE_CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)

const main = async () => {
  const args = process.argv.slice(2)
  const setCors = args.includes('--set-cors')
  const inDir = resolve(
    args.find((arg) => !arg.startsWith('--')) ?? DEFAULT_IN_DIR,
  )

  const app = initializeApp({ credential: resolveCredential() }, 'upload-songs')
  const bucketName = resolveBucketName()
  const bucket = getStorage(app).bucket(bucketName)

  // 認証情報とバケットのプロジェクトがずれていると権限エラーの形で出て原因が分かりにくいので、
  // 先に存在確認して明示的に失敗させる
  const [exists] = await bucket.exists()
  if (!exists) {
    throw new Error(
      `バケット ${bucketName} が見つからないか、参照する権限がありません。
` +
        'FIREBASE_STORAGE_BUCKET とサービスアカウントのプロジェクトが一致しているか確認してください',
    )
  }

  if (setCors) {
    // 静的ホスティングから直接 fetch するため、バケットに CORS 設定が必要
    const origins = resolveCorsOrigins()
    const cors =
      origins.length > 0
        ? [
            {
              origin: origins,
              method: ['GET', 'HEAD'],
              responseHeader: ['Content-Type', 'Authorization', 'Range'],
              maxAgeSeconds: 3600,
            },
          ]
        : JSON.parse(await readFile('storage.cors.json', 'utf8'))
    await bucket.setCorsConfiguration(cors)
    console.log(`cors configured: ${JSON.stringify(cors[0].origin)}`)
  }

  console.log(`uploading from ${inDir} to gs://${bucket.name}/${PREFIX}`)

  for (const target of targets) {
    const raw = await readFile(join(inDir, target.fileName))
    const file = bucket.file(`${PREFIX}/${target.fileName}`)

    // バケットを us-west1 に置いているため、転送量を削るほど体感が良くなる
    // contentEncoding を付けておけばブラウザが透過的に展開する
    const body = gzipSync(raw, { level: 9 })

    // ダウンロードトークンは付与しない
    // 公開範囲は storage.rules だけで決まるようにする
    await file.save(body, {
      resumable: false,
      metadata: {
        contentType: 'application/json; charset=utf-8',
        contentEncoding: 'gzip',
        cacheControl: target.cacheControl,
      },
    })

    const [metadata] = await file.getMetadata()
    console.log(
      `  ${target.fileName}: ${raw.length} -> ${metadata.size} bytes (gzip), cacheControl=${metadata.cacheControl}`,
    )
  }
}

await main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
