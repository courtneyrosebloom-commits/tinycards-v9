import { useEffect, useState } from 'react';
import { Zap, Target, Brain, TrendingUp, CalendarClock } from 'lucide-react';
import type { Card, DailyStat, ProfileId } from '@/lib/types';
import { MAX_STRENGTH } from '@/lib/types';
import { getAllStats } from '@/lib/db';
import { masteryLevel } from '@/lib/srs';
import { LineChart, BarChart } from '@/components/Charts';

interface Props {
  cards: Card[];
  profile?: ProfileId;
  onDrill: () => void;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Cumulative "memorized" curve: cards at strength >= 3 (learning+), by first time they got there. */
function buildMemorizedSeries(stats: DailyStat[], cards: Card[]): { x: number; y: number; label: string }[] {
  const total = Math.max(cards.length, 1);
  const cum: { date: string; count: number }[] = [];
  let acc = 0;
  for (const s of stats) {
    acc += s.correct > 0 ? Math.min(s.correct, s.reviewed) : 0;
    cum.push({ date: s.date, count: acc });
  }
  if (cum.length === 0) return [];
  const maxCount = Math.max(acc, 1);
  return cum.map((c, i) => ({
    x: cum.length === 1 ? 0.5 : i / (cum.length - 1),
    y: Math.min(1, c.count / total),
    label: `${c.date}: ${c.count} cards learned (${Math.round((c.count / total) * 100)}%)`,
  }));
}

/** Learning rate: rolling accuracy over recent reviews (correct/reviewed per day). */
function buildAccuracySeries(stats: DailyStat[]): { x: number; y: number; label: string }[] {
  const pts = stats.filter((s) => s.reviewed > 0);
  if (pts.length === 0) return [];
  const win = 5;
  return pts.map((s, i) => {
    const slice = pts.slice(Math.max(0, i - win + 1), i + 1);
    const reviewed = slice.reduce((a, b) => a + b.reviewed, 0);
    const correct = slice.reduce((a, b) => a + b.correct, 0);
    return {
      x: pts.length === 1 ? 0.5 : i / (pts.length - 1),
      y: reviewed > 0 ? correct / reviewed : 0,
      label: `${s.date}: ${reviewed > 0 ? Math.round((correct / reviewed) * 100) : 0}% accuracy`,
    };
  });
}

export function StatsScreen({ cards, profile, onDrill }: Props) {
  const [stats, setStats] = useState<DailyStat[]>([]);
  useEffect(() => {
    let alive = true;
    getAllStats(profile).then((s) => {
      if (alive) setStats(s);
    });
    return () => {
      alive = false;
    };
  }, [profile]);

  const totalReviews = cards.reduce((s, c) => s + c.reviewCount, 0);
  const totalCorrect = cards.reduce((s, c) => s + c.correctCount, 0);
  const accuracy = totalReviews > 0 ? Math.round((totalCorrect / totalReviews) * 100) : 0;
  const weakest = [...cards].sort((a, b) => a.strength - b.strength).slice(0, 5);

  const levels = ['new', 'learning', 'familiar', 'mastered'] as const;
  const counts = levels.map((l) => cards.filter((c) => masteryLevel(c.strength) === l).length);

  // Active recall stats
  const seen = cards.filter((c) => c.reps > 0 || c.reviewCount > 0);
  const avgInterval = seen.length > 0 ? seen.reduce((a, c) => a + c.intervalDays, 0) / seen.length : 0;
  const avgEase = seen.length > 0 ? seen.reduce((a, c) => a + c.ease, 0) / seen.length : 2.5;
  const now = Date.now();
  const dueBuckets = [
    { label: 'today', min: -Infinity, max: now },
    { label: '1d', min: now, max: now + DAY_MS },
    { label: '3d', min: now + DAY_MS, max: now + 3 * DAY_MS },
    { label: '7d', min: now + 3 * DAY_MS, max: now + 7 * DAY_MS },
    { label: '14d', min: now + 7 * DAY_MS, max: now + 14 * DAY_MS },
    { label: '30d', min: now + 14 * DAY_MS, max: now + 30 * DAY_MS },
    { label: '30d+', min: now + 30 * DAY_MS, max: Infinity },
  ].map((b) => ({ label: b.label, value: cards.filter((c) => c.dueAt >= b.min && c.dueAt < b.max).length }));

  const memorizedPts = buildMemorizedSeries(stats, cards);
  const accuracyPts = buildAccuracySeries(stats);

  return (
    <div className="space-y-4 pb-6">
      <h2 className="text-xl font-extrabold text-slate-800 pt-2">Your progress</h2>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-3 text-center">
          <Target size={18} className="mx-auto text-brand-500 mb-1" />
          <div className="text-xl font-extrabold text-slate-800">{cards.length}</div>
          <div className="text-[10px] font-semibold text-slate-400 uppercase">Cards</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3 text-center">
          <Zap size={18} className="mx-auto text-amber-500 mb-1" />
          <div className="text-xl font-extrabold text-slate-800">{totalReviews}</div>
          <div className="text-[10px] font-semibold text-slate-400 uppercase">Reviews</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3 text-center">
          <Target size={18} className="mx-auto text-emerald-500 mb-1" />
          <div className="text-xl font-extrabold text-slate-800">{accuracy}%</div>
          <div className="text-[10px] font-semibold text-slate-400 uppercase">Accuracy</div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <h3 className="font-bold text-sm text-slate-700 mb-3">Mastery breakdown</h3>
        {levels.map((l, i) => {
          const colors = ['bg-slate-300', 'bg-rose-400', 'bg-amber-400', 'bg-emerald-400'];
          const pct = cards.length > 0 ? (counts[i] / cards.length) * 100 : 0;
          return (
            <div key={l} className="flex items-center gap-3 mb-2.5">
              <span className="text-xs font-semibold text-slate-500 w-20 capitalize">{l}</span>
              <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div className={`h-full ${colors[i]} rounded-full transition-all`} style={{ width: `${pct}%` }} />
              </div>
              <span className="text-xs font-bold text-slate-600 w-8 text-right">{counts[i]}</span>
            </div>
          );
        })}
      </div>

      {/* Cumulative cards memorized */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <h3 className="font-bold text-sm text-slate-700 flex items-center gap-2 mb-1">
          <Brain size={16} className="text-brand-500" /> Cards memorized over time
        </h3>
        <p className="text-xs text-slate-400 mb-2">Cumulative cards you've learned, day by day.</p>
        <LineChart points={memorizedPts} color="#0ea5e9" yLabel="Cumulative memorized cards" />
      </div>

      {/* Learning rate / accuracy curve */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <h3 className="font-bold text-sm text-slate-700 flex items-center gap-2 mb-1">
          <TrendingUp size={16} className="text-emerald-500" /> Learning rate
        </h3>
        <p className="text-xs text-slate-400 mb-2">Rolling accuracy over recent sessions — watch it plateau as answers stick.</p>
        <LineChart points={accuracyPts} color="#10b981" yLabel="Rolling accuracy" />
      </div>

      {/* Active recall stats */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <h3 className="font-bold text-sm text-slate-700 flex items-center gap-2 mb-3">
          <CalendarClock size={16} className="text-amber-500" /> Active recall & retention
        </h3>
        <div className="grid grid-cols-3 gap-2 text-center mb-3">
          <div className="bg-slate-50 rounded-xl py-2.5">
            <div className="text-lg font-extrabold text-slate-800">{avgInterval.toFixed(1)}</div>
            <div className="text-[10px] uppercase tracking-wide font-semibold text-slate-400">Avg interval (days)</div>
          </div>
          <div className="bg-slate-50 rounded-xl py-2.5">
            <div className="text-lg font-extrabold text-slate-800">{avgEase.toFixed(2)}</div>
            <div className="text-[10px] uppercase tracking-wide font-semibold text-slate-400">Avg ease</div>
          </div>
          <div className="bg-slate-50 rounded-xl py-2.5">
            <div className="text-lg font-extrabold text-slate-800">{dueBuckets[0].value}</div>
            <div className="text-[10px] uppercase tracking-wide font-semibold text-slate-400">Due today</div>
          </div>
        </div>
        <p className="text-xs text-slate-400 mb-2">Due-soon forecast — how many cards come back each window.</p>
        <BarChart bars={dueBuckets} color="#f59e0b" />
      </div>

      {weakest.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h3 className="font-bold text-sm text-slate-700 mb-3">Weakest cards</h3>
          <div className="space-y-2">
            {weakest.map((c) => (
              <div key={c.id} className="flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-700 truncate">{c.frontText || c.backText}</p>
                  <p className="text-xs text-slate-400">{c.deck}</p>
                </div>
                <div className="flex gap-0.5">
                  {Array.from({ length: MAX_STRENGTH }).map((_, i) => (
                    <div
                      key={i}
                      className={`w-2.5 h-4 rounded-sm ${
                        i < c.strength ? (c.strength >= 4 ? 'bg-emerald-400' : 'bg-amber-400') : 'bg-slate-100'
                      }`}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <button
            onClick={onDrill}
            className="mt-4 w-full bg-brand-500 active:bg-brand-600 text-white font-bold rounded-xl py-3 text-sm"
          >
            Drill weakest cards
          </button>
        </div>
      )}
    </div>
  );
}
