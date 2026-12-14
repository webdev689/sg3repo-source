use super::*;

fn run(path: &str, text: &str) -> Vec<Problem> {
    check(&[(path.to_owned(), text.to_owned())])
}

fn messages(path: &str, text: &str) -> Vec<String> {
    run(path, text).into_iter().map(|problem| problem.message).collect()
}

#[test]
fn imports_are_read_in_every_form() {
    let text = "import { a } from './a.ts';\nexport { b } from \"../b.ts\";\nimport './side.ts';\nconst c = await import('./c.ts');\n";
    let found: Vec<String> = imports_of(text).into_iter().map(|(specifier, _)| specifier).collect();
    assert_eq!(found, ["./a.ts", "../b.ts", "./side.ts", "./c.ts"]);
}

#[test]
fn workers_globs_and_backtick_imports_are_read() {
    let text = "const worker = new Worker(new URL('./frameWorker.ts', import.meta.url));\nconst part = await import(`../gpu/start.ts`);\nconst parts = import.meta.glob(['./a/*.ts', \"../b/*.ts\"]);\n";
    let found: Vec<String> = imports_of(text).into_iter().map(|(specifier, _)| specifier).collect();
    assert_eq!(found, ["./frameWorker.ts", "../gpu/start.ts", "./a/*.ts", "../b/*.ts"]);
}

#[test]
fn a_list_wrapped_onto_the_lines_below_is_read_to_its_close() {
    let text = "const parts = import.meta.glob([\n  '../game/a/*.ts',\n  \"../game/b/*.ts\",\n]);\nconst url = new URL(\n  './w.ts',\n  import.meta.url,\n);\nconst after = 'not an import';\n";
    assert_eq!(
        imports_of(text),
        [("../game/a/*.ts".to_owned(), 2), ("../game/b/*.ts".to_owned(), 3), ("./w.ts".to_owned(), 6),]
    );
}

#[test]
fn a_layer_reaching_up_by_any_form_is_a_problem() {
    for case in [
        "import { frame } from '../game/frame.ts';\n",
        "const worker = new Worker(new URL('../game/frameWorker.ts', import.meta.url));\n",
        "const frame = await import(`../game/frame.ts`);\n",
        "const parts = import.meta.glob('../game/*.ts');\n",
    ] {
        assert_eq!(messages("client/src/rules/step.ts", case), ["rules may not import game"], "{case}");
    }
}

#[test]
fn the_page_imports_only_the_platform() {
    assert!(run("client/src/page/input.ts", "import type { ToGame } from '../platform/messages.ts';\n").is_empty());
    for (layer, text) in [
        ("gpu", "import { start } from '../gpu/start.ts';\n"),
        ("game", "import { frame } from '../game/frame.ts';\n"),
        ("net", "import { join } from '../net/room.ts';\n"),
        ("rules", "import { step } from '../rules/step.ts';\n"),
    ] {
        assert_eq!(messages("client/src/page/input.ts", text), [format!("page may not import {layer}")]);
    }
}

#[test]
fn the_shared_platform_and_the_layers_below_the_game_import_no_layer_above_them() {
    for (path, text, said) in [
        ("client/src/platform/call.ts", "import { host } from '../page/host.ts';\n", "platform may not import page"),
        ("client/src/gpu/start.ts", "import { frame } from '../game/frame.ts';\n", "gpu may not import game"),
        ("client/src/net/room.ts", "import { start } from '../gpu/start.ts';\n", "net may not import gpu"),
        ("client/src/rules/step.ts", "import { join } from '../net/room.ts';\n", "rules may not import net"),
    ] {
        assert_eq!(messages(path, text), [said], "{path}");
    }
    for text in ["import { start } from '../gpu/start.ts';\n", "import { join } from '../net/room.ts';\n"] {
        assert!(run("client/src/game/frame.ts", text).is_empty(), "{text}");
    }
    assert!(run("client/src/net/room.ts", "import { step } from '../rules/step.ts';\n").is_empty());
}

