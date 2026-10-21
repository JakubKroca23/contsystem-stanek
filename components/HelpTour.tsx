"use client";

import {
  HELP_TOUR_CHEATSHEET,
  helpTourStepById,
  type HelpTourStepId,
} from "@/lib/help-tour";

type Props = {
  stepId: HelpTourStepId;
  onNext: () => void;
  onSkip: () => void;
  onClose: () => void;
};

export function HelpTour({ stepId, onNext, onSkip, onClose }: Props) {
  const step = helpTourStepById(stepId);
  const isDone = stepId === "done";
  const showNext = step.advance === "next" || isDone;
  const showSkip = !!step.skippable && !isDone;

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-16 z-40 flex justify-center px-3 md:bottom-20">
      <div
        role="dialog"
        aria-label="Nápověda k ovládání"
        className="pointer-events-auto w-[min(92vw,280px)] rounded-xl border border-white/20 bg-[#12151a]/90 text-[#e8eaed] shadow-2xl backdrop-blur-md"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
          <div className="text-[11px] font-semibold tracking-wide text-[#7eb6f0]">
            {isDone ? "Nápověda" : `${step.index} / ${step.total}`}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-lg px-3 py-2 text-[12px] text-white/55 hover:bg-white/10 hover:text-white md:min-h-0 md:px-1.5 md:py-0.5 md:text-[11px]"
          >
            Zavřít
          </button>
        </header>

        <div className="px-3 py-2.5">
          <div className="text-[13px] font-semibold">{step.title}</div>
          <p className="mt-1 text-[12px] leading-relaxed text-white/75">{step.body}</p>
          {step.hint && !isDone ? (
            <p className="mt-1.5 text-[11px] leading-relaxed text-white/45">{step.hint}</p>
          ) : null}

          {isDone ? (
            <ul className="mt-2 space-y-1 border-t border-white/10 pt-2">
              {HELP_TOUR_CHEATSHEET.map((row) => (
                <li key={row.keys} className="flex gap-2 text-[11px]">
                  <span className="w-[5.25rem] shrink-0 font-semibold text-white/90">{row.keys}</span>
                  <span className="text-white/55">{row.label}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <footer className="flex items-center justify-end gap-1 border-t border-white/10 px-2 py-2">
          {showSkip ? (
            <button
              type="button"
              onClick={onSkip}
              className="min-h-11 rounded-lg px-3 py-2.5 text-[13px] text-white/55 hover:bg-white/10 hover:text-white md:min-h-0 md:px-2.5 md:py-1.5 md:text-[12px]"
            >
              Přeskočit
            </button>
          ) : null}
          {showNext ? (
            <button
              type="button"
              onClick={isDone ? onClose : onNext}
              className="min-h-11 rounded-lg bg-[#1574d4]/80 px-3.5 py-2.5 text-[13px] font-semibold hover:bg-[#1574d4] md:min-h-0 md:px-2.5 md:py-1.5 md:text-[12px]"
            >
              {isDone ? "Hotovo" : "Další"}
            </button>
          ) : (
            <span className="px-2 py-1.5 text-[11px] text-white/40">Čekám na akci…</span>
          )}
        </footer>
      </div>
    </div>
  );
}
