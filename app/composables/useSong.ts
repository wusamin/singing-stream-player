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
}

interface Option {
  channelIds?: string[]
  channelId?: string
}

const STORAGE_PREFIX = 'songs/v1'

const storageUrl = (fileName: string) => {
  const bucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET
  const path = encodeURIComponent(`${STORAGE_PREFIX}/${fileName}`)
  return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${path}?alt=media`
}

// ログイン済みなら private な動画を含む全件、未ログインなら公開分のみを読む
// どちらを読めるかは storage.rules 側で担保されるので、ここでの出し分けは取得先の選択でしかない
const fetchSongs = async (user: User | null): Promise<Response> => {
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

export const useSongs = async () => {
  const route = useRoute()
  const router = useRouter()

  const searchCondition = ref<Option>({
    channelId: route.query.channelId
      ? String(route.query.channelId)
      : 'unohananonochi',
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

  const channelsMap = computed(() => {
    const map: Record<string, Response['channels'][0]> = {}
    data.value?.channels.forEach((channel) => {
      map[channel.id] = channel
    })
    return map
  })

  const videosMap = computed(() => {
    const map: Record<string, Response['videos'][0]> = {}
    data.value?.videos.forEach((video) => {
      map[video.id] = video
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
          return { ...song, video }
        }),
        // 検索条件が増えてきたら切り出した方がいいかも
        R.filter((i) =>
          searchCondition.value?.channelId !== 'all-channels'
            ? i.video.channelId === searchCondition.value.channelId
            : true,
        ),
        R.map((i): Song => {
          const channel = channelsMap.value[i.video.channelId]
          if (!channel) {
            throw new Error(`Channel not found: ${i.video.channelId}`)
          }
          return {
            ...i,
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
  }
}
