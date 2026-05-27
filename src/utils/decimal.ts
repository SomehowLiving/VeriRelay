/**
 * Decimal helpers for token amounts.
 *
 * Monetary values should cross module boundaries as decimal strings, but all
 * arithmetic/comparison should happen in integer base units.
 */

export function parseDecimalUnits(value: string, decimals: number): bigint {
  const trimmed = value.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error(`Invalid decimal amount: ${value}`);
  }

  const [whole, fraction = ''] = trimmed.split('.');
  if (fraction.length > decimals) {
    throw new Error(`Too many decimal places for ${decimals}-decimal amount: ${value}`);
  }

  return BigInt(whole) * 10n ** BigInt(decimals)
    + BigInt((fraction + '0'.repeat(decimals)).slice(0, decimals));
}

export function formatDecimalUnits(units: bigint, decimals: number): string {
  const factor = 10n ** BigInt(decimals);
  const whole = units / factor;
  const fraction = units % factor;
  return `${whole}.${fraction.toString().padStart(decimals, '0')}`;
}

export function ceilDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new Error('denominator must be positive');
  return (numerator + denominator - 1n) / denominator;
}

/**
 * Convert a percentage string/number to parts-per-million of the whole.
 * Example: 0.3% -> 3000 ppm, 100% -> 1_000_000 ppm.
 */
export function percentToPpm(percent: string | number): bigint {
  const percentUnits = parseDecimalUnits(String(percent), 4);
  return percentUnits;
}

export function multiplyByPercentCeil(amountUnits: bigint, percent: string | number): bigint {
  return ceilDiv(amountUnits * percentToPpm(percent), 1_000_000n);
}

export function multiplyDecimalUnitsCeil(
  leftUnits: bigint,
  rightUnits: bigint,
  decimals: number,
): bigint {
  return ceilDiv(leftUnits * rightUnits, 10n ** BigInt(decimals));
}
