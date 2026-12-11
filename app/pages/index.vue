<script setup lang="ts">
import { useUser } from '~/composables/auth'

const { currentUser } = useUser()
const {
  songs,
  status,
  channels,
  tags,
  selectedWork,
  searchCondition,
  toggleTag,
  toggleWork,
  refresh,
} = await useSongs()

// ローカル（開発サーバー）でログインしているときだけ使えるタグ編集
const tagEditor = useTagEditor({ currentUser, onSaved: refresh })
// 同じくローカル限定の、名寄せ先の楽曲への紐付け
const workEditor = useWorkEditor({ currentUser, onSaved: refresh })
// 編集モード。今はタグの付け外しのみだが、再生時間などの編集もここに足していく想定
const editMode = useEditMode({ canEdit: tagEditor.canEdit })
// 編集モードで複数の曲をまとめて操作するための選択
const selection = useSongSelection(songs)

// 編集モードを抜けたら選択も解除する
watch(editMode.active, (active) => {
  if (!active) {
    selection.clear()
  }
})
const {
  start,
  nowPlaying,
  video,
  playingTime,
  playingTimeText,
  next,
  prev,
  pause,
  playerState,
  playShuffle,
  shufflePlaylist,
  unshufflePlaylist,
  isShuffled,
  requestPictureInPicture,
  volume,
  isMuted,
  setVolume,
  toggleMute,
  seek,
  elapsedSeconds,
  syncPlaylist,
} = usePlayer(songs.value)

// チャンネルやタグで絞り込んだら、シャッフル再生や次の曲もその一覧に従わせる
watch(songs, (newSongs) => syncPlaylist(newSongs))

const {
  playedRatio,
  seekTitle,
  seekByClick,
  updateSeekPreview,
  clearSeekPreview,
} = useSeekBar({
  totalSeconds: () => playingTime.value?.totalSeconds,
  elapsedSeconds,
  seek,
})

const { volumeRatio, volumeIcon, adjustVolume, setVolumeByClick } =
  useVolumeBar({
    volume,
    isMuted,
    setVolume,
  })

const {
  visible: visibleMenu,
  show: showMenu,
  dismiss: dismissMenu,
} = useHamburgerMenu()

// 編集モードでは、紐付けを確かめられるよう 1 回だけの曲にも出す
const showWorkButton = (song: (typeof songs.value)[number]) =>
  song.work !== null &&
  (song.sameWorkCount > 1 ||
    searchCondition.value.workId === song.work.id ||
    editMode.active.value)

const showUnlinked = (song: (typeof songs.value)[number]) =>
  editMode.active.value && song.work === null

const scrollToNowPlaying = () => {
  if (!nowPlaying.value) {
    return
  }
  // 行のidには曲のidを設定している
  const row = document.getElementById(`${nowPlaying.value.id}`)
  row?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}
</script>

