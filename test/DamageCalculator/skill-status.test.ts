/**
 * 一个技能在公式路径、逐帧引擎上各是什么状态，界面据此决定：下拉里置不置灰、公式结果上方要不要写「没有实现」。
 * 这里钉住几种典型情形；具体哪些技能接了引擎由引擎自己的测试管。
 */
import { describe, expect, test } from "vitest";
import "~/modules/Tool/DamageCalculator/calculator";
import { DamageCalculatorSettings } from "~/modules/Tool/DamageCalculator/black-list";
import { hasCalculatorImpl } from "~/modules/Tool/DamageCalculator/calculator/impls";
import { ENGINE_API_VERSION, type EngineCatalog } from "~/modules/Tool/DamageCalculator/engine-api/types";
import { formulaNotice, isSkillSelectable, skillStatus } from "~/modules/Tool/DamageCalculator/skill-status";

/** 真的清单由后端给，这里手写一份小的，只放下面用到的几种情形 */
const operator = (id: string, name: string, skillIds: string[]) => ({
  id,
  name,
  skills: skillIds.map((skillId) => ({ id: skillId, scenarioOptions: [] })),
  tokenIds: [],
});
const catalog: EngineCatalog = {
  schemaVersion: ENGINE_API_VERSION,
  operators: [
    operator("char_172_svrash", "银灰", ["skchr_svrash_3"]),
    operator("char_1045_svash2", "凛御银灰", ["skchr_svash2_1", "skchr_svash2_2", "skchr_svash2_3"]),
    // 公式黑名单里、引擎接了的
    operator("char_1035_wisdel", "维什戴尔", ["skchr_wisdel_1"]),
  ],
  noDamageSkills: { skchr_monstr_1: "这个技能不造成伤害", skchr_monstr_2: "这个技能不造成伤害" },
};
const engineSkills = catalog.operators.flatMap(({ name, skills }) => skills.map(({ id }) => ({ name, skillId: id })));

describe("技能在两条路径上的状态", () => {
  test("两条路径都有：银灰 3", () => {
    expect(skillStatus("银灰", "skchr_svrash_3", catalog)).toMatchObject({ formula: true, engine: "supported" });
    expect(isSkillSelectable("银灰", "skchr_svrash_3", catalog)).toBe(true);
    expect(formulaNotice("银灰", "skchr_svrash_3", catalog)).toBeUndefined();
  });

  test("不造成伤害的技能能选，两边都写明：Mon3tr 1、2", () => {
    for (const id of ["skchr_monstr_1", "skchr_monstr_2"]) {
      const status = skillStatus("Mon3tr", id, catalog);
      expect(status).toMatchObject({ formula: false, engine: "noDamage" });
      expect(status.note).toContain("不造成伤害");
      expect(isSkillSelectable("Mon3tr", id, catalog)).toBe(true);
      expect(formulaNotice("Mon3tr", id, catalog)).toContain("公式路径没有实现这个技能");
    }
  });

  test("没有公式脚本的干员：引擎接了才能选，公式结果写明不是真的 0", () => {
    // 后端下发了、界面能选到，但 charImpl/ 里没有脚本
    for (const name of ["凛御银灰", "电弧"]) expect(hasCalculatorImpl(name), name).toBe(false);
    // 引擎接入了的：能选，公式结果上方指向引擎的结果
    for (const id of ["skchr_svash2_1", "skchr_svash2_2", "skchr_svash2_3"]) {
      expect(isSkillSelectable("凛御银灰", id, catalog), id).toBe(true);
      expect(formulaNotice("凛御银灰", id, catalog), id).toContain("请看「逐帧引擎」的结果");
    }
    // 两边都没有的：选不了，写明不是真的 0。用一个不存在的技能号，免得以后每接一个技能都要改这里
    const notice = formulaNotice("凛御银灰", "skchr_svash2_none", catalog);
    expect(notice).toContain("公式路径没有这名干员的脚本");
    expect(notice).toContain("不代表这个技能没有伤害");
    expect(isSkillSelectable("凛御银灰", "skchr_svash2_none", catalog)).toBe(false);
  });

  test("黑名单里的技能：引擎接了就能选，没接就置灰", () => {
    const supported = new Set(engineSkills.map((s) => s.skillId));
    for (const [name, { disabled_skills }] of Object.entries(DamageCalculatorSettings.operator))
      for (const id of disabled_skills) {
        const status = skillStatus(name, id, catalog);
        expect(status.formula, id).toBe(false);
        expect(isSkillSelectable(name, id, catalog), id).toBe(supported.has(id) || status.engine === "noDamage");
      }
  });

  test("引擎接入的每个技能都能选", () => {
    expect(engineSkills.length).toBeGreaterThan(0);
    for (const { name, skillId } of engineSkills) expect(isSkillSelectable(name, skillId, catalog), skillId).toBe(true);
  });

  test("清单还没取到：哪个技能都不置灰，也不说「没有接入」；公式那一半照常", () => {
    expect(skillStatus("银灰", "skchr_svrash_3", null)).toEqual({ formula: true, engine: "unknown" });
    for (const [name, id] of [["凛御银灰", "skchr_svash2_1"], ["凛御银灰", "skchr_svash2_none"], ["Mon3tr", "skchr_monstr_1"]]) {
      expect(skillStatus(name, id, null), id).toEqual({ formula: false, engine: "unknown" });
      expect(isSkillSelectable(name, id, null), id).toBe(true);
      expect(formulaNotice(name, id, null), id).toBeUndefined();
    }
  });

  test("清单里没有这名干员：没有公式脚本的选不了，有的照公式", () => {
    const without: EngineCatalog = { ...catalog, operators: catalog.operators.filter(({ name }) => name !== "凛御银灰" && name !== "银灰") };
    expect(skillStatus("凛御银灰", "skchr_svash2_1", without)).toMatchObject({ formula: false, engine: "none" });
    expect(isSkillSelectable("凛御银灰", "skchr_svash2_1", without)).toBe(false);
    expect(formulaNotice("凛御银灰", "skchr_svash2_1", without)).toContain("逐帧引擎也还没有接入");
    expect(skillStatus("银灰", "skchr_svrash_3", without)).toMatchObject({ formula: true, engine: "none" });
    expect(isSkillSelectable("银灰", "skchr_svrash_3", without)).toBe(true);
    expect(formulaNotice("银灰", "skchr_svrash_3", without)).toBeUndefined();
  });
});
