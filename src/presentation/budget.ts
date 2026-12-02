/** Upper bounds shared by the adapters. The viewport buffer follows the user's selected DPR. */
const MiB = 1024 * 1024
export const budget = Object.freeze({
  audioBytes: 32 * MiB,
  audioVoices: 12,
  actorStripBytes: 8 * MiB,
  actorStrips: 48,
  sceneChunkBytes: 16 * MiB,
  sceneChunks: 64,
  environmentSheets: 3,
  environmentBytes: (240 * 116 * 2 + 256 * 176) * 4 * 9,
})
