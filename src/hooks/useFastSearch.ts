import { useState, useEffect, useTransition, useCallback, useMemo } from 'react';

export interface UseFastSearchResult {
  inputValue: string;
  debouncedQuery: string;
  immediateQuery: string;
  isSearching: boolean;
  setInputValue: (val: string) => void;
  clearSearch: () => void;
  setDirectValue: (val: string) => void;
}

/**
 * Clean phone numbers to pure digits for fast fuzzy phone matching.
 * e.g. "+91 98260-12345" -> "9826012345"
 */
export function cleanSearchPhone(phoneStr: string | number | null | undefined): string {
  if (!phoneStr) return '';
  const digits = String(phoneStr).replace(/\D/g, '');
  if (digits.length > 10 && (digits.startsWith('91') || digits.startsWith('0'))) {
    return digits.slice(-10);
  }
  return digits;
}

/**
 * Fast search match helper supporting:
 * - Substring match
 * - Phone number normalized digit match
 * - Seat number match (e.g. "12" matches "Seat 12", "A-12", "Cabin B 12")
 */
export function fastSearchMatch(target: string | number | null | undefined, query: string): boolean {
  if (!query) return true;
  if (!target) return false;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  
  const t = String(target).toLowerCase();
  if (t.includes(q)) return true;

  // Check phone digits if query is numeric
  const qDigits = q.replace(/\D/g, '');
  if (qDigits && qDigits.length >= 2) {
    const tDigits = cleanSearchPhone(target);
    if (tDigits.includes(qDigits)) return true;
  }

  return false;
}

/**
 * Matches a query against multiple candidate fields with zero memory overhead.
 */
export function fastMultiMatch(fields: (string | number | null | undefined)[], query: string): boolean {
  if (!query) return true;
  const q = query.trim().toLowerCase();
  if (!q) return true;

  const qDigits = q.replace(/\D/g, '');

  for (let i = 0; i < fields.length; i++) {
    const val = fields[i];
    if (!val) continue;
    const str = String(val).toLowerCase();
    if (str.includes(q)) return true;

    if (qDigits && qDigits.length >= 2) {
      const d = String(val).replace(/\D/g, '');
      if (d.includes(qDigits)) return true;
    }
  }
  return false;
}

/**
 * Custom hook to decouple typing from heavy search computations.
 * Default delay is 30ms (ultra-fast, nearly 1 frame) while using React 19's
 * useTransition to keep 120fps input fluidity with 0ms perceived latency.
 */
export function useFastSearch(initialValue: string = '', delayMs: number = 30): UseFastSearchResult {
  const [inputValue, setInputValue] = useState(initialValue);
  const [debouncedQuery, setDebouncedQuery] = useState(initialValue);
  const [isSearching, setIsSearching] = useState(false);
  const [, startTransition] = useTransition();

  const immediateQuery = useMemo(() => inputValue.trim().toLowerCase(), [inputValue]);

  useEffect(() => {
    const trimmedInput = inputValue.trim().toLowerCase();
    const trimmedDebounced = debouncedQuery.trim().toLowerCase();

    if (trimmedInput === trimmedDebounced) {
      setIsSearching(false);
      return;
    }

    // Instant update for clearing or 1 char
    if (trimmedInput.length <= 1) {
      setDebouncedQuery(inputValue);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const timer = setTimeout(() => {
      startTransition(() => {
        setDebouncedQuery(inputValue);
        setIsSearching(false);
      });
    }, delayMs);

    return () => clearTimeout(timer);
  }, [inputValue, delayMs, debouncedQuery]);

  const clearSearch = useCallback(() => {
    setInputValue('');
    setDebouncedQuery('');
    setIsSearching(false);
  }, []);

  const setDirectValue = useCallback((val: string) => {
    setInputValue(val);
    setDebouncedQuery(val);
    setIsSearching(false);
  }, []);

  return {
    inputValue,
    debouncedQuery,
    immediateQuery,
    isSearching,
    setInputValue,
    clearSearch,
    setDirectValue,
  };
}

