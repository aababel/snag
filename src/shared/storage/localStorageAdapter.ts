import { err, ok } from './result'
import type { AdapterError, StorageAdapter } from './types'

// Browsers report a full quota under several names/codes (Safari, Firefox).
function isQuotaError(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === 'QuotaExceededError' ||
      error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      error.code === 22 ||
      error.code === 1014)
  )
}

function toAdapterError(error: unknown): AdapterError {
  return isQuotaError(error)
    ? { kind: 'quota-exceeded', cause: error }
    : { kind: 'unavailable', cause: error }
}

/**
 * Backend over `window.localStorage`. Even touching `localStorage` can throw
 * (Safari private mode, blocked site data), so access happens inside the
 * try block of every call. `getStorage` is injectable for tests.
 */
export function createLocalStorageAdapter(
  getStorage: () => Storage = () => window.localStorage,
): StorageAdapter {
  return {
    get: async (key) => {
      try {
        return ok(getStorage().getItem(key))
      } catch (error) {
        return err(toAdapterError(error))
      }
    },
    set: async (key, value) => {
      try {
        getStorage().setItem(key, value)
        return ok(undefined)
      } catch (error) {
        return err(toAdapterError(error))
      }
    },
    remove: async (key) => {
      try {
        getStorage().removeItem(key)
        return ok(undefined)
      } catch (error) {
        return err(toAdapterError(error))
      }
    },
  }
}
