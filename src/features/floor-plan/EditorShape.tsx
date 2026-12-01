import { Ellipse, G, Line, Path, Rect, Text } from 'react-native-svg';

import { chairDepth, type EditorObject } from './editor-model';

export function EditorShape({ item, ink, surface, selected, accent, occupied, summary, waiter }: {
  item: EditorObject; ink: string; surface: string; selected: boolean; accent: string;
  occupied?: boolean; summary?: string; waiter?: string;
}) {
  const { width: w, height: h, kind } = item;
  const box = { x: -w / 2, y: -h / 2, width: w, height: h };
  const table = kind === 'table';
  const chairs = Math.min(100, item.seats);
  return <G transform={`translate(${item.x},${item.y}) rotate(${item.rotation})`}>
    {table && Array.from({ length: chairs }, (_, index) => {
      const bottom = index % 2;
      const row = Math.ceil((chairs - bottom) / 2);
      const seat = chairDepth(item, row);
      return <Rect key={index} x={-w / 2 + w * (Math.floor(index / 2) + 1) / (row + 1) - seat / 2}
        y={bottom ? h / 2 : -h / 2 - seat} width={seat} height={seat} rx={seat / 6} fill={surface} stroke={ink} strokeWidth={.025} />;
    })}
    {kind === 'circle' ? <Ellipse rx={w / 2} ry={h / 2} stroke={ink} strokeWidth={.04} fill="none" />
      : kind === 'door' ? <Path d={`M${-w/2} ${h/2}V${-h/2}A${w} ${h} 0 0 1 ${w/2} ${h/2}`} stroke={ink} strokeWidth={.04} fill="none" />
      : kind !== 'text' && <Rect {...box} rx={table ? Math.min(.12, h / 6) : 0}
        fill={occupied !== undefined ? occupied ? '#B91C1C' : '#166534' : kind === 'wall' ? ink : kind === 'rectangle' ? 'none' : surface}
        stroke={ink} strokeWidth={kind === 'rectangle' ? .2 : .035} />}
    {['chair','sofa','kitchen','washroom','handwash','counter','window'].includes(kind) &&
      (kind === 'washroom' || kind === 'handwash' ? <Ellipse rx={w*.32} ry={h*.33} stroke={ink} strokeWidth={.03} fill="none" />
        : <Line x1={-w*.38} x2={w*.38} y1={-h*.28} y2={-h*.28} stroke={ink} strokeWidth={.04} />)}
    {(kind === 'text' || table) && <G scale={.01}>
      <Text y={summary ? -h*18 : 0} textAnchor="middle" alignmentBaseline="middle" fill={occupied === undefined ? ink : '#FFFFFF'}
        fontSize={100 * Math.min(h * (summary ? .4 : .6), w / Math.max(1, item.label.length * .65))}>{item.label}</Text>
      {summary && <Text y={h*22} textAnchor="middle" alignmentBaseline="middle" fill="#FFFFFF"
        fontSize={100 * Math.min(h*.28, w / (summary.length*.7))}>{summary}</Text>}
      {waiter && <Text y={h*50+55} textAnchor="middle" fill={ink}
        fontSize={100 * Math.min(.24, w / (waiter.length*.7))}>{waiter}</Text>}
    </G>}
    {selected && <>
      <Rect {...box} fill="none" stroke={accent} strokeWidth={.045} strokeDasharray=".12 .08" />
      <Rect x={w/2-.08} y={h/2-.08} width={.16} height={.16} fill={accent} />
    </>}
  </G>;
}
