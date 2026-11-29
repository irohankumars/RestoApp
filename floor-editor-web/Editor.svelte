<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { get } from 'svelte/store';
  import FloorPlanCanvas from '$lib/components/editor/FloorPlanCanvas.svelte';
  import AlignmentToolbar from '$lib/components/editor/AlignmentToolbar.svelte';
  import PropertiesPanel from '$lib/components/sidebar/PropertiesPanel.svelte';
  import { createDefaultProject, currentProject, loadProject, activeFloor, selectedElementId, selectedRoomId,
    selectedTool, panMode, placingDoorType, placingWindowType, placingFurnitureId, placingColumn,
    undo, redo, updateRoom, detectedRoomsStore, type Tool } from '$lib/stores/project';
  import { furnitureCatalog, type FurnitureDef } from '$lib/utils/furnitureCatalog';
  import { drawFurnitureIcon } from '$lib/utils/furnitureIcons';
  import type { Door, Project } from '$lib/models/types';

  type Table = { id: string; name: string; sectionId: string; seats: number; status?: string; info?: string; dimmed?: boolean };
  type Section = { id: string; name: string };
  type Links = Record<string, string>;
  type TableDefinition = Pick<Table, 'id' | 'name' | 'seats' | 'sectionId'>;
  type Document = { project: Project; tables: Links; sections: Links; newTables: Record<string, TableDefinition> };
  const send = (message: object) => window.ReactNativeWebView?.postMessage(JSON.stringify(message));
  let mode = $state<'edit' | 'preview' | 'published'>('edit');
  let confirmPublish = $state(false);
  let ready = $state(false), drawer = $state(false), properties = $state(false), initialized = false;
  let objectCategory = $state('Dining');
  let category = $state<'BUILD' | 'ROOMS' | 'OBJECTS' | 'SETTINGS'>('BUILD');
  let sections = $state<Section[]>([]), tables = $state<Table[]>([]);
  let newTables = $state<Record<string, TableDefinition>>({});
  let tableLinks = $state<Links>({}), roomLinks = $state<Links>({});
  let saveState = $state('');
  let canvasApi: { focusFurniture: (id: string) => void; focusArea: (id: string) => void; fitPlan: () => void; toggleGrid: () => void; fitSelection: () => void; toggleSnapStep: () => void; toggleFurniture: () => void; toggleLayers: () => void; toggleRulers: () => void; toggleMinimap: () => void } | undefined = $state();
  let labels = $derived(Object.fromEntries(tables.map(table => [table.id, table.name + (table.status ? ' · ' + table.status : '') + (table.info ? ' · ' + table.info : '')])));
  const isTable = (id: string | undefined) => !!id && (id === 'dining_table' || id.startsWith('dining_table_'));
  let seating = $derived(Object.fromEntries([
    ...Object.entries(tableLinks).map(([object, id]) => [object, tables.find(table => table.id === id)?.seats ?? 4]),
    ...Object.entries(newTables).map(([object, table]) => [object, table.seats]),
  ]));
  let dimmed = $derived(new Set(tables.filter(table => table.dimmed).map(table => table.id)));
  let selectedFurniture = $derived($activeFloor?.furniture.find(item => item.id === $selectedElementId));
  const allowed = [
    'dining_table', 'dining_chair', 'sofa', 'loveseat', 'chair', 'bench_outdoor',
    'counter', 'sink_k', 'fridge', 'stove', 'bookshelf', 'toilet', 'sink_b', 'potted_plant',
  ];
  const catalog = furnitureCatalog.filter(item => allowed.includes(item.id) || /^(dining_table_|resto_)/.test(item.id));
  const groups = ['Dining', 'Seating', 'Counters', 'Kitchen', 'Restroom', 'Other'];
  const groupFor = (item: FurnitureDef) => item.id === 'dining_chair' || allowed.slice(2, 6).includes(item.id) ? 'Seating' : item.category === 'Bathroom' ? 'Restroom' : groups.includes(item.category) ? item.category : 'Other';
  const visibleFurniture = $derived(catalog.filter(item => groupFor(item) === objectCategory));

  function document(): Document | undefined {
    const project = get(currentProject);
    const floor = get(activeFloor);
    if (!project || !floor) return;
    const objectIds = new Set(floor.furniture.map(item => item.id));
    const roomIds = new Set([...floor.rooms.map(item => item.id), ...(floor.textAnnotations ?? []).map(item => item.id)]);
    return { project, tables: Object.fromEntries(Object.entries(tableLinks).filter(([id]) => objectIds.has(id))),
      sections: Object.fromEntries(Object.entries(roomLinks).filter(([id]) => roomIds.has(id))),
      newTables: Object.fromEntries(Object.entries(newTables).filter(([id]) => objectIds.has(id))) };
  }

  function changed() {
    if (!initialized || mode !== 'edit') return;
    const doc = document();
    if (doc) { saveState = 'Saving…'; send({ type: 'change', document: doc }); }
  }

  onMount(() => {
    window.restoFloorReceive = (message: string) => {
      const data = JSON.parse(message);
      if (data.type === 'init') {
        mode = data.mode;
        tables = data.tables;
        sections = data.sections;
        window.document.documentElement.dataset.dark = String(data.dark);
        tableLinks = data.document?.tables ?? {};
        roomLinks = data.document?.sections ?? {};
        newTables = data.document?.newTables ?? {};
        loadProject(data.document?.project ?? createDefaultProject('Floor Plan'));
        initialized = true;
        ready = true;
        if (data.document) void tick().then(() => requestAnimationFrame(() => canvasApi?.fitPlan()));
      } else if (data.type === 'live') {
        tables = data.tables;
        window.document.documentElement.dataset.dark = String(data.dark);
      } else if (data.type === 'save-status') {
        saveState = data.text;
      } else if (data.type === 'focus-table') {
        const link = Object.entries(tableLinks).find(([, id]) => id === data.id);
        if (link) canvasApi?.focusFurniture(link[0]);
      }
    };
    const unsubscribe = currentProject.subscribe(changed);
    send({ type: 'ready' });
    return () => { unsubscribe(); delete window.restoFloorReceive; };
  });

  function choose(tool: Tool, pan = false) {
    panMode.set(pan);
    placingFurnitureId.set(null);
    placingColumn.set(false);
    selectedTool.set(tool);
    drawer = false;
  }
  function door(type: Door['type']) { choose('door'); placingDoorType.set(type); }
  function place(id: string) { choose('furniture'); placingFurnitureId.set(id); }
  function thumbnail(node: HTMLCanvasElement, object: FurnitureDef) {
    const ctx = node.getContext('2d');
    if (ctx) { ctx.translate(30,25); drawFurnitureIcon(ctx, object.id, 44, 32, object.color, '#666666'); }
  }
  function link(kind: 'tables' | 'sections', id: string, value: string) {
    if (kind === 'sections' && value && get(detectedRoomsStore).some(room => room.id === id)) {
      const room = get(detectedRoomsStore).find(entry => entry.id === id);
      if (room) updateRoom(id, { name: room.name });
    }
    if (kind === 'tables' && value) delete newTables[id];
    const target = kind === 'tables' ? tableLinks : roomLinks;
    if (value) target[id] = value;
    else delete target[id];
    changed();
  }
  function configureTable(id: string) {
    delete tableLinks[id];
    const names = new Set([...tables, ...Object.values(newTables)].map(table => table.name.toLowerCase()));
    let number = 1;
    while (names.has('table ' + number)) number++;
    newTables[id] = { id: 'table-' + crypto.randomUUID(), name: 'Table ' + number, sectionId: sections[0]?.id ?? '',
      seats: catalog.find(entry => entry.id === selectedFurniture?.catalogId)?.seats ?? 4 };
    changed();
  }
  function updateTable(id: string, patch: Partial<TableDefinition>) {
    const table = newTables[id];
    if (!table) return;
    Object.assign(table, patch);
    changed();
  }
  function preview() {
    confirmPublish = false;
    if (mode === 'edit') { choose('select', true); mode = 'preview'; }
    else { mode = 'edit'; choose('select'); }
  }
  function publish() {
    const doc = document();
    if (doc) send({ type: 'publish', document: doc });
  }

  declare global {
    interface Window {
      ReactNativeWebView?: { postMessage(message: string): void };
      restoFloorReceive?: (message: string) => void;
    }
  }
