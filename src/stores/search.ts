import { defineStore } from 'pinia'
import type { Platform, SongGroup } from '../types'

export const useSearchStore = defineStore('search', {
  state: () => ({
    keyword: '',
    groups: [] as SongGroup[],
    errors: {} as Partial<Record<Platform, string>>,
    searching: false,
    searched: false
  }),
  actions: {
    async search() {
      const kw = this.keyword.trim()
      if (!kw || this.searching) return
      this.searching = true
      try {
        const result = await window.gcmusic.searchAggregate(kw)
        this.groups = result.groups
        this.errors = result.errors
        this.searched = true
      } catch (err: any) {
        this.errors = { netease: err?.message ?? '搜索失败' }
      } finally {
        this.searching = false
      }
    }
  }
})
