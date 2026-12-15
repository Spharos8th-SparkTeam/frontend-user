"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Search, X } from "lucide-react";
import { Button } from "@/components/atoms/Button";
import { Input } from "@/components/atoms/Input";
import { Label } from "@/components/atoms/Label";

export type SearchSuggestion = {
    id: string;
    title: string;
    priceLabel: string;
};

type SearchFormProps = {
    id: string;
    label: string;
    actionLabel: string;
    value: string;
    placeholder?: string;
    suggestions?: SearchSuggestion[];
    suggestionsOpen?: boolean;
    emptyLabel?: string;
    recommendLabel: string;
    closeLabel: string;
    filters?: ReactNode;
    onChange: (value: string) => void;
    onSubmit: (value: string) => void;
    onSelectSuggestion?: (id: string) => void;
};

export function SearchForm({
    id,
    label,
    actionLabel,
    value,
    placeholder,
    suggestions = [],
    suggestionsOpen = false,
    emptyLabel = "",
    recommendLabel,
    closeLabel,
    filters,
    onChange,
    onSubmit,
    onSelectSuggestion,
}: SearchFormProps) {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const titleId = useId();
    const keyword = value.trim();
    const showMatches = suggestionsOpen && keyword.length > 0;

    useEffect(() => {
        if (!open) {
            return;
        }

        const frame = window.requestAnimationFrame(() => {
            document.getElementById(id)?.focus();
        });

        function closeOnEscape(event: KeyboardEvent) {
            if (event.key !== "Escape") {
                return;
            }

            event.preventDefault();
            setOpen(false);
            triggerRef.current?.focus();
        }

        function closeOnOutside(event: MouseEvent) {
            const target = event.target as Node;

            if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) {
                return;
            }

            setOpen(false);
            triggerRef.current?.focus();
        }

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        document.addEventListener("keydown", closeOnEscape);
        document.addEventListener("mousedown", closeOnOutside);

        return () => {
            window.cancelAnimationFrame(frame);
            document.body.style.overflow = previousOverflow;
            document.removeEventListener("keydown", closeOnEscape);
            document.removeEventListener("mousedown", closeOnOutside);
        };
    }, [id, open]);

    function close() {
        setOpen(false);
        triggerRef.current?.focus();
    }

    const dialog =
        open && typeof document !== "undefined"
            ? createPortal(
                  <div className="fixed inset-0 z-50 flex items-start justify-center bg-[#1a1a1a]/40 px-4 pt-[12vh]">
                      <div
                          ref={panelRef}
                          role="dialog"
                          aria-modal="true"
                          aria-labelledby={titleId}
                          className="w-full max-w-2xl rounded-lg border border-[#e4e4e0] bg-white p-5 text-[#1a1a1a] shadow-none"
                          onClick={(event) => {
                              if ((event.target as HTMLElement).closest("a")) {
                                  setOpen(false);
                              }
                          }}
                      >
                          <div className="flex items-center justify-between gap-3">
                              <p id={titleId} className="text-sm text-muted-foreground">
                                  {actionLabel}
                              </p>
                              <button
                                  type="button"
                                  aria-label={closeLabel}
                                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-[#1a1a1a] hover:bg-[#f4f4f2]"
                                  onClick={close}
                              >
                                  <X className="size-4" aria-hidden />
                              </button>
                          </div>
                          <form
                              className="mt-4"
                              role="search"
                              onSubmit={(event) => {
                                  event.preventDefault();

                                  if (!value.trim()) {
                                      return;
                                  }

                                  onSubmit(value);
                                  setOpen(false);
                              }}
                          >
                              <Label htmlFor={id} visuallyHidden>
                                  {label}
                              </Label>
                              <div className="flex items-center gap-2">
                                  <div className="relative min-w-0 flex-1">
                                      <Search
                                          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-[#1a1a1a]"
                                          aria-hidden
                                      />
                                      <Input
                                          id={id}
                                          type="search"
                                          value={value}
                                          placeholder={placeholder}
                                          onChange={onChange}
                                          className="h-12 border-0 bg-[#f4f4f2] pr-3 pl-10 text-base focus-visible:border-transparent focus-visible:ring-[#1a1a1a]/20"
                                      />
                                  </div>
                                  <Button type="submit" size="nav" className="h-12 shrink-0 px-4">
                                      {actionLabel}
                                  </Button>
                              </div>
                          </form>
                          {filters ? <div className="mt-4">{filters}</div> : null}
                          <div className="mt-4">
                              <p className="text-sm text-muted-foreground">{recommendLabel}</p>
                              {showMatches && suggestions.length === 0 ? (
                                  <p className="py-3 text-sm text-muted-foreground">{emptyLabel}</p>
                              ) : (
                                  <ul className="mt-2 divide-y divide-[#e4e4e0] border-y border-[#e4e4e0]">
                                      {suggestions.map((suggestion) => (
                                          <li key={suggestion.id}>
                                              <button
                                                  type="button"
                                                  onClick={() => {
                                                      onSelectSuggestion?.(suggestion.id);
                                                      setOpen(false);
                                                  }}
                                                  className="flex h-10 w-full items-center gap-2 px-1 text-left hover:bg-[#f4f4f2]"
                                              >
                                                  <Search
                                                      className="size-4 shrink-0 text-muted-foreground"
                                                      aria-hidden
                                                  />
                                                  <span className="line-clamp-1 min-w-0 flex-1 text-sm text-[#1a1a1a]">
                                                      {suggestion.title}
                                                  </span>
                                                  <span className="shrink-0 text-sm text-muted-foreground">
                                                      {suggestion.priceLabel}
                                                  </span>
                                              </button>
                                          </li>
                                      ))}
                                  </ul>
                              )}
                          </div>
                      </div>
                  </div>,
                  document.body,
              )
            : null;

    return (
        <div className="w-full min-w-0">
            <button
                ref={triggerRef}
                type="button"
                className="flex h-10 w-full min-w-0 items-center gap-2 rounded-lg bg-[#f4f4f2] px-3 text-sm text-[#1a1a1a] hover:bg-[#ececea]"
                aria-label={label}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={open ? titleId : undefined}
                onClick={() => setOpen((current) => !current)}
            >
                <Search className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{actionLabel}</span>
            </button>
            {dialog}
        </div>
    );
}
