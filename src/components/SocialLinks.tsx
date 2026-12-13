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
 * Редактор: все площадки списком, как «Подключённые аккаунты» в
 * настройках Linear или Vercel. Строка без ссылки — кнопка «Добавить»,
 * которая раскрывает поле прямо в этой строке; строка со ссылкой
 * показывает адрес и «Убрать». Не нужно сначала выбирать сеть в
 * отдельной панели, а потом вспоминать, куда вставлять ссылку.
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

  return (
    <ul className="overflow-hidden rounded-[var(--radius-control)] bg-surface-2">
      {SOCIAL_PLATFORMS.map((item, index) => {
        const link = links.find((entry) => entry.platform === item.id);
        const isEditing = editing === item.id;
        return (
          <li key={item.id} className={index > 0 ? 'border-t border-surface' : ''}>
            <div className="flex min-h-[56px] items-center gap-3 px-3 py-2">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-white"
                style={{ backgroundColor: item.color }}
              >
                <Icon name={item.icon} size={17} />
              </span>
              {isEditing ? (
                <form
                  className="flex min-w-0 flex-1 items-center gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    save(item.id);
                  }}
                >
                  <input
                    autoFocus
                    value={url}
                    inputMode="url"
                    aria-label={item.title}
                    onChange={(event) => {
                      setUrl(event.target.value);
                      setError(null);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') setEditing(null);
                    }}
                    placeholder={item.placeholder}
                    className="h-10 min-w-0 flex-1 rounded-[10px] bg-surface px-3 text-sm text-ink outline-none ring-accent placeholder:text-ink-3 focus:ring-2"
                  />
                  <button type="submit" className="h-10 shrink-0 rounded-[10px] bg-marker px-4 text-sm font-bold text-on-marker">
                    Готово
                  </button>
                </form>
              ) : (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink">{item.title}</span>
                    {link && <span className="block truncate text-xs text-ink-3">{shortenUrl(link.url)}</span>}
                  </span>
                  {link ? (
                    <span className="flex shrink-0 items-center gap-1">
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
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => open(item.id)}
                      className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[10px] px-3 text-sm font-semibold text-ink-2 transition-colors hover:bg-line hover:text-ink"
                    >
                      <Icon name="plus" size={14} />
                      Добавить
                    </button>
                  )}
                </>
              )}
            </div>
            {isEditing && error && <p className="px-3 pb-3 pl-[60px] text-xs font-semibold text-hot">{error}</p>}
          </li>
        );
      })}
    </ul>
  );
}
