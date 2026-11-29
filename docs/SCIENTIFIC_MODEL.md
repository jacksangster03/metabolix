# Scientific model (v0.2, proposed)

Status: **proposed, awaiting review**. This document is the specification for `src/sim/rulesEngine.ts` and `src/sim/presets.ts`; `src/sim/rulesEngine.test.ts` encodes it. Change all three together.

## Scope and simplifications

- **One cell type:** a periportal hepatocyte. Muscle, adipose and brain appear only as sources or sinks (lactate, alanine, glycerol, free fatty acids, ketone uptake).
- **Categorical, not kinetic.** Inputs are `low | normal | high`; outputs are activity labels (`suppressed`, `low`, `limited`, `baseline`, `elevated`, `active`, `high`). Labels compare states within the model, not measured fluxes.
- **Hormones are inputs, not outputs.** The model does not simulate pancreatic secretion or blood glucose.
- **Duration is represented by hepatic glycogen.** `glycogen: low` stands for prolonged fasting (beyond about 48 h). This is a teaching proxy: in vivo, ketogenesis rises with fasting duration through falling insulin, rising fatty acid supply and HMGCS2 induction, not because glycogen itself is low.
- **Zonation, transcriptional time courses and allosteric detail beyond the listed effectors are out of scope.**

## Rule precedence

1. **Energy and oxygen limits.** Low O2 suppresses PDH, TCA and beta-oxidation. Low ATP or low O2 limits gluconeogenesis, which costs 4 ATP and 2 GTP per glucose from pyruvate.
2. **Insulin dominance** (`insulin: high`). Glycogen synthesis is on; glycogenolysis, gluconeogenesis and ketogenesis are suppressed.
3. **Fasting drive** (`glucagon: high`, or `fasted` with insulin not high). Glycolysis, ACC and glycogen synthase are off; gluconeogenesis is `active` with high glucagon and `elevated` otherwise; CPT-I is open and beta-oxidation is on.
4. **Substrate.** Low glycogen gives glycogenolysis `low`, although phosphorylase remains phosphorylated.
5. **AMP** (hepatocyte AMPK): ACC is inactivated and CPT-I opened. With gluconeogenic drive, FBPase-1 is shown `limited` rather than off. AMP inhibits it allosterically together with fructose-2,6-bisphosphate, and glucagon has already lowered F-2,6-BP.
6. **Ketogenesis** requires active beta-oxidation, low insulin and fasting drive: `elevated` in fasting and `high` when glycogen is depleted. With normal insulin it is `low`; with high insulin it is `suppressed`.

## Presets

| Preset | Insulin | Glucagon | ATP | AMP | Glycogen | Expected highlights |
|---|---|---|---|---|---|---|
| fed (0 to 3 h) | high | low | high | low | normal | glycogen synthesis, lipogenesis; CPT-I inhibited |
| postabsorptive (4 to 12 h) | normal | normal | normal | normal | normal | glycogenolysis active, gluconeogenesis elevated, ketogenesis low |
| fasted (overnight to ~24 h) | low | high | normal | normal | normal | glycogenolysis + gluconeogenesis active, ketogenesis elevated |
| starvation (> ~48 h) | low | high | normal | normal | low | glycogenolysis low, gluconeogenesis active, ketogenesis high |
| exercise (liver, prolonged) | low | high | normal | high | normal | glucose output active, FBPase-1 limited by AMP |
| hypoxia | high | low | low | high | normal | beta-oxidation and TCA suppressed |
| baseline | normal | normal | normal | normal | normal | glycolysis only |

## Corrections relative to PR #1

