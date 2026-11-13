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
}

export interface Tag {
  id: string
  name: string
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
}

interface Option {
  channelIds?: string[]
  channelId?: string
  // OR 条件。空なら絞り込まない
  tagIds: string[]
}

const ALL_CHANNELS = 'all-channels'

// チャンネルとタグは AND、タグ同士は OR で絞り込む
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

  return {
    songs: computed((): Song[] => {
      return R.pipe(
        data.value?.data ?? [],
        R.map((song) => {
          const video = videosMap.value[song.videoId]
          if (!video) {
            throw new Error(`Video not found: ${song.videoId}`)
          }
          return { ...song, tagIds: song.tagIds ?? [], video }
        }),
        R.filter((i) => matchesCondition(i, searchCondition.value)),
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
    refresh,
    toggleTag,
  }
}
