'use client';

import { History, Home, Package, Users } from 'lucide-react';
import type { TabId } from '@/types/shop';

interface BottomTabBarProps {
  activeTab: TabId;
  unpaidCount: number;
  lowStockCount: number;
  onChangeTab: (tab: TabId) => void;
}

export function BottomTabBar({
  activeTab,
  unpaidCount,
  lowStockCount,
  onChangeTab,
}: BottomTabBarProps) {
  const tabs: Array<{
    id: TabId;
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Accueil', icon: Home },
    {
      id: 'debts',
      label: 'Dettes',
      icon: Users,
      badge: unpaidCount,
    },
    {
      id: 'stock',
      label: 'Stock',
      icon: Package,
      badge: lowStockCount,
    },
    { id: 'history', label: 'Historique', icon: History },
  ];

  return (
    <nav
      aria-label="Navigation principale"
      className="pb-safe grid grid-cols-4 border-t border-[#23221f]/[0.09] bg-white/95 backdrop-blur-sm"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChangeTab(tab.id)}
            aria-current={active ? 'page' : undefined}
            className={`relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 transition ${
              active
                ? 'text-[#3D7A3E]'
                : 'text-[#23221f]/55 hover:text-[#23221f]'
            }`}
          >
            <div className="relative">
              <Icon className="h-[20px] w-[20px]" strokeWidth={active ? 2.4 : 1.9} />
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span className="absolute -right-2.5 -top-1.5 flex h-[16px] min-w-[16px] items-center justify-center rounded-sm bg-[#b42318] px-1 font-mono text-[10px] font-semibold leading-none text-white">
                  {tab.badge}
                </span>
              )}
            </div>
            <span
              className={`text-[11px] leading-tight ${
                active ? 'font-bold' : 'font-medium'
              }`}
            >
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
