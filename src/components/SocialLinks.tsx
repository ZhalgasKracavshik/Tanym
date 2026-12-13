'use client';

/**
 * Ссылки на соцсети в профиле.
 *
 * Два режима в одном компоненте: чужой профиль показывает готовые
 * кнопки, свой — те же кнопки плюс «плюсик» для добавления и крестик
 * на каждой. Отдельный «режим редактирования» здесь был бы лишним
 * шагом: ссылок единицы, и правят их редко и по одной.
 */

import { useState } from 'react';
import {
  SOCIAL_PLATFORMS,
  normalizeSocialUrl,
  platformMeta,
  shortenUrl,
  type SocialLink,
  type SocialPlatform,
} from '@/lib/social';
import { Icon } from './Icon';
import { motion } from './motion';

/** Кнопка-ссылка на соцсеть. */
function LinkChip({ link }: { link: SocialLink }) {
  const meta = platformMeta(link.platform);

  return (
    <motion.span layout className="group relative inline-flex">
      <a
        href={link.url}
        target="_blank"
        /*
          noopener обязателен: без него открытая вкладка получает доступ
          к window.opener и может подменить нашу страницу. Ссылки здесь
          ведут куда угодно, поэтому доверять им нельзя.
        */
        rel="noopener noreferrer nofollow"
        title={shortenUrl(link.url)}
        className="inline-flex items-center gap-2 rounded-full bg-surface-2 py-1.5 pl-1.5 pr-4 text-sm font-semibold text-ink-2 transition-colors duration-150 hover:bg-line hover:text-ink"
      >
        <span
          className="flex h-7 w-7 items-center justify-center rounded-full text-white"
          style={{ backgroundColor: meta.color }}
        >
          <Icon name={meta.icon} size={15} />
        </span>
        {meta.title}
      </a>

    </motion.span>
  );
}

export function SocialLinks({
  links,
  editable = false,
  onChange,
}: {
  links: SocialLink[];
  editable?: boolean;
  onChange?: (links: SocialLink[]) => void;
}) {
  if (!editable) {
    if (links.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-2">
        {links.map((link) => (
          <LinkChip key={link.platform} link={link} />
        ))}
      </div>
    );
  }
  return <SocialLinksEditor links={links} onChange={onChange} />;
}

/**
 * Редактор в две части. Сверху — подключённые ссылки строками (адрес,
 * «изменить», «убрать»). Снизу — плитки сетей, которых ещё нет: нажал на
 * плитку, и над ней появляется строка ввода именно для этой сети. Так
 * шесть одинаковых «+ Добавить» не занимают пол-экрана, а заполненное
 * сразу отделено от пустого.
 */
function SocialLinksEditor({ links, onChange }: { links: SocialLink[]; onChange?: (links: SocialLink[]) => void }) {
  const [editing, setEditing] = useState<SocialPlatform | null>(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  function open(platform: SocialPlatform) {
    setEditing(platform);
    setUrl(links.find((item) => item.platform === platform)?.url ?? '');
    setError(null);
  }

  function save(platform: SocialPlatform) {
    if (!url.trim()) {
      setEditing(null);
      return;
    }
    const safe = normalizeSocialUrl(url);
    if (!safe) {
      setError('Проверьте адрес: нужна ссылка вида ' + platformMeta(platform).placeholder);
      return;
    }
    // Одна ссылка на площадку: вторая на ту же сеть ничего не добавляет.
    onChange?.([...links.filter((item) => item.platform !== platform), { platform, url: safe }]);
    setEditing(null);
    setUrl('');
    setError(null);
  }

  const connected = SOCIAL_PLATFORMS.filter((item) => links.some((link) => link.platform === item.id));
  const missing = SOCIAL_PLATFORMS.filter((item) => !links.some((link) => link.platform === item.id));

  const editor = (platform: SocialPlatform) => {
    const meta = platformMeta(platform);
    return (
      <div className="rounded-[var(--radius-control)] bg-surface-2 p-2">
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            save(platform);
          }}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-white" style={{ backgroundColor: meta.color }}>
            <Icon name={meta.icon} size={18} />
          </span>
          <input
            autoFocus
            value={url}
            inputMode="url"
            aria-label={meta.title}
            onChange={(event) => {
              setUrl(event.target.value);
              setError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setEditing(null);
            }}
            placeholder={meta.placeholder}
            className="h-10 min-w-0 flex-1 rounded-[10px] bg-surface px-3 text-sm text-ink outline-none ring-accent placeholder:text-ink-3 focus:ring-2"
          />
          <button type="submit" className="h-10 shrink-0 rounded-[10px] bg-marker px-4 text-sm font-bold text-on-marker">
            Готово
          </button>
          <button
            type="button"
            onClick={() => setEditing(null)}
            aria-label="Отмена"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-ink-3 hover:bg-line hover:text-ink"
          >
            <Icon name="close" size={15} />
          </button>
        </form>
        {error && <p className="px-1 pt-2 text-xs font-semibold text-hot">{error}</p>}
      </div>
    );
  };

  return (
    <div className="space-y-2">
      {connected.map((item) => {
        if (editing === item.id) return <div key={item.id}>{editor(item.id)}</div>;
        const link = links.find((entry) => entry.platform === item.id)!;
        return (
          <div key={item.id} className="flex items-center gap-3 rounded-[var(--radius-control)] bg-surface-2 p-2 pr-1.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-white" style={{ backgroundColor: item.color }}>
              <Icon name={item.icon} size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-ink">{item.title}</span>
              <span className="block truncate text-xs text-ink-3">{shortenUrl(link.url)}</span>
            </span>
            <button
              type="button"
              onClick={() => open(item.id)}
              aria-label={`Изменить ссылку ${item.title}`}
              className="flex h-9 w-9 items-center justify-center rounded-[10px] text-ink-3 transition-colors hover:bg-line hover:text-ink"
            >
              <Icon name="pencil" size={15} />
            </button>
            <button
              type="button"
              onClick={() => onChange?.(links.filter((entry) => entry.platform !== item.id))}
              aria-label={`Удалить ссылку ${item.title}`}
              className="flex h-9 w-9 items-center justify-center rounded-[10px] text-ink-3 transition-colors hover:bg-line hover:text-hot"
            >
              <Icon name="trash" size={15} />
            </button>
          </div>
        );
      })}

      {editing && missing.some((item) => item.id === editing) && editor(editing)}

      {missing.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {missing.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => open(item.id)}
              aria-pressed={editing === item.id}
              className={`group flex h-12 items-center gap-2.5 rounded-[var(--radius-control)] px-2 text-left text-sm font-semibold transition-colors ${
                editing === item.id ? 'bg-line text-ink' : 'bg-surface-2 text-ink-2 hover:bg-line hover:text-ink'
              }`}
            >
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] text-white opacity-80 transition-opacity group-hover:opacity-100"
                style={{ backgroundColor: item.color }}
              >
                <Icon name={item.icon} size={15} />
              </span>
              <span className="min-w-0 flex-1 truncate">{item.title}</span>
              <Icon name="plus" size={14} className="mr-1 text-ink-3" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
