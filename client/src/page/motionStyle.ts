import { UI_EXIT } from '../platform/uiMotion.ts';
import { controls } from './pageMotion.ts';
export const menuMotion = `
${controls('#stage :is(#skip,#loading)')}
#stage #loading{translate:none!important}
@media(prefers-reduced-motion:no-preference){
 :is(:is(#pause,#envoy) dialog,#unionHall):not(.opFilm):not([open]),:is(:is(#pause,#envoy) dialog,#unionHall):not(.opFilm):not([open])::backdrop{
  opacity:0;pointer-events:none;interactivity:inert;
  transition:opacity ${UI_EXIT}s ease-in,translate ${UI_EXIT}s ease-in,display ${UI_EXIT}s allow-discrete,overlay ${UI_EXIT}s allow-discrete
 }
 :is(:is(#pause,#envoy) dialog,#unionHall):not(.opFilm):not([open]){translate:0 6px}
}
@media(prefers-reduced-motion:reduce){
 #stage *,#stage *::before,#stage *::after,#stage dialog::backdrop{animation:none!important;transition:none!important}
}
body[data-steady] #stage *,body[data-steady] #stage *::before,body[data-steady] #stage *::after,body[data-steady] #stage dialog::backdrop,
#envoy[data-steady] *,#envoy[data-steady] dialog::backdrop{
 animation:none!important;transition:none!important
}
`;
