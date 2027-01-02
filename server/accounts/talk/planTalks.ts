// Small talks in which a player and a commander settle what to do, for the tests: each line ("-"), what the two have
// agreed after it ("=", a part for each thing agreed, every "&" in it must stand there), what the answer must have
// (">") and what would be wrong in it ("!"). A talk begins with "@", its name and how steady the commander is.
export const TALKS = `
@ roles, swapped, said back 50
- i kick the door in, you hang back with the long gun and watch the street
= me: hang back & watch the street | you: kick the door in
> back|watch|street
! \\bI (?:will )?kick
- hm no swap that round, my aim is garbage today
= me: kick the door in | you: hang back & watch the street
> kick|door
! \\bI (?:will )?(?:hang|watch)
- and whats my job then
> back|street|long gun|watch
! you kick|you (?:will )?take the door
- and yours?
> kick|door
! \\bI (?:hang|watch)

@ gates and the breaker 50
- ok its you on the top gate and me on the bottom one
= me: top gate | you: bottom
> top
! I (?:have|take|hold) the bottom
- you also do the breaker if it trips
= me: top gate & breaker
> breaker
- who has the bottom gate again?
> \\b[Yy]ou\\b
! \\b(?:me|I)\\b (?:do|have)
- ok say it all back to me
> top[^]*bottom|bottom[^]*top
! you (?:have|take|hold|are on) the top

@ four in a row 50
- Order of entry. Rosa first, then you, then me, Danny last.
= who: Rosa, me, you, Danny
> second|behind Rosa|after Rosa|ahead of you|before you
! \\blast\\b.*\\bme\\b|I go first
- Who is in front of me?
> \\b(?:I am|I'm|me|I do|I go)\\b
! Rosa is|Danny
- Right. Rosa twisted her ankle, she moves to the back, the rest of us close up.
= who: me, you, Danny, Rosa
> first|front|lead
! Rosa (?:goes )?first
- Who goes in first now?
> \\b(?:me|I)\\b
! ^Rosa|^Danny
- Run the whole line past me once more.
> me[^]*you[^]*Danny[^]*Rosa|I [^]*you[^]*Danny[^]*Rosa

@ nests by size 50
- lets do the two nests by the river. little one first then the fat one
= what: little one, fat one
> little
- wait which are we starting with
> little
! fat one first
- nah other way round, big ugly one first while we have grenades
= what: big ugly one, little one
> big|ugly|fat
- so whats second
> little
! ^(?:the )?(?:big|fat)

@ kits out of six 50
- there are 6 kits. i use 2, you use 1, rest for the core
= share: of 6 & you 2 & me 1 & core 3
> 3|three
- what does that leave for the core again
> 3|three
! \\b(?:2|4|5|two|four|five)\\b.*core
- make it 2 for you
= share: me 2 & core 2
> 2|two
- so how many does the core get now
> 2|two
! 3|three

@ choose and keep to it, careful 20
- should we run it on hard or stay on normal tonight
= choice: hard & normal
> [Nn]ormal
! [Hh]ard (?:it is|tonight)
- why
> reviv|ride|wait|pool|crowd|fewer|shorter|guards
- so which one again, normal or hard
> [Nn]ormal
- ok lets do normal
= pick: normal
> [Nn]ormal|good|right|fine
- and what did you want before i said that
> [Nn]ormal

@ choose and keep to it, bold 85
- should we run it on hard or stay on normal tonight
> [Hh]ard
! [Nn]ormal (?:it is|tonight)
- whys that
> pay|find|better|guns|credits|more
- nah normal
= pick: normal
> [Nn]ormal
- what would you have picked
> [Hh]ard

@ if jumped 50
- you carry the cell, i walk ahead and clear
= me: carry the cell | you: walk ahead & clear
> carry|cell
! I (?:will )?walk ahead
- if we get jumped drop it and shoot
= if: we get jumped > drop it & shoot
> drop|shoot|down
- ok and what do we do if we get jumped?
> drop|shoot
- who has the cell
> \\b(?:I|me|mine)\\b
! you (?:carry|have)

@ tomorrow moved 50
- not tonight, im dead. tomorrow at 7 in the evening?
= when: tomorrow & 7
> 7|seven
- we start with the mine, i still owe that place
= what: mine
> mine
- ah crap its parents evening. make it 8.15
= when: tomorrow & 8:15
> 8:15|quarter past eight
! \\b7\\b|seven
- whats the plan for tomorrow
> 8:15[^]*mine|mine[^]*8:15
! \\b7\\b

@ who drives 50
- i got a panther coming. who drives, me or you?
> [Yy]ou|wheel|gun
! I drive|I will drive
- fine im driving then
= you: drive
> gun|shoot|drive|wheel
! I drive|I will drive
- whats my job
> [Dd]riv|wheel
! you (?:shoot|have the gun)

@ bringing 50
- im bringing the flamethrower and field supplies. what are you taking
= you: bring & flamethrower & field supplies
> [A-Z]
! flamethrower for me|I (?:have|bring|take) the flamethrower
- bring the artillery strike and a repair tool instead
= me: artillery strike & repair tool
> [Aa]rtillery|[Rr]epair
- list what ive got and what youve got
> [Ff]lamethrower[^]*(?:[Aa]rtillery|[Rr]epair)|(?:[Aa]rtillery|[Rr]epair)[^]*[Ff]lamethrower
! I (?:have|bring) the flamethrower

@ no kits on the outer gate 50
- new rule, no kits on the front gate
= rule: no kits on the front gate
> kit
- unless its the last wave, then use them all
= if: last wave
> last wave|then
- front gate is going, wave 4. what do we do
> no kit|let it|keep the kits|shoot|kits stay
! use (?:a|the|them) ?(?:kits|all)?$

@ friend at the back 50
- my mate Ines is coming along, first time. i want her in the middle
= Ines: middle
> Ines|middle|her|new
- hm no put her at the back with you
= Ines: at the back & me
> back|with me|eye on|Ines
- where did i put her again?
> back|with me
! middle

@ scrapped 50
- you distract it and i shoot the legs
= me: distract it | you: shoot the legs
> distract|look at me|eyes on me|attention
! I (?:will )?shoot
- scrap that
= me: none | you: none
> [Gg]one|[Ss]crap|[Cc]lean|[Ff]orgotten|[Nn]ew|start
- we both shoot, simple
= me: shoot | you: shoot
> shoot|[Ss]imple|both
- so whos distracting it
> [Nn]obody|[Nn]o one|neither|both

@ sides of the ring 50
- at the ring i take the left side and you take the right
= me: right | you: left
> right
! I (?:take|have|hold|cover) the left|left is mine
- actually other way, you left me right
= me: left | you: right
> left
! I (?:take|have|hold|cover) the right|right is mine
- which side am i on lol
> right
! (?:are|have|take|on) (?:on )?the left

@ points on a gun 50
- 12 points to spend on this thing. thinking 5 damage 4 range
= share: of 12 & damage 5 & range 4
> 3|three
- hm 6 damage 4 range then
= share: damage 6 & range 4
> 2|two
- whats left over
> 2|two
! 3|three|nothing

@ second in line steps up 50
- you lead, then Tomas, then Lena, i bring up the rear
= who: me, Tomas, Lena, you
> lead|first|front
! I (?:go|am|come) last
- whos behind you
> Tomas
! Lena|\\byou are\\b
- and behind him?
> Lena
- Lena isnt coming anymore
= who: me, Tomas, you
> Tomas|three|without
- so whos last
> \\b[Yy]ou\\b
! Lena

@ out or deeper, low on ammo 85
- im down to half a mag and we got what we came for. go deeper or get out
= choice: deeper & get out
> [Oo]ut
! [Dd]eeper\\.
- but there was a chest
> out|pack|chest|worth|door|look
- ok out. you first, ill cover the stairs
= who: me, you | you: cover the stairs
> first|stairs|behind me|go
! I (?:will )?cover the stairs

@ late 85
- its past midnight and i start at 6. one more or sleep?
> [Ss]leep|[Bb]ed|night|[Ss]top
! [Oo]ne more\\. 
- ok but tomorrow we do brutal
= when: tomorrow | pick: brutal
> [Bb]rutal|tomorrow

@ just one job 50
- can you keep the small ones off me while i do the shoulders
= me: keep the small ones off you | you: do the shoulders
> small|off you
! off me\\b
- you sure you can do that
> [Yy]es|can|sure
- and if i go down
> get you|pick you|up|three seconds|revive
- whats my job again
> shoulders
! small ones

@ relay then roll 50
- plan is relay first, then the crew roll, then straight back out
= what: relay, crew roll, back out
> relay
- whats after the relay
> roll
! back out first
- and after that
> out
- skip the roll actually, no time
= what: relay, back out
> relay|out|skip|without
- so after the relay?
> out
! roll

@ we both decide on a person 20
- last seat. Mika has been with me for ages, or Lou who is brand new
= choice: Mika & Lou
> Mika
! Lou (?:then|goes|it is)
- how come
> [A-Z]
! ^Lou
- no im taking Lou
= pick: Lou
> Lou|her|him|them|new
- if its brutal though i want Mika
= if: brutal > Mika
> Mika|[Bb]rutal
- turns out its brutal. so whos coming
> Mika
! ^Lou

@ ready 50
- you take the roof, ill take the front door, we go on my mark
= me: roof | you: front door
> roof|mark
! I (?:will )?take the front
- ready?
> [Rr]eady|[Ss]et|roof|[Yy]es|mark
- k go. where are you
> roof

@ keep the rest 50
- i do the nest, you do the machine, Kai guards the road
= me: machine | you: nest | Kai: guards? the road
> machine
! I (?:will )?do the nest
- change of plan, Kai does the machine and you guard the road. rest stays
= me: guard the road | Kai: machine | you: nest
> road|guard
! I (?:will )?do the machine
- so what am i doing
> nest
! road|machine\\.
- and kai
> machine

@ numbers each 50
- we got 8 grenades between us. 4 each?
= share: of 8 & you 4 & me 4
> 4|four
- take one of mine, you throw better
= share: you 3 & me 5
> 5|five|3|three
- how many have i got then
> 3|three
! 5|five

@ let me choose, careful 20
- two ways in, through the drain or straight up the main road. you pick
= choice: drain & main road
> [Dd]rain
! [Mm]ain road it
- why not the road
> [A-Z]
! ^[Mm]ain road\\.$
- fine, drain. im first
= pick: drain | who: you, me
> behind|second|after you|back
! I (?:go|am) first

@ let me choose, bold 90
- two ways in, through the drain or straight up the main road. you pick
> road
! [Dd]rain it
- lol of course. road it is, you first
= pick: road | who: me, you
> first|lead|front|ahead
! you (?:go|lead|first)
`;
