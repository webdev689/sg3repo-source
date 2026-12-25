use super::{calls, exporter, problem_in};

const DRAWS: &str = "
@vertex fn place(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  let start = vec2f(f32(index), 0.0);
  return vec4f(start, 0.0, 1.0);
}
@fragment fn paint() -> @location(0) vec4f { return vec4f(1.0); }
";

#[test]
fn a_sound_shader_passes() {
    assert_eq!(problem_in("draws.wgsl", DRAWS), None);
}

#[test]
fn a_reserved_word_fails_and_says_where() {
    let broken = DRAWS.replace("let start", "let from").replace("vec4f(start", "vec4f(from");
    let problem = problem_in("bolts.wgsl", &broken).unwrap_or_default();
    assert!(problem.contains("bolts.wgsl:3"), "{problem}");
    assert!(problem.contains("from"), "{problem}");
}

#[test]
fn a_type_error_fails_validation() {
    let broken = DRAWS.replace("vec4f(1.0)", "vec3f(1.0)");
    assert!(problem_in("paint.wgsl", &broken).is_some());
}

#[test]
fn a_missing_function_fails() {
    let broken = DRAWS.replace("return vec4f(1.0);", "return glow();");
    assert!(problem_in("paint.wgsl", &broken).is_some_and(|problem| problem.contains("glow")));
}

#[test]
fn a_shader_refused_once_its_pipelines_constants_are_filled_in_fails() {
    let shader = "
override mode: i32;
fn soft(p: vec2f) -> f32 {
  let a = vec2f(0.5, 0.25) * 2.0;
  let b = vec2f(-a.y, a.x);
  return dot(p, a) + dot(p, b);
}
@fragment fn paint() -> @location(0) vec4f { return vec4f(soft(vec2f(1.0)) * f32(mode)); }
";
    let problem = problem_in("soft.wgsl", shader).unwrap_or_default();
    assert!(problem.contains("`paint`") && problem.contains("let a = "), "{problem}");
    let constant = shader.replace("let a", "const a").replace("let b", "const b");
    assert_eq!(problem_in("soft.wgsl", &constant), None);
}

#[test]
fn a_bitwise_operator_mixed_unparenthesised_fails_as_tint_fails_it() {
    let hashed = |expression: &str| {
        DRAWS.replace(
            "return vec4f(1.0);",
            &format!("let a = 3u; let b = 5u; let h = {expression}; return vec4f(f32(h));"),
        )
    };
    let problem = problem_in("meadow.wgsl", &hashed("a * 7u ^ b * 9u ^ 1u")).unwrap_or_default();
    assert!(problem.contains("meadow.wgsl:6") && problem.contains("`^`") && problem.contains("`*`"), "{problem}");
    for mixed in [
        "a & b | 1u",
        "a << 2u + b",
        "a + b >> 1u",
        "a << 1u << b",
        "a & b == 1u",
        "a | b & 1u",
        "u32(a < b + 1u << 2u)",
    ] {
        assert!(problem_in("meadow.wgsl", &hashed(mixed)).is_some(), "{mixed}");
    }
    for sound in [
        "(a * 7u) ^ (b * 9u) ^ 1u",
        "a ^ b ^ 1u",
        "(a << 2u) + b",
        "u32(a << 1u < b)",
        "a & b",
        "~a & b",
        "u32(a << 1u < b + 1u)",
    ] {
        assert_eq!(problem_in("meadow.wgsl", &hashed(sound)), None, "{sound}");
    }
}

#[test]
fn template_lists_unary_operators_and_comments_are_not_taken_for_operators() {
    let shader = "
// a ^ b * c, said in a comment
var<private> table: array<vec4<f32>, 2>;
fn pick(index: u32, held: ptr<function, array<u32, 4>>) -> u32 { return (*held)[index & 3u] | 1u; }
@fragment fn paint() -> @location(0) vec4f {
  var held = array<u32, 4>(1u, 2u, 3u, 4u);
  let first = pick(0u, &held) >> 1u;
  let near = -table[0].x * 2.0;
  return vec4f(f32(first) + near, 0.0, 0.0, 1.0);
}
";
    assert_eq!(problem_in("pick.wgsl", shader), None);
}

#[test]
fn a_calls_code_is_read_wherever_its_key_stands_and_across_lines() {
    let text = "device.createShaderModule({ code: SKY });
device.createShaderModule({ label: 'sea, at night', code: SEA });
device.createShaderModule({
  label: 'ground',
  code: GROUND,
});";
    assert_eq!(calls(text), [(1, Ok("SKY")), (2, Ok("SEA")), (3, Ok("GROUND"))]);
}

#[test]
fn a_call_whose_code_this_cannot_read_is_a_problem_never_passed_over() {
    let text = "device.createShaderModule(descriptor);
device.createShaderModule({ code: `${HEAD}${BODY}` });
device.createShaderModule({ label: 'none' });
device.createShaderModule({ code: made() });
device.createShaderModule({ code: SEA[kind] });";
    let found: Vec<(usize, bool)> = calls(text).into_iter().map(|(line, code)| (line, code.is_err())).collect();
    assert_eq!(found, [(1, true), (2, true), (3, true), (4, true), (5, true)]);
}

#[test]
fn a_stand_in_that_only_names_the_method_is_no_call() {
    assert_eq!(calls("const device = { createShaderModule: () => ({}) };"), []);
    assert_eq!(calls("device.recreateShaderModule({ code: SKY });"), []);
}

#[test]
fn a_shader_is_read_where_it_is_exported_or_imported_from() {
    let file = "client/src/gpu/sky.ts";
    assert_eq!(exporter(file, "export const SKY = `…`;", "SKY").as_deref(), Some(file));
    let imported = "import {\n  SEA_FLOATS,\n  SEA,\n} from './seaShader.ts';\nimport { SKYLINE } from './a.ts';";
    assert_eq!(exporter(file, imported, "SEA").as_deref(), Some("client/src/gpu/seaShader.ts"));
    assert_eq!(exporter(file, imported, "SKY"), None);
    assert_eq!(exporter(file, "const SKY = `…`;\nexport const SKYLINE = 1;", "SKY"), None);
}
