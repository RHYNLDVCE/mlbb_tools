"use client";

import React, { useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Eye,
  EyeOff,
  ListOrdered,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import type { PhaseType, SequenceState, SequenceStep } from "@/types/tournament";
import { DEFAULT_SEQUENCE_STATE } from "@/lib/defaults";
import { PHASE_META_LIST, PHASE_META_MAP } from "./types";

interface SequentialControllerBarProps {
  sequence: SequenceState;
  onPrev: () => Promise<void>;
  onNext: () => Promise<void>;
  onGoto: (target: { stepId?: string; phase?: PhaseType }) => Promise<void>;
  onUpdateSequence: (next: SequenceState) => Promise<unknown>;
}

export function SequentialControllerBar({
  sequence,
  onPrev,
  onNext,
  onGoto,
  onUpdateSequence,
}: SequentialControllerBarProps) {
  const [manageOpen, setManageOpen] = useState(false);
  const [newPhase, setNewPhase] = useState<PhaseType>("draft");
  const [newLabel, setNewLabel] = useState("");
  const [busy, setBusy] = useState(false);

  const enabledSteps = sequence.steps.filter((s) => s.enabled);
  const activeIndex = enabledSteps.findIndex((s) => s.id === sequence.activeStepId);
  const nextStep =
    enabledSteps.length > 0
      ? enabledSteps[(activeIndex + 1 + enabledSteps.length) % enabledSteps.length]
      : null;

  const handlePrev = async () => {
    setBusy(true);
    try {
      await onPrev();
    } finally {
      setBusy(false);
    }
  };

  const handleNext = async () => {
    setBusy(true);
    try {
      await onNext();
    } finally {
      setBusy(false);
    }
  };

  const handleAddStep = async () => {
    const label = newLabel.trim() || PHASE_META_MAP[newPhase].label;
    const step: SequenceStep = {
      id: `step-${newPhase}-${Date.now()}`,
      phase: newPhase,
      label,
      enabled: true,
    };
    await onUpdateSequence({
      ...sequence,
      steps: [...sequence.steps, step],
    });
    setNewLabel("");
  };

  const handleRemoveStep = async (stepId: string) => {
    if (sequence.steps.length <= 1) return;
    const remaining = sequence.steps.filter((s) => s.id !== stepId);
    const activeStillExists = remaining.some((s) => s.id === sequence.activeStepId);
    const fallback = remaining.find((s) => s.enabled) ?? remaining[0];
    await onUpdateSequence({
      ...sequence,
      steps: remaining,
      activeStepId: activeStillExists ? sequence.activeStepId : fallback.id,
      activePhase: activeStillExists ? sequence.activePhase : fallback.phase,
    });
  };

  const handleMoveStep = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sequence.steps.length) return;
    const copy = [...sequence.steps];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    await onUpdateSequence({ ...sequence, steps: copy });
  };

  const handleToggleEnabled = async (stepId: string) => {
    const copy = sequence.steps.map((s) =>
      s.id === stepId ? { ...s, enabled: !s.enabled } : s
    );
    await onUpdateSequence({ ...sequence, steps: copy });
  };

  const handleRenameStep = async (stepId: string, label: string) => {
    const copy = sequence.steps.map((s) =>
      s.id === stepId ? { ...s, label } : s
    );
    await onUpdateSequence({ ...sequence, steps: copy });
  };

  const handleResetDefault = async () => {
    await onUpdateSequence(structuredClone(DEFAULT_SEQUENCE_STATE));
  };

  return (
    <div className="border-b border-white/15 bg-[#0A0A0A] px-4 py-1.5">
      <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
        {/* Left badge + Manage button */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex h-10 items-center rounded-md border border-white/15 border-l-2 border-l-white bg-black px-3">
            <span className="text-sm font-bold uppercase tracking-wider text-white">
              Sequence
            </span>
          </div>
          <button
            type="button"
            onClick={() => setManageOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#111111] px-3 text-base font-semibold text-[#E4E4E7] hover:border-white/40 hover:text-white transition"
          >
            <ListOrdered className="h-4 w-4 text-white" />
            Manage
          </button>
        </div>

        {/* Ordered clickable steps */}
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
          {sequence.steps.map((step, index) => {
            const isActive = step.id === sequence.activeStepId;
            return (
              <React.Fragment key={step.id}>
                <button
                  type="button"
                  disabled={!step.enabled}
                  onClick={() => void onGoto({ stepId: step.id })}
                  className={`group relative flex h-9 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-base font-semibold transition ${
                    isActive
                      ? "border-white bg-white text-black"
                      : step.enabled
                        ? "border-white/15 bg-[#111111] text-[#E4E4E7] hover:border-white/40 hover:text-white"
                        : "cursor-not-allowed border-white/10 bg-black text-neutral-600 line-through"
                  }`}
                >
                  <span
                    className={`text-sm font-mono ${
                      isActive ? "text-black/60" : "text-[#A1A1AA]"
                    }`}
                  >
                    {index + 1}.
                  </span>
                  <span>{step.label}</span>
                  {isActive && (
                    <span className="ml-0.5 rounded-sm bg-black px-1.5 py-0.5 text-sm font-black uppercase tracking-wider leading-none text-white">
                      LIVE
                    </span>
                  )}
                </button>
                {index < sequence.steps.length - 1 && (
                  <span className="shrink-0 text-white/30 text-sm select-none">
                    →
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Prev / Next Phase CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy || enabledSteps.length === 0}
            onClick={() => void handlePrev()}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#111111] px-3 text-base font-semibold text-white hover:border-white/40 hover:bg-white/10 disabled:opacity-40 transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Prev
          </button>
          <button
            type="button"
            disabled={busy || enabledSteps.length === 0}
            onClick={() => void handleNext()}
            title={nextStep ? `Switch live to: ${nextStep.label}` : "Next Phase"}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-white px-4 text-[17px] font-black text-black hover:bg-neutral-200 disabled:opacity-40 transition"
          >
            Next Phase
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Manage Sequence Modal */}
      {manageOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm"
            onClick={() => setManageOpen(false)}
          >
            <div
              className="my-auto flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-white/20 bg-[#0A0A0A] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/15 px-6 py-4">
                <div>
                  <h2 className="text-xl font-bold uppercase tracking-wider text-white">
                    Manage Broadcast Sequence
                  </h2>
                  <p className="mt-0.5 text-base text-[#A1A1AA]">
                    Configure the phase order for Next/Prev Live transitions on /overlay/live
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleResetDefault()}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/15 bg-[#111111] px-3.5 py-2 text-base font-medium text-white hover:border-white/40"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reset Default
                  </button>
                  <button
                    type="button"
                    onClick={() => setManageOpen(false)}
                    className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg p-2 text-[#A1A1AA] hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Add Phase Row */}
              <div className="shrink-0 border-b border-white/15 bg-black p-5">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="flex-1 min-w-[180px]">
                    <label className="mb-1.5 block text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                      Phase Type
                    </label>
                    <select
                      value={newPhase}
                      onChange={(e) => setNewPhase(e.target.value as PhaseType)}
                      className="min-h-[42px] w-full rounded-lg border border-white/15 bg-[#111111] px-3.5 py-2 text-base text-white focus:border-white/50 focus:outline-none"
                    >
                      {PHASE_META_LIST.map((m) => (
                        <option key={m.phase} value={m.phase}>
                          {m.label} ({m.overlayPath})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex-1 min-w-[180px]">
                    <label className="mb-1.5 block text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
                      Custom Step Label (Optional)
                    </label>
                    <input
                      type="text"
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      placeholder={PHASE_META_MAP[newPhase].label}
                      className="min-h-[42px] w-full rounded-lg border border-white/15 bg-[#111111] px-3.5 py-2 text-base text-white placeholder:text-neutral-500 focus:border-white/50 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleAddStep()}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-white px-4 py-2 text-base font-bold text-black hover:bg-neutral-200 transition"
                  >
                    <Plus className="h-4 w-4" />
                    Add Phase
                  </button>
                </div>
              </div>

              {/* Steps List */}
              <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-5">
                {sequence.steps.map((step, idx) => {
                  const isActive = step.id === sequence.activeStepId;
                  const meta = PHASE_META_MAP[step.phase];
                  return (
                    <div
                      key={step.id}
                      className={`flex items-center gap-3 rounded-lg border px-3.5 py-2.5 ${
                        isActive
                          ? "border-white/40 bg-white/10"
                          : "border-white/15 bg-black"
                      }`}
                    >
                      <span className="w-6 text-center font-mono text-base text-[#A1A1AA]">
                        {idx + 1}
                      </span>

                      <input
                        type="text"
                        value={step.label}
                        onChange={(e) =>
                          void handleRenameStep(step.id, e.target.value)
                        }
                        className="min-h-[42px] min-w-0 flex-1 rounded-md border border-white/15 bg-[#111111] px-3 py-2 text-base font-medium text-white focus:border-white/50 focus:outline-none"
                      />

                      <span
                        className={`shrink-0 rounded border px-2.5 py-1 text-sm font-semibold uppercase ${meta.accentClass}`}
                      >
                        {meta.shortLabel}
                      </span>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleToggleEnabled(step.id)}
                          title={step.enabled ? "Disable step" : "Enable step"}
                          className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md p-2 ${
                            step.enabled
                              ? "text-white hover:bg-white/10"
                              : "text-neutral-600 hover:bg-white/10"
                          }`}
                        >
                          {step.enabled ? (
                            <Eye className="h-4 w-4" />
                          ) : (
                            <EyeOff className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void handleMoveStep(idx, -1)}
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md p-2 text-[#A1A1AA] hover:bg-white/10 hover:text-white disabled:opacity-30"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sequence.steps.length - 1}
                          onClick={() => void handleMoveStep(idx, 1)}
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md p-2 text-[#A1A1AA] hover:bg-white/10 hover:text-white disabled:opacity-30"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={sequence.steps.length <= 1}
                          onClick={() => void handleRemoveStep(step.id)}
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md p-2 text-[#A1A1AA] hover:bg-[#EF4444]/15 hover:text-[#EF4444] disabled:opacity-30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
