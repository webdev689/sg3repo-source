// Lines as players type them, each with what has to be heard in it, and how often that is so. After each line, or
// under it where it is long, stand its entities, its questions, how it sounds and whether it puts something right, with
// ";" between them.
// An entity is its kind and its plain form, then whatever else must be true of it: whose it is, what it is called by,
// its number and what that counts. One with "?" before it may be heard or not.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';
import type { Entity } from './types.ts';

const LINES = `
hey just got home, my dog Waffles ate half a sofa cushion | animal:dog+you, animal:waffles, thing:cushion ; ; 0
her names Juniper and shes 3 | person:juniper+she, number:year+3
my sister Renee is visiting on friday | person:sister+you+she, person:renee+she, day:friday
renee is my sister btw | person:renee, person:sister+you
we adopted a cat called Mochi last week | animal:cat, animal:mochi, ?date:week ; ; +
our cat had kittens!! 5 of them | animal:cat+you, animal:kitten+they, ?number:5 ; ; +
theo his name is, he starts in my squad monday | person:theo+he, day:monday
my boss is a nightmare | person:boss+you ; ; -
i got a raise today!! | day:today ; ; +
my nan passed away last night | person:nan+you+she, ?day:night ; ; -
my nans 90 on sunday, whole family is coming | person:nan+she, number:year+90, day:sunday, ?person:family
the exam is at 9.30 tmrw and i havent slept | event:exam, time:9.30+570, day:tomorrow ; ; -
my shift starts at 6am | event:shift+you, time:6am+360+am
quarter past 8 works for me | time:quarter past 8+495
can we say half 7 instead | time:half 7+450 ; yes us ; ; ?
ill be on at ten to five | time:ten to five+290
give me 20 minutes | span:minute+20+minute
be back in an hour | span:hour+1+hour
we leave in 3 weeks for portugal | span:week+3+week, place:portugal
wedding is on june 14th | event:wedding, date:june+14
the 22nd is no good for me | date:22nd+22 ; ; 0
i have 340 credits left | money:credit+340+credit
it cost me 15 bucks | money:dollar+15
the beacon is 200m east | distance:meter+200, ?thing:beacon
i ran 5 km this morning | distance:kilometer+5, ?day:morning
12 seats and 3 tables | number:seat+12+seat, number:table+3+table, ?thing:table
we lost 4 guys on hard | number:guy+4, ?person:guy ; ; -
i have been playing for two months | span:month+2+month
my son is 7 and he loves the Panther | person:son+you+he, number:year+7, vehicle:panther ; ; +
took the sniper to ember, missed everything | gear:sniper, planet:ember ; ; -
cairn is a nice place to die lol | planet:cairn
is thorn still ours | planet:thorn ; yes other
jovian or saturnian? | faction:jovian, faction:saturnian ; yes other {jovian/saturnian}
crimson all the way | faction:crimson
skitterlings everywhere, never seen so many | enemy:skitterling
a bulwark flattened me | enemy:bulwark ; ; -
how do i kill a bulwark | enemy:bulwark ; how you
what gun is best vs skitterlings | enemy:skitterling, ?gear:gun ; what other
can i bring the gatling to an expedition | gear:gatling, mission:expedition ; yes you
how much is a boost pack | gear:boost pack ; how much other
anyone running cold harbor tonight? | place:cold harbor, ?day:tonight ; yes other
i wanna do the ice house with you | mission:ice house
does the nine bell mine have a boss | mission:nine bell mine, ?person:boss ; yes other
where is tern | planet:tern ; where other
my pal Dimitri says you cheat | person:pal+you, person:dimitri+he
dimitri never logs on anymore, i miss him | person:dimitri+he ; ; -
@Korva can you send me ammo | commander:korva, gear:ammo ; yes me
my friend goes by lumi online | person:friend+you, person:lumi
i named my rifle Gertrude | gear:rifle+you, gear:gertrude
my squad is called the soggy biscuits | thing:soggy biscuits
our union is called Night Owls | union:union, union:night owls
i play in a band called paper lungs | thing:band, thing:paper lungs
you ever heard of a film called Stalker? | ?thing:film, thing:stalker ; yes me
my horse Duke is 14 | animal:horse+you, animal:duke, number:year+14
the vet said duke needs an operation | person:vet, animal:duke, ?event:operation ; ; -
duke is gonna be fine!! best news | person:duke ; ; +
i have a parrot and he swears at me lol | animal:parrot+he
my gecko escaped again | animal:gecko+you ; ; -
grandad taught me to fish | person:grandad+he
mum is making lasagna | person:mum+she, food:lasagna
i burnt the lasagna | food:lasagna ; ; -
pizza or curry? | food:pizza, food:curry ; yes other {pizza/curry}
i could murder a burger | food:burger
do you like coffee | food:coffee ; yes me
made my own bread today, came out like a brick | food:bread, day:today
i play guitar and a bit of piano | activity:guitar, activity:piano
im learning spanish | activity:spanish
i go climbing on tuesdays | activity:climbing, day:tuesday
gonna do some gardening later | activity:gardening
my knee is killing me | thing:knee+you ; ; -
my car broke down on the motorway | thing:car+you, ?place:motorway ; ; -
the washing machine is leaking | thing:washing machine ; ; -
i bought a new keyboard | thing:keyboard
my flat is freezing | place:flat+you ; ; -
im at work | ?place:work
stuck at the airport for 4 hours | place:airport, span:hour+4+hour ; ; -
im from norway | place:norway
live in leeds, you? | place:leeds ; yes me
i hate mondays | day:monday ; ; -
its my birthday on the 3rd | event:birthday+you, date:3rd+3 ; ; +
happy new year | ?event:new year ; ; +
we have a party on saturday for my daughters birthday | event:party, day:saturday, person:daughter+you, event:birthday
my wife is due in march | person:wife+you+she, ?date:march
its a girl!!! | ; ; +
my brother in law is moving in with us | person:brother
the baby wont stop crying | person:baby ; ; -
i failed my driving test again | event:test ; ; -
PASSED!!!! | ; ; +
i didnt get the job | ?thing:job, ?activity:job ; ; -
got the job omg | ?thing:job, ?activity:job ; ; +
not bad for a first try | ; ; +
that was not fun | ; ; -
im not sad about it | ; ; 0
couldnt be happier | ; ; +
this is so boring | ; ; -
im bored | ; ; -
you are the best | ; ; +
you suck | ; ; -
im scared of the dark levels | ; ; -
cant sleep | ; ; -
ugh what a day | ; ; -
finally won one!!! | ; ; +
my girlfriend left me | person:girlfriend+you+she ; ; -
lol i died instantly | ; ; 0
nobody came to my party | event:party+you ; ; -
my dog died yesterday | animal:dog+you, day:yesterday ; ; -
i love this game | ; ; +
im proud of her | ; ; +
she is on the mend | ; ; +
it could be worse i guess | ; ; 0
my arm is in a cast | thing:arm+you ; ; -
so tired today | day:today ; ; -
wait no its wednesday | day:wednesday ; ; ; c
*wednesday | day:wednesday ; ; ; c
actually make it 7 | ?time:7, ?number:7 ; ; ; c
scratch that, im coming | ; ; ; c
i meant the other door | ?thing:door ; ; ; c
sorry i mean thursday | day:thursday ; ; ; c
no wait 4 not 5 | ?number:4, ?number:5, ?time:4, ?time:5 ; ; ; c
its rosa not rose | person:rosa, ?person:rose ; ; ; c
changed my mind, you take the left | ; ; ; c
oh i had it wrong, its at 3 | time:3 ; ; ; c
my bad it was Petra who said it | person:petra ; ; ; c
typo, meant 50 | number:50+50 ; ; ; c
i misread it, the meeting is today | event:meeting, day:today ; ; ; c
i mean it, you were great | ; ; +
wait are you a bot | ; yes me
what does mean a union | union:union ; what other
no im fine | ; ; +
actually i love it | ; ; +
whats my dog called | animal:dog+you ; what you !
do you remember my name | ; yes me !
what did i say about the exam | event:exam ; what you !
when did i say i was leaving | ; when you !
remind me what day the wedding is | event:wedding ; when other !
who was i going with again | ; who you !
how old did i say my son was | person:son+you ; how many you !
what was the name of my cat | animal:cat+you ; what you !
were you even listening | ; yes me !
say that again? | ; yes other !
which planet did you say | ; which me !
what was your last mission | mission:mission+me ; what me
what are you up to | ; what me
where are you from | ; where me
how long have you been a commander | ?commander:commander, ?person:commander ; how long me
why did you leave him there | ; why me
u there? | ; yes me
u good? | ; yes me
you mad at me? | ; yes me
want to go again | ; yes other
wanna fly ember? | planet:ember ; yes other
ready when you are | ; ; 0
should i buy the helmet or the chest plate | gear:helmet, gear:chest plate ; yes you {the helmet/the chest plate}
do we go left or right | ; yes us {left/right}
tea or coffee | food:tea, food:coffee ; yes other {tea/coffee}
is it better to run or fight | ; yes other {run/fight}
can you come or not | ; yes me
what time is it there | ; when other
what time do we start | ; when us
how many points do i need | ; how many you
how far is the exit | ?place:exit ; how much other
whos your best soldier | soldier:soldier+me ; who me
who do you fly with | ; who me
does it hurt when you get shot | ; yes other
i wonder who did it | ; ; 0
i know how it works | ; ; 0
tell me who won | ; who other
tell me about yourself | ; yes me
i dont know what to do | ; ; -
when i get home ill play | ?place:home ; ; 0
what a game | ; ; +
so you think im wrong huh | ; ; 0
is there a way to sell guns | gear:gun ; yes other
how i can get more credits? | money:credit ; how you
why the door is not open? | ?thing:door ; why other
where you go now? | ; where me
what means lattice | enemy:lattice ; what other
you have brother? | ?person:brother ; yes me
i am from brazil, here is very hot | place:brazil
my english is bad sorry | ; ; -
yesterday my father he buy me new computer | day:yesterday, person:father+you+he, thing:computer
me and my cousin we play every sunday | person:cousin+you, day:sunday
she say you are robot, is true? | ; yes other
i not understand this mission | mission:mission ; ; -
how to heal? | ; how other
hw do i heal | ; how you
wat is teh best armor | gear:armor ; what other
im so exited for teh weekend | ?day:weekend ; ; +
defintely going tommorow | day:tomorrow
becuase my freind said so | person:friend+you
recieved my new gun today | gear:gun, day:today
idk tbh | ; ; 0
brb dinner | food:dinner
gtg work in 5 | ?span:minute, ?number:5
gn | ; ; 0
gg that was close | ; ; +
k | ; ; 0
lol | ; ; 0
??? | ; ; 0
asdfghjkl | ; ; 0
hello | ; ; 0
the medic bled out while i watched | soldier:medic ; ; -
lost Ingrid on thorn | soldier:ingrid, planet:thorn ; ; -
i hired a new recruit, name of Osei | soldier:recruit, soldier:osei
Osei is a crack shot | person:osei ; ; +
hes got a scar over his left eye | thing:scar, ?thing:eye
my best sniper is Yuki, she never misses | soldier:yuki+she, ?gear:sniper ; ; +
name one thing you regret | ; yes me
whats the plan | ; what other
what about me | ; what you
and you? | ; yes me
what if we lose | ; what us
im gonna paint my room green | place:room+you
my uncle owns a bakery in lyon | person:uncle+you+he, place:bakery, place:lyon
i work at a hospital | place:hospital
im a nurse | ; ; 0
im a big fan | ; ; +
he is a cook on a ship | ; ; 0
i need a doctor | person:doctor ; ; -
my teacher hates me | person:teacher+you ; ; -
maths test tomorrow | event:test, day:tomorrow
its snowing here | ; ; 0
my phone died | thing:phone+you ; ; -
the kettle is on | thing:kettle
i need to do the dishes | activity:dish
im reading a book about whales | thing:book, animal:whale
can you swim | ; yes me
the moon is huge tonight | ?place:moon, ?planet:moon, ?day:tonight
my dads name is Viktor and he was a pilot | person:dad+you+he, person:viktor+he
got a hamster, calling him Turbo | animal:hamster, animal:turbo+he
turbo got out of his cage again ffs | ?animal:turbo, ?person:turbo, thing:cage ; ; -
my mate Callum says hi | person:mate+you, person:callum+he
is callum allowed in our union? | person:callum, union:union+you ; yes other
been up since 4am with the kids | time:4am+240+am, person:kid+they ; ; -
dentist on thursday at 2, wish me luck | ?person:dentist, day:thursday, time:2+120
i have 2 brothers and a sister | number:brother+2, ?person:brother, person:sister+she
my sister just had twins!!! | person:sister+you+she, person:twin ; ; +
mums birthday is the 9th, what do i get her | person:mum+she, event:birthday, date:9th+9 ; what you
train was 40 minutes late | ?vehicle:train, ?thing:train, span:minute+40 ; ; -
i walked 3 miles to get here | distance:mile+3
the rent went up by 200 quid | ?thing:rent, money:pound+200 ; ; -
saving up for a bike, need 300 more | thing:bike, ?number:300
lost my wallet in the pub | thing:wallet+you, place:pub ; ; -
my back hurts | ?thing:back ; ; -
first day at the new job went great | ?thing:job, ?activity:job ; ; +
they made me redundant | ; ; -
were moving to canada in the spring | place:canada
i cant come tonight, got a headache | day:tonight ; ; -
the doctor says its nothing serious | person:doctor ; ; +
mate you wont believe this, we won the lottery | ; ; +
my wifes making pancakes, back in 10 | person:wife+you+she, food:pancake, ?number:10, ?span:minute
can we do the convoy tomorrow at 7pm | mission:convoy, day:tomorrow, time:7pm+1140+pm ; yes us
make that 8pm | time:8pm+1200+pm ; ; ; c
oops wrong planet, i meant Tern | planet:tern ; ; ; c
ok so the code is 4417 | ?thing:code, number:4417+4417
whats the code again | ?thing:code ; what other !
i parked on level 3 | ?number:3
do you want my shotgun | gear:shotgun+you ; yes me
my carbine has 12 kills on it | gear:carbine+you, number:kill+12
your rifle or mine | gear:rifle+me ; yes me {your rifle/mine}
we need more ammo | gear:ammo
theres a tyrant at the north gate!! | enemy:tyrant, thing:gate
who took the repair kits | gear:repair kit ; who other
how many skitterlings did we kill | enemy:skitterling ; how many us
jovians took kestrel last night | faction:jovian, planet:kestrel, ?day:night
is it true saturnians hate crimson | faction:saturnian, faction:crimson ; yes other
i fight for dorset | faction:dorset
when does the war end | ; when other
my soldier Tamar saved my life | soldier:soldier+you, soldier:tamar ; ; +
Tamar has a bad knee now | person:tamar, thing:knee ; ; -
should i retire her or keep her | ; yes you {retire her/keep her}
we buried Joss today | person:joss, day:today ; ; -
hi its my first day here | ; ; 0
what should i do first | ; what you
explain the lattice to me | enemy:lattice ; yes other
how does the ring work | thing:ring ; how other
is that good or bad | ; yes other {good/bad}
i dont get it | ; ; -
ohhh ok i get it now | ; ; 0
can you slow down, my english is small | ; yes me
i come from poland, you know it? | place:poland ; yes me
what is meaning of this word | ; what other
my grandmother she make best soup | person:grandmother+you+she, food:soup ; ; +
tomorrow i have exam of math | day:tomorrow, event:exam, ?activity:math
sorry i write bad, i use phone | thing:phone ; ; -
you play here many years? | ; yes me
where i can buy helmet | gear:helmet ; where you
i has 3 childrens | number:child+3, ?person:child
wich gun do u like | gear:gun ; which me
whos ur fav soldier | soldier:soldier+me ; who me
ngl that was kinda sick | ; ; +
bruh my teammate just afk'd | person:teammate+you ; ; -
fr fr | ; ; 0
u up? | ; yes me
wyd | ; what me
hbu | ; what me
idc | ; ; 0
smh this guy again | ?person:guy ; ; -
im dead lmaooo | ; ; 0
rip my kd | ; ; -
no cap you carried us | ; ; +
just finished my shift at the warehouse | event:shift+you, place:warehouse
my manager is called Brenda and shes a menace | person:manager+you+she, person:brenda+she ; ; -
brenda wants me in on sunday | person:brenda+she, day:sunday
im making chili for the neighbours | food:chili, person:neighbor+they
which is better, beans or no beans | food:bean, food:bean ; which other
there was a fox in the garden this morning | animal:fox, place:garden, ?day:morning
the cat is on my keyboard | animal:cat, thing:keyboard
i can hear rain on the roof, its nice | ?thing:rain, thing:roof ; ; +
do you ever get lonely up there | ; yes me
what was the best day of your life | ; what other
what do you miss most | ; what me
have you got any family | ?person:family ; yes me
did you sleep ok | ; yes me
what were we talking about | ; what us !
what did i just ask you | ; what you !
can you repeat that | ; yes me !
which gate did i say was mine | thing:gate ; which you !
did i tell you about my trip | ?event:trip ; yes you !
what did you say your name was | ; what me !
no, tuesday not monday | day:tuesday, day:monday ; ; ; c
not 5, 6 | ?number:5, ?number:6 ; ; ; c
hang on no, she left on friday | day:friday ; ; ; c
forget what i said about the knee | thing:knee ; ; ; c
i was wrong, he didnt quit | ; ; ; c
wait what | ; what other
wait for me | ; ; 0
actually pretty good | ; ; +
no way!! really? | ; yes other
she said no | ; ; -
im a bit worried about my mum | person:mum+you+she ; ; -
mum is out of hospital, all good | person:mum+she, place:hospital ; ; +
it was fun while it lasted | ; ; +
dont be sad | ; ; 0
not a fan of this map | ?thing:map ; ; -
best night ever | ; ; +
guess what, im engaged | ; what other ; +
flight is delayed 2 hours | ?thing:flight, ?event:flight, span:hour+2 ; ; -
i got nothing to do all weekend | ?event:weekend, ?day:weekend ; ; -
her cat is called Sir Pounce | animal:cat, animal:sir pounce
the book is called The Long Dark | thing:book, thing:long dark
i live with my partner Sam and two cats | person:partner+you, person:sam, number:cat+2, ?animal:cat
leo is 4 today | person:leo, number:year+4, day:today
we went to Lisbon with the Parkers | place:lisbon, ?person:parkers
my old boss Mr Hale retired | person:boss+you, person:mr hale+he
so my roommate Devon clogged the sink again | person:roommate+you, person:devon, thing:sink ; ; -
grandma turned 80 yesterday and danced till midnight
  person:grandma+she, number:year+80, day:yesterday, time:midnight+0
i got tickets for the concert on the 21st | ?thing:ticket, event:concert, date:21st+21 ; ; +
can u cover the left door at 9pm | thing:door, time:9pm+1260+pm ; yes me
my puppy chewed my headset smh | animal:puppy+you, thing:headset+you ; ; -
the puppys name is Nacho | animal:puppy, animal:nacho
aurum or rusk, which one | planet:aurum, planet:rusk ; which other {aurum/rusk}
whats aurum like | planet:aurum ; what other
how do i get to sol court | place:sol court ; how you
i need 3 more shards | gear:shard, ?number:3
found 2 medpatches in a crate | gear:medpatch, number:medpatch+2, ?thing:crate
Bogdan is the best pilot i know | person:bogdan ; ; +
have you met bogdan | person:bogdan ; yes me
i told my therapist about this game lol | person:therapist+you
selling my guitar to pay the vet bill | ?activity:guitar, ?thing:guitar, thing:bill ; ; -
my tooth hurts like hell | ?thing:tooth ; ; -
dinner was amazing, we had dumplings | food:dinner, food:dumpling ; ; +
i hate carrots | food:carrot ; ; -
theres a spider in my shower | animal:spider, ?place:shower, ?thing:shower
got stung by a wasp | animal:wasp ; ; -
can i get a refund on the armor | gear:armor ; yes you
he owes me 40 credits | money:credit+40
Petrov owes me 40 credits | person:petrov, money:credit+40
i was born in 1998 | ?date:1998, ?number:1998
my daughter starts school in september | person:daughter+you+she, place:school, date:september
half an hour til the raid | span:hour+0.5
gimme like 5 mins | span:minute+5
its been 6 years since i saw him | span:year+6
we met in a bar in Dublin | place:bar, place:dublin
my cousins Anya and Lev are here | person:cousin+you, person:anya+she, person:lev
anya beat me at chess | person:anya+she, activity:chess ; ; -
taught the kids chess today | person:kid+they, activity:chess, day:today
gonna watch the football with my dad | person:dad+you+he, ?activity:football, ?event:football
just planted tomatoes | food:tomato
my tomatoes died | food:tomato+you ; ; -
do i have to fight the bulwark alone | enemy:bulwark ; yes you
why are the jovians winning | faction:jovian ; why other
is the panther any good | vehicle:panther ; yes other
panther or meerkat | vehicle:panther, vehicle:meerkat ; yes other {panther/meerkat}
i cant find the breaker | gear:breaker ; ; -
wheres the exit | ; where other
whens your birthday | event:birthday+me ; when me
how tall are you | ; how me
are we winning | ; yes us
did we win | ; yes us
can we talk | ; yes us
am i annoying you | ; yes you
what should i call you | ; what you
is it ok if i bring my brother | person:brother+you+he ; yes other
where did we leave off | ; where us !
what was that planet called again | ?planet:planet ; what other !
what did you just say | ; what me !
remind me to buy milk | food:milk
you said tuesday right | day:tuesday ; yes me !
i said blue not red | ; ; ; c
oh no wait its my turn | ; ; ; c
sorry meant sunday | day:sunday ; ; ; c
on second thought leave it | ; ; ; c
correction: two teams not three | number:team+2, ?thing:team, ?number:three ; ; ; c
sorry im late | ; ; -
im not coming tonight | day:tonight
its not fair | ; ; -
nothing ever goes right for me | ; ; -
this rules | ; ; +
i did it i actually did it | ; ; +
she kissed me!! | ; ; +
they cancelled my show | event:show+you ; ; -
miss my old crew | soldier:crew+you ; ; -
bit tired but happy | ; ; +
cant complain | ; ; +
im so lost | ; ; -
we got wiped | ; ; -
ez win | ; ; +
im broke lol | ; ; 0
my eyes hurt | ?thing:eye ; ; -
today i eat soup, is very good | day:today, food:soup ; ; +
my wife name is Ioana | person:wife+you+she, person:ioana+she
i have one cat and him name is Bruno | number:cat+1, ?animal:cat, animal:bruno+he
in my country is winter now | place:country+you ; ; 0
how is call this weapon | gear:weapon ; how other
you can to help me please? | ; yes me
what hour is it for you | ; when other
my landlord wants 600 by friday | person:landlord+you, ?number:600, day:friday
our goat had babies | animal:goat+you, person:baby+they
my stepson Ravi is 12 and already better than me | person:stepson+you+he, person:ravi+he, number:year+12
ravi wants a go tomorrow after school | person:ravi, day:tomorrow, ?place:school
coming home from the gym, legs are dead | ?place:home, place:gym, ?thing:leg
i dropped my sandwich in a puddle | food:sandwich+you, ?place:puddle, ?thing:puddle ; ; -
plane lands at 11:40 | ?thing:plane, ?vehicle:plane, time:11:40+700
see you in 2 days | span:day+2
i slept 11 hours last night | span:hour+11, ?day:night
the boiler is making a weird noise | thing:boiler ; ; -
there are 30 people in my class | number:person+30, ?person:person, ?event:class, ?activity:class
Marisol bought me flowers | person:marisol, thing:flower ; ; +
is Marisol coming? | person:marisol ; yes other
tell Dmitri i said hi | person:dmitri
i sold my carbine for 90 credits | gear:carbine+you, money:credit+90
what does the gatling cost | gear:gatling ; what other
shrikes took out half my squad | enemy:shrike, ?soldier:squad, ?thing:squad ; ; -
we hold umbra and marl | planet:umbra, planet:marl
whos attacking eidolon | planet:eidolon ; who other
the saturnian fleet is huge | faction:saturnian, ?vehicle:fleet
can you teach me to use airstrikes | gear:airstrike ; yes me
my union boss kicked me | union:union+you, person:boss ; ; -
painting my kitchen this weekend | place:kitchen+you, day:weekend
my aunts funeral is tuesday | person:aunt+you+she, event:funeral, day:tuesday ; ; -
had sushi for lunch | food:sushi, food:lunch
my neighbor plays trumpet at 2am | person:neighbor+you, ?activity:trumpet, ?thing:trumpet, time:2am+120+am ; ; -
the snail in my tank is called Gary | animal:snail, ?thing:tank, animal:gary+he
i have a meeting in 15 | event:meeting, ?span:minute, ?number:15
bought a used bike for 80 euros | thing:bike, money:euro+80
my wrist is broken | thing:wrist+you ; ; -
where do you live | ; where me
which is the hardest mission | mission:mission ; which other
do skitterlings bite | enemy:skitterling ; yes other
i play on my lunch break | ?event:break, ?food:lunch
my granddad fought in a real war | person:granddad+you+he, ?event:war
so my niece asked if youre real | person:niece+you+she
we lost the relay, fall back to the ring | thing:relay, thing:ring ; ; -
im from a small village near Ljubljana | place:village, place:ljubljana
ok what was my sisters name | person:sister+you+she ; what other !
i said 9 not 8 | ?number:9, ?number:8 ; ; ; c
no no i meant the blue one | ; ; ; c
my brothers and i used to camp there | person:brother+you+they
she moved to Ghent for a job | place:ghent, ?activity:job, ?thing:job
theyre closing my favourite cafe | place:cafe+you ; ; -
the twins start nursery on the 5th of may | person:twin+they, ?place:nursery, date:may+5
`;

