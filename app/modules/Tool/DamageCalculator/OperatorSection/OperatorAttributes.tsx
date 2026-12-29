import React, { useMemo } from "react";
import { styled } from "styled-components";
import type { CharAttribute } from "~/types/gameData";
import { BuffContext } from "../calculator";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { AttrTag, type AttrCalcToken } from "~/modules/Tool/components/AttrDisplay";
import { ExpressionGroupNode, NumericLiteralNode } from "~/modules/Tool/DamageCalculator/calculator/ast";
import ExpressionDisplay from "~/modules/Tool/components/ExpressionDisplay";
import { ExpressionUtil } from "~/modules/Tool/DamageCalculator/calculator/expression-util";
import { getCharImpl } from "../calculator/impls";
import type { EnginePublicPanel } from "../engine-api/types";
import type { CharInput } from "~/stores/damageCalculator/calcTypes";
import { numeral } from "../layout/parts";
import { useEnginePanel } from "./use-engine-result";

/** 一行摆几项按这一块的宽度来：两栏时四项，窄了三项、两项 */
const StyledAttributeWrapper = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 1px 9px;
  & > div {
    min-width: 0;
    min-height: 32px;
    padding: 0 9px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    background: var(--black-gray);
    white-space: nowrap;
    & > span:first-child {
      font-size: 12px;
      color: var(--light-gray);
    }
    & > div:last-child {
      ${numeral}
      font-size: 14px;
    }
  }
