import { useEffect, useRef, useState } from "react";

/** 停下来这么久（毫秒）就把填的数交上去 */
export const LIVE_COMMIT_MS = 400;

/** 填完整了的数。空着的、只有一个负号的还没填完，不算 */
export const isCompleteNumber = (text: string): boolean => /^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(text.normalize("NFKC").trim());

/**
 * 边填边生效的数字框：停一小会儿、按回车、离开时把数交上去。
 *
 * - 填到一半的（清空了、只有负号）不交，还按上一次的数算；离开时框里换回上一次的数
 * - 交上去以后框里的字先不动，光标才不会跳；离开时才换成夹过范围的数
 */
export function useLiveText(value: number, onCommit: (text: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** 还没交的字 */
  const waiting = useRef<string | null>(null);
  const latest = useRef(onCommit);
  latest.current = onCommit;

  const flush = () => {
    clearTimeout(timer.current);
    const text = waiting.current;
    waiting.current = null;
    if (text !== null && isCompleteNumber(text)) latest.current(text.normalize("NFKC").trim());
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  return {
    text: draft ?? String(value),
    setText: (text: string) => {
      setDraft(text);
      waiting.current = text;
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, LIVE_COMMIT_MS);
    },
    /** 按回车 */
    flush,
    /** 离开输入框 */
    leave: () => {
      flush();
      setDraft(null);
    },
  };
}
