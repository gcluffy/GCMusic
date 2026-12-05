import { defineStore } from 'pinia'
import type { Platform, SongGroup } from '../types'

const HISTORY_KEY = 'gcmusic.searchHistory'
const HISTORY_MAX = 30

function readHistory(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string').slice(0, HISTORY_MAX) : []
  } catch {
    return []
  }
}

export const useSearchStore = defineStore('search', {
  state: () => ({
    keyword: '',
    groups: [] as SongGroup[],
    errors: {} as Partial<Record<Platform, string>>,
    searching: false,
    searched: false,
    history: readHistory(),
    historyOpen: false,
    managing: false
  }),
  actions: {
    saveHistory() {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(this.history))
    },
    pushHistory(kw: string) {
      const k = kw.trim()
      if (!k) return
      this.history = [k, ...this.history.filter((x) => x !== k)].slice(0, HISTORY_MAX)
      this.saveHistory()
    },
    removeHistory(kw: string) {
      this.history = this.history.filter((x) => x !== kw)
      this.saveHistory()
      if (!this.history.length) this.managing = false
    },
    clearHistory() {
      this.history = []
      this.managing = false
      this.saveHistory()
    },
    async search() {
      const kw = this.keyword.trim()
      if (!kw || this.searching) return
      this.historyOpen = false
      this.managing = false
      this.pushHistory(kw)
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
