import React from "react";

type ModelStatus =
  | "ready"
  | "loading"
  | "downloading"
  | "verifying"
  | "extracting"
  | "error"
  | "unloaded"
  | "none";

interface ModelStatusButtonProps {
  status: ModelStatus;
  displayText: string;
  isDropdownOpen: boolean;
  onClick: () => void;
  className?: string;
}

const ModelStatusButton: React.FC<ModelStatusButtonProps> = ({
  status,
  displayText,
  isDropdownOpen,
  onClick,
  className = "",
}) => {
  const getStatusStyle = (
    status: ModelStatus,
  ): { dot: string; glow: string } => {
    switch (status) {
      case "ready":
        return {
          dot: "bg-emerald-400",
          glow: "0 0 6px oklch(0.76 0.16 155 / 0.75)",
        };
      case "loading":
        return {
          dot: "bg-warning animate-pulse",
          glow: "0 0 6px color-mix(in oklch, var(--color-warning) 75%, transparent)",
        };
      case "downloading":
        return {
          dot: "bg-logo-primary animate-pulse",
          glow: "0 0 6px color-mix(in oklch, var(--color-logo-primary) 75%, transparent)",
        };
      case "verifying":
      case "extracting":
        return {
          dot: "bg-warning animate-pulse",
          glow: "0 0 6px color-mix(in oklch, var(--color-warning) 75%, transparent)",
        };
      case "error":
      case "none":
        return {
          dot: "bg-error",
          glow: "0 0 6px color-mix(in oklch, var(--color-error) 75%, transparent)",
        };
      case "unloaded":
      default:
        return {
          dot: "bg-mid-gray/60",
          glow: "none",
        };
    }
  };

  const statusStyle = getStatusStyle(status);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-7 max-w-full items-center gap-2 rounded-[var(--radius-control)] border border-transparent px-2.5 text-xs font-medium text-text/75 transition-[background-color,border-color,color] duration-150 hover:border-hairline hover:bg-text/[0.05] hover:text-text cursor-pointer ${className}`}
      title={displayText}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusStyle.dot}`}
        style={{ boxShadow: statusStyle.glow }}
      />
      <span className="max-w-56 truncate">{displayText}</span>
      <svg
        className={`h-3 w-3 text-text/45 transition-transform duration-150 ${isDropdownOpen ? "rotate-180" : ""}`}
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
  );
};

export default ModelStatusButton;
