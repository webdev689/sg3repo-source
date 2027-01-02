// Used by both the Union roster and the Social dialog, including the relay terminal.
export const inspectionStyle = `
:is(#pause,#unionHall) .soShowcase{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.95fr);gap:.45em;min-width:0}
:is(#pause,#unionHall) .soAllegiance{grid-column:1/-1;display:flex;align-items:center;gap:.75em;padding:.34em .95em;min-height:3.35em;background:linear-gradient(115deg,#233549,#101d2c);box-shadow:var(--raised);border:1px solid;border-color:var(--edge)}
:is(#pause,#unionHall) .soAllegiance svg.uhBadge{width:2.65em;flex:none}
:is(#pause,#unionHall) .soAllegiance span{margin-left:auto;color:var(--ice);font:1em Space}
:is(#pause,#unionHall) .soShowcase small{font:.81em var(--small);letter-spacing:.095em;color:var(--muted);text-transform:uppercase;margin:0}
:is(#pause,#unionHall) .soShowcase strong{font:1.15em/1.2 Space;color:var(--text);overflow-wrap:anywhere}
:is(#pause,#unionHall) .soShowcase em{color:var(--gold);font-style:normal}
:is(#pause,#unionHall) .soModel{display:grid;grid-template-rows:1fr auto;background:#081220;border:1px solid #43596d;box-shadow:var(--socket);min-width:0}
:is(#pause,#unionHall) .soStage{position:relative;display:grid;place-items:center;overflow:hidden;height:clamp(11em,30dvh,19em);color:var(--muted);background:
 linear-gradient(#a8c6da0b 1px,transparent 1px) center/2em 2em,
 linear-gradient(90deg,#a8c6da0b 1px,transparent 1px) center/2em 2em,
 radial-gradient(ellipse at 50% 49%,#37526a 0%,#132439 59%,#091522 95%)}
:is(#pause,#unionHall) .soStage canvas{display:block;position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none;filter:drop-shadow(0 .65em .55em #03081384)}
:is(#pause,#unionHall) .soStage canvas[data-actor]{image-rendering:pixelated}
:is(#pause,#unionHall) .soStage [hidden]{display:none}
:is(#pause,#unionHall) .soStage button[data-turn]{display:grid;place-items:center;position:absolute;top:50%;transform:translateY(-50%);width:max(30px,2.5em);height:max(44px,3.5em);min-width:0;padding:0;box-shadow:none;color:var(--ice);border:1px solid transparent;background:#09182978;clip-path:none}
:is(#pause,#unionHall) .soStage button[data-turn]:is(:hover,:focus-visible){border-color:var(--gold);color:var(--gold)}
:is(#pause,#unionHall) .soStage button[data-turn]:disabled{display:none}
:is(#pause,#unionHall) .soStage button[data-turn="-1"]{left:0}
:is(#pause,#unionHall) .soStage button[data-turn="1"]{right:0}
:is(#pause,#unionHall) .soStage button[data-turn] i{width:.7em;height:.7em;border:solid currentColor;border-width:2px 2px 0 0;transform:rotate(45deg)}
:is(#pause,#unionHall) .soStage button[data-turn="-1"] i{transform:rotate(-135deg)}
:is(#pause,#unionHall) .soCaption{display:flex;flex-wrap:wrap;align-items:center;gap:.18em .58em;padding:.58em .84em;border-top:1px solid #405569;background:#0d1c2a}
:is(#pause,#unionHall) .soCaption small{width:100%}
:is(#pause,#unionHall) .soCaption span{color:var(--gold);font:.94em Space}
@media(max-width:640px){
 :is(#pause,#unionHall) .soShowcase{grid-template-columns:minmax(0,1fr) minmax(0,1.3fr)}
 :is(#pause,#unionHall) .soAllegiance{gap:.48em;padding:.3em .46em}
 :is(#pause,#unionHall) .soStage{height:12em}
}
`;
