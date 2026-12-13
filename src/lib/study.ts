import type { Card, ChallengeType, InputMode, SessionMode } from './types';

export interface Challenge {
  id: string;
  type: ChallengeType;
  card: Card;
  options: { label: string; image?: string; correct: boolean }[];
  prompt: string;
  promptImage?: string;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const SESSION_MODES: { id: SessionMode; label: string; description: string; cards: number }[] = [
  {
    id: 'short',
    label: 'Short (5 cards)',
    description: '5 cards in quick, varied passes — great for a burst of recall.',
    cards: 5,
  },
  {
    id: 'standard',
    label: 'Standard (10 cards)',
    description: '10 cards over about 3 passes; mastered cards drop out.',
    cards: 10,
  },
  {
    id: 'clear',
    label: 'Until All Clear',
    description: 'Missed cards keep coming back until you answer every one correctly.',
    cards: 0,
  },
];

export function normalizeAnswer(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Number of options shown for the "Select 2 of 6" challenge. */
const MULTI_SELECT_TOTAL = 6;
const MULTI_SELECT_CORRECT = 2;

export function buildRound(
  pool: Card[],
  roundSize = 5,
  passNum = 0,
  inputMode: InputMode = 'mixed'
): Challenge[] {
  const roundCards = shuffle(pool).slice(0, roundSize);
  const others = pool.filter((c) => !roundCards.includes(c));
  const challenges: Challenge[] = [];

  roundCards.forEach((card, i) => {
    // Rotate challenge types: flip, MC variants, recall, flip...
    let types: ChallengeType[] = ['flip', 'mc-text', 'flip', 'recall'];
    if (inputMode === 'mc') types = ['mc-text', 'mc-text', 'recall', 'mc-text'];
    if (inputMode === 'type') types = ['type-in', 'type-in', 'recall', 'type-in'];
    if (inputMode === 'select2') types = ['multi-select-2', 'multi-select-2', 'recall', 'multi-select-2'];
    const hasImages = !!(card.frontImage || card.backImage);
    if (hasImages && inputMode === 'mixed') types[i % types.length] = Math.random() < 0.5 ? 'mc-image-to-name' : 'mc-name-to-image';
    // On repeat passes vary the prompt layout: swap term/definition, or prefer
    // recall-style prompts over flips so the same card is seen differently.
    let type = types[i % types.length];
    if (passNum > 0 && inputMode === 'mixed') {
      const variants: ChallengeType[] = type === 'flip' ? ['recall', 'mc-text'] : ['flip', 'recall'];
      type = variants[(passNum + i) % variants.length];
    }
    challenges.push(buildChallenge(card, type, others.length >= 2 ? others : pool.filter((c) => c.id !== card.id), passNum));
  });
  return challenges;
}

function swapSides(card: Card): Card {
  return { ...card, frontText: card.backText, backText: card.frontText, frontImage: card.backImage, backImage: card.frontImage };
}

export function buildChallenge(card: Card, type: ChallengeType, distractorPool: Card[], passNum = 0, inputMode: InputMode = 'mixed'): Challenge {
  // Honor a fixed input mode by remapping unsupported types.
  if (inputMode === 'mc' && type === 'multi-select-2') type = 'mc-text';
  if (inputMode === 'type' && (type === 'multi-select-2' || type === 'mc-text')) type = 'type-in';
  if (inputMode === 'select2' && (type === 'mc-text' || type === 'type-in')) type = 'multi-select-2';
  // On repeat passes, alternate the orientation so the same card is tested
  // from the other direction (term<->definition).
  if (passNum % 2 === 1 && type !== 'mc-image-to-name' && type !== 'mc-name-to-image' && (card.backText || card.backImage)) {
    card = swapSides(card);
  }

  if (type === 'flip' || type === 'recall' || type === 'type-in') {
    return {
      id: `${card.id}-${type}-${Date.now()}`,
      type,
      card,
      options: [],
      prompt: card.frontText || card.backText,
      promptImage: card.frontImage,
    };
  }

  if (type === 'multi-select-2') {
    const answer = card.backText || 'Image card';
    const related = card.frontText && normalizeAnswer(card.frontText) !== normalizeAnswer(answer) ? [card.frontText] : [];
    const candidates = [
      ...shuffle(distractorPool.map((c) => c.backText).filter((t) => t && normalizeAnswer(t) !== normalizeAnswer(answer))),
      ...shuffle(distractorPool.map((c) => c.frontText).filter((t) => t && normalizeAnswer(t) !== normalizeAnswer(answer))),
    ];
    const unique: string[] = [];
    const seen = new Set<string>([answer, ...related]);
    for (const t of candidates) {
      const k = normalizeAnswer(t);
      if (!seen.has(k)) {
        seen.add(k);
        unique.push(t);
      }
    }
    const need = MULTI_SELECT_CORRECT + related.length;
    if (unique.length < MULTI_SELECT_TOTAL - need || need < 2) {
      // Not enough distinct options for a 2-of-6 challenge; fall back to MC.
      return buildChallenge(card, 'mc-text', distractorPool, passNum);
    }
    const correctLabels = [...related, answer];
    const wrongLabels = unique.slice(0, MULTI_SELECT_TOTAL - correctLabels.length);
    return {
      id: `${card.id}-s2-${Date.now()}`,
      type,
      card,
      prompt: card.frontText || 'Select the matching answers',
      promptImage: card.frontImage,
      options: shuffle([
        ...correctLabels.map((l) => ({ label: l, correct: true })),
        ...wrongLabels.map((l) => ({ label: l, correct: false })),
      ]),
    };
  }

  // MC: ask "what does this mean?" front -> back
  if (type === 'mc-image-to-name') {
    const correct = card.backText || 'Image card';
    const distractors = shuffle(distractorPool.map((c) => c.backText).filter((t) => t && t !== correct)).slice(0, 2);
    return {
      id: `${card.id}-i2n-${Date.now()}`,
      type,
      card,
      prompt: 'What is this?',
      promptImage: card.frontImage || card.backImage,
      options: shuffle([{ label: correct, correct: true }, ...distractors.map((d) => ({ label: d, correct: false }))]),
    };
  }

  if (type === 'mc-name-to-image') {
    const correctImg = card.frontImage || card.backImage;
    const withImgs = distractorPool.filter((c) => c.frontImage || c.backImage);
    const distractors = shuffle(withImgs).slice(0, 2).map((c) => c.frontImage || c.backImage!);
    if (!correctImg || distractors.length < 2) {
      return buildChallenge(card, 'mc-text', distractorPool);
    }
    return {
      id: `${card.id}-n2i-${Date.now()}`,
      type,
      card,
      prompt: card.frontText || 'Find the matching image',
      options: shuffle([
        { label: '', image: correctImg, correct: true },
        ...distractors.map((d) => ({ label: '', image: d, correct: false })),
      ]),
    };
  }

  // mc-text
  const correct = card.backText;
  const distractors = shuffle(distractorPool.map((c) => c.backText).filter((t) => t && t !== correct)).slice(0, 2);
  return {
    id: `${card.id}-mct-${Date.now()}`,
    type: 'mc-text',
    card,
    prompt: card.frontText,
    promptImage: card.frontImage,
    options: shuffle([{ label: correct, correct: true }, ...distractors.map((d) => ({ label: d, correct: false }))]),
  };
}
