import { UI_EXIT } from '../platform/uiMotion.ts';
import { controls } from './pageMotion.ts';
export const menuMotion = `
${controls('#stage :is(#skip,#practice button,#loading)')}
@media(prefers-reduced-motion:no-preference){
 :is(#pause,#envoy) dialog:not(.opFilm):not([open]),:is(#pause,#envoy) dialog:not(.opFilm):not([open])::backdrop{
  opacity:0;pointer-events:none;interactivity:inert;
  transition:opacity ${UI_EXIT}s ease-in,translate ${UI_EXIT}s ease-in,display ${UI_EXIT}s allow-discrete,overlay ${UI_EXIT}s allow-discrete
 }
 :is(#pause,#envoy) dialog:not(.opFilm):not([open]){translate:0 6px}
}
body[data-steady] #stage *,body[data-steady] #stage dialog::backdrop,
#envoy[data-steady] *,#envoy[data-steady] dialog::backdrop{
 animation:none!important;transition:none!important
}
`;
