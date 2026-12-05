import React from "react";
import { useTranslation } from "react-i18next";
import {
  AudioLines,
  Cog,
  FlaskConical,
  History,
  Info,
  Palette,
  Sparkles,
  Cpu,
} from "lucide-react";
import LocalDictateLogo from "./icons/LocalDictateLogo";
import { useSettings } from "../hooks/useSettings";
import { useModelAdvisorStore } from "../stores/modelAdvisorStore";
import {
  GeneralSettings,
  AdvancedSettings,
  HistorySettings,
  DebugSettings,
  AboutSettings,
  PostProcessingSettings,
  ModelsSettings,
  AppearanceSettings,
} from "./settings";

export type SidebarSection = keyof typeof SECTIONS_CONFIG;

interface IconProps {
  width?: number | string;
  height?: number | string;
  size?: number | string;
  className?: string;
  [key: string]: any;
}

interface SectionConfig {
  labelKey: string;
  icon: React.ComponentType<IconProps>;
  component: React.ComponentType;
  enabled: (settings: any) => boolean;
}

export const SECTIONS_CONFIG = {
  general: {
    labelKey: "sidebar.general",
    icon: AudioLines,
    component: GeneralSettings,
    enabled: () => true,
  },
  history: {
    labelKey: "sidebar.history",
    icon: History,
    component: HistorySettings,
    enabled: () => true,
  },
  models: {
    labelKey: "sidebar.models",
    icon: Cpu,
    component: ModelsSettings,
    enabled: () => true,
  },
  postprocessing: {
    labelKey: "sidebar.postProcessing",
    icon: Sparkles,
    component: PostProcessingSettings,
    enabled: () => true,
  },
  appearance: {
    labelKey: "appearance.title",
    icon: Palette,
    component: AppearanceSettings,
    enabled: () => true,
  },
  advanced: {
    labelKey: "sidebar.advanced",
    icon: Cog,
    component: AdvancedSettings,
    enabled: () => true,
  },
  debug: {
    labelKey: "sidebar.debug",
    icon: FlaskConical,
    component: DebugSettings,
    enabled: (settings) => settings?.debug_mode ?? false,
  },
  about: {
    labelKey: "sidebar.about",
    icon: Info,
    component: AboutSettings,
    enabled: () => true,
  },
} as const satisfies Record<string, SectionConfig>;

interface SidebarProps {
  activeSection: SidebarSection;
  onSectionChange: (section: SidebarSection) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSectionChange,
}) => {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const hasModelUpgrade = useModelAdvisorStore(
    (state) =>
      (state.result?.upgrades ?? []).filter(
        (u) => !state.dismissedIds.includes(u.id),
      ).length > 0,
  );

  const availableSections = Object.entries(SECTIONS_CONFIG)
    .filter(([_, config]) => config.enabled(settings))
    .map(([id, config]) => ({ id: id as SidebarSection, ...config }));

  const activeIndex = Math.max(
    0,
    availableSections.findIndex((section) => section.id === activeSection),
  );
  // 36px item height + 4px gap (gap-1) = 40px stride, centered on 16px bar (+10px)
  const indicatorOffset = activeIndex * 40 + 10;

  return (
    <aside
      className="flex h-full w-52 shrink-0 flex-col bg-background-sidebar px-3 py-3"
      style={{
        boxShadow: "inset -1px 0 0 var(--color-hairline)",
        backdropFilter: "var(--surface-filter)",
        WebkitBackdropFilter: "var(--surface-filter)",
      }}
    >
      <div className="flex h-12 items-center px-2">
        <LocalDictateLogo width={128} className="max-h-8" />
      </div>
      <nav
        className="relative mt-3 flex w-full flex-col gap-1"
        aria-label={t("sidebar.navigation")}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute start-0 top-0 z-10 h-4 w-[3px] rounded-[2px] bg-logo-primary transition-transform duration-[280ms] ease-[cubic-bezier(0.3,1.3,0.5,1)] motion-reduce:transition-none"
          style={{
            transform: `translateY(${indicatorOffset}px)`,
            boxShadow:
              "0 0 8px color-mix(in oklch, var(--color-logo-primary) calc(var(--glow-strength) * 50%), transparent)",
          }}
        />
        {availableSections.map((section) => {
          const Icon = section.icon;
          const isActive = activeSection === section.id;

          return (
            <button
              type="button"
              key={section.id}
              className={`flex h-9 w-full items-center gap-2.5 rounded-[var(--radius-control)] px-3 text-start transition-[background-color,color,box-shadow] duration-150 cursor-pointer ${
                isActive
                  ? "bg-[color-mix(in_oklch,var(--color-logo-primary)_12%,transparent)] text-logo-primary"
                  : "text-text/60 hover:bg-text/[0.05] hover:text-text"
              }`}
              style={
                isActive
                  ? {
                      boxShadow:
                        "inset 0 0 0 1px color-mix(in oklch, var(--color-logo-primary) 22%, transparent), inset 0 1px 0 var(--color-rim)",
                    }
                  : undefined
              }
              onClick={() => onSectionChange(section.id)}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon
                width={17}
                height={17}
                strokeWidth={1.75}
                className="shrink-0"
              />
              <p
                className="truncate text-[13.5px] font-medium"
                title={t(section.labelKey)}
              >
                {t(section.labelKey)}
              </p>
              {section.id === "models" && hasModelUpgrade && (
                <span
                  aria-hidden="true"
                  className="ms-auto h-1.5 w-1.5 shrink-0 rounded-full bg-logo-primary"
                  style={{
                    boxShadow:
                      "0 0 6px color-mix(in oklch, var(--color-logo-primary) 75%, transparent)",
                  }}
                />
              )}
            </button>
          );
        })}
      </nav>
    </aside>
  );
};
