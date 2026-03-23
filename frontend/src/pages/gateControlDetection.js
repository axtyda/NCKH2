export const DETECTION_MODE = {
  NANO: 'nano',
  FULL: 'full',
};

export const DEFAULT_DETECTION_ROI = {
  widthRatio: 0.84,
  heightRatio: 0.66,
  centerYRatio: 0.58,
};

export const DEFAULT_VOTE_OPTIONS = {
  windowSize: 3,
  threshold: 2,
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function computeDetectionRoi(sourceWidth, sourceHeight, roi = DEFAULT_DETECTION_ROI) {
  const widthRatio = clamp(roi?.widthRatio ?? DEFAULT_DETECTION_ROI.widthRatio, 0.5, 1);
  const heightRatio = clamp(roi?.heightRatio ?? DEFAULT_DETECTION_ROI.heightRatio, 0.4, 1);
  const centerYRatio = clamp(roi?.centerYRatio ?? DEFAULT_DETECTION_ROI.centerYRatio, 0.3, 0.8);

  const width = Math.max(1, Math.round(sourceWidth * widthRatio));
  const height = Math.max(1, Math.round(sourceHeight * heightRatio));
  const x = Math.max(0, Math.round((sourceWidth - width) / 2));
  const y = clamp(
    Math.round(sourceHeight * centerYRatio - height / 2),
    0,
    Math.max(0, sourceHeight - height)
  );

  return { x, y, width, height };
}

export function pickAcceptedPlate(plates = [], minConfidence = 0.8) {
  return plates.find(
    (plate) => typeof plate?.confidence === 'number' && plate.confidence >= minConfidence
  ) || null;
}

export function extractPlateCandidates(plates = [], limit = 3) {
  return plates
    .map((plate) => typeof plate?.plate === 'string' ? plate.plate.trim().toUpperCase() : '')
    .filter(Boolean)
    .slice(0, limit);
}

export function updateDetectionVotes(history = [], candidate, options = DEFAULT_VOTE_OPTIONS) {
  if (!candidate?.plate) {
    return { history: [], confirmedCandidate: null };
  }

  const windowSize = Math.max(1, options?.windowSize ?? DEFAULT_VOTE_OPTIONS.windowSize);
  const threshold = Math.max(1, options?.threshold ?? DEFAULT_VOTE_OPTIONS.threshold);
  const normalizedCandidate = {
    ...candidate,
    plate: String(candidate.plate).trim().toUpperCase(),
    confidence: typeof candidate.confidence === 'number' ? candidate.confidence : 0,
  };

  const nextHistory = [...history, normalizedCandidate].slice(-windowSize);
  const samePlateVotes = nextHistory
    .filter((entry) => entry.plate === normalizedCandidate.plate)
    .sort((left, right) => right.confidence - left.confidence);

  return {
    history: nextHistory,
    confirmedCandidate: samePlateVotes.length >= threshold ? samePlateVotes[0] : null,
  };
}

export function getDetectionModeAfterManualDelete(hasDetectedPlate, currentMode) {
  if (hasDetectedPlate) {
    return DETECTION_MODE.FULL;
  }
  return currentMode;
}
