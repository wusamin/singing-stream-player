import dayjs from 'dayjs'
import type { User } from 'firebase/auth'
import * as R from 'remeda'
import { useUser } from './auth'

export interface Song {
  id: string
  video: {
    id: string
    title: string
    publishedAt: dayjs.Dayjs
    url: string
    thumbnail: {
      url: string
    }
    channel: {
      id: string
      displayName: string
      owner: {
        displayName: string
        fanMark: string
      }
    }
  }
  meta: {
    title: string
    artist: string
  }
  startAt: number
  endAt: number
  duration: string
  tags: Tag[]
  // 名寄せ先の楽曲。未名寄せなら null
  work: Work | null
}

export interface Tag {
  id: string
  name: string
}

// 名寄せ後の楽曲。title / artist は正式表記で、一覧の表示には使わない
export interface Work {
  id: string
  title: string
  artist: string
}

type Response = {
  data: {
    id: string
    videoId: string
    meta: {
      title: string
      artist: string
    }
    startAt: number
    endAt: number
    // タグ追加前に書き出された JSON には存在しない
    tagIds?: string[]
    // 名寄せ追加前に書き出された JSON には存在しない
    workId?: string | null
  }[]
  videos: {
    id: string
    title: string
    publishedAt: string
    channelId: string
  }[]
  channels: {
    id: string
    displayName: string
    owner: {
      displayName: string
      fanMark: string
    }
  }[]
  tags?: Tag[]
  works?: Work[]
}

interface Option {
  channelIds?: string[]
  channelId?: string
  // OR 条件。空なら絞り込まない
  tagIds: string[]
  // 同じ楽曲だけに絞り込む。未指定なら絞り込まない
  workId?: string
  // 曲名・アーティストの部分一致。空なら絞り込まない
  keyword: string
}

const ALL_CHANNELS = 'all-channels'

// チャンネルとタグは AND、タグ同士は OR で絞り込む。楽曲の条件は matchesWork で別に見る
// 楽曲の絞り込みは画面の入口を後で作る予定。今は URL の ?work= からだけ指定できる
const matchesCondition = (
  song: { video: { channelId: string }; tagIds: string[] },
  condition: Option,
): boolean => {
  if (
    condition.channelId !== undefined &&
    condition.channelId !== ALL_CHANNELS &&
    song.video.channelId !== condition.channelId
  ) {
    return false
  }
  if (condition.tagIds.length === 0) {
    return true
  }
  return song.tagIds.some((tagId) => condition.tagIds.includes(tagId))
}

const matchesWork = (
  song: { workId: string | null },
  condition: Option,
): boolean => condition.workId === undefined || song.workId === condition.workId

// 全角・半角や大文字・小文字の違いを無視して比べる
const normalizeText = (text: string): string =>
  text.normalize('NFKC').toLowerCase()

// 空白区切りの各語がどれかの項目に含まれていれば一致（語同士は AND）
// 名寄せ先の正式表記にも当てるので、一覧の表記揺れがあっても見つかる
const matchesKeyword = (
  song: { meta: { title: string; artist: string } },
  work: Work | undefined,
  keyword: string,
): boolean => {
  const words = normalizeText(keyword)
    .split(/\s+/)
    .filter((i) => i !== '')
  if (words.length === 0) {
    return true
  }
  const haystack = normalizeText(
    [
      song.meta.title,
      song.meta.artist,
      work?.title ?? '',
      work?.artist ?? '',
    ].join('\n'),
  )
  return words.every((word) => haystack.includes(word))
}

// URL クエリは ?tags=a,b の形で持つ
const parseTagsQuery = (value: unknown): string[] => {
  const raw = Array.isArray(value) ? value.join(',') : value
  if (typeof raw !== 'string' || raw === '') {
    return []
  }
  return R.unique(raw.split(',').filter((i) => i !== ''))
}

const STORAGE_PREFIX = 'songs/v1'

