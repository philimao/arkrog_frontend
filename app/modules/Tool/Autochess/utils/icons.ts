import { getPath, imageHost } from "~/utils/tools";

export function bondIcon(name: string) {
  return imageHost + getPath(`卫戍协议_盟约_${name}.png`);
}

export function transferIcon(name: string) {
  const icon = name === "奥术法阵" ? "口袋法阵" : name;
  return imageHost + getPath(`卫戍协议_道具_${icon}.png`);
}
