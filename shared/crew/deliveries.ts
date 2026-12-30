// Delivery receipts go only to the commander's account. They are records of deposits,
// never instructions from the page to change a wallet.
import { validMissionPay } from '../missionPay.ts';

export interface Parcel {
  readonly id: string;
  readonly subject: string;
  readonly body: string;
  readonly credits: number;
  readonly shards: number;
  readonly alloy: number;
}
export interface Receipt extends Parcel {
  readonly at: number;
}
export interface Deliveries {
  readonly alias: string;
  readonly receipts: readonly Receipt[];
}

// Never discard an ID and accidentally reopen a paid delivery. Refuse new mail if full.
export const DELIVERY_LIMIT = 128;
const line = (value: unknown, limit: number) =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= limit;

export function isParcel(value: unknown): value is Parcel {
  if (!value || typeof value !== 'object') return false;
  const { id, subject, body, credits, shards, alloy } = value as Partial<Parcel>;
  return (
    typeof id === 'string' &&
    /^[a-zA-Z0-9._-]{1,64}$/.test(id) &&
    line(subject, 96) &&
    line(body, 640) &&
    validMissionPay('credits', credits) &&
    validMissionPay('shards', shards) &&
    validMissionPay('alloy', alloy)
  );
}
export function isDeliveries(value: unknown): value is Deliveries {
  if (!value || typeof value !== 'object') return false;
  const { alias, receipts } = value as Partial<Deliveries>;
  return (
    line(alias, 128) &&
    Array.isArray(receipts) &&
    receipts.length <= DELIVERY_LIMIT &&
    receipts.every(
      (receipt: Receipt) =>
        isParcel(receipt) && Number.isSafeInteger(receipt.at) && receipt.at > 0 && receipt.at <= 8.64e15,
    ) &&
    new Set(receipts.map((receipt: Receipt) => receipt.id)).size === receipts.length
  );
}
