import { describe, it, expect } from 'vitest'
import { testDb } from './helpers/db'
import { insertPendingCard, getCard, markReady, deleteCard } from '../app/db/repo'
import { runCardPipeline } from '../app/lib/pipeline'
import type { AiProvider } from '../app/lib/ai'
import { OWNER_USER_ID as U } from '../app/db/schema'
import { createLogger, type LogEntry } from '../app/lib/logger'

const NOW = 1_750_000_000_000
const CONTENT = {
  wordPl: 'niechętny', explanationEn: 'not wanting to',
  sentenceEn: 'She was reluctant.', sentencePl: 'Była niechętna.',
  decodeParts: [{ en: 'She was reluctant.', pl: 'Ona była niechętna.' }],
}

function fakeAudio() {
  const store = new Map<string, ArrayBuffer>()
  const deleted = new Set<string>()
  return {
    store,
    deleted,
    put: async (k: string, v: ArrayBuffer) => void store.set(k, v),
    delete: async (k: string) => {
      store.delete(k)
      deleted.add(k)
    },
  }
}

const okAi: AiProvider = {
  generateCard: async () => CONTENT,
  evaluateAnswer: async () => { throw new Error('unused') },
  tts: async () => new Uint8Array([9]).buffer,
}

describe('runCardPipeline', () => {
  it('happy path: content + audio, card ready', async () => {
    const db = testDb()
    const id = await insertPendingCard(db, U, 'reluctant', NOW)
    const audio = fakeAudio()
    await runCardPipeline({ db, ai: okAi, audio }, U, id, 'reluctant')
    const card = await getCard(db, U, id)
    expect(card!.status).toBe('ready')
    expect(card!.sentenceEn).toBe(CONTENT.sentenceEn)
    expect(card!.audioKey).toMatch(new RegExp(`^audio/${id}-\\d+\\.mp3$`))
    expect(audio.store.has(card!.audioKey!)).toBe(true)
  })

  it('content failure marks card failed', async () => {
    const db = testDb()
    const id = await insertPendingCard(db, U, 'reluctant', NOW)
    const ai = { ...okAi, generateCard: async () => { throw new Error('boom') } }
    await runCardPipeline({ db, ai, audio: fakeAudio() }, U, id, 'reluctant')
    expect((await getCard(db, U, id))!.status).toBe('failed')
  })

  it('logs content and TTS failures with ids only, never the word', async () => {
    const db = testDb()
    const entries: LogEntry[] = []
    const log = createLogger({ write: async (e) => { entries.push(...e) } }, 'http')
    const a = await insertPendingCard(db, U, 'reluctant', NOW)
    await runCardPipeline({ db, ai: { ...okAi, generateCard: async () => { throw new Error('boom') } }, audio: fakeAudio(), log }, U, a, 'reluctant')
    const b = await insertPendingCard(db, U, 'reluctant', NOW)
    await runCardPipeline({ db, ai: { ...okAi, tts: async () => { throw new Error('no audio') } }, audio: fakeAudio(), log }, U, b, 'reluctant')
    await log.flush()
    expect(entries).toEqual([
      expect.objectContaining({ level: 'error', msg: 'card generation failed', user_id: U, card_id: a, err: 'Error: boom' }),
      expect.objectContaining({ level: 'error', msg: 'tts failed', user_id: U, card_id: b, err: 'Error: no audio' }),
    ])
    expect(JSON.stringify(entries)).not.toContain('reluctant')
  })

  it('TTS failure on a new card still yields a ready text-only card', async () => {
    const db = testDb()
    const id = await insertPendingCard(db, U, 'reluctant', NOW)
    const ai = { ...okAi, tts: async () => { throw new Error('no audio') } }
    await runCardPipeline({ db, ai, audio: fakeAudio() }, U, id, 'reluctant')
    const card = await getCard(db, U, id)
    expect(card!.status).toBe('ready')
    expect(card!.audioKey).toBeNull()
  })

  it('TTS failure on a ready card with existing audio clears the stale audio key and deletes the old file', async () => {
    const db = testDb()
    const id = await insertPendingCard(db, U, 'reluctant', NOW)
    const existingAudioKey = `audio/${id}-1000.mp3`
    await markReady(db, id, CONTENT, existingAudioKey)
    const audio = fakeAudio()
    audio.store.set(existingAudioKey, new Uint8Array([1]).buffer)
    const ai = { ...okAi, tts: async () => { throw new Error('no audio') } }
    await runCardPipeline({ db, ai, audio }, U, id, 'reluctant')
    const card = await getCard(db, U, id)
    expect(card!.status).toBe('ready')
    expect(card!.sentenceEn).toBe(CONTENT.sentenceEn)
    expect(card!.audioKey).toBeNull()
    expect(audio.deleted.has(existingAudioKey)).toBe(true)
    expect(audio.store.has(existingAudioKey)).toBe(false)
  })

  it('content-generation failure on a ready card keeps it ready with existing content untouched', async () => {
    const db = testDb()
    const id = await insertPendingCard(db, U, 'reluctant', NOW)
    const existingAudioKey = `audio/${id}-1000.mp3`
    await markReady(db, id, CONTENT, existingAudioKey)
    const ai = { ...okAi, generateCard: async () => { throw new Error('boom') } }
    await runCardPipeline({ db, ai, audio: fakeAudio() }, U, id, 'reluctant')
    const card = await getCard(db, U, id)
    expect(card!.status).toBe('ready')
    expect(card!.sentenceEn).toBe(CONTENT.sentenceEn)
    expect(card!.audioKey).toBe(existingAudioKey)
  })

  it('successful regeneration on a ready card deletes the old audio key and stores the new one', async () => {
    const db = testDb()
    const id = await insertPendingCard(db, U, 'reluctant', NOW)
    const existingAudioKey = `audio/${id}-1000.mp3`
    await markReady(db, id, CONTENT, existingAudioKey)
    const audio = fakeAudio()
    audio.store.set(existingAudioKey, new Uint8Array([1]).buffer)
    await runCardPipeline({ db, ai: okAi, audio }, U, id, 'reluctant')
    const card = await getCard(db, U, id)
    expect(card!.status).toBe('ready')
    expect(card!.audioKey).not.toBe(existingAudioKey)
    expect(card!.audioKey).toMatch(new RegExp(`^audio/${id}-\\d+\\.mp3$`))
    expect(audio.deleted.has(existingAudioKey)).toBe(true)
    expect(audio.store.has(card!.audioKey!)).toBe(true)
  })

  it('a card removed while it is generating leaves no audio behind', async () => {
    const db = testDb()
    const id = await insertPendingCard(db, U, 'reluctant', NOW)
    const audio = fakeAudio()
    const ai = {
      ...okAi,
      tts: async () => {
        await deleteCard(db, U, id)
        return new Uint8Array([9]).buffer
      },
    }
    await runCardPipeline({ db, ai, audio }, U, id, 'reluctant')
    expect(await getCard(db, U, id)).toBeUndefined()
    expect(audio.store.size).toBe(0)
  })
})
