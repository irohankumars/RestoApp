import type { FloorElement, Layout, LayoutVersion } from '../lib/floor-plan';
import type { Scope } from './scope.repository';

type Status = 'draft' | 'published';
type Header = Omit<LayoutVersion, 'elements'>;
type ElementRow = Omit<FloorElement, 'tableKey'> & { table_key: string | null };

export const floorPlanRepository = {
  version({ db, restaurant }: Scope, section: string, status: Status): LayoutVersion | null {
    const version = db.getFirstSync<Header>(`SELECT id,width,height,modified_at,published_at FROM floor_plan_versions
       WHERE restaurant_id=? AND section_id=? AND status=?`, restaurant, section, status);
    if (!version) return null;
    const elements = db.getAllSync<ElementRow>(`SELECT id,kind,table_key,label,seats,shape,x,y,width,height,rotation
       FROM floor_plan_elements WHERE restaurant_id=? AND version_id=? ORDER BY rowid`, restaurant, version.id);
    return { ...version, elements: elements.map(({ table_key, ...element }) => ({
      ...element, tableKey: table_key,
    })) };
  },

  write({ db, restaurant }: Scope, section: string, id: string, status: Status, layout: Layout, now: string) {
    const created = db.runSync('INSERT OR IGNORE INTO floor_plans(restaurant_id,section_id,created_at) VALUES (?,?,?)', restaurant, section, now).changes;
    if (status === 'published') {
      db.runSync("UPDATE floor_plan_versions SET status='archived' WHERE restaurant_id=? AND section_id=? AND status='published'", restaurant, section);
    } else {
      db.runSync("DELETE FROM floor_plan_versions WHERE restaurant_id=? AND section_id=? AND status='draft'", restaurant, section);
    }
    db.runSync('INSERT INTO floor_plan_versions VALUES (?,?,?,?,?,?,?,?)', id, restaurant, section, status,
      layout.width, layout.height, now, status === 'published' ? now : null);
    for (const e of layout.elements) {
      const linked = e.tableKey && db.getFirstSync('SELECT id FROM dining_tables WHERE id=? AND restaurant_id=?', e.tableKey, restaurant);
      db.runSync(`INSERT INTO floor_plan_elements
        (restaurant_id,version_id,id,kind,table_id,table_key,label,seats,shape,x,y,width,height,rotation)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      restaurant, id, e.id, e.kind, linked ? e.tableKey : null, e.tableKey, e.label, e.seats,
      e.shape, e.x, e.y, e.width, e.height, e.rotation);
    }
    return !!created;
  },

  clearDraft({ db, restaurant }: Scope, section: string) {
    db.runSync("DELETE FROM floor_plan_versions WHERE restaurant_id=? AND section_id=? AND status='draft'", restaurant, section);
  },
};

