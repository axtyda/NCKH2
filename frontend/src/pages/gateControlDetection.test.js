import { describe, expect, it } from 'vitest';

import {
  computeDetectionRoi,
  DETECTION_MODE,
  extractPlateCandidates,
  getDetectionModeAfterManualDelete,
  pickAcceptedPlate,
  updateDetectionVotes,
} from './gateControlDetection';

describe('gateControlDetection helpers', () => {
  it('computes a centered detection ROI biased slightly downward', () => {
    const roi = computeDetectionRoi(1280, 720);

    expect(roi).toEqual({
      x: 103,
      y: 180,
      width: 1075,
      height: 475,
    });
  });

  it('picks the first accepted plate above the minimum confidence', () => {
    const accepted = pickAcceptedPlate([
      { plate: '51A-12345', confidence: 0.72 },
      { plate: '30F-67890', confidence: 0.83 },
    ], 0.8);

    expect(accepted).toEqual({ plate: '30F-67890', confidence: 0.83 });
  });

  it('extracts the top candidate strings in uppercase', () => {
    expect(extractPlateCandidates([
      { plate: '51a-12345' },
      { plate: '30f-67890' },
      { plate: '' },
      {},
    ])).toEqual(['51A-12345', '30F-67890']);
  });

  it('confirms a plate only after it wins the vote window', () => {
    let vote = updateDetectionVotes([], { plate: '51A-12345', confidence: 0.82 });
    expect(vote.confirmedCandidate).toBeNull();

    vote = updateDetectionVotes(vote.history, { plate: '51A-12345', confidence: 0.88 });
    expect(vote.confirmedCandidate).toEqual({
      plate: '51A-12345',
      confidence: 0.88,
    });
  });

  it('escalates to full mode after manually deleting a detected plate', () => {
    expect(getDetectionModeAfterManualDelete(true, DETECTION_MODE.NANO)).toBe(DETECTION_MODE.FULL);
    expect(getDetectionModeAfterManualDelete(false, DETECTION_MODE.NANO)).toBe(DETECTION_MODE.NANO);
  });
});
