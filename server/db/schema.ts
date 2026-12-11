import { relations } from 'drizzle-orm'
import * as t from 'drizzle-orm/pg-core'
import {
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

// 諸事情で公に出せないものがあるので除外用の
export const videoVisibilityEnum = pgEnum('visibility', ['public', 'private'])

export const songs = pgTable('songs', {
  id: uuid('id').primaryKey().defaultRandom(),
  videoMetaId: integer('video_meta_id')
    .notNull()
    .references(() => videoMetas.id),
  metaTitle: text('meta_title'),
  metaArtist: text('meta_artist'),
  startAt: integer('start_at'),
  endAt: integer('end_at'),
  // 名寄せ先の楽曲。NULL は未名寄せ
  workId: uuid('work_id').references(() => works.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

export const songsRelations = relations(songs, ({ one, many }) => ({
  videoMeta: one(videoMetas, {
    fields: [songs.videoMetaId],
    references: [videoMetas.id],
  }),
  work: one(works, { fields: [songs.workId], references: [works.id] }),
  songTags: many(songTags),
}))

// 名寄せ後の楽曲。songs は「その配信で歌った 1 回」で、表記ゆれや【アンコール】などの補足を含むため
// 同じ曲かどうかはこちらへの紐付けで判断する。原曲が同じなら歌い手が違っても同じ楽曲とし、
// アカペラ版や別バージョンなどのアレンジ違いは別の楽曲とする
export const works = pgTable('works', {
  id: uuid('id').primaryKey().defaultRandom(),
  // 正式表記。一覧には出さず、絞り込み中の表示にだけ使う
  title: text('title').notNull(),
  artist: text('artist').notNull(),
  // 更新する処理が無く値が当てにならないため、updated_at は持たない
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const worksRelations = relations(works, ({ many }) => ({
  songs: many(songs),
}))

// 曲単位で付けるタグ。id は URL クエリにもそのまま使うので slug にしている
export const tags = pgTable('tags', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  // フロントでの表示順
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

export const songTags = pgTable(
  'song_tags',
  {
    songId: uuid('song_id')
      .notNull()
      .references(() => songs.id, { onDelete: 'cascade' }),
    tagId: text('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.songId, table.tagId] })],
)

export const tagsRelations = relations(tags, ({ many }) => ({
  songTags: many(songTags),
}))

export const songTagsRelations = relations(songTags, ({ one }) => ({
  song: one(songs, { fields: [songTags.songId], references: [songs.id] }),
  tag: one(tags, { fields: [songTags.tagId], references: [tags.id] }),
}))

export const videoMetas = pgTable(
  'video_metas',
  {
    id: serial('id').primaryKey(),
    videoId: text('video_id').notNull(),
    channelId: text('channel_id').notNull(),
    title: text('title').notNull(),
    publishedAt: timestamp('published_at').notNull(),
    // うっかりでpublicにすると事故る可能性があるのでデフォはprivate
    visibility: videoVisibilityEnum().default('private'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [t.uniqueIndex('video_id_unique_idx').on(table.videoId)],
)

export const channels = pgTable('channels', {
  id: text('id').primaryKey(),
  channelId: text('channel_id').notNull(),
  displayName: text('display_name').notNull(),
  ownerName: text('owner_name').notNull(),
  fanMark: text('fan_mark'),
})

export const videoMetasRelations = relations(videoMetas, ({ one, many }) => ({
  songs: many(songs),
  channel: one(channels, {
    fields: [videoMetas.channelId],
    references: [channels.channelId],
  }),
}))
