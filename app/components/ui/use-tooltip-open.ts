import { useEffect, useRef, useState } from "react";

/** 说明只随手势收起，不拦截外面的按钮、输入框或另一个说明。 */
export function useTooltipOpen() {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const dismiss = ({ target }: PointerEvent) => {
      if (target instanceof Element && !trigger.current?.contains(target) && !target.closest('[role="tooltip"]')) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", dismiss, true);
    return () => document.removeEventListener("pointerdown", dismiss, true);
  }, [open]);
  return { trigger, open, setOpen };
}
