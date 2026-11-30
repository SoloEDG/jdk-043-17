import type { AtelierAction, AtelierDocument } from '@/shared/types';
import { addShard, moveShard, rotateShard } from '@/features/layout';
import { connectAdjacent, toggleLeadStyle } from '@/features/leads';
import { restoreObservation, saveObservation } from '@/features/showcase';
import { addFurniture, moveFurniture, removeFurniture, reshapeFurniture } from '@/features/light';

export function atelierReducer(document: AtelierDocument, action: AtelierAction): AtelierDocument {
  switch (action.type) {
    case 'select-module': return { ...document, activeModule: action.module };
    case 'place-shard': return addShard(document, action.stockId);
    case 'move-shard': return moveShard(document, action.shardId, action.x, action.y);
    case 'rotate-shard': return rotateShard(document, action.shardId);
    case 'select-shard': return { ...document, selectedShard: action.shardId };
    case 'connect-nearest': return connectAdjacent(document);
    case 'toggle-lead-style': return toggleLead(document, action.leadId);
    case 'set-light': return { ...document, light: { ...document.light, ...action.patch } };
    case 'add-furniture': return addFurniture(document, action.kind);
    case 'move-furniture': return moveFurniture(document, action.furnitureId, action.x, action.y);
    case 'reshape-furniture': return reshapeFurniture(document, action.furnitureId, action.scaleX, action.scaleY);
    case 'remove-furniture': return removeFurniture(document, action.furnitureId);
    case 'select-furniture': return { ...document, selectedFurniture: action.furnitureId };
    case 'save-observation': return saveObservation(document, action.name);
    case 'restore-observation': return restoreObservation(document, action.observationId);
    case 'rename-work': return { ...document, title: action.title };
    default: return document;
  }
}

export function toggleLead(document: AtelierDocument, id: string) { return toggleLeadStyle(document, id); }
