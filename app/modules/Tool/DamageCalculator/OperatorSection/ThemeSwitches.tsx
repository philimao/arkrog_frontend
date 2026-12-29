import { COMPACT } from "../layout/media";
import { styled } from "styled-components";
import { focusRing } from "~/components/ui/focus-ring";
import { useDamageCalculatorStore } from "~/stores/damageCalculatorStore";
import { cosHost } from "~/utils/tools";
import { Field } from "../layout/parts";

/** 整块点击切换。底图上下各收 2px，点得到的还是整个高度 */
const StyledSwitch = styled.button<{ $url: string }>`
  ${COMPACT} {
    && {
      padding: 0;
    }
    &[aria-label="思维负荷混乱"] {
      background-size: auto calc(100% + 2px);
    }
    && > span {
      padding: 0 5px;
    }
  }
  width: 100%;
  height: 37px;
  padding: 2px 0;
  background: url("${({ $url }) => $url}") no-repeat center right / cover content-box;
  color: white;
  font-weight: 700;
  ${focusRing("0px")}
  & > span {
    height: 100%;
    padding: 0 14px;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    font-size: 14px;
    text-shadow: 0 0 4px black;
  }
`;
const StyledBothSides = styled.span`
  && {
    justify-content: space-between;
  }
  & > small {
    font-size: 10px;
    opacity: 0.5;
  }
`;

const YesNo = ({ label, on, image, onChange }: { label: string; on: boolean; image: string; onChange: (on: boolean) => void }) => (
  <Field label={label}>
    <StyledSwitch type="button" role="switch" aria-checked={on} aria-label={label} $url={`${cosHost}/images%2Frogue_5%2F${image}_${on}.png`} onClick={() => onChange(!on)}>
      <span>{on ? "是" : "否"}</span>
    </StyledSwitch>
  </Field>
);

/** 主题专属的干员开关：萨卡兹的思维负荷，界园的伺烛客、在化境地块上。别的主题没有，返回 null */
export function useThemeSwitches() {
  const topic = useDamageCalculatorStore((state) => state.rogueInput.topic);
  const thoughtLoad = useDamageCalculatorStore((state) => state.rogueInput.rogue_4.thoughtLoad);
  const setThoughtLoad = useDamageCalculatorStore((state) => state.setRogueThoughtLoad);
  const candleHolder = useDamageCalculatorStore((state) => state.charInput?.candleHolder);
  const dygmnyTile = useDamageCalculatorStore((state) => state.charInput?.dygmnyTile);
  const setCandleHolder = useDamageCalculatorStore((state) => state.setCandleHolder);
  const setDygmnyTile = useDamageCalculatorStore((state) => state.setDygmnyTile);

  if (topic === "rogue_4") {
    const clear = thoughtLoad === "NORMAL";
    const side = (text: string, on: boolean) => (on ? <span>{text}</span> : <small>{text}</small>);
    return (
      <Field label="思维负荷">
        <StyledSwitch
          type="button"
          role="switch"
          aria-checked={!clear}
          aria-label="思维负荷混乱"
          title="混乱：所有单位部署费用 +3，攻击力 -20%，技力自然回复速度 -20%"
          $url={`${cosHost}/images%2Frogue_4%2Fthought_load_${thoughtLoad}.png`}
          onClick={() => setThoughtLoad(clear ? "CONFUSION" : "NORMAL")}
        >
          <StyledBothSides>
            {side("清晰", clear)}
            {side("混乱", !clear)}
          </StyledBothSides>
        </StyledSwitch>
      </Field>
    );
  }
  if (topic === "rogue_5")
    return (
      <>
        <YesNo label="伺烛客" on={!!candleHolder} image="candle_holder" onChange={setCandleHolder} />
        <YesNo label="在化境地块上" on={!!dygmnyTile} image="dygmny_tile" onChange={setDygmnyTile} />
      </>
    );
  return null;
}