<template>
  <HamburgerMenu :visible="visibleMenu" :dismiss="dismissMenu" />
  <TagEditorModal
    v-if="tagEditor.isOpen.value"
    :songs="tagEditor.targets.value"
    :all-tags="tagEditor.allTags.value"
    :state-of="tagEditor.stateOf"
    :has-changes="tagEditor.hasChanges.value"
    :loading="tagEditor.loading.value"
    :saving="tagEditor.saving.value"
    :error-message="tagEditor.errorMessage.value"
    @toggle="tagEditor.toggle"
    @save="tagEditor.save"
    @close="tagEditor.close"
  />
  <WorkEditorModal
    v-if="workEditor.isOpen.value"
    v-model:query="workEditor.query.value"
    v-model:new-title="workEditor.newTitle.value"
    v-model:new-artist="workEditor.newArtist.value"
    :songs="workEditor.targets.value"
    :results="workEditor.results.value"
    :current-work="workEditor.currentWork.value"
    :choice="workEditor.choice.value"
    :loading="workEditor.loading.value"
    :saving="workEditor.saving.value"
    :can-save="workEditor.canSave.value"
    :error-message="workEditor.errorMessage.value"
    @select="workEditor.select"
    @save="workEditor.save"
    @close="workEditor.close"
  />
  <div class="h-svh flex flex-col bg-[#F4F5F7]">
    <div class="flex flex-col h-full flex-1">
      <div
        class="w-full accent-color h-[44px] px-2 flex items-center justify-between"
      >
        <select
          class="channel-selector cursor-pointer focus:border-0 focus:outline-none"
          v-model:="searchCondition.channelId"
        >
          <!-- 本当は未指定の場合に全てとすべきだが、指定しない場合はののち優先なので全て取得は別途値を設定する -->
          <option :value="'all-channels'">すべて</option>
          <option
            v-for="channel in channels"
            :key="channel.id"
            :value="channel.id"
          >
            {{ channel.displayName }} {{ channel.owner.fanMark }}
          </option>
        </select>
        <button @click="showMenu">
          <Icon name="ci:hamburger" class="w-8 h-8 text-gray-50" />
        </button>
      </div>
      <div class="flex-1 w-full mt-2 lg:px-8 px-1">
        <div
          class="flex h-full flex-col lg:flex-row gap-2 justify-center w-full"
        >
          <div class="flex px-2 lg:flex-col lg:w-[640px] h-[124px] lg:h-auto">
            <div
              ref="video"
              class="w-[220px] h-[124px] lg:w-[640px] lg:h-[360px]"
            ></div>
            <div class="ml-4 lg:hidden py-4 flex-1">
              <div class="font-medium text-lg flex items-center gap-1 w-full">
                <Icon name="material-symbols:music-note" class="text-lg" />
                <span>{{ nowPlaying?.meta.title ?? '-' }}</span>
              </div>
              <div class="mt-1 flex items-center gap-1 text-sm">
                <Icon name="material-symbols:artist-outline" class="text-lg" />
                {{ nowPlaying?.meta.artist ?? '-' }}
              </div>
              <div class="mt-4 flex items-center gap-1 text-sm">
                <Icon name="ic:round-access-time" class="text-lg" />
                <span class="">
                  {{
                    nowPlaying?.video.publishedAt.format('YYYY年MM月DD日') ??
                    '-'
                  }}
                </span>
              </div>
            </div>
            <div class="hidden lg:block mt-4 flex-1">
              <div>
                <div class="font-bold text-2xl flex items-center gap-2">
                  <Icon name="material-symbols:music-note" class="text-2xl" />
                  <span class="ml-1">
                    {{ nowPlaying?.meta.title ?? '-' }}
                  </span>
                </div>
                <div
                  class="ml-1 mt-2 flex items-center text-nowrap text-ellipsis overflow-hidden gap-2"
                >
                  <Icon
                    name="material-symbols:artist-outline"
                    class="w-[20px] h-[20px]"
                  />
                  <span class="ml-[4px]">
                    {{ nowPlaying?.meta.artist ?? '-' }}
                  </span>
                </div>
              </div>
              <div class="mt-4">
                <div
                  class="wrap-anywhere break-all ml-1 flex items-center gap-2"
                >
                  <Icon
                    name="material-symbols:youtube-tv-outline"
                    class="w-[20px] h-[20px]"
                  />
                  <div v-if="!nowPlaying" class="ml-1">-</div>
                  <NuxtLink
                    v-else
                    external
                    target="_blank"
                    :to="nowPlaying?.video.url"
                    class="underline hover:text-red-600 ml-1 flex items-center"
                  >
                    {{ nowPlaying.video.title }}
                    <Icon
                      name="system-uicons:external"
                      class="w-[20px] h-[20px]"
                    />
                  </NuxtLink>
                </div>
                <div class="mt-1 ml-1 flex h-[24px] items-center gap-2">
                  <Icon name="ic:round-access-time" class="w-[20px] h-[20px]" />
                  <span class="ml-1">
                    {{
                      nowPlaying?.video.publishedAt.format('YYYY年MM月DD日') ??
                      '-'
                    }}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div class="flex-1 min-h-0 flex flex-col w-full lg:ml-2">
            <div class="flex items-start gap-2">
              <SongFilter
                v-if="
                  tags.length > 0 ||
                  searchCondition.tagIds.length > 0 ||
                  searchCondition.workId !== undefined
                "
                v-model:tag-ids="searchCondition.tagIds"
                v-model:work-id="searchCondition.workId"
                :tags="tags"
                :work="selectedWork"
                class="flex-1 min-w-0"
              />
              <button
                v-if="tagEditor.canEdit.value"
                class="edit-mode-button ml-auto"
                :class="editMode.active.value ? 'edit-mode-active' : ''"
                :aria-pressed="editMode.active.value"
                @click="editMode.toggle"
              >
                <Icon
                  name="material-symbols:edit-outline"
                  class="w-[20px] h-[20px]"
                />
                {{ editMode.active.value ? '完了' : '編集' }}
              </button>
            </div>
            <div class="flex-1 overflow-y-scroll relative w-full rounded-sm">
              <table class="absolute w-full bg-[#ffffff] table-fixed">
                <thead>
                  <tr>
                    <th
                      v-if="editMode.active.value"
                      class="w-[40px] playlist-header text-center"
                    >
                      <button
                        role="checkbox"
                        :aria-checked="
                          selection.allSelected.value
                            ? 'true'
                            : selection.someSelected.value
                              ? 'mixed'
                              : 'false'
                        "
                        title="すべて選択"
                        class="select-checkbox"
                        @click="selection.toggleAll"
                      >
                        <Icon
                          :name="
                            selection.allSelected.value
                              ? 'material-symbols:check-box'
                              : selection.someSelected.value
                                ? 'material-symbols:indeterminate-check-box'
                                : 'material-symbols:check-box-outline-blank'
                          "
                          class="w-[22px] h-[22px]"
                        />
                      </button>
                    </th>
                    <th class="w-[40px] playlist-header"></th>
                    <th class="min-w-[280px] playlist-header"></th>
                    <th class="w-[45px] playlist-header text-center">
                      <Icon
                        name="mdi:clock-time-three-outline"
                        class="w-[20px] h-[20px]"
                      />
                    </th>
                    <th
                      v-if="
                        searchCondition.channelId === undefined ||
                        searchCondition.channelId === 'all-channels'
                      "
                      class="w-[140px] playlist-header"
                    ></th>
                    <th class="w-[140px] playlist-header hidden md:table-cell">
                      配信日
                    </th>
                    <th
                      class="min-w-[240px] playlist-header hidden md:table-cell"
                    >
                      配信
                    </th>
                  </tr>
                </thead>
                <tbody v-if="status === 'success'">
                  <tr
                    v-for="(song, index) in songs"
                    :id="`${song.id}`"
                    :key="song.id"
                    :class="[
                      nowPlaying?.id === song.id ? 'bg-red-50' : '',
                      selection.isSelected(song.id) ? 'row-selected' : '',
                    ]"
                    class="border-b-2 playlist-row"
                  >
                    <td
                      v-if="editMode.active.value"
                      class="text-center align-middle"
                    >
                      <!-- シフトクリックで範囲選択する。ネイティブの checkbox はクリック時に自分で状態を変えてしまい選択状態と食い違うため、ボタンで描く -->
                      <button
                        role="checkbox"
                        :aria-checked="selection.isSelected(song.id)"
                        class="select-checkbox"
                        @click="
                          (event: MouseEvent) =>
                            selection.toggle(song.id, event.shiftKey)
                        "
                      >
                        <Icon
                          :name="
                            selection.isSelected(song.id)
                              ? 'material-symbols:check-box'
                              : 'material-symbols:check-box-outline-blank'
                          "
                          class="w-[22px] h-[22px]"
                        />
                      </button>
                    </td>
                    <td class="text-center align-middle">
                      <button
                        @click="
                          () => start({ startIndex: index, playlist: songs })
                        "
                      >
                        <Icon
                          name="material-symbols:play-circle-outline"
                          class="size-8"
                          :class="
                            nowPlaying?.id === song.id ? 'accent-color' : ''
                          "
                        />
                      </button>
                    </td>
                    <td
                      class="border-l px-2 py-2 relative"
                      :class="
                        nowPlaying?.id === song.id ? 'text-[#d86b98]' : ''
                      "
                    >
                      <div
                        v-if="tagEditor.canEdit.value && !editMode.active.value"
                        class="row-edit-buttons"
                      >
                        <button
                          class="row-edit-button"
                          title="同じ曲に紐付け"
                          @click="workEditor.open([song])"
                        >
                          <Icon
                            name="material-symbols:link"
                            class="w-[18px] h-[18px]"
                          />
                        </button>
                        <button
                          class="row-edit-button"
                          title="タグを編集"
                          @click="tagEditor.open([song])"
                        >
                          <Icon
                            name="material-symbols:sell-outline"
                            class="w-[18px] h-[18px]"
                          />
                        </button>
                      </div>
                      <div class="text-lg font-bold">{{ song.meta.title }}</div>
                      <div class="text-sm">{{ song.meta.artist }}</div>
                      <div
                        v-if="
                          song.tags.length > 0 ||
                          showWorkButton(song) ||
                          showUnlinked(song)
                        "
                        class="mt-1 flex flex-wrap gap-1"
                      >
                        <!-- 編集モードでは、紐付け漏れを見つけやすいよう未紐付けの曲に印を付ける -->
                        <span v-if="showUnlinked(song)" class="unlinked-badge">
                          未紐付け
                        </span>
                        <!-- 一覧に 1 曲しかなければ絞り込む意味がないので出さない。絞り込み中は解除のために出す -->
                        <button
                          v-if="song.work && showWorkButton(song)"
                          class="tag-badge work-badge"
                          :class="
                            searchCondition.workId === song.work.id
                              ? 'tag-chip-active'
                              : ''
                          "
                          :title="
                            searchCondition.workId === song.work.id
                              ? '同じ曲の絞り込みを外す'
                              : 'この曲を歌った回だけ表示'
                          "
                          :aria-pressed="searchCondition.workId === song.work.id"
                          @click="toggleWork(song.work.id)"
                        >
                          <Icon
                            name="material-symbols:repeat"
                            class="w-[12px] h-[12px]"
                          />
                          {{ song.sameWorkCount }}回
                        </button>
                        <button
                          v-for="tag in song.tags"
                          :key="tag.id"
                          class="tag-badge"
                          :class="
                            searchCondition.tagIds.includes(tag.id)
                              ? 'tag-chip-active'
                              : ''
                          "
                          @click="toggleTag(tag.id)"
                        >
                          {{ tag.name }}
                        </button>
                      </div>
                      <div class="mt-2 text-sm md:hidden">
                        {{ song.video.title }}
                      </div>
                      <div
                        class="mt-1 text-sm md:hidden text-nowrap text-ellipsis overflow-hidden w-full"
                      >
                        {{ song.video.publishedAt.format('YYYY年MM月DD日') }}
                      </div>
                    </td>
                    <td>
                      {{ song.duration }}
                    </td>
                    <td
                      v-if="
                        searchCondition.channelId === undefined ||
                        searchCondition.channelId === 'all-channels'
                      "
                      class="text-sm"
                    >
                      {{ song.video.channel.owner.fanMark }}
                      {{ song.video.channel.owner.displayName }}
                    </td>
                    <td class="hidden md:table-cell text-sm">
                      {{ song.video.publishedAt.format('YYYY年MM月DD日') }}
                    </td>
                    <td
                      class="text-nowrap text-ellipsis overflow-hidden w-[200px] max-w-0 hidden md:table-cell text-sm"
                    >
                      {{ song.video.title }}
                    </td>
                  </tr>
                </tbody>
              </table>
              <div
                v-if="status !== 'success'"
                class="w-full flex items-center justify-center"
              >
                <div class="loading mt-10"></div>
              </div>
              <div
                v-else-if="songs.length === 0"
                class="absolute top-[56px] w-full text-center text-gray-500"
              >
                条件に一致する曲はありません
              </div>
            </div>
            <div v-if="editMode.active.value" class="edit-bar flex-wrap">
              <span class="text-sm">
                {{ selection.selectedSongs.value.length }}曲を選択中
              </span>
              <button
                v-if="selection.selectedSongs.value.length > 0"
                class="text-sm text-gray-500 underline hover:text-[#d86b98]"
                @click="selection.clear"
              >
                選択解除
              </button>
              <button
                class="ml-auto rounded-md bg-[#d86b98] px-3 py-1 text-sm text-white disabled:opacity-50"
                :disabled="selection.selectedSongs.value.length === 0"
                @click="workEditor.open(selection.selectedSongs.value)"
              >
                曲を紐付け
              </button>
              <button
                class="rounded-md bg-[#d86b98] px-3 py-1 text-sm text-white disabled:opacity-50"
                :disabled="selection.selectedSongs.value.length === 0"
                @click="tagEditor.open(selection.selectedSongs.value)"
              >
                タグを編集
              </button>
              <button
                class="rounded-md px-3 py-1 text-sm hover:bg-gray-100"
                @click="editMode.finish"
              >
                完了
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="w-full weak-color h-[88px] py-2">
      <div
        class="w-full grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4 px-2 sm:px-4"
      >
        <div class="flex justify-end">
          <button
            @click="
              () => (isShuffled ? unshufflePlaylist() : shufflePlaylist())
            "
          >
            <Icon
              name="ic:round-shuffle"
              class="w-[24px] h-[24px] hover:scale-[1.15]"
              :class="isShuffled ? 'accent-color' : 'bg-gray-400'"
            />
          </button>
        </div>
        <div class="flex items-center gap-2 sm:gap-4">
          <button @click="prev" class="w-[36px] h-[36px]">
            <Icon
              name="material-symbols:skip-previous-outline"
              class="w-full h-full hover:scale-[1.15]"
            />
          </button>
          <button @click="pause" class="w-[48px] h-[48px]">
            <Icon
              v-if="playerState === 'PLAYING' || playerState === 'BUFFERING'"
              name="material-symbols:pause-circle-outline"
              class="w-full h-full hover:scale-[1.05]"
            />
            <Icon
              v-else
              name="material-symbols:play-circle-outline"
              class="w-full h-full hover:scale-[1.05]"
            />
          </button>
          <button @click="next" class="w-[36px] h-[36px]">
            <Icon
              name="material-symbols:skip-next-outline"
              class="w-full h-full hover:scale-[1.15]"
            />
          </button>
        </div>
        <div class="flex items-center gap-2 sm:gap-4 min-w-0">
          <button @click="playShuffle" class="w-[24px] h-[24px] shrink-0">
            <Icon name="ix:random" class="w-full h-full hover:scale-[1.15]" />
          </button>
          <button
            @click="scrollToNowPlaying"
            class="w-[24px] h-[24px] shrink-0"
            :class="nowPlaying ? '' : 'opacity-40 cursor-default'"
            :disabled="!nowPlaying"
            title="再生中の曲へ移動"
          >
            <Icon
              name="material-symbols:my-location-outline"
              class="w-full h-full hover:scale-[1.15]"
            />
          </button>
          <button
            v-if="currentUser"
            @click="requestPictureInPicture"
            class="w-[24px] h-[24px] shrink-0"
            title="Picture-in-Picture"
          >
            <Icon
              name="material-symbols:picture-in-picture-alt"
              class="w-full h-full hover:scale-[1.15]"
            />
          </button>
          <div
            class="hidden sm:flex items-center gap-2 ml-2 lg:ml-6 flex-1 min-w-0"
          >
            <button @click="toggleMute" class="w-[24px] h-[24px] shrink-0">
              <Icon
                :name="volumeIcon"
                class="w-full h-full hover:scale-[1.15]"
              />
            </button>
            <div
              class="volume-bar flex-1 min-w-[48px] max-w-[80px] h-[6px] rounded-full bg-gray-300 relative cursor-pointer"
              @wheel.prevent="adjustVolume"
              @click="setVolumeByClick"
            >
              <div
                class="absolute top-0 left-0 h-full rounded-full bar-fill"
                :style="{ width: `${volumeRatio}%` }"
              ></div>
            </div>
          </div>
        </div>
      </div>
      <div class="w-full flex items-center justify-center gap-3 px-4 mt-1">
        <span class="tabular-nums text-sm">{{ playingTimeText }}</span>
        <div
          class="seek-bar flex-1 max-w-[360px] h-[6px] rounded-full bg-gray-300 relative"
          :class="nowPlaying ? 'cursor-pointer' : ''"
          :title="seekTitle"
          @click="seekByClick"
          @mousemove="updateSeekPreview"
          @mouseleave="clearSeekPreview"
        >
          <div
            class="absolute top-0 left-0 h-full rounded-full bar-fill"
            :style="{ width: `${playedRatio}%` }"
          ></div>
        </div>
        <span class="tabular-nums text-sm">
          {{ playingTime?.totalTime ?? '0:00' }}
        </span>
      </div>
    </div>
  </div>
