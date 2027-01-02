"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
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
  const activeIndex = enabledSteps.findIndex(
    (s) => s.id === sequence.activeStepId
  );
  const nextStep =
    enabledSteps.length > 0
      ? enabledSteps[
          (activeIndex + 1 + enabledSteps.length) % enabledSteps.length
        ]
      : null;

  useEffect(() => {
    if (!manageOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setManageOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [manageOpen]);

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
    const activeStillExists = remaining.some(
      (s) => s.id === sequence.activeStepId
    );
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

  const stepProgressLabel =
    enabledSteps.length > 0 && activeIndex >= 0
      ? `Step ${activeIndex + 1} of ${enabledSteps.length}`
      : `${enabledSteps.length} steps`;

  return (
    <div className="border-t border-slate-400/15 bg-[#0B0D11]/90 px-4 py-2">
      <div className="flex flex-wrap items-center gap-3 lg:flex-nowrap">
        {/* Progress readout + Manage trigger */}
        <div className="flex shrink-0 items-center gap-2.5">
          <span className="text-[13px] font-medium tabular-nums text-[#94A3B8]">
            {stepProgressLabel}
          </span>
          <button
            type="button"
            onClick={() => setManageOpen(true)}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:border-slate-400/40 hover:bg-[#222A3A] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
          >
            <ListOrdered className="h-4 w-4 text-[#94A3B8]" />
            <span>Manage</span>
          </button>
        </div>

        {/* Ordered clickable steps */}
        <div
          role="list"
          aria-label="Broadcast sequence steps"
          className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-0.5"
        >
          {sequence.steps.map((step, index) => {
            const isActive = step.id === sequence.activeStepId;
            return (
              <React.Fragment key={step.id}>
                <button
                  type="button"
                  role="listitem"
                  disabled={!step.enabled}
                  aria-current={isActive ? "step" : undefined}
                  onClick={() => void onGoto({ stepId: step.id })}
                  className={`flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70 ${
                    isActive
                      ? "cursor-pointer border-slate-300/45 bg-[#222A3A] text-[#F1F5F9]"
                      : step.enabled
                        ? "cursor-pointer border-slate-400/15 bg-[#12161F] text-[#CBD5E1] hover:border-slate-400/35 hover:bg-[#191F2B] hover:text-[#F1F5F9]"
                        : "cursor-not-allowed border-transparent bg-transparent text-[#94A3B8]/50 line-through"
                  }`}
                >
                  <span
                    className={`text-[13px] tabular-nums ${
                      isActive ? "text-[#10B981] font-semibold" : "text-[#94A3B8]"
                    }`}
                  >
                    {index + 1}.
                  </span>
                  <span className={isActive ? "font-semibold" : undefined}>
                    {step.label}
                  </span>
                </button>
                {index < sequence.steps.length - 1 && (
                  <ChevronRight
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-slate-400/35"
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Prev / Next Phase Controls */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={busy || enabledSteps.length === 0}
            onClick={() => void handlePrev()}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3.5 text-sm font-medium text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 hover:bg-[#222A3A] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Prev</span>
          </button>
          <button
            type="button"
            disabled={busy || enabledSteps.length === 0}
            onClick={() => void handleNext()}
            title={nextStep ? `Switch on air to: ${nextStep.label}` : "Next phase"}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-[#F1F5F9] px-4 text-sm font-semibold text-[#0B0D11] transition-colors duration-150 ease-out hover:bg-[#FFFFFF] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
          >
            <span>Next phase</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Manage Sequence Modal */}
      {manageOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#0B0D11]/80 p-4 backdrop-blur-sm"
            onClick={() => setManageOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Manage broadcast sequence"
              className="my-auto flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-400/25 bg-[#12161F] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-400/15 px-6 py-4">
                <div>
                  <h2 className="font-display text-lg font-bold tracking-tight text-[#F1F5F9]">
                    Manage broadcast sequence
                  </h2>
                  <p className="mt-0.5 text-sm text-[#94A3B8]">
                    Configure the step order for Prev and Next transitions on /overlay/live.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleResetDefault()}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:border-slate-400/40 hover:bg-[#222A3A] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Reset default</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Close sequence manager"
                    onClick={() => setManageOpen(false)}
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#94A3B8] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Add Phase Row */}
              <div className="shrink-0 border-b border-slate-400/15 bg-[#0B0D11]/50 px-6 py-4">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-[180px] flex-1">
                    <label
                      htmlFor="sequence-new-phase"
                      className="mb-1.5 block text-[13px] font-medium text-[#CBD5E1]"
                    >
                      Phase type
                    </label>
                    <select
                      id="sequence-new-phase"
                      value={newPhase}
                      onChange={(e) => setNewPhase(e.target.value as PhaseType)}
                      className="h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm text-[#F1F5F9] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                    >
                      {PHASE_META_LIST.map((m) => (
                        <option key={m.phase} value={m.phase}>
                          {m.label} ({m.overlayPath})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="min-w-[180px] flex-1">
                    <label
                      htmlFor="sequence-new-label"
                      className="mb-1.5 block text-[13px] font-medium text-[#CBD5E1]"
                    >
                      Custom step label (optional)
                    </label>
                    <input
                      id="sequence-new-label"
                      type="text"
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      placeholder={PHASE_META_MAP[newPhase].label}
                      className="h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleAddStep()}
                    className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-[#F1F5F9] px-4 text-sm font-semibold text-[#0B0D11] transition-colors duration-150 ease-out hover:bg-[#FFFFFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add phase</span>
                  </button>
                </div>
              </div>

              {/* Steps List */}
              <div className="min-h-0 flex-1 divide-y divide-slate-400/15 overflow-y-auto px-6 py-2">
                {sequence.steps.map((step, idx) => {
                  const isActive = step.id === sequence.activeStepId;
                  const meta = PHASE_META_MAP[step.phase];
                  return (
                    <div
                      key={step.id}
                      className={`flex items-center gap-3 py-2.5 ${
                        isActive ? "bg-[#222A3A]/60 -mx-6 px-6" : ""
                      }`}
                    >
                      <span
                        className={`w-6 text-center text-sm font-medium tabular-nums ${
                          isActive ? "text-[#10B981]" : "text-[#94A3B8]"
                        }`}
                      >
                        {idx + 1}
                      </span>

                      <input
                        type="text"
                        aria-label={`Step ${idx + 1} label`}
                        value={step.label}
                        onChange={(e) =>
                          void handleRenameStep(step.id, e.target.value)
                        }
                        className="h-10 min-w-0 flex-1 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#F1F5F9] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                      />

                      <span className="shrink-0 text-[13px] font-medium text-[#94A3B8]">
                        {meta.shortLabel}
                      </span>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleToggleEnabled(step.id)}
                          aria-label={
                            step.enabled ? "Disable step" : "Enable step"
                          }
                          title={step.enabled ? "Disable step" : "Enable step"}
                          className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70 ${
                            step.enabled
                              ? "text-[#F1F5F9] hover:bg-[#222A3A]"
                              : "text-[#94A3B8]/50 hover:bg-[#222A3A] hover:text-[#CBD5E1]"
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
                          aria-label="Move step up"
                          onClick={() => void handleMoveStep(idx, -1)}
                          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#94A3B8] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sequence.steps.length - 1}
                          aria-label="Move step down"
                          onClick={() => void handleMoveStep(idx, 1)}
                          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#94A3B8] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={sequence.steps.length <= 1}
                          aria-label="Remove step"
                          onClick={() => void handleRemoveStep(step.id)}
                          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#94A3B8] transition-colors duration-150 ease-out hover:bg-[#EF4444]/15 hover:text-[#EF4444] disabled:cursor-not-allowed disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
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
