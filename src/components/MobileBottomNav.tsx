import { Bot, CandlestickChart, LayoutDashboard, Menu, Radio } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import type { TranslationKey } from '../i18n/translations';
import type { PageId } from '../lib/types';

interface Props {
  activePage: PageId;
  onSelect: (page: PageId) => void;
  onOpenMore: () => void;
}

const ITEMS: { id: PageId; labelKey: TranslationKey; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', labelKey: 'mobile.home', icon: LayoutDashboard },
  { id: 'live-chart', labelKey: 'mobile.chart', icon: CandlestickChart },
  { id: 'signals', labelKey: 'mobile.signals', icon: Radio },
  { id: 'ai-analyst', labelKey: 'mobile.ai', icon: Bot },
];

export function MobileBottomNav({ activePage, onSelect, onOpenMore }: Props) {
  const { t } = useLanguage();

  return (
    <nav
      aria-label={t('nav.primaryNav')}
      data-testid="mobile-bottom-nav"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0E131B]/95 backdrop-blur-md border-t border-[#1E2633] safe-bottom"
    >
      <div className="grid grid-cols-5 h-15">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                isActive ? 'text-[#F2CF7E]' : 'text-[#94A3B8] active:text-[#E6EDF3]'
              }`}
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                  isActive ? 'bg-[#D4A843]/16 text-[#D4A843]' : ''
                }`}
              >
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span className="truncate max-w-full px-1">{t(item.labelKey)}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenMore}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[#94A3B8] active:text-[#E6EDF3] transition-colors"
        >
          <span className="flex h-7 w-11 items-center justify-center rounded-full">
            <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <span className="truncate max-w-full px-1">{t('mobile.more')}</span>
        </button>
      </div>
    </nav>
  );
}
