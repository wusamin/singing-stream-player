import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

// Nuxt を経由しない実行なので .env は明示的に読み込む
// CI などで環境変数が直接渡されている場合は .env が無いので無視する
try {
  process.loadEnvFile()
} catch {}

// server/db は import 時に環境変数から接続文字列を組み立てるため、
// .env を読み込んだ後に動的 import する必要がある
const { db } = await import('../db')
const { listSongs } = await import('../domain')

// 認証の有無で出し分けている API の挙動をそのままファイル分割で表現する
// public.json  : 未認証と同じ = visibility が public の動画のみ
// private.json : 認証済みと同じ = private を含む全件
const targets = [
  { fileName: 'public.json', authenticated: false },
  { fileName: 'private.json', authenticated: true },
] as const

const DEFAULT_OUT_DIR = '.data/json'

const exportSongsJson = async (outDir: string) => {
  await mkdir(outDir, { recursive: true })

  const files: Record<
    string,
    {
      songs: number
      videos: number
      channels: number
      tags: number
      works: number
    }
  > = {}

  for (const target of targets) {
    // /api/songs のレスポンスと同じ構造をそのまま書き出す
    // publishedAt の Date は JSON.stringify で ISO 文字列になり HTTP 経由と一致する
    const result = await listSongs({ authenticated: target.authenticated })

    await writeFile(
      join(outDir, target.fileName),
      `${JSON.stringify(result, null, 2)}\n`,
    )

    files[target.fileName] = {
      songs: result.data.length,
      videos: result.videos.length,
      channels: result.channels.length,
      tags: result.tags.length,
      works: result.works.length,
    }
  }

  // クライアント側のキャッシュ判定と生成結果の確認用
  const meta = { generatedAt: new Date().toISOString(), files }
  await writeFile(
    join(outDir, 'meta.json'),
    `${JSON.stringify(meta, null, 2)}\n`,
  )

  return meta
}

const main = async () => {
  const outDir = resolve(process.argv[2] ?? DEFAULT_OUT_DIR)
  const meta = await exportSongsJson(outDir)

  console.log(`exported to ${outDir}`)
  for (const [fileName, counts] of Object.entries(meta.files)) {
    console.log(
      `  ${fileName}: songs=${counts.songs} videos=${counts.videos} channels=${counts.channels} tags=${counts.tags} works=${counts.works}`,
    )
  }
}

// postgres のコネクションを閉じないとプロセスが終了しない
await main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
await db.$client.end({ timeout: 5 })
