import { getPath, imageHost } from "~/utils/tools";

export const AUTOCHESS_TEMPLATE_FILES = [
  "特训敌人_元素.png",
  "特训敌人_特异.png",
  "特训敌人_折射.png",
  "特训敌人_飞行.png",
  "特训敌人_隐匿.png",
  "特训敌人_持续.png",
  "特训敌人_频次.png",
  "特训敌人_致命.png",
  "特训敌人_复苏.png",
] as const;

export function buildTemplateUrls(basePath?: string) {
  return AUTOCHESS_TEMPLATE_FILES.map((name) =>
    basePath
      ? basePath.replace(/\/+$/, "") + "/" + encodeURIComponent(name)
      : imageHost + getPath(name),
  );
}
