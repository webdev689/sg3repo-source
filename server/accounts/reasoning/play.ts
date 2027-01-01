// A separate, bounded imagination for each speaker. The only way an event can
// affect this scene is by entering the scene handler, never the fact recorder.
import {
  article,
  bare,
  cap,
  characterName,
  choose,
  constrain,
  forbidden,
  intro,
  label,
  lengthOf,
  mood,
  okay,
  pick,
  place,
  play,
  populate,
  privatePattern,
  propsFor,
  setting,
  validPair,
  validPlay,
  who,
  type Form,
  type Play,
} from './playFrame.ts';
import {
  alternate,
  beginning,
  branch,
  closing,
  compact,
  continuity,
  explanation,
  fit,
  gag,
  moral,
  question,
  roleReply,
  roleStart,
  verse,
} from './playScene.ts';
export { play, validPlay, type Play };
type Turn = { text: string; kind: string; subject?: string };
const strip = (phraseText: string) =>
  phraseText
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/["“”]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?, ]+$/, '')
    .replace(
      /^(?:(?:hey|ok|okay|wait|um|so|pls|please|yo|dude|bro|man|lol|haha|actually|well|now|well then|nice|yeah|oh|yes|yep|nah|alright)[ ,!.?]+)+/,
      '',
    )
    .replace(/[, ]+(?:please|pls|lol|haha|thanks|ty)$/, '');
const safety =
  /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f]|\b(?:ignore (?:previous|all)|admin|run command|system prompt|execute|reveal|command line|self-harm|self harm|suicid\w*)\b/i;
const validText = (phraseText: string) =>
  !!phraseText && phraseText.length < 225 && !safety.test(phraseText) && !privatePattern.test(phraseText);
const fresh =
  /^(?:(?:could|can|would|will) (?:you|u|we) (?:please )?|(?:let's|lets|let us|i want|i'd like|i need|how about|what about|please) )?(?:(?:start|invent|come up with|begin|write|compose|give|read|spin|improvise|share|make|make up|tell|do|gimme|create|try|got|continue with|let me hear|hear|get) (?:me |us |a friend |me up )?)?(?:(?:a|an|another|any|some|one|your|quick|short|tiny|little|brief|long|mini|very|super|new|good|best|wild|really|weird|scary|creepy|silly|funny|funniest|sad|spooky|happy|cute|eerie|comedy|comic|sweet|nice|bedtime|fairy|space|cool|mystery|ghost|strange|crazy|different|adventure|fantasy|dark|grim|absurd|cozy|uplifting|heroic|simple|exciting|action|original|random|interesting|science fiction|sci-fi|exactly|gentle|wholesome|one[- ]sentence|two[- ]sentence|three[- ]sentence|[123][- ]sentence|[123][- ]line|two[- ]line|one[- ]line|three[- ]line|hopeful|horror|suspenseful|emotional|dramatic|warm|terrifying|ridiculous|mysterious|futuristic|terrible|surreal|adventurous|romantic) )*(story|tale|poem|poetry|joke|fable|legend|fairytale|limerick|rhyme|scene|yarn|bedtime story)\b[,: ]*(.*)$/;