`;

/** 部署费用属性计算公式 */
export function useCostTagGroups(props: { attribute: CharAttribute; context: BuffContext }): AttrCalcToken[] {
  const { attribute, context } = props;

  const tokens: AttrCalcToken[] = [
    {
      tooltip: "局外",
      tags: [
        <AttrTag tooltip="基础">{attribute?.cost}</AttrTag>,
        ...context.relic_rune_add.cost.children.map((item) => (
          <AttrTag tooltip={item.tooltip}>{item.calculate()}</AttrTag>
        )),
      ],
    },
  ];

  if (tokens[0].tags.length < 2) {
    return [];
  }
  return tokens;
}

/** 特性让阻挡数变成 0 的分支：解放者没开技能时不阻挡，执旗手开着技能时不阻挡 */
const NO_BLOCK: Record<string, "in_game" | "skill"> = { librator: "in_game", bearer: "skill" };

/** 局内面板的各项。技能面板是同一套算式，`context` 里多了脚本给的技能加成 */
function inGameExpressions(charInput: CharInput, context: BuffContext): Record<string, ExpressionGroupNode> {
  return {
    maxHp: ExpressionUtil.operator_in_game_max_hp({ charInput: charInput, context }),
    atk: ExpressionUtil.operator_in_game_atk({ charInput: charInput, context }),
    def: ExpressionUtil.operator_in_game_def({ charInput: charInput, context }),
    magicResistance: ExpressionUtil.operator_in_game_magic_resistance({ charInput: charInput, context }),
    attackSpeed: ExpressionUtil.operator_in_game_attack_speed({ charInput: charInput, context }),
    baseAttackTime: ExpressionUtil.operator_in_game_base_attack_time({ charInput: charInput, context }),
    respawnTime: ExpressionUtil.operator_in_game_respawn_time({ charInput: charInput, context }),
    cost: ExpressionUtil.operator_out_game_cost({ charInput: charInput, context }),
    blockCnt: ExpressionUtil.operator_in_game_block_cnt({ charInput: charInput, context }),
    hpRecoveryPerSec: ExpressionUtil.operator_out_game_hp_recovery_per_sec({ charInput: charInput, context }),
    spRecoveryPerSec: ExpressionUtil.operator_out_game_sp_recovery_per_sec({ charInput: charInput, context }),
    damageScale: ExpressionUtil.operator_in_game_damage_scale({ charInput: charInput, context }),
    evadePhysical: ExpressionUtil.operator_in_game_evade_physical({ charInput: charInput, context }),
    evadeMagical: ExpressionUtil.operator_in_game_evade_magical({ charInput: charInput, context }),
  };
}

/** 引擎的数，最多两位小数，和旁边公式的那些写法一样 */
const round = (value: number) => Math.round(value * 100) / 100;

/** 引擎给的四项，在局外面板上的算式 */
const OUT_GAME = {
  maxHp: ExpressionUtil.operator_out_game_max_hp,
  atk: ExpressionUtil.operator_out_game_atk,
  def: ExpressionUtil.operator_out_game_def,
  attackSpeed: ExpressionUtil.operator_out_game_attack_speed,
};

/**
 * 公式的算式最外面补上一项，补的是和引擎差的数，加起来就是表里的数。
 * 只差取整的不补，那不是谁的加成：引擎把局外的数取整了，公式没有，最多差 0.5，再跟着局内的倍率放大；
 * 两边的数又各取了两位小数，多放 0.01。`outGame` 是公式算的局外的数
 */
function matchEngine(expression: ExpressionGroupNode, value: number, outGame: number): ExpressionGroupNode {
  const formula = expression.calculate();
  const gap = round(round(value) - round(formula));
  const scale = outGame > 0 ? formula / outGame : 1;
  if (Math.abs(gap) <= 0.5 * scale + 0.01) return expression;
  return new ExpressionGroupNode("+", "面板").addChild(expression, new NumericLiteralNode(gap, "天赋、技能"));
}

export type PanelMode = "out_game" | "in_game" | "skill";

/** 面板上的一项：显示的数和它的算式。还在算的 `text` 是「…」，没有算式 */
export interface PanelItem {
  text: string;
  expression: ExpressionGroupNode | null;
  /** 重新计算等得久了，留着的数要变淡 */
  stale: boolean;
}

/** 面板各项。面板表和干员区常驻的那三个数共用，两处才不会对不上 */
export function usePanelItems(mode: PanelMode): Record<string, PanelItem> {
  const { charData, charInput } = useDamageCalculatorStore();
  // 局外面板用一直有的那份，刚部署完才有的不算
  const context = useDamageCalculatorStore((state) => state.panelAnalysis[mode === "in_game" ? "base" : "skill"]);

  /** 表里各项的算式 */
  const operatorExpression = useMemo((): Record<string, ExpressionGroupNode> => {
    if (mode === "out_game") {
      return {
        maxHp: ExpressionUtil.operator_out_game_max_hp({ charInput, context }),
        atk: ExpressionUtil.operator_out_game_atk({ charInput, context }),
        def: ExpressionUtil.operator_out_game_def({ charInput, context }),
        magicResistance: ExpressionUtil.operator_out_game_magic_resistance({ charInput, context }),
        attackSpeed: ExpressionUtil.operator_out_game_attack_speed({ charInput, context }),
        baseAttackTime: ExpressionUtil.operator_out_game_base_attack_time({ charInput, context }),
        respawnTime: ExpressionUtil.operator_out_game_respawn_time({ charInput, context }),
        cost: ExpressionUtil.operator_out_game_cost({ charInput: charInput, context }),
        blockCnt: ExpressionUtil.operator_in_game_block_cnt({ charInput: charInput, context }),
        hpRecoveryPerSec: ExpressionUtil.operator_out_game_hp_recovery_per_sec({ charInput: charInput, context }),
        spRecoveryPerSec: ExpressionUtil.operator_out_game_sp_recovery_per_sec({ charInput: charInput, context }),
        damageScale: ExpressionUtil.operator_out_game_damage_scale({ charInput: charInput, context }),
        evadePhysical: ExpressionUtil.operator_in_game_evade_physical({ charInput: charInput, context }),
        evadeMagical: ExpressionUtil.operator_in_game_evade_magical({ charInput: charInput, context }),
      };
    }
    let own = context;
    if (mode === "skill") {
      own = context.clone();
      getCharImpl(charData.name).applySkill({ charInput }, own);
    }
    const inGame = inGameExpressions(charInput, own);
    if (NO_BLOCK[charData.subProfessionId] !== mode) return inGame;
    return { ...inGame, blockCnt: new ExpressionGroupNode("*", "阻挡数").addChild(inGame.blockCnt, new NumericLiteralNode(0, "特性")) };
  }, [charData.name, charData.subProfessionId, charInput, context, mode]);

  const { panel, pending, stale } = useEnginePanel(mode === "skill" ? "skill" : "base");
  /** 局外面板不用引擎的 */
  const fromEngine = mode !== "out_game" && (!!panel || pending);

  const digits = mode === "out_game" ? 1 : 100;
  return Object.fromEntries(
    Object.entries(operatorExpression).map(([key, expression]): [string, PanelItem] => {
      const own: PanelItem = { text: String(Math.round(expression.calculate() * digits) / digits), expression, stale: false };
      // 引擎给的只有这四项。引擎只给数，点开看到的是公式的算式
      if (!fromEngine || !Object.hasOwn(OUT_GAME, key)) return [key, own];
      if (!panel) return [key, { text: "…", expression: null, stale: false }];
      const item = key as keyof EnginePublicPanel;
      const matched = matchEngine(expression, panel[item], OUT_GAME[item]({ charInput, context }).calculate());
      return [key, { text: String(round(panel[item])), expression: matched, stale }];
    }),
  );
}

/** 一个能看来源的数。还在算的只有占位的「…」 */
export function PanelNumber({ mode, item, className = "" }: { mode: PanelMode; item: PanelItem; className?: string }) {
  if (!item.expression) return <div className={className} title="正在计算">{item.text}</div>;
  return (
    <ExpressionDisplay mode={mode} expression={item.expression} value={item.text} plain className={item.stale ? `${className} opacity-40` : className} />
  );
}

const ITEMS: [key: string, label: string, className?: string][] = [
  ["maxHp", "生命上限", "text-ak-blue"],
  ["atk", "攻击力", "text-ak-red"],
  ["def", "防御力"],
  ["magicResistance", "法术抗性"],
  ["cost", "部署费用"],
  ["blockCnt", "阻挡数"],
  ["attackSpeed", "攻击速度"],
  ["baseAttackTime", "攻击间隔"],
  ["respawnTime", "再部署时间"],
  ["hpRecoveryPerSec", "每秒生命回复"],
  ["spRecoveryPerSec", "每秒技力回复"],
  ["damageScale", "伤害倍率"],
  ["evadePhysical", "物理闪避率"],
  ["evadeMagical", "法术闪避率"],
];

export default function OperatorAttributes({ mode }: { mode: PanelMode }) {
  const items = usePanelItems(mode);
  return (
    <StyledAttributeWrapper>
      {ITEMS.map(([key, label, className]) => (
        <div key={key}>
          <span>{label}</span>
          <PanelNumber mode={mode} item={items[key]} className={className} />
        </div>
      ))}
    </StyledAttributeWrapper>
  );
}
