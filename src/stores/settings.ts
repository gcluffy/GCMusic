import { defineStore } from 'pinia'
import { toRaw } from 'vue'
import type { Settings } from '../types'

export const useSettingsStore = defineStore('settings', {
  state: () => ({
    settings: null as Settings | null,
    loaded: false
  }),
  actions: {
    async load() {
      this.settings = await window.gcmusic.settingsGet()
      this.loaded = true
    },
    /** 保存整份设置；主进程同步刷新代理与快捷键 */
    async save() {
      if (!this.settings) return
      this.settings = await window.gcmusic.settingsSet(toRaw(this.settings))
    },
    async update(patch: Partial<Settings>) {
      if (!this.settings) return
      this.settings = { ...this.settings, ...patch }
      await this.save()
    }
  }
})
