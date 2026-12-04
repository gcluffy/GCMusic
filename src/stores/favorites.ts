import { defineStore } from 'pinia'
import { toRaw } from 'vue'
import type { SongGroup } from '../types'

export const useFavoritesStore = defineStore('favorites', {
  state: () => ({
    groups: [] as SongGroup[],
    loaded: false
  }),
  getters: {
    keys(state): Set<string> {
      return new Set(state.groups.map((g) => g.key))
    }
  },
  actions: {
    async load() {
      this.groups = await window.gcmusic.favoritesList()
      this.loaded = true
    },
    has(key: string): boolean {
      return this.keys.has(key)
    },
    /** 收藏/取消收藏，返回操作后是否已收藏 */
    async toggle(group: SongGroup): Promise<boolean> {
      if (this.has(group.key)) {
        this.groups = await window.gcmusic.favoritesRemove(group.key)
        return false
      }
      this.groups = await window.gcmusic.favoritesAdd(toRaw(group))
      return true
    },
    async remove(key: string) {
      this.groups = await window.gcmusic.favoritesRemove(key)
    }
  }
})
