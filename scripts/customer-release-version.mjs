/** Una versión de producto: package.json. El override solo puede confirmar, no cambiar. */
export function resolveCustomerReleaseVersion(packageVersion, requestedVersion) {
  if (typeof packageVersion !== 'string' || !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(packageVersion)) {
    throw new Error('INVALID_PACKAGE_RELEASE_VERSION');
  }
  if (requestedVersion !== undefined && requestedVersion !== packageVersion) {
    throw new Error('PIKI_RELEASE_VERSION_MUST_MATCH_PACKAGE_VERSION');
  }
  return packageVersion;
}
