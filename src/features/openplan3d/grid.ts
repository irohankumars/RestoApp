/** OpenPlan3D, MIT. See LICENSE. Adapted from FloorPlanCanvas.svelte. */
export type Camera = { x: number; y: number; scale: number };

export function worldToCanvas(camera: Camera, x: number, y: number) {
  return { x: camera.x + x * camera.scale, y: camera.y + y * camera.scale };
}

export function canvasToWorld(camera: Camera, x: number, y: number) {
  return { x: (x - camera.x) / camera.scale, y: (y - camera.y) / camera.scale };
}

export function gridPaths(width: number, height: number, camera: Camera) {
  const origin = worldToCanvas(camera, 0, 0);
  return [{ metres: .2, minimum: 7, thickness: .5 }, { metres: 1, minimum: 10, thickness: .8 }]
    .flatMap(({ metres, minimum, thickness }) => {
      const step = metres * camera.scale;
      if (step < minimum) return [];
      let path = '';
      for (let x = origin.x % step; x < width; x += step) path += 'M' + x + ' 0V' + height;
      for (let y = origin.y % step; y < height; y += step) path += 'M0 ' + y + 'H' + width;
      return [{ path, thickness }];
    });
}
