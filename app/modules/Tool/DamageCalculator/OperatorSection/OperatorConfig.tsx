import { useId, useState } from "react";
import { styled } from "styled-components";
import CustomIcon from "~/components/Character/CustomIcon";
import Loading from "~/components/Loading";
import OperatorAvatar from "~/components/Character/Operator/OperatorAvatar";
import { focusRing } from "~/components/ui/focus-ring";
import { SegmentedControl } from "~/components/ui/SegmentedControl";
import { lockedSkills, maxLevelOf } from "~/stores/damageCalculator/calcUtils/charUtils";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { useCompact, COMPACT, TIGHT_COLUMNS, TWO_COLUMNS } from "../layout/media";
import { Chevron, Field, FieldSelect, StyledHeading, StyledLink, TextInput, numeral } from "../layout/parts";
import { levelLimit, manualRangeText, parseLevel } from "../manual-input";
import { isSkillSelectable, showsCharSpecs } from "../skill-status";
import { useLiveText } from "../use-live-text";
import EquipSelect from "./EquipSelect";
import OperatorAttributes, { PanelNumber, usePanelItems, type PanelMode } from "./OperatorAttributes";
import OperatorModifier from "./OperatorModifier";
import { OperatorDialog, OperatorList } from "./OperatorPicker";
import { ScenarioOptions } from "./ScenarioOptions";
import { skillFacts } from "./skill-facts";
import { SkillNotes, SkillSummary } from "./SkillNotes";
import { useThemeSwitches } from "./ThemeSwitches";

const StyledConfig = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
  ${COMPACT} {
    gap: 7px;
  }
`;

/** 头像占三行高，右边前两行是六个下拉，第三行是主题开关或者技能摘要 */
const StyledTraining = styled.div`
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr);
  gap: 14px;
  align-items: start;
  ${COMPACT} {
    grid-template-columns: min(28%, 128px) minmax(0, 1fr);
    gap: 6px;
    & > div {
      grid-row: 1/3;
      grid-column: 2;
    }
    & > button:first-child {
      margin-top: 12px;
    }
  }
  ${TWO_COLUMNS} {
    grid-template-columns: 188px minmax(0, 1fr);
    gap: 21px;
  }
  ${TIGHT_COLUMNS} {
    grid-template-columns: 124px minmax(0, 1fr);
    gap: 14px;
  }
