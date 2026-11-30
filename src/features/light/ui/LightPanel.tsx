import { useMemo, useState } from 'react';
import { Armchair, Flower2, Layers, Moon, SlidersHorizontal, Sun, Table, Trash2 } from 'lucide-react';
import type { AtelierDocument, FurnitureKind, LightState } from '@/shared/types';
import { lightLabel, projectedEnergy } from '../model/lightRules';
import { projectionPatches } from '../lib/projectionGeometry';
import { FURNITURE_LABELS, measureOcclusion } from '../lib/occlusionGeometry';
import { FURNITURE_X, FURNITURE_Y, SCALE_RANGE } from '../model/furnitureRules';
import { LightProjection } from './LightProjection';
import type { LightViewMode } from './LightProjection';

const VIEW_MODES: { id: LightViewMode; label: string; icon: typeof Layers }[] = [
  { id: 'combined', label: '合成实景', icon: Layers },
  { id: 'light', label: '彩光贡献', icon: Sun },
  { id: 'shadow', label: '物件阴影', icon: Moon },
];
const ADD_BUTTONS: { kind: FurnitureKind; label: string; icon: typeof Table }[] = [
  { kind: 'table', label: '桌面', icon: Table },
  { kind: 'chair', label: '椅背', icon: Armchair },
  { kind: 'vase', label: '花瓶', icon: Flower2 },
];

type LightPanelProps = {
  document: AtelierDocument;
  onChange: (patch: Partial<LightState>) => void;
  onAddFurniture: (kind: FurnitureKind) => void;
  onMoveFurniture: (id: string, x: number, y: number) => void;
  onReshapeFurniture: (id: string, scaleX: number, scaleY: number) => void;
  onRemoveFurniture: (id: string) => void;
  onSelectFurniture: (id: string | null) => void;
};

