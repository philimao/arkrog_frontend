import React, { useMemo } from "react";
import { styled } from "styled-components";
import type { CharAttribute } from "~/types/gameData";
import { BuffContext, CalculatorHelper } from "../calculator";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { AttrTag, type AttrCalcToken } from "~/modules/Tool/components/AttrDisplay";
import { ExpressionGroupNode } from "~/modules/Tool/DamageCalculator/calculator/ast";
import ExpressionDisplay, { EXPRESSION_CLASS } from "~/modules/Tool/components/ExpressionDisplay";
import { ExpressionUtil } from "~/modules/Tool/DamageCalculator/calculator/expression-util";
import { getCharImpl } from "../calculator/impls";
import type { EnginePublicPanel } from "../engine-api/types";
import type { CharInput } from "~/stores/damageCalculator/calcTypes";
import { mergeClassNameSafe } from "~/utils/tools";
import { formatEngineNumber, useEngineResult } from "./use-engine-result";

const StyledAttributeWrapper = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  //grid-template-rows: repeat(6, auto);
  gap: 0.5rem 1rem;
  font-size: 0.8rem;
  justify-content: center;
  background: rgba(24, 24, 24, 0.7);
  padding: 1rem;
  & > div {
    display: flex;
    align-items: center;
    background: var(--black-gray);
    padding: 0 0.5rem;
    height: 44px;
    white-space: nowrap;
    & > span:first-child {
      font-weight: bold;
      margin-right: 1.5rem;
    }
    & > div:last-child {
      margin-left: auto;
      font-family: "NovecentoWide", sans-serif;
      padding: 0;
    }
  }
  /* 说明占满一行；宽度不参与表格定宽，长句子不会把面板撑宽 */
  & > p {
    grid-column: 1 / -1;
    width: 0;
    min-width: 100%;
    color: var(--light-gray);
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

/** 引擎的技能期面板取的是加成全部生效时的数；司霆惊蛰这类取实际值的也符合这个说法，所以不写「叠满」 */
const ENGINE_NOTE = "攻击力、防御、生命、攻速来自逐帧引擎，是技能期里加成全部生效时的数（会慢慢叠上去的，刚开技能时更低）。";
/** 引擎只给那四项，别的项仍是公式脚本算的 */
const REST_NOTE = "其余各项是公式估算的。";
const REST_NO_BONUS_NOTE = "其余各项是公式估算的，没有算技能加成。";
const NO_SKILL_BONUS_NOTE = "这一页是公式估算的，没有算技能加成。";

export default function OperatorAttributes(props: { mode: "out_game" | "in_game" | "skill" }) {
  const { charData, charInput } = useDamageCalculatorStore();
  const context = useDamageCalculatorStore((state) => state.globalAnalysisResult);

  const result = useMemo(
    () => CalculatorHelper.calculateOutsidePanel({ charInput: charInput, context }),
    [charInput, context],
  );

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
    if (props.mode === "in_game") return inGameExpressions(charInput, context);
    const skillContext = context.clone();
    getCharImpl(charData.name).applySkill({ charInput }, skillContext);
    return inGameExpressions(charInput, skillContext);
  }, [charData.name, charInput, context, props.mode]);

  const { result: engineResult } = useEngineResult();
  const enginePanel = props.mode === "skill" ? engineResult?.panel?.skill : undefined;
  /**
   * 公式脚本没有写技能加成：算出来的每一项都和局内面板一样。
   * 不看 `skill-status.ts` 的 `hasFormula`：它说的是伤害实现了没有，多数脚本实现了伤害，却没有写 `applySkill`
   */
  const noSkillBonus = useMemo(() => {
    if (props.mode !== "skill") return false;
    const inGame = inGameExpressions(charInput, context);
    return Object.keys(inGame).every((key) => inGame[key].calculate() === operatorExpression[key].calculate());
  }, [charInput, context, props.mode, operatorExpression]);
  const note = enginePanel ? ENGINE_NOTE + (noSkillBonus ? REST_NO_BONUS_NOTE : REST_NOTE) : noSkillBonus ? NO_SKILL_BONUS_NOTE : undefined;

  /** 引擎给了的项直接显示引擎的数，没有算式可以展开 */
  const attribute = (key: keyof EnginePublicPanel, className: string) =>
    enginePanel ? (
      <div className={mergeClassNameSafe(EXPRESSION_CLASS, className)}>{formatEngineNumber(enginePanel[key])}</div>
    ) : (
      <ExpressionDisplay mode={props.mode} expression={operatorExpression[key]} className={className} />
    );

  // const color = key === "maxHp" ? "text-ak-blue" : key === "atk" ? "text-ak-red" : "";
  // const className = "text-sm h-4 px-2 " + color;
  return (
    <StyledAttributeWrapper>
      {result && (
        <>
          <div>
            <span>最大生命值</span>
            {attribute("maxHp", "text-sm h-4 px-2 text-ak-blue")}
          </div>
          <div>
            <span>攻击力</span>
            {attribute("atk", "text-sm h-4 px-2 text-ak-red")}
          </div>
          <div>
            <span>防御</span>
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
            <span>费用</span>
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
            <span>再部署</span>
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
          {note && <p>{note}</p>}
        </>
      )}
    </StyledAttributeWrapper>
  );
}
