'use client';

/**
 * Меню действий у кнопки: редкие и опасные действия не лежат на виду.
 *
 * Обёртка над Radix DropdownMenu: фокус, стрелки, Escape и нажатие вне меню
 * работают сами. Кнопка-триггер передаётся как children.
 *
 * Внутри шторки меню открывается в самой шторке: всё, что лежит в body, под
 * модальным <dialog> не нажимается.
 */

import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useRef, useState, type ReactElement } from 'react';
import { Icon, type IconName } from '@/components/Icon';

export interface MenuAction {
  icon: IconName;
  label: string;
  onSelect: () => void;
  danger?: boolean;
}

export function Menu({ children, actions, align = 'end' }: { children: ReactElement; actions: MenuAction[]; align?: 'start' | 'center' | 'end' }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  return (
    <DropdownMenu.Root modal={false} onOpenChange={(open) => open && setHost(trigger.current?.closest('dialog') ?? null)}>
      <DropdownMenu.Trigger asChild ref={trigger}>
        {children}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal container={host}>
        <DropdownMenu.Content
          align={align}
          sideOffset={8}
          collisionPadding={16}
          className="aj-popover z-[70] min-w-56 origin-(--radix-dropdown-menu-content-transform-origin) rounded-[22px] bg-raised p-1.5"
        >
          {actions.map((action) => (
            <DropdownMenu.Item
              key={action.label}
              onSelect={action.onSelect}
              className={`flex min-h-12 cursor-pointer select-none items-center gap-3 rounded-2xl px-3 text-[15px] font-semibold outline-none ${
                action.danger ? 'text-hot data-[highlighted]:bg-hot-soft' : 'text-ink data-[highlighted]:bg-surface-2'
              }`}
            >
              <Icon name={action.icon} size={19} className={action.danger ? '' : 'text-brand-ink'} />
              {action.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
