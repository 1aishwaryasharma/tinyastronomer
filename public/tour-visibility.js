// Opaque globes and their pick targets leave together at the midpoint of
// the orbit fade. Cinema renders just a unit globe, without orbiting moons.
export function createIsolation({ worlds, sun, comet, belts, sim, projectLabel }) {
  return function isolate(world, amount, cinema = false) {
    const close = amount >= 0.5;
    const surroundings = !world || !close;
    const orbits = surroundings && sim.showOrbits;
    const labels = !close && sim.showLabels;
    const opacity = 1 - 0.76 * amount;
    sun.visible = surroundings;
    comet.nucleus.visible = comet.tail.visible = surroundings;
    comet.orbitLine.visible = orbits;
    comet.orbitLine.material.opacity = 0.16 * opacity;
    for (const belt of belts) belt.visible = surroundings && sim.showBelts;
    projectLabel('sun', sun, labels);
    projectLabel('comet', comet.nucleus, labels);
    for (const w of worlds) {
      const featured = !surroundings && w === world;
      w.holder.visible = surroundings || featured;
      w.moonGroup.visible = w.holder.visible && !cinema;
      w.ring.visible = orbits;
      w.ring.material.opacity = (w.dwarf ? 0.07 : 0.10) * opacity;
      projectLabel(w.key, w.holder, labels || (featured && sim.showLabels && !cinema), w, featured);
    }
  };
}

export function pickVisible(raycaster, meshes) {
  const hit = raycaster.intersectObjects(meshes, false).find(hit => hit.object.parent.visible);
  return hit?.object.userData.key ?? null;
}
