import React, { useState } from "react";
import type { SkillLevelData, UniEquipPhaseData } from "~/types/gameData";
import { styled } from "styled-components";
import OperatorAvatar from "~/components/Character/Operator/OperatorAvatar";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import ToolSelect from "~/modules/Tool/components/ToolSelect";
import OperatorModifier from "~/modules/Tool/DamageCalculator/OperatorSection/OperatorModifier";
import { isSkillSelectable, showsCharSpecs } from "../skill-status";
import { allowedBlackboardKeyMap, parseBlackboardDescription } from "../utils";
import CustomIcon from "~/components/Character/CustomIcon";
import ToolButton from "../../components/ToolButton";
import { Button, Input, Tooltip } from "@heroui/react";
import EnemyMiniPreview from "../EnemySection/EnemyMiniPreview";
import { cosHost, mergeClassNameSafe } from "~/utils/tools";
import OperatorAttributes from "./OperatorAttributes";
import { ChevronIcon } from "~/components/Icons";
import { isEquipUnlocked, isNoEquip, lockedSkills, maxLevelOf } from "~/stores/damageCalculator/calcUtils/charUtils";
import { levelLimit, manualRangeText, parseLevel } from "../manual-input";
import { useDraftText } from "../use-draft-text";

/**
 * 手机宽度。这以下头像和三列下拉排不进一行，下拉会伸到屏幕外面，页面又不能横着滑。
 * 和全站容器的断点（app/styles/app.css 里 container 的 `width >= 768px`）是同一条线，写成小于号：
 * 系统缩放下视口宽度会带小数（767.2 之类），写 `max-width: 767px` 的话 767～768 之间两边都不管
 */
const PHONE = "@media (width < 768px)";

const StyledOperatorDisplayWrapper = styled.div`
  margin-bottom: 1rem;
  display: flex;
  gap: 2rem;
  ${PHONE} {
    flex-wrap: wrap;
    gap: 1rem;
    /* 技能和模组的摘要另起一行 */
    & > :last-child {
      flex: 1 1 100%;
      min-width: 0;
    }
  }
`;

const StyledOperatorAvatar = styled(OperatorAvatar)`
  width: 15rem;
  height: 15rem;
  background: rgba(0, 0, 0, 0.2);
  box-shadow: inset 0 0 0 0.5rem white;
`;

const StyledSelectWrapper = styled.div`
  display: grid;
  align-content: start;
  grid-template-columns: auto auto auto;
  gap: 0.5rem;
  & > * {
    width: 10rem;
  }
  /* 另起一行占满，一行排得下几个就排几个 */
  ${PHONE} {
    flex: 1 1 100%;
    grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
    & > * {
      width: auto;
      min-width: 0;
    }
  }
`;

const StyledGridLabel = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 1.5rem;
  & > span {
    color: var(--light-gray);
    font-size: 0.8rem;
  }
`;

const StyledSwitchButton = styled.div`
  width: 100%;
  height: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: white;
  padding: 0 1rem;
  font-weight: 600;
`;

const StyledThoughtLoadInner = styled(StyledSwitchButton)<{ $thoughtLoad: "NORMAL" | "CONFUSION" | "STAGNATION" }>`
  background: ${({ $thoughtLoad }) => `url("${cosHost}/images%2Frogue_4%2Fthought_load_${$thoughtLoad}.png")`};
  background-size: cover;
  background-repeat: no-repeat;
  background-position: center;
`;

const StyledCandleHolderInner = styled(StyledSwitchButton)<{ $candleHolder: boolean }>`
  background: ${({ $candleHolder }) => `url("${cosHost}/images%2Frogue_5%2Fcandle_holder_${$candleHolder}.png")`};
  background-size: cover;
  background-repeat: no-repeat;
  background-position: center right;
  width: 100%;
  text-align: left;
`;

const StyledDygmnyTileInner = styled(StyledSwitchButton)<{ $dygmnyTile: boolean }>`
  background: ${({ $dygmnyTile }) => `url("${cosHost}/images%2Frogue_5%2Fdygmny_tile_${$dygmnyTile}.png")`};
  background-size: cover;
  background-repeat: no-repeat;
  background-position: center right;
  width: 100%;
  text-align: left;
