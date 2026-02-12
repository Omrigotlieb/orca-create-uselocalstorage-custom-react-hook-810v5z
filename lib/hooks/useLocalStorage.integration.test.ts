import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useLocalStorage } from './useLocalStorage';

describe('useLocalStorage — integration tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
  });

  // ─── Cross-tab synchronization via storage events ────────────────────

  describe('cross-tab synchronization', () => {
    it('should update state when a storage event is received for the same key', () => {
      const { result } = renderHook(() =>
        useLocalStorage('lang', 'en')
      );

      expect(result.current[0]).toBe('en');

      // Simulate another tab updating localStorage
      act(() => {
        localStorage.setItem('lang', '"fr"');
        window.dispatchEvent(
          new StorageEvent('storage', {
            key: 'lang',
            newValue: '"fr"',
            storageArea: localStorage,
          })
        );
      });

      expect(result.current[0]).toBe('fr');
    });

    it('should not update state when a storage event is for a different key', () => {
      const { result } = renderHook(() =>
        useLocalStorage('lang', 'en')
      );

      act(() => {
        localStorage.setItem('theme', '"dark"');
        window.dispatchEvent(
          new StorageEvent('storage', {
            key: 'theme',
            newValue: '"dark"',
            storageArea: localStorage,
          })
        );
      });

      expect(result.current[0]).toBe('en');
    });

    it('should reset to initial value when storage event has null newValue (key removed externally)', () => {
      const { result } = renderHook(() =>
        useLocalStorage('session', 'active')
      );

      act(() => {
        result.current[1]('updated');
      });
      expect(result.current[0]).toBe('updated');

      // Simulate key removal from another tab
      act(() => {
        localStorage.removeItem('session');
        window.dispatchEvent(
          new StorageEvent('storage', {
            key: 'session',
            newValue: null,
            storageArea: localStorage,
          })
        );
      });

      expect(result.current[0]).toBe('active');
    });
  });

  // ─── Multiple hooks sharing the same key ─────────────────────────────

  describe('multiple hooks sharing a key', () => {
    it('should sync state across two hooks using the same key via storage events', () => {
      const { result: hookA } = renderHook(() =>
        useLocalStorage('shared', 'initial')
      );
      const { result: hookB } = renderHook(() =>
        useLocalStorage('shared', 'initial')
      );

      // Hook A sets a value — dispatches storage event
      act(() => {
        hookA.current[1]('fromA');
      });

      // Hook A should have the new value directly
      expect(hookA.current[0]).toBe('fromA');

      // Hook B picks up the change via the dispatched storage event
      // (The hook should listen for storage events and update)
      act(() => {
        window.dispatchEvent(
          new StorageEvent('storage', {
            key: 'shared',
            newValue: '"fromA"',
            storageArea: localStorage,
          })
        );
      });

      expect(hookB.current[0]).toBe('fromA');
    });
  });

  // ─── Full lifecycle: set → remove → re-set ──────────────────────────

  describe('full value lifecycle', () => {
    it('should support the complete lifecycle: init → update → remove → re-set', () => {
      const { result } = renderHook(() =>
        useLocalStorage('lifecycle', 'v1')
      );

      // 1. Initial value persisted
      expect(result.current[0]).toBe('v1');
      expect(localStorage.getItem('lifecycle')).toBe('"v1"');

      // 2. Update value
      act(() => {
        result.current[1]('v2');
      });
      expect(result.current[0]).toBe('v2');
      expect(localStorage.getItem('lifecycle')).toBe('"v2"');

      // 3. Remove value — resets to initial
      act(() => {
        result.current[2]();
      });
      expect(result.current[0]).toBe('v1');
      expect(localStorage.getItem('lifecycle')).toBeNull();

      // 4. Re-set value after removal
      act(() => {
        result.current[1]('v3');
      });
      expect(result.current[0]).toBe('v3');
      expect(localStorage.getItem('lifecycle')).toBe('"v3"');
    });
  });

  // ─── Unmount / cleanup ───────────────────────────────────────────────

  describe('cleanup on unmount', () => {
    it('should remove storage event listener on unmount', () => {
      const removeListenerSpy = vi.spyOn(window, 'removeEventListener');

      const { unmount } = renderHook(() =>
        useLocalStorage('cleanup', 'val')
      );

      unmount();

      const storageRemoval = removeListenerSpy.mock.calls.find(
        (call) => call[0] === 'storage'
      );
      expect(storageRemoval).toBeDefined();

      removeListenerSpy.mockRestore();
    });
  });

  // ─── Key change (re-render with different key) ───────────────────────

  describe('dynamic key changes', () => {
    it('should read new key value when key prop changes', () => {
      localStorage.setItem('keyA', '"valueA"');
      localStorage.setItem('keyB', '"valueB"');

      const { result, rerender } = renderHook(
        ({ key }) => useLocalStorage(key, 'default'),
        { initialProps: { key: 'keyA' } }
      );

      expect(result.current[0]).toBe('valueA');

      rerender({ key: 'keyB' });

      expect(result.current[0]).toBe('valueB');
    });

    it('should persist initial value when switching to a key with no stored value', () => {
      localStorage.setItem('keyA', '"valueA"');

      const { result, rerender } = renderHook(
        ({ key }) => useLocalStorage(key, 'default'),
        { initialProps: { key: 'keyA' } }
      );

      expect(result.current[0]).toBe('valueA');

      rerender({ key: 'keyC' });

      expect(result.current[0]).toBe('default');
      expect(localStorage.getItem('keyC')).toBe('"default"');
    });

    it('should not throw when setItem fails during key change', () => {
      const { result, rerender } = renderHook(
        ({ key }) => useLocalStorage(key, 'default'),
        { initialProps: { key: 'keyA' } }
      );

      // Mock setItem to throw on key change
      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('QuotaExceededError');
      });

      expect(() => {
        rerender({ key: 'keyNew' });
      }).not.toThrow();

      // State still returns default value even if persistence fails
      expect(result.current[0]).toBe('default');

      setItemSpy.mockRestore();
    });
  });
});
