"use client";

import { ArrowLeft, MessageCircle, MessagesSquare, X } from "lucide-react";
import { useEffect, useState } from "react";
import { findNpc, questionsForNpc } from "@/data/npcs";
import { usePortalStore } from "@/store/usePortalStore";

export function NpcDialog() {
  const activeNpcId = usePortalStore((state) => state.activeNpcId);
  const closeNpcDialog = usePortalStore((state) => state.closeNpcDialog);
  const npc = findNpc(activeNpcId);
  const [openQuestionId, setOpenQuestionId] = useState<string | null>(null);

  useEffect(() => {
    setOpenQuestionId(null);
  }, [activeNpcId]);

  if (!npc) return null;

  const questions = questionsForNpc(npc);
  const openQuestion = questions.find((entry) => entry.id === openQuestionId) ?? null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-end justify-center px-4 pb-5 sm:items-center sm:pb-0">
      <button
        type="button"
        aria-label="Close dialogue"
        tabIndex={-1}
        onClick={closeNpcDialog}
        className="animate-fade-in absolute inset-0 cursor-default bg-[#02040c]/55 backdrop-blur-[3px]"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="npc-dialog-title"
        className="animate-modal-in glass relative w-full max-w-xl rounded-3xl border-cyan-300/25 p-5 shadow-[0_30px_80px_-25px_rgba(0,0,0,0.95)] sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-cyan-300/30 bg-cyan-300/10 text-cyan-200">
              <MessagesSquare className="h-5 w-5" />
            </span>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-cyan-300/85">
                {npc.role}
              </div>
              <h2
                id="npc-dialog-title"
                className="mt-0.5 font-display text-2xl font-bold tracking-tight text-white"
              >
                {npc.name}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={closeNpcDialog}
            aria-label="Close dialogue (Esc, E or F)"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 transition-colors hover:border-white/25 hover:bg-white/[0.09] hover:text-white"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        <p className="mt-4 flex gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm leading-relaxed text-slate-200">
          <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
          <span>{npc.greeting}</span>
        </p>

        {openQuestion ? (
          <div className="mt-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">
              You asked
            </div>
            <div className="mt-1 font-display text-[15px] font-semibold text-cyan-200">
              {openQuestion.question}
            </div>
            <p className="mt-3 rounded-2xl border border-cyan-300/20 bg-cyan-300/[0.06] px-4 py-3.5 text-[14px] leading-relaxed text-slate-200">
              {openQuestion.answer}
            </p>
            <button
              type="button"
              onClick={() => setOpenQuestionId(null)}
              className="mt-4 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-300/35 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4 text-cyan-300" />
              Ask another question
            </button>
          </div>
        ) : (
          <div className="mt-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-slate-500">
              Ask {npc.name}
            </div>
            <div className="mt-2 grid gap-2">
              {questions.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setOpenQuestionId(entry.id)}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-left text-sm font-medium text-slate-200 transition-all duration-150 hover:-translate-y-0.5 hover:border-cyan-300/35 hover:bg-cyan-300/[0.07] hover:text-white"
                >
                  <span>{entry.question}</span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-cyan-300/70">
                    Ask
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-white/[0.07] pt-4 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500">
          <span className="kbd !h-5 !min-w-5 !text-[9px]">E</span>
          <span>or</span>
          <span className="kbd !h-5 !min-w-5 !text-[9px]">Esc</span>
          <span>to close</span>
        </div>
      </div>
    </div>
  );
}
