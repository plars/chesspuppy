// Display names: shape rules and a profanity filter. Pure logic: no DOM, no storage, no network.
//
// shortcut: checked in the browser only, which is enough while nobody else sees names; once names are shown to
// other players, run the same check on the server (a Supabase function or constraint) too.

export const MIN = 2;
export const MAX = 24;

// Matched anywhere in the name, after it's lowercased, de-leeted and stripped to letters ("F.u_c-k" -> "fuck").
// Only words long or unusual enough not to hide inside ordinary names.
const ANYWHERE = [
  'fuck', 'fuk', 'fck', 'shit', 'cunt', 'bitch', 'bastard', 'asshole', 'arsehole', 'dickhead', 'motherf',
  'cock', 'pussy', 'penis', 'vagina', 'dildo', 'wank', 'jizz', 'cum', 'porn', 'boob', 'blowjob', 'handjob',
  'nigg', 'niga', 'fagg', 'faggot', 'retard', 'spic', 'chink', 'kike', 'tranny', 'dyke', 'whore', 'slut',
  'rape', 'rapist', 'nazi', 'hitler', 'kkk', 'pedo', 'molest', 'twat', 'bollock', 'bugger', 'piss', 'testic',
];
// Matched only as a whole word ("ass", but not "Cassandra" or "Bassett").
const WHOLE = ['ass', 'arse', 'dick', 'fag', 'tit', 'tits', 'nut', 'nuts', 'sex', 'anal', 'anus', 'hoe', 'ho',
  'damn', 'crap', 'poop', 'turd', 'coon', 'gook', 'jap', 'homo', 'lesbo', 'butt', 'prick', 'bum', 'wtf', 'stfu'];
// Ordinary words and names that contain a word from ANYWHERE.
const ALLOWED = ['scunthorpe', 'cocktail', 'cockatoo', 'cockerel', 'peacock', 'hancock', 'woodcock', 'cucumber',
  'circumstance', 'cumulus', 'document', 'accumulate', 'cumberland', 'cummings', 'grape', 'drape', 'therapist',
  'shiitake', 'spice', 'spick', 'hospice', 'pisstachio', 'pistachio', 'raper', 'scrape', 'skyscraper', 'trapeze',
  'snigger', 'cockburn', 'babcock', 'dickens', 'dickson', 'dickinson', 'titan', 'bassett'];

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '!': 'i', '|': 'i' };
const deleet = (s) => s.toLowerCase().replace(/[01345789@$!|]/g, (c) => LEET[c]);

/** Spaces trimmed and collapsed: the form a name is saved in. */
export const tidyName = (s) => String(s ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');

/** Whether the name contains a blocked word, however it's spelled or spaced out. */
export function isProfane(name) {
  const text = deleet(tidyName(name));
  const words = text.split(/[^a-z]+/).filter(Boolean);
  if (words.some((w) => WHOLE.includes(w))) return true;
  let joined = text.replace(/[^a-z]/g, '');
  // "fuuuck", "shiiit": letters repeated for effect
  const squeezed = joined.replace(/(.)\1+/g, '$1');
  for (const ok of ALLOWED) { joined = joined.replaceAll(ok, ' '); }
  const squeezedOk = ALLOWED.reduce((s, ok) => s.replaceAll(ok.replace(/(.)\1+/g, '$1'), ' '), squeezed);
  // the squeezed text is only checked for words without doubled letters: squeezed "kkk" or "boob" hit "Kasparov", "Bob"
  return ANYWHERE.some((bad) => joined.includes(bad) || (!/(.)\1/.test(bad) && squeezedOk.includes(bad)));
}

/** Why the name can't be used, or '' if it can. */
export function nameProblem(raw) {
  const name = tidyName(raw);
  if (name.length < MIN) return `Use at least ${MIN} characters.`;
  if (name.length > MAX) return `Use at most ${MAX} characters.`;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} '._-]*$/u.test(name)) return 'Use letters, numbers, spaces, and . _ - \' only, starting with a letter or number.';
  if (isProfane(name)) return 'Please choose a different name.';
  return '';
}
