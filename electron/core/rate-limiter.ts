/** 按平台串行 + 最小间隔，避免触发风控 */
const chains = new Map<string, Promise<unknown>>()
const lastCall = new Map<string, number>()
const MIN_GAP = 250

export function rateLimited<T>(platform: string, fn: () => Promise<T>): Promise<T> {
  const prev = chains.get(platform) ?? Promise.resolve()
  const next = prev.then(async () => {
    const wait = MIN_GAP - (Date.now() - (lastCall.get(platform) ?? 0))
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    lastCall.set(platform, Date.now())
    return fn()
  })
  chains.set(platform, next.catch(() => undefined))
  return next
}
