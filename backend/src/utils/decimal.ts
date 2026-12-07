import mongoose from 'mongoose';

const SCALE = 10000;

export function roundQuantity(value: number): number {
  return Math.round((value + Number.EPSILON) * SCALE) / SCALE;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function toDecimal128(value: number): mongoose.Types.Decimal128 {
  return mongoose.Types.Decimal128.fromString(roundQuantity(value).toString());
}

export function fromDecimal(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'object' && value !== null && 'toString' in value) {
    const parsed = parseFloat(value.toString());
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  const parsed = Number(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}