</script>

{#if ready}
  <div class="workspace" class:published={mode === 'published'}>
    <div class="bar" class:published-controls={mode === 'published'}>
      {#if mode === 'published'}
        {#if Object.keys(roomLinks).length}
          <select aria-label="Jump to section" onchange={(event) => {
            const entry = Object.entries(roomLinks).find(([, id]) => id === event.currentTarget.value);
            if (entry) canvasApi?.focusArea(entry[0]);
          }}>
            <option value="">Sections</option>
            {#each sections.filter(section => Object.values(roomLinks).includes(section.id)) as section}
              <option value={section.id}>{section.name}</option>
            {/each}
          </select>
        {/if}
      {:else}
        <button onclick={() => send({ type: 'leave', document: document() })} aria-label="Back">←</button>
        <strong class="grow">Floor Plan</strong>

        {#if mode === 'edit'}
          <button aria-label="Undo" onclick={undo}>↶</button>
          <button aria-label="Redo" onclick={redo}>↷</button>

        {/if}
      {/if}
    </div>
    <div class="canvas">
      <FloorPlanCanvas bind:this={canvasApi} readOnly={mode !== 'edit'} preview={mode === 'preview'} {tableLinks} {labels} {dimmed} {seating}
        onTableTap={(id) => mode === 'published' && send({ type: 'table', id })} />
      {#if drawer && mode === 'edit'}
        <aside class="drawer" aria-label="Floor Plan tools">
          <div class="tools">
            {#each ['BUILD', 'ROOMS', 'OBJECTS', 'SETTINGS'] as item}
              <button aria-pressed={item === category} onclick={() => category = item as typeof category}>{item}</button>
            {/each}
            <button aria-label="Close tools" onclick={() => drawer = false}>×</button>
          </div>
          {#if category === 'BUILD'}
            <div class="tiles">
              <button onclick={() => choose('select')}>Select</button>
              <button onclick={() => choose('select', true)}>Pan</button>
              <button onclick={() => choose('wall')}>Wall / partition</button>
              <button onclick={() => choose('rectangle')}>Rectangle</button>
              <button onclick={() => door('single')}>Single door</button>
              <button onclick={() => door('double')}>Double door</button>
              <button onclick={() => door('sliding')}>Sliding door</button>
              <button onclick={() => door('opening')}>Opening</button>
              <button onclick={() => { choose('window'); placingWindowType.set('standard'); }}>Window</button>
              <button onclick={() => choose('measure')}>Measure</button>
              <button onclick={() => { choose('select'); placingColumn.set(true); }}>Column</button>
            </div>
          {:else if category === 'ROOMS'}
            <p>Connect walls to form a room. Select its label to name it or link an existing section.</p>
            <button onclick={() => choose('wall')}>Draw room walls</button>
            <button onclick={() => choose('text')}>Label open dining area</button>
          {:else if category === 'SETTINGS'}
            <div class="tools">
              <button onclick={() => { canvasApi?.fitPlan(); drawer = false; }}>Fit canvas</button>
              <button onclick={() => { canvasApi?.fitSelection(); drawer = false; }}>Fit selection</button>
              <button onclick={() => canvasApi?.toggleGrid()}>Toggle grid</button>
              <button onclick={() => canvasApi?.toggleSnapStep()}>Change snap step</button>
              <button onclick={() => canvasApi?.toggleFurniture()}>Toggle furniture</button>
              <button onclick={() => { canvasApi?.toggleLayers(); drawer = false; }}>Layers</button>
              <button onclick={() => canvasApi?.toggleRulers()}>Toggle rulers</button>
              <button onclick={() => canvasApi?.toggleMinimap()}>Toggle minimap</button>
            </div>
          {:else}
            <select aria-label="Furniture category" bind:value={objectCategory}>
              {#each groups as group}<option value={group}>{group}</option>{/each}
            </select>
            <div class="tiles">
              {#each visibleFurniture as object (object.id)}
                <button class="tile" draggable="true" ondragstart={(event) => { event.dataTransfer?.setData('application/o3d-type', 'furniture'); event.dataTransfer?.setData('application/o3d-id', object.id); }} onclick={() => place(object.id)}>
                  <canvas width="60" height="50" use:thumbnail={object}></canvas>
                  {object.name}
                </button>
              {/each}
            </div>
          {/if}
        </aside>
      {/if}
    </div>
    {#if mode === 'edit' && ($selectedElementId || $selectedRoomId)}
      <div class="properties">
        <AlignmentToolbar />
        <button onclick={() => properties = !properties}>{properties ? 'Hide properties' : 'Properties'}</button>
        {#if selectedFurniture && isTable(selectedFurniture.catalogId)}
          <select aria-label="Operational table" value={tableLinks[selectedFurniture.id] ?? ''}
            onchange={(event) => selectedFurniture && link('tables', selectedFurniture.id, event.currentTarget.value)}>
            <option value="">Decorative table</option>
            {#each tables as table (table.id)}
              <option value={table.id} disabled={Object.entries(tableLinks).some(([id, value]) => id !== selectedFurniture?.id && value === table.id)}>
                {table.name} · {table.seats} seats
              </option>
            {/each}
          </select>
          {@const objectId = selectedFurniture.id}
          {@const pending = newTables[objectId]}
          {#if pending}
            <input aria-label="Table name or number" value={pending.name} maxlength="100"
              onchange={(event) => { if (event.currentTarget.value.trim()) updateTable(objectId, { name: event.currentTarget.value.trim() }); }} />
            <input aria-label="Seating capacity" type="number" min="1" max="100" value={pending.seats}
              onchange={(event) => { const seats = event.currentTarget.valueAsNumber; if (Number.isInteger(seats) && seats >= 1 && seats <= 100) updateTable(objectId, { seats }); }} />
            <select aria-label="Table section" value={pending.sectionId} onchange={(event) => updateTable(objectId, { sectionId: event.currentTarget.value })}>
              {#each sections as section (section.id)}<option value={section.id}>{section.name}</option>{/each}
            </select>
            <button onclick={() => { delete newTables[objectId]; changed(); }}>Make decorative</button>
          {:else if sections.length && !tableLinks[objectId]}
            <button onclick={() => configureTable(objectId)}>Create operational table</button>
          {/if}
        {/if}
        {#if $selectedRoomId || $activeFloor?.textAnnotations?.some(item => item.id === $selectedElementId)}
          {@const id = $selectedRoomId ?? $selectedElementId ?? ''}
          <select aria-label="Restaurant section" value={roomLinks[id] ?? ''} onchange={(event) => link('sections', id, event.currentTarget.value)}>
            <option value="">No section association</option>
            {#each sections as section (section.id)}<option value={section.id}>{section.name}</option>{/each}
          </select>
        {/if}
        {#if properties}<PropertiesPanel />{/if}
      </div>
    {/if}
    {#if mode !== 'published'}
      <div class="editor-actions">
        {#if saveState}<small class="save-status" aria-live="polite">{saveState}</small>{/if}
        {#if mode === 'edit'}
          <button aria-label="Tools" aria-expanded={drawer} onclick={() => { confirmPublish = false; drawer = !drawer; }}><span aria-hidden="true">⚒</span> Tools</button>
          <button onclick={preview}>Preview</button>
          <button class="publish" aria-expanded={confirmPublish} onclick={() => { drawer = false; confirmPublish = !confirmPublish; }}>Publish</button>
        {:else}
          <button onclick={preview}>Return to editing</button>
        {/if}
        {#if confirmPublish}
          <div class="publish-confirm" role="group" aria-label="Confirm publication">
            <p>Are you sure you want to publish this floor plan?</p>
            <div class="row">
              <button onclick={() => confirmPublish = false}>No</button>
              <button class="publish" onclick={() => { confirmPublish = false; publish(); }}>Yes</button>
            </div>
          </div>
        {/if}
      </div>
    {/if}
  </div>
{/if}
