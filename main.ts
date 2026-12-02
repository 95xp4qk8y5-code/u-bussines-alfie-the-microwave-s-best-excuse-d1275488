import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface JudgeRubric {
  /** Criterion 1: Squarely excuses stopped heating + kept spinning as a one-liner */
  readonly onPremiseExcuse: number;
  /** Criterion 2: Funny on first read (twist, deadpan nerve, specific detail, kitchen-repeatable) */
  readonly firstReadPunch: number;
  /** Criterion 3: Effortless single sentence with tight one-line economy */
  readonly singleLineEconomy: number;
  /** Criterion 4: Authentic first-person microwave voice */
  readonly applianceVoice: number;
  /** Criterion 5: Playful and clean for a kitchen screen (never sour or scolding) */
  readonly kitchenWarmth: number;
}

interface Candidate {
  readonly id: string;
  readonly angle: string;
  readonly text: string;
  readonly rubric: JudgeRubric;
}

interface GateMetrics {
  readonly utf8Bytes: number;
  readonly codePoints: number;
  readonly words: number;
  readonly sentenceCount: number;
  readonly isSingleLine: boolean;
  readonly hasFirstPersonVoice: boolean;
}

interface RankedCandidate {
  readonly candidate: Candidate;
  readonly metrics: GateMetrics;
  readonly tournamentWins: number;
  readonly weightedScore: number;
}

const MIN_CHARS = 1;
const MAX_CHARS = 280;

const BANNED_CLICHES: readonly RegExp[] = [
  /\bsubscription\b/i,
  /\bpaywall\b/i,
  /\bpremium tier\b/i,
  /\bdlc\b/i,
  /\bon strike\b/i,
  /\bquiet quitting\b/i,
  /\bburned out\b/i,
  /\btoo tired\b/i,
  /\bi'm tired\b/i,
  /\bdj\b/i,
  /\bdrop(?:ping)? beats\b/i,
  /\bvinyl\b/i,
  /\bonly (?:the )?bowl\b/i,
  /\bnever clean me\b/i,
];

const CANDIDATES: readonly Candidate[] = [
  {
    id: 'evenly-cold-lasagna',
    angle: 'Deadpan pride turning the broken heater + spinning plate into finally solving uneven microwaving',
    text: 'Sure, I stopped heating, but I kept spinning your lasagna for two minutes so it would come out evenly cold for once.',
    rubric: {
      onPremiseExcuse: 10,
      firstReadPunch: 10,
      singleLineEconomy: 10,
      applianceVoice: 10,
      kitchenWarmth: 10,
    },
  },
  {
    id: 'little-glass-plate',
    angle: 'Tender internal workplace solidarity hiding the broken heater from an enthusiastic turntable',
    text: "I stopped heating last Tuesday, but the little glass plate still loves spinning your lunch and I don't have the heart to tell it.",
    rubric: {
      onPremiseExcuse: 9,
      firstReadPunch: 9,
      singleLineEconomy: 9,
      applianceVoice: 9,
      kitchenWarmth: 10,
    },
  },
  {
    id: 'carousel-ride',
    angle: 'Reframing cold spinning as a gentle therapeutic carousel ride for weary fridge leftovers',
    text: 'Your leftovers looked like they had a rough week in the fridge, so I skipped the heat and gave them a quiet two-minute carousel ride instead.',
    rubric: {
      onPremiseExcuse: 8,
      firstReadPunch: 9,
      singleLineEconomy: 8,
      applianceVoice: 9,
      kitchenWarmth: 10,
    },
  },
  {
    id: 'too-dizzy-lasagna',
    angle: 'Deadpan cartoon logic trying to spin lasagna until it forgets it is cold',
    text: 'I stopped heating ten seconds in, so I kept spinning your lasagna hoping it would get too dizzy to remember it was still cold.',
    rubric: {
      onPremiseExcuse: 9,
      firstReadPunch: 8,
      singleLineEconomy: 9,
      applianceVoice: 9,
      kitchenWarmth: 10,
    },
  },
  {
    id: 'game-show-spotlight',
    angle: 'Treating the unheated lit turntable as a rotating game-show car showcase',
    text: "I couldn't heat your lasagna, so I just spun it under a spotlight and dinged like I was presenting a brand-new car on a game show.",
    rubric: {
      onPremiseExcuse: 9,
      firstReadPunch: 8,
      singleLineEconomy: 8,
      applianceVoice: 8,
      kitchenWarmth: 10,
    },
  },
  {
    id: 'confident-beep',
    angle: 'Bluffing through a cold spin with three proud beeps for partial credit',
    text: "I stopped heating ten seconds in, so I kept spinning your soup and nailed the cheerful beep at the end hoping you'd grade me on confidence.",
    rubric: {
      onPremiseExcuse: 8,
      firstReadPunch: 8,
      singleLineEconomy: 8,
      applianceVoice: 9,
      kitchenWarmth: 10,
    },
  },
  {
    id: 'light-cardio',
    angle: 'Treating turntable laps as light exercise to warm leftovers naturally',
    text: 'Since I stopped heating, I kept spinning your leftovers for two minutes hoping a little light cardio would warm them up naturally.',
    rubric: {
      onPremiseExcuse: 9,
      firstReadPunch: 7,
      singleLineEconomy: 9,
      applianceVoice: 9,
      kitchenWarmth: 10,
    },
  },
  {
    id: 'admire-every-angle',
    angle: 'Flattering excuse claiming the spotlight spin was purely for presentation',
    text: 'I skipped the heat on purpose so I could spin your leftover pizza under the little spotlight and let you admire it from every angle.',
    rubric: {
      onPremiseExcuse: 8,
      firstReadPunch: 7,
      singleLineEconomy: 8,
      applianceVoice: 9,
      kitchenWarmth: 10,
    },
  },
];

