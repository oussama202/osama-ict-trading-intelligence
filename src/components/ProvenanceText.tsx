import { useLanguage } from '../context/LanguageContext';
import type { DataProvenance } from '../lib/types';

export function ProvenanceText({ provenance }: { provenance: DataProvenance | null }) {
  const { t } = useLanguage();

  if (!provenance) {
    return <span className="text-xs text-[#64748B]">{t('prov.connecting')}</span>;
  }

  const label =
    provenance.status === 'live'
      ? t('prov.live')
      : provenance.status === 'delayed'
        ? t('prov.delayed')
        : provenance.status === 'simulated'
          ? t('prov.simulated')
          : t('prov.unavailable');

  const color =
    provenance.status === 'live'
      ? 'text-[#10B981]'
      : provenance.status === 'delayed'
        ? 'text-[#D4A843]'
        : provenance.status === 'simulated'
          ? 'text-[#F59E0B]'
          : 'text-[#EF4444]';

  return (
    <span className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap" title={provenance.delayNote}>
      <span className={`font-medium ${color}`}>{label}</span>
      <span className="text-[#475569]" aria-hidden="true">·</span>
      <span className="text-[#94A3B8] truncate max-w-[240px]" dir="ltr">{provenance.provider}</span>
    </span>
  );
}
