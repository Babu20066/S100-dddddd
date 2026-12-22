/**
 * Indian Rupee & Financial Currency Formatting Helper
 * High-performance reusable Intl.NumberFormat instances with lightweight memoization cache
 * to eliminate expensive repeated ICU/Intl string formatting calls during data table renders.
 */

const inrFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

const inrDecimalFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

// Fast bounded cache for integer financial amounts (0 to 100,000s)
const rawCache = new Map<number, string>();
const inrCache = new Map<number, string>();
const MAX_CACHE_SIZE = 500;

export const formatRawINR = (amount: number | string | null | undefined): string => {
  if (amount === null || amount === undefined) return '0';
  const num = typeof amount === 'number' ? amount : Number(amount);
  if (isNaN(num)) return '0';

  const rounded = Math.round(num);
  const cached = rawCache.get(rounded);
  if (cached !== undefined) return cached;

  const result = inrFormatter.format(rounded);
  if (rawCache.size >= MAX_CACHE_SIZE) {
    const firstKey = rawCache.keys().next().value;
    if (firstKey !== undefined) rawCache.delete(firstKey);
  }
  rawCache.set(rounded, result);
  return result;
};

export const formatINR = (amount: number | string | null | undefined): string => {
  if (amount === null || amount === undefined) return '₹0';
  const num = typeof amount === 'number' ? amount : Number(amount);
  if (isNaN(num)) return '₹0';

  const rounded = Math.round(num);
  const cached = inrCache.get(rounded);
  if (cached !== undefined) return cached;

  const result = `₹${formatRawINR(rounded)}`;
  if (inrCache.size >= MAX_CACHE_SIZE) {
    const firstKey = inrCache.keys().next().value;
    if (firstKey !== undefined) inrCache.delete(firstKey);
  }
  inrCache.set(rounded, result);
  return result;
};

export const formatINRWithDecimals = (amount: number | string | null | undefined): string => {
  if (amount === null || amount === undefined) return '₹0.00';
  const num = typeof amount === 'number' ? amount : Number(amount);
  if (isNaN(num)) return '₹0.00';

  return `₹${inrDecimalFormatter.format(num)}`;
};

