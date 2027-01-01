"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Image as ImageIcon, Search, Upload, X } from "lucide-react";
import type { AssetsManifest, HeroAsset, LaneRole, NamedAsset } from "@/types/tournament";
import { uploadAssetFile } from "./types";

export function focusFieldControl(e: React.MouseEvent<HTMLElement>) {
  const target = e.target as HTMLElement | null;
  if (!target) return;
  if (
    target.closest(
      'button, input, select, textarea, a, [data-picker-modal="true"]'
    )
  ) {
    return;
  }

  const pickerTrigger = e.currentTarget.querySelector<HTMLButtonElement>(
    "[data-picker-trigger]:not([disabled])"
  );
  if (pickerTrigger) {
    pickerTrigger.click();
    return;
  }

  const control = e.currentTarget.querySelector<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  >(
    'input:not([type="hidden"]):not([type="file"]):not([disabled]), select:not([disabled]), textarea:not([disabled])'
  );
  if (!control) return;

  if (
    control instanceof HTMLInputElement &&
    (control.type === "checkbox" || control.type === "radio")
  ) {
    control.click();
    return;
  }

  control.focus();
  if (control instanceof HTMLSelectElement) {
    try {
      (control as HTMLSelectElement & { showPicker?: () => void }).showPicker?.();
    } catch {
      // focus() fallback
    }
  } else if (control instanceof HTMLInputElement && control.type === "color") {
    control.click();
  }
}

export interface NumberInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "onChange"
  > {
  value: number;
  onValueChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  fallbackValue?: number;
}

export function NumberInput({
  value,
  onValueChange,
  min,
  max,
  step,
  fallbackValue,
  onFocus,
  onBlur,
  ...rest
}: NumberInputProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState<string>(String(value));

  const clamp = (num: number): number => {
    let out = num;
    if (min !== undefined) out = Math.max(min, out);
    if (max !== undefined) out = Math.min(max, out);
    return out;
  };

  const resolvedFallback = clamp(fallbackValue ?? min ?? 0);

  return (
    <input
      {...rest}
      type="number"
      min={min}
      max={max}
      step={step}
      value={focused ? draft : String(value)}
      onFocus={(e) => {
        setFocused(true);
        setDraft(String(value));
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        const trimmed = draft.trim();
        if (trimmed === "") {
          if (value !== resolvedFallback) {
            onValueChange(resolvedFallback);
          }
        } else {
          const parsed = Number(trimmed);
          const next = Number.isFinite(parsed)
            ? clamp(parsed)
            : resolvedFallback;
          if (next !== value) {
            onValueChange(next);
          }
        }
        onBlur?.(e);
      }}
      onChange={(e) => {
        const raw = e.target.value;
        if (raw === "") {
          setDraft("");
          onValueChange(resolvedFallback);
          return;
        }
        const normalized = raw.replace(/^(-?)0+(\d)/, "$1$2");
        setDraft(normalized);
        const parsed = Number(normalized);
        if (Number.isFinite(parsed)) {
          onValueChange(clamp(parsed));
        }
      }}
    />
  );
}

interface ImageUploadInputProps {
  label?: string;
  value: string;
  onChange: (url: string) => void;
  category?: string;
  placeholder?: string;
  compact?: boolean;
  onUploaded?: () => void;
}

export function ImageUploadInput({
  label,
  value,
  onChange,
  category = "logo",
  placeholder = "/assets/... or https://...",
  compact = false,
  onUploaded,
}: ImageUploadInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErr(null);
    try {
      const res = await uploadAssetFile(file, category);
      onChange(res.url);
      onUploaded?.();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-1.5 cursor-pointer" onClick={focusFieldControl}>
      {label && (
        <label className="block cursor-pointer text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
          {label}
        </label>
      )}
      <div className="flex items-center gap-2">
        {value && !compact && (
          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md border border-white/15 bg-[#111111] flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt=""
              className="h-full w-full object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.opacity = "0.2";
              }}
            />
          </div>
        )}
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="min-h-[42px] min-w-0 flex-1 rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-white placeholder:text-neutral-500 focus:border-white/50 focus:outline-none"
        />
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFile}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          title="Upload image"
          className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#111111] px-3.5 py-2 text-base font-medium text-white hover:border-white/40 hover:bg-white/10 disabled:opacity-50"
        >
          <Upload className="h-4 w-4" />
          {!compact && (uploading ? "..." : "Upload")}
        </button>
      </div>
      {err && <p className="text-sm text-[#EF4444]">{err}</p>}
    </div>
  );
}