type Row = readonly [
  line: string,
  entities: string[],
  questions: string[],
  feel: string,
  corrects: boolean | undefined,
];
const list = (text: string) =>
  text
    .split(',')
    .map((one) => one.trim())
    .filter(Boolean);
const rows = LINES.trim()
  .replaceAll('\n  ', ' | ')
  .split('\n')
  .map((row): Row => {
    const [line = '', labels = ''] = row.split(' | ');
    const [entities = '', questions = '', feel = '', corrects = ''] = labels.split(';').map((part) => part.trim());
    return [
      line.replace(/ \|$/, ''),
      list(entities),
      list(questions),
      feel,
      corrects === '?' ? undefined : corrects === 'c',
    ];
  });

/** Whether an entity is the one a label asks for, and then whether all else the label says of it is so. */
const isIt = ({ kind, head }: Entity, label: string) => label.replace(/^\?/, '').split('+')[0] === `${kind}:${head}`;
const traits = ({ pronoun, of, value, unit }: Entity) => [
  pronoun,
  of,
  unit,
  value === undefined ? undefined : String(value),
];

interface Count {
  right: number;
  wrong: number;
  missed: number;
}
/** Every count the lines give, and each line that is heard wrong. */
function measured() {
  const counts = new Map<string, Count>();
  const faults: string[] = [];
  const count = (name: string, what: keyof Count, fault?: string) => {
    const one = counts.get(name) ?? { right: 0, wrong: 0, missed: 0 };
    one[what]++;
    counts.set(name, one);
    if (fault) faults.push(fault);
  };
  for (const [line, entities, questions, feel, corrects] of rows) {
    const heard = hear(line);
    const left = [...entities];
    for (const one of heard.entities) {
      const spot = left.findIndex((label) => isIt(one, label));
      const label = spot < 0 ? undefined : left.splice(spot, 1)[0]!;
      if (!label) count(one.kind, 'wrong', `${line}: heard ${one.kind}:${one.head}`);
      else if (!label.startsWith('?')) count(one.kind, 'right');
      for (const trait of label?.split('+').slice(1) ?? [])
        if (traits(one).includes(trait)) count('traits', 'right');
        else count('traits', 'wrong', `${line}: ${label} is ${traits(one).join(' ')}`);
    }
    for (const label of left)
      if (!label.startsWith('?')) count(label.split(':')[0]!, 'missed', `${line}: missed ${label}`);

    const asked = heard.questions.map(
      ({ wants, of, options, recalls }) =>
        `${wants} ${of}${options ? ` {${options.join('/')}}` : ''}${recalls ? ' !' : ''}`,
    );
    for (const one of asked)
      count(
        'questions',
        questions.includes(one) ? 'right' : 'wrong',
        questions.includes(one) ? '' : `${line}: asks "${one}"`,
      );
    for (const one of questions)
      if (!asked.includes(one)) count('questions', 'missed', `${line}: does not ask "${one}"`);

    const sounds = heard.feel > 0.2 ? '+' : heard.feel < -0.2 ? '-' : '0';
    if (feel)
      count(
        `feel ${feel}`,
        sounds === feel ? 'right' : 'missed',
        sounds === feel ? '' : `${line}: sounds ${heard.feel}`,
      );
    if (feel && sounds !== feel) count(`feel ${sounds}`, 'wrong');

    if (corrects !== undefined && (corrects || heard.corrects))
      count(
        'corrects',
        corrects && heard.corrects ? 'right' : corrects ? 'missed' : 'wrong',
        corrects === heard.corrects ? '' : `${line}: corrects ${heard.corrects}`,
      );
  }
  return { counts, faults };
}