| Issue in PR #1 | Correction |
|---|---|
| Starvation identical to fasted on every pathway | `glycogen` state added; starvation gives glycogenolysis `low` and ketogenesis `high` |
| Starvation comment says glycogen exhausted, but glycogenolysis active | Glycogenolysis gated on glycogen |
| Fed + high insulin + high AMP + low ATP gave ketogenesis `active` | Ketogenesis requires low insulin; insulin dominance applies first |
| Ketogenesis explanation cited gluconeogenesis when it was suppressed | Explanation only emitted when the ketogenesis rule fires (tested) |
| Starvation and fasted used `atp: low` / `amp: high` | Hepatic ATP and AMP normal; the liver keeps its energy charge by oxidising fatty acids |
| AMP high while FBPase-1 shown fully active | FBPase-1 `limited` when AMP is high |
| Beta-oxidation only came on through AMP, so fasting needed `amp: high` | Fasting drive opens CPT-I through ACC inactivation (PKA) |
| `baseline` printed "Insulin is high in the fed state" | Insulin explanation only when insulin is high (tested) |
| AMPK explanation said it "promotes glucose uptake" | Removed: GLUT4-mediated uptake is a muscle response, not a hepatocyte one |
| `glycogenolysis.json`: "AMP allosterically activates GPb" | Marked as muscle (PYGM); liver PYGL is not significantly AMP-activated |
| `glycogenolysis.json`: glycogen "depleted within 12-16 h" | Still contributing at ~22 h, largely depleted by ~48 h (Rothman et al. 1991) |
| Exercise preset (`atp: low`, `glucagon: normal`) described muscle, not liver | Liver exercise: glucagon high, ATP normal, AMP high |

## Open questions for review

- **UI for glycogen synthesis:** the new `glycogenSynthesis` status has no node in the pathway panel. Either add one to the glycogenolysis view or rename that view "Glycogen metabolism".
- **Starvation ketosis claim in `ketogenesis.json`** ("plasma ketones reach 5-7 mM after 3-5 days"): I believe 5-7 mM is reached after several weeks and values after 3-5 days are lower. Check against Cahill (2006) before release.
- **Exercise preset reference:** the claim that hepatic AMP:ATP rises during prolonged exercise rests on rodent work (Wasserman group). Confirm the citation before publishing.
- **Conflicting manual states** (insulin and glucagon both high): insulin dominates by design. A ratio-based rule would be more faithful.

## References

These were chosen from standard texts and reviews. Edition and page details were not re-verified in this pass; check them before release.

- Berg JM, Tymoczko JL, Gatto GJ, Stryer L. *Biochemistry*, 9th ed. W. H. Freeman, 2019. Chapters on gluconeogenesis (FBPase-1 regulation by AMP and F-2,6-BP), glycogen metabolism (liver versus muscle phosphorylase), fatty acid metabolism (malonyl-CoA and CPT-I; ketone bodies) and integration of metabolism (fed, fasting and starvation).
- Nelson DL, Cox MM. *Lehninger Principles of Biochemistry*, 8th ed. W. H. Freeman, 2021. Chapters on glycolysis and gluconeogenesis regulation, fatty acid catabolism and hormonal regulation of fuel metabolism.
- Rothman DL, Magnusson I, Katz LD, Shulman RG, Shulman GI. Quantitation of hepatic glycogenolysis and gluconeogenesis in fasting humans with 13C NMR. *Science* 1991;254:573-576.
- Cahill GF Jr. Fuel metabolism in starvation. *Annu Rev Nutr* 2006;26:1-22.
- McGarry JD, Foster DW. Regulation of hepatic fatty acid oxidation and ketone body production. *Annu Rev Biochem* 1980;49:395-420.
- Hers HG, Van Schaftingen E. Fructose 2,6-bisphosphate 2 years after its discovery. *Biochem J* 1982;206:1-12.
- Hardie DG, Ross FA, Hawley SA. AMPK: a nutrient and energy sensor that maintains energy homeostasis. *Nat Rev Mol Cell Biol* 2012;13:251-262.
- Petersen MC, Vatner DF, Shulman GI. Regulation of hepatic glucose metabolism in health and disease. *Nat Rev Endocrinol* 2017;13:572-587.
- Puchalska P, Crawford PA. Multi-dimensional roles of ketone bodies in fuel metabolism, signaling, and therapeutics. *Cell Metab* 2017;25:262-284.
