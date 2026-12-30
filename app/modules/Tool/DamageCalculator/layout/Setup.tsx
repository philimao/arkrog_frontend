import RelicPage from "../RelicSection/RelicPage";
import { useState } from "react";
import { styled } from "styled-components";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import Environment from "../EnemySection/Environment";
import OperatorConfig from "../OperatorSection/OperatorConfig";
import ResetButton from "../RelicSection/ResetButton";
import { useCompact, usePhone } from "./media";

const Tabs = styled.div`
  display: flex;
  align-items: center;
  background: #ffffff0c;
  color: #bbb;
  font-size: 15px;
  font-weight: bold;
  & > button[aria-pressed] {
    flex: 1;
    height: 44px;
    white-space: nowrap;
  }
  & > button[aria-pressed="true"] {
    color: var(--ak-blue);
    text-decoration: underline 2px;
    text-underline-offset: 12px;
  }
  & > button:last-child {
    border: none;
    border-left: 1px solid var(--mid-gray);
    background: transparent;
    font-size: 13px;
    height: 34px;
  }
`;

export function Setup() {
  const compact = useCompact();
  const phone = usePhone();
  const [tab, setTab] = useState(0);
  const count = useDamageCalculatorStore((s) => s.rogueInput[s.rogueInput.topic].relics.length);
  return (
    <>
      {compact && (
        <Tabs>
          {["干员", "敌人", `藏品 ${count}`].map((name, i) => (
            <button
              type="button"
              key={i}
              aria-pressed={tab === i}
              onClick={() => {
                setTab(i);
                window.scrollTo(0, 0);
              }}
            >
              <span className={phone ? "yyj-mobile-tab" : undefined}>{name}</span>
            </button>
          ))}
          <ResetButton mobile={phone} />
        </Tabs>
      )}
      <div hidden={compact && tab !== 0}>
        <OperatorConfig />
      </div>
      <div hidden={compact && tab !== 1}>
        <Environment />
      </div>
      {compact && (
        <div hidden={tab !== 2}>
          <RelicPage />
        </div>
      )}
    </>
  );
}
