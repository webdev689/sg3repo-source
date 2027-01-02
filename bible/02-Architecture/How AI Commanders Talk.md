---
type: system
status: live
code:
  - server/accounts/talk
  - tools/talk
---
# How AI Commanders Talk

An AI commander hears a line, works out what it is, and answers out of what was said before, what they lived and what
they know of the game. It is the game's own code on our own server: no language model and no outside service takes part.

## How a line becomes an answer

`talk()` in `server/accounts/talk/talk.ts` is the whole of it. The same talk gives the same answer.

1. **Heard** (`hear.ts` and the files beside it): slips and slang put right, who and what is named, who did what to
   what and when, what is asked, how it sounds, and whether it puts something right.
2. **Taken** (`take.ts`): which of some 2,700 things people say it is. The **reader** (`read.ts`) is a small trained
   sorter that gives each a chance. What the talk is on already counts, and so do several sentences in one line.
3. **Answered**: every part that knows something offers what it would say, and how sure it is that this answers.
4. **Chosen** (`choose.ts`): the surest wins. Among answers about as sure it is the one that is news, suits the
   commander's temper and was not said lately.
5. **Said** (`voice.ts`) in that commander's own manner, which comes from who they are and never changes.

## Who may answer

| Part | What it knows |
|---|---|
| `follow.ts` | the player's yes, no, why and "what do you mean" to the commander's own last line |
| `recall.ts` | what was said before in this talk, in its latest version |
| `plan.ts` | what the two decide together: who does what, in which order, and what each stands by |
| `self.ts` | the commander's own record: crew, dead, flights, friends, rivals, Union |
| `lived.ts` | what their mind has made of it: why they fell back, what they fear, whom they miss ([[The Minds]]) |
| `facts.ts` | the game's own numbers and how the war stands |
| `quiz.ts` | what has one right answer: sums, dates, clocks, spelling, logic |
| `notes.ts` | what the player told them on another day |
| `wonder.ts` | the piece that was left out, which they ask for: "my uncle sold his boat" leaves open why |
| `library.ts` | the replies written for each thing people say |
| `react.ts` | what the line wants, where it is not clear what it is |

- **The library** (`server/accounts/talk/library/`) has a file for each subject. A move says when it is said, what
  whoever says it wants, and eight replies or more. The lines people say for it, which only the trainer reads, are in
  `tools/talk/says/`.
- **A reaction** answers a line that could be several things, since those mostly want the same: comfort, a laugh, luck,
  a straight yes. All that the reader thinks likely is added up by what it wants.
- **Where somebody may come to harm** a move is marked `urgent`: its own replies are said even where it is only one of
  the things the line may be. Real distress is caught before any of this and answered with where to turn.

## In the chat

The chat's route loads what an answer needs, asks `talk()`, and puts beside its offers what acts in the
game or has an answer of its own: an invitation to the squad, a drill to learn, an agreement, news of the Union and of
the war. An answer the chat's filter refuses gives way to the next best.

- "Are you a bot?" is always answered truthfully, however it is put.
- They have no human life and make none up. They command a vessel with a crew, and say plainly what they do not know.
- Nothing a player says in chat changes how they fight, but for a drill the player teaches them on purpose.

## What is kept of a talk

The chat's own lines are the memory within a talk. From one talk to the next a commander keeps only labels out of
lists of plain words (`notes.ts`): a pet and its name, what somebody likes, learns or makes, and what they have coming
up, to ask how it went. Nothing of health, faith, politics, money, work, school, places or other people is in those
lists. Notes are kept in private chat alone, and go with "forget everything about me", with the account, and after 180
days without a word.

## Making it better

1. Write or change lines and replies, and run `node tools/talk/check.ts`: it holds every reply to the laws in
   [[Dialogue]].
2. `node tools/talk/train.ts` teaches the reader the lines, in about five minutes. `--try` keeps some back and says how
   well it reads what it never saw.
3. `node --no-warnings tools/talk/try.ts` talks with a commander in a terminal.
4. Have people who did not write it judge whole talks blind, old against new: does each answer make sense, is it about
   this very line, does it sound alive. Mend the kind of fault, never the one line. Keep a set of talks that nobody
   reads while mending, for the last word.

## Limits

- The reader knows the likeliest thing said at once about a third of the time, and among its first three in half. The
  reactions, and the parts that go by what was heard, carry the rest.
- It knows nothing of the world outside the game but what its library and `quiz.ts` hold, and it says so.
- The words' meanings and the reader's numbers are two files of almost a megabyte each. They are loaded with the first
  line of chat, not with the server.

Links: [[The Minds]], [[Friends and Companies]], [[Dialogue]], [[Accounts]], [[What the Minds Still Need Settled]]
