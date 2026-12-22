// Any emoji there is, with a search. The list is only loaded when someone opens it.
import { useEffect, useState } from 'preact/hooks';
import { EMOJI_CHOICES } from '../model/catalog';

type Group = [name: string, emojis: [emoji: string, name: string, words: string][]];
let loaded: Group[] | undefined;

/** The best matches first: the name starts with it, then a word in the name does, then one of its other words. */
export function searchEmojis(groups: Group[], text: string): string[] {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const find = (test: (own: string, all: string) => number) => {
    const hits: [number, number, string][] = [];
    let i = 0;
    for (const [, emojis] of groups) {
      for (const [emoji, name, extra] of emojis) {
        const own = ` ${name.toLowerCase()}`;
        const score = test(own, `${own} ${extra.toLowerCase()}`);
        if (score) hits.push([score, i, emoji]);
        i++;
      }
    }
    return hits.sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((h) => h[2]);
  };
  const starts = find((own, all) => {
    if (!words.every((w) => all.includes(` ${w}`))) return 0;
    return words.every((w) => own.includes(` ${w}`)) ? (own.startsWith(` ${words[0]}`) ? 3 : 2) : 1;
  });
  // Only when no word begins like that: somewhere inside one.
  return starts.length ? starts : find((_, all) => (words.every((w) => all.includes(w)) ? 1 : 0));
}

export function EmojiPicker({ value, onPick }: { value: string; onPick: (emoji: string) => void }) {
  const [groups, setGroups] = useState<Group[] | undefined>(loaded);
  const [text, setText] = useState('');
  const [all, setAll] = useState(false);
  const wanted = all || !!text.trim();
  useEffect(() => {
    if (!wanted || groups) return;
    void import('../model/emojis.json').then((m) => setGroups((loaded = m.default as unknown as Group[])));
  }, [wanted]);
  const grid = (list: string[]) => <div class="emojigrid">{list.map((e) => <button type="button" key={e} class={e === value ? 'on' : ''} onClick={() => onPick(e)}>{e}</button>)}</div>;
  const found = groups && text.trim() ? searchEmojis(groups, text).slice(0, 120) : undefined;
  return (
    <div class="emojis">
      <div class="row" style={{ flexWrap: 'nowrap' }}>
        <input class="field" style={{ flex: 1 }} type="search" placeholder="Search every emoji" aria-label="Search every emoji" value={text}
          onInput={(e) => setText((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), found?.[0] && onPick(found[0]))} />
        {!text.trim() && <button type="button" class="btn" onClick={() => setAll(!all)}>{all ? 'Favourites' : 'Show all'}</button>}
      </div>
      <div class="emojiscroll">
        {found ? (found.length ? grid(found) : <div class="muted" style={{ padding: '10px 2px' }}>Nothing matches that.</div>)
          : all && groups ? groups.map(([name, list]) => <div key={name}><div class="label" style={{ margin: '10px 2px 6px' }}>{name}</div>{grid(list.map((e) => e[0]))}</div>)
            : grid(EMOJI_CHOICES.includes(value) ? EMOJI_CHOICES : [value, ...EMOJI_CHOICES])}
      </div>
    </div>
  );
}
