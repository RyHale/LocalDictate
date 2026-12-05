import React from "react";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ModelInfo } from "@/bindings";
import {
  getTranslatedModelName,
  getTranslatedModelDescription,
} from "../../lib/utils/modelTranslation";

interface ModelDropdownProps {
  models: ModelInfo[];
  currentModelId: string;
  onModelSelect: (modelId: string) => void;
}

const ModelDropdown: React.FC<ModelDropdownProps> = ({
  models,
  currentModelId,
  onModelSelect,
}) => {
  const { t } = useTranslation();
  const downloadedModels = models.filter((m) => m.is_downloaded);

  const handleModelClick = (modelId: string) => {
    onModelSelect(modelId);
  };

  return (
    <div
      style={{
        backdropFilter: "var(--surface-filter)",
        WebkitBackdropFilter: "var(--surface-filter)",
      }}
      className="dropdown-menu-enter absolute bottom-full start-0 z-50 mb-2 max-h-[60vh] w-80 origin-bottom overflow-y-auto rounded-xl border border-hairline bg-elevated p-1 shadow-[0_12px_32px_-8px_oklch(0_0_0/0.45),0_0_0_1px_oklch(0_0_0/0.18)]"
    >
      {downloadedModels.length > 0 ? (
        <div className="space-y-0.5">
          {downloadedModels.map((model) => {
            const isSelected = currentModelId === model.id;
            return (
              <div
                key={model.id}
                onClick={() => handleModelClick(model.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleModelClick(model.id);
                  }
                }}
                tabIndex={0}
                role="button"
                className={`w-full rounded-[7px] px-2.5 py-2 text-start transition-colors duration-100 cursor-pointer focus:outline-none ${
                  isSelected
                    ? "bg-logo-primary/12 text-logo-primary"
                    : "hover:bg-text/[0.06]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div
                      className={`text-[13px] font-medium ${isSelected ? "text-logo-primary" : "text-text/90"}`}
                    >
                      {getTranslatedModelName(model, t)}
                      {model.is_custom && (
                        <span className="ms-1.5 text-[10px] font-medium text-text/45 uppercase">
                          {t("modelSelector.custom")}
                        </span>
                      )}
                      {model.supports_streaming && (
                        <span className="ms-1.5 text-[10px] font-medium text-logo-primary/80 uppercase">
                          {t("modelSelector.streaming")}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 pe-2 text-xs text-text/50">
                      {getTranslatedModelDescription(model, t)}
                    </div>
                  </div>
                  {isSelected && (
                    <Check
                      className="h-3.5 w-3.5 shrink-0 text-logo-primary"
                      aria-hidden="true"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="px-3 py-2 text-xs text-text/55">
          {t("modelSelector.noModelsAvailable")}
        </div>
      )}
    </div>
  );
};

export default ModelDropdown;
