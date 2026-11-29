import type {
  ExplanationStep,
  MetabolicState,
  PathwayStatus,
} from "../types/metabolism";

/**
 * Pure rules engine for a single hepatocyte: maps a MetabolicState to
 * PathwayStatus and a causal explanation. No React, no DOM.
 *
 * This is a categorical teaching model, not a kinetic simulation. The
 * biological basis, simplifications and references are documented in
 * docs/SCIENTIFIC_MODEL.md; keep the two in step.
 *
 * Precedence, from strongest to weakest:
 *   1. Oxygen and energy limits (low O2, low ATP) cap oxidative and
 *      ATP-consuming pathways regardless of hormones.
 *   2. Insulin dominance (insulin high) suppresses glycogenolysis,
 *      gluconeogenesis and ketogenesis, and promotes glycogen synthesis.
 *   3. Fasting drive (glucagon high, or fasted with insulin not high)
 *      activates glucose output and fatty acid oxidation.
 *   4. Substrate availability (hepatic glycogen) limits glycogenolysis.
 */
export function computePathwayStatus(state: MetabolicState): {
  status: PathwayStatus;
  explanation: ExplanationStep[];
} {
  const explanation: ExplanationStep[] = [];

  const status: PathwayStatus = {
    glycolysis: "baseline",
    pdh: "baseline",
    tca: "baseline",
    citrateExport: "baseline",
    acc: "baseline",
    fattyAcidSynthesis: "baseline",
    cpt1: "baseline",
    betaOxidation: "baseline",
    gluconeogenesis: "baseline",
    pyruvateCarboxylase: "baseline",
    pepck: "baseline",
    fructose16Bisphosphatase: "baseline",
    glucose6Phosphatase: "baseline",
    glycogenolysis: "baseline",
    glycogenPhosphorylase: "baseline",
    glycogenSynthesis: "baseline",
    ketogenesis: "baseline",
    hmgCoaSynthase: "baseline",
  };

  const insulinDominant = state.insulin === "high";
  const fastingDrive =
    !insulinDominant &&
    (state.glucagon === "high" || state.feedingState === "fasted");
  const energyLimited = state.atp === "low" || state.oxygen === "low";

  // --- Insulin dominance (fed state) ---
  if (insulinDominant) {
    status.glycolysis = "active";
    status.pdh = "active";
    status.glycogenSynthesis = "active";
    status.gluconeogenesis = "suppressed";
    status.pepck = "inactive";
    status.fructose16Bisphosphatase = "suppressed";
    status.glucose6Phosphatase = "low";
    status.glycogenolysis = "suppressed";
    status.glycogenPhosphorylase = "inactive";
    status.ketogenesis = "suppressed";
    status.hmgCoaSynthase = "inactive";
    explanation.push({
      cause: "Insulin is high",
      effect:
        "Glucokinase and PFK-2 activity rise, so fructose-2,6-bisphosphate increases: glycolysis is stimulated and FBPase-1 is inhibited. Akt phosphorylates FOXO1, repressing PEPCK and G6Pase transcription. Akt inhibits GSK-3 and PP1 dephosphorylates glycogen synthase (activating it) and glycogen phosphorylase (inactivating it). Glycogen synthesis runs; gluconeogenesis, glycogenolysis and ketogenesis are suppressed.",
    });
  } else if (state.feedingState === "fed") {
    status.glycolysis = "active";
    explanation.push({
      cause: "Fed state with insulin not elevated",
      effect:
        "Portal glucose supports hepatic glycolysis, but without high insulin the fed-state switches (glycogen synthesis, suppression of glucose output) are not strongly engaged.",
    });
  }

  // --- Fasting drive: glucagon high, or fasted without high insulin ---
  if (fastingDrive) {
    const strong = state.glucagon === "high";
    status.glycolysis = "suppressed";
    status.fattyAcidSynthesis = "suppressed";
    status.acc = "inactive";
    status.glycogenSynthesis = "suppressed";
    status.gluconeogenesis = strong ? "active" : "elevated";
    status.pyruvateCarboxylase = "active";
    status.pepck = strong ? "active" : "elevated";
    status.fructose16Bisphosphatase = "active";
    status.glucose6Phosphatase = "active";
    explanation.push({
      cause: strong ? "Glucagon is high" : "Fasted state with insulin falling",
      effect:
        "cAMP and PKA rise: PKA phosphorylates PFK-2/FBPase-2, lowering fructose-2,6-bisphosphate and relieving FBPase-1; CREB induces PEPCK and G6Pase. PKA phosphorylates and inactivates ACC and glycogen synthase. Glucose output from gluconeogenesis rises.",
    });

    if (state.glycogen === "low") {
      status.glycogenolysis = "low";
      status.glycogenPhosphorylase = "active";
      explanation.push({
        cause: "Hepatic glycogen is depleted",
        effect:
          "Glycogen phosphorylase is still phosphorylated (active), but little substrate remains, so glycogenolysis contributes little. Hepatic glucose output now depends on gluconeogenesis, as in prolonged fasting (beyond roughly 24 to 48 hours).",
      });
    } else {
      status.glycogenolysis = "active";
      status.glycogenPhosphorylase = "active";
      explanation.push({
        cause: "Glycogen is available during fasting",
        effect:
          "Phosphorylase kinase converts glycogen phosphorylase b to the active a form, and inhibitor-1 blocks PP1, so glycogenolysis supplies glucose alongside gluconeogenesis.",
      });
    }
  }

  // --- High ATP: citrate accumulation, slows TCA ---
  if (state.atp === "high") {
    status.citrateExport = "high";
    status.tca = "limited";
    explanation.push({
      cause: "ATP is high",
      effect:
        "Isocitrate dehydrogenase is inhibited, slowing the TCA and allowing citrate to accumulate and exit the mitochondrion",
    });
  }

  // --- High citrate: activates ACC (not during fasting drive) ---
  if (state.citrate === "high" && !fastingDrive) {
    status.acc = "active";
    status.fattyAcidSynthesis = "active";
    explanation.push({
      cause: "Cytosolic citrate is elevated",
      effect:
        "Acetyl-CoA carboxylase (ACC) is allosterically activated, raising malonyl-CoA and driving fatty acid synthesis",
    });
  }

  // --- Active FA synthesis: malonyl-CoA blocks CPT-I ---
  if (status.fattyAcidSynthesis === "active") {
    status.cpt1 = "inhibited";
    status.betaOxidation = "suppressed";
    explanation.push({
      cause: "Malonyl-CoA produced by active ACC",
      effect:
        "CPT-I is inhibited, blocking long-chain fatty acyl-CoA entry into mitochondria and suppressing beta-oxidation",
    });
  }

  // --- Fatty acid oxidation under fasting drive (malonyl-CoA falls) ---
  if (fastingDrive && status.fattyAcidSynthesis !== "active") {
    status.cpt1 = "active";
    status.betaOxidation = "active";
    explanation.push({
      cause: "ACC is inactive during fasting",
      effect:
        "Malonyl-CoA falls, CPT-I is de-repressed and fatty acids released by adipose lipolysis are oxidised. Beta-oxidation supplies the ATP and NADH that gluconeogenesis needs.",
    });
  }

  // --- High AMP: AMPK (hepatocyte) and allosteric FBPase-1 inhibition ---
  if (state.amp === "high") {
    status.acc = "inactive";
    status.fattyAcidSynthesis = "suppressed";
    status.cpt1 = "active";
    status.betaOxidation = "active";
    explanation.push({
      cause: "AMP is high (low hepatic energy charge)",
      effect:
        "AMPK phosphorylates ACC1 and ACC2 at their AMPK sites (for example ACC1 Ser79) and inactivates them, so malonyl-CoA falls and CPT-I is de-repressed. AMPK also inhibits lipogenesis. (Glucose uptake through GLUT4 is a muscle response, not a hepatocyte one.)",
    });
    if (
      status.fructose16Bisphosphatase === "active" ||
      status.fructose16Bisphosphatase === "elevated"
    ) {
      status.fructose16Bisphosphatase = "limited";
      explanation.push({
        cause: "AMP allosterically inhibits FBPase-1",
        effect:
          "AMP and fructose-2,6-bisphosphate inhibit FBPase-1 synergistically. Under glucagon, fructose-2,6-bisphosphate is low, which removes the larger brake, so FBPase-1 is shown as limited rather than off.",
      });
    }
  }

  // --- Energy and oxygen limits on ATP-consuming and oxidative pathways ---
  if (state.oxygen === "low") {
    status.tca = "limited";
    status.betaOxidation = "suppressed";
    status.pdh = "suppressed";
    explanation.push({
      cause: "Oxygen is low",
      effect:
        "Electron transport chain is limited; pyruvate is shunted to lactate, TCA and beta-oxidation slow down",
    });
  }
  if (
    energyLimited &&
    (status.gluconeogenesis === "active" || status.gluconeogenesis === "elevated")
  ) {
    status.gluconeogenesis = "limited";
    explanation.push({
      cause: "Hepatic ATP supply is limited",
      effect:
        "Making one glucose from two pyruvate costs 4 ATP and 2 GTP. With low ATP or low oxygen, gluconeogenic flux is limited despite hormonal drive.",
    });
  }

  // --- Ketogenesis: beta-oxidation flux, low insulin, fasting hormones ---
  if (
    status.betaOxidation === "active" &&
    state.insulin === "low" &&
    fastingDrive
  ) {
    const prolonged = state.glycogen === "low";
    status.ketogenesis = prolonged ? "high" : "elevated";
    status.hmgCoaSynthase = "active";
    explanation.push({
      cause: prolonged
        ? "Prolonged fasting: low insulin, high fatty acid oxidation, glycogen depleted"
        : "Fasting: low insulin and active fatty acid oxidation",
      effect:
        "Acetyl-CoA from beta-oxidation exceeds TCA capacity because oxaloacetate is drawn into gluconeogenesis. Low insulin and high glucagon raise HMGCS2 expression (PPARalpha and FOXA2) and activity, and acetoacetate and beta-hydroxybutyrate are exported for brain, heart and kidney. Ketogenesis rises further as fasting is prolonged.",
    });
  } else if (state.insulin === "normal") {
    status.ketogenesis = "low";
  }

  return { status, explanation };
}
