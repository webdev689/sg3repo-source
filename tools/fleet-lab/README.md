# Fleet watch experiments · R1

Offline review only. No shared reducer, saved war, deployment, art, account or player-facing file changes.
Base 9166535df197ef957f47c12ea2035e5de9d6c5bf. Use Node 24.24 as tested. From the repository root run

    node --test shared/war/{fleet,relay,war,council,supply}.test.ts tools/fleet-lab/lab.test.mjs
    node tools/fleet-lab/batch.mjs 5 > /tmp/fleet-results.jsonl
    node tools/fleet-lab/uptake.mjs
    node tools/fleet-lab/build.mjs /tmp/fleet-results.jsonl /tmp/fleet.html

The first argument to batch is the number of 90-day seeds. Quiet and perfect scenarios use one.
Each line records a scenario, mode, options and raw totals. Build reads that file to populate presets.
The custom simulator runs one seed per click. The offline file includes the checkout's campaign code.
Do not publish it as a game build.

## Review order

1. In model.mjs, inspect offer for the two optional mission prompts. The conservative candidate is answer.
   It consults the active watch and front, including legacy run counters. It recommends only a mission the
   side can already fly. A real client would need to validate every seat with causeOf at launch. Only the
   authoritative room and account can credit missions.
2. scores computes alternatives on observed records. Only victor drives the campaign. first ignores
   all returns after each side's first. volume uses marks to break equal rates after both return.
   walkover awards control on one-sided captures. Those last two are prohibited design counterexamples.
3. campaign feeds real begin, step, taskFor and report. Paired schedules use territory.draws. Each day
   has fixed input volume. Ground response, hull recovery and subsequent front availability can diverge.
   Do not treat a comparison between modes as a rescore of identical battles.
4. bundle.mjs packages seven known modules in dependency order with Node's TypeScript stripper. Only the
   experimental 9-hour build changes WATCH. No source files are rewritten. Recheck transformations
   and parity tests if module shapes change. build.mjs inlines the simulator, scenario records and UI.
5. Closed includes stand-down on a settled front. Early winners still cause damage but grant no control.
   Each active orbit after hourly reports contributes one control hour until the clock turns. The sum
   can include simultaneous orbits. Unfinished watches are excluded. Land is sampled daily.
6. Use git apply -R on the original patch to remove the lab from an otherwise unchanged checkout.

The pilot would need separate approval. Keep identical rates tied, both sides required, no rewards for absence,
and no routing by seat count. Do not count automated campaign movement as a human return.
