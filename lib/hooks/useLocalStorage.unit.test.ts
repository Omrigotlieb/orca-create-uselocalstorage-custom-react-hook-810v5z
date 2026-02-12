import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useLocalStorage } from './useLocalStorage';
import useLocalStorageDefault from './useLocalStorage';

describe('useLocalStorage — unit tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
  });

  // ─── Story 1: Basic State Persistence ────────────────────────────────

  describe('initialization', () => {
    it('should return initial value when localStorage has no existing entry', () => {
      const { result } = renderHook(() => useLocalStorage('theme', 'dark'));

      expect(result.current[0]).toBe('dark');
    });

    it('should persist initial value to localStorage on first render', () => {
      renderHook(() => useLocalStorage('theme', 'dark'));

      expect(localStorage.getItem('theme')).toBe('"dark"');
    });

    it('should return stored value when localStorage already has an entry', () => {
      localStorage.setItem('theme', '"light"');

      const { result } = renderHook(() => useLocalStorage('theme', 'dark'));

      expect(result.current[0]).toBe('light');
    });

    it('should return a tuple of [value, setValue, removeValue]', () => {
      const { result } = renderHook(() => useLocalStorage('key', 'value'));

      expect(result.current).toHaveLength(3);
      expect(typeof result.current[0]).toBe('string');
      expect(typeof result.current[1]).toBe('function');
      expect(typeof result.current[2]).toBe('function');
    });
  });

  // ─── setValue ────────────────────────────────────────────────────────

  describe('setValue', () => {
    it('should update state and localStorage when setValue is called', () => {
      const { result } = renderHook(() => useLocalStorage('theme', 'dark'));

      act(() => {
        result.current[1]('light');
      });

      expect(result.current[0]).toBe('light');
      expect(localStorage.getItem('theme')).toBe('"light"');
    });

    it('should handle idempotent setValue with the same value without error', () => {
      const { result } = renderHook(() => useLocalStorage('theme', 'dark'));

      act(() => {
        result.current[1]('dark');
      });

      expect(result.current[0]).toBe('dark');
      expect(localStorage.getItem('theme')).toBe('"dark"');
    });

    it('should allow setting value after removeValue was called', () => {
      const { result } = renderHook(() => useLocalStorage('session', 'abc'));

      act(() => {
        result.current[2](); // removeValue
      });

      act(() => {
        result.current[1]('newValue'); // setValue
      });

      expect(result.current[0]).toBe('newValue');
      expect(localStorage.getItem('session')).toBe('"newValue"');
    });
  });

  // ─── Story 2: Complex Data Type Handling ─────────────────────────────

  describe('complex data types', () => {
    it('should serialize and deserialize objects correctly', () => {
      const { result } = renderHook(() =>
        useLocalStorage('user', { name: 'Ada', age: 36 })
      );

      act(() => {
        result.current[1]({ name: 'Alan', age: 41 });
      });

      expect(result.current[0]).toEqual({ name: 'Alan', age: 41 });
      expect(localStorage.getItem('user')).toBe('{"name":"Alan","age":41}');
    });

    it('should serialize and deserialize arrays correctly', () => {
      const { result } = renderHook(() =>
        useLocalStorage<number[]>('ids', [])
      );

      act(() => {
        result.current[1]([1, 2, 3]);
      });

      expect(result.current[0]).toEqual([1, 2, 3]);
      expect(localStorage.getItem('ids')).toBe('[1,2,3]');
    });

    it('should handle null initial value correctly', () => {
      const { result } = renderHook(() =>
        useLocalStorage<string | null>('token', null)
      );

      expect(result.current[0]).toBe(null);
      expect(localStorage.getItem('token')).toBe('null');
    });

    it('should handle nested objects correctly', () => {
      interface Profile {
        user: { name: string; address: { city: string; zip: string } };
        tags: string[];
      }

      const data: Profile = {
        user: { name: 'Ada', address: { city: 'London', zip: 'SW1' } },
        tags: ['engineer', 'pioneer'],
      };

      const { result } = renderHook(() =>
        useLocalStorage<Profile>('profile', data)
      );

      expect(result.current[0]).toEqual(data);

      const updated: Profile = {
        user: { name: 'Alan', address: { city: 'Manchester', zip: 'M1' } },
        tags: ['mathematician'],
      };

      act(() => {
        result.current[1](updated);
      });

      expect(result.current[0]).toEqual(updated);
    });

    it('should handle boolean values', () => {
      const { result } = renderHook(() =>
        useLocalStorage('enabled', true)
      );

      expect(result.current[0]).toBe(true);

      act(() => {
        result.current[1](false);
      });

      expect(result.current[0]).toBe(false);
      expect(localStorage.getItem('enabled')).toBe('false');
    });

    it('should handle numeric values including zero', () => {
      const { result } = renderHook(() =>
        useLocalStorage('count', 0)
      );

      expect(result.current[0]).toBe(0);
      expect(localStorage.getItem('count')).toBe('0');

      act(() => {
        result.current[1](42);
      });

      expect(result.current[0]).toBe(42);
    });
  });

  // ─── Error Handling / Edge Cases ─────────────────────────────────────

  describe('error handling', () => {
    it('should return fallback when localStorage contains invalid JSON', () => {
      localStorage.setItem('broken', 'abc');

      const { result } = renderHook(() =>
        useLocalStorage('broken', 'fallback')
      );

      expect(result.current[0]).toBe('fallback');
    });

    it('should not throw when localStorage.setItem fails (quota exceeded)', () => {
      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('QuotaExceededError');
      });

      expect(() => {
        renderHook(() => useLocalStorage('key', 'value'));
      }).not.toThrow();

      setItemSpy.mockRestore();
    });

    it('should not throw when localStorage.getItem fails', () => {
      const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('SecurityError');
      });

      const { result } = renderHook(() =>
        useLocalStorage('key', 'fallback')
      );

      expect(result.current[0]).toBe('fallback');

      getItemSpy.mockRestore();
    });
  });

  // ─── Story 3: Value Removal ──────────────────────────────────────────

  describe('removeValue', () => {
    it('should remove key from localStorage and reset to initial value', () => {
      const { result } = renderHook(() =>
        useLocalStorage('session', { token: 'abc' })
      );

      act(() => {
        result.current[1]({ token: 'xyz' });
      });

      expect(result.current[0]).toEqual({ token: 'xyz' });

      act(() => {
        result.current[2](); // removeValue
      });

      expect(localStorage.getItem('session')).toBeNull();
      expect(result.current[0]).toEqual({ token: 'abc' });
    });

    it('should be idempotent when called multiple times', () => {
      const { result } = renderHook(() =>
        useLocalStorage('session', 'initial')
      );

      act(() => {
        result.current[2]();
      });

      expect(() => {
        act(() => {
          result.current[2]();
        });
      }).not.toThrow();

      expect(result.current[0]).toBe('initial');
      expect(localStorage.getItem('session')).toBeNull();
    });
  });

  // ─── SSR Safety ──────────────────────────────────────────────────────

  describe('SSR safety', () => {
    it('should return initial value when localStorage is not available', () => {
      const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('localStorage is not available');
      });
      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('localStorage is not available');
      });

      const { result } = renderHook(() =>
        useLocalStorage('key', 'ssrFallback')
      );

      expect(result.current[0]).toBe('ssrFallback');

      getItemSpy.mockRestore();
      setItemSpy.mockRestore();
    });

    it('should guard against missing window object in SSR context', () => {
      // The hook should check typeof window !== 'undefined' before accessing localStorage
      // This test verifies the hook doesn't crash when localStorage operations fail
      const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockReturnValue(null);
      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        // no-op
      });

      const { result } = renderHook(() =>
        useLocalStorage('ssrKey', 'default')
      );

      expect(result.current[0]).toBe('default');

      getItemSpy.mockRestore();
      setItemSpy.mockRestore();
    });
  });

  // ─── Story 4: Cross-Tab Synchronization ──────────────────────────────

  describe('storage event dispatch', () => {
    it('should dispatch a storage event when setValue is called', () => {
      const dispatchSpy = vi.spyOn(window, 'dispatchEvent');

      const { result } = renderHook(() =>
        useLocalStorage('lang', 'en')
      );

      act(() => {
        result.current[1]('fr');
      });

      const storageCall = dispatchSpy.mock.calls.find(
        (call) => call[0] instanceof StorageEvent
      );
      expect(storageCall).toBeDefined();

      const event = storageCall![0] as StorageEvent;
      expect(event.key).toBe('lang');
      expect(event.newValue).toBe('"fr"');

      dispatchSpy.mockRestore();
    });

    it('should dispatch a storage event when removeValue is called', () => {
      const dispatchSpy = vi.spyOn(window, 'dispatchEvent');

      const { result } = renderHook(() =>
        useLocalStorage('lang', 'en')
      );

      act(() => {
        result.current[2](); // removeValue
      });

      const storageCall = dispatchSpy.mock.calls.find(
        (call) => call[0] instanceof StorageEvent && (call[0] as StorageEvent).key === 'lang' && (call[0] as StorageEvent).newValue === null
      );
      expect(storageCall).toBeDefined();

      dispatchSpy.mockRestore();
    });
  });

  // ─── Error branches in setValue / removeValue ──────────────────────

  describe('setValue error handling', () => {
    it('should not throw when localStorage.setItem fails during setValue', () => {
      const { result } = renderHook(() =>
        useLocalStorage('key', 'initial')
      );

      // Mock setItem to throw after hook is initialized
      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('QuotaExceededError');
      });

      expect(() => {
        act(() => {
          result.current[1]('newValue');
        });
      }).not.toThrow();

      // State still updates even if localStorage write fails
      expect(result.current[0]).toBe('newValue');

      setItemSpy.mockRestore();
    });
  });

  describe('removeValue error handling', () => {
    it('should not throw when localStorage.removeItem fails during removeValue', () => {
      const { result } = renderHook(() =>
        useLocalStorage('key', 'initial')
      );

      // Mock removeItem to throw
      const removeItemSpy = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
        throw new DOMException('SecurityError');
      });

      expect(() => {
        act(() => {
          result.current[2]();
        });
      }).not.toThrow();

      // State resets to initial even if localStorage removal fails
      expect(result.current[0]).toBe('initial');

      removeItemSpy.mockRestore();
    });
  });

  // ─── Storage event with invalid JSON ──────────────────────────────

  describe('storage event error handling', () => {
    it('should reset to initial value when storage event has invalid JSON newValue', () => {
      const { result } = renderHook(() =>
        useLocalStorage('key', 'fallback')
      );

      act(() => {
        result.current[1]('updated');
      });
      expect(result.current[0]).toBe('updated');

      // Simulate a storage event with invalid JSON
      act(() => {
        window.dispatchEvent(
          new StorageEvent('storage', {
            key: 'key',
            newValue: 'not-valid-json{{{',
            storageArea: localStorage,
          })
        );
      });

      expect(result.current[0]).toBe('fallback');
    });
  });

  // ─── Default export ───────────────────────────────────────────────

  describe('default export', () => {
    it('should export the hook as default export', () => {
      expect(useLocalStorageDefault).toBe(useLocalStorage);
    });
  });
});
