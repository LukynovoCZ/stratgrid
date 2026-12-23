import { useSyncExternalStore } from 'react'
import type { MediaMention } from '../../types/data'

const storageKey = 'stratgrid.mediaReview.v1'
const capacity = 750
const listeners = new Set<() => void>()

function read() {
  try {
    const raw = localStorage.getItem(storageKey)
    const keys: unknown = raw && raw.length < 150_000 ? JSON.parse(raw) : null
    if (Array.isArray(keys)) {
      return new Set(keys.filter((id): id is string => typeof id === 'string' && id.length <= 150).slice(-capacity))
    }
  } catch { /* An in-memory list works when storage is disabled. */ }
  return new Set<string>()
}

let reviewed = read()
let temporary = false

function emit() {
  for (const listener of listeners) listener()
}

function sync(event: StorageEvent) {
  if (event.key === storageKey || event.key === null) {
    reviewed = read()
    emit()
  }
}

function subscribe(listener: () => void) {
  if (!listeners.size) {
    window.addEventListener('storage', sync)
    if (!temporary) reviewed = read()
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (!listeners.size) window.removeEventListener('storage', sync)
  }
}

function change(edit: (keys: Set<string>) => void) {
  const keys = temporary ? new Set(reviewed) : read()
  edit(keys)
  reviewed = new Set([...keys].slice(-capacity))
  try {
    if (reviewed.size) localStorage.setItem(storageKey, JSON.stringify([...reviewed]))
    else localStorage.removeItem(storageKey)
    temporary = false
  } catch { temporary = true }
  emit()
  return !temporary
}

// A new publication time at the same URL should surface again.
const key = (item: MediaMention) => item.id + '/' + item.published_at
const snapshot = () => reviewed
export const clearReview = () => change(keys => keys.clear())

export function useMediaReview() {
  const keys = useSyncExternalStore(subscribe, snapshot)
  return {
    isReviewed: (item: MediaMention) => keys.has(key(item)),
    markReviewed: (items: MediaMention[]) => change(next => items.forEach(item => next.add(key(item)))),
    markUnread: (item: MediaMention) => change(next => next.delete(key(item))),
    clearReview,
    count: keys.size,
    temporary,
  }
}
