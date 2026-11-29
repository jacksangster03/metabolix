import { describe, expect, it } from "vitest";
import { computePathwayStatus } from "./rulesEngine";
import { presets } from "./presets";
import type { MetabolicState, PathwayStatus } from "../types/metabolism";

const run = (state: MetabolicState) => computePathwayStatus(state);
const statusOf = (name: keyof typeof presets) => run(presets[name]).status;
const isOn = (s: string) => ["active", "elevated", "high"].includes(s);

type Expectation = Partial<PathwayStatus>;

// Expected states for every preset. Changing a row here is a change to the
// scientific model and should be reflected in docs/SCIENTIFIC_MODEL.md.
const expected: Record<string, Expectation> = {
  fed: {
    glycolysis: "active",
    glycogenSynthesis: "active",
    fattyAcidSynthesis: "active",
    cpt1: "inhibited",
    betaOxidation: "suppressed",
    gluconeogenesis: "suppressed",
    glycogenolysis: "suppressed",
    ketogenesis: "suppressed",
  },
  postabsorptive: {
    glycogenSynthesis: "suppressed",
    glycogenolysis: "active",
    gluconeogenesis: "elevated",
    betaOxidation: "active",
    ketogenesis: "low",
  },
  fasted: {
    glycolysis: "suppressed",
    glycogenSynthesis: "suppressed",
    glycogenolysis: "active",
    gluconeogenesis: "active",
    fructose16Bisphosphatase: "active",
    betaOxidation: "active",
    ketogenesis: "elevated",
  },
  starvation: {
    glycogenolysis: "low",
    gluconeogenesis: "active",
    betaOxidation: "active",
    ketogenesis: "high",
    hmgCoaSynthase: "active",
  },
  exercise: {
    glycogenolysis: "active",
    gluconeogenesis: "active",
    fructose16Bisphosphatase: "limited",
    betaOxidation: "active",
    ketogenesis: "elevated",
  },
  hypoxia: {
    betaOxidation: "suppressed",
    tca: "limited",
    gluconeogenesis: "suppressed",
    ketogenesis: "suppressed",
  },
  baseline: {
    glycolysis: "active",
    gluconeogenesis: "baseline",
    glycogenolysis: "baseline",
    ketogenesis: "low",
  },
};

describe("presets", () => {
  it("has an expectation row for every preset", () => {
    expect(Object.keys(expected).sort()).toEqual(Object.keys(presets).sort());
  });

  for (const [name, exp] of Object.entries(expected)) {
    it(`${name} matches the documented model`, () => {
      expect(statusOf(name)).toMatchObject(exp);
    });
  }

  it("starvation differs from overnight fasting", () => {
    const fasted = statusOf("fasted");
    const starved = statusOf("starvation");
    expect(starved.glycogenolysis).not.toBe(fasted.glycogenolysis);
    expect(starved.ketogenesis).not.toBe(fasted.ketogenesis);
  });

  it("keeps hepatic ATP normal in fasting and starvation", () => {
    expect(presets.fasted.atp).toBe("normal");
    expect(presets.starvation.atp).toBe("normal");
  });
});

describe("regulatory interactions", () => {
  it("insulin suppresses ketogenesis even with high AMP and low ATP", () => {
    const { status, explanation } = run({
      ...presets.fed,
      atp: "low",
      amp: "high",
      citrate: "low",
    });
    expect(status.ketogenesis).toBe("suppressed");
    expect(status.gluconeogenesis).toBe("suppressed");
    expect(explanation.some((e) => /ketogenesis rises|Acetyl-CoA from beta-oxidation/.test(e.effect))).toBe(false);
  });

  it("depleted glycogen limits glycogenolysis but not gluconeogenesis", () => {
    const s = run({ ...presets.fasted, glycogen: "low" }).status;
    expect(s.glycogenolysis).toBe("low");
    expect(s.gluconeogenesis).toBe("active");
  });

  it("insulin turns glycogenolysis off and glycogen synthesis on", () => {
    const s = run({ ...presets.fasted, insulin: "high", glucagon: "low" }).status;
    expect(s.glycogenolysis).toBe("suppressed");
    expect(s.glycogenSynthesis).toBe("active");
  });

  it("high AMP limits FBPase-1 during fasting", () => {
    const s = run({ ...presets.fasted, amp: "high" }).status;
    expect(s.fructose16Bisphosphatase).toBe("limited");
  });

  it("low ATP or low oxygen limits gluconeogenesis despite glucagon", () => {
    expect(run({ ...presets.fasted, atp: "low" }).status.gluconeogenesis).toBe("limited");
    expect(run({ ...presets.fasted, oxygen: "low" }).status.gluconeogenesis).toBe("limited");
  });

  it("low oxygen suppresses beta-oxidation and therefore ketogenesis", () => {
    const s = run({ ...presets.starvation, oxygen: "low" }).status;
    expect(s.betaOxidation).toBe("suppressed");
    expect(isOn(s.ketogenesis)).toBe(false);
  });

  it("malonyl-CoA from active lipogenesis blocks CPT-I", () => {
    const s = statusOf("fed");
    expect(s.acc).toBe("active");
    expect(s.cpt1).toBe("inhibited");
  });

  it("high citrate does not activate ACC under fasting drive", () => {
    const s = run({ ...presets.fasted, citrate: "high" }).status;
    expect(s.acc).toBe("inactive");
    expect(s.fattyAcidSynthesis).toBe("suppressed");
  });
});

describe("explanations stay consistent with displayed state", () => {
  const allStates: MetabolicState[] = Object.values(presets);

  it("only claims high insulin when insulin is high", () => {
    for (const st of allStates) {
      const { explanation } = run(st);
      const claims = explanation.some((e) => e.cause === "Insulin is high");
      expect(claims).toBe(st.insulin === "high");
    }
  });

  it("only explains ketogenesis when ketogenesis is on", () => {
    for (const st of allStates) {
      const { status, explanation } = run(st);
      const explained = explanation.some((e) => /HMGCS2/.test(e.effect));
      expect(explained).toBe(isOn(status.ketogenesis));
    }
  });

  it("never shows glycogenolysis and glycogen synthesis both on", () => {
    for (const st of allStates) {
      const s = run(st).status;
      expect(isOn(s.glycogenolysis) && isOn(s.glycogenSynthesis)).toBe(false);
    }
  });
});
