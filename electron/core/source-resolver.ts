import type { Platform, SongGroup, Track } from '../platforms/types'

const DEFAULT_ORDER: Platform[] = ['netease', 'qq', 'kugou']

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[（(【\[].*?[)）】\]]/g, '')
    .replace(/[\s\-_·.,，。!！?？'"]/g, '')
}

function normalizeArtist(artist: string): string {
  return artist.toLowerCase().replace(/[\s\-_·.,，。]/g, '')
}

/** 聚合去重：歌名 + 首艺人 + 时长±3s 视为同一首 */
export function mergeTracks(tracks: Track[], loggedIn: Set<Platform>): SongGroup[] {
  const map = new Map<string, SongGroup>()
  for (const t of tracks) {
    const key = `${normalizeName(t.name)}|${normalizeArtist(t.artists[0] ?? '')}|${Math.round(t.durationMs / 3000)}`
    const group = map.get(key)
    if (group) group.candidates.push(t)
    else map.set(key, { key, candidates: [t] })
  }
  const order = (p: Platform) => {
    const loginRank = loggedIn.has(p) ? 0 : 1
    return loginRank * 10 + DEFAULT_ORDER.indexOf(p)
  }
  const groups = [...map.values()]
  for (const g of groups) g.candidates.sort((a, b) => order(a.platform) - order(b.platform))
  // 有已登录平台音源的排前面
  groups.sort((a, b) => order(a.candidates[0].platform) - order(b.candidates[0].platform))
  return groups
}
