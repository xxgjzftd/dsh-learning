import { describe, expect, it } from 'vitest'
import { createBrowserLastViewedStore, type StorageLike } from '../../../src/client/storage'

describe('last viewed node storage', () => {
  it('treats a throwing localStorage read as no record', () => {
    const storage: StorageLike = {
      getItem: () => {
        throw new Error('storage unavailable')
      },
      setItem: () => {
        throw new Error('storage unavailable')
      },
      removeItem: () => {
        throw new Error('storage unavailable')
      },
    }

    const store = createBrowserLastViewedStore(storage)

    expect(store.get('tree-1')).toBeNull()
    expect(() => store.set('tree-1', 'node-1')).not.toThrow()
    expect(store.get('tree-1')).toBe('node-1')
  })
})
