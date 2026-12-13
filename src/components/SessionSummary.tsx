import { Check, RotateCcw, Zap, Flame, Trophy, Target, Layers } from 'lucide-react';
import { Sparkles } from '@/components/Sparkles';

export interface SummaryData {
  correct: number;
  done: number;
  xp: number;
  streak: number;
  mastered: number;
  cards: number;
  deckTitle: string;
}

interface Props {
  summary: SummaryData;
  onNextSession: () => void;
  onBackToDecks: () => void;
}

export function SessionSummary({ summary, onNextSession, onBackToDecks }: Props) {
  const accuracy = summary.done > 0 ? Math.round((summary.correct / summary.done) * 100) : 0;
  const great = accuracy >= 80;

  return (
    <div className="min-h-screen bg-brand-50 flex flex-col items-center justify-center p-6 text-center">
      <Sparkles />
      <div className="bg-white rounded-3xl shadow-xl p-8 w-full max-w-sm summary-card-enter">
        <div
          className={`w-20 h-20 mx-auto rounded-full flex items-center justify-center mb-4 ${
            great ? 'bg-emerald-100' : 'bg-brand-50'
          }`}
        >
          {great ? <Trophy size={40} className="text-emerald-500" /> : <Check size={40} className="text-brand-500" />}
        </div>
        <h2 className="text-2xl font-extrabold text-slate-800">Session complete!</h2>
        <p className="text-slate-500 mt-1 flex items-center justify-center gap-1.5">
          <Layers size={14} className="text-slate-400" /> {summary.deckTitle}
        </p>

        <div className="grid grid-cols-2 gap-2.5 mt-5">
          <div className="rounded-2xl bg-brand-50 p-3">
            <div className="flex items-center justify-center gap-1 text-brand-600">
              <Target size={15} />
              <span className="text-2xl font-extrabold">{accuracy}%</span>
            </div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mt-0.5">Accuracy</p>
          </div>
          <div className="rounded-2xl bg-amber-50 p-3">
            <div className="flex items-center justify-center gap-1 text-amber-600">
              <Zap size={15} />
              <span className="text-2xl font-extrabold">+{summary.xp}</span>
            </div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mt-0.5">XP gained</p>
          </div>
          <div className="rounded-2xl bg-emerald-50 p-3">
            <div className="flex items-center justify-center gap-1 text-emerald-600">
              <Check size={15} />
              <span className="text-2xl font-extrabold">{summary.mastered}</span>
            </div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mt-0.5">Mastered</p>
          </div>
          <div className="rounded-2xl bg-rose-50 p-3">
            <div className="flex items-center justify-center gap-1 text-rose-500">
              <Flame size={15} />
              <span className="text-2xl font-extrabold">{summary.streak}</span>
            </div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mt-0.5">Day streak</p>
          </div>
        </div>
        <p className="text-xs text-slate-400 mt-3">
          {summary.correct}/{summary.done} cards reviewed correctly
        </p>

        <button
          onClick={onNextSession}
          className="mt-6 w-full bg-brand-500 active:bg-brand-600 text-white font-bold rounded-2xl py-3.5 transition-colors flex items-center justify-center gap-2"
        >
          <RotateCcw size={17} /> Next Session
        </button>
        <button
          onClick={onBackToDecks}
          className="mt-2.5 w-full bg-white border-2 border-brand-200 active:bg-brand-50 text-brand-700 font-bold rounded-2xl py-3.5 transition-colors"
        >
          Back to Decks
        </button>
      </div>
    </div>
  );
}
