/** Default JSON fetch map for SPA page tests. Override per case. */

import { appResourceCache } from "../../src/shared/cache/index.ts";
import {
  invalidateMetrics,
  invalidateStatus,
} from "../../src/shared/dashboardCache.ts";
import { toast } from "../../src/shared/chrome/toast/index.ts";
import {
  installJsonFetch,
  type FetchCall,
} from "./jsonFetch.ts";
import { defaultSpaResponse, spaPath } from "./spaFetchDefaults.ts";
import {
  demoInbox,
  demoRbac,
  demoSettingsPayload,
} from "./spaPayloads.ts";

export { spaPath };

export type SpaFetchOverride = (
  url: string,
  init?: RequestInit,
) => Response | Promise<Response> | null;

export function resetSpaTestState(): void {
  invalidateStatus();
  invalidateMetrics();
  appResourceCache.clear();
  toast.clear();
  sessionStorage.clear();
  localStorage.clear();
}

/** Install a default dashboard API map; ``override`` may return null to fall through. */
export function installSpaFetch(override?: SpaFetchOverride): {
  calls: FetchCall[];
  restore: () => void;
} {
  resetSpaTestState();
  const store = {
    inbox: demoInbox(),
    settings: demoSettingsPayload(),
    rbac: demoRbac(),
  };
  return installJsonFetch((url, init) => {
    const custom = override?.(url, init);
    if (custom) return custom;
    return defaultSpaResponse(url, init, store);
  });
}
