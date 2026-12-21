const RAD = Math.PI / 180;

export interface Projected {
  x: number; // -1..1, right positive
  y: number; // -1..1, up positive
  visible: boolean; // on the near hemisphere
}

/** Orthographic projection of lat/lon (degrees) onto a globe centred at (lat0, lon0). */
export function project(lat: number, lon: number, lat0: number, lon0: number): Projected {
  const phi = lat * RAD, phi0 = lat0 * RAD, dl = (lon - lon0) * RAD;
  const cosc = Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * Math.cos(phi) * Math.cos(dl);
  return {
    x: Math.cos(phi) * Math.sin(dl),
    y: Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * Math.cos(phi) * Math.cos(dl),
    visible: cosc > 0,
  };
}
