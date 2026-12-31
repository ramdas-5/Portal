"use client";

import { ArrowLeft, Check, MoveVertical, Rotate3d, ShieldCheck, Sparkles, Users } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import {
  CHARACTERS,
  INCOMPATIBLE_CHARACTER_ASSETS,
  getCharacter,
  type CharacterCategory,
} from "@/data/assets";
import { characterSkins } from "@/data/world";
import { cn } from "@/lib/utils";
import { usePortalStore } from "@/store/usePortalStore";

const CharacterPreview = dynamic(
  () => import("@/components/three/CharacterPreview").then((mod) => mod.CharacterPreview),
  { ssr: false, loading: () => null },
);

const TABS: { id: CharacterCategory | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "protagonist", label: "Protagonists" },
  { id: "blocky", label: "Blocky" },
  { id: "mini", label: "Mini" },
];

export function CharacterSelection() {
  const characterId = usePortalStore((state) => state.characterId);
  const characterSkin = usePortalStore((state) => state.characterSkin);
  const setCharacterId = usePortalStore((state) => state.setCharacterId);
  const setCharacterSkin = usePortalStore((state) => state.setCharacterSkin);
  const confirmCharacter = usePortalStore((state) => state.confirmCharacter);
  const cancelCharacterSelect = usePortalStore((state) => state.cancelCharacterSelect);
  const [tab, setTab] = useState<CharacterCategory | "all">("all");

  const selected = getCharacter(characterId);
  const skin = characterSkins.find((option) => option.id === characterSkin) ?? characterSkins[0];
  const visible = useMemo(
    () => (tab === "all" ? CHARACTERS : CHARACTERS.filter((c) => c.category === tab)),
    [tab],
  );

  // Warm the cache for every selectable model so switching is instant.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { useGLTF } = await import("@react-three/drei");
      if (cancelled) return;
      for (const character of CHARACTERS) useGLTF.preload(character.modelUrl);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const compatibleCount = CHARACTERS.filter((c) => c.compatible).length;

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#030610]/92 text-slate-100 backdrop-blur-md">
      <div className="pointer-events-none absolute -left-40 top-0 h-[520px] w-[520px] rounded-full bg-cyan-400/[0.09] blur-[130px]" />
      <div className="pointer-events-none absolute -right-40 bottom-0 h-[520px] w-[520px] rounded-full bg-violet-500/[0.08] blur-[130px]" />

      {/* header */}
      <header className="relative flex items-center justify-between gap-4 border-b border-white/[0.07] px-5 py-4 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-cyan-300/30 bg-cyan-300/10 text-cyan-200">
            <Users className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <div className="font-mono text-[10px] uppercase tracking-[0.28em] text-cyan-300/80">
              Step 01 · Choose your explorer
            </div>
            <h1 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
              Character Selection
            </h1>
          </div>
        </div>
        <button
          type="button"
          onClick={cancelCharacterSelect}
          className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-sm font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
      </header>

      <div className="relative grid min-h-0 flex-1 gap-4 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_430px]">
        {/* preview panel */}
        <section className="flex min-h-[38vh] flex-col overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-b from-white/[0.04] to-transparent lg:min-h-0">
          <div className="relative min-h-0 flex-1">
            <CharacterPreview def={selected} skinUrl={skin.url} />
            <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2 rounded-full border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-slate-300">
              <Rotate3d className="h-3.5 w-3.5 text-cyan-300" />
              Drag to rotate · Scroll to zoom
            </div>
            <div className="pointer-events-none absolute right-4 top-4 rounded-full border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em]"
              style={{ borderColor: `${selected.accent}66`, color: selected.accent, background: "rgba(0,0,0,0.4)" }}
            >
              {selected.tag}
            </div>
          </div>

          <div className="border-t border-white/[0.07] p-4 sm:p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-slate-500">
                  {selected.category === "protagonist"
                    ? "Animated Protagonist"
                    : selected.category === "blocky"
                      ? "Blocky Character"
                      : "Mini Character"}
                </div>
                <div className="mt-0.5 font-display text-2xl font-bold text-white">{selected.name}</div>
                <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-400">{selected.description}</p>
              </div>
              <button
                type="button"
                onClick={() => confirmCharacter(selected.id)}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-300 via-sky-300 to-cyan-200 px-6 py-3 font-display text-sm font-bold tracking-tight text-slate-950 shadow-[0_16px_40px_-14px_rgba(94,231,255,0.8)] transition-all hover:-translate-y-0.5"
              >
                <Sparkles className="h-4 w-4" />
                Enter World
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ["Height", `${Math.round(selected.height * 100)} cm`],
                ["Speed", `${selected.speedScale.toFixed(2)}×`],
                ["Collider", `${(selected.height * 100).toFixed(0)} × ${(selected.capsuleRadius * 200).toFixed(0)} cm`],
                ["Jump clip", selected.animationMode === "embedded" && !selected.embeddedAnimations?.jump ? "Fallback" : "Yes"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2">
                  <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-slate-500">{label}</div>
                  <div className="mt-0.5 flex items-center gap-1 text-sm font-semibold text-slate-100">
                    {label === "Height" && <MoveVertical className="h-3.5 w-3.5 text-cyan-300" />}
                    {value}
                  </div>
                </div>
              ))}
            </div>

            {selected.usesSkins && (
              <div className="mt-4">
                <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-slate-500">Outfit</div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {characterSkins.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setCharacterSkin(option.id)}
                      className={cn(
                        "rounded-lg border px-3 py-1.5 text-xs font-medium transition-all",
                        characterSkin === option.id
                          ? "border-cyan-300 bg-cyan-300 text-slate-950"
                          : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-cyan-300/40 hover:text-white",
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* roster */}
        <section className="flex min-h-0 flex-col rounded-3xl border border-white/[0.08] bg-white/[0.03]">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-white/[0.07] p-3">
            {TABS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setTab(entry.id)}
                className={cn(
                  "rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors",
                  tab === entry.id
                    ? "bg-cyan-300 text-slate-950"
                    : "bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white",
                )}
              >
                {entry.label}
                <span className="ml-1.5 font-mono text-[9px] opacity-70">
                  {entry.id === "all"
                    ? CHARACTERS.length
                    : CHARACTERS.filter((c) => c.category === entry.id).length}
                </span>
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
              {visible.map((character) => {
                const active = character.id === selected.id;
                return (
                  <button
                    key={character.id}
                    type="button"
                    onClick={() => setCharacterId(character.id)}
                    className={cn(
                      "group relative overflow-hidden rounded-2xl border px-3 py-2.5 text-left transition-all duration-150",
                      active
                        ? "border-cyan-300 bg-cyan-300/[0.12] shadow-[0_0_30px_-12px_rgba(94,231,255,0.8)]"
                        : "border-white/[0.08] bg-white/[0.03] hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/[0.06]",
                    )}
                  >
                    <span
                      className="absolute inset-y-0 left-0 w-1"
                      style={{ background: character.accent }}
                    />
                    <span className="flex items-start justify-between gap-2 pl-1.5">
                      <span className="min-w-0">
                        <span className="block truncate font-display text-sm font-semibold text-white">
                          {character.name}
                        </span>
                        <span className="mt-0.5 block truncate font-mono text-[9px] uppercase tracking-[0.16em] text-slate-500">
                          {character.category}
                        </span>
                      </span>
                      {active && (
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-300 text-slate-950">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-white/[0.07] px-4 py-3 text-[10px] leading-relaxed text-slate-500">
            <div className="flex items-center gap-2 text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
              {compatibleCount} compatible playable characters. Each one has its own height, collider and camera height.
            </div>
            <p className="mt-1.5">
              Not playable: {INCOMPATIBLE_CHARACTER_ASSETS.map((item) => item.file).join(", ")} —{" "}
              {INCOMPATIBLE_CHARACTER_ASSETS[0].reason}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