#[test]
fn the_layers_import_in_one_direction_only() {
    for (at, layer) in LAYERS.iter().enumerate() {
        for imported in layer.may_import {
            let below = LAYERS[..at].iter().any(|earlier| earlier.name == *imported);
            assert!(below, "{} imports {imported}, which is not declared before it", layer.name);
        }
    }
}

#[test]
fn nothing_imports_an_entry_point_but_the_page_starting_its_worker() {
    for (path, text) in [
        ("client/src/game/frame.ts", "import '../page/main.ts';\n"),
        ("client/src/page/input.ts", "import { start } from './main.js';\n"),
        ("client/src/rules/step.ts", "import '../game/gameWorker.ts';\n"),
        ("client/src/game/frame.ts", "const worker = new Worker(new URL('./gameWorker.ts', import.meta.url));\n"),
        ("client/src/page/input.ts", "import GameWorker from '../game/gameWorker.ts?worker';\n"),
        ("client/src/gpu/start.ts", "await import('../game/gameWorker');\n"),
        ("client/src/game/frame.test.ts", "import './gameWorker.ts';\n"),
    ] {
        assert_eq!(messages(path, text).len(), 1, "{path}: {text}");
    }
    let started = "const game = new Worker(new URL('../game/gameWorker.ts', import.meta.url), { type: 'module' });\n";
    assert!(run("client/src/page/main.ts", started).is_empty());
}

#[test]
fn the_forge_and_the_testground_sit_over_the_layers_they_draw_with() {
    let forge = "import { BUFFER_USAGE } from '../gpu/usage.ts';\n";
    assert!(run("client/src/forge/cardDraw.ts", forge).is_empty());
    assert_eq!(
        messages("client/src/forge/strips.ts", "import { runGame } from '../game/game.ts';\n"),
        ["forge may not import game"]
    );
    for text in ["import { draws } from '../forge/looks.ts';\n", "import { FixedStep } from '../game/fixedStep.ts';\n"]
    {
        assert!(run("client/src/testground/testground.ts", text).is_empty(), "{text}");
    }
    assert_eq!(
        messages("client/src/game/game.ts", "import { COURSE } from '../testground/course.ts';\n"),
        ["game may not import testground"]
    );
    let started = "new Worker(new URL('../../testground/testgroundWorker.ts', import.meta.url), { type: 'module' });\n";
    assert!(run("client/src/page/testground/main.ts", started).is_empty());
    assert_eq!(messages("client/src/page/testground/panel.ts", started).len(), 1);
}

#[test]
fn every_script_extension_is_held_to_the_layers() {
    for path in ["client/src/rules/a.mts", "client/src/rules/a.tsx", "client/src/rules/a.mjs", "client/src/rules/a.cjs"]
    {
        assert_eq!(run(path, "import { frame } from '../game/frame.ts';\n").len(), 1, "{path}");
    }
    assert!(run("client/src/rules/a.test.mts", "import { test } from 'node:test';\n").is_empty());
}

#[test]
fn an_undeclared_client_folder_is_a_problem() {
    let said = messages("client/src/sound/mixer.ts", "export const quiet = 0;\n");
    assert_eq!(said.len(), 1);
    assert!(said[0].contains("not a declared layer"), "{said:?}");
}

#[test]
fn a_script_beside_the_layers_is_a_problem() {
    let said = messages("client/src/canvasSize.ts", "export const most = 8192;\n");
    assert_eq!(said.len(), 1);
    assert!(said[0].contains("beside the layers"), "{said:?}");
    assert!(run("client/index.html", "<script type=\"module\" src=\"/src/page/main.ts\"></script>").is_empty());
}

#[test]
fn node_modules_belong_to_tests_only() {
    assert_eq!(run("client/src/page/main.ts", "import fs from 'node:fs';\n").len(), 1);
    for named in ["fs/promises", "node:fs/promises", "zlib", "path/posix"] {
        let text = format!("import x from '{named}';\n");
        assert_eq!(run("client/src/game/a.mjs", &text).len(), 1, "{named}");
    }
    assert!(run("client/src/net/a.ts", "import x from 'flatbuffers/js/builder';\n").is_empty());
    assert_eq!(run("client/src/page/main.ts", "import path from 'path';\n").len(), 1);
    assert!(run("client/src/platform/messages.test.ts", "import { test } from 'node:test';\n").is_empty());
}

