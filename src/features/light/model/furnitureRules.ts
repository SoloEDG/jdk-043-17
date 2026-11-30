import type { AtelierDocument, FurnitureItem, FurnitureKind } from '@/shared/types';

export const FURNITURE_X = { min: 26, max: 314 };
export const FURNITURE_Y = { min: 148, max: 226 };
export const SCALE_RANGE = { min: .55, max: 1.7 };

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function addFurniture(document: AtelierDocument, kind: FurnitureKind): AtelierDocument {
  const item: FurnitureItem = {
    id: `f${Date.now()}`,
    kind,
    x: clamp(170 + (document.furniture.length % 3 - 1) * 52, FURNITURE_X.min, FURNITURE_X.max),
    y: 198,
    scaleX: 1,
    scaleY: 1,
  };
  return { ...document, furniture: [...document.furniture, item], selectedFurniture: item.id };
}

export function moveFurniture(document: AtelierDocument, furnitureId: string, x: number, y: number): AtelierDocument {
  return { ...document, furniture: document.furniture.map(item => item.id === furnitureId
    ? { ...item, x: clamp(x, FURNITURE_X.min, FURNITURE_X.max), y: clamp(y, FURNITURE_Y.min, FURNITURE_Y.max) }
    : item) };
}

export function reshapeFurniture(document: AtelierDocument, furnitureId: string, scaleX: number, scaleY: number): AtelierDocument {
  return { ...document, furniture: document.furniture.map(item => item.id === furnitureId
    ? { ...item, scaleX: clamp(scaleX, SCALE_RANGE.min, SCALE_RANGE.max), scaleY: clamp(scaleY, SCALE_RANGE.min, SCALE_RANGE.max) }
    : item) };
}

export function removeFurniture(document: AtelierDocument, furnitureId: string): AtelierDocument {
  return {
    ...document,
    furniture: document.furniture.filter(item => item.id !== furnitureId),
    selectedFurniture: document.selectedFurniture === furnitureId ? null : document.selectedFurniture,
  };
}
