import React from "react";

interface SettingsGroupProps {
  title?: string;
  description?: string;
  children: React.ReactNode;
}

export const SettingsGroup: React.FC<SettingsGroupProps> = ({
  title,
  description,
  children,
}) => {
  return (
    <section className="space-y-2.5">
      {title && (
        <div className="px-1">
          <h2 className="settings-group-title text-[11px] font-semibold uppercase tracking-[0.08em] text-text/45">
            {title}
          </h2>
          {description && (
            <p className="mt-1 text-xs text-text/55">{description}</p>
          )}
        </div>
      )}
      <div
        className="overflow-visible rounded-[var(--radius-group)] border border-hairline bg-background-raised"
        style={{
          boxShadow: "inset 0 1px 0 var(--color-rim), var(--shadow-card)",
          backdropFilter: "var(--surface-filter)",
          WebkitBackdropFilter: "var(--surface-filter)",
        }}
      >
        <div className="[&>*+*]:relative [&>*+*]:before:pointer-events-none [&>*+*]:before:absolute [&>*+*]:before:top-0 [&>*+*]:before:left-4 [&>*+*]:before:right-0 [&>*+*]:before:h-px [&>*+*]:before:bg-hairline [&>*+*]:before:content-['']">
          {children}
        </div>
      </div>
    </section>
  );
};
