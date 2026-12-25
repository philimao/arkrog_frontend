import React, { useMemo } from "react";
import { styled } from "styled-components";
import type { CharAttribute } from "~/types/gameData";
import { BuffContext, CalculatorHelper } from "../calculator";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { PHONE } from "~/components/ui/media";
import { AttrTag, type AttrCalcToken } from "~/modules/Tool/components/AttrDisplay";
import { ExpressionGroupNode, NumericLiteralNode } from "~/modules/Tool/DamageCalculator/calculator/ast";
import ExpressionDisplay, { EXPRESSION_CLASS } from "~/modules/Tool/components/ExpressionDisplay";
import { ExpressionUtil } from "~/modules/Tool/DamageCalculator/calculator/expression-util";
import { getCharImpl } from "../calculator/impls";
import type { EnginePublicPanel } from "../engine-api/types";
import type { CharInput } from "~/stores/damageCalculator/calcTypes";
import { mergeClassNameSafe } from "~/utils/tools";
import { useEnginePanel } from "./use-engine-result";

const StyledAttributeWrapper = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  //grid-template-rows: repeat(6, auto);
  gap: 0.5rem 1rem;
  font-size: 0.8rem;
  justify-content: center;
  background: rgba(24, 24, 24, 0.7);
  padding: 1rem;
  /* 右边两块多宽是定的，剩下的都给这张表，三块的右边才和下面对齐 */
  flex-grow: 1;
  & > div {
    display: flex;
    align-items: center;
    background: var(--black-gray);
    padding: 0 0.5rem;
    height: 44px;
    white-space: nowrap;
    & > span:first-child {
      font-weight: bold;
      /* 名字和数字最少隔这么多。再宽的话，窗口 768px 宽时三块排不下 */
      margin-right: 0.5rem;
    }
    & > div:last-child {
      margin-left: auto;
      font-family: "NovecentoWide", sans-serif;
      padding: 0;
    }
  }
  /* 手机上正好占满一屏宽 */
  ${PHONE} {
    flex: none;
    width: 100%;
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

export default function OperatorAttributes(props: { mode: "out_game" | "in_game" | "skill" }) {
  const { charData, charInput } = useDamageCalculatorStore();
  // 局外面板用一直有的那份，刚部署完才有的不算
  const context = useDamageCalculatorStore((state) => state.panelAnalysis[props.mode === "in_game" ? "base" : "skill"]);

  const result = useMemo(
    () => CalculatorHelper.calculateOutsidePanel({ charInput: charInput, context }),
    [charInput, context],
  );

  /** 表里各项的算式 */
  const operatorExpression = useMemo((): Record<string, ExpressionGroupNode> => {
    if (props.mode === "out_game") {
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
    if (props.mode === "skill") {
      own = context.clone();
      getCharImpl(charData.name).applySkill({ charInput }, own);
    }
    const inGame = inGameExpressions(charInput, own);
    if (NO_BLOCK[charData.subProfessionId] !== props.mode) return inGame;
    return { ...inGame, blockCnt: new ExpressionGroupNode("*", "阻挡数").addChild(inGame.blockCnt, new NumericLiteralNode(0, "特性")) };
  }, [charData.name, charData.subProfessionId, charInput, context, props.mode]);

  const { panel, pending, stale } = useEnginePanel(props.mode === "skill" ? "skill" : "base");
  /** 局外面板不用引擎的 */
  const fromEngine = props.mode !== "out_game" && (!!panel || pending);

  /** 引擎给的那四项。引擎只给数，点开看到的是公式的算式 */
  const attribute = (key: keyof EnginePublicPanel, className: string) => {
    const expression = operatorExpression[key];
    if (!fromEngine) return <ExpressionDisplay mode={props.mode} expression={expression} className={className} />;
    if (!panel)
      return (
        <div className={mergeClassNameSafe(EXPRESSION_CLASS, className)} title="正在计算">
          …
        </div>
      );
    return (
      <ExpressionDisplay
        mode={props.mode}
        expression={matchEngine(expression, panel[key], OUT_GAME[key]({ charInput, context }).calculate())}
        className={stale ? `${className} opacity-40` : className}
        value={round(panel[key]).toString()}
      />
    );
  };

  // const color = key === "maxHp" ? "text-ak-blue" : key === "atk" ? "text-ak-red" : "";
  // const className = "text-sm h-4 px-2 " + color;
  return (
    <StyledAttributeWrapper>
      {result && (
        <>
          <div>
            <span>生命上限</span>
            {attribute("maxHp", "text-sm h-4 px-2 text-ak-blue")}
          </div>
          <div>
            <span>攻击力</span>
            {attribute("atk", "text-sm h-4 px-2 text-ak-red")}
          </div>
          <div>
            <span>防御力</span>
            {attribute("def", "text-sm h-4 px-2")}
          </div>
          <div>
            <span>法术抗性</span>
            <ExpressionDisplay
              mode={props.mode}
              expression={operatorExpression.magicResistance}
              className="text-sm h-4 px-2"
            />
          </div>
          <div>
            <span>部署费用</span>
            <ExpressionDisplay mode={props.mode} expression={operatorExpression.cost} className="text-sm h-4 px-2" />
          </div>
          <div>
            <span>阻挡数</span>
            <ExpressionDisplay
              mode={props.mode}
              expression={operatorExpression.blockCnt}
              className="text-sm h-4 px-2"
            />
          </div>
          <div>
            <span>攻击速度</span>
            {attribute("attackSpeed", "text-sm h-4 px-2")}
          </div>
          <div>
            <span>攻击间隔</span>
            <ExpressionDisplay
              mode={props.mode}
              expression={operatorExpression.baseAttackTime}
              className="text-sm h-4 px-2"
            />
          </div>
          <div>
            <span>再部署时间</span>
            <ExpressionDisplay
              mode={props.mode}
              expression={operatorExpression.respawnTime}
              className="text-sm h-4 px-2"
            />
          </div>
          <div>
            <span>每秒生命回复</span>
            <ExpressionDisplay
              mode={props.mode}
              expression={operatorExpression.hpRecoveryPerSec}
              className="text-sm h-4 px-2"
            />
          </div>
          <div>
            <span>每秒技力回复</span>
            <ExpressionDisplay
              mode={props.mode}
              expression={operatorExpression.spRecoveryPerSec}
              className="text-sm h-4 px-2"
            />
          </div>
          <div>
            <span>伤害倍率</span>
            <ExpressionDisplay
              mode={props.mode}
              expression={operatorExpression.damageScale}
              className="text-sm h-4 px-2"
            />
          </div>
          <div>
            <span>物理闪避率</span>
            <ExpressionDisplay
              mode={props.mode}
              expression={operatorExpression.evadePhysical}
              className="text-sm h-4 px-2"
            />
          </div>
          <div>
            <span>法术闪避率</span>
            <ExpressionDisplay
              mode={props.mode}
              expression={operatorExpression.evadeMagical}
              className="text-sm h-4 px-2"
            />
          </div>
        </>
      )}
    </StyledAttributeWrapper>
  );
}
