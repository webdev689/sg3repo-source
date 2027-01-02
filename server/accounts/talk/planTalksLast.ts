// Planning talks written after the others, to see how the part does with what it was not made on. Their form is told in
// `planTalks.ts`.
export const LAST_TALKS = `
@ flank 50
- ill draw them to the barrels and you hit them from the ridge when theyre close
= me: from the ridge | you: barrels
> ridge|hit
! I (?:will )?draw
- wait no lets trade, ridge gives me vertigo lol
= me: barrels | you: ridge
> draw|barrels
! I (?:will )?hit
- so wheres me and wheres you
> ridge[^]*barrels|barrels[^]*ridge

@ four people, kid last 50
- order through the tunnel: Otis, me, you, then the kid at the end
= who: Otis, you, me, the kid
> third|behind you|kid
- if otis gets stuck i take the lead
= if: otis gets stuck > & take the lead
> lead|stuck
- whos after me
> \\bme\\b|\\bI\\b
! otis|kid
- otis is stuck. so now who leads
> you
! otis|^me

@ three jobs 50
- three things to do out there. machine, nests, power cell. what order
> machine|nests?|cell
- i want the cell last cause its so slow
= what: cell
> last|cell
- and the machine first
= what: machine, cell
> machine
- ok so whats first and whats last
> machine|cell

@ money 50
- we have 900 credits between us for gear. id put 400 into armor and 300 into a sight
= share: of 900 & armor 400 & sight 300
> 200
- what do we do with the last 200
> [a-z]
- put it in medpatches
> med|200

@ meet earlier 50
- can you do friday? like 9ish
= when: friday & 9
> friday|9
- actually half an hour earlier would be better
> 8[:.]?30|half past eight
! \\b9\\b
- and remind me which day
> friday

@ not that 50
- you heal, i tank, Mo shoots
= me: heal | you: tank | Mo: shoot
> heal
! I (?:will )?(?:tank|shoot)
- mo cant aim to save his life. swap mo and me
= Mo: tank | you: shoot | me: heal
> heal|shoot|mo
- who tanks
> mo
! ^you|^me
- perfect. and you still heal yes?
> heal|yes

@ choice with reason asked, careful 15
- do we sneak round the back or blast through the front
> back|sneak
! front\\.
- how come
> [a-z]
! ^front
- boring. front
= pick: front
> front|blast
- did you just agree with me?
> [a-z]

@ choice with reason asked, bold 90
- do we sneak round the back or blast through the front
> front|blast
! sneak
- hmm youre sure
> yes|sure|front|still
- ok front it is. ill go left you go right once were in
= me: right | you: left
> right
! I (?:will )?(?:go|take) left

@ long careful planner 50
- I propose this. You hold the relay while I copy the crew roll. Once I have it, we both leave by the door we came in.
= me: relay | you: crew roll
> relay
! I (?:will )?copy
- Should the relay stop, restart it before you call me.
= if: relay stops > & restart
> restart|relay
- What is your part, in your own words?
> relay
! I (?:will )?copy
- And how do we get out?
> door|came

@ silly 50
- ok op name is soggy biscuit. you drive me mad and i drive the meerkat
= you: meerkat
> [a-z]
! I drive
- jk. you cover my left side i cover yours
= me: cover your left side
> left|cover
- what do i cover
> \\b(?:my|mine)\\b

@ plan for two rooms 50
- two rooms left. kitchen then bunks
= what: kitchen, bunks
> kitchen
- bunks first actually its closer
= what: bunks, kitchen
> bunks
- which ones last then
> kitchen
! bunks
- and who goes in first
> \\b(?:me|you|i)\\b

@ only one condition 50
- we leave when the timer hits 30, not a second later
> 30|timer|leave
- what if someones still outside
> [a-z]
! ^no
- fair. so when do we leave
> 30

@ short and lower case 50
- u medic me gunner
= me: medic | you: gunner
> medic
! I(?:'m| am) (?:the )?gunner
- no other way
= me: gunner | you: medic
> gun
! I(?:'m| am) (?:the )?medic
- k what am i
> medic
! gunner

@ commander has to say who 90
- theres one harness. who goes down the shaft, you or me?
> \\bme\\b|\\bI\\b
! ^you
- ok and i hold the rope?
= you: hold the rope
> rope|yes|hold
! I (?:will )?hold the rope
- dont let go comment incoming lol. whats my one job
> rope
! shaft|harness

@ take turns 50
- we take turns on the turret, 2 minutes each. you start
> first|start|turret|2
- who starts
> \\b(?:me|i)\\b
! ^you

@ change of numbers 50
- 4 charges. one on each gate and two on the bridge
= share: of 4 & bridge 2
> 2|two|one
- bridge only needs one i reckon
= share: bridge 1
> 1|one|left|over
- so one spare
> yes|one|1|spare

@ nobody decides 20
- i dont care honestly, mine or convoy. you choose
> mine|convoy
- k go with that
> [a-z]
- whats it gonna be again?
> mine|convoy

@ dad and son 50
- My son Theo will join us in ten minutes. He should stay next to you please.
= Theo: next to me
> theo|me|him
! next to you
- I go ahead and open doors. You two come after.
= you: open doors
> behind|after|doors
! I (?:will )?open
- Where is Theo supposed to be?
> me
! next to you

@ after a bad try 50
- ok take two. same plan but this time you wait for my signal before you throw
= me: wait for your signal
> signal|wait|throw
- what do you wait for
> signal
- and if i forget to give it
> [a-z]

@ final check 50
- lemme get this straight. you left, me right, Nora in the middle, nobody shoots first
= me: left | you: right | Nora: middle
> left
! I (?:take|have|go|am on) (?:the )?right
- is nora in the middle?
> yes|middle
! no\\b
- are you on the right?
> left|no
! ^yes

@ generator room 50
- two switches. you flip the red one, ill get the blue
= me: red | you: blue
> red
! I (?:will )?(?:get|flip) the blue
- other way round, im closer to red
= me: blue | you: red
> blue
! I (?:will )?(?:get|flip) the red
- which one am i on
> red
! blue

@ drive and shoot 50
- okay Commander, suggestion. I'll drive the Panther up to the wreck, you stay on foot and cover the left side.
= you: drive | me: cover the left side
> cover|left
! I (?:will )?drive
- And when we get there, Lena goes in first.
= who: Lena
> Lena
- who goes in first again?
> lena
! ^me|^you

@ easy or normal, careful 15
- easy or normal tonight? my kid is playing with us
> easy
! ^normal
- she says normal
= pick: normal
> normal
- fine but she stays behind you the whole time
> behind
- where is she supposed to be?
> behind|me

@ rush b 90
- do we wait for the next wave or push now
> push
! ^wait
- why
> [a-z]
! wait for
- k pushing. you left me right
= me: left | you: right
> left
! I (?:take|go|have) right

@ six mags 50
- I've got 6 mags left and you have none. Take 2.
> 2|two|thank|4
- so how many do i keep
> 4|four

@ start time 50
- lets do the big hunt on saturday at 6
= when: saturday & 6
> saturday|6
- my girlfriend says 7 is better
= when: 7
> 7
! at 6
- what day was it again
> saturday

@ three in a tunnel 50
- Marco leads, then you, then me
= who: Marco, me, you
> second|behind Marco
- marco cant make it
= who: me, you
> first
- so whos behind you now
> \\byou\\b
! marco

@ if the relay breaks 50
- if the relay breaks you fix it and i keep them off you
> relay|fix
! I (?:will )?keep them off
- and if you get hit while fixing?
> [a-z]
- relay just broke
> fix
! you fix

@ no grenades inside 50
- house rule: no grenades indoors. last time you nearly killed me
= rule: no grenades
> grenade
- what was the house rule
> grenade
- and if theres twenty of them in the room?
> [a-z]

@ order of jobs, polite 50
- I would suggest we deal with the camp first, then the relay, and leave the tower for last.
= what: camp, relay, tower
> camp
- After the relay, what is left?
> tower
! camp
- On second thought, let us skip the tower.
= what: camp, relay
> [a-z]
- So what do we end with?
> relay
! tower

@ you choose who 50
- should i take the sniper or should you
> [a-z]
- ok you take it then
= me: take the sniper
> sniper
! you (?:take|have) the sniper
- and what do i do
> [a-z]
! you (?:take|have) the sniper

@ whole plan back 50
- plan is: meet at 9, easy mission first, then the mine. you pack patches, i pack grenades
= when: 9 | me: patches | you: grenades
> patches
! I pack grenades
- say it back pls
> 9[^]*|patches
! I pack grenades
- whos got the patches
> \\bme\\b|\\bI\\b
! ^you
- and whats after the easy one
> mine

@ trucks 50
- big green truck or the small one? which should we search first
> truck|one|green|small
- whatever you said. let me open it, you stand guard
= you: open | me: guard
> guard
! I open
- what do i do when its open
> [a-z]
- hang on. you open, im better with a gun
= me: open
> open
! I stand guard

@ last thing 50
- todays plan, three missions. easy, then normal, then hard
= what: easy, normal, hard
> easy
- what comes after normal
> hard
! easy
- forget hard, im tired
= what: easy, normal
> [a-z]
- so how many missions is that
> 2|two

@ naming jobs for three 50
- Ok team. Iris is on medpatches, I am on the big gun, you are on lookout.
= Iris: medpatches | you: big gun | me: lookout
> lookout
! I(?:'m| am) on the big gun
- who do I shout for when I'm hurt?
> Iris
- and who watches?
> \\bme\\b|\\bI\\b
! ^Iris|^you

@ cautious asks 15
- should we go in now or wait for my brother
> wait
! ^go
- hes always late tho
- ok 5 more minutes then we go
> 5|five|minutes|go
- its been 5 minutes
> go|time|now

@ three steps, wrong order 50
- first we grab the cell, then we clear the yard, then the gate
= what: cell, yard, gate
> cell
- no thats wrong, clear the yard before the cell
= what: yard, cell
> yard
- say the order
> yard[^]*cell

@ left right 50
- im right youre left
= me: left | you: right
> left
! I(?:'m| am| take| have| go) (?:on the )?right
- wait which left. yours or mine
> [a-z]
- if something comes down the middle we both shoot it
= if: middle > & shoot
> middle|shoot
- what about the middle then
> shoot|both

@ what will you do 50
- i throw the grenade and then what will you do?
> [a-z]
- no you wait til it goes off then you run in
= me: run in
> run|wait
- so when do you run in
> off|goes|grenade

@ revive math 50
- 3 revives for the whole squad. i used one already
> 2|two
- how many left
> 2|two
! 3
- one for you one for me then
= share: you 1 & me 1
> one|1

@ go back 50
- lets split, i take the cellar and you take upstairs
= you: cellar | me: upstairs
> upstairs|split|alone
! I (?:will )?take the cellar
- actually no lets stay together. cellar first
= what: cellar
> together|cellar
- where do we start?
> cellar
! upstairs

@ goodbye to the plan 50
- you drive, i shoot, kai sits in the back
> gun|drive|wheel
- nvm kai is asleep. just us
> [a-z]
- who sits in the back now
`;
