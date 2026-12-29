import { useEffect, useRef, useState } from "react";
import { COMPACT, useCompact } from "../layout/media";
import { styled } from "styled-components";
import EnemyAvatar from "~/components/Character/Enemy/EnemyAvatar";
import { focusRing } from "~/components/ui/focus-ring";
import { SegmentedControl } from "~/components/ui/SegmentedControl";
import { Tag } from "~/components/ui/Tag";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { useGameDataStore } from "~/stores/gameDataStore";
import type { RogueTopic, StageData } from "~/types/gameData";
import { Chevron, FieldSelect, StyledHeading, StyledLink } from "../layout/parts";
import { getDifficultyOptions, getLayerOptions, getTopicConfig } from "../topics";
import { ALL_TOPIC_TECHTREE_BUFF, parseBlackboardEntry } from "../utils";
import EnemyCard from "./EnemyCard";
import { currentEnemy, enemyLabel, isParasitized, listedEnemies } from "./enemy-list";
import { getNavOfZone } from "./enemyUtils";
import { stageChoice, stageLabel, stageToOpen } from "./stage-options";

const StyledEnvironment = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;
const StyledFields = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.04fr) minmax(0, 1fr) minmax(0, 0.64fr);
  gap: 9px 14px;
  ${COMPACT} {
    gap: 5px;
    grid-template-columns: minmax(0, 1.5fr) repeat(2, minmax(0, 1fr));
  }
