// Tags on tasks and list items (Tags.swift).
import { useState } from 'preact/hooks';
import { store } from '../model/store';
import { cleanTags } from '../model/types';
import { IconX } from './icons';

/** Every tag keeps its own hue, worked out from its name, so it's the same on the iPhone. */
export function tagHue(tag: string): number {
  let h = 0;
  for (const c of tag.toLowerCase()) h = (h * 31 + c.codePointAt(0)!) % 360;
  return h;
}

export const Tag = ({ name, onRemove }: { name: string; onRemove?: () => void }) => (
  <span class="tag" style={{ '--hue': tagHue(name) }}>
    #{name}
    {onRemove && <button type="button" aria-label={`Remove tag ${name}`} onClick={onRemove}><IconX size={9} /></button>}
  </span>
);

export function TagsField({ tags, onTags }: { tags: string[]; onTags: (tags: string[]) => void }) {
  const [text, setText] = useState('');
  const add = (name: string) => (onTags(cleanTags([...tags, name])), setText(''));
  const typed = text.replace(/^#/, '').trim().toLowerCase();
  const known = store.tags.filter((t) => !tags.some((x) => x.toLowerCase() === t.toLowerCase()) && (!typed || t.toLowerCase().includes(typed))).slice(0, 6);
  return (
    <div class="tagsfield">
      <div class="tagrow">
        {tags.map((t) => <Tag key={t} name={t} onRemove={() => onTags(tags.filter((x) => x !== t))} />)}
        <input value={text} placeholder={tags.length ? 'Add another tag' : 'Add a tag, like work or home'} aria-label="Add a tag" onInput={(e) => {
          const v = (e.target as HTMLInputElement).value;
          if (/[,;]$/.test(v) && v.trim().length > 1) add(v.slice(0, -1));
          else setText(v);
        }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && text.trim()) {
              e.preventDefault();
              add(text);
            } else if (e.key === 'Backspace' && !text && tags.length) onTags(tags.slice(0, -1));
          }}
          onBlur={() => text.trim() && add(text)} />
      </div>
      {known.length > 0 && (
        <div class="row tagideas">
          {known.map((t) => <button type="button" key={t} class="tag idea" style={{ '--hue': tagHue(t) }} onMouseDown={(e) => e.preventDefault()} onClick={() => add(t)}>+ {t}</button>)}
        </div>
      )}
    </div>
  );
}
