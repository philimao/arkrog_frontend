import { styled } from "styled-components";
import type { CharInput } from "~/stores/damageCalculator/calcTypes";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { Field, StyledLink, TextInput } from "../layout/parts";
import { MANUAL_LIMITS, manualRangeText, parseCharModifier, type ManualLimit } from "../manual-input";
import { useLiveText } from "../use-live-text";

const StyledModifier = styled.div`
  margin-top: 10px;
  & > header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 14px;
    font-weight: 700;
  }
  & > div {
    margin-top: 2px;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
    gap: 8px 12px;
  }
`;

type Modifier = CharInput["attributeModifier"];

const FIELDS: { key: keyof Modifier; label: string; limit: ManualLimit }[] = [
  { key: "atkOutPercent", label: "局外攻击力 +%", limit: MANUAL_LIMITS.atkPercent },
  { key: "atkInPercent", label: "局内攻击力（血怒）+%", limit: MANUAL_LIMITS.atkPercent },
  { key: "atkFinal", label: "固定攻击力（鼓舞）", limit: MANUAL_LIMITS.atkFinal },
  { key: "atkSpd", label: "攻击速度", limit: MANUAL_LIMITS.attackSpeed },
];
const ZERO: Modifier = { atkOutPercent: 0, atkInPercent: 0, atkFinal: 0, atkSpd: 0 };

function ModifierInput({ label, limit, value, onCommit }: { label: string; limit: ManualLimit; value: number; onCommit: (text: string) => void }) {
  const { text, setText, flush, leave } = useLiveText(value, onCommit);
  return (
    <Field label={label}>
      <TextInput
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        title={manualRangeText(limit)}
        value={text}
        onChange={(evt) => setText(evt.target.value)}
        onBlur={leave}
        onKeyDown={(evt) => evt.key === "Enter" && flush()}
      />
    </Field>
  );
}

/** 手填的加成。框里是 store 里当前干员的值，也就是实际参与计算的值 */
export default function OperatorModifier() {
  const setCharsModifier = useDamageCalculatorStore((state) => state.setCharsModifier);
  const charName = useDamageCalculatorStore((state) => state.activeCharName);
  const modifier = useDamageCalculatorStore((state) => state.charInput?.attributeModifier) ?? ZERO;

  /** 只换这一项，别的照 store 里现在的。超出范围的夹住 */
  const commit = (key: keyof Modifier, text: string) => {
    const now = useDamageCalculatorStore.getState().charInput?.attributeModifier ?? ZERO;
    const texts = Object.fromEntries(FIELDS.map((field) => [field.key, field.key === key ? text : String(now[field.key] ?? 0)]));
    setCharsModifier(charName, parseCharModifier(texts as Record<keyof Modifier, string>));
  };
  return (
    <StyledModifier>
      <header>
        手动加成
        <StyledLink type="button" disabled={!Object.values(modifier).some(Boolean)} onClick={() => setCharsModifier(charName, ZERO)}>
          恢复默认
        </StyledLink>
      </header>
      <div>
        {/* 换了干员，正在输入的字作废 */}
        {FIELDS.map(({ key, label, limit }) => (
          <ModifierInput key={`${charName}-${key}`} label={label} limit={limit} value={modifier[key] ?? 0} onCommit={(text) => commit(key, text)} />
        ))}
      </div>
    </StyledModifier>
  );
}
