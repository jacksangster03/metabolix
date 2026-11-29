import type { MetabolicState } from "../types/metabolism";

/**
 * Hepatocyte presets. See docs/SCIENTIFIC_MODEL.md for the rationale and
 * references. Hepatic ATP is kept "normal" in fasting and starvation: the
 * liver maintains its energy charge by oxidising fatty acids, and a low-ATP
 * liver could not sustain gluconeogenesis.
 */
export const presets: Record<string, MetabolicState> = {
  // 0 to 3 h after a mixed meal.
  fed: {
    feedingState: "fed",
    insulin: "high",
    glucagon: "low",
    atp: "high",
    amp: "low",
    citrate: "high",
    oxygen: "normal",
    glycogen: "normal",
  },
  // About 4 to 12 h after a meal: insulin falling, glycogen still plentiful.
  postabsorptive: {
    feedingState: "fasted",
    insulin: "normal",
    glucagon: "normal",
    atp: "normal",
    amp: "normal",
    citrate: "normal",
    oxygen: "normal",
    glycogen: "normal",
  },
  // Overnight to about 24 h: glucagon high, glycogen partly used.
  fasted: {
    feedingState: "fasted",
    insulin: "low",
    glucagon: "high",
    atp: "normal",
    amp: "normal",
    citrate: "low",
    oxygen: "normal",
    glycogen: "normal",
  },
  // Beyond about 48 h: hepatic glycogen depleted, ketogenesis high.
  starvation: {
    feedingState: "fasted",
    insulin: "low",
    glucagon: "high",
    atp: "normal",
    amp: "normal",
    citrate: "low",
    oxygen: "normal",
    glycogen: "low",
  },
  // Liver during prolonged moderate exercise: glucagon rises, insulin falls,
  // and the hepatic AMP:ATP ratio increases.
  exercise: {
    feedingState: "fasted",
    insulin: "low",
    glucagon: "high",
    atp: "normal",
    amp: "high",
    citrate: "low",
    oxygen: "normal",
    glycogen: "normal",
  },
  hypoxia: {
    feedingState: "fed",
    insulin: "high",
    glucagon: "low",
    atp: "low",
    amp: "high",
    citrate: "low",
    oxygen: "low",
    glycogen: "normal",
  },
  baseline: {
    feedingState: "fed",
    insulin: "normal",
    glucagon: "normal",
    atp: "normal",
    amp: "normal",
    citrate: "normal",
    oxygen: "normal",
    glycogen: "normal",
  },
};
