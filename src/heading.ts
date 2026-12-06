// The phone's compass heading, for pointing the sea-view camera where the player faces.

/**
 * Degrees clockwise from north that the phone faces, from W3C device orientation angles (degrees).
 * Uses the phone's top edge (immune to sideways roll), plus its back weighted by how upright it is, so it still
 * works held upright, where the top edge points at the sky.
 */
export function compassHeading(alpha: number, beta: number, gamma: number) {
  const r = Math.PI / 180;
  const [cX, sX, cY, sY, cZ, sZ] = [Math.cos(beta * r), Math.sin(beta * r), Math.cos(gamma * r), Math.sin(gamma * r), Math.cos(alpha * r), Math.sin(alpha * r)];
  const east = -cX * sZ - sX * (cY * sZ * sX + cZ * sY);
  const north = cX * cZ - sX * (sZ * sY - cZ * cY * sX);
  return ((Math.atan2(east, north) / r) % 360 + 360) % 360;
}

/** Calls back with the compass heading whenever the phone reports an absolute (north-referenced) orientation. */
export function watchHeading(cb: (deg: number) => void) {
  // shortcut: Android/Chromium only (deviceorientationabsolute); iOS needs DeviceOrientationEvent.requestPermission and webkitCompassHeading, add with the iOS build.
  addEventListener('deviceorientationabsolute', (e) => {
    const { alpha, beta, gamma } = e as DeviceOrientationEvent;
    if (alpha !== null && beta !== null && gamma !== null) cb(compassHeading(alpha, beta, gamma));
  });
}
