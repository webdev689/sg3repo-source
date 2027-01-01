// Deployment order and result bit positions run from the squad's near end, A through E.
export type PostOwner = 'ours' | 'theirs' | null;
export const initialPosts: Readonly<Record<'attacks' | 'defends', readonly PostOwner[]>> = {
  attacks: ['ours', null, null, 'theirs', 'theirs'],
  defends: ['ours', 'ours', null, null, 'theirs'],
};
