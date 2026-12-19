// Writes the application's side in Discord, as each deploy of the bot does: its slash commands, and the bot's avatar
// and banner where it has none (`commands.ts`).
//
//   DISCORD_APPLICATION_ID=... DISCORD_BOT_TOKEN=... node server/bot/application.ts
//
// Without the id or the token there is no application to write to yet: it says so and writes nothing.

import { writeCommands, writeProfile } from './commands.ts';
import { fetchPicture } from './layout/build.ts';
import { createRest } from './rest.ts';

const application = process.env['DISCORD_APPLICATION_ID'] ?? '';
const token = process.env['DISCORD_BOT_TOKEN'] ?? '';
if (!application || !token) {
  console.log('::warning::no Discord application id or bot token: the slash commands were not written');
} else {
  const rest = createRest({ token });
  const answer = await writeCommands(rest, application);
  if (!answer.ok) {
    console.log(`::error::Discord refused the slash commands: ${answer.status} ${answer.message}`);
    process.exitCode = 1;
  } else {
    const written = Array.isArray(answer.json) ? answer.json.length : 0;
    console.log(`wrote ${written} slash commands to the application`);
  }
  console.log(await writeProfile(rest, fetchPicture));
}
