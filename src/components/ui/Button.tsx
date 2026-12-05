import React from "react";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | "primary"
    | "primary-soft"
    | "secondary"
    | "warning"
    | "danger"
    | "danger-ghost"
    | "ghost";
  size?: "sm" | "md" | "lg";
}

export const Button: React.FC<ButtonProps> = ({
  children,
  className = "",
  variant = "primary",
  size = "md",
  style,
  ...props
}) => {
  const baseClasses =
    "inline-flex items-center justify-center font-medium rounded-[var(--radius-control)] border focus:outline-none transition-[background-color,border-color,color,filter,transform,box-shadow] duration-150 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer active:translate-y-[0.5px] active:scale-[0.985]";

  const variantClasses = {
    primary:
      "text-on-accent bg-background-ui border-transparent hover:brightness-[1.06] focus-visible:ring-2 focus-visible:ring-logo-primary/50",
    "primary-soft":
      "text-logo-primary bg-logo-primary/14 border-logo-primary/20 hover:bg-logo-primary/22 focus-visible:ring-2 focus-visible:ring-logo-primary/40",
    secondary:
      "text-text bg-control border-hairline hover:bg-[color-mix(in_oklch,var(--color-control),var(--color-text)_5%)] hover:border-border",
    warning:
      "text-text bg-warning/12 border-warning/25 hover:bg-warning/20 hover:border-warning/45 focus-visible:ring-2 focus-visible:ring-warning/40",
    danger:
      "text-white bg-error border-transparent hover:brightness-[1.06] focus-visible:ring-2 focus-visible:ring-error/50",
    "danger-ghost":
      "text-error border-transparent hover:bg-error/12 focus-visible:bg-error/16",
    ghost:
      "text-current border-transparent hover:bg-text/[0.06] focus-visible:bg-text/[0.09]",
  };

  const sizeClasses = {
    sm: "h-[26px] px-2.5 text-xs",
    md: "h-8 px-3.5 text-[13px]",
    lg: "h-[38px] px-4 text-sm",
  };

  const variantStyle: React.CSSProperties =
    variant === "primary"
      ? {
          backgroundImage:
            "linear-gradient(180deg, oklch(1 0 0 / 0.14), transparent 60%)",
          boxShadow:
            "inset 0 1px 0 oklch(1 0 0 / 0.22), 0 1px 2px oklch(0 0 0 / 0.3)",
        }
      : variant === "secondary"
        ? {
            boxShadow: "var(--control-bevel)",
          }
        : {};

  return (
    <button
      className={`${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      style={{ ...variantStyle, ...style }}
      {...props}
    >
      {children}
    </button>
  );
};
