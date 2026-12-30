import type { Deliveries } from '../../../shared/crew/deliveries.ts';

export interface Letter {
  readonly id: string;
  readonly kind: 'delivery' | 'conquest';
  readonly sender: string;
  readonly subject: string;
  readonly body: string;
  readonly at: number;
}

export interface MailSaid {
  readonly kind: 'mail';
  readonly slot: number;
  readonly alias: string;
  readonly letters: readonly Letter[];
}

// Only the accounts pay a delivery. Opening, losing or replaying mail can never credit the wallet.
export function deliveryMail(slot: number, { alias, receipts }: Deliveries): MailSaid {
  const letters = receipts.map(({ id, subject, body, at: stamp, credits, alloy, shards }): Letter => {
    const paid = [credits && credits + ' Credits', alloy && alloy + ' Alloy', shards && shards + ' Shards'].filter(
      Boolean,
    );
    return {
      id: ['dev', slot, stamp, id].join('/'),
      kind: 'delivery',
      sender: 'Vestige Studios',
      subject,
      at: stamp,
      body: paid.length ? body + '\n\nDeposited  ·  ' + paid.join('  /  ') : body,
    };
  });
  return { kind: 'mail', slot, alias, letters };
}
