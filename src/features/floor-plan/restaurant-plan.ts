import type { Layout } from '../../lib/floor-plan';

export function legacyPublishedPlan(
  sections: Parameters<typeof composeRestaurantPlan>[0],
  layouts: Parameters<typeof composeRestaurantPlan>[1],
  hasRestaurantPublication: boolean,
) {
  if (hasRestaurantPublication || !sections.some((section) => layouts[section.id])) return null;
  return composeRestaurantPlan(sections, layouts);
}

export function composeRestaurantPlan(sections: { id: string; name: string }[], layouts: Record<string, Layout | null>) {
  const gap = 48;
  const columns = Math.max(1, Math.ceil(Math.sqrt(sections.length)));
  const rows = Array.from({ length: Math.ceil(sections.length / columns) }, (_, index) => sections.slice(index * columns, (index + 1) * columns));
  const width = Math.max(480, ...rows.map((row) => row.reduce((sum, section) => sum + (layouts[section.id]?.width ?? 480) + gap, gap)));
  const height = Math.max(400, rows.reduce((sum, row) => sum + Math.max(...row.map((section) => layouts[section.id]?.height ?? 400)) + gap, gap));
  const containers: { id: string; title: string; x: number; y: number; width: number; height: number }[] = [];
  const elements: Layout['elements'] = [];
  let y = gap;
  for (const row of rows) {
    let x = gap;
    for (const section of row) {
      const layout = layouts[section.id];
      const sectionWidth = layout?.width ?? 480;
      const sectionHeight = layout?.height ?? 400;
      containers.push({ id: section.id, title: section.name, x, y, width: sectionWidth, height: sectionHeight });
      for (const item of layout?.elements ?? []) {
        elements.push({ ...item, id: section.id + ':' + item.id, x: (x + item.x * sectionWidth) / width, y: (y + item.y * sectionHeight) / height });
      }
      x += sectionWidth + gap;
    }
    y += Math.max(...row.map((section) => layouts[section.id]?.height ?? 400)) + gap;
  }
  return { layout: { width, height, elements }, containers };
}
