import { useState } from "react";

/**
 * 数字输入框里的字。平时显示 store 里的数，只有正在输入、还没提交的字留在组件里。
 *
 * 不要另存一份 store 的数：同一个数会从别处改（层数同步的几件藏品、同一件显示在三个地方），另存的那份就过时了，
 * 点一下再离开还会把旧数写回去。
 */
export function useDraftText(value: number, onCommit: (text: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  return {
    text: draft ?? String(value),
    setText: setDraft,
    /** 失去焦点、按回车时调用。没有改过就什么都不做 */
    commit: () => {
      if (draft === null) return;
      onCommit(draft);
      setDraft(null);
    },
  };
}
