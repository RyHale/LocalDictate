import React, { useCallback, useLayoutEffect, useRef, useState } from "react";

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: React.ReactNode;
  ariaLabel?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

interface SegmentedControlProps<T extends string = string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: "sm" | "md";
  variant?: "default" | "glass";
  className?: string;
  disabled?: boolean;
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = "md",
  variant = "default",
  className = "",
  disabled = false,
}: SegmentedControlProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [thumb, setThumb] = useState<{
    left: number;
    width: number;
    ready: boolean;
  }>({ left: 0, width: 0, ready: false });

  const selectedIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value),
  );

  const measureThumb = useCallback(() => {
    const container = containerRef.current;
    const activeEl = itemRefs.current[selectedIndex];
    if (!container || !activeEl) return;
    setThumb({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      ready: true,
    });
  }, [selectedIndex]);

  useLayoutEffect(() => {
    measureThumb();
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measureThumb);
    observer.observe(container);
    return () => observer.disconnect();
  }, [measureThumb, options.length]);

  const handleKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (disabled) return;
    const isNext = event.key === "ArrowRight" || event.key === "ArrowDown";
    const isPrev = event.key === "ArrowLeft" || event.key === "ArrowUp";
    if (!isNext && !isPrev) return;

    event.preventDefault();
    const step = isNext ? 1 : -1;
    let nextIndex = (index + step + options.length) % options.length;
    for (let i = 0; i < options.length; i++) {
      if (!options[nextIndex]?.disabled) break;
      nextIndex = (nextIndex + step + options.length) % options.length;
    }
    const nextOption = options[nextIndex];
    if (nextOption && !nextOption.disabled) {
      onChange(nextOption.value);
      itemRefs.current[nextIndex]?.focus();
    }
  };

  const trackStyles =
    variant === "glass"
      ? "bg-[oklch(0.14_0.005_265/0.62)] border border-[oklch(1_0_0/0.12)] shadow-[inset_0_1px_0_oklch(1_0_0/0.08)]"
      : "bg-control/85 border border-hairline shadow-[inset_0_1px_2px_oklch(0_0_0/0.08)]";

  const thumbStyles =
    variant === "glass"
      ? "bg-[oklch(1_0_0/0.16)] border border-[oklch(1_0_0/0.14)] shadow-[inset_0_1px_0_oklch(1_0_0/0.22),0_2px_6px_oklch(0_0_0/0.3)]"
      : "bg-elevated border border-hairline shadow-[inset_0_1px_0_var(--color-rim),0_1px_3px_oklch(0_0_0/0.18)]";

  const buttonPadding =
    size === "sm" ? "h-6 px-2.5 text-[11.5px]" : "h-7 px-3 text-[12.5px]";

  return (
    <div
      ref={containerRef}
      role="radiogroup"
      aria-label={ariaLabel}
      className={`relative inline-flex items-center p-[3px] select-none rounded-[var(--radius-control)] ${trackStyles} ${
        disabled ? "opacity-50 pointer-events-none" : ""
      } ${className}`}
    >
      {thumb.ready && thumb.width > 0 && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-[3px] bottom-[3px] left-0 rounded-[calc(var(--radius-control)-2px)] transition-[transform,width] duration-[220ms] ease-[cubic-bezier(0.3,1.3,0.5,1)] motion-reduce:transition-none ${thumbStyles}`}
          style={{
            transform: `translateX(${thumb.left}px)`,
            width: `${thumb.width}px`,
          }}
        />
      )}
      {options.map((option, index) => {
        const isSelected = option.value === value;
        const isDisabled = disabled || option.disabled;
        const textClass =
          variant === "glass"
            ? isSelected
              ? "text-[oklch(0.98_0_0)]"
              : "text-[oklch(0.92_0_0/0.65)] hover:text-[oklch(0.98_0_0/0.9)]"
            : isSelected
              ? "text-text"
              : "text-text/60 hover:text-text/90";

        return (
          <button
            key={option.value}
            ref={(el) => {
              itemRefs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={option.ariaLabel}
            tabIndex={isSelected ? 0 : -1}
            disabled={isDisabled}
            onClick={() => !isDisabled && onChange(option.value)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={`relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[calc(var(--radius-control)-2px)] font-medium transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed ${buttonPadding} ${textClass}`}
          >
            {option.icon && (
              <span className="inline-flex shrink-0 items-center">
                {option.icon}
              </span>
            )}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