interface LogoUploadButtonProps {
  value: string;
  onChange: (url: string) => void;
  category?: string;
  title?: string;
  onUploaded?: () => void;
}

export function LogoUploadButton({
  value,
  onChange,
  category = "logo",
  title = "Click to upload team logo",
  onUploaded,
}: LogoUploadButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadAssetFile(file, category);
      onChange(res.url);
      onUploaded?.();
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFile}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        title={uploading ? "Uploading logo..." : title}
        className="group relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-white/20 bg-[#111111] transition hover:border-white/60 disabled:opacity-50"
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={value}
            alt="Team logo"
            className="h-full w-full object-contain p-1"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.opacity = "0.2";
            }}
          />
        ) : (
          <Upload className="h-4 w-4 text-[#A1A1AA] group-hover:text-white" />
        )}
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/65 opacity-0 transition group-hover:opacity-100">
          <Upload className="h-4 w-4 text-white" />
        </span>
      </button>
    </>
  );
}

interface HeroPickerButtonProps {
  heroes: HeroAsset[];
  selectedHero: string;
  selectedImg?: string;
  excludedHeroes?: string[];
  onSelect: (hero: { name: string; img: string }) => void;
  size?: "sm" | "md" | "ban";
  compact?: boolean;
  placeholder?: string;
  accent?: "blue" | "red" | "neutral";
  className?: string;
  buttonRef?: React.Ref<HTMLButtonElement>;
}

