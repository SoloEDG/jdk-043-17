import type { AtelierDocument, Observation } from '@/shared/types';
export function saveObservation(document: AtelierDocument, name: string): AtelierDocument {
  const observation: Observation = {
    id: `o${Date.now()}`,
    name: name.trim() || `观察时刻 ${document.observations.length + 1}`,
    createdAt: new Date().toISOString(),
    light: { ...document.light },
    shardIds: document.shards.map((piece) => piece.id),
    glass: document.glass.map((item) => ({ ...item })),
    shards: document.shards.map((piece) => ({ ...piece })),
    leads: document.leads.map((lead) => ({ ...lead })),
    furniture: document.furniture.map((item) => ({ ...item })),
  };
  return { ...document, observations: [observation, ...document.observations] };
}
export function restoreObservation(document: AtelierDocument, id: string): AtelierDocument {
  const observation = document.observations.find((item) => item.id === id);
  if (!observation) return document;
  const hasWorkSnapshot = observation.glass && observation.shards && observation.leads;
  return {
    ...document,
    ...(hasWorkSnapshot ? {
      glass: observation.glass?.map((item) => ({ ...item })) ?? document.glass,
      shards: observation.shards?.map((piece) => ({ ...piece })) ?? document.shards,
      leads: observation.leads?.map((lead) => ({ ...lead })) ?? document.leads,
    } : {}),
    // Restore replaces the furniture set wholesale: pieces added after this
    // moment are not part of it and must not appear in the restored scene.
    // Moments saved before the furniture system carry no list and leave the
    // current arrangement untouched.
    ...(observation.furniture ? { furniture: observation.furniture.map((item) => ({ ...item })) } : {}),
    light: { ...observation.light },
    selectedShard: null,
    selectedFurniture: null,
  };
}