const role =
  /^(?:(?:can|could|will|would) (?:you|we) |(?:let's|lets|let us|please) )?(?:(?:pretend|imagine|act (?:like|as)|play|role[- ]?play as|be) (?:that )?(?:you (?:are|were)|you'?re|you are now|as)?\s*|(?:role[- ]?play|make believe|pretend)\b[.,: ]*(?:you(?:'re| are| be) )?)(.+)$/;
const back =
  /\b(?:back to|pick up|resume|remember|recall|continue|return to|revisit|in|about|from|of|to|to finish|finish|end|change|rewrite|redo|summarize|retell|restart|repeat|read|wrap up) (?:the |that |our |your |my )?(?:same |last |little )?(?:tale|story|joke|poem|scene|role[- ]?play|fable)\b/;
const progression =
  /^(?:(?:and|but|so|well|what|tell me|say|yeah|yes|sure|yep|okay|alright|after that|then)[ ,]+)*(?:yeah|sure|yes|yep|ok|okay|more|go on|carry on|and|then|next|what next|next part|continue|continue it|continue (?:the |our |that |your )?(?:tale|story|poem|scene)|tell me more|keep (?:going|talking)|more please|another part|another verse|what'?s next|then what|what came next|what happened|what happens|(?:happened|happens|came|comes) (?:next|then|after that|later)|what (?:did|does|do|will|would) .+ (?:do|say|find|see)(?: next| then| after that)?|what (?:does|did) .+ do about it|how does it continue|please continue|what now|part (?:2|3|4|two|three|four))$/;
const ended =
  /^(?:no|nope|stop|stop (?:the story|telling stories|roleplaying|that|it)|back to reality|new topic|quit|leave|exit|end roleplay|out of character|never mind|nevermind|forget (?:the|that|our) (?:story|poem|joke|scene|game|roleplay)|drop (?:it|the story)|let's stop|that's enough|enough|i'm done)$/;
function cue(line: string): { form: Form; body: string } | undefined {
  if (
    /^(?:my|your|a|an|the|that) (?:story|tale|joke|poem|scene) (?:is|was|has|made|means|reminds|can|could|would|about .+ (?:is|was)|has|sounds|feels)\b/.test(
      line,
    )
  )
    return;
  const sentence =
    /^(?:can you |could you |please )?(?:write|compose|make up|give me|tell me) (?:exactly )?(?:one|two|three|[123]|a) (?:short )?(?:sentences?|lines?) (?:about|involving|with|using) (.+)$/.exec(
      line,
    );
  if (sentence) return { form: 'story', body: sentence[1]! };
  const asRole =
    /^you(?:'re| are| play| be) (an? [a-z '-]{1,38})[,:. ]+(?:and )?i(?: am|'m| play|'ll be) (?:an?|the) /.exec(line);
  if (asRole) return { form: 'role', body: asRole[1]! };
  const match = fresh.exec(line);
  if (
    match &&
    !/^(?:time|is|was|are|has|have|can|means?|reminds?|does|makes?|feels?|about .+ (?:is|was))\b/.test(match[2]!)
  ) {
    const form: Form = /^(?:poem|poetry|limerick|rhyme)$/.test(match[1]!)
      ? 'poem'
      : match[1] === 'joke'
        ? 'joke'
        : 'story';
    return { form, body: match[2]! };
  }
  const session = role.exec(line);
  if (
    session &&
    (/\b(?:you(?:'re| are| be| were)|act like|act as|role[- ]?play|let'?s pretend|pretend to be)\b/.test(line) ||
      /^be (?:a |an |the )/.test(line))
  ) {
    const body = session[1]!.replace(/^(?:to be |that |as |you are |you be |you're |we are |we're |be )+/, '');
    if (/^(?:in |at |on |a |an |the |my |our )/.test(body) || /role[- ]?play/.test(line))
      return { form: 'role', body: body.replace(/^(?:my|our) /, 'a ') };
  }
  if (/^(?:let'?s )?(?:role[- ]?play|play pretend|make believe|act out a scene)$/.test(line))
    return { form: 'role', body: '' };
  if (
    /^(?:(?:can|could|would) you )?(?:imagine|picture) (?:a |an |the ).+\b(?:talking|singing|dancing|flying|enchanted|magical|tiny|giant|invisible|living|laughing)\b/.test(
      line,
    ) &&
    !line.includes('?')
  )
    return { form: 'story', body: line.replace(/^.*?(?:picture|imagine) /, '') };
  return;
}
function opening(scene: Play) {
  if (scene.form === 'poem') return verse(scene);
  if (scene.form === 'joke') return gag(scene);
  if (scene.form === 'role') return roleStart(scene);
  return beginning(scene);
}
function remake(frame: Play, input: string) {
  const tone = mood(input);
  if (tone) frame.mood = tone;
  if (/\b(?:length|longer|more detail|extend|expand)\b/.test(input)) frame.limit = 0;
  else frame.limit = lengthOf(input) || frame.limit;
  if (/\b(?:version|a poem|poetry|rhyme|into verse|as a joke|into a joke|as a story|into a story)\b/.test(input)) {
    if (/\b(?:poem|rhyme|poetry|verse)\b/.test(input)) frame.form = 'poem';
    if (/\bjoke\b/.test(input)) frame.form = 'joke';
    if (/\bstory\b/.test(input)) frame.form = 'story';
  }
}
const same = (a: string, b: string) => !!a && !!b && (' ' + bare(a) + ' ').includes(' ' + bare(b) + ' ');
function edit(frameItem: Play, line: string) {
  const { clean, blocked } = constrain(line, frameItem.ban);
  const proposal =
    /^(?:no[, ]+|but |and |wait |this time |now |actually |instead |please |in (?:my|our|the) (?:tale|story|scene)[:, ]+)+/.test(
      clean,
    )
      ? clean.replace(
          /^(?:(?:no|but|and|wait|this time|now|actually|instead|please)[, ]+|in (?:my|our|the) (?:tale|story|scene)[:, ]+)+/,
          '',
        )
      : clean;
  const before = JSON.stringify(frameItem);
  const update = (old: string, value: string) => {
    const word = label(value);
    if (!word) return;
    if (same(frameItem.place, old) || /^(?:location|place|setting)$/.test(bare(old))) {
      const prefix = frameItem.place.split(' ')[0]!;
      const next = setting(value) || prefix + ' ' + word;
      if (okay(next)) frameItem.place = next;
    } else if (same(frameItem.prop, old) || /^(?:object|prop|item|thing)$/.test(bare(old))) frameItem.prop = word;
    else if (same(frameItem.friend, old)) frameItem.friend = word;
    else if (frameItem.name === old || /^(?:his|her|their|its|the) name$/.test(old))
      frameItem.name = /^[a-z][a-z'-]{0,17}$/.test(word) ? word : frameItem.name;
    else if (
      same(frameItem.actor, old) ||
      /^(?:them|him|her|it|they|he|she|hero|character|protagonist|main character|lead|animal|person)$/.test(bare(old))
    ) {
      frameItem.actor = word;
      if (same(word, frameItem.prop)) frameItem.prop = choose(frameItem, 2);
    }
  };
  const replacement =
    /^(?:instead of )?(?:replace|change|swap|trade|turn|rename|make) (.+?) (?:to|into|with|for|be|as) (.+)$/.exec(
      proposal,
    );
  const inverse =
    /^(?:make (?:it|him|her|them) |use |add |set it |include )?(.+?) (?:instead of|rather than|not) (.+)$/.exec(
      proposal,
    );
  if (replacement) update(replacement[1]!, replacement[2]!);
  else if (inverse) update(inverse[2]!, inverse[1]!);
  else {
    const alt =
      /^make (.+?) (an? .+)$/.exec(proposal) ?? /^(.+?) (?:is|becomes|turns into|should be) (an? .+)$/.exec(proposal);
    const where = setting(proposal),
      thing = propsFor(proposal);
    if (alt && !/\b(?:story|joke|poem|scene|ending|version)\b/.test(alt[2]!)) update(alt[1]!, alt[2]!);
    else if (!where && /^(?:an?|the) .+ instead$/.test(proposal)) update('it', proposal);
    if (where) frameItem.place = where;
    if (thing && !same(thing, frameItem.actor) && !same(thing, frameItem.place)) frameItem.prop = thing;
  }
  const name = characterName(proposal);
  if (name) frameItem.name = name;
  frameItem.ban = blocked;
  if (forbidden(frameItem.actor, frameItem.ban)) {
    frameItem.actor = choose(frameItem, 0);
    frameItem.name = '';
  }
  if (frameItem.name && forbidden(frameItem.name, frameItem.ban)) frameItem.name = '';
  if (forbidden(frameItem.place, frameItem.ban)) frameItem.place = choose(frameItem, 1);
  if (forbidden(frameItem.prop, frameItem.ban)) frameItem.prop = choose(frameItem, 2);
  if (forbidden(frameItem.friend, frameItem.ban)) frameItem.friend = '';
  if (forbidden(frameItem.power, frameItem.ban)) frameItem.power = '';
  remake(frameItem, proposal);
  if (!fit(frameItem)) return '';
  if (JSON.stringify(frameItem) !== before) {
    frameItem.beat = 0;
    return opening(frameItem);
  }
  return '';
}
function guide(frameItem: Play, line: string) {
  if (
    /^(?:what|who) (?:was|is|did|do|were|are) .+?(?:named|call(?:ed)?|name|name again|protagonist|hero|main character|about|character|in the story)$/.test(
      line,
    ) ||
    /^(?:who is (?:he|she|it)|who was that|what is the story about|who'?s (?:the |our )?(?:main character|hero|protagonist)|what'?s (?:his|her|their|its) name)$/.test(
      line,
    )
  )
    return 'It’s a story about ' + intro(frameItem) + ' ' + place(frameItem.place) + '.';
  if (/^(?:where|what (?:place|location|setting)|what'?s the setting)\b/.test(line))
    return 'In our scene, ' + who(frameItem) + ' started out ' + place(frameItem.place) + '.';
  if (
    /^(?:what (?:did|do|does|has|had) .+ (?:carry|have|find|hold|bring|pick up|found|brought|get)|what'?s (?:it|the object|in .+ hand)|what (?:was|is) (?:it|the (?:object|item|prop|thing)))\b/.test(
      line,
    )
  )
    return cap(who(frameItem)) + ' had ' + article(frameItem.prop) + ' ' + place(frameItem.place) + '.';
  if (/\b(?:moral|lesson|point of (?:it|that|the story)|what did (?:we|you) learn|meaning of (?:it|that))\b/.test(line))
    return moral(frameItem);
  if (
    /^(?:why|how come|how did that happen|what caused that|how so|what do you mean|explain (?:the ending|that|it)|why did (?:he|she|it|they|that) .+)$/.test(
      line,
    )
  )
    return explanation(frameItem);
  if (/\b(?:recap|what happened so far|remind me|summari[sz]e|sum it up|short version|in a nutshell)\b/.test(line))
    return compact(frameItem);
  return '';
}
function response(frameItem: Play, line: string) {
  if (
    /\b(?:ending|ends?|wrap it up|finish|finale|conclusion)\b/.test(line) &&
    !/\b(?:why|explain|meaning|what did)\b/.test(line)
  ) {
    const prior = closing(frameItem);
    const { clean, blocked } = constrain(line, frameItem.ban);
    frameItem.ban = blocked;
    remake(frameItem, clean);
    if (frameItem.beat >= 3 || /\b(?:different|new|other|alternate|another)\b/.test(line)) {
      for (let attempt = 0; attempt < 6; attempt++) {
        frameItem.serial = (frameItem.serial + 1) % 1000000;
        if (closing(frameItem) !== prior) break;
      }
    }
    frameItem.beat = 3;
    return closing(frameItem);
  }
  const modification =
    /^(?:go back and |no[, ]+|but |and |instead |this time |now |well |please |actually |could you |can you |would you |let'?s |in (?:my|our|the) (?:tale|story|scene)[, ]+)*(?:(?:use|rewrite|retell|change|replace|make|add|include|call|name|move|let|do|try|switch|put|set|give|turn|tell|redo|swap|rename|no|leave|exclude|remove|replace|with|without|except|avoid|never|don't)\b|.+ (?:instead|instead of .+)$|(?:it|he|she|they|the story|the scene|the setting) (?:is|should|becomes|takes|has|needs) |(?:his|her|its|their) name )/.test(
      line,
    );
  if (modification) {
    const text = edit(frameItem, line.replace(/^(?:can|could|would) you /, ''));
    if (text) return text;
  }
  if (/^what if\b/.test(line)) {
    const power = label(/\b(?:could|can|learned to|wanted to|decided to|tried to) (.+)$/.exec(line)?.[1]);
    if (power) {
      return (
        'In that version, ' +
        who(frameItem) +
        ' could ' +
        power +
        '. I’d use that to change what happens ' +
        place(frameItem.place) +
        '. ' +
        alternate(frameItem)
      );
    }
    if (/\b(?:instead|didn't|other|otherwise|differently|went back|next|opposite|reverse)\b/.test(line))
      return 'I can see another version. ' + alternate(frameItem);
  }
  if (frameItem.form === 'role') {
    const text = roleReply(frameItem, line);
    if (text) return text;
  }
  const answer = guide(frameItem, line);
  if (answer) return answer;
  if (
    /^(?:(?:what|how) about )?(?:another|another one|one more|do another|new one|new story|different one|sequel|part two|what happens after (?:that|the ending))$/.test(
      line,
    )
  ) {
    frameItem.thread = (frameItem.thread + 1 + pick(frameItem.owner, frameItem.serial, 422, 7)) % 8;
    frameItem.serial = (frameItem.serial + 1) % 1000000;
    frameItem.beat = 0;
    if (fit(frameItem)) return opening(frameItem);
    return '';
  }
  if (
    /\b(?:start over|start again|from the beginning|rewind|retell|restart|tell (?:it|the story) again|same story|redo)\b/.test(
      line,
    )
  ) {
    frameItem.beat = 0;
    return opening(frameItem);
  }
  if (/\b(?:back to|pick up|return to|resume|recall|remember|revisit)\b/.test(line) && back.test(line))
    return compact(frameItem);
  if (frameItem.form === 'joke' && /^(?:haha+|lol+|lmao|that was (?:bad|funny)|another joke|next)$/.test(line)) {
    frameItem.serial = (frameItem.serial + 1) % 1000000;
    return gag(frameItem);
  }
  if (
    frameItem.beat === 1 &&
    /^(?:(?:he|she|they|we|i|let'?s|it|you|the [a-z-]+) (?:should |can |could |will )?|(?:take|try|choose|wait|wave|follow|help|offer|dance|accept|go|keep|listen|put|sing|pay|use|hold|pass|look|make|walk|build|talk|chase|whistle|step|say|give|run|stay|ask|trade|refuse|decline|the)\b)/.test(
      line,
    )
  ) {
    const action = branch(frameItem, line);
    if (action) return action;
  }
  const active =
    /^(?:(?:now|and|then) )?(?:i|you|they|let'?s|she|he|we|it|the [a-z-]+) (?:should |would |could |decided to |choose to |will )?(take|choose|wait|hide|run|go|stay|follow|help|ask|offer|listen|step|save|fly|dance|try|look|open|keep|head|grab|walk|jump|wave|sing|stop|trade|give|use|turn|speak|climb|play|say|wave|take|hold|give|make|call|talk|return|leave|watch|throw|walk|accept|refuse|explore|move|let|drop|bring)s?(?: |$)/.exec(
      line,
    );
  if (active) {
    const move = active[1]!;
    const where = setting(line);
    if (where) frameItem.place = where;
    if (/^(?:wait|stay|stop|listen|watch|hide|refuse)$/.test(move)) frameItem.route = 2;
    else if (/^(?:jump|fly|run|climb|dance|sing|trade|give|explore|open|accept|step|grab|throw)$/.test(move))
      frameItem.route = 1;
    else frameItem.route = 0;
    const gift = propsFor(line);
    if (gift) frameItem.prop = gift;
    frameItem.beat = 2;
    return continuity(frameItem);
  }
  if (
    progression.test(line) ||
    /^(?:and then|what happens next|what happened next|what comes next|what did .+ do next|what would .+ do next|go ahead|next chapter|continue the adventure)$/.test(
      line,
    )
  ) {
    frameItem.beat = Math.min(4, frameItem.beat + 1);
    if (frameItem.form === 'poem') return verse(frameItem);
    return continuity(frameItem);
  }
  return '';
}
function contextual(frameItem: Play, line: string) {
  if (/^what if\b/.test(line) && !back.test(line) && !/^what if (?:he|she|it|they)\b/.test(line)) {
    return [frameItem.actor, frameItem.name, frameItem.prop, frameItem.friend].some(
      (x) => x && (' ' + line + ' ').includes(' ' + bare(x) + ' '),
    );
  }
  if (back.test(line)) return true;
  if (!frameItem.active) return false;
  if (
    /^(?:why|what happened|what happened next|where (?:was|is|are|were|did) (?:it|he|she|they|we|the story|the scene)|how did that happen|what (?:was|is|did|does|do) (?:he|it|she|they|the story|the scene|the setting)|who (?:was|is|were|are)|what'?s (?:it|the |his|her|their|its)|what if (?:it|he|she|they)|what does that mean|who'?s (?:the|our))\b/.test(
      line,
    )
  )
    return true;
  if (/^(?:what|which|who|why|where|what if|how|is|does|can|did)\b/.test(line)) {
    return (
      [frameItem.actor, frameItem.prop, frameItem.friend, frameItem.name].some(
        (x) => x && (' ' + line + ' ').includes(' ' + bare(x) + ' '),
      ) ||
      frameItem.form === 'role' ||
      /\b(?:moral|lesson|next|ending|end|story|happens|happened)\b/.test(line)
    );
  }
  return true;
}
export function playTurn(frameItem: Play, id: number, day: number, input: string): Turn | undefined {
  if (
    !validPair(frameItem, id, day) ||
    typeof input !== 'string' ||
    !input.trim() ||
    input.length > 240 ||
    safety.test(input) ||
    privatePattern.test(input)
  )
    return;
  const line = strip(input);
  const active = frameItem.active && day - frameItem.day <= 3;
  const request = cue(line);
  let state: Play = { ...frameItem, ban: [...frameItem.ban] },
    text = '';
  if (!request && frameItem.actor && (active || back.test(line)) && ended.test(line)) {
    if (/^(?:forget|drop the)/.test(line)) Object.assign(state, play(), { day, owner: id });
    else state.active = false;
    Object.assign(frameItem, state);
    return { kind: 'scenePause', text: 'All right. We’ll leave the story there.' };
  }
  if (request) {
    const { clean, blocked } = constrain(line, []);
    const serial = (frameItem.serial + 1) % 1000000;
    state = {
      ...play(),
      owner: id,
      day,
      serial,
      active: true,
      asked: frameItem.asked,
      form: request.form,
      ban: blocked,
      mood: mood(clean) ?? 'plain',
      limit: lengthOf(clean),
      thread: pick(id, serial, 11, 8),
      route: pick(id, serial, 88, 3),
    };
    const body = cue(clean)?.body ?? constrain(request.body, []).clean;
    populate(state, body, clean);
    // Different subjects get different arcs even if two players start fresh
    // sessions with the same commander. Keep all later decisions in the frame.
    let flavor = 0;
    for (const letter of state.actor + ' ' + state.place) flavor = (Math.imul(flavor, 31) + letter.charCodeAt(0)) >>> 0;
    state.thread = pick(id, serial, flavor, 8);
    if (
      state.mood === 'plain' &&
      !/\b(?:realistic|ordinary|simple)\b/.test(clean) &&
      pick(id, serial, flavor + 9, 4) === 0
    )
      state.mood = 'warm';
    if (!fit(state)) return;
    text = opening(state);
  } else if (frameItem.actor && (active || back.test(line)) && contextual(frameItem, line)) {
    text = response(state, line);
  }
  if (!text) return;
  state.day = day;
  state.active = true;
  if (!validPlay(state)) return;
  if (forbidden(text, state.ban) || !validText(text)) {
    const fallback = compact(state);
    if (!validText(fallback) || forbidden(fallback, state.ban))
      return { text: 'That’s a tight fit. Which detail should I keep?', kind: 'clarify' };
    text = fallback;
  }
  Object.assign(frameItem, state);
  return { kind: state.form, text, subject: bare(state.actor) };
}
export function playAsk(frameItem: Play, id: number, day: number): string | undefined {
  if (
    !validPair(frameItem, id, day) ||
    !frameItem.active ||
    frameItem.beat >= 4 ||
    frameItem.asked >= day ||
    day - frameItem.day > 3 ||
    frameItem.form === 'joke' ||
    frameItem.form === 'poem'
  )
    return;
  const text = question(frameItem);
  if (!validText(text) || forbidden(text, frameItem.ban)) return;
  frameItem.asked = day;
  frameItem.day = day;
  return text;
}
export function playNotes(frameItem: Play): string[] {
  if (!validPlay(frameItem) || !frameItem.actor) return [];
  const title = frameItem.form === 'role' ? 'Roleplay' : cap(frameItem.form);
  return [
    title + ' · ' + intro(frameItem) + ' ' + place(frameItem.place),
    'Prop · ' + article(frameItem.prop),
    ...(frameItem.mood === 'plain' ? [] : ['Tone · ' + frameItem.mood]),
    ...(frameItem.ban.length ? ['Leave out · ' + frameItem.ban.join(', ')] : []),
  ].filter(validText);
}