`;

/** 等级框，样子和旁边的下拉一致。失去焦点或按回车时提交，超出范围的夹回来，填的不是数字就还是原来的等级 */
function LevelInput({ level, max, setLevel }: { level: number; max: number; setLevel: (level: number) => void }) {
  const limit = levelLimit(max);
  const { text, setText, commit } = useDraftText(level, (draft) => setLevel(parseLevel(draft, limit, level)));
  return (
    <Input
      label="等级"
      labelPlacement="outside"
      radius="none"
      inputMode="numeric"
      title={manualRangeText(limit)}
      value={text}
      onChange={(evt) => setText(evt.target.value)}
      onBlur={commit}
      onKeyDown={(evt) => {
        if (evt.key === "Enter") commit();
      }}
      endContent={<span className="text-light-gray text-[0.8rem] whitespace-nowrap">/ {max}</span>}
      classNames={{
        label: "!text-light-gray text-[0.8rem]",
        inputWrapper: "bg-black-gray h-12 group-data-[focus-visible=true]:!ring-0",
        input: "font-bold",
      }}
    />
  );
}

export default function OperatorDisplay() {
  const {
    activeCharName,
    charInput,
    charData,
    rogueInput,
    charSpecConfigs,
    setRogueThoughtLoad,
    setPhaseLevel,
    setLevel,
    setPotential,
    setSkillKey,
    setSkillLevel,
    setUniEquipId,
    setUniEquipLevel,
    setCharSpec,
    setCandleHolder,
    setDygmnyTile,
    engineCatalog,
    engineState,
  } = useDamageCalculatorStore();

  const {
    phaseLevel,
    phases,
    phase,
    level,
    potential,
    skillKey,
    skills,
    skillLevels,
    skillLevel,
    skill,
    uniEquipId,
    equips,
    uniEquipLevel,
    uniEquip,
    uniEquipName,
    charSpec,
    candleHolder,
    dygmnyTile,
  } = charInput;

  const training = { phaseLevel, level };
  const locked = charData ? lockedSkills(charData, training) : [];
  const lockedEquips = (equips ?? []).filter((equip) => !isEquipUnlocked(equip, training)).map((equip) => equip.uniEquipId);
  const shownSpecConfigs = showsCharSpecs(activeCharName, skillKey, engineCatalog, engineState) ? charSpecConfigs : [];

  // 面板显示模式
  const [mode, setMode] = useState<"out_game" | "in_game" | "skill">("in_game");

  const rogueKey = rogueInput.topic;

  return (
    <div className="mb-4">
      <StyledOperatorDisplayWrapper>
        <StyledOperatorAvatar name={activeCharName} />
        <StyledSelectWrapper>
          {phases && (
            <ToolSelect
              disallowEmptySelection={true}
              label="精英化"
              array={phases}
              getKey={(_, i) => i.toString()}
              getValue={(_, i) => "精英" + i}
              selectedKeys={[phaseLevel.toString()]}
              onChange={(evt) => setPhaseLevel(evt.target.value)}
            />
          )}
          {/* 换了干员、换了阶段，正在输入的字作废 */}
          {phase && <LevelInput key={`${activeCharName}-${phaseLevel}`} level={level} max={maxLevelOf(phase)} setLevel={setLevel} />}
          {charData && (
            <ToolSelect
              disallowEmptySelection={true}
              label="潜能"
              array={Array(6).fill(0)}
              getKey={(_, i) => i.toString()}
              getValue={(_, i) => "潜能" + (i + 1)}
              selectedKeys={[potential.toString()]}
              onChange={(evt) => setPotential(evt.target.value)}
            />
          )}
          {skills && (
            <>
              <ToolSelect
                disallowEmptySelection={true}
                label="技能"
                array={skills}
                getKey={(skillItem) => skillItem.skillId}
                getValue={(skillItem, i) => `${i + 1}-${skillItem.levels[0].name}`}
                selectedKeys={[skillKey]}
                onChange={(evt) => setSkillKey(evt.target.value)}
                getDescription={({ skillId }) => (locked.includes(skillId) ? "当前练度没有解锁" : undefined)}
                // 没解锁的置灰；公式路径没实现、逐帧引擎也没接入的也置灰，只有引擎能算的照样能选
                disabledKeys={skills
                  .map(({ skillId }) => skillId)
                  .filter((id) => locked.includes(id) || !isSkillSelectable(activeCharName, id, engineCatalog))}
              />
              <ToolSelect
                disallowEmptySelection={true}
                label="技能等级"
                array={skillLevels}
                getKey={(levelItem) => levelItem.key.toString()}
                getValue={(levelItem) => levelItem.name}
                selectedKeys={[skillLevel.toString()]}
                onChange={(evt) => setSkillLevel(evt.target.value)}
              />
            </>
          )}
          {equips && (
            <>
              <ToolSelect
                disallowEmptySelection={true}
                label="模组"
                selectedKeys={[uniEquipId]}
                array={equips}
                getKey={(equip) => equip.uniEquipId}
                getValue={(equip) => (equip.typeName2 ? equip.typeName2 + "-" : "") + equip.uniEquipName}
                onChange={(evt) => setUniEquipId(evt.target.value)}
                // 除了「无模组」一个都带不了时整个置灰
                isDisabled={!uniEquipId || equips.every((equip) => isNoEquip(equip.uniEquipId) || lockedEquips.includes(equip.uniEquipId))}
                disabledKeys={lockedEquips}
              />
              <ToolSelect
                disallowEmptySelection={true}
                label="模组等级"
                array={Array(3).fill(0)}
                getKey={(_, i) => i.toString()}
                getValue={(_, i) => "Lv " + (i + 1)}
                selectedKeys={[uniEquipLevel.toString()]}
                onChange={(evt) => setUniEquipLevel(evt.target.value)}
                isDisabled={!uniEquipId || isNoEquip(uniEquipId)}
              />
            </>
          )}

          {rogueKey === "rogue_4" && (
            <div>
              <StyledGridLabel>
                <span>思维负荷</span>
                <Tooltip
                  content={
                    <div>
                      <ul className="text-sm p-2">
                        <li>清晰：思维清晰，一切正常</li>
                        <li>混乱：所有单位部署费用+3，攻击力-20%，技力自然回复速度-20%</li>
                      </ul>
                    </div>
                  }
                  closeDelay={100}
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" color="#9A9A9A">
                    <use href="#question_circle" />
                  </svg>
                </Tooltip>
              </StyledGridLabel>
              <ToolButton
                onPress={() =>
                  setRogueThoughtLoad(rogueInput.rogue_4.thoughtLoad === "NORMAL" ? "CONFUSION" : "NORMAL")
                }
                className="px-0"
              >
                <StyledThoughtLoadInner $thoughtLoad={rogueInput.rogue_4.thoughtLoad}>
                  <span
                    className={rogueInput.rogue_4.thoughtLoad === "NORMAL" ? "text-md" : "text-[0.6rem] opacity-50"}
                  >
                    清晰
                  </span>
                  <span
                    className={rogueInput.rogue_4.thoughtLoad === "NORMAL" ? "text-[0.6rem] opacity-50" : "text-md"}
                  >
                    混乱
                  </span>
                </StyledThoughtLoadInner>
              </ToolButton>
            </div>
          )}

          {rogueKey === "rogue_5" && (
            <div>
              <StyledGridLabel>
                <span>伺烛客</span>
                <Tooltip content={<div>成为伺烛客的干员将享受部分藏品效果加成</div>} closeDelay={100}>
                  <svg className="w-4 h-4" viewBox="0 0 24 24" color="#9A9A9A">
                    <use href="#question_circle" />
                  </svg>
                </Tooltip>
              </StyledGridLabel>
              <ToolButton onPress={() => setCandleHolder(!candleHolder)} className="px-0">
                <StyledCandleHolderInner $candleHolder={candleHolder}>
                  {candleHolder ? "是" : "否"}
                </StyledCandleHolderInner>
              </ToolButton>
            </div>
          )}

          {rogueKey === "rogue_5" && (
            <div>
              <StyledGridLabel>
                <span>在化境地块上</span>
                <Tooltip content={<div>在化境地块上的干员将享受部分藏品/通宝效果加成</div>} closeDelay={100}>
                  <svg className="w-4 h-4" viewBox="0 0 24 24" color="#9A9A9A">
                    <use href="#question_circle" />
                  </svg>
                </Tooltip>
              </StyledGridLabel>
              <ToolButton onPress={() => setDygmnyTile(!dygmnyTile)} className="px-0">
                <StyledDygmnyTileInner $dygmnyTile={dygmnyTile}>{dygmnyTile ? "是" : "否"}</StyledDygmnyTileInner>
              </ToolButton>
            </div>
          )}

          {shownSpecConfigs.map((config, index) => {
            const charSpecItem = charSpec[index]!;
            const optionIndex = config.options.findIndex((option) => option.key === charSpecItem.key);
            return (
              <div key={config.label}>
                <div className="flex items-center justify-between h-6">
                  <span className="text-light-gray text-[0.8rem]">{config.label}</span>
                  <Tooltip content={config.desc} closeDelay={100}>
                    <svg className="w-4 h-4" viewBox="0 0 24 24" color="#9A9A9A">
                      <use href="#question_circle" />
                    </svg>
                  </Tooltip>
                </div>
                {config.type === "switch" ? (
                  <ToolButton
                    key={config.label}
                    className="px-3 font-bold"
                    onPress={() =>
                      setCharSpec(
                        config.label,
                        config.options[optionIndex === 0 ? 1 : 0].key,
                        config.options[optionIndex === 0 ? 1 : 0].value,
                      )
                    }
                    disabled={!charSpecItem.active}
                  >
                    <div className="text-left w-full">{charSpecItem.key}</div>
                  </ToolButton>
                ) : (
                  <ToolSelect
                    disallowEmptySelection={true}
                    aria-label={config.label}
                    array={config.options}
                    getKey={(option) => option.key}
                    getValue={(option) => option.key}
                    selectedKeys={[charSpecItem.key]}
                    onChange={(evt) => setCharSpec(config.label, evt.target.value, config.options[optionIndex].value)}
                  />
                )}
              </div>
            );
          })}
        </StyledSelectWrapper>
        <div className="flex flex-col gap-4 grow">
          {skill && <SkillDisplay skill={skill} />}
          {uniEquip && <UniEquipDisplay potential={potential} uniEquipName={uniEquipName} uniEquip={uniEquip} />}
        </div>
        {/* <div className="hidden">
          {attribute && (
            <div className="whitespace-pre-wrap">
              <div>面板</div>
              {JSON.stringify(attribute, null, 2)}
            </div>
          )}
          {skill && (
            <div className="whitespace-pre-wrap">
              <div>技能</div>
              {JSON.stringify(skill, null, 2)}
            </div>
          )}
          {uniEquip && (
            <div className="whitespace-pre-wrap">
              <div>模组</div>
              {JSON.stringify(uniEquip, null, 2)}
            </div>
          )}
        </div> */}
      </StyledOperatorDisplayWrapper>
      <div>
        <a
          className={mergeClassNameSafe(
            "text-[0.8rem] px-1 py-2 cursor-pointer inline-block",
            mode === "out_game" ? "text-ak-blue" : "text-light-gray",
          )}
          onClick={() => setMode("out_game")}
        >
          局外面板
        </a>
        <a
          className={mergeClassNameSafe(
            "text-[0.8rem] px-1 py-2 cursor-pointer inline-block",
            mode === "in_game" ? "text-ak-blue" : "text-light-gray",
          )}
          onClick={() => setMode("in_game")}
        >
          局内面板
        </a>
        <a
          className={mergeClassNameSafe(
            "text-[0.8rem] px-1 py-2 cursor-pointer inline-block",
            mode === "skill" ? "text-ak-blue" : "text-light-gray",
          )}
          onClick={() => setMode("skill")}
        >
          技能面板
        </a>
      </div>
      {/* 手机上三块竖着排：横着放的话后两块在屏幕外面，页面又不能横着滑 */}
      <div className="flex gap-4 max-md:flex-col">
        <OperatorAttributes mode={mode} />
        <OperatorModifier />
        <EnemyMiniPreview />
      </div>
    </div>
  );
}

const StyledSkillDisplay = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  font-size: 0.9rem;
  white-space: nowrap;
  .skill-icon {
    width: 2.5rem;
    height: 2.5rem;
  }
  .skill-name {
    font-size: 1rem;
    font-weight: 600;
  }
  .skill-type {
    display: flex;
    gap: 0.25rem;
    & > div {
      font-size: 0.8rem;
      background-color: var(--dark-gray);
      padding: 0.1rem 0.5rem;
      border-radius: 0.25rem;
      line-height: 1.5;
    }
  }
  .skill-sp {
    display: flex;
    gap: 0.5rem;
  }
  .skill-description {
    white-space: pre-wrap;
    font-size: 0.8rem;
  }
  .skill-description > strong {
    margin: 0 0.15rem;
  }
`;

