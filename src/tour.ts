// How a screen arrives: pushed from the side, rising as a sheet or as the camera, or at once, as a tab does.
type Kind = 'modal' | 'sheet' | 'push' | 'tab';
export type Tone = 'canvas' | 'orange' | 'tint' | 'night';
export interface Step {
  /** the app screen: src/assets/screens/<name>-<language>.webp, with its lifting parts in src/pieces.ts */
  name: string;
  /** its caption: the store headline it shares, T[lang].steps[at - 1] in src/translations.ts (0: the page's headline) */
  at: number;
  tone: Tone;
  kind?: Kind;
  /** the step whose screen this one is shown over, as the app would */
  over?: number;
  /** Where the part that moves begins, in % of the screen height: under the status bar, or the top of the sheet. A
   *  screen that covers everything (the camera) moves whole. */
  cut?: number;
}
// The tour is one visit to the app, so that every screen arrives the way it would on a phone: the city sheet rises
// over Home (its picture is drawn over Home), then the filter sheet; applying it opens the search results, with the
// alert for that saved search; the white Mercedes there opens, then the chat with its seller, then his profile, and the
// camera covers everything.
export const STEPS: Step[] = [
  { name: '01-home', at: 0, tone: 'canvas' },
  { name: '08-cities', at: 7, kind: 'sheet', over: 0, tone: 'canvas', cut: 7.7 },
  { name: '03-filters', at: 2, kind: 'sheet', over: 0, tone: 'canvas', cut: 7.5 },
  { name: '09-results', at: 5, kind: 'tab', tone: 'canvas', cut: 5.9 },
  { name: '05-listing', at: 4, kind: 'push', over: 3, tone: 'canvas', cut: 5.9 },
  { name: '10-chat', at: 3, kind: 'push', over: 4, tone: 'canvas', cut: 5.9 },
  { name: '11-seller', at: 6, kind: 'push', over: 5, tone: 'canvas', cut: 5.9 },
  { name: '02-sell', at: 1, kind: 'modal', over: 6, tone: 'canvas' },
];
