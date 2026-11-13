<script setup lang="ts">
import type { Tag } from '~/composables/useSong'

// 絞り込み条件をまとめるパネル。今はタグのみだが、テキスト検索などもここに追加する想定
defineProps<{
  tags: Tag[]
}>()

const tagIds = defineModel<string[]>('tagIds', { required: true })

const toggleTag = (tagId: string) => {
  tagIds.value = tagIds.value.includes(tagId)
    ? tagIds.value.filter((i) => i !== tagId)
    : [...tagIds.value, tagId]
}

// 条件を追加したらここにも足す
const activeCount = computed(() => tagIds.value.length)

const clear = () => {
  tagIds.value = []
}

// 開閉状態は閲覧者ごとの好みなので localStorage に持つ
// プライベートブラウズなどで使えない場合は閉じた状態で動けばよい
const STORAGE_KEY = 'song-filter-open'

const readOpen = (): boolean => {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

const isOpen = ref(readOpen())

watch(isOpen, (value) => {
  try {
    localStorage.setItem(STORAGE_KEY, value ? '1' : '0')
  } catch {}
})
</script>

<template>
  <div class="filter-panel">
    <div class="flex items-center gap-2 px-2 h-[36px]">
      <button
        class="flex items-center gap-1 text-sm font-medium hover:text-[#d86b98]"
        :aria-expanded="isOpen"
        aria-controls="song-filter-body"
        @click="isOpen = !isOpen"
      >
        <Icon name="material-symbols:filter-list" class="w-[20px] h-[20px]" />
        絞り込み
        <span v-if="activeCount > 0" class="filter-count">
          {{ activeCount }}
        </span>
        <Icon
          name="material-symbols:expand-more"
          class="w-[20px] h-[20px] transition-transform"
          :class="isOpen ? 'rotate-180' : ''"
        />
      </button>
      <!-- 閉じていても何で絞り込んでいるか分かるように、選択中のタグだけ並べる -->
      <div
        v-if="!isOpen && activeCount > 0"
        class="no-scrollbar flex-1 min-w-0 flex items-center gap-1 overflow-x-auto"
      >
        <button
          v-for="tag in tags.filter((t) => tagIds.includes(t.id))"
          :key="tag.id"
          class="tag-chip tag-chip-active"
          :title="`${tag.name} を外す`"
          @click="toggleTag(tag.id)"
        >
          {{ tag.name }}
        </button>
      </div>
      <button
        v-if="activeCount > 0"
        class="ml-auto text-sm text-gray-500 underline text-nowrap hover:text-[#d86b98]"
        @click="clear"
      >
        解除
      </button>
    </div>
    <div
      v-show="isOpen"
      id="song-filter-body"
      class="px-2 pb-2 flex flex-col gap-2"
    >
      <!-- テキスト検索を追加する場合はここに置く -->
      <div
        v-if="tags.length > 0"
        class="flex flex-wrap gap-2 max-h-[120px] overflow-y-auto"
      >
        <button
          v-for="tag in tags"
          :key="tag.id"
          class="tag-chip"
          :class="tagIds.includes(tag.id) ? 'tag-chip-active' : ''"
          :aria-pressed="tagIds.includes(tag.id)"
          @click="toggleTag(tag.id)"
        >
          {{ tag.name }}
        </button>
      </div>
    </div>
  </div>
</template>

<style lang="css" scoped>
.filter-panel {
  @apply mb-2 rounded-sm bg-white;
}

.filter-count {
  @apply min-w-[18px] rounded-full bg-[#d86b98] px-1 text-xs leading-[18px] text-white;
}

.tag-chip {
  @apply shrink-0 text-nowrap rounded-full border border-[#d86b98] bg-white px-3 py-[2px] text-sm text-[#d86b98];
  transition: background-color 0.2s ease;
}

.tag-chip:hover {
  @apply bg-[#ffd8dd];
}

.tag-chip-active,
.tag-chip-active:hover {
  @apply bg-[#d86b98] text-white;
}

.no-scrollbar {
  scrollbar-width: none;
}
</style>
