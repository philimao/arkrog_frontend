import { COMPACT, useCompact } from "../layout/media";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/react";
import { useState } from "react";
import { styled } from "styled-components";
import { focusRing } from "~/components/ui/focus-ring";
import { isEquipUnlocked, isNoEquip } from "~/stores/damageCalculator/calcUtils/charUtils";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { Chevron, Field } from "../layout/parts";

const StyledTrigger = styled.button`
  ${COMPACT} {
    && {
      padding: 0 3px;
      gap: 1px;
    }
  }
  width: 100%;
  height: 37px;
  padding: 0 10px 0 11px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background: var(--black-gray);
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  ${focusRing()}
`;

const StyledOptions = styled.div`
  width: 248px;
  max-width: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
  color: white;
`;
const StyledOption = styled.button<{ $on: boolean }>`
  height: 34px;
  background: ${({ $on }) => ($on ? "var(--ak-blue)" : "var(--black-gray)")};
  color: ${({ $on }) => ($on ? "black" : "var(--light-gray)")};
  font-size: 13px;
  font-weight: 700;
  &:hover:not(:disabled) {
    ${({ $on }) => !$on && "color: var(--ak-blue);"}
  }
  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  ${focusRing()}
`;
const StyledGroup = styled.div`
  & > div:first-child {
    margin-bottom: 6px;
    display: flex;
    align-items: baseline;
    gap: 6px;
    font-size: 13px;
    line-height: 19px;
    & > b {
      font-family: var(--yyj-latin), sans-serif;
      font-weight: 500;
      font-size: 15px;
      color: var(--light-mid-gray);
    }
    & > small {
      margin-left: auto;
      font-size: 11px;
      color: var(--light-mid-gray);
    }
  }
  & > div:last-child {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 2px;
  }
`;

/** 模组和等级合在一个下拉里：先是「未装配」，下面一个模组一组，点哪一级就换成哪一级 */
export default function EquipSelect() {
  const compact = useCompact();
  const charInput = useDamageCalculatorStore((state) => state.charInput);
  const setUniEquipId = useDamageCalculatorStore((state) => state.setUniEquipId);
  const setUniEquipLevel = useDamageCalculatorStore((state) => state.setUniEquipLevel);
  const [open, setOpen] = useState(false);
  const { equips, uniEquipId, uniEquipLevel, phaseLevel, level } = charInput;
  const none = equips.find((equip) => isNoEquip(equip.uniEquipId));
  const real = equips.filter((equip) => !isNoEquip(equip.uniEquipId));
  const current = real.find((equip) => equip.uniEquipId === uniEquipId);

  const pick = (id: string, equipLevel?: number) => {
    setUniEquipId(id);
    if (equipLevel !== undefined) setUniEquipLevel(String(equipLevel));
    setOpen(false);
  };
  return (
    <Field label="模组">
      <Popover isOpen={open} onOpenChange={setOpen} placement="bottom-end" radius="none" offset={4} classNames={{ content: "rounded-none bg-dark-gray p-2.5" }}>
        <PopoverTrigger>
          <StyledTrigger
            type="button"
            aria-label="模组"
            className={compact ? "yyj-module-value yyj-module-mobile" : "yyj-module-value"}
            disabled={real.length === 0}
          >
            {current ? `${current.typeName2} · Lv.${uniEquipLevel + 1}` : "未装配"}
            <Chevron open={open} />
          </StyledTrigger>
        </PopoverTrigger>
        <PopoverContent>
          <StyledOptions role="group" aria-label="模组">
            {none && (
              <StyledOption type="button" $on={!current} aria-pressed={!current} onClick={() => pick(none.uniEquipId)}>
                未装配
              </StyledOption>
            )}
            {real.map((equip) => {
              const locked = !isEquipUnlocked(equip, { phaseLevel, level });
              return (
                <StyledGroup key={equip.uniEquipId} role="group" aria-label={`${equip.typeName2} ${equip.uniEquipName}`}>
                  <div>
                    <b>{equip.typeName2}</b>
                    {equip.uniEquipName}
                    {locked && <small>当前练度没有解锁</small>}
                  </div>
                  <div>
                    {[0, 1, 2].map((equipLevel) => {
                      const on = equip === current && equipLevel === uniEquipLevel;
                      return (
                        <StyledOption key={equipLevel} type="button" $on={on} aria-pressed={on} disabled={locked} onClick={() => pick(equip.uniEquipId, equipLevel)}>
                          Lv.{equipLevel + 1}
                        </StyledOption>
                      );
                    })}
                  </div>
                </StyledGroup>
              );
            })}
          </StyledOptions>
        </PopoverContent>
      </Popover>
    </Field>
  );
}