`;
const StyledPortrait = styled.button`
  position: relative;
  aspect-ratio: 1;
  background: #28292b;
  ${focusRing("2px")}
  /* 白框在人物下面 */
  &::before {
    content: "";
    position: absolute;
    inset: 0;
    box-shadow: inset 0 0 0 7px white;
  }
  & > img {
    position: relative;
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
`;
const StyledControls = styled.div`
  min-width: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px 14px;
  ${COMPACT} {
    && {
      /* 给「专精三」、潜能和模组箭头各留足一行。技能收起时可用两行。 */
      grid-template-columns: minmax(0, 1.5fr) minmax(58px, 1fr) minmax(61px, 1fr);
      gap: 3px 4px;
    }
    & > :nth-child(8) {
      grid-column: span 2;
    }
  }
  @media (width >= 560px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
`;
/** 第三行：没有主题开关时，摘要占满左边 */
const StyledThird = styled.div`
  grid-column: 1 / -1;
  min-height: 59px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  ${COMPACT} {
    gap: 7px;
  }
`;
const StyledNotesToggle = styled(StyledLink)`
  height: 37px;
  /* 总在最右边一列，不管前面有几个开关 */
  grid-column-end: -1;
  ${COMPACT} {
    grid-column: 1;
    grid-row: 2;
    height: 32px;
    white-space: normal;
    line-height: 14px;
  }
  align-self: end;
  justify-self: end;
  font-size: 12px;
`;

const StyledLevel = styled.div`
  position: relative;
  & > span {
    position: absolute;
    left: 8px;
    top: 0;
    line-height: 37px;
    font-size: 12px;
    color: var(--light-gray);
    pointer-events: none;
  }
  & > input {
    padding-left: 30px;
    font-weight: 400;
    font-size: 16px;
  }
  ${COMPACT} {
    & > span {
      left: 5px;
    }
    & > input {
      padding-inline: 23px 4px;
    }
  }
`;

/** 等级框：边填边生效，清空了还按原来的算 */
function LevelInput({ level, max, setLevel }: { level: number; max: number; setLevel: (level: number) => void }) {
  const limit = levelLimit(max);
  const { text, setText, flush, leave } = useLiveText(level, (draft) => setLevel(parseLevel(draft, limit, level)));
  return (
    <Field label="等级">
      <StyledLevel>
        <span aria-hidden>Lv.</span>
        <TextInput
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label="等级"
          title={manualRangeText(limit)}
          value={text}
          onChange={(evt) => setText(evt.target.value)}
          onFocus={(evt) => evt.target.select()}
          onBlur={leave}
          onKeyDown={(evt) => evt.key === "Enter" && flush()}
        />
      </StyledLevel>
    </Field>
  );
}

const StyledStrip = styled.div`
  min-height: 40px;
  padding: 4px 14px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 14px;
  background: var(--dark-gray);
  font-size: 13px;
  color: var(--light-gray);
  & > div {
    display: flex;
    align-items: baseline;
    gap: 9px;
  }
  & > div > div {
    ${numeral}
    font-size: 17px;
    color: white;
  }
  ${COMPACT} {
    margin-inline: -12px;
    gap: 4px;
    padding: 1px 10px;
    font-size: 11px;
    & > div {
      gap: 4px;
    }
    & > div > div {
      font-size: 14px;
    }
    & > button {
      font-size: 12px;
    }
  }
  & > div > .text-ak-red {
    color: var(--ak-red);
  }
  & > div > .text-ak-blue {
    color: var(--ak-blue);
  }
`;
const StyledPanel = styled.div`
  margin-top: -14px;
  ${COMPACT} {
    margin-top: -7px;
  }
  padding: 10px 14px 14px;
  border-top: 1px solid var(--mid-gray);
  background: #1c1c1c;
`;
const StyledTabs = styled.div`
  margin-bottom: 8px;
  display: flex;
  gap: 20px;
  & > button {
    padding: 6px 0;
    border-bottom: 2px solid transparent;
    font-size: 13px;
    font-weight: 700;
    ${focusRing("2px")}
  }
  & > button[aria-pressed="true"] {
    color: var(--ak-blue);
    border-color: var(--ak-blue);
  }
`;

const PANEL_MODES: [mode: PanelMode, label: string][] = [
  ["out_game", "局外面板"],
  ["in_game", "局内面板"],
  ["skill", "技能面板"],
];

/** 常驻三个数，其余的面板和手填加成点开看 */
function PanelStrip({ open, toggle, id }: { open: boolean; toggle?: React.ReactNode; id: string }) {
  const items = usePanelItems("in_game");
  const skill = useDamageCalculatorStore((state) => state.charInput.skill);
  const duration = !toggle && skill ? skillFacts(skill).find((fact) => fact.after) : null;
  const [mode, setMode] = useState<PanelMode>("in_game");
  return (
    <>
      <StyledStrip>
        {(
          [
            ["攻击力", "atk", "text-ak-red"],
            ["攻速", "attackSpeed", ""],
            ["生命", "maxHp", "text-ak-blue"],
          ] as const
        ).map(([label, key, className]) => (
          <div key={key}>
            {label}
            <PanelNumber mode="in_game" item={items[key]} className={className} />
          </div>
        ))}
        {duration && (
          <span>
            {duration.before} <b>{duration.value}</b> {duration.after}
          </span>
        )}
        {toggle}
      </StyledStrip>
      <div id={id} hidden={!open}>
        {open && (
          <StyledPanel>
            <StyledTabs>
              {PANEL_MODES.map(([key, label]) => (
                <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)}>
                  {label}
                </button>
              ))}
            </StyledTabs>
            <OperatorAttributes mode={mode} />
            <OperatorModifier />
          </StyledPanel>
        )}
      </div>
    </>
  );
}

const StyledSpecs = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  & > * {
    min-width: 150px;
  }
`;

/** 干员脚本自己的配置，只有旧公式看。引擎接入了当前技能就不摆 */
function CharSpecs() {
  const { activeCharName, charInput, charSpecConfigs, engineCatalog, engineState, setCharSpec } = useDamageCalculatorStore();
  if (charSpecConfigs.length === 0 || !showsCharSpecs(activeCharName, charInput.skillKey, engineCatalog, engineState)) return null;
  return (
    <StyledSpecs>
      {charSpecConfigs.map(({ label, options }, index) => {
        const { key, active } = charInput.charSpec[index]!;
        const pick = (next: string) => setCharSpec(label, next, options.find((option) => option.key === next)!.value);
        return options.length === 2 ? (
          <Field key={label} label={label}>
            <fieldset disabled={!active}>
              <SegmentedControl
                label={label}
                height={37}
                options={options.map((option) => ({
                  value: option.key,
                  label: option.key,
                }))}
                value={key}
                onChange={pick}
              />
            </fieldset>
          </Field>
        ) : (
          <FieldSelect
            key={label}
            label={label}
            isDisabled={!active}
            array={options}
            getKey={(option) => option.key}
            getValue={(option) => option.key}
            selectedKeys={[key]}
            onChange={(evt) => pick(evt.target.value)}
          />
        );
      })}
    </StyledSpecs>
  );
}

function Training({ onSwitch }: { onSwitch: () => void }) {
  const { activeCharName, charInput, charData, engineCatalog, setPhaseLevel, setLevel, setPotential, setSkillKey, setSkillLevel } = useDamageCalculatorStore();
  const { phaseLevel, phases, phase, level, potential, skillKey, skills, skillLevels, skillLevel, skill } = charInput;
  const locked = lockedSkills(charData, { phaseLevel, level });
  const compact = useCompact();
  const switches = useThemeSwitches();
  const [notes, setNotes] = useState(false);
  const id = useId();
  const toggle = (
    <StyledNotesToggle
      type="button"
      aria-label={charInput.uniEquip ? "技能与模组说明" : "技能说明"}
      aria-expanded={notes}
      aria-controls={id}
      onClick={() => setNotes(!notes)}
    >
      {charInput.uniEquip ? (compact && switches ? "技能与模组" : "技能与模组说明") : "技能说明"}
      <Chevron open={notes} />
    </StyledNotesToggle>
  );
  return (
    <>
      <StyledTraining>
        <StyledPortrait type="button" aria-label={`更换${activeCharName}`} onClick={onSwitch}>
          <OperatorAvatar name={activeCharName} alt="" />
        </StyledPortrait>
        <StyledControls>
          <FieldSelect
            label="精英化"
            array={phases}
            getKey={(_, i) => String(i)}
            getValue={(_, i) => `精英 ${i}`}
            selectedKeys={[String(phaseLevel)]}
            onChange={(evt) => setPhaseLevel(evt.target.value)}
          />
          {/* 换了干员、换了阶段，正在输入的字作废 */}
          <LevelInput key={`${activeCharName}-${phaseLevel}`} level={level} max={maxLevelOf(phase)} setLevel={setLevel} />
          <FieldSelect
            label="潜能"
            array={[0, 1, 2, 3, 4, 5]}
            getKey={String}
            getValue={(rank) => `潜能 ${rank + 1}`}
            selectedKeys={[String(potential)]}
            onChange={(evt) => setPotential(evt.target.value)}
          />
          <FieldSelect
            label="技能"
            popoverProps={{ placement: "bottom-start", classNames: { base: "calc-skill-options", content: "rounded-none" } }}
            icon={compact && skill && <CustomIcon name={`技能_${skill.name}`} className="w-4 h-4" />}
            array={skills}
            getKey={(item) => item.skillId}
            getValue={(item, i) => `${i + 1}-${item.levels[0].name}`}
            selectedKeys={[skillKey]}
            onChange={(evt) => setSkillKey(evt.target.value)}
            startContent={!compact && skill && <CustomIcon name={`技能_${skill.name}`} className="w-6 h-6 -ml-1 flex-none" />}
            getDescription={({ skillId }) => (locked.includes(skillId) ? "当前练度没有解锁" : undefined)}
            // 没解锁的置灰；公式没实现、引擎也没接入的也置灰
            disabledKeys={skills.map(({ skillId }) => skillId).filter((key) => locked.includes(key) || !isSkillSelectable(activeCharName, key, engineCatalog))}
          />
          <FieldSelect
            label="技能等级"
            array={skillLevels}
            getKey={(item) => String(item.key)}
            getValue={(item) => item.name}
            selectedKeys={[String(skillLevel)]}
            onChange={(evt) => setSkillLevel(evt.target.value)}
          />
          <EquipSelect />
          {compact ? (
            switches
          ) : switches ? (
            <>
              {switches}
              {toggle}
            </>
          ) : (
            <StyledThird>
              <SkillSummary />
              {toggle}
            </StyledThird>
          )}
        </StyledControls>
        {compact && switches && toggle}
      </StyledTraining>
      {compact && !switches && toggle}
      <div id={id} hidden={!notes}>
        {/* 第三行让给了主题开关，技能的几个数写到说明里 */}
        {notes && <SkillNotes withFacts={compact || !!switches} />}
      </div>
      <ScenarioOptions summary={!compact && switches ? <SkillSummary inline /> : undefined} />
    </>
  );
}

const SwapIcon = () => (
  <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
    <path d="M3 7h17l-4-4M21 17H4l4 4" />
  </svg>
);

/** 干员配置。还没选干员时是选干员的列表 */
export default function OperatorConfig() {
  const activeCharName = useDamageCalculatorStore((state) => state.activeCharName);
  const restored = useDamageCalculatorStore((state) => state.restored);
  const [switching, setSwitching] = useState(false);
  const [panel, setPanel] = useState(false);
  const panelId = useId();
  const togglePanel = (
    <StyledLink type="button" aria-expanded={panel} aria-controls={panelId} onClick={() => setPanel(!panel)}>
      面板与加成
      <Chevron open={panel} />
    </StyledLink>
  );
  const compact = useCompact();
  const switchOperator = () => (compact ? document.getElementById("operator-list")?.scrollIntoView() : setSwitching(true));
  if (!activeCharName && !restored) return <Loading />;
  if (!activeCharName && !compact)
    return (
      <section aria-label="选择干员">
        <StyledHeading>
          <h2>选择干员</h2>
        </StyledHeading>
        <OperatorList />
      </section>
    );
  return (
    <section aria-label={activeCharName ? "干员配置" : "选择干员"}>
      {activeCharName && (
        <>
          <StyledHeading>
            <h2>
              干员配置<small>{activeCharName}</small>
            </h2>
            {compact ? (
              togglePanel
            ) : (
              <StyledLink type="button" onClick={switchOperator}>
                <SwapIcon />
                更换干员
              </StyledLink>
            )}
          </StyledHeading>
          <StyledConfig>
            <Training onSwitch={switchOperator} />
            <CharSpecs />
            <PanelStrip open={panel} toggle={!compact && togglePanel} id={panelId} />
          </StyledConfig>
        </>
      )}
      {compact ? (
        <div id="operator-list">
          <OperatorList onPicked={() => window.scrollTo(0, 0)} />
        </div>
      ) : (
        <OperatorDialog open={switching} onClose={() => setSwitching(false)} />
      )}
    </section>
  );
}