const storageUrl = (fileName: string) => {
  const bucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET
  const path = encodeURIComponent(`${STORAGE_PREFIX}/${fileName}`)
  return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${path}?alt=media`
}

// ログイン済みなら private な動画を含む全件、未ログインなら公開分のみを読む
// どちらを読めるかは storage.rules 側で担保されるので、ここでの出し分けは取得先の選択でしかない
const fetchSongsFromStorage = async (user: User | null): Promise<Response> => {
  if (!user) {
    return await $fetch<Response>(storageUrl('public.json'))
  }

  const idToken = await user.getIdToken()
  try {
    return await $fetch<Response>(storageUrl('private.json'), {
      headers: { Authorization: `Firebase ${idToken}` },
    })
  } catch (error) {
    // Google ログイン自体は誰でも通るので、許可されていないユーザーもここに到達する
    // その場合は公開分だけ見せる。それ以外のエラーは握りつぶさない
    if ((error as { status?: number }).status !== 403) {
      throw error
    }
    return await $fetch<Response>(storageUrl('public.json'))
  }
}

// 開発サーバーでは publish せずに DB の内容を確認できるよう、開発専用の /api/songs から直接読む
// Storage 経由の挙動を確かめたいときは VITE_SONGS_SOURCE=storage で切り替える
// import.meta.dev は generate 時に false になるので、本番のバンドルにはこの分岐は残らない
export const useDevApi =
  import.meta.dev && import.meta.env.VITE_SONGS_SOURCE !== 'storage'

const fetchSongsFromDevApi = async (user: User | null): Promise<Response> => {
  // API 側は有効な ID トークンがあれば private を含めて返す（UID 許可リストは見ない）
  const idToken = user ? await user.getIdToken() : null
  return await $fetch<Response>('/api/songs', {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {},
  })
}

const fetchSongs = (user: User | null): Promise<Response> =>
  useDevApi ? fetchSongsFromDevApi(user) : fetchSongsFromStorage(user)

export const useSongs = async () => {
  const route = useRoute()
  const router = useRouter()

  const searchCondition = ref<Option>({
    channelId: route.query.channelId
      ? String(route.query.channelId)
      : 'unohananonochi',
    tagIds: parseTagsQuery(route.query.tags),
    workId: route.query.work ? String(route.query.work) : undefined,
    keyword: route.query.q ? String(route.query.q) : '',
  })

  watch(
    () => searchCondition.value.channelId,
    (newChannelId) => {
      router.replace({
        query: {
          ...route.query,
          channelId: newChannelId,
        },
      })
    },
  )

  watch(
    () => searchCondition.value.tagIds,
    (newTagIds) => {
      router.replace({
        query: {
          ...route.query,
          tags: newTagIds.length > 0 ? newTagIds.join(',') : undefined,
        },
      })
    },
    { deep: true },
  )

  watch(
    () => searchCondition.value.workId,
    (newWorkId) => {
      router.replace({ query: { ...route.query, work: newWorkId } })
    },
  )

  watch(
    () => searchCondition.value.keyword,
    (newKeyword) => {
      router.replace({
        query: {
          ...route.query,
          q: newKeyword !== '' ? newKeyword : undefined,
        },
      })
    },
  )

  // 同じ楽曲で絞り込み中にもう一度押したら解除する
  const toggleWork = (workId: string) => {
    searchCondition.value.workId =
      searchCondition.value.workId === workId ? undefined : workId
  }

  const toggleTag = (tagId: string) => {
    const current = searchCondition.value.tagIds
    searchCondition.value.tagIds = current.includes(tagId)
      ? current.filter((i) => i !== tagId)
      : [...current, tagId]
  }

  const { currentUser } = useUser()

  // データ件数が少ないうちは、リクエスト回数を減らすために全件取得する
  const { data, status, refresh } = await useAsyncData<Response>('songs', () =>
    fetchSongs(currentUser.value),
  )

  // ログインで private が見えるようになり、ログアウトで見えなくなるので、
  // どちらの向きの変化でも取得し直す
  watch(currentUser, async () => {
    await refresh()
  })

  const channelsMap = computed(() =>
    R.reduce(
      data.value?.channels ?? [],
      (acc, channel) => {
        acc[channel.id] = channel
        return acc
      },
      {} as Record<string, Response['channels'][0]>,
    ),
  )

  const videosMap = computed(() => {
    const map: Record<string, Response['videos'][0]> = {}
    data.value?.videos.forEach((video) => {
      map[video.id] = video
    })
    return map
  })

  const tagsMap = computed(() => {
    const map: Record<string, Tag> = {}
    data.value?.tags?.forEach((tag) => {
      map[tag.id] = tag
    })
    return map
  })

  const worksMap = computed(() => {
    const map: Record<string, Work> = {}
    data.value?.works?.forEach((work) => {
      map[work.id] = work
    })
    return map
  })

  // チャンネル・タグ・キーワードで絞り込んだ一覧
  const baseSongs = computed(() =>
    R.pipe(
      data.value?.data ?? [],
      R.map((song) => {
        const video = videosMap.value[song.videoId]
        if (!video) {
          throw new Error(`Video not found: ${song.videoId}`)
        }
        return {
          ...song,
          tagIds: song.tagIds ?? [],
          workId: song.workId ?? null,
          video,
        }
      }),
      R.filter((i) => matchesCondition(i, searchCondition.value)),
      R.filter((i) =>
        matchesKeyword(
          i,
          i.workId ? worksMap.value[i.workId] : undefined,
          searchCondition.value.keyword,
        ),
      ),
    ),
  )

  return {
    songs: computed((): Song[] => {
      return R.pipe(
        baseSongs.value,
        R.filter((i) => matchesWork(i, searchCondition.value)),
        R.map((i): Song => {
          const channel = channelsMap.value[i.video.channelId]
          if (!channel) {
            throw new Error(`Channel not found: ${i.video.channelId}`)
          }
          return {
            ...i,
            // タグは表示用の付加情報なので、解決できないものは落とすだけにする
            tags: i.tagIds.flatMap((tagId) => {
              const tag = tagsMap.value[tagId]
              return tag ? [tag] : []
            }),
            work: i.workId ? (worksMap.value[i.workId] ?? null) : null,
            video: {
              ...i.video,
              publishedAt: dayjs(i.video.publishedAt),
              url: (() => {
                const url = new URL('https://www.youtube.com/watch')
                url.searchParams.set('v', i.video.id)
                url.searchParams.set('t', `${i.startAt}s`)
                return url.toString()
              })(),
              thumbnail: {
                url: `https://img.youtube.com/vi/${i.video.id}/maxresdefault.jpg`,
              },
              channel,
            },
            duration: ((): string => {
              const d = i.endAt - i.startAt
              const seconds = d % 60
              const paddedSeconds = String(seconds).padStart(2, '0')
              return `${Math.floor(d / 60)}:${paddedSeconds}`
            })(),
          }
        }),
      )
    }),
    status,
    searchCondition,
    channels: computed(() => data.value?.channels ?? []),
    tags: computed(() => data.value?.tags ?? []),
    // 絞り込み中の楽曲。JSON に無い ID が URL で指定された場合は undefined
    selectedWork: computed(() =>
      searchCondition.value.workId
        ? worksMap.value[searchCondition.value.workId]
        : undefined,
    ),
    refresh,
    toggleTag,
    toggleWork,
  }
}