const KINDS = new Set(
  (
    'person animal soldier commander thing food place event activity day time date span number money distance planet ' +
    'mission enemy gear vehicle faction union'
  ).split(' '),
);
const sum = (counts: readonly Count[], what: keyof Count) => counts.reduce((all, one) => all + one[what], 0);
const precision = (...counts: Count[]) => sum(counts, 'right') / (sum(counts, 'right') + sum(counts, 'wrong'));
const recall = (...counts: Count[]) => sum(counts, 'right') / (sum(counts, 'right') + sum(counts, 'missed'));

test('most of what the lines name, ask and feel is heard, and little that they do not', () => {
  const { counts, faults } = measured();
  const named = (names: (name: string) => boolean) => [...counts].filter(([name]) => names(name)).map(([, one]) => one);
  const entities = named((name) => KINDS.has(name));
  // `HEAR_SHOW=1 node hearLines.test.ts` prints every count and each line that is heard wrong.
  if (process.env['HEAR_SHOW']) {
    console.log(faults.join('\n'));
    for (const [name, one] of counts)
      console.log(name.padEnd(12), `${one.right} right ${one.wrong} wrong ${one.missed} missed`);
    console.log('entities', precision(...entities).toFixed(3), recall(...entities).toFixed(3), rows.length, 'lines');
  }
  for (const part of [entities, named((name) => name === 'questions'), named((name) => name === 'corrects')]) {
    assert.ok(precision(...part) >= 0.95);
    assert.ok(recall(...part) >= 0.95);
  }
  assert.ok(precision(...named((name) => name === 'traits')) >= 0.95);
  assert.ok(recall(...named((name) => name.startsWith('feel'))) >= 0.9);
});