</template>

<style lang="css" scoped>
.playlist-header {
  @apply text-left bg-[#ffd8dd] sticky top-0 z-10;
}

.channel-selector {
  @apply w-[260px] h-[32px] appearance-none rounded-md px-2;
}

.accent-color {
  @apply bg-[#d86b98];
}

.tag-badge {
  @apply rounded-full bg-[#ffd8dd] px-2 text-xs text-gray-700;
}

.work-badge {
  @apply flex items-center gap-[2px];
}

.tag-chip-active,
.tag-chip-active:hover {
  @apply bg-[#d86b98] text-white;
}

.weak-color {
  @apply bg-[#ffd8dd];
}

/* 見た目の太さはそのままに、当たり判定だけ上下に広げる */
.seek-bar::before,
.volume-bar::before {
  content: '';
  position: absolute;
  inset: -8px 0;
}

.bar-fill {
  @apply bg-gray-700;
  transition: background-color 0.2s ease;
}

.seek-bar:hover .bar-fill,
.volume-bar:hover .bar-fill {
  @apply bg-[#d86b98];
}

.playlist-row {
  transition: background-color 0.3s ease;
}

.playlist-row:hover {
  @apply bg-gray-100;
}

/* 行にホバーしたときだけ出す。キーボード操作でフォーカスした場合も見えるようにする */
.row-edit-buttons {
  @apply absolute top-1 right-1 flex items-center gap-1 opacity-0;
  transition: opacity 0.2s ease;
}

.playlist-row:hover .row-edit-buttons,
.row-edit-buttons:focus-within {
  @apply opacity-100;
}

.row-edit-button {
  @apply flex items-center rounded-full bg-white/90 p-1 text-gray-600 shadow-sm hover:text-[#d86b98];
}

.unlinked-badge {
  @apply rounded-full border border-dashed border-gray-400 px-2 text-xs text-gray-500;
}

.edit-mode-button {
  @apply mb-2 flex h-[36px] shrink-0 items-center gap-1 rounded-sm bg-white px-3 text-sm font-medium hover:text-[#d86b98];
}

.edit-mode-active {
  @apply bg-[#d86b98] text-white hover:text-white;
}

.select-checkbox {
  @apply flex items-center justify-center w-full text-gray-500 hover:text-[#d86b98];
}

.select-checkbox[aria-checked='true'],
.select-checkbox[aria-checked='mixed'] {
  @apply text-[#d86b98];
}

.row-selected,
.row-selected:hover {
  @apply bg-[#fff0f3];
}

.edit-bar {
  @apply flex items-center gap-3 rounded-sm bg-white px-3 py-2 mt-2 shadow-sm;
}

::-webkit-scrollbar {
  width: 16px;
  height: 0px;
}

::-webkit-scrollbar-track {
  background: #f4f5f7;
  opacity: 0.1;
}

::-webkit-scrollbar-thumb {
  background: rgba(216, 107, 152, 0.2);
}

::-webkit-scrollbar-thumb:hover {
  background: rgba(216, 107, 152, 0.7);
}

.loading {
  width: 5em;
  height: 5em;
  border-radius: 50%;
  border: 0.25em solid #ccc;
  border-top-color: #333;
  animation: spinner 1.5s linear infinite;
}

@keyframes spinner {
  to {
    transform: rotate(360deg);
  }
}
</style>
