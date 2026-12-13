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
    ] {
        assert_eq!(run("client/src/gpu/start.ts", case).len(), 1, "{case}");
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
        assert_eq!(
            said,
            ["server code may not import client code: what both need goes in a folder of its own"],
            "{case}"
        );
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
            ["client code may not import server code: what both need goes in a folder of its own"],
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
