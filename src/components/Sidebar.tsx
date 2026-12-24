import {
  Activity,
  BarChart2,
  BookOpen,
  Bot,
  Box,
  Calculator,
  Calendar,
  CandlestickChart,
  Crosshair,
  FlaskConical,
  LayoutDashboard,
  Layers,
  LogIn,
  LogOut,
  Radar,
  Radio,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import type { TranslationKey } from '../i18n/translations';
import type { PageId } from '../lib/types';
import { OsamaLogo } from './OsamaLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface NavGroup {
  labelKey: TranslationKey;
  items: { id: PageId; labelKey: TranslationKey; icon: typeof LayoutDashboard }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: 'nav.core',
    items: [
      { id: 'dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
      { id: 'live-chart', labelKey: 'nav.live-chart', icon: CandlestickChart },
      { id: 'signals', labelKey: 'nav.signals', icon: Radio },
      { id: 'scanner', labelKey: 'nav.scanner', icon: Radar },
    ],
  },
  {
    labelKey: 'nav.analysis',
    items: [
      { id: 'structure', labelKey: 'nav.structure', icon: Activity },
      { id: 'liquidity', labelKey: 'nav.liquidity', icon: Crosshair },
      { id: 'fvgs', labelKey: 'nav.fvgs', icon: Layers },
      { id: 'order-blocks', labelKey: 'nav.order-blocks', icon: Box },
      { id: 'ai-analyst', labelKey: 'nav.ai-analyst', icon: Bot },
    ],
  },
  {
    labelKey: 'nav.strategyRisk',
    items: [
      { id: 'risk', labelKey: 'nav.risk', icon: Calculator },
      { id: 'calendar', labelKey: 'nav.calendar', icon: Calendar },
      { id: 'backtesting', labelKey: 'nav.backtesting', icon: FlaskConical },
    ],
  },
  {
    labelKey: 'nav.desk',
    items: [
      { id: 'journal', labelKey: 'nav.journal', icon: BookOpen },
      { id: 'analytics', labelKey: 'nav.analytics', icon: BarChart2 },
      { id: 'settings', labelKey: 'nav.settings', icon: Settings },
    ],
  },
];

interface SidebarProps {
  activePage: PageId;
  onSelect: (page: PageId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenLogin: () => void;
}

export function Sidebar({ activePage, onSelect, mobileOpen, onCloseMobile, onOpenLogin }: SidebarProps) {
  const { user, logOut } = useAuth();
  const { t } = useLanguage();

  const content = (
    <div className="flex h-full flex-col bg-[#090B10] border-e border-[#1A202C]">
      <div className="flex items-center justify-between px-4 h-16 border-b border-[#1A202C]">
        <button
          type="button"
          onClick={() => {
            onSelect('dashboard');
            onCloseMobile();
          }}
          className="text-start whitespace-nowrap shrink-0"
        >
          <OsamaLogo subtitle={t('brand.subtitle')} />
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label={t('nav.closeMenu')}
          className="lg:hidden p-1.5 text-[#94A3B8] hover:text-[#E6EDF3]"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3.5 space-y-4" aria-label={t('nav.primaryNav')}>
        {NAV_GROUPS.map((group) => (
          <div key={group.labelKey} className="space-y-0.5">
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#556072]">
              {t(group.labelKey)}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(item.id);
                    onCloseMobile();
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#D4A843]/14 text-[#F5E6B8] border border-[#D4A843]/35'
                      : 'text-[#8C99AC] hover:text-[#E6EDF3] hover:bg-[#131720] border border-transparent'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#D4A843]' : 'text-[#5C687A]'}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{t(item.labelKey)}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-[#1A202C] p-3 space-y-2">
        <PWAInstallButton variant="sidebar" />
        {user ? (
          <div className="flex items-center justify-between gap-2 px-2 py-1.5">
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#E6EDF3] truncate">
                {user.displayName || t('nav.traderAccount')}
              </div>
              <div className="text-[11px] text-[#64748B] truncate">
                {t('nav.cloudSyncActive')}
              </div>
            </div>
            <button
              type="button"
              onClick={logOut}
              aria-label={t('nav.signOut')}
              className="p-2 rounded-md text-[#94A3B8] hover:text-[#E6EDF3] hover:bg-[#131720] transition-colors shrink-0"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenLogin}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#131720] hover:bg-[#1B2230] border border-[#232936] text-xs font-medium text-[#E6EDF3] transition-colors whitespace-nowrap"
          >
            <LogIn className="h-3.5 w-3.5 text-[#D4A843]" aria-hidden="true" />
            <span className="truncate">{t('nav.signInSync')}</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {content}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-68 max-w-[84vw] h-full z-10">{content}</aside>
        </div>
      )}
    </>
  );
}
