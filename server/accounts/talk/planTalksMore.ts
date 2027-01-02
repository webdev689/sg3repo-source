// More of the same talks as in `planTalks.ts`: the ones that change their mind, count, and ask for it all back.
export const MORE_TALKS = `
@ three orders in a row 50
- me, then Vik, then you
= who: you, Vik, me
> last|behind Vik|third|back
- swap me and Vik
= who: Vik, you, me
> Vik|last|third|back
! ^I go first
- actually you go in the middle
= who: Vik, me, you
> middle|second|between|behind Vik
- order?
> Vik[^]*(?:me|I)\\b[^]*[Yy]ou

@ what goes where 50
- medpatches are with me, ammo box is with you
= me: ammo box | you: medpatches
> [Aa]mmo
! I (?:have|carry|bring) the [Mm]ed
- whos got the medpatches
> \\b[Yy]ou\\b
! \\bI (?:do|have)
- then i take the ammo too and you just shoot
= me: shoot | you: medpatches & ammo
> shoot
! I (?:have|carry|bring) the ammo

@ after the mission 50
- we clear the trucks, then grab the log, then run. ok?
= what: clear the trucks, grab the log, run
> trucks|log|run|[Yy]es|[Gg]ood
- what did we say comes before the log?
> trucks
! run
- and what after
> run
! trucks

@ hold or leave, careful 15
- gates gone. do we stay and fight for the core or bail
> \\b(?:[Cc]ore|[Ss]tay|[Ff]ight|[Bb]ail|[Oo]ut|[Ll]eave)
- you sure
> [Yy]es|[Ss]ure|still|would
- ok then thats what we do

@ meeting time 50
- we said 9 right
> [A-Z]
- lets say saturday at 9 then
= when: saturday & 9
> 9|nine|[Ss]aturday
- hmm sunday works better
= when: sunday & 9
> [Ss]unday
! [Ss]aturday
- same time?
> 9|nine|[Yy]es|[Ss]ame

@ jobs for three 50
- Bea stays with the survivor, i go in front, you watch our backs
= Bea: stays? with the survivor | me: watch our backs
> back
! I (?:will )?(?:go in front|stay with)
- if the survivor goes down Bea carries them
= if: survivor goes down > Bea
> Bea|carr
- what happens if the survivor goes down?
> Bea
- whats Bea doing
> survivor
- and who is at the back
> \\b(?:me|I)\\b
! ^Bea|^You

@ opposite of what we had 50
- you open the gates, i shut them
= me: open the gates | you: shut them
> open
! I (?:will )?shut
- no no reverse
= me: shut | you: open
> shut|close
! I (?:will )?open
- sure about that?
> [Yy]es|[Ss]ure|shut|fine

@ maximum time 50
- we look in the cellar, 3 minutes tops, then we leave
= rule: 3 min | what: cellar
> 3|three
- how long do we have in there
> 3|three
- ok you in first
= who: me, you
> first|ahead|behind me|in front
! after you|you first

@ you decide the split 50
- 5 kits. how would you split them between my gate your gate and the core
= share: of 5
> \\b(?:core|[Oo]ne|[Tt]wo|1|2)\\b
- lets do 1 1 and 3
> 3|three
- so the core has
> 3|three

@ good plan? 15
- i was gonna put the rookie in first so he learns something. good or bad
> [Bb]ad|no|second|behind|back|beside
! ^[Gg]ood
- ok where then
> behind|beside|back|second|middle|next to
- and if he panics
> [A-Z]
! ^I am not sure

@ somebody gone 50
- Sam takes left, you take right, im center
= Sam: left | me: right | you: center
> right
! I (?:take|have|am) (?:the )?(?:left|center)
- sams net died. can you do both sides
= me: both sides
> both|left
- so what does everyone have
> both|left[^]*right|right[^]*left
! Sam takes

@ change mind on choice 50
- expedition or defense first
= choice: expedition & defense
> [Ee]xpedition|[Dd]efense
- lets do defense. no wait, expedition
= pick: expedition
> [Ee]xpedition
! [Dd]efense (?:it is|then|first)
- and then defense after if we still got time
= what: expedition, defense
> [Dd]efense
- so remind me whats first
> [Ee]xpedition
! ^[Dd]efense

@ wait for the signal 50
- dont shoot until i say
= rule: shoot until you say
> until you say|hold|quiet|your word|not (?:a|one) (?:round|shot)|say so
- and keep your guy off the road
= me: off the road
> road
- so when do you shoot
> you say|your word|say so

@ where do i go 50
- we got the ring in 60 seconds. where do you want me
> ring|[A-Z]
- and you?
> ring|\\bI\\b|[Oo]ther
- where did you say i should stand?
> [A-Z]
! I never

@ not the same as before 50
- i snipe you rush
= me: rush | you: snipe
> rush|close|in
! I (?:will )?snipe
- ok but dont rush until the big guy is dead
= rule: rush until the big guy is dead
> until|big|wait|dead
- what are you waiting for lol
> big|dead

@ two conditions 50
- if its raining we take the tunnel, if not the bridge
= if: raining > & tunnel & not raining > the bridge
> tunnel|bridge
- its raining
> tunnel
! bridge
- ok so where are we going
> tunnel
! bridge

@ polite and older 20
- Would you rather guard the prisoner or search the rooms? I can do either.
= choice: guard & search
> [Gg]uard|[Ss]earch
- Very well. I shall do the other.
> [A-Z]
- And remind me, which of us is searching?
> \\b(?:[Yy]ou|[Mm]e|I)\\b

@ english second language 50
- i am go left and you go right side, is good?
= you: left | me: right
> right
! I (?:will )?(?:go|take|have) (?:the )?left
- no sorry i mean i go right
= you: right | me: left
> left
! I (?:will )?(?:go|take|have) (?:the )?right
- what i must do?
> right
! you (?:go|take) (?:the )?left
`;
