"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Image as ImageIcon, Search, Upload, X } from "lucide-react";
import type {
  AssetsManifest,
  HeroAsset,
  LaneRole,
  NamedAsset,
} from "@/types/tournament";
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
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasValidImage = Boolean(value && failedSrc !== value);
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
    <div className="cursor-pointer space-y-1.5" onClick={focusFieldControl}>
      {label && (
        <label className="block cursor-pointer text-[13px] font-medium text-[#CBD5E1]">
          {label}
        </label>
      )}
      <div className="flex items-center gap-2">
        {value && !compact && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-400/15 bg-[#12161F]">
            {hasValidImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={value}
                alt=""
                className="h-full w-full object-contain"
                onError={() => setFailedSrc(value)}
              />
            ) : (
              <ImageIcon className="h-4 w-4 text-[#94A3B8]" />
            )}
          </div>
        )}
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="h-10 min-w-0 flex-1 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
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
          aria-label={uploading ? "Uploading image" : "Upload image"}
          title="Upload image"
          className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 hover:bg-[#222A3A] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
        >
          <Upload className="h-4 w-4 text-[#94A3B8]" />
          {!compact && <span>{uploading ? "Uploading..." : "Upload"}</span>}
        </button>
      </div>
      {err && (
        <p role="alert" className="text-[13px] text-[#FCA5A5]">
          {err}
        </p>
      )}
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
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasValidImage = Boolean(value && failedSrc !== value);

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
        aria-label={uploading ? "Uploading logo" : title}
        title={uploading ? "Uploading logo..." : title}
        className="group relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-slate-400/25 bg-[#191F2B] transition-colors duration-150 ease-out hover:border-slate-400/45 hover:bg-[#222A3A] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
      >
        {hasValidImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={value}
            alt="Team logo"
            className="h-full w-full object-contain p-1"
            onError={() => setFailedSrc(value)}
          />
        ) : (
          <Upload className="h-4 w-4 text-[#94A3B8] group-hover:text-[#F1F5F9]" />
        )}
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0B0D11]/70 opacity-0 transition-opacity duration-150 ease-out group-hover:opacity-100">
          <Upload className="h-4 w-4 text-[#F1F5F9]" />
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
  placeholder = "Pick hero",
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
        setHighlightedIndex(
          (prev) => (prev - 1 + filtered.length) % filtered.length
        );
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

  const surfaceClass =
    accent === "blue"
      ? "border-slate-400/25 bg-blue-500/[0.06] hover:border-slate-400/40 hover:bg-blue-500/[0.10]"
      : accent === "red"
        ? "border-slate-400/25 bg-red-500/[0.06] hover:border-slate-400/40 hover:bg-red-500/[0.10]"
        : "border-slate-400/25 bg-[#191F2B] hover:border-slate-400/40 hover:bg-[#222A3A]";

  const isBan = size === "ban";
  const sizeClasses = isBan
    ? "h-10 gap-2 px-2 py-1 text-sm"
    : compact || size === "sm"
      ? "h-10 gap-2 px-2.5 py-1 text-sm"
      : "min-h-[40px] gap-2.5 px-3 py-1.5 text-sm";

  const imgClasses = isBan
    ? "h-7 w-7"
    : compact || size === "sm"
      ? "h-7 w-7"
      : "h-7 w-7";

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
        className={`flex w-full cursor-pointer items-center rounded-lg border text-left transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70 ${surfaceClass} ${sizeClasses} ${className}`}
      >
        <div
          className={`flex shrink-0 items-center justify-center overflow-hidden rounded border border-slate-400/15 bg-[#12161F] ${imgClasses}`}
        >
          {selectedImg ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={selectedImg}
              alt={selectedHero}
              className="h-full w-full object-cover object-top"
            />
          ) : (
            <ImageIcon className="h-4 w-4 text-[#94A3B8]" />
          )}
        </div>
        <span
          className={`truncate font-medium ${
            selectedHero ? "text-[#F1F5F9]" : "text-[#94A3B8]"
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
            className="fixed inset-0 z-50 flex items-start justify-center bg-[#0B0D11]/80 px-4 pt-[10vh] pb-4 backdrop-blur-sm"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Select hero"
              onKeyDown={handleKeyDown}
              className="flex h-[580px] max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-slate-400/25 bg-[#12161F] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between border-b border-slate-400/15 px-4 py-3">
                <h3 className="font-display text-lg font-bold tracking-tight text-[#F1F5F9]">
                  Select hero{" "}
                  <span className="font-sans text-sm font-medium tabular-nums text-[#94A3B8]">
                    ({filtered.length})
                  </span>
                </h3>
                <button
                  type="button"
                  aria-label="Close hero picker"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpen(false);
                  }}
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#94A3B8] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="shrink-0 border-b border-slate-400/15 p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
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
                    className="h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] pl-9 pr-9 text-sm text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => {
                        setQuery("");
                        setHighlightedIndex(0);
                        searchInputRef.current?.focus();
                      }}
                      className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#94A3B8] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div
                role="listbox"
                aria-label="Hero list"
                className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2"
              >
                {filtered.length === 0 ? (
                  <div className="py-10 text-center text-sm text-[#94A3B8]">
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
                        className={`flex w-full shrink-0 cursor-pointer items-center gap-3 rounded-lg border px-2.5 py-2 text-left transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70 ${
                          isHighlighted
                            ? "border-slate-300/35 bg-[#222A3A] text-[#F1F5F9]"
                            : isSelected
                              ? "border-slate-400/25 bg-[#191F2B] text-[#F1F5F9]"
                              : "border-transparent bg-transparent text-[#CBD5E1] hover:bg-[#191F2B] hover:text-[#F1F5F9]"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={hero.img}
                          alt={hero.name}
                          loading="lazy"
                          className="h-9 w-9 shrink-0 rounded border border-slate-400/15 object-cover object-top"
                        />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {hero.name}
                        </span>
                        {isSelected && (
                          <Check
                            aria-label="Selected"
                            className="h-4 w-4 shrink-0 text-[#F1F5F9]"
                          />
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-400/15 bg-[#0B0D11]/60 px-4 py-2.5">
                <span className="text-[13px] text-[#94A3B8]">
                  Arrow keys to navigate, Enter to select, Esc to close
                </span>
                {selectedHero && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect({ name: "", img: "" });
                      setOpen(false);
                    }}
                    className="cursor-pointer rounded-md border border-slate-400/25 bg-[#191F2B] px-2.5 py-1 text-[13px] font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:border-[#EF4444]/50 hover:text-[#FCA5A5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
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
        const lastRowStart = Math.floor((filtered.length - 1) / cols) * cols;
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
        title={selectedItem || `Item slot ${(slotIndex ?? 0) + 1}`}
        aria-label={selectedItem || `Select item for slot ${(slotIndex ?? 0) + 1}`}
        className="relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-slate-400/25 bg-[#191F2B] transition-colors duration-150 ease-out hover:border-slate-400/45 hover:bg-[#222A3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
      >
        {selectedObj ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={selectedObj.img}
            alt={selectedObj.name}
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="text-[13px] font-medium tabular-nums text-[#94A3B8]">
            {slotIndex !== undefined ? slotIndex + 1 : "+"}
          </span>
        )}
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            data-picker-modal="true"
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0B0D11]/80 px-4 pt-[10vh] pb-4 backdrop-blur-sm"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Select item"
              onKeyDown={handleKeyDown}
              className="flex h-[580px] max-h-[80vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-400/25 bg-[#12161F] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between border-b border-slate-400/15 px-5 py-3.5">
                <h3 className="font-display text-lg font-bold tracking-tight text-[#F1F5F9]">
                  Select item{" "}
                  <span className="font-sans text-sm font-medium tabular-nums text-[#94A3B8]">
                    ({filtered.length})
                  </span>
                </h3>
                <div className="flex items-center gap-2">
                  {selectedItem && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectItem("");
                      }}
                      className="h-9 cursor-pointer rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:border-[#EF4444]/50 hover:text-[#FCA5A5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                    >
                      Clear slot
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Close item picker"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpen(false);
                    }}
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#94A3B8] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="shrink-0 border-b border-slate-400/15 p-3.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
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
                    className="h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] pl-9 pr-9 text-sm text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => {
                        setQuery("");
                        setHighlightedIndex(0);
                        searchInputRef.current?.focus();
                      }}
                      className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#94A3B8] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div
                ref={gridRef}
                role="listbox"
                aria-label="Item list"
                className="grid min-h-0 flex-1 content-start grid-cols-3 gap-2 overflow-y-auto p-4 sm:grid-cols-5 md:grid-cols-6"
              >
                {filtered.length === 0 ? (
                  <div className="col-span-full py-10 text-center text-sm text-[#94A3B8]">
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
                        className={`flex cursor-pointer flex-col items-center rounded-lg border p-2 transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70 ${
                          isHighlighted
                            ? "border-slate-300/45 bg-[#222A3A] text-[#F1F5F9]"
                            : isSelected
                              ? "border-slate-300/30 bg-[#191F2B] text-[#F1F5F9]"
                              : "border-slate-400/15 bg-[#0B0D11]/60 text-[#CBD5E1] hover:border-slate-400/35 hover:bg-[#191F2B]"
                        }`}
                      >
                        <div className="h-12 w-12 overflow-hidden rounded bg-[#12161F]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.img}
                            alt={item.name}
                            loading="lazy"
                            className="h-full w-full object-contain"
                          />
                        </div>
                        <span
                          className={`mt-1.5 line-clamp-2 w-full text-center text-[13px] leading-snug ${
                            isHighlighted || isSelected
                              ? "font-semibold text-[#F1F5F9]"
                              : "text-[#CBD5E1]"
                          }`}
                        >
                          {item.name}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-400/15 bg-[#0B0D11]/60 px-4 py-2.5">
                <span className="text-[13px] text-[#94A3B8]">
                  Arrow keys to navigate, Enter to select, Esc to close
                </span>
                {selectedItem && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectItem("");
                    }}
                    className="cursor-pointer rounded-md border border-slate-400/25 bg-[#191F2B] px-2.5 py-1 text-[13px] font-medium text-[#CBD5E1] transition-colors duration-150 ease-out hover:border-[#EF4444]/50 hover:text-[#FCA5A5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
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
      className={`w-full cursor-pointer rounded-lg border border-slate-400/25 bg-[#191F2B] font-medium text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70 ${
        compact ? "h-10 px-2.5 text-sm" : "h-10 px-3 text-sm"
      } ${className}`}
    >
      {LANE_OPTIONS.map((opt) => {
        const isDisabled =
          opt.value !== "none" &&
          opt.value !== value &&
          Boolean(disabledLanes?.includes(opt.value));
        return (
          <option key={opt.value} value={opt.value} disabled={isDisabled}>
            {isDisabled ? `${opt.label} (taken)` : opt.label}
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
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasValidImage = Boolean(value && failedSrc !== value);

  const players = useMemo(() => {
    const list = assets?.players ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || p.team.toLowerCase().includes(q)
    );
  }, [assets?.players, query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const res = await uploadAssetFile(file, "player");
      onChange(res.url);
      onUploaded?.();
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Upload failed");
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
          aria-label={value ? "Change player photo" : "Select or upload player photo"}
          title={
            value ? `Player photo (${value})` : "Select or upload player photo"
          }
          className="group relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-slate-400/25 bg-[#191F2B] transition-colors duration-150 ease-out hover:border-slate-400/45 hover:bg-[#222A3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
        >
          {hasValidImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={value}
              alt="Player photo"
              className="h-full w-full object-cover object-top"
              onError={() => setFailedSrc(value)}
            />
          ) : (
            <ImageIcon className="h-4 w-4 text-[#94A3B8] group-hover:text-[#F1F5F9]" />
          )}
        </button>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-picker-trigger="photo"
            onClick={() => setOpen(true)}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 hover:bg-[#222A3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
          >
            <ImageIcon className="h-4 w-4 text-[#94A3B8]" />
            <span>Gallery</span>
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 hover:bg-[#222A3A] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
          >
            <Upload className="h-4 w-4 text-[#94A3B8]" />
            <span>{uploading ? "Uploading..." : "Upload"}</span>
          </button>
        </div>
      )}

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            data-picker-modal="true"
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0B0D11]/80 px-4 pt-[10vh] pb-4 backdrop-blur-sm"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Select player cutout photo"
              className="flex h-[580px] max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-400/25 bg-[#12161F] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between border-b border-slate-400/15 px-5 py-3.5">
                <h3 className="font-display text-lg font-bold tracking-tight text-[#F1F5F9]">
                  Select player cutout photo
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileRef.current?.click();
                    }}
                    disabled={uploading}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm font-medium text-[#F1F5F9] transition-colors duration-150 ease-out hover:border-slate-400/40 hover:bg-[#222A3A] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                  >
                    <Upload className="h-4 w-4 text-[#94A3B8]" />
                    <span>{uploading ? "Uploading..." : "Upload photo"}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Close photo picker"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpen(false);
                    }}
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#94A3B8] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="shrink-0 space-y-2.5 border-b border-slate-400/15 p-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    type="text"
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter by player or team folder..."
                    className="h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] pl-9 pr-9 text-sm text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="Clear filter"
                      onClick={() => setQuery("")}
                      className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#94A3B8] transition-colors duration-150 ease-out hover:bg-[#222A3A] hover:text-[#F1F5F9]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  aria-label="Custom photo URL"
                  value={value}
                  onChange={(e) => onChange(e.target.value)}
                  placeholder="Or paste custom photo URL..."
                  className="h-10 w-full rounded-lg border border-slate-400/25 bg-[#191F2B] px-3 text-sm text-[#F1F5F9] placeholder:text-[#94A3B8] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70"
                />
                {uploadError && (
                  <p role="alert" className="text-[13px] text-[#FCA5A5]">
                    {uploadError}
                  </p>
                )}
              </div>

              <div className="grid min-h-0 flex-1 content-start grid-cols-2 gap-2.5 overflow-y-auto p-4 sm:grid-cols-3 md:grid-cols-4">
                {players.length === 0 ? (
                  <div className="col-span-full py-10 text-center text-sm text-[#94A3B8]">
                    {query.trim()
                      ? `No player photos found for "${query.trim()}"`
                      : "No player photos available yet. Upload a photo above."}
                  </div>
                ) : (
                  players.map((p) => {
                    const isSelected = value === p.img;
                    return (
                      <button
                        key={p.img}
                        type="button"
                        onClick={() => {
                          onChange(p.img);
                          setOpen(false);
                        }}
                        className={`flex cursor-pointer flex-col items-center rounded-lg border p-2.5 transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300/70 ${
                          isSelected
                            ? "border-slate-300/45 bg-[#222A3A]"
                            : "border-slate-400/15 bg-[#0B0D11]/60 hover:border-slate-400/35 hover:bg-[#191F2B]"
                        }`}
                      >
                        <div className="flex h-24 w-full items-end justify-center overflow-hidden rounded bg-[#12161F]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={p.img}
                            alt={p.name}
                            loading="lazy"
                            className="h-full w-full object-contain object-bottom"
                          />
                        </div>
                        <span className="mt-1.5 w-full truncate text-center text-sm font-semibold text-[#F1F5F9]">
                          {p.name}
                        </span>
                        <span className="w-full truncate text-center text-[13px] text-[#94A3B8]">
                          {p.team}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
