import { defineStore } from 'pinia'
import { toRaw } from 'vue'
import { PLATFORM_NAMES, type Quality, type ResolveResult, type SongGroup, type Track } from '../types'

const audio = new Audio()
audio.preload = 'auto'

/** 换源/切歌期间屏蔽 error 事件，避免误触发跳曲 */
let switching = false
let pendingSeek: number | null = null
let playToken = 0
let toastSeq = 0

export interface Toast {
  id: number
  text: string
}

export const usePlayerStore = defineStore('player', {
  state: () => ({
    queue: [] as SongGroup[],
    currentIndex: -1,
    candidateIndex: 0,
    currentTrack: null as Track | null,
    currentResult: null as ResolveResult | null,
    resolving: false,
    playing: false,
    progress: 0,
    duration: 0,
    volume: 0.1,
    quality: 'lossless' as Quality,
    queueOpen: false,
    lyricsOpen: false,
    toasts: [] as Toast[]
  }),
  getters: {
    currentGroup(state): SongGroup | null {
      return state.queue[state.currentIndex] ?? null
    }
  },
  actions: {
    toast(text: string) {
      const id = ++toastSeq
      this.toasts.push({ id, text })
      setTimeout(() => {
        this.toasts = this.toasts.filter((t) => t.id !== id)
      }, 4000)
    },

    playFromSearch(groups: SongGroup[], index: number) {
      this.queue = groups
      void this.playGroupAt(index)
    },

    async playGroupAt(index: number) {
      if (index < 0 || index >= this.queue.length) return
      this.currentIndex = index
      this.candidateIndex = 0
      await this.resolveCandidates(0)
    },

    /** 依次尝试候选音源；试听片段只在没有其它选择时兜底 */
    async resolveCandidates(startIdx: number) {
      const token = ++playToken
      const group = this.queue[this.currentIndex]
      if (!group) return
      this.resolving = true

      const begin = async (i: number, track: Track, result: ResolveResult) => {
        this.candidateIndex = i
        this.currentTrack = track
        this.currentResult = result
        this.progress = 0
        this.duration = track.durationMs / 1000
        switching = true
        audio.src = result.src
        audio.volume = this.volume
        try {
          await audio.play()
        } catch {
          /* 播放失败交给 error 事件处理 */
        }
        switching = false
        this.resolving = false
      }

      let trialFallback: { i: number; track: Track; result: ResolveResult } | null = null
      for (let i = startIdx; i < group.candidates.length; i++) {
        const track = group.candidates[i]
        let result: ResolveResult | null = null
        try {
          // IPC 结构化克隆不接受 Vue 响应式代理，必须先解包
          result = await window.gcmusic.resolvePlay(toRaw(track), this.quality)
        } catch (e: any) {
          result = null
          this.toast(`取址异常: ${e?.message ?? e}`)
        }
        if (token !== playToken) return
        if (result && !result.isTrial) {
          await begin(i, track, result)
          if (i > 0) this.toast(`已换源至${PLATFORM_NAMES[track.platform]}`)
          return
        }
        if (result && result.isTrial && !trialFallback) {
          trialFallback = { i, track, result }
        }
      }

      // 平台候选均无完整音源：尝试免费解析备选音源
      const rep = group.candidates[0]
      let free: ResolveResult | null = null
      try {
        free = await window.gcmusic.freeResolve(toRaw(rep))
      } catch {
        free = null
      }
      if (token !== playToken) return
      if (free) {
        await begin(0, rep, free)
        this.toast(`已使用备选音源 · ${free.source ?? '免费解析'}`)
        return
      }
      // 备选也失败：退回试听片段
      if (trialFallback) {
        await begin(trialFallback.i, trialFallback.track, trialFallback.result)
        this.toast('未登录该平台，仅播放试听片段')
        return
      }

      this.resolving = false
      if (token !== playToken) return
      this.toast(`《${group.candidates[0].name}》暂时无法播放，已跳过`)
      this.currentTrack = null
      this.currentResult = null
      this.playing = false
      switching = true
      audio.removeAttribute('src')
      audio.load()
      switching = false
      if (this.currentIndex < this.queue.length - 1) {
        void this.playGroupAt(this.currentIndex + 1)
      }
    },

    /** 播放中出错（防盗链失效等）：先试下一个候选，再跳下一首 */
    onAudioError() {
      if (switching || !this.currentTrack) return
      const group = this.queue[this.currentIndex]
      if (group && this.candidateIndex < group.candidates.length - 1) {
        this.candidateIndex += 1
        void this.resolveCandidates(this.candidateIndex)
      } else if (this.currentIndex < this.queue.length - 1) {
        void this.playGroupAt(this.currentIndex + 1)
      } else {
        this.toast('播放失败')
      }
    },

    togglePlay() {
      if (!this.currentTrack) {
        if (this.queue.length > 0) void this.playGroupAt(Math.max(this.currentIndex, 0))
        return
      }
      if (audio.paused) void audio.play()
      else audio.pause()
    },

    next() {
      if (this.currentIndex < this.queue.length - 1) void this.playGroupAt(this.currentIndex + 1)
    },

    prev() {
      if (audio.currentTime > 3 || this.currentIndex <= 0) {
        this.seek(0)
      } else {
        void this.playGroupAt(this.currentIndex - 1)
      }
    },

    onEnded() {
      if (this.currentIndex < this.queue.length - 1) void this.playGroupAt(this.currentIndex + 1)
    },

    seek(sec: number) {
      if (!this.currentTrack) return
      audio.currentTime = sec
      this.progress = sec
    },

    setVolume(v: number) {
      this.volume = v
      audio.volume = v
    },

    async setQuality(q: Quality) {
      if (q === this.quality) return
      this.quality = q
      if (!this.currentTrack) return
      const wasPlaying = !audio.paused
      pendingSeek = audio.currentTime
      let result: ResolveResult | null = null
      try {
        result = await window.gcmusic.resolvePlay(toRaw(this.currentTrack), q)
      } catch {
        result = null
      }
      if (result && !result.isTrial) {
        this.currentResult = result
        switching = true
        audio.src = result.src
        if (wasPlaying) {
          try {
            await audio.play()
          } catch {
            /* ignore */
          }
        }
        switching = false
      } else {
        pendingSeek = null
        this.toast('该音质暂不可用，继续播放当前音源')
      }
    },

    syncFromAudio() {
      if (!switching) this.progress = audio.currentTime
      if (Number.isFinite(audio.duration) && audio.duration > 0) this.duration = audio.duration
      if (pendingSeek !== null && Number.isFinite(audio.duration)) {
        audio.currentTime = Math.min(pendingSeek, audio.duration)
        pendingSeek = null
      }
    }
  }
})

audio.addEventListener('timeupdate', () => usePlayerStore().syncFromAudio())
audio.addEventListener('loadedmetadata', () => usePlayerStore().syncFromAudio())
audio.addEventListener('play', () => {
  usePlayerStore().playing = true
})
audio.addEventListener('pause', () => {
  usePlayerStore().playing = false
})
audio.addEventListener('ended', () => usePlayerStore().onEnded())
audio.addEventListener('error', () => usePlayerStore().onAudioError())
