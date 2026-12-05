import React, { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";

export interface DropdownOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface DropdownProps {
  options: DropdownOption[];
  className?: string;
  selectedValue: string | null;
  onSelect: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  onRefresh?: () => void;
  placement?: "top" | "bottom";
}

export const Dropdown: React.FC<DropdownProps> = ({
  options,
  selectedValue,
  onSelect,
  className = "",
  placeholder = "Select an option...",
  disabled = false,
  onRefresh,
  placement = "bottom",
}) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedOption = options.find(
    (option) => option.value === selectedValue,
  );

  const handleSelect = (value: string) => {
    onSelect(value);
    setIsOpen(false);
  };

  const handleToggle = () => {
    if (disabled) return;
    if (!isOpen && onRefresh) onRefresh();
    setIsOpen(!isOpen);
  };

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      <button
        type="button"
        style={{
          boxShadow: isOpen
            ? "var(--control-bevel), 0 0 0 3px color-mix(in oklch, var(--color-logo-primary) 18%, transparent)"
            : "var(--control-bevel)",
        }}
        className={`grid h-8 min-w-[200px] w-full grid-cols-[1fr_auto] items-center gap-2 rounded-[var(--radius-control)] border bg-control px-3 text-start text-[13px] font-medium transition-[background-color,border-color,box-shadow] duration-150 ${
          isOpen ? "border-logo-primary/45" : "border-hairline"
        } ${
          disabled
            ? "opacity-50 cursor-not-allowed"
            : "cursor-pointer hover:bg-[color-mix(in_oklch,var(--color-control),var(--color-text)_4%)] hover:border-border"
        }`}
        onClick={handleToggle}
        disabled={disabled}
      >
        <span className="truncate">{selectedOption?.label || placeholder}</span>
        <svg
          className={`h-3.5 w-3.5 text-text/55 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>
      {isOpen && !disabled && (
        <div
          style={{
            backdropFilter: "var(--surface-filter)",
            WebkitBackdropFilter: "var(--surface-filter)",
          }}
          className={`dropdown-menu-enter absolute left-0 right-0 z-50 max-h-60 overflow-y-auto rounded-xl border border-hairline bg-elevated p-1 shadow-[0_12px_32px_-8px_oklch(0_0_0/0.45),0_0_0_1px_oklch(0_0_0/0.18)] ${
            placement === "top"
              ? "bottom-full mb-1.5 origin-bottom"
              : "top-full mt-1.5 origin-top"
          }`}
        >
          {options.length === 0 ? (
            <div className="px-2.5 py-1.5 text-xs text-text/50">
              {t("common.noOptionsFound")}
            </div>
          ) : (
            options.map((option) => {
              const isSelected = selectedValue === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  className={`flex min-h-[30px] w-full items-center justify-between gap-2 rounded-[7px] px-2.5 py-1.5 text-start text-[13px] transition-colors duration-100 cursor-pointer ${
                    isSelected
                      ? "font-medium text-logo-primary bg-logo-primary/10"
                      : "text-text/85 hover:bg-text/[0.06] hover:text-text"
                  } ${option.disabled ? "opacity-50 cursor-not-allowed" : ""}`}
                  onClick={() => handleSelect(option.value)}
                  disabled={option.disabled}
                >
                  <span className="whitespace-normal break-words">
                    {option.label}
                  </span>
                  {isSelected && (
                    <Check
                      className="h-3.5 w-3.5 shrink-0 text-logo-primary"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