`;
const StyledNote = styled.div`
  & > button {
    display: flex;
    margin-left: auto;
  }
  & > p[data-folded] {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  margin-top: -4px;
  font-size: 12px;
  line-height: 18px;
  color: #ffbb60;
  & b {
    margin-right: 12px;
  }
`;
const StyledBoss = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 13px;
  color: var(--light-gray);
`;

const StyledEnemies = styled.div`
  padding: 2px;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(58px, 1fr));
  gap: 7px;
  ${COMPACT} {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    & > button {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding-top: 4px;
    }
    & > button > :first-child {
      width: 36px;
      height: 36px;
    }
    && > button > span {
      width: 100%;
      height: auto;
      white-space: normal;
      overflow-wrap: anywhere;
    }
  }
`;
const StyledEnemy = styled.button<{ $on: boolean }>`
  min-width: 0;
  background: var(--black-gray);
  outline: 2px solid ${({ $on }) => ($on ? "#f2f1ef" : "transparent")};
  /* 名字那一格 */
  & > span {
    height: 20px;
    padding: 0 2px;
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 11px;
    font-weight: 700;
    line-height: 20px;
    background: ${({ $on }) => ($on ? "#f2f1ef" : "transparent")};
    color: ${({ $on }) => ($on ? "black" : "white")};
  }
  &:hover > span {
    ${({ $on }) => !$on && "color: var(--ak-blue);"}
  }
  ${focusRing("0px")}
`;

/** 保留格子和名称，图片加载失败也能选择。 */
function EnemyPortrait({ name, parasitized }: { name: string | null; parasitized: boolean }) {
  const [missing, setMissing] = useState(false);
  if (missing) {
    return (
      <div aria-hidden className="grid aspect-square w-full place-items-center text-[11px] text-light-mid-gray">
        暂无图
      </div>
    );
  }
  return <EnemyAvatar name={name} alt="" parasitized={parasitized} onError={() => setMissing(true)} />;
}

/** 紧急作战改了什么：游戏里的说明，和本关通用的倍率 */
function EliteNote({ stage }: { stage: StageData }) {
  const levelData = useDamageCalculatorStore((state) => state.levelData);
  // rogue_1 用的键是 ebuff_attribute；带 enemy 目标的是个别敌人专属，不在这里写
  const common = levelData?.runes?.find(
    (rune) => (rune.key === "enemy_attribute_mul" || rune.key === "ebuff_attribute") && !rune.blackboard.some((bb) => bb.key === "enemy"),
  );
  const text = [stage.eliteDesc, common?.blackboard.map((bb) => parseBlackboardEntry(bb, true)).join("、")].filter(Boolean).join("　");
  const note = useRef<HTMLParagraphElement>(null);
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const node = note.current;
    if (!node) return;
    const observer = new ResizeObserver(() => {
      setLong(node.scrollHeight > 2 * parseFloat(getComputedStyle(node).lineHeight));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [text]);
  if (!text) return null;
  return (
    <StyledNote>
      <p ref={note} data-folded={(long && !open) || undefined}>
        <b>紧急作战</b>
        {text}
      </p>
      {long && (
        <StyledLink type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "收起" : "展开"}
          <Chevron open={open} />
        </StyledLink>
      )}
    </StyledNote>
  );
}

/** 作战环境：主题、难度、关卡，下面是这一关的敌人 */
export default function Environment() {
  const compact = useCompact();
  const [open, setOpen] = useState(true);
  const { topics } = useGameDataStore();
  const [navigation, setNavigation] = useState<"pending" | "failed" | null>(null);
  const request = useRef(0);
  const navigate = async (change: () => Promise<unknown>) => {
    const id = ++request.current;
    setNavigation("pending");
    try {
      await change();
      if (id === request.current) setNavigation(null);
    } catch {
      if (id === request.current) setNavigation("failed");
    }
  };
  const {
    rogueInput,
    zones,
    stages,
    renderStages,
    stageData,
    levelData,
    enemyData,
    enemyIllust,
    setRogueKey,
    setRogueDifficulty,
    setRogueTech,
    setRogueZone,
    setRogueStageId,
    setRogueLayer,
    setEnemyData,
  } = useDamageCalculatorStore();
  const { topic } = rogueInput;
  const input = rogueInput[topic];
  const exists = (id: string) => !!stages[topic]?.[id];
  const { listed, current, difficulty, boss } = stageChoice(renderStages, stageData, exists);
  const enemies = listedEnemies(levelData?.enemies ?? []);

  return (
    <section aria-label="作战环境">
      <StyledHeading>
        <h2>
          {compact ? (
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
              作战环境 {open ? "⌃" : "⌄"}
            </button>
          ) : (
            "作战环境"
          )}
        </h2>
        {difficulty ? (
          <SegmentedControl
            label="作战难度"
            height={29}
            options={[
              { value: difficulty.normal, label: "普通" },
              { value: difficulty.elite, label: "紧急", danger: true },
            ]}
            value={stageData.id}
            onChange={(id) => navigate(() => setRogueStageId(id))}
          />
        ) : (
          !!stageData.isElite && <Tag>紧急</Tag>
        )}
      </StyledHeading>
      <StyledEnvironment aria-busy={navigation === "pending"}>
        {navigation === "pending" && (
          <div role="status" className="text-[12px] text-light-gray">
            关卡加载中…
          </div>
        )}
        {navigation === "failed" && <StyledNote role="alert">关卡加载失败，请重新选择</StyledNote>}
        {compact && !open ? (
          <div className="text-sm">
            {topics?.[topic]?.name} · {getDifficultyOptions(topic).find((o) => o.value === input.difficulty)?.label} · {stageLabel(stageData)}{" "}
            {boss?.enhanced === stageData.id && "加强"}
          </div>
        ) : (
          <>
            <StyledFields>
              <FieldSelect<{ id: string; name: string }>
                label="集成战略主题"
                // 只列登记了主题配置（topics/<主题>.ts）的主题，新主题没接入前不会出现在这里
                array={Object.values(topics!).filter(({ id }) => !!getTopicConfig(id))}
                getKey={({ id }) => id}
                getValue={({ name }) => name}
                selectedKeys={[topic]}
                onChange={(evt) => navigate(() => setRogueKey(evt.target.value as RogueTopic))}
              />
              <FieldSelect
                label="难度"
                array={getDifficultyOptions(topic)}
                getKey={({ value }) => String(value)}
                getValue={({ label }) => label}
                selectedKeys={[String(input.difficulty)]}
                onChange={(evt) => setRogueDifficulty(parseInt(evt.target.value))}
              />
              <FieldSelect
                label="科技树加成"
                array={ALL_TOPIC_TECHTREE_BUFF[topic]}
                getKey={({ label }) => label}
                getValue={({ name, label }) => name ?? `×${label}`}
                selectedKeys={[input.tech]}
                onChange={(evt) => setRogueTech(evt.target.value)}
              />
              <FieldSelect
                label="区域"
                array={getNavOfZone(topic, zones, stages[topic])}
                getKey={({ id }) => id}
                getValue={({ name }) => name}
                selectedKeys={[input.zone]}
                onChange={(evt) => navigate(() => setRogueZone(evt.target.value))}
              />
              <FieldSelect
                label="关卡"
                array={listed}
                getKey={({ id }) => id}
                getValue={stageLabel}
                selectedKeys={current ? [current.id] : []}
                onChange={(evt) => {
                  const picked = listed.find(({ id }) => id === evt.target.value);
                  if (picked) void navigate(() => setRogueStageId(stageToOpen(renderStages, picked, stageData, input.relics, exists)));
                }}
              />
              <FieldSelect
                label="层数"
                array={getLayerOptions(topic)}
                getKey={({ id }) => id}
                getValue={({ name }) => name}
                selectedKeys={[input.layer]}
                onChange={(evt) => setRogueLayer(evt.target.value)}
              />
            </StyledFields>
            {!!stageData.isElite && <EliteNote key={stageData.id} stage={stageData} />}
            {boss && (
              <StyledBoss>
                领袖模式
                <SegmentedControl
                  label="领袖模式"
                  height={29}
                  options={[
                    { value: boss.normal, label: "普通" },
                    { value: boss.enhanced, label: "加强" },
                  ]}
                  value={stageData.id}
                  onChange={(id) => navigate(() => setRogueStageId(id))}
                />
              </StyledBoss>
            )}
          </>
        )}
        {compact && (
          <>
            <EnemyCard />
            <b className="text-sm">切换敌人 {enemies.length}</b>
          </>
        )}
        <StyledEnemies role="group" aria-label="敌人">
          {enemies.map((enemy) => {
            const on = enemy.id === currentEnemy(enemyData, enemies)?.id;
            const label = enemyLabel(enemy);
            return (
              <StyledEnemy key={enemy.id} type="button" $on={on} aria-pressed={on} title={label} onClick={() => setEnemyData(enemy)}>
                <EnemyPortrait name={enemy.name.m_value} parasitized={isParasitized(enemy)} />
                <span>{label}</span>
              </StyledEnemy>
            );
          })}
        </StyledEnemies>
        {enemies.some(isParasitized) && <StyledNote>右上角有标记的，死后生成恐卡兹</StyledNote>}
        {!compact && <EnemyCard />}
        {enemyData && enemyIllust}
      </StyledEnvironment>
    </section>
  );
}
