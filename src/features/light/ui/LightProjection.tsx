import { useId, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { AtelierDocument, FurnitureItem } from '@/shared/types';
import { projectionPatches } from '../lib/projectionGeometry';
import type { Point } from '../lib/projectionGeometry';
import { FURNITURE_COLORS, FLOOR_TOP, furnitureBodyPolygons, furnitureShadowPolygons, SCENE_HEIGHT, SCENE_WIDTH } from '../lib/occlusionGeometry';
import { FURNITURE_X, FURNITURE_Y } from '../model/furnitureRules';

export type LightViewMode = 'combined' | 'light' | 'shadow';

type LightProjectionProps = {
  document: AtelierDocument;
  viewMode?: LightViewMode;
  interactive?: boolean;
  onSelectFurniture?: (id: string | null) => void;
  onMoveFurniture?: (id: string, x: number, y: number) => void;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const toPoints = (poly: Point[]) => poly.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

export function LightProjection({ document, viewMode = 'combined', interactive = false, onSelectFurniture, onMoveFurniture }: LightProjectionProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const patches = projectionPatches(document);
  // Painter's order: lower (closer) furniture drawn last, on top.
  const occluders = document.furniture
    .map(item => ({ item, body: furnitureBodyPolygons(item), shadow: furnitureShadowPolygons(item, document.light) }))
    .sort((a, b) => a.item.y - b.item.y);
  const occluded = viewMode !== 'light';
  const ghost = viewMode === 'light';
  const cutMask = `url(#cut-${uid})`;

  const scenePoint = (event: ReactPointerEvent) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width * SCENE_WIDTH, y: (event.clientY - rect.top) / rect.height * SCENE_HEIGHT };
  };
  const beginDrag = (event: ReactPointerEvent, item: FurnitureItem) => {
    event.stopPropagation();
    onSelectFurniture?.(item.id);
    const point = scenePoint(event);
    dragRef.current = { id: item.id, dx: item.x - point.x, dy: item.y - point.y };
    (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
  };
  const moveDrag = (event: ReactPointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const point = scenePoint(event);
    onMoveFurniture?.(drag.id, clamp(point.x + drag.dx, FURNITURE_X.min, FURNITURE_X.max), clamp(point.y + drag.dy, FURNITURE_Y.min, FURNITURE_Y.max));
  };
  const endDrag = () => { dragRef.current = null; };

  return <svg ref={svgRef} viewBox={`0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}`} width="100%" height="100%" role="img"
    aria-label={`窗格与室内投影，光向 ${document.light.azimuth} 度，${patches.length} 块玻璃，${occluders.length} 件室内物件`}
    style={{ display: 'block', background: '#e3dfce', touchAction: interactive ? 'none' : undefined }}
    onPointerDown={interactive ? () => onSelectFurniture?.(null) : undefined}
    onPointerMove={interactive ? moveDrag : undefined}
    onPointerUp={interactive ? endDrag : undefined}
    onPointerCancel={interactive ? endDrag : undefined}>
    <defs>
      {/* Union of every cast shadow, applied ONCE to the whole light group:
          overlapping colours are composited first, then cut a single time. */}
      <mask id={`cut-${uid}`} maskUnits="userSpaceOnUse" x="0" y="0" width={SCENE_WIDTH} height={SCENE_HEIGHT}>
        <rect x="0" y="0" width={SCENE_WIDTH} height={SCENE_HEIGHT} fill="#fff" />
        {occluders.map(({ item, shadow }) => shadow.map((poly, i) => <polygon key={`${item.id}-cut-${i}`} points={toPoints(poly)} fill="#000" />))}
      </mask>
      <mask id={`tint-${uid}`} maskUnits="userSpaceOnUse" x="0" y="0" width={SCENE_WIDTH} height={SCENE_HEIGHT}>
        <rect x="0" y="0" width={SCENE_WIDTH} height={SCENE_HEIGHT} fill="#000" />
        {occluders.map(({ item, shadow }) => shadow.map((poly, i) => <polygon key={`${item.id}-tint-${i}`} points={toPoints(poly)} fill="#fff" />))}
      </mask>
      {occluders.map(({ item, body }) => <clipPath key={`clip-${item.id}`} id={`body-${uid}-${item.id}`}>{body.map((poly, i) => <polygon key={i} points={toPoints(poly)} />)}</clipPath>)}
    </defs>
    <path d="M0 0H340V137H0Z" fill="#dce1d7" /><path d="M0 137H340V235H0Z" fill="#d0c09e" />
    {[155,180,208,232].map(y=><path key={y} d={`M0 ${y}H340`} stroke="#baab8e" strokeWidth=".6" />)}
    <rect x="118" y="21" width="102" height="118" rx="4" fill="#665647" />
    <rect x="124" y="27" width="90" height="106" fill="#b9bdad" />
    {patches.map(patch=><polygon key={patch.id} points={patch.window} fill={patch.color} stroke="#655644" strokeWidth="1.2" opacity=".88" />)}
    <g style={{mixBlendMode:'screen'}} mask={occluded ? cutMask : undefined} opacity={viewMode === 'shadow' ? .16 : 1}>
      {patches.map(patch=><polygon key={patch.id} points={patch.floor} fill={patch.color} opacity={patch.opacity} />)}
    </g>
    {occluded && occluders.length > 0 && <rect x="0" y={FLOOR_TOP} width={SCENE_WIDTH} height={SCENE_HEIGHT - FLOOR_TOP} fill="#40464e" opacity={viewMode === 'shadow' ? .38 : .15} mask={`url(#tint-${uid})`} />}
    {viewMode === 'shadow' && occluders.map(({ item, shadow }) => shadow.map((poly, i) => <polygon key={`edge-${item.id}-${i}`} points={toPoints(poly)} fill="none" stroke="#2f3338" strokeWidth=".7" strokeDasharray="3 2" />))}
    {occluders.map(({ item, body }) => {
      const selected = item.id === document.selectedFurniture;
      const fill = viewMode === 'shadow' ? '#454a51' : FURNITURE_COLORS[item.kind];
      return <g key={item.id} opacity={ghost ? .3 : 1}
        style={{ pointerEvents: interactive ? 'auto' : 'none', cursor: interactive ? 'move' : undefined }}
        onPointerDown={interactive ? (event) => beginDrag(event, item) : undefined}>
        {body.map((poly, i) => <polygon key={i} points={toPoints(poly)} fill={fill} stroke="#4c4438" strokeWidth=".7" strokeLinejoin="round" />)}
        {viewMode === 'combined' && <g clipPath={`url(#body-${uid}-${item.id})`}>
          {/* The mask isolates this group, so a body copy sits inside to give the
              screen blend its backdrop; mask holes reveal the solid body below. */}
          <g mask={cutMask}>
            {body.map((poly, i) => <polygon key={i} points={toPoints(poly)} fill={fill} />)}
            <g style={{ mixBlendMode: 'screen' }}>
              {patches.map(patch => <polygon key={patch.id} points={patch.floor} fill={patch.color} opacity={Math.min(1, patch.opacity * 1.08)} />)}
            </g>
          </g>
        </g>}
        {selected && body.map((poly, i) => <polygon key={`sel-${i}`} points={toPoints(poly)} fill="none" stroke="#d9ac5c" strokeWidth="1.1" strokeDasharray="3 2" />)}
      </g>;
    })}
    <path d="M292 180V148M292 163Q270 156 277 144Q291 147 292 163M292 152Q308 142 307 132Q290 138 292 152" fill="#64775d" stroke="#64775d" strokeWidth="2" />
    <path d="M280 178H304L300 193H284Z" fill="#9c7960" />
    <text x="12" y="222" fill="#746d5c" fontSize="8">{document.shards.length} 块玻璃 · {document.furniture.length} 件物件 · 光向 {document.light.azimuth}°</text>
  </svg>;
}