const ButtonWrapper = ({ children, onPress }: { children: React.ReactNode; onPress: () => void }) => {
  return (
    <Button
      className="bg-inherit p-0 h-auto justify-start data-[focus-visible=true]:!outline-none"
      radius="none"
      onPress={onPress}
    >
      {children}
    </Button>
  );
};

function SkillDisplay({ skill }: { skill: SkillLevelData }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <StyledSkillDisplay>
      <ButtonWrapper onPress={() => setIsOpen(!isOpen)}>
        <div className="flex gap-2 items-center">
          <CustomIcon name={"技能_" + skill.name} className="skill-icon" />
          <div>
            <div className="flex gap-1 items-center">
              <div className="skill-name">{skill.name}</div>
              <div className="skill-type">
                <div>{skill.spData.spType === "INCREASE_WITH_TIME" ? "自动回复" : "攻击回复"}</div>
                <div>{skill.skillType === "MANUAL" ? "手动触发" : "自动触发"}</div>
              </div>
            </div>
            <div className="skill-sp">
              <div className="flex gap-1">
                <span>初始</span>
                <strong>{skill.spData.initSp}</strong>
              </div>
              <div className="flex gap-1">
                <span>消耗</span>
                <strong>{skill.spData.spCost}</strong>
              </div>
              <div className="flex gap-1">
                <span>持续</span>
                <strong>{skill.duration}</strong>
              </div>
            </div>
          </div>
        </div>
        <ChevronIcon width={16} height={16} className="flex-shrink-0 ml-auto mr-4" direction={isOpen ? "down" : "up"} />
      </ButtonWrapper>
      {isOpen && (
        <div className="skill-description">{parseBlackboardDescription(skill.description!, skill.blackboard)}</div>
      )}
    </StyledSkillDisplay>
  );
}

