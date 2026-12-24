'use client';

/**
 * Меню у кнопки. `Menu` — редкие и опасные действия, которые не лежат на виду.
 * `ChoiceMenu` — выбор одного из нескольких, когда ряду кнопок нет места: у
 * выбранного галочка.
 *
 * Обёртка над Radix DropdownMenu: фокус, стрелки, Escape и нажатие вне меню
 * работают сами. Кнопка-триггер передаётся как children.
 *
 * Внутри шторки меню открывается в самой шторке: всё, что лежит в body, под
 * модальным <dialog> не нажимается.
 */

import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Icon, type IconName } from '@/components/Icon';

type Align = 'start' | 'center' | 'end';

export interface MenuAction {
  icon: IconName;
  label: string;
  onSelect: () => void;
  danger?: boolean;
}

const ITEM = 'flex min-h-12 cursor-pointer select-none items-center gap-3 rounded-2xl px-3 text-[15px] font-semibold outline-none';

function Popover({ trigger, align, className = '', children }: { trigger: ReactElement; align: Align; className?: string; children: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  return (
    <DropdownMenu.Root modal={false} onOpenChange={(open) => open && setHost(button.current?.closest('dialog') ?? null)}>
      <DropdownMenu.Trigger asChild ref={button}>
        {trigger}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal container={host}>
        <DropdownMenu.Content
          align={align}
          sideOffset={8}
          collisionPadding={16}
          className={`aj-popover z-[70] origin-(--radix-dropdown-menu-content-transform-origin) rounded-[22px] bg-raised p-1.5 ${className}`}
        >
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function Menu({ children, actions, align = 'end' }: { children: ReactElement; actions: MenuAction[]; align?: Align }) {
  return (
    <Popover trigger={children} align={align} className="min-w-56">
      {actions.map((action) => (
        <DropdownMenu.Item
          key={action.label}
          onSelect={action.onSelect}
          className={`${ITEM} ${action.danger ? 'text-hot data-[highlighted]:bg-hot-soft' : 'text-ink data-[highlighted]:bg-surface-2'}`}
        >
          <Icon name={action.icon} size={19} className={action.danger ? '' : 'text-brand-ink'} />
          {action.label}
        </DropdownMenu.Item>
      ))}
    </Popover>
  );
}

export function ChoiceMenu<T extends string>({
  children,
  value,
  onChange,
  options,
  label,
  align = 'start',
}: {
  children: ReactElement;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  /** Что здесь выбирают: читает программа чтения с экрана. */
  label: string;
  align?: Align;
}) {
  return (
    <Popover trigger={children} align={align} className="min-w-44">
      <DropdownMenu.RadioGroup aria-label={label} value={value} onValueChange={(next) => onChange(next as T)}>
        {options.map((option) => (
          <DropdownMenu.RadioItem
            key={option.value}
            value={option.value}
            className={`${ITEM} justify-between text-ink data-[highlighted]:bg-surface-2 data-[state=checked]:text-brand-ink`}
          >
            {option.label}
            <DropdownMenu.ItemIndicator>
              <Icon name="check" size={18} strokeWidth={2.6} />
            </DropdownMenu.ItemIndicator>
          </DropdownMenu.RadioItem>
        ))}
      </DropdownMenu.RadioGroup>
    </Popover>
  );
}
