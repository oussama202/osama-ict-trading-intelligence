import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Trash2, Upload } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { ICT_STRATEGY_LIBRARY } from '../lib/ictStrategies';
import type { JournalEntry, SymbolId, Timeframe } from '../lib/types';

interface Props {
  entries: JournalEntry[];
  cloudSynced: boolean;
  onAdd: (entry: JournalEntry) => Promise<void>;
  onUpdate: (id: string, patch: Partial<JournalEntry>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  draftFromSignal: Partial<JournalEntry> | null;
  onClearDraft: () => void;
}

export function JournalPage({
  entries,
  cloudSynced,
  onAdd,
  onUpdate,
  onDelete,
  draftFromSignal,
  onClearDraft,
}: Props) {
  const { t, term } = useLanguage();
  const [symbol, setSymbol] = useState<SymbolId>(draftFromSignal?.symbol ?? 'XAUUSD');
  const [direction, setDirection] = useState<'LONG' | 'SHORT'>(draftFromSignal?.direction ?? 'LONG');
  const [timeframe, setTimeframe] = useState<Timeframe>(draftFromSignal?.timeframe ?? 'H1');
  const [setupTag, setSetupTag] = useState(draftFromSignal?.setupTag ?? 'ICT Silver Bullet');
  const [strategy, setStrategy] = useState(draftFromSignal?.strategy ?? 'ICT Silver Bullet');
  const [session, setSession] = useState(draftFromSignal?.session ?? 'London Kill Zone');
  const [setupScore, setSetupScore] = useState(
    draftFromSignal?.setupScore !== undefined && draftFromSignal?.setupScore !== null
      ? String(draftFromSignal.setupScore)
      : '',
  );
  const [entryPrice, setEntryPrice] = useState(String(draftFromSignal?.entryPrice ?? 2650));
  const [stopLoss, setStopLoss] = useState(String(draftFromSignal?.stopLoss ?? 2640));
  const [takeProfit, setTakeProfit] = useState(String(draftFromSignal?.takeProfit ?? 2675));
  const [lotSize, setLotSize] = useState(String(draftFromSignal?.lotSize ?? 0.1));
  const [status, setStatus] = useState<JournalEntry['status']>('OPEN');
  const [pnl, setPnl] = useState('');
  const [mistakes, setMistakes] = useState('');
  const [disciplineRating, setDisciplineRating] = useState('4');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string | null>(null);
  const [notes, setNotes] = useState(draftFromSignal?.notes ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | JournalEntry['status']>('ALL');

  const handleScreenshot = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      setFormError('Screenshot must be under 1.5 MB for local storage.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setScreenshotDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const ep = Number(entryPrice);
    const sl = Number(stopLoss);
    const tp = Number(takeProfit);
    const lots = Number(lotSize);
    if (!setupTag.trim()) {
      setFormError('Enter a setup tag before saving.');
      return;
    }
    if (!Number.isFinite(ep) || ep <= 0 || !Number.isFinite(sl) || sl <= 0 || !Number.isFinite(tp) || tp <= 0) {
      setFormError('Entry, stop loss, and take profit must be valid positive prices.');
      return;
    }
    if (!Number.isFinite(lots) || lots <= 0) {
      setFormError('Lot size must be greater than zero.');
      return;
    }
    const parsedPnl = pnl.trim() === '' ? null : Number(pnl);
    const riskDist = Math.abs(ep - sl);
    const rMult =
      parsedPnl !== null && Number.isFinite(parsedPnl) && riskDist > 0
        ? Math.round((parsedPnl / (riskDist * lots * 100)) * 100) / 100
        : null;
    const parsedScore = setupScore.trim() === '' ? null : Math.max(0, Math.min(100, Number(setupScore)));
    const parsedDisc = Math.max(1, Math.min(5, Number(disciplineRating) || 4));

    const entry: JournalEntry = {
      id: `trd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      symbol,
      direction,
      timeframe,
      setupTag: setupTag.trim().slice(0, 80),
      entryPrice: ep,
      stopLoss: sl,
      takeProfit: tp,
      exitPrice: null,
      lotSize: lots,
      status,
      pnl: parsedPnl !== null && Number.isFinite(parsedPnl) ? parsedPnl : null,
      rMultiple: rMult,
      notes: notes.trim().slice(0, 2000),
      strategy,
      session,
      setupScore: parsedScore,
      mistakes: mistakes.trim().slice(0, 400),
      disciplineRating: parsedDisc,
      screenshotDataUrl,
    };
    await onAdd(entry);
    setNotes('');
    setPnl('');
    setMistakes('');
    setScreenshotDataUrl(null);
    onClearDraft();
  };

  const closed = entries.filter((e) => e.status === 'WIN' || e.status === 'LOSS' || e.status === 'BREAKEVEN');
  const wins = closed.filter((e) => e.status === 'WIN').length;
  const winRate = closed.length > 0 ? (wins / closed.length) * 100 : 0;
  const netPnl = entries.reduce((acc, e) => acc + (e.pnl ?? 0), 0);
  const filtered = entries.filter((e) => (statusFilter === 'ALL' ? true : e.status === statusFilter));

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">{t('jrn.loggedTrades')}</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-[#E6EDF3] mt-1">{entries.length}</div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5">
            {cloudSynced ? t('jrn.cloudSynced') : t('jrn.localOnly')}
          </div>
        </div>
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">{t('jrn.winRate')}</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-[#D4A843] mt-1" dir="ltr">
            {winRate.toFixed(1)}%
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5" dir="ltr">
            {wins}W / {closed.length - wins}L-BE
          </div>
        </div>
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">{t('jrn.netPnl')}</div>
          <div className={`text-2xl font-mono font-semibold tabular-nums mt-1 ${netPnl >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`} dir="ltr">
            ${netPnl.toFixed(2)}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5">{t('jrn.acrossLogged')}</div>
        </div>
        <div className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-4">
          <div className="text-xs text-[#64748B]">{t('jrn.openPositions')}</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-[#E6EDF3] mt-1">
            {entries.filter((e) => e.status === 'OPEN').length}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5">{t('jrn.activePlans')}</div>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-4 bg-[#0D1017] border border-[#1E2633] rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#F5E6B8] mb-4">{t('jrn.logTrade')}</h2>
          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">{t('jrn.symbol')}</span>
                <select
                  dir="ltr"
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value as SymbolId)}
                  className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] text-[#E6EDF3]"
                >
                  <option value="XAUUSD">XAUUSD</option>
                  <option value="EURUSD">EURUSD</option>
                  <option value="GBPUSD">GBPUSD</option>
                  <option value="NAS100">NAS100</option>
                  <option value="BTCUSD">BTCUSD</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">{t('jrn.direction')}</span>
                <select
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as 'LONG' | 'SHORT')}
                  className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] text-[#E6EDF3]"
                >
                  <option value="LONG">{term('LONG')}</option>
                  <option value="SHORT">{term('SHORT')}</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">ICT Strategy</span>
                <select
                  value={strategy}
                  onChange={(e) => {
                    setStrategy(e.target.value);
                    setSetupTag(e.target.value);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#06070A] border border-[#232936] text-[#E6EDF3]"
                >
                  {ICT_STRATEGY_LIBRARY.map((m) => (
                    <option key={m.id} value={m.name}>{m.name}</option>
                  ))}
                  <option value="Discretionary ICT">Discretionary ICT</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">Session</span>
                <select
                  value={session}
                  onChange={(e) => setSession(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#06070A] border border-[#232936] text-[#E6EDF3]"
                >
                  <option value="Asian Session">Asian Session</option>
                  <option value="London Kill Zone">London Kill Zone</option>
                  <option value="New York AM Kill Zone">NY AM Kill Zone</option>
                  <option value="New York PM Session">NY PM Session</option>
                  <option value="London Close">London Close</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">{t('jrn.timeframe')}</span>
                <select
                  dir="ltr"
                  value={timeframe}
                  onChange={(e) => setTimeframe(e.target.value as Timeframe)}
                  className="w-full px-2 py-2 rounded-lg bg-[#06070A] border border-[#232936] text-[#E6EDF3]"
                >
                  {(['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1'] as Timeframe[]).map((tf) => (
                    <option key={tf} value={tf}>{tf}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">{t('jrn.lotSize')}</span>
                <input
                  type="number"
                  dir="ltr"
                  step={0.01}
                  min={0.01}
                  value={lotSize}
                  onChange={(e) => setLotSize(e.target.value)}
                  className="w-full px-2 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">Score (0–100)</span>
                <input
                  type="number"
                  dir="ltr"
                  min={0}
                  max={100}
                  value={setupScore}
                  onChange={(e) => setSetupScore(e.target.value)}
                  placeholder="85"
                  className="w-full px-2 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#D4A843]"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">{t('jrn.entry')}</span>
                <input
                  type="number"
                  dir="ltr"
                  step="any"
                  value={entryPrice}
                  onChange={(e) => setEntryPrice(e.target.value)}
                  className="w-full px-2 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">{t('jrn.sl')}</span>
                <input
                  type="number"
                  dir="ltr"
                  step="any"
                  value={stopLoss}
                  onChange={(e) => setStopLoss(e.target.value)}
                  className="w-full px-2 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#EF4444]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">{t('jrn.tp')}</span>
                <input
                  type="number"
                  dir="ltr"
                  step="any"
                  value={takeProfit}
                  onChange={(e) => setTakeProfit(e.target.value)}
                  className="w-full px-2 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#10B981]"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">{t('jrn.outcome')}</span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as JournalEntry['status'])}
                  className="w-full px-2 py-2 rounded-lg bg-[#06070A] border border-[#232936] text-[#E6EDF3]"
                >
                  <option value="OPEN">{term('OPEN')}</option>
                  <option value="WIN">{term('WIN')}</option>
                  <option value="LOSS">{term('LOSS')}</option>
                  <option value="BREAKEVEN">{term('BREAKEVEN')}</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">PnL ($)</span>
                <input
                  type="number"
                  dir="ltr"
                  step="any"
                  value={pnl}
                  onChange={(e) => setPnl(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-2 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#8C99AC]">Discipline (1–5)</span>
                <select
                  value={disciplineRating}
                  onChange={(e) => setDisciplineRating(e.target.value)}
                  className="w-full px-2 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
                >
                  <option value="5">5 / 5</option>
                  <option value="4">4 / 5</option>
                  <option value="3">3 / 5</option>
                  <option value="2">2 / 5</option>
                  <option value="1">1 / 5</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[#8C99AC]">Mistakes / Execution Friction</span>
              <input
                type="text"
                value={mistakes}
                onChange={(e) => setMistakes(e.target.value)}
                placeholder="e.g. Entered early before MSS close"
                className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] text-[#E6EDF3]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[#8C99AC]">{t('jrn.notes')}</span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('jrn.notesPlaceholder')}
                className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] text-[#E6EDF3] resize-none"
              />
            </label>

            <div className="space-y-1.5">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#131720] hover:bg-[#1C2332] border border-[#232936] cursor-pointer text-[#CBD5E1]">
                <Upload className="h-3.5 w-3.5 text-[#D4A843]" />
                <span>{screenshotDataUrl ? 'Replace Chart Screenshot' : 'Attach Chart Screenshot (Local)'}</span>
                <input type="file" accept="image/*" onChange={handleScreenshot} className="sr-only" />
              </label>
              {screenshotDataUrl && (
                <img
                  src={screenshotDataUrl}
                  alt="Attached trade setup screenshot preview"
                  className="w-full h-24 object-cover rounded-lg border border-[#1E2633]"
                />
              )}
            </div>

            {formError && <div className="text-[#FCA5A5] text-[11px]">{formError}</div>}

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-[#D4A843] text-[#06070A] font-semibold hover:bg-[#E1B95A]"
            >
              {t('jrn.saveBtn')}
            </button>
          </form>
        </section>

        <section className="xl:col-span-8 bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#E6EDF3]">{t('jrn.ledger')}</h2>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#06070A] rounded-lg border border-[#1E2633]">
              {(['ALL', 'OPEN', 'WIN', 'LOSS', 'BREAKEVEN'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors ${
                    statusFilter === s ? 'bg-[#D4A843] text-[#06070A]' : 'text-[#8C99AC] hover:text-[#E6EDF3]'
                  }`}
                >
                  {term(s)}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start border-collapse">
              <thead>
                <tr className="border-b border-[#1E2633] text-[#64748B]">
                  <th className="py-2 pe-3 font-medium text-start">Setup & Session</th>
                  <th className="py-2 px-3 font-medium text-start">{t('jrn.colSide')}</th>
                  <th className="py-2 px-3 font-medium text-end">{t('jrn.colLevels')}</th>
                  <th className="py-2 px-3 font-medium text-end">Disc / Score</th>
                  <th className="py-2 px-3 font-medium text-end">{t('jrn.colStatus')}</th>
                  <th className="py-2 px-3 font-medium text-end">{t('jrn.colPnl')}</th>
                  <th className="py-2 ps-3 font-medium text-end">{t('jrn.colAction')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A202C]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#64748B]">
                      {t('jrn.empty')}
                    </td>
                  </tr>
                ) : (
                  filtered.map((entry) => (
                    <tr key={entry.id} className="hover:bg-[#131720]/50">
                      <td className="py-3 pe-3">
                        <div className="font-medium text-[#E6EDF3]">
                          <span dir="ltr">{entry.symbol} {entry.timeframe}</span> · {entry.strategy || entry.setupTag}
                        </div>
                        <div className="text-[11px] text-[#64748B] mt-0.5 flex flex-wrap gap-2">
                          {entry.session && <span>{entry.session}</span>}
                          {entry.mistakes && <span className="text-[#F59E0B]">· {entry.mistakes}</span>}
                        </div>
                        {entry.screenshotDataUrl && (
                          <img
                            src={entry.screenshotDataUrl}
                            alt="Trade setup"
                            className="mt-1.5 h-10 w-16 object-cover rounded border border-[#232936]"
                          />
                        )}
                      </td>
                      <td className={`py-3 px-3 font-medium whitespace-nowrap ${entry.direction === 'LONG' ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
                        {term(entry.direction)} (<span dir="ltr">{entry.lotSize}</span>)
                      </td>
                      <td className="py-3 px-3 text-end font-mono tabular-nums text-[#CBD5E1] whitespace-nowrap" dir="ltr">
                        {entry.entryPrice} / {entry.stopLoss} / {entry.takeProfit}
                      </td>
                      <td className="py-3 px-3 text-end font-mono tabular-nums text-[#D4A843] whitespace-nowrap" dir="ltr">
                        {entry.disciplineRating ? `${entry.disciplineRating}/5` : '—'}
                        {entry.setupScore !== null && entry.setupScore !== undefined ? ` · ${entry.setupScore}` : ''}
                      </td>
                      <td className="py-3 px-3 text-end">
                        <select
                          aria-label={`Update status for ${entry.setupTag}`}
                          value={entry.status}
                          onChange={(e) => onUpdate(entry.id, { status: e.target.value as JournalEntry['status'] })}
                          className="bg-[#06070A] border border-[#232936] rounded px-2 py-1 text-[11px] text-[#E6EDF3]"
                        >
                          <option value="OPEN">{term('OPEN')}</option>
                          <option value="WIN">{term('WIN')}</option>
                          <option value="LOSS">{term('LOSS')}</option>
                          <option value="BREAKEVEN">{term('BREAKEVEN')}</option>
                        </select>
                      </td>
                      <td className={`py-3 px-3 text-end font-mono tabular-nums whitespace-nowrap ${(entry.pnl ?? 0) >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`} dir="ltr">
                        {entry.pnl !== null ? `$${entry.pnl.toFixed(2)}` : '—'}
                      </td>
                      <td className="py-3 ps-3 text-end">
                        <button
                          type="button"
                          onClick={() => onDelete(entry.id)}
                          aria-label={`Delete trade ${entry.setupTag}`}
                          className="p-1.5 text-[#64748B] hover:text-[#EF4444]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
