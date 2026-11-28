'use client';

import React from 'react';

type FitPreference = 'ajustado' | 'regular' | 'solto';

interface Recommendation {
  size: SizeOption;
  note: string;
}

type SizeOption = 'P' | 'M' | 'G' | 'GG' | 'XG';
const SIZE_ORDER: SizeOption[] = ['P', 'M', 'G', 'GG', 'XG'];

function recommendSize(heightCm: number, weightKg: number, preference: FitPreference, availableSizes: SizeOption[]): Recommendation {
  let targetSize: SizeOption = 'M';

  if (heightCm < 165 || weightKg < 58) targetSize = 'P';
  if (heightCm >= 170 || weightKg >= 68) targetSize = 'M';
  if (heightCm >= 178 || weightKg >= 78) targetSize = 'G';
  if (heightCm >= 185 || weightKg >= 92) targetSize = 'GG';
  if (heightCm >= 192 || weightKg >= 105) targetSize = 'XG';

  let targetIndex = SIZE_ORDER.indexOf(targetSize);

  if (preference === 'ajustado' && targetIndex > 0) targetIndex -= 1;
  if (preference === 'solto' && targetIndex < SIZE_ORDER.length - 1) targetIndex += 1;

  const size = availableSizes.reduce((closest, candidate) =>
    Math.abs(SIZE_ORDER.indexOf(candidate) - targetIndex) < Math.abs(SIZE_ORDER.indexOf(closest) - targetIndex)
      ? candidate
      : closest
  );

  return {
    size,
    note: 'Estimativa aproximada por altura e peso. Ela não compara as medidas reais da peça; confira a ficha técnica antes de escolher.',
  };
}

export function ProductSizeAdvisor({ sizeOptions }: { sizeOptions: string[] }) {
  const availableSizes = React.useMemo(() => SIZE_ORDER.filter((size) => sizeOptions.includes(size)), [sizeOptions]);
  const [height, setHeight] = React.useState('');
  const [weight, setWeight] = React.useState('');
  const [preference, setPreference] = React.useState<FitPreference>('regular');

  const parsedHeight = Number(height);
  const parsedWeight = Number(weight);
  const valid = Number.isFinite(parsedHeight) && Number.isFinite(parsedWeight) && parsedHeight > 130 && parsedHeight < 230 && parsedWeight > 35 && parsedWeight < 220;

  const hasInput = height.trim().length > 0 || weight.trim().length > 0;
  const recommendation = valid && availableSizes.length > 0
    ? recommendSize(parsedHeight, parsedWeight, preference, availableSizes)
    : null;
  const heightId = React.useId();
  const weightId = React.useId();
  const errorId = React.useId();

  if (availableSizes.length === 0) return null;

  return (
    <section className="py-20 bg-white border-y border-ruah-100">
      <div className="section-container grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        <div className="flex flex-col gap-4">
          <span className="text-xs font-semibold uppercase tracking-[0.1em] text-accent-gold">Estimativa de tamanho</span>
          <h2 className="text-4xl font-serif italic uppercase text-ruah-950">Uma referência para começar</h2>
          <p className="text-xs font-bold uppercase tracking-[0.1em] text-ruah-400">Considere altura e peso; a estimativa só oferece tamanhos disponíveis nesta peça.</p>
        </div>

        <div className="bg-ruah-50 rounded-3xl border border-ruah-100 p-6 flex flex-col gap-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-2">
              <span className="text-xs font-bold uppercase tracking-[0.1em] text-ruah-500">Altura (cm)</span>
              <input
                id={heightId}
                type="number"
                inputMode="numeric"
                min={131}
                max={229}
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                aria-invalid={hasInput && !valid}
                aria-describedby={hasInput && !valid ? errorId : undefined}
                className="h-11 rounded-xl border border-ruah-100 bg-white px-3 text-sm font-bold text-ruah-950 outline-none focus:border-accent-gold"
              />
            </label>
            <label className="flex flex-col gap-2">
              <span className="text-xs font-bold uppercase tracking-[0.1em] text-ruah-500">Peso (kg)</span>
              <input
                id={weightId}
                type="number"
                inputMode="numeric"
                min={36}
                max={219}
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                aria-invalid={hasInput && !valid}
                aria-describedby={hasInput && !valid ? errorId : undefined}
                className="h-11 rounded-xl border border-ruah-100 bg-white px-3 text-sm font-bold text-ruah-950 outline-none focus:border-accent-gold"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            {(['ajustado', 'regular', 'solto'] as FitPreference[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setPreference(option)}
                aria-pressed={preference === option}
                className={`px-4 py-2 rounded-full text-xs font-bold uppercase tracking-[0.1em] border ${preference === option ? 'bg-ruah-950 text-white border-ruah-950' : 'bg-white text-ruah-500 border-ruah-100'}`}
              >
                {option}
              </button>
            ))}
          </div>

          {recommendation ? (
            <div className="rounded-2xl bg-white border border-ruah-100 p-5">
              <p className="text-xs font-bold uppercase tracking-[0.1em] text-ruah-400">Resultado estimado</p>
              <p role="status" aria-live="polite" aria-atomic="true" className="text-4xl font-serif italic text-ruah-950 mt-2">
                <span className="sr-only">Estimativa de tamanho: </span>{recommendation.size}
              </p>
              <p className="text-xs font-medium uppercase tracking-[0.1em] text-ruah-500 leading-loose mt-3">{recommendation.note}</p>
            </div>
          ) : hasInput ? (
            <p id={errorId} className="text-xs font-bold uppercase tracking-[0.1em] text-red-600">
              Preencha valores válidos para calcular a recomendação.
            </p>
          ) : (
            <p className="text-xs font-medium text-ruah-500">Informe suas medidas para ver uma estimativa. Ela não substitui a conferência das medidas da peça.</p>
          )}
        </div>
      </div>
    </section>
  );
}

