import React from "react";
import { AlertCircle, AlertTriangle, Info, CheckCircle } from "lucide-react";

type AlertVariant = "error" | "warning" | "info" | "success";

interface AlertProps {
  variant?: AlertVariant;
  /** When true, removes rounded corners for use inside containers */
  contained?: boolean;
  children: React.ReactNode;
  className?: string;
}

const variantStyles: Record<
  AlertVariant,
  { container: string; icon: string; text: string }
> = {
  error: {
    container: "bg-error/10 border border-error/25",
    icon: "text-error",
    text: "text-text/85",
  },
  warning: {
    container: "bg-warning/10 border border-warning/25",
    icon: "text-warning",
    text: "text-text/85",
  },
  info: {
    container: "bg-logo-primary/10 border border-logo-primary/20",
    icon: "text-logo-primary",
    text: "text-text/80",
  },
  success: {
    container: "bg-emerald-500/10 border border-emerald-500/25",
    icon: "text-emerald-400",
    text: "text-text/85",
  },
};

const variantIcons: Record<AlertVariant, React.ElementType> = {
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
  success: CheckCircle,
};

export const Alert: React.FC<AlertProps> = ({
  variant = "error",
  contained = false,
  children,
  className = "",
}) => {
  const styles = variantStyles[variant];
  const Icon = variantIcons[variant];

  return (
    <div
      className={`flex items-start gap-3 px-3.5 py-3 ${styles.container} ${contained ? "" : "rounded-[var(--radius-control)]"} ${className}`}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${styles.icon}`} />
      <p className={`text-[13px] leading-relaxed ${styles.text}`}>{children}</p>
    </div>
  );
};