export function LightPanel({ document, onChange, onAddFurniture, onMoveFurniture, onReshapeFurniture, onRemoveFurniture, onSelectFurniture }: LightPanelProps) {
  const light = document.light;
  const [viewMode, setViewMode] = useState<LightViewMode>('combined');
  const average = document.shards.length ? Math.round(document.shards.reduce((sum, shard) => sum + (document.glass.find((item) => item.id === shard.stockId)?.transmission ?? .5), 0) / document.shards.length * 100) : 0;
  // Occlusion is re-derived whenever shards, glass, light or furniture change.
  const report = useMemo(
    () => measureOcclusion(projectionPatches(document), document.furniture, document.light),
    [document.shards, document.glass, document.light, document.furniture],
  );
  const selected = document.furniture.find((item) => item.id === document.selectedFurniture) ?? null;
  const pct = (value: number) => report.total > 0 ? Math.round(value / report.total * 100) : 0;
  return <section className="panel-body light-panel">
    <div className="panel-heading"><div><span className="eyebrow">DAYLIGHT STUDY</span><h2>透光场景</h2></div><span className="sun-badge"><Sun size={15} /> {lightLabel(light)}</span></div>
    <p className="panel-intro">调整入射光，让玻璃色彩落进室内；拖动桌面、椅背与花瓶，比较真实摆设中的投影。</p>
    <div className={`room-preview room-${light.room}`} style={{ '--sun-angle': `${light.azimuth}deg`, '--light-level': light.intensity } as React.CSSProperties}>
      <LightProjection document={document} viewMode={viewMode} interactive onSelectFurniture={onSelectFurniture} onMoveFurniture={onMoveFurniture} />
    </div>
    <div className="view-toggle" role="group" aria-label="阴影与彩光对照视图">
      {VIEW_MODES.map(({ id, label, icon: Icon }) => <button key={id} className={viewMode === id ? 'active' : ''} aria-pressed={viewMode === id} onClick={() => setViewMode(id)}><Icon size={13} /> {label}</button>)}
    </div>
    <div className="control-label"><span>光线方向</span><strong>{light.azimuth}°</strong></div><input aria-label="光线方向" type="range" min="0" max="359" value={light.azimuth} onChange={(event) => onChange({ azimuth: Number(event.target.value) })} />
    <div className="control-label"><span>太阳高度</span><strong>{light.elevation}°</strong></div><input aria-label="太阳高度" type="range" min="10" max="80" value={light.elevation} onChange={(event) => onChange({ elevation: Number(event.target.value) })} />
    <div className="control-label"><span>光照强度</span><strong>{Math.round(light.intensity * 100)}%</strong></div><input aria-label="光照强度" type="range" min="20" max="100" value={Math.round(light.intensity * 100)} onChange={(event) => onChange({ intensity: Number(event.target.value) / 100 })} />
    <div className="light-summary"><span><SlidersHorizontal size={15} /> 平均透光率</span><strong>{average}%</strong><span> · 预计投影 {projectedEnergy(average / 100, light.intensity, light.elevation)}%</span></div>

    <div className="control-label"><span>室内物件 · 可在场景中拖动</span><strong>{document.furniture.length} 件</strong></div>
    <div className="furniture-add-row">
      {ADD_BUTTONS.map(({ kind, label, icon: Icon }) => <button key={kind} onClick={() => onAddFurniture(kind)}><Icon size={14} /> {label}</button>)}
    </div>
    {document.furniture.length > 0 && <div className="furniture-chip-row">
      {document.furniture.map((item, index) => <button key={item.id} className={`furniture-chip ${item.id === document.selectedFurniture ? 'selected' : ''}`} onClick={() => onSelectFurniture(item.id === document.selectedFurniture ? null : item.id)}>{FURNITURE_LABELS[item.kind]} {index + 1}</button>)}
    </div>}
    {selected && <div className="furniture-editor">
      <div className="furniture-editor-head"><strong>{FURNITURE_LABELS[selected.kind]} · 位置与轮廓</strong><button className="remove-button" onClick={() => onRemoveFurniture(selected.id)}><Trash2 size={12} /> 移除</button></div>
      <div className="control-label"><span>水平位置</span><strong>{Math.round(selected.x)}</strong></div>
      <input aria-label="水平位置" type="range" min={FURNITURE_X.min} max={FURNITURE_X.max} value={Math.round(selected.x)} onChange={(event) => onMoveFurniture(selected.id, Number(event.target.value), selected.y)} />
      <div className="control-label"><span>纵深位置</span><strong>{Math.round(selected.y)}</strong></div>
      <input aria-label="纵深位置" type="range" min={FURNITURE_Y.min} max={FURNITURE_Y.max} value={Math.round(selected.y)} onChange={(event) => onMoveFurniture(selected.id, selected.x, Number(event.target.value))} />
      <div className="control-label"><span>轮廓宽度</span><strong>{Math.round(selected.scaleX * 100)}%</strong></div>
      <input aria-label="轮廓宽度" type="range" min={SCALE_RANGE.min * 100} max={SCALE_RANGE.max * 100} value={Math.round(selected.scaleX * 100)} onChange={(event) => onReshapeFurniture(selected.id, Number(event.target.value) / 100, selected.scaleY)} />
      <div className="control-label"><span>轮廓高度</span><strong>{Math.round(selected.scaleY * 100)}%</strong></div>
      <input aria-label="轮廓高度" type="range" min={SCALE_RANGE.min * 100} max={SCALE_RANGE.max * 100} value={Math.round(selected.scaleY * 100)} onChange={(event) => onReshapeFurniture(selected.id, selected.scaleX, Number(event.target.value) / 100)} />
    </div>}

    <div className="occlusion-report">
      <div className="control-label" style={{ marginTop: 0 }}><span>阴影与彩光对照</span><strong>接收面保留 {pct(report.kept)}%</strong></div>
      <div className="occlusion-total"><span>彩光</span><div className="occlusion-bar"><i className="kept" style={{ width: `${pct(report.kept)}%` }} /><i className="blocked" style={{ width: `${pct(report.blocked)}%` }} /></div><span>遮挡 {pct(report.blocked)}%</span></div>
      {report.items.map((entry) => {
        const item = document.furniture.find((piece) => piece.id === entry.id);
        return item ? <div className="occlusion-row" key={entry.id}>
          <strong>{FURNITURE_LABELS[item.kind]}</strong>
          <span className="metric"><span>遮光</span><span className="occlusion-bar"><i className="blocked" style={{ width: `${pct(entry.blocked)}%` }} /></span><b>{pct(entry.blocked)}%</b></span>
          <span className="metric"><span>受光</span><span className="occlusion-bar"><i className="kept" style={{ width: `${pct(entry.caught)}%` }} /></span><b>{pct(entry.caught)}%</b></span>
        </div> : null;
      })}
      <p className="occlusion-note">遮挡按所有物件的并集计算一次，色彩交叠处不重复减光；物件表面显示自身拦截的彩光，而非黑色剪影。移动物件或调整光线后自动重新计算。</p>
    </div>
  </section>;
}
