import { useState } from 'react';
import { Play, ArrowLeft } from 'lucide-react';
import type { Card, InputMode, ProfileId, SessionMode } from '@/lib/types';
import { INPUT_MODES } from '@/lib/types';
import { SESSION_MODES } from '@/lib/study';
import { getSettings, saveSettings } from '@/lib/db';
import { useEffect } from 'react';

interface Props {
  cards: Card[];
  title: string;
  profile?: ProfileId;
  onStart: (mode: SessionMode, inputMode: InputMode) => void;
  onCancel: () => void;
}

export function SessionStart({ cards, title, profile, onStart, onCancel }: Props) {
  const [mode, setMode] = useState<SessionMode>('standard');
  const [inputMode, setInputMode] = useState<InputMode>('mixed');

  useEffect(() => {
    let alive = true;
    getSettings(profile).then((s) => {
      if (alive && s.inputMode) setInputMode(s.inputMode);
    });
    return () => {
      alive = false;
    };
  }, [profile]);

  return (
    <div className="min-h-screen bg-brand-50">
      <div
        className="px-4 flex items-center gap-2"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
      >
        <button
          onClick={onCancel}
          aria-label="Back"
          className="w-11 h-11 flex items-center justify-center rounded-full text-slate-500 active:bg-slate-100"
        >
          <ArrowLeft size={22} />
        </button>
      </div>
      <div className="max-w-lg mx-auto px-4 pb-10">
        <h1 className="text-2xl font-extrabold text-slate-800">{title}</h1>
        <p className="text-sm text-slate-500 mt-1">{cards.length} card{cards.length === 1 ? '' : 's'} selected · choose how you want to study</p>

        <div className="mt-5 space-y-3">
          {SESSION_MODES.map((m) => {
            const selected = mode === m.id;
            const count = m.cards === 0 ? cards.length : Math.min(m.cards, cards.length);
            const enough = cards.length > 0;
            return (
              <button
                key={m.id}
                onClick={() => setMode(m.id)}
                disabled={!enough}
                className={`w-full text-left rounded-2xl border-2 p-4 transition-colors ${
                  selected
                    ? 'bg-white border-brand-500 shadow-sm'
                    : 'bg-white border-slate-200 active:border-brand-300'
                } disabled:opacity-50`}
              >
                <div className="flex items-center justify-between">
                  <span className={`font-bold ${selected ? 'text-brand-600' : 'text-slate-800'}`}>{m.label}</span>
                  <span
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                      selected ? 'border-brand-500' : 'border-slate-300'
                    }`}
                  >
                    {selected && <span className="w-2.5 h-2.5 rounded-full bg-brand-500" />}
                  </span>
                </div>
                <p className="text-sm text-slate-500 mt-1">{m.description}</p>
                {enough && count > 0 && m.cards !== 0 && count < m.cards && (
                  <p className="text-xs text-amber-600 font-semibold mt-1">
                    Only {cards.length} card{cards.length === 1 ? '' : 's'} available — the session will use all of them.
                  </p>
                )}
              </button>
            );
          })}
        </div>

        <h2 className="text-sm font-bold text-slate-500 uppercase tracking-wide mt-6 mb-2">Question style</h2>
        <div className="grid grid-cols-2 gap-2">
          {INPUT_MODES.map((m) => {
            const selected = inputMode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => {
                  setInputMode(m.id);
                  void getSettings(profile).then((s) => saveSettings({ ...s, inputMode: m.id }, profile));
                }}
                className={`text-left rounded-2xl border-2 p-3 transition-colors ${
                  selected ? 'bg-white border-brand-500 shadow-sm' : 'bg-white border-slate-200 active:border-brand-300'
                }`}
              >
                <span className={`font-bold text-sm block ${selected ? 'text-brand-600' : 'text-slate-800'}`}>
                  {m.label}
                </span>
                <span className="text-xs text-slate-500 leading-snug">{m.description}</span>
              </button>
            );
          })}
        </div>

        <button
          onClick={() => onStart(mode, inputMode)}
          disabled={cards.length === 0}
          className="mt-6 w-full bg-amber-400 active:bg-amber-500 disabled:bg-slate-200 disabled:text-slate-400 text-slate-900 font-bold rounded-2xl py-4 flex items-center justify-center gap-2"
        >
          <Play size={20} fill="currentColor" /> Start session
        </button>
      </div>
    </div>
  );
}
