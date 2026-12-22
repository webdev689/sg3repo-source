---
type: pick
status: ported
area: architecture
from:
  - server/accounts/discord.ts
  - server/accounts/accounts.ts
  - client/src/game/accountTab.ts
  - client/src/network/accounts.ts
  - desktop/src/fences.ts
commit: 2340a9c554595db03ebe50bafe4c38b51cdfcaba
---
# Discord Sign-In and the Account's Own Acts

No Shores' sign-in with Discord, linking it to an account, and signing out everywhere
([[Discord Signs Players In, and Factions Are Roles There]]). How it works here: [[Accounts]].

## What comes over

- Discord's sign-in with only the `identify` scope, going back to the very page that asked.
- A state and a one-time code, each kept only as its SHA-256, spent once and ten minutes long.
- Linking, which never moves a player to another account; signing out everywhere; the sweep that spares a linked guest.
- The desktop app's window going to Discord and back.

## What is better

- **The page keeps a nonce the address never shows**, and the code is worth nothing without it. No Shores set a cookie
  on the accounts' own origin, which a browser that blocks other sites' cookies drops.
- **Linking and deleting ask for the password.** A browser left open cannot take the account.
- **An account made by Discord** takes its callsign with no password.
- **A password can be set, changed, and set anew after a sign-in with Discord**, which No Shores had no way to do, and
  an account can be deleted by its player.

## What stays behind

- No Shores' account panel with its friends, blocks and mutes: they are a pick of their own.