const StyledUniEquipDisplay = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  font-size: 0.9rem;
  white-space: nowrap;

  .uni-equip-icon {
    width: 2rem;
    height: 2rem;
    filter: invert(1);
  }
  .uni-equip-name {
    font-size: 1rem;
    font-weight: 600;
  }
  .uni-equip-attributes {
    display: flex;
    gap: 0.5rem;
    & > div {
      display: flex;
      gap: 0.25rem;
    }
  }
  .uni-equip-description {
    font-size: 0.8rem;
    white-space: pre-wrap;
    & strong {
      margin: 0 0.15rem;
    }
  }
`;

function UniEquipDisplay({
  potential,
  uniEquipName,
  uniEquip,
}: {
  potential: number;
  uniEquipName: string;
  uniEquip: UniEquipPhaseData;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <StyledUniEquipDisplay>
      <ButtonWrapper onPress={() => setIsOpen(!isOpen)}>
        <div className="flex gap-4 items-center">
          <CustomIcon name={"模组等级_" + uniEquip.equipLevel} size={65} className="uni-equip-icon" />
          <div className="text-left">
            <div className="uni-equip-name">{uniEquipName}</div>
            <div className="uni-equip-attributes">
              {uniEquip.attributeBlackboard.map((bb) => (
                <div key={bb.key}>
                  <span>{allowedBlackboardKeyMap[bb.key]}</span>
                  <strong>{"+" + bb.value}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
        <ChevronIcon width={16} height={16} className="flex-shrink-0 ml-auto mr-4" direction={isOpen ? "down" : "up"} />
      </ButtonWrapper>
      {isOpen && (
        <div className="uni-equip-description">
          {uniEquip.parts.map((part) => {
            if (part.overrideTraitDataBundle.candidates) {
              return part.overrideTraitDataBundle.candidates
                .filter((trait) => trait.additionalDescription)
                .map((trait) => {
                  return (
                    <div key={trait.additionalDescription}>
                      {parseBlackboardDescription(trait.additionalDescription!, trait.blackboard)}
                    </div>
                  );
                });
            } else if (part.addOrOverrideTalentDataBundle.candidates) {
              const talent = part.addOrOverrideTalentDataBundle.candidates.findLast(
                (talent) =>
                  talent.requiredPotentialRank <= potential &&
                  (talent.description || talent.overrideDescription || talent.upgradeDescription),
              );
              if (!talent) return null;
              else {
                return (
                  <div key={talent.name}>
                    {parseBlackboardDescription(
                      talent.description || talent.overrideDescription || talent.upgradeDescription!,
                      talent.blackboard,
                    )}
                  </div>
                );
              }
            } else {
              return null;
            }
          })}
        </div>
      )}
    </StyledUniEquipDisplay>
  );
}
