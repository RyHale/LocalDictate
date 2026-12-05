import { create } from "zustand";
import {
  commands,
  type ModelCatalogCheckResult,
  type ModelUpgradeSuggestion,
} from "@/bindings";

const DISMISSED_STORAGE_KEY = "localdictate.dismissed-model-upgrades";

function readDismissedIds(): string[] {
  try {
    const raw = localStorage.getItem(DISMISSED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function writeDismissedIds(ids: string[]): void {
  try {
    localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

interface ModelAdvisorStore {
  result: ModelCatalogCheckResult | null;
  checking: boolean;
  error: string | null;
  dismissedIds: string[];
  checkForUpgrades: () => Promise<ModelCatalogCheckResult | null>;
  dismissUpgrade: (id: string) => void;
  getVisibleUpgrades: () => ModelUpgradeSuggestion[];
}

export const useModelAdvisorStore = create<ModelAdvisorStore>((set, get) => ({
  result: null,
  checking: false,
  error: null,
  dismissedIds: readDismissedIds(),

  checkForUpgrades: async () => {
    if (get().checking) return get().result;
    set({ checking: true, error: null });
    try {
      const response = await commands.checkModelCatalogUpdates();
      if (response.status === "ok") {
        set({ result: response.data, checking: false });
        return response.data;
      }
      set({ error: response.error, checking: false });
      return null;
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : String(error),
        checking: false,
      });
      return null;
    }
  },

  dismissUpgrade: (id: string) => {
    const current = get().dismissedIds;
    if (current.includes(id)) return;
    const next = [...current, id];
    writeDismissedIds(next);
    set({ dismissedIds: next });
  },

  getVisibleUpgrades: () => {
    const { result, dismissedIds } = get();
    if (!result) return [];
    return result.upgrades.filter((u) => !dismissedIds.includes(u.id));
  },
}));