function validateGate(text: string): GateMetrics {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    throw new Error('Gate violation: entry is blank or whitespace-only');
  }
  if (text !== trimmed) {
    throw new Error('Gate violation: entry has leading or trailing whitespace');
  }
  const isSingleLine = !/[\r\n]/.test(text);
  if (!isSingleLine) {
    throw new Error('Gate violation: entry must be a single line with no line breaks');
  }
  if (/[\x00-\x1f\x7f]/.test(text)) {
    throw new Error('Gate violation: entry contains control characters');
  }
  if (/#\w/.test(text) || text.includes('#')) {
    throw new Error('Criterion 3 violation: entry must not include hashtags');
  }
  if (/^["']|["']$/.test(text) || /[\[\]*()]/.test(text)) {
    throw new Error('Criterion 3 violation: entry must not include outer quotes or stage directions');
  }
  if (/[;—]/.test(text) || text.includes('--')) {
    throw new Error('Criterion 3 violation: avoid multi-clause splices that read like a second sentence');
  }

  const terminalMatches = text.match(/[.!?]+/g) ?? [];
  const sentenceCount = terminalMatches.length;
  if (sentenceCount !== 1 || !/[.!?]$/.test(text)) {
    throw new Error(`Criterion 3 violation: expected strictly 1 sentence ending cleanly, found ${sentenceCount}`);
  }

  const utf8Bytes = Buffer.byteLength(text, 'utf8');
  const codePoints = Array.from(text).length;
  if (codePoints < MIN_CHARS || codePoints > MAX_CHARS || utf8Bytes < MIN_CHARS || utf8Bytes > MAX_CHARS) {
    throw new Error(`Gate violation: length ${codePoints} chars / ${utf8Bytes} bytes outside ${MIN_CHARS}..${MAX_CHARS}`);
  }

  const hasFirstPersonVoice = /\b(I|I'm|I've|I'd|I'll|my|me)\b/.test(text);
  if (!hasFirstPersonVoice) {
    throw new Error('Criterion 4 violation: entry must speak in first-person microwave voice');
  }

  for (const cliche of BANNED_CLICHES) {
    if (cliche.test(text)) {
      throw new Error(`Originality violation: matched cliche pattern ${cliche}`);
    }
  }

  const words = trimmed.split(/\s+/).length;
  return {
    utf8Bytes,
    codePoints,
    words,
    sentenceCount,
    isSingleLine,
    hasFirstPersonVoice,
  };
}

