import { css } from "styled-components";

/** 键盘焦点的描边。全站把 `:focus-visible` 的描边去掉了（`app/styles/app.css`），能按的组件要自己画。`offset` 是负数时画在里面 */
export const focusRing = (offset = "-2px") => css`
  &:focus-visible {
    outline: 2px solid var(--ak-blue);
    outline-offset: ${offset};
  }
`;
