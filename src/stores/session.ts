import { defineStore } from 'pinia'
import type { Platform, SessionMap, UserInfo } from '../types'

const empty = () => ({ hasSession: false, valid: false, user: null })

export const useSessionStore = defineStore('session', {
  state: () => ({
    sessions: {
      netease: empty(),
      qq: empty(),
      kugou: empty()
    } as SessionMap,
    loaded: false
  }),
  actions: {
    async load() {
      this.sessions = await window.gcmusic.listSessions()
      this.loaded = true
      // 启动校验可能仍在后台进行，稍后拉一次最终结果
      const final = await window.gcmusic.validateAll()
      this.sessions = final
    },
    setUser(platform: Platform, user: UserInfo | null) {
      this.sessions[platform] = { hasSession: true, valid: true, user }
    },
    async logout(platform: Platform) {
      this.sessions = await window.gcmusic.logout(platform)
    }
  }
})