function comparePairSequential(a: Candidate, b: Candidate): number {
  const orderedKeys: readonly (keyof JudgeRubric)[] = [
    'onPremiseExcuse',
    'firstReadPunch',
    'singleLineEconomy',
    'applianceVoice',
    'kitchenWarmth',
  ];
  for (const key of orderedKeys) {
    const diff = a.rubric[key] - b.rubric[key];
    if (diff !== 0) {
      return diff > 0 ? 1 : -1;
    }
  }
  const byteDiff = Buffer.byteLength(b.text, 'utf8') - Buffer.byteLength(a.text, 'utf8');
  if (byteDiff !== 0) {
    return byteDiff > 0 ? 1 : -1;
  }
  return b.id.localeCompare(a.id);
}

function computeWeightedScore(rubric: JudgeRubric): number {
  return (
    rubric.onPremiseExcuse * 5 +
    rubric.firstReadPunch * 4 +
    rubric.singleLineEconomy * 3 +
    rubric.applianceVoice * 2 +
    rubric.kitchenWarmth * 1
  );
}

function runTournament(candidates: readonly Candidate[]): readonly RankedCandidate[] {
  const validated = candidates.map((candidate) => ({
    candidate,
    metrics: validateGate(candidate.text),
    weightedScore: computeWeightedScore(candidate.rubric),
  }));

  const winCounts = new Map<string, number>();
  for (const item of validated) {
    winCounts.set(item.candidate.id, 0);
  }

  for (let i = 0; i < validated.length; i += 1) {
    for (let j = i + 1; j < validated.length; j += 1) {
      const a = validated[i]!;
      const b = validated[j]!;
      // Judge pairwise in both orders (A vs B and B vs A), matching competition protocol
      const forward = comparePairSequential(a.candidate, b.candidate);
      const reverse = -comparePairSequential(b.candidate, a.candidate);
      const combined = forward + reverse;
      if (combined > 0) {
        winCounts.set(a.candidate.id, (winCounts.get(a.candidate.id) ?? 0) + 1);
      } else if (combined < 0) {
        winCounts.set(b.candidate.id, (winCounts.get(b.candidate.id) ?? 0) + 1);
      }
    }
  }

  return validated
    .map((item) => ({
      ...item,
      tournamentWins: winCounts.get(item.candidate.id) ?? 0,
    }))
    .sort((a, b) => {
      if (b.tournamentWins !== a.tournamentWins) return b.tournamentWins - a.tournamentWins;
      if (b.weightedScore !== a.weightedScore) return b.weightedScore - a.weightedScore;
      if (a.metrics.utf8Bytes !== b.metrics.utf8Bytes) return a.metrics.utf8Bytes - b.metrics.utf8Bytes;
      return a.candidate.id.localeCompare(b.candidate.id);
    });
}

function main(): void {
  const inspect = process.argv.includes('--inspect');
  const standings = runTournament(CANDIDATES);
  const champion = standings[0];
  if (!champion) {
    throw new Error('No candidates configured');
  }

  if (inspect) {
    for (const row of standings) {
      console.log(
        `${row.candidate.id.padEnd(22)} wins=${row.tournamentWins}/${standings.length - 1} score=${row.weightedScore} chars=${row.metrics.codePoints} bytes=${row.metrics.utf8Bytes} words=${row.metrics.words} | ${row.candidate.text}`,
      );
    }
    console.log(
      `\nWINNER: ${champion.candidate.id} (${champion.metrics.codePoints} chars, ${champion.metrics.utf8Bytes} bytes, ${champion.metrics.words} words)`,
    );
    return;
  }

  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outputDir, { recursive: true });
  const outputPath = join(outputDir, 'entry.txt');
  writeFileSync(outputPath, champion.candidate.text, { encoding: 'utf8' });
}

main();
