import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import * as R from 'remeda'
import { db } from '../db'
import {
  channels,
  songs,
  songTags,
  tags,
  videoMetas,
  works,
} from '../db/schema'

export interface Song {
  id: string
  videoId: string
  meta: {
    title: string
    artist: string
  }
  startAt: number
  endAt: number
  tagIds: string[]
  // 名寄せ先の楽曲。未名寄せなら null
  workId: string | null
}

export interface Tag {
  id: string
  name: string
}

export interface Work {
  id: string
  title: string
  artist: string
}

export interface Video {
  id: string
  title: string
  publishedAt: Date
  channelId: string
}

export interface Channel {
  id: string
  displayName: string
  owner: {
    displayName: string
    fanMark: string
  }
}

interface Result {
  data: Song[]
  videos: Video[]
  channels: Channel[]
  tags: Tag[]
  works: Work[]
}

interface Input {
  channelIds?: string[]
  authenticated?: boolean
}

export const listSongs = async (input: Input): Promise<Result> => {
  const result = await db
    .select()
    .from(songs)
    .innerJoin(videoMetas, eq(songs.videoMetaId, videoMetas.id))
    .innerJoin(channels, eq(videoMetas.channelId, channels.channelId))
    .leftJoin(works, eq(songs.workId, works.id))
    .where(
      and(
        input.channelIds
          ? inArray(videoMetas.channelId, input.channelIds)
          : undefined,
        // privateな動画は公開しないほうが良いので、認証されたユーザーのみ閲覧可能にする
        input?.authenticated ? undefined : eq(videoMetas.visibility, 'public'),
      ),
    )
    .orderBy(
      desc(videoMetas.publishedAt),
      asc(videoMetas.channelId),
      asc(videoMetas.title),
      asc(songs.startAt),
    )

  // publicな動画が存在するチャンネルを取得
  const allChannels = await db
    .selectDistinct({ channels })
    .from(channels)
    .innerJoin(videoMetas, eq(channels.channelId, videoMetas.channelId))
    // ログイン処理を追加した際に復活させる
    .where(
      input?.authenticated ? undefined : eq(videoMetas.visibility, 'public'),
    )
    .orderBy(asc(channels.channelId))

  // 曲の取得クエリに JOIN すると行が増えるので、絞り込み済みの曲 ID で別に引く
  // tags は出力する曲で使われているものだけにする。
  // public.json に private な曲にしか付いていないタグ名が漏れないようにするため
  const songIds = result.map((row) => row.songs.id)
  const tagRows =
    songIds.length === 0
      ? []
      : await db
          .select({
            songId: songTags.songId,
            tagId: tags.id,
            tagName: tags.name,
          })
          .from(songTags)
          .innerJoin(tags, eq(songTags.tagId, tags.id))
          .where(inArray(songTags.songId, songIds))
          .orderBy(asc(tags.sortOrder), asc(tags.id))

  const tagIdsBySongId = R.pipe(
    tagRows,
    R.groupBy((row) => row.songId),
    R.mapValues((rows) => rows.map((row) => row.tagId)),
  )

  const videos = R.pipe(
    result,
    R.map(
      (row): Video => ({
        id: String(row.video_metas.videoId),
        title: String(row.video_metas.title),
        publishedAt: row.video_metas.publishedAt,
        channelId: String(row.video_metas.channelId),
      }),
    ),
    R.uniqueBy((i) => i.id),
  )

  return {
    data: result.map(
      (row): Song => ({
        id: row.songs.id,
        videoId: String(row.video_metas.videoId),
        meta: {
          title: String(row.songs.metaTitle),
          artist: String(row.songs.metaArtist),
        },
        startAt: row.songs.startAt ?? 0,
        endAt: row.songs.endAt ?? 0,
        tagIds: tagIdsBySongId[row.songs.id] ?? [],
        workId: row.songs.workId,
      }),
    ),
    videos,
    channels: R.pipe(
      allChannels,
      R.map(
        (row): Channel => ({
          id: String(row.channels.channelId),
          displayName: row.channels.displayName,
          owner: {
            displayName: row.channels.ownerName,
            fanMark: row.channels.fanMark || '',
          },
        }),
      ),
      R.uniqueBy((i) => i.id),
    ),
    // tagRows は sortOrder 順なので、重複を除けばそのまま表示順になる
    tags: R.pipe(
      tagRows,
      R.map((row): Tag => ({ id: row.tagId, name: row.tagName })),
      R.uniqueBy((i) => i.id),
    ),
    // タグと同じく、出力する曲が参照している楽曲だけにする
    // public.json に private な曲でしか歌っていない曲名が漏れないようにするため
    works: R.pipe(
      result,
      R.flatMap((row): Work[] => (row.works ? [row.works] : [])),
      R.map(({ id, title, artist }): Work => ({ id, title, artist })),
      R.uniqueBy((i) => i.id),
      R.sortBy((i) => i.title),
    ),
  }
}