#[test]
fn every_module_node_builds_in_is_refused_by_its_bare_name() {
    let listed = std::process::Command::new("node")
        .args(["-p", "require('node:module').builtinModules.join(' ')"])
        .output()
        .expect("node runs");
    let names = String::from_utf8_lossy(&listed.stdout).into_owned();
    assert!(names.contains("assert"), "{names}");
    for name in names.split_whitespace() {
        let text = format!("import x from '{name}';\n");
        assert_eq!(run("client/src/page/main.ts", &text).len(), 1, "{name}");
    }
}

#[test]
fn webgl_is_refused() {
    let said = messages("client/src/gpu/start.ts", "const context = canvas.getContext('webgl2');\n");
    assert_eq!(said, ["the game draws with WebGPU only: no WebGL"]);
    assert!(run("client/src/gpu/start.ts", "const context = canvas.getContext('webgpu');\n").is_empty());
}

#[test]
fn webgl_is_refused_in_any_quote_or_name() {
    for case in [
        "const context = canvas.getContext(`webgl2`);\n",
        "const context = canvas.getContext('experimental-webgl');\n",
        "const kind = 'webgl';\n",
        "let held: WebGL2RenderingContext | null = null;\n",
        "let held: WebGLRenderingContext | null = null;\n",
        "// WebGL is never used here\n",
        "const context = canvas.getContext(('web' + 'gl2') as 'webgpu');\n",
        "const context = canvas.getContext('WEBGL');\n",
    ] {
        assert_eq!(run("client/src/gpu/start.ts", case).len(), 1, "{case}");
    }
}

#[test]
fn a_context_named_any_way_but_the_webgpu_literal_is_refused() {
    let wrapped = "const name =\n  'a long string' +\n  'web' +\n  'gl2';\n\
                   return canvas.getContext(name.slice(-6) as OffscreenRenderingContextId);\n";
    let said = run("client/src/gpu/fallback.ts", wrapped);
    assert_eq!(said.len(), 1, "a concatenation wrapped across lines");
    assert_eq!(said[0].line, Some(5));
    for case in [
        "const kind = 'web';\nreturn canvas.getContext(`${kind}gl2`);\n",
        "return canvas.getContext(kind);\n",
        "return canvas['getContext'](kind);\n",
        "return canvas.getContext (\n  kind,\n);\n",
        "return canvas.getContext('webgpu' + suffix);\n",
    ] {
        assert_eq!(run("client/src/gpu/fallback.ts", case).len(), 1, "{case}");
    }
}

#[test]
fn the_webgpu_context_named_plainly_passes() {
    for case in [
        "const context = canvas.getContext('webgpu');\n",
        "const context = canvas.getContext(\"webgpu\");\n",
        "const context = canvas.getContext(\n  'webgpu',\n);\n",
        "const context = canvas.getContext('web' + 'gpu');\n",
        "const fake = { getContext: (kind: string) => kind };\nforgetContext(kind);\n",
    ] {
        assert!(run("client/src/gpu/start.ts", case).is_empty(), "{case}");
    }
}

#[test]
fn relative_paths_resolve_against_the_importer() {
    assert_eq!(resolve("client/src/page/input.ts", "../platform/messages.ts"), "client/src/platform/messages.ts");
    assert_eq!(resolve("client/src/game/frame.ts", "./gpu/start.ts"), "client/src/game/gpu/start.ts");
}

