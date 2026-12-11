import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { WordRepository } from '../storage/repository'
import type { RepoSnapshot } from '../storage/types'
import { getLessons } from '../lib/words'

interface WordsValue extends RepoSnapshot {
  repo: WordRepository
  lessons: string[]
}

const Ctx = createContext<WordsValue | null>(null)

export function WordsProvider({ userId, isGuest, children }: { userId: string; isGuest: boolean; children: ReactNode }) {
  const repo = useMemo(() => new WordRepository(userId, isGuest ? null : supabase), [userId, isGuest])
  useEffect(() => {
    void repo.sync()
    return () => repo.dispose()
  }, [repo])
  const snap = useSyncExternalStore(repo.subscribe, repo.getSnapshot)
  const lessons = useMemo(() => getLessons(snap.words), [snap.words])
  return <Ctx.Provider value={{ ...snap, repo, lessons }}>{children}</Ctx.Provider>
}

export function useWords() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useWords phải nằm trong WordsProvider')
  return v
}
