import { useState, useEffect, useCallback, useRef } from 'react';

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

function readStorage<T>(key: string, initialValue: T): T {
  if (!isBrowser()) {
    return initialValue;
  }

  try {
    const item = localStorage.getItem(key);
    if (item === null) {
      return initialValue;
    }
    return JSON.parse(item) as T;
  } catch {
    return initialValue;
  }
}

export function useLocalStorage<T>(key: string, initialValue: T): [T, (val: T) => void, () => void] {
  const initialValueRef = useRef(initialValue);

  const [storedValue, setStoredValue] = useState<T>(() => {
    const value = readStorage(key, initialValue);
    // Persist initial value to localStorage on first render
    if (isBrowser()) {
      try {
        const existing = localStorage.getItem(key);
        if (existing === null) {
          localStorage.setItem(key, JSON.stringify(value));
        }
      } catch {
        // Ignore write errors (quota exceeded, security, etc.)
      }
    }
    return value;
  });

  // Handle key changes: re-read from localStorage when key changes
  useEffect(() => {
    const value = readStorage(key, initialValueRef.current);
    setStoredValue(value);
    if (isBrowser()) {
      try {
        const existing = localStorage.getItem(key);
        if (existing === null) {
          localStorage.setItem(key, JSON.stringify(value));
        }
      } catch {
        // Ignore
      }
    }
  }, [key]);

  const setValue = useCallback(
    (val: T) => {
      setStoredValue(val);
      if (isBrowser()) {
        try {
          const serialized = JSON.stringify(val);
          localStorage.setItem(key, serialized);
          window.dispatchEvent(
            new StorageEvent('storage', {
              key,
              newValue: serialized,
              storageArea: localStorage,
            })
          );
        } catch {
          // Ignore write errors
        }
      }
    },
    [key]
  );

  const removeValue = useCallback(() => {
    setStoredValue(initialValueRef.current);
    if (isBrowser()) {
      try {
        localStorage.removeItem(key);
        window.dispatchEvent(
          new StorageEvent('storage', {
            key,
            newValue: null,
            storageArea: localStorage,
          })
        );
      } catch {
        // Ignore errors
      }
    }
  }, [key]);

  // Listen for storage events from other tabs
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== key) {
        return;
      }
      if (event.newValue === null) {
        setStoredValue(initialValueRef.current);
      } else {
        try {
          setStoredValue(JSON.parse(event.newValue) as T);
        } catch {
          setStoredValue(initialValueRef.current);
        }
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, [key]);

  return [storedValue, setValue, removeValue];
}

export default useLocalStorage;
