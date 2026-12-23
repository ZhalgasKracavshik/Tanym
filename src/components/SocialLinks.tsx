'use client';

/**
 * Редактор ссылок на соцсети.
 *
 * Сверху то, что уже подключено: сеть, имя, «изменить», «убрать». Снизу
 * сети, которых ещё нет: нажал, и открылось поле именно этой сети. Ввести
 * можно имя, номер или ссылку, адрес соберётся сам (socialUrl). Как ссылки
 * видят другие, рисует SocialsCard.
 *
 * Открытое поле (edit) хранит сама форма: «Сохранить» без «Готово» не
 * должно терять набранное.
 */

import type { Dict } from '@/lib/i18n';
import { SOCIAL_PLATFORMS, platformMeta, platformTitle, socialHandle, withSocial, type SocialLink, type SocialPlatform } from '@/lib/social';
import { Icon } from './Icon';
import { useStore } from './StoreProvider';
import { Button, IconButton } from './ui';
import { TextField } from './ui/fields';

const TEXT: Dict<{
  done: string;
  cancel: string;
  edit: (name: string) => string;
  remove: (name: string) => string;
  add: (name: string) => string;
  hint: string;
  hintPhone: string;
  hintSite: string;
  bad: (name: string) => string;
  badPhone: string;
  badSite: string;
}> = {
  ru: {
    done: 'Готово',
    cancel: 'Отмена',
    edit: (name) => `Изменить: ${name}`,
    remove: (name) => `Убрать: ${name}`,
    add: (name) => `Добавить: ${name}`,
    hint: 'Имя в этой сети или ссылка.',
    hintPhone: 'Номер увидят все, кому открыт профиль.',
    hintSite: 'Свой сайт, блог или GitHub.',
    bad: (name) => `Нужно имя, например @username, или ссылка на ${name}.`,
    badPhone: 'Нужен номер с кодом страны или ссылка wa.me.',
    badSite: 'Нужен адрес сайта, например example.kz.',
  },
  kk: {
    done: 'Дайын',
    cancel: 'Болдырмау',
    edit: (name) => `Өзгерту: ${name}`,
    remove: (name) => `Алып тастау: ${name}`,
    add: (name) => `Қосу: ${name}`,
    hint: 'Осы желідегі атыңыз немесе сілтеме.',
    hintPhone: 'Нөмірді профиль ашық адамдардың бәрі көреді.',
    hintSite: 'Жеке сайт, блог немесе GitHub.',
    bad: (name) => `Аты керек, мысалы @username, немесе ${name} сілтемесі.`,
    badPhone: 'Ел коды бар нөмір немесе wa.me сілтемесі керек.',
    badSite: 'Сайт мекенжайы керек, мысалы example.kz.',
  },
  en: {
    done: 'Done',
    cancel: 'Cancel',
    edit: (name) => `Edit: ${name}`,
    remove: (name) => `Remove: ${name}`,
    add: (name) => `Add: ${name}`,
    hint: 'Your name there or a link.',
    hintPhone: 'Everyone who can open the profile sees the number.',
    hintSite: 'Your own site, blog or GitHub.',
    bad: (name) => `Enter a name such as @username or a link to ${name}.`,
    badPhone: 'Enter a number with the country code or a wa.me link.',
    badSite: 'Enter a site address, for example example.kz.',
  },
};

function Mark({ platform, size = 44 }: { platform: SocialPlatform; size?: number }) {
  const meta = platformMeta(platform);
  return (
    <span className="grid shrink-0 place-items-center rounded-[14px] bg-surface text-ink" style={{ width: size, height: size }}>
      <Icon name={meta.icon} size={Math.round(size * 0.46)} />
    </span>
  );
}

/** Поле, открытое сейчас. bad: набранное не похоже на адрес этой сети. */
export interface SocialEdit {
  platform: SocialPlatform;
  value: string;
  bad?: boolean;
}

