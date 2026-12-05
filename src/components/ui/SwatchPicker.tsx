import React, { useRef } from "react";

export interface SwatchOption<T extends string = string> {
  value: T;
  label: string;
  color: string;
}

interface SwatchPickerProps<T extends string = string> {
  options: SwatchOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
}

export function SwatchPicker<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
  className = "",
}: SwatchPickerProps<T>) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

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
    const nextIndex = (index + step + options.length) % options.length;
    const nextOption = options[nextIndex];
    if (nextOption) {
      onChange(nextOption.value);
      buttonRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`flex flex-wrap items-center gap-2.5 ${
        disabled ? "opacity-50 pointer-events-none" : ""
      } ${className}`}
    >
      {options.map((option, index) => {
        const isSelected = option.value === value;
        const fill = `radial-gradient(circle at 35% 30%, color-mix(in oklch, ${option.color}, white 35%), ${option.color} 60%, color-mix(in oklch, ${option.color}, black 20%))`;
        const shadow = isSelected
          ? `inset 0 1px 0 oklch(1 0 0 / 0.4), 0 0 0 2px var(--color-background-raised), 0 0 0 4px ${option.color}, 0 0 14px color-mix(in oklch, ${option.color} 45%, transparent)`
          : "inset 0 1px 0 oklch(1 0 0 / 0.35), 0 0 0 1px oklch(0 0 0 / 0.25)";

        return (
          <button
            key={option.value}
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={option.label}
            title={option.label}
            tabIndex={isSelected ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            style={{
              background: fill,
              boxShadow: shadow,
            }}
            className={`relative h-[22px] w-[22px] rounded-full cursor-pointer transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-logo-primary ${
              isSelected ? "scale-[1.08]" : "hover:scale-110 active:scale-95"
            }`}
          />
        );
      })}
    </div>
  );
}