export function HeroPickerButton({
  heroes,
  selectedHero,
  selectedImg,
  excludedHeroes,
  onSelect,
  size = "md",
  compact = false,
  placeholder = "Pick Hero",
  accent = "neutral",
  className = "",
  buttonRef,
}: HeroPickerButtonProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const excludedSet = useMemo(() => {
    const selectedLower = selectedHero.trim().toLowerCase();
    const set = new Set<string>();
    for (const heroName of excludedHeroes ?? []) {
      const lower = heroName.trim().toLowerCase();
      if (lower && lower !== selectedLower) {
        set.add(lower);
      }
    }
    return set;
  }, [excludedHeroes, selectedHero]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return heroes.filter((h) => {
      const lower = h.name.toLowerCase();
      if (excludedSet.has(lower)) return false;
      if (!q) return true;
      return lower.includes(q);
    });
  }, [heroes, query, excludedSet]);

  useEffect(() => {
    if (!open) return;
    searchInputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open || filtered.length === 0) return;
    const clampedIndex = Math.min(highlightedIndex, filtered.length - 1);
    rowRefs.current[clampedIndex]?.scrollIntoView({ block: "nearest" });
  }, [open, highlightedIndex, filtered.length]);

  const handleSelectHero = (hero: HeroAsset) => {
    onSelect({ name: hero.name, img: hero.img });
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filtered.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filtered.length);
      }
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filtered.length > 0) {
        setHighlightedIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
      return;
    }

    if (e.key === "Enter") {
      const target = e.target as HTMLElement | null;
      if (target?.tagName === "BUTTON") {
        return;
      }
      if (filtered.length > 0) {
        const clampedIndex = Math.min(highlightedIndex, filtered.length - 1);
        const hero = filtered[clampedIndex];
        if (hero) {
          e.preventDefault();
          e.stopPropagation();
          handleSelectHero(hero);
        }
      }
    }
  };

  const borderClass =
    accent === "blue"
      ? "border-white/15 border-l-2 border-l-[#3B82F6] hover:border-white/40"
      : accent === "red"
        ? "border-white/15 border-l-2 border-l-[#EF4444] hover:border-white/40"
        : "border-white/15 hover:border-white/40";

  const isBan = size === "ban";
  const sizeClasses = isBan
    ? "h-11 gap-2 px-2 py-1 text-base"
    : compact || size === "sm"
      ? "h-10 gap-2 px-2.5 py-1 text-base"
      : "min-h-[42px] gap-2.5 px-3.5 py-2 text-base";

  const imgClasses = isBan
    ? "h-7 w-7"
    : compact || size === "sm"
      ? "h-7 w-7"
      : "h-8 w-8";

  const activeIndex =
    filtered.length === 0 ? -1 : Math.min(highlightedIndex, filtered.length - 1);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-picker-trigger="hero"
        onClick={() => {
          setQuery("");
          setHighlightedIndex(0);
          setOpen(true);
        }}
        className={`flex w-full cursor-pointer items-center rounded-lg border bg-black text-left transition ${borderClass} ${sizeClasses} ${className}`}
      >
        <div
          className={`shrink-0 overflow-hidden rounded bg-[#111111] border border-white/15 flex items-center justify-center ${imgClasses}`}
        >
          {selectedImg ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={selectedImg}
              alt={selectedHero}
              className="h-full w-full object-cover object-top"
            />
          ) : (
            <ImageIcon className="h-4 w-4 text-[#A1A1AA]" />
          )}
        </div>
        <span
          className={`truncate font-semibold ${
            selectedHero ? "text-white" : "text-neutral-500"
          }`}
        >
          {selectedHero || placeholder}
        </span>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            data-picker-modal="true"
            className="fixed inset-0 z-50 flex items-start justify-center bg-black/80 px-4 pt-[10vh] pb-4 backdrop-blur-sm"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Select Hero"
              onKeyDown={handleKeyDown}
              className="flex h-[580px] max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-white/20 bg-[#0A0A0A] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between border-b border-white/15 px-4 py-3">
                <h3 className="text-lg font-bold uppercase tracking-wider text-white">
                  Select Hero ({filtered.length})
                </h3>
                <button
                  type="button"
                  aria-label="Close hero picker"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpen(false);
                  }}
                  className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg p-1.5 text-[#A1A1AA] hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="shrink-0 border-b border-white/15 p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    autoFocus
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setHighlightedIndex(0);
                    }}
                    placeholder="Search hero name..."
                    className="min-h-[42px] w-full rounded-lg border border-white/15 bg-black py-2 pl-10 pr-3.5 text-base text-white placeholder:text-neutral-500 focus:border-white/50 focus:outline-none"
                  />
                </div>
              </div>

              <div
                role="listbox"
                aria-label="Hero list"
                className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2"
              >
                {filtered.length === 0 ? (
                  <div className="py-10 text-center text-base text-[#A1A1AA]">
                    No heroes found for &ldquo;{query.trim()}&rdquo;
                  </div>
                ) : (
                  filtered.map((hero, idx) => {
                    const isSelected =
                      hero.name.toLowerCase() === selectedHero.toLowerCase();
                    const isHighlighted = idx === activeIndex;
                    return (
                      <button
                        key={hero.name}
                        ref={(el) => {
                          rowRefs.current[idx] = el;
                        }}
                        type="button"
                        role="option"
                        aria-selected={isHighlighted}
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        onClick={() => handleSelectHero(hero)}
                        className={`flex w-full shrink-0 cursor-pointer items-center gap-3 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                          isHighlighted
                            ? "border-white bg-white text-black"
                            : isSelected
                              ? "border-white/30 bg-[#141414] text-white"
                              : "border-transparent bg-transparent text-white hover:bg-white/10"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={hero.img}
                          alt={hero.name}
                          loading="lazy"
                          className={`h-10 w-10 shrink-0 rounded object-cover object-top border ${
                            isHighlighted ? "border-black/20" : "border-white/15"
                          }`}
                        />
                        <span
                          className={`min-w-0 flex-1 truncate text-base font-medium ${
                            isHighlighted ? "font-semibold text-black" : "text-white"
                          }`}
                        >
                          {hero.name}
                        </span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {isSelected && (
                            <span
                              className={`rounded border px-1.5 py-0.5 text-sm font-bold uppercase tracking-wider ${
                                isHighlighted
                                  ? "border-black/30 bg-black/10 text-black"
                                  : "border-white/25 bg-white/10 text-white"
                              }`}
                            >
                              SELECTED
                            </span>
                          )}
                          {isHighlighted && (
                            <span className="rounded border border-black/30 bg-black px-1.5 py-0.5 text-sm font-bold uppercase tracking-wider text-white">
                              ENTER
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/15 bg-[#080808] px-4 py-2.5">
                <span className="text-sm text-[#A1A1AA]">
                  ↑↓ Navigate • Enter Select • Esc Close
                </span>
                {selectedHero && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect({ name: "", img: "" });
                      setOpen(false);
                    }}
                    className="cursor-pointer rounded-md border border-white/15 bg-[#111111] px-2.5 py-1 text-sm font-semibold uppercase tracking-wider text-[#E4E4E7] transition hover:border-[#EF4444]/60 hover:text-[#EF4444]"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

interface ItemPickerButtonProps {
  items: NamedAsset[];
  selectedItem: string;
  onSelect: (itemName: string) => void;
  slotIndex?: number;
  buttonRef?: React.Ref<HTMLButtonElement>;
}

export function ItemPickerButton({
  items,
  selectedItem,
  onSelect,
  slotIndex,
  buttonRef,
}: ItemPickerButtonProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const selectedObj = useMemo(
    () => items.find((i) => i.name === selectedItem),
    [items, selectedItem]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => i.name.toLowerCase().includes(q));
  }, [items, query]);

  useEffect(() => {
    if (!open) return;
    searchInputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open || filtered.length === 0) return;
    const clampedIndex = Math.min(highlightedIndex, filtered.length - 1);
    itemRefs.current[clampedIndex]?.scrollIntoView({ block: "nearest" });
  }, [open, highlightedIndex, filtered.length]);

  const getColumnCount = () => {
    const gridEl = gridRef.current;
    if (!gridEl || typeof window === "undefined") return 6;
    const cols = window
      .getComputedStyle(gridEl)
      .gridTemplateColumns.split(" ")
      .filter(Boolean).length;
    return Math.max(1, cols);
  };

  const handleSelectItem = (itemName: string) => {
    onSelect(itemName);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      return;
    }

    if (filtered.length === 0) return;

    const current = Math.min(highlightedIndex, filtered.length - 1);
    const cols = getColumnCount();
    const isTypingInSearch =
      e.target === searchInputRef.current && query.length > 0;

    if (e.key === "ArrowRight" && !isTypingInSearch) {
      e.preventDefault();
      setHighlightedIndex((current + 1) % filtered.length);
      return;
    }

    if (e.key === "ArrowLeft" && !isTypingInSearch) {
      e.preventDefault();
      setHighlightedIndex((current - 1 + filtered.length) % filtered.length);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = current + cols;
      if (next < filtered.length) {
        setHighlightedIndex(next);
      } else if (filtered.length <= cols) {
        setHighlightedIndex((current + 1) % filtered.length);
      } else {
        setHighlightedIndex(current % cols);
      }
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = current - cols;
      if (prev >= 0) {
        setHighlightedIndex(prev);
      } else if (filtered.length <= cols) {
        setHighlightedIndex((current - 1 + filtered.length) % filtered.length);
      } else {
        const col = current % cols;
        const lastRowStart =
          Math.floor((filtered.length - 1) / cols) * cols;
        const candidate = lastRowStart + col;
        setHighlightedIndex(
          candidate < filtered.length ? candidate : filtered.length - 1
        );
      }
      return;
    }

    if (e.key === "Enter") {
      const target = e.target as HTMLElement | null;
      if (target?.tagName === "BUTTON") {
        return;
      }
      const item = filtered[current];
      if (item) {
        e.preventDefault();
        handleSelectItem(item.name);
      }
    }
  };

  const activeIndex =
    filtered.length === 0 ? -1 : Math.min(highlightedIndex, filtered.length - 1);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-picker-trigger="item"
        onClick={() => {
          setQuery("");
          setHighlightedIndex(0);
          setOpen(true);
        }}
        title={selectedItem || `Item Slot ${(slotIndex ?? 0) + 1}`}
        className="relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-black hover:border-white/50 transition"
      >
        {selectedObj ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={selectedObj.img}
            alt={selectedObj.name}
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="text-sm font-semibold text-neutral-500">
            {slotIndex !== undefined ? slotIndex + 1 : "+"}
          </span>
        )}
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            data-picker-modal="true"
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 px-4 pt-[10vh] pb-4 backdrop-blur-sm"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Select Item"
              onKeyDown={handleKeyDown}
              className="flex h-[580px] max-h-[80vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/20 bg-[#0A0A0A] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between border-b border-white/15 px-5 py-4">
                <h3 className="text-lg font-bold uppercase tracking-wider text-white">
                  Select Item ({filtered.length})
                </h3>
                <div className="flex items-center gap-2">
                  {selectedItem && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectItem("");
                      }}
                      className="min-h-[38px] cursor-pointer rounded-lg border border-white/15 bg-[#111111] px-3.5 py-1.5 text-base font-medium text-[#E4E4E7] hover:border-[#EF4444]/60 hover:text-[#EF4444]"
                    >
                      Clear Slot
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Close item picker"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpen(false);
                    }}
                    className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg p-2 text-[#A1A1AA] hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="shrink-0 border-b border-white/15 p-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    autoFocus
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setHighlightedIndex(0);
                    }}
                    placeholder="Search item..."
                    className="min-h-[42px] w-full rounded-lg border border-white/15 bg-black py-2.5 pl-10 pr-3.5 text-base text-white placeholder:text-neutral-500 focus:border-white/50 focus:outline-none"
                  />
                </div>
              </div>

              <div
                ref={gridRef}
                role="listbox"
                aria-label="Item list"
                className="grid min-h-0 flex-1 content-start grid-cols-3 gap-2.5 overflow-y-auto p-4 sm:grid-cols-5 md:grid-cols-6"
              >
                {filtered.length === 0 ? (
                  <div className="col-span-full py-10 text-center text-base text-[#A1A1AA]">
                    No items found for &ldquo;{query.trim()}&rdquo;
                  </div>
                ) : (
                  filtered.map((item, idx) => {
                    const isSelected = item.name === selectedItem;
                    const isHighlighted = idx === activeIndex;
                    return (
                      <button
                        key={item.name}
                        ref={(el) => {
                          itemRefs.current[idx] = el;
                        }}
                        type="button"
                        role="option"
                        aria-selected={isHighlighted}
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        onClick={() => handleSelectItem(item.name)}
                        className={`flex cursor-pointer flex-col items-center rounded-lg border p-2 transition ${
                          isHighlighted
                            ? "border-white bg-white text-black ring-2 ring-white/60"
                            : isSelected
                              ? "border-white/40 bg-[#141414] text-white"
                              : "border-white/15 bg-black hover:border-white/40 hover:bg-[#111111]"
                        }`}
                      >
                        <div className="h-12 w-12 overflow-hidden rounded bg-[#111111]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.img}
                            alt={item.name}
                            loading="lazy"
                            className="h-full w-full object-contain"
                          />
                        </div>
                        <span
                          className={`mt-1.5 line-clamp-2 w-full text-center text-sm leading-snug ${
                            isHighlighted
                              ? "text-black font-bold"
                              : isSelected
                                ? "text-white font-semibold"
                                : "text-[#E4E4E7]"
                          }`}
                        >
                          {item.name}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/15 bg-[#080808] px-4 py-2.5">
                <span className="text-sm text-[#A1A1AA]">
                  ↑↓←→ Navigate • Enter Select • Esc Close
                </span>
                {selectedItem && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectItem("");
                    }}
                    className="cursor-pointer rounded-md border border-white/15 bg-[#111111] px-2.5 py-1 text-sm font-semibold uppercase tracking-wider text-[#E4E4E7] transition hover:border-[#EF4444]/60 hover:text-[#EF4444]"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

interface LaneSelectProps {
  value: LaneRole;
  onChange: (lane: LaneRole) => void;
  disabledLanes?: LaneRole[];
  compact?: boolean;
  className?: string;
}

const LANE_OPTIONS: { value: LaneRole; label: string }[] = [
  { value: "exp", label: "EXP" },
  { value: "junggle", label: "Jungle" },
  { value: "mid", label: "Mid" },
  { value: "gold", label: "Gold" },
  { value: "roam", label: "Roam" },
  { value: "none", label: "None" },
];

export function LaneSelect({
  value,
  onChange,
  disabledLanes,
  compact = false,
  className = "",
}: LaneSelectProps) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as LaneRole)}
      className={`w-full cursor-pointer rounded-lg border border-white/15 bg-black font-medium text-white focus:border-white/50 focus:outline-none ${
        compact ? "h-10 px-2.5 text-base" : "min-h-[40px] px-3 py-2 text-base"
      } ${className}`}
    >
      {LANE_OPTIONS.map((opt) => {
        const isDisabled =
          opt.value !== "none" &&
          opt.value !== value &&
          Boolean(disabledLanes?.includes(opt.value));
        return (
          <option key={opt.value} value={opt.value} disabled={isDisabled}>
            {isDisabled ? `${opt.label} (Taken)` : opt.label}
          </option>
        );
      })}
    </select>
  );
}

interface PlayerPhotoPickerProps {
  assets: AssetsManifest | null;
  value: string;
  onChange: (url: string) => void;
  compact?: boolean;
  onUploaded?: () => void;
}

export function PlayerPhotoPicker({
  assets,
  value,
  onChange,
  compact = false,
  onUploaded,
}: PlayerPhotoPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const players = useMemo(() => {
    const list = assets?.players ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || p.team.toLowerCase().includes(q)
    );
  }, [assets?.players, query]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadAssetFile(file, "player");
      onChange(res.url);
      onUploaded?.();
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleUpload}
      />
      {compact ? (
        <button
          type="button"
          data-picker-trigger="photo"
          onClick={() => setOpen(true)}
          title={value ? `Player photo (${value})` : "Select or upload player photo"}
          className="group relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-[#111111] transition hover:border-white/50"
        >
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={value}
              alt="Player photo"
              className="h-full w-full object-cover object-top"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.opacity = "0.2";
              }}
            />
          ) : (
            <ImageIcon className="h-4 w-4 text-[#A1A1AA] group-hover:text-white" />
          )}
        </button>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-picker-trigger="photo"
            onClick={() => setOpen(true)}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#111111] px-3 py-2 text-base font-medium text-white hover:border-white/40 hover:bg-white/10"
          >
            <ImageIcon className="h-4 w-4 text-[#A1A1AA]" />
            Gallery
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#111111] px-3 py-2 text-base font-medium text-white hover:border-white/40 hover:bg-white/10 disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {uploading ? "..." : "Upload"}
          </button>
        </div>
      )}

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            data-picker-modal="true"
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 px-4 pt-[10vh] pb-4 backdrop-blur-sm"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
          >
            <div
              className="flex h-[580px] max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-white/20 bg-[#0A0A0A] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between border-b border-white/15 px-5 py-4">
                <h3 className="text-lg font-bold uppercase tracking-wider text-white">
                  Select Player Cutout Photo
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileRef.current?.click();
                    }}
                    disabled={uploading}
                    className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/20 bg-[#111111] px-3.5 py-1.5 text-base font-semibold text-white hover:border-white/50 hover:bg-white/10 disabled:opacity-50"
                  >
                    <Upload className="h-4 w-4" />
                    {uploading ? "Uploading..." : "Upload Photo"}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpen(false);
                    }}
                    className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg p-2 text-[#A1A1AA] hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>
              <div className="shrink-0 space-y-2.5 border-b border-white/15 p-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
                  <input
                    type="text"
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter by player or team folder..."
                    className="min-h-[42px] w-full rounded-lg border border-white/15 bg-black py-2 pl-10 pr-3.5 text-base text-white placeholder:text-neutral-500 focus:border-white/50 focus:outline-none"
                  />
                </div>
                <input
                  type="text"
                  value={value}
                  onChange={(e) => onChange(e.target.value)}
                  placeholder="Or paste custom photo URL..."
                  className="min-h-[42px] w-full rounded-lg border border-white/15 bg-black px-3.5 py-2 text-base text-white placeholder:text-neutral-500 focus:border-white/50 focus:outline-none"
                />
              </div>
              <div className="grid min-h-0 flex-1 content-start grid-cols-2 gap-2.5 overflow-y-auto p-4 sm:grid-cols-3 md:grid-cols-4">
                {players.map((p) => {
                  const isSelected = value === p.img;
                  return (
                    <button
                      key={p.img}
                      type="button"
                      onClick={() => {
                        onChange(p.img);
                        setOpen(false);
                      }}
                      className={`flex cursor-pointer flex-col items-center rounded-lg border p-2.5 transition ${
                        isSelected
                          ? "border-white bg-white text-black"
                          : "border-white/15 bg-black hover:border-white/40"
                      }`}
                    >
                      <div className="h-24 w-full overflow-hidden rounded bg-[#111111] flex items-end justify-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.img}
                          alt={p.name}
                          loading="lazy"
                          className="h-full w-full object-contain object-bottom"
                        />
                      </div>
                      <span
                        className={`mt-1.5 w-full truncate text-center text-base font-semibold ${
                          isSelected ? "text-black" : "text-white"
                        }`}
                      >
                        {p.name}
                      </span>
                      <span
                        className={`w-full truncate text-center text-sm ${
                          isSelected ? "text-black/70" : "text-[#A1A1AA]"
                        }`}
                      >
                        {p.team}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