export function SocialLinksEditor({
  links,
  onChange,
  edit,
  onEdit,
}: {
  links: SocialLink[];
  onChange: (links: SocialLink[]) => void;
  edit: SocialEdit | null;
  onEdit: (edit: SocialEdit | null) => void;
}) {
  const lang = useStore().state.language;
  const t = TEXT[lang];

  const linked = (platform: SocialPlatform) => links.find((link) => link.platform === platform);
  const missing = SOCIAL_PLATFORMS.filter((item) => !linked(item.id));

  /** Записать набранное; false — с ошибкой, поле остаётся открытым. */
  function commit(): boolean {
    if (!edit) return true;
    const next = withSocial(links, edit.platform, edit.value);
    if (!next) {
      onEdit({ ...edit, bad: true });
      return false;
    }
    if (next !== links) onChange(next);
    onEdit(null);
    return true;
  }

  function open(platform: SocialPlatform) {
    if (edit?.platform === platform || !commit()) return;
    const link = linked(platform);
    onEdit({ platform, value: link ? (platform === 'website' ? link.url : socialHandle(link)) : '' });
  }

  function remove(platform: SocialPlatform) {
    if (edit?.platform === platform) onEdit(null);
    onChange(links.filter((item) => item.platform !== platform));
  }

  const problem = (platform: SocialPlatform) =>
    platform === 'whatsapp' ? t.badPhone : platform === 'website' ? t.badSite : t.bad(platformTitle(platform, lang));

  const editor = ({ platform, value, bad }: SocialEdit) => (
    <form
      key={`edit-${platform}`}
      noValidate
      className="aj-rise rounded-[20px] bg-surface-2 p-3.5"
      onSubmit={(event) => {
        event.preventDefault();
        commit();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onEdit(null);
      }}
    >
      <TextField
        plain
        autoFocus
        label={
          <span className="inline-flex items-center gap-2.5">
            <Mark platform={platform} size={32} />
            {platformTitle(platform, lang)}
          </span>
        }
        hint={platform === 'whatsapp' ? t.hintPhone : platform === 'website' ? t.hintSite : t.hint}
        error={bad ? problem(platform) : null}
        value={value}
        onChange={(next) => onEdit({ platform, value: next })}
        inputMode={platform === 'whatsapp' ? 'tel' : platform === 'website' ? 'url' : 'text'}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        placeholder={platformMeta(platform).placeholder}
      />
      <div className="mt-3 flex gap-2">
        <Button type="submit" className="max-sm:flex-1">
          {t.done}
        </Button>
        <Button variant="ghost" onClick={() => onEdit(null)}>
          {t.cancel}
        </Button>
      </div>
    </form>
  );

  return (
    <div className="space-y-2">
      {links.map((link) => {
        if (edit?.platform === link.platform) return editor(edit);
        const title = platformTitle(link.platform, lang);
        return (
          <div key={link.platform} className="flex items-center gap-3 rounded-[20px] bg-surface-2 p-2 pr-1.5">
            <Mark platform={link.platform} />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold leading-snug text-ink">{title}</span>
              <span className="block truncate text-sm text-ink-3">{socialHandle(link)}</span>
            </span>
            <span className="flex shrink-0">
              <IconButton icon="pencil" iconSize={18} label={t.edit(title)} tip={false} onClick={() => open(link.platform)} />
              <IconButton icon="trash" iconSize={18} tone="danger" label={t.remove(title)} tip={false} onClick={() => remove(link.platform)} />
            </span>
          </div>
        );
      })}

      {edit && !linked(edit.platform) && editor(edit)}

      {missing.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {missing.map((item) => {
            const active = edit?.platform === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={t.add(platformTitle(item.id, lang))}
                aria-expanded={active}
                onClick={() => open(item.id)}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full pl-3.5 pr-3 text-[15px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  active ? 'bg-brand-soft text-brand-ink' : 'bg-surface-2 text-ink-2 hover:bg-line hover:text-ink'
                }`}
              >
                <Icon name={platformMeta(item.id).icon} size={18} className="shrink-0 text-ink" />
                {platformTitle(item.id, lang)}
                {!active && <Icon name="plus" size={16} className="shrink-0 text-ink-3" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