#[test]
fn the_server_never_imports_the_client_by_any_form() {
    for case in [
        "import { messages } from '../../client/src/platform/messages.ts';\n",
        "export type { Messages } from '../../client/src/platform/messages.ts';\n",
        "const part = await import(`../../client/src/game/frame.ts`);\n",
    ] {
        let said = messages("server/accounts/routes.ts", case);
        assert_eq!(said, ["server code may not import client code: what both need goes in shared/"], "{case}");
    }
    assert_eq!(
        run("server/accounts/routes.test.ts", "import '../../client/src/page/main.ts';\n").len(),
        1,
        "tests too"
    );
}

#[test]
fn the_client_never_imports_the_server() {
    for (path, text) in [
        ("client/src/net/room.ts", "import { ROOM } from '../../../server/accounts/tickets.ts';\n"),
        ("client/src/platform/messages.test.ts", "import { handle } from '../../../server/accounts/api.ts';\n"),
        ("client/vite.helper.ts", "import '../server/worker.ts';\n"),
    ] {
        assert_eq!(
            messages(path, text),
            ["client code may not import server code: what both need goes in shared/"],
            "{path}"
        );
    }
}

#[test]
fn each_side_imports_its_own_code_and_packages() {
    assert!(
        run("server/accounts/routes.ts", "import { json } from './http.ts';\nimport x from 'wrangler';\n").is_empty()
    );
    assert!(run("server/rooms/host.ts", "import { redeem } from '../accounts/tickets.ts';\n").is_empty());
    assert!(run("server/accounts/api.test.ts", "import { test } from 'node:test';\n").is_empty());
    assert!(run("client/src/net/room.ts", "import { call } from '../platform/call.ts';\n").is_empty());
    assert!(
        run("vite.config.ts", "import x from './server/accounts/api.ts';\n").is_empty(),
        "the root is neither side"
    );
}

#[test]
fn shared_code_imports_neither_side() {
    for (text, side) in [
        ("import { frame } from '../../client/src/game/frame.ts';\n", "client"),
        ("import type { Tickets } from '../../server/accounts/worker.ts';\n", "server"),
    ] {
        let said = messages("shared/rooms/roomHost.ts", text);
        assert_eq!(said, [format!("shared code may not import {side} code: the client and the server both import it")]);
    }
    for text in [
        "import { CLOSES } from './closes.ts';\n",
        "import { PROTOCOL } from '../../generated/messages/ts/version.ts';\n",
        "import * as flatbuffers from 'flatbuffers';\n",
    ] {
        assert!(run("shared/rooms/roomHost.ts", text).is_empty(), "{text}");
    }
}

#[test]
fn both_sides_import_the_shared_code() {
    assert!(
        run("server/rooms/roomObject.ts", "import { RoomHost } from '../../shared/rooms/roomHost.ts';\n").is_empty()
    );
    assert!(
        run("client/src/room/soloRoom.ts", "import { RoomHost } from '../../../shared/rooms/roomHost.ts';\n")
            .is_empty()
    );
    assert!(run("client/src/page/main.ts", "import { CLOSES } from '../../../shared/rooms/closes.ts';\n").is_empty());
}

#[test]
fn shared_code_reaches_node_only_from_its_tests_and_their_aids() {
    let text = "import { readFileSync } from 'node:fs';\n";
    let said = messages("shared/rooms/roomDoor.ts", text);
    assert_eq!(said, ["shared code runs in the browser and the Workers: \"node:fs\" is Node's"]);
    assert!(run("shared/rooms/roomDoor.test.ts", text).is_empty());
    assert!(run("shared/rooms/roomWasmForTests.ts", text).is_empty());
    assert_eq!(run("client/src/room/roomWasmForTests.ts", text).len(), 1, "the client's aids are not tests");
}

#[test]
fn the_solo_room_imports_no_other_layer_and_only_the_game_starts_it() {
    assert_eq!(
        messages("client/src/room/soloRoom.ts", "import { join } from '../net/room.ts';\n"),
        ["room may not import net"]
    );
    let started = "const room = new Worker(new URL('../room/roomWorker.ts', import.meta.url), { type: 'module' });\n";
    assert!(run("client/src/game/gameWorker.ts", started).is_empty());
    assert_eq!(run("client/src/net/solo.ts", started).len(), 1);
}
