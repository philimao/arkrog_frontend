import React from "react";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { Input, type InputProps } from "@heroui/react";
import { styled } from "styled-components";
import type { CharInput } from "~/stores/damageCalculator/calcTypes";
import { MANUAL_LIMITS, manualRangeText, parseCharModifier, type ManualLimit } from "../manual-input";

function MyInput({
  value,
  setValue,
  label,
  onBlur,
  ...props
}: {
  value: string;
  setValue: (value: string) => void;
  label: string | React.ReactNode;
  onBlur: () => void;
} & InputProps) {
  return (
    <Input
      value={value}
      onChange={(evt) => setValue(evt.target.value)}
      label={label}
      radius="none"
      classNames={{
        base: "data-[focus-visible=true]:!outline-none",
        inputWrapper: "bg-black-gray h-14 w-[12rem] max-md:w-full group-data-[focus-visible=true]:!ring-0",
        label: "text-light-gray text-[0.8rem] w-full",
        input: "font-bold",
      }}
      onKeyDown={(evt) => {
        if (evt.key === "Enter") {
          onBlur();
        }
      }}
      onBlur={onBlur}
      {...props}
    />
  );
}

const StyledOperatorModifier = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 1rem;
  gap: 0.5rem;
  background: rgba(24, 24, 24, 0.7);
`;

type Modifier = CharInput["attributeModifier"];

const FIELDS: { key: keyof Modifier; label: string; limit: ManualLimit; unit?: string }[] = [
  { key: "atkOutPercent", label: "攻击力变化百分比（局外藏品）", limit: MANUAL_LIMITS.atkPercent, unit: "%" },
  { key: "atkInPercent", label: "攻击力变化百分比（局内血怒）", limit: MANUAL_LIMITS.atkPercent, unit: "%" },
  { key: "atkFinal", label: "攻击力变化最终值（局内鼓舞）", limit: MANUAL_LIMITS.atkFinal },
  { key: "atkSpd", label: "攻击速度变化值", limit: MANUAL_LIMITS.attackSpeed },
];

/** 四个框显示的是 store 里当前干员的值，也就是实际参与计算的值。只有正在输入、还没提交的字留在组件里 */
export default function OperatorModifier() {
  const setCharsModifier = useDamageCalculatorStore((state) => state.setCharsModifier);
  const activeCharName = useDamageCalculatorStore((state) => state.activeCharName);
  const modifier = useDamageCalculatorStore((state) => state.charInput?.attributeModifier);
  /** 记着是给谁填的：换了干员就作废 */
  const [draft, setDraft] = React.useState<{ charName: string; text: Partial<Record<keyof Modifier, string>> }>({
    charName: "",
    text: {},
  });
  const typed = draft.charName === activeCharName ? draft.text : {};
  const textOf = (key: keyof Modifier) => typed[key] ?? String(modifier?.[key] ?? 0);

  const handleBlur = () => {
    if (Object.keys(typed).length === 0) return;
    // 超出范围的会夹住。草稿清掉之后框里显示的就是夹过的数，让人看见实际按多少算
    setCharsModifier(
      activeCharName,
      parseCharModifier({
        atkOutPercent: textOf("atkOutPercent"),
        atkInPercent: textOf("atkInPercent"),
        atkFinal: textOf("atkFinal"),
        atkSpd: textOf("atkSpd"),
      }),
    );
    setDraft({ charName: "", text: {} });
  };

  return (
    <StyledOperatorModifier>
      {FIELDS.map(({ key, label, limit, unit }) => (
        <MyInput
          key={key}
          value={textOf(key)}
          setValue={(value) => setDraft({ charName: activeCharName, text: { ...typed, [key]: value } })}
          label={label}
          title={manualRangeText(limit)}
          onBlur={handleBlur}
          endContent={unit && <span>{unit}</span>}
        />
      ))}
    </StyledOperatorModifier>
  );
}
