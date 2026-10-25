export type ReleaseIdentity = {
  surface: string;
  version: string;
  buildId: string;
};

export type ReleasePolicy = {
  surface?: unknown;
  version?: unknown;
  minimumVersion?: unknown;
  buildId?: unknown;
  forceUpdate?: unknown;
  updateRequired?: unknown;
  playUpdateAvailable?: unknown;
  playVersion?: unknown;
};

export type ValidReleasePolicy = {
  surface: string;
  version?: unknown;
  minimumVersion: string;
  buildId: string;
  forceUpdate: boolean;
  updateRequired?: unknown;
  playUpdateAvailable?: boolean;
  playVersion?: string;
};

export type PwaUpdateSafety = {
  online: boolean;
  visible: boolean;
  hasSensitiveActivity: boolean;
};

function versionParts(value: string): number[] | null {
  const match = value.match(/^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/);
  return match ? match.slice(1, 4).map(Number) : null;
}

export function isNewer(candidate: string, current: string): boolean {
  const left = versionParts(candidate);
  const right = versionParts(current);
  if (!left || !right) return false;
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] > right[index];
  }
  return false;
}

export function isValidReleasePolicy(value: ReleasePolicy, surface: string): value is ValidReleasePolicy {
  return value.surface === surface
    && typeof value.minimumVersion === "string"
    && versionParts(value.minimumVersion) !== null
    && typeof value.buildId === "string"
    && typeof value.forceUpdate === "boolean"
    && (value.playUpdateAvailable === undefined || typeof value.playUpdateAvailable === "boolean")
    && (value.playVersion === undefined || (typeof value.playVersion === "string" && versionParts(value.playVersion) !== null));
}

/** A Customer web build never opens Google Play by itself. */
export function hasPlayStoreUpdate(policy: ValidReleasePolicy): boolean {
  return policy.playUpdateAvailable === true;
}

/**
 * A changed build is mandatory only when the server explicitly enables the
 * force-update gate. This lets an installed Customer recover from a stale
 * service-worker shell while avoiding a loop on compatible builds.
 */
export function requiresMandatoryPwaUpdate(policy: ValidReleasePolicy, current: ReleaseIdentity): boolean {
  return policy.forceUpdate && (
    policy.updateRequired === true
    || isNewer(policy.minimumVersion, current.version)
    || policy.buildId !== current.buildId
  );
}

/** A changed deployed build must be visible to users even when it is compatible. */
export function hasNewerWebBuild(policy: ValidReleasePolicy, current: ReleaseIdentity): boolean {
  const announcedVersion = typeof policy.version === "string" && versionParts(policy.version) ? policy.version : policy.minimumVersion;
  return isNewer(announcedVersion, current.version) || policy.buildId !== current.buildId;
}

export function canApplyPwaUpdate(safety: PwaUpdateSafety): boolean {
  return safety.online && safety.visible && !safety.hasSensitiveActivity;
}

export function shouldReloadAfterWorkerActivation(input: {
  controllerChanged: boolean;
  safety: PwaUpdateSafety;
  alreadyReloadedForBuild: boolean;
}): boolean {
  return input.controllerChanged
    && canApplyPwaUpdate(input.safety)
    && !input.alreadyReloadedForBuild;
}
