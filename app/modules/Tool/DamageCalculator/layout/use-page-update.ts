import { useSyncExternalStore } from "react";

/** 用页面自己的资源清单识别发布版本，不把网络错误或登录页当成更新。 */
export function manifestPath(html: string): string | undefined {
  return /<link rel="modulepreload" href="(\/[^"]+\/manifest-[\w-]+\.js)"/.exec(html)?.[1];
}

const INTERVAL = 5 * 60_000;
const listeners = new Set<() => void>();
let lastCheck = 0;
let updated = false;

function subscribe(listener: () => void) {
  if (updated || !import.meta.env.PROD) return () => {};
  // 路由接管页面后会移除预加载标签，当前版本从已执行的资源清单读。
  const current = (window as Window & { __reactRouterManifest?: { url?: string } }).__reactRouterManifest?.url;
  if (!current) return () => {};
  listeners.add(listener);
  const check = async () => {
    if (updated || document.hidden || Date.now() - lastCheck < INTERVAL) return;
    lastCheck = Date.now();
    try {
      const response = await fetch("/tool", { cache: "no-store", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(10_000) });
      if (!response.ok) return;
      const latest = manifestPath(await response.text());
      if (latest && latest !== current) {
        updated = true;
        listeners.forEach((notify) => notify());
      }
    } catch {
      // 离线时不打断配置，等下次检查。
    }
  };
  void check();
  const timer = window.setInterval(check, INTERVAL);
  document.addEventListener("visibilitychange", check);
  return () => {
    listeners.delete(listener);
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", check);
  };
}

export const usePageUpdate = () =>
  useSyncExternalStore(
    subscribe,
    () => updated,
    () => false,
  );
