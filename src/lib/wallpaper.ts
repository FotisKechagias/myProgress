import { useSyncExternalStore } from 'react'
import { WALLPAPERS, type WallpaperId } from '../components/photos'
import { readValue, writeValue } from './storage'

// The home screen's background: this phone's look, so kept on the device (not in backups or sync).
const KEY = 'wallpaper'
const listeners = new Set<() => void>()

export function getWallpaper(): WallpaperId {
  const value = readValue(KEY)
  return WALLPAPERS.find((w) => w.id === value)?.id ?? 'aurora'
}

export function setWallpaper(id: WallpaperId): void {
  writeValue(KEY, id)
  listeners.forEach((l) => l())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useWallpaper = () => useSyncExternalStore(subscribe, getWallpaper)
