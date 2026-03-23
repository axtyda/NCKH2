import { useState, useRef, useCallback, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  TextField,
  Grid,
  Alert,
  Chip,
  CircularProgress,
  IconButton,
  Card,
  CardMedia,
  Stack,
  Snackbar,
  Autocomplete,
} from '@mui/material';
import {
  Camera,
  PauseCircle,
  PlayCircle,
  CheckCircle,
  WarningCircle,
  Trash,
  CarSimple,
  IdentificationCard,
  ArrowClockwise,
} from '@phosphor-icons/react';
import { detectPlate, checkAlprHealth } from '../services/api/alprService';
import { unifiedEntry, lookupByRfid } from '../services/api/sessionService';
import { getAllLots } from '../services/api/lotService';
import {
  computeDetectionRoi,
  DEFAULT_DETECTION_ROI,
  DETECTION_MODE,
  extractPlateCandidates,
  getDetectionModeAfterManualDelete,
  pickAcceptedPlate,
  updateDetectionVotes,
} from './gateControlDetection';

const MIN_PLATE_CONFIDENCE = 0.8;
const DETECT_INTERVAL_MS = 650;
const DETECTION_CAPTURE_MAX_WIDTH = 1200;
const DETECTION_CAPTURE_JPEG_QUALITY = 0.82;
const DETECTION_VOTE_WINDOW = 3;
const DETECTION_VOTE_THRESHOLD = 2;
const PHOTO_CAPTURE_DELAY_MS = 450;
const PHOTO_COUNT = 4;
const SESSION_CAPTURE_MAX_WIDTH = 720;
const SESSION_CAPTURE_JPEG_QUALITY = 0.6;
const SESSION_CREATE_TIMEOUT_MS = 30000;

export default function GateControlPage({ selectedLotId: controlledLotId = '', onSelectedLotChange }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const detectIntervalRef = useRef(null);
  const workflowLockRef = useRef(false);
  const lastRfidInputAtRef = useRef(0);
  const previousRfidLengthRef = useRef(0);
  const unmountedRef = useRef(false);
  const detectionVotesRef = useRef([]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
    };
  }, []);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);

  const [alprConnected, setAlprConnected] = useState(false);
  const [detectedPlate, setDetectedPlate] = useState('');
  const [plateConfidence, setPlateConfidence] = useState(0);
  const [plateCropImage, setPlateCropImage] = useState(null);
  const [plateCandidates, setPlateCandidates] = useState([]);
  const [detecting, setDetecting] = useState(false);
  const [recognitionPaused, setRecognitionPaused] = useState(false);
  const [detectionModel, setDetectionModel] = useState(DETECTION_MODE.NANO);

  const [rfidInput, setRfidInput] = useState('');
  const [rfidScanned, setRfidScanned] = useState(false);
  const [rfidInputMode, setRfidInputMode] = useState('manual');

  const [capturedPhotos, setCapturedPhotos] = useState([]);
  const [captureInProgress, setCaptureInProgress] = useState(false);
  const [workflowTriggered, setWorkflowTriggered] = useState(false);

  const [lots, setLots] = useState([]);
  const [localSelectedLotId, setLocalSelectedLotId] = useState(controlledLotId);
  const selectedLotId = onSelectedLotChange ? controlledLotId : localSelectedLotId;
  const [selectedGateId, setSelectedGateId] = useState('');

  const [creating, setCreating] = useState(false);
  const [createdSessionId, setCreatedSessionId] = useState('');
  const [sessionError, setSessionError] = useState(null);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  useEffect(() => {
    checkAlprHealth()
      .then(() => setAlprConnected(true))
      .catch(() => setAlprConnected(false));

    getAllLots({ limit: 100 })
      .then((res) => {
        const lotList = res.data || [];
        setLots(lotList);
      })
      .catch(() => {});

    return () => {
      if (detectIntervalRef.current) {
        clearInterval(detectIntervalRef.current);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const showSnackbar = useCallback((message, severity = 'success') => {
    setSnackbar({ open: true, message, severity });
  }, []);

  const setSelectedLotId = useCallback((nextLotId) => {
    if (onSelectedLotChange) {
      onSelectedLotChange(nextLotId);
      return;
    }
    setLocalSelectedLotId(nextLotId);
  }, [onSelectedLotChange]);

  const getLotGates = useCallback((lot) => {
    if (!lot || !Array.isArray(lot.zones)) {
      return [];
    }
    return lot.zones.flatMap((zone) => (Array.isArray(zone.gates) ? zone.gates : []));
  }, []);

  const resolveDefaultEntryGateId = useCallback((lot) => {
    const entryGate = getLotGates(lot).find((gate) => gate.gateType === 'entry');
    if (!entryGate) {
      return '';
    }
    if (entryGate.gateName) {
      return entryGate.gateName;
    }
    return entryGate.gateID ? String(entryGate.gateID) : '';
  }, [getLotGates]);

  const selectedLot = lots.find((lot) => lot.lot_id === selectedLotId) || null;
  const entryGates = getLotGates(selectedLot);

  useEffect(() => {
    if (lots.length === 0) {
      return;
    }

    const selectedLotExists = lots.some((lot) => lot.lot_id === selectedLotId);
    if (selectedLotId && selectedLotExists) {
      return;
    }

    setSelectedLotId(lots[0].lot_id);
  }, [lots, selectedLotId, setSelectedLotId]);

  useEffect(() => {
    if (!selectedLotId) {
      setSelectedGateId('');
      return;
    }

    const selectedLot = lots.find((lot) => lot.lot_id === selectedLotId);
    if (!selectedLot) {
      return;
    }

    const gates = getLotGates(selectedLot);
    const gateStillExists = gates.some(
      (gate) => gate.gateName === selectedGateId || (gate.gateID && String(gate.gateID) === selectedGateId)
    );
    if (gateStillExists) {
      return;
    }

    setSelectedGateId(resolveDefaultEntryGateId(selectedLot));
  }, [getLotGates, lots, resolveDefaultEntryGateId, selectedGateId, selectedLotId]);

  const resetForm = useCallback(() => {
    setDetectedPlate('');
    setPlateConfidence(0);
    setPlateCropImage(null);
    setPlateCandidates([]);
    setRfidInput('');
    setRfidScanned(false);
    setRfidInputMode('manual');
    setCapturedPhotos([]);
    setCaptureInProgress(false);
    setCreating(false);
    setCreatedSessionId('');
    setSessionError(null);
    setWorkflowTriggered(false);
    setRecognitionPaused(false);
    setDetectionModel(DETECTION_MODE.NANO);
    lastRfidInputAtRef.current = 0;
    previousRfidLengthRef.current = 0;
    workflowLockRef.current = false;
    detectionVotesRef.current = [];
  }, []);

  const startCamera = useCallback(async () => {
    try {
      setCameraError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 24, max: 30 },
        },
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      setCameraActive(true);
      setRecognitionPaused(false);
      setCreatedSessionId('');
      setWorkflowTriggered(false);
      setRfidInputMode('manual');
      setDetectionModel(DETECTION_MODE.NANO);
      setPlateCandidates([]);
      detectionVotesRef.current = [];
      lastRfidInputAtRef.current = 0;
      previousRfidLengthRef.current = 0;
      workflowLockRef.current = false;
    } catch (err) {
      setCameraError('Khong the truy cap webcam: ' + err.message);
    }
  }, []);

  useEffect(() => {
    startCamera();
  }, [startCamera]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (detectIntervalRef.current) {
      clearInterval(detectIntervalRef.current);
      detectIntervalRef.current = null;
    }
    setCameraActive(false);
    setRecognitionPaused(false);
    setDetecting(false);
  }, []);

  const captureFrame = useCallback(({ quality = 0.9, maxWidth = null, roi = null } = {}) => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return null;
    }

    const sourceWidth = video.videoWidth;
    const sourceHeight = video.videoHeight;
    const sourceRect = roi
      ? {
          x: roi.x,
          y: roi.y,
          width: roi.width,
          height: roi.height,
        }
      : {
          x: 0,
          y: 0,
          width: sourceWidth,
          height: sourceHeight,
        };
    const scale = maxWidth && sourceRect.width > maxWidth ? maxWidth / sourceRect.width : 1;
    const targetWidth = Math.max(1, Math.round(sourceRect.width * scale));
    const targetHeight = Math.max(1, Math.round(sourceRect.height * scale));

    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.drawImage(
      video,
      sourceRect.x,
      sourceRect.y,
      sourceRect.width,
      sourceRect.height,
      0,
      0,
      targetWidth,
      targetHeight
    );
    return canvas.toDataURL('image/jpeg', quality);
  }, []);

  const resetDetection = useCallback(() => {
    const nextMode = getDetectionModeAfterManualDelete(Boolean(detectedPlate), detectionModel);
    setDetectedPlate('');
    setPlateConfidence(0);
    setPlateCropImage(null);
    setPlateCandidates([]);
    setRecognitionPaused(false);
    setWorkflowTriggered(false);
    setCreatedSessionId('');
    setDetectionModel(nextMode);
    setRfidInputMode('manual');
    lastRfidInputAtRef.current = 0;
    previousRfidLengthRef.current = 0;
    workflowLockRef.current = false;
    detectionVotesRef.current = [];

    if (nextMode === DETECTION_MODE.FULL && detectionModel !== DETECTION_MODE.FULL) {
      showSnackbar('Da chuyen sang model full de nhan dien lai bien so.', 'info');
    }
  }, [detectedPlate, detectionModel, showSnackbar]);

  const detectOnce = useCallback(async () => {
    if (detecting || !cameraActive || recognitionPaused || createdSessionId) {
      return;
    }

    const video = videoRef.current;
    const detectionRoi = video && video.videoWidth && video.videoHeight
      ? computeDetectionRoi(video.videoWidth, video.videoHeight, DEFAULT_DETECTION_ROI)
      : null;
    const frame = captureFrame({
      quality: DETECTION_CAPTURE_JPEG_QUALITY,
      maxWidth: DETECTION_CAPTURE_MAX_WIDTH,
      roi: detectionRoi,
    });
    if (!frame) {
      return;
    }

    setDetecting(true);
    try {
      const result = await detectPlate(frame, {
        model: detectionModel,
        includeCropImage: true,
      });
      const candidatePlates = extractPlateCandidates(result.plates || []);
      const acceptedPlate = pickAcceptedPlate(result.plates || [], MIN_PLATE_CONFIDENCE);

      if (acceptedPlate) {
        const voteResult = updateDetectionVotes(
          detectionVotesRef.current,
          {
            ...acceptedPlate,
            candidates: candidatePlates,
          },
          {
            windowSize: DETECTION_VOTE_WINDOW,
            threshold: DETECTION_VOTE_THRESHOLD,
          }
        );
        detectionVotesRef.current = voteResult.history;
        setPlateCandidates(candidatePlates);

        if (voteResult.confirmedCandidate) {
          setDetectedPlate(voteResult.confirmedCandidate.plate);
          setPlateConfidence(voteResult.confirmedCandidate.confidence);
          setPlateCropImage(voteResult.confirmedCandidate.crop_image || null);
          setPlateCandidates(voteResult.confirmedCandidate.candidates || candidatePlates);
          setRecognitionPaused(true);
        }
      } else {
        detectionVotesRef.current = [];
        setPlateCandidates([]);
      }
    } catch (err) {
      console.error('ALPR detect error:', err);
    } finally {
      setDetecting(false);
    }
  }, [cameraActive, captureFrame, createdSessionId, detecting, detectionModel, recognitionPaused]);

  useEffect(() => {
    if (
      !cameraActive ||
      !alprConnected ||
      recognitionPaused ||
      detectedPlate ||
      createdSessionId ||
      captureInProgress ||
      creating ||
      !rfidScanned
    ) {
      if (detectIntervalRef.current) {
        clearInterval(detectIntervalRef.current);
        detectIntervalRef.current = null;
      }
      return undefined;
    }

    detectOnce();
    detectIntervalRef.current = setInterval(() => {
      detectOnce();
    }, DETECT_INTERVAL_MS);

    return () => {
      if (detectIntervalRef.current) {
        clearInterval(detectIntervalRef.current);
        detectIntervalRef.current = null;
      }
    };
  }, [
    alprConnected,
    cameraActive,
    captureInProgress,
    createdSessionId,
    creating,
    detectOnce,
    detectedPlate,
    recognitionPaused,
    rfidScanned,
  ]);

  const pauseRecognition = useCallback(() => {
    setRecognitionPaused(true);
  }, []);

  const resumeRecognition = useCallback(() => {
    if (createdSessionId) {
      return;
    }
    setDetectedPlate('');
    setPlateConfidence(0);
    setPlateCropImage(null);
    setPlateCandidates([]);
    setRecognitionPaused(false);
    setWorkflowTriggered(false);
    detectionVotesRef.current = [];
  }, [createdSessionId]);

  const handleRfidScan = useCallback(async () => {
    if (!rfidInput.trim()) {
      return;
    }
    if (!selectedLotId) {
      showSnackbar('Vui lòng chọn bãi xe trước', 'warning');
      return;
    }
    try {
      const res = await lookupByRfid(rfidInput.trim(), selectedLotId);
      const sessions = res.data || [];
      if (sessions.length > 0) {
        showSnackbar('Thẻ này đang có phiên đỗ xe hoạt động. Không thể vào.', 'error');
        setRfidInput('');
        setRfidInputMode('manual');
        return;
      }
    } catch (err) {
      if (err.status === 404) {
        // Active session not found (good for entry)
      } else {
        showSnackbar(`Lỗi kiểm tra thẻ: ${err.message}`, 'error');
        return;
      }
    }
    setRfidScanned(true);
    setWorkflowTriggered(false);
  }, [rfidInput, selectedLotId, showSnackbar]);

  const handleRfidKeyDown = useCallback((event) => {
    if (event.key === 'Enter') {
      handleRfidScan();
    }
  }, [handleRfidScan]);

  useEffect(() => {
    if (
      !rfidInput.trim() ||
      rfidScanned ||
      rfidInputMode !== 'scan' ||
      captureInProgress ||
      creating ||
      createdSessionId
    ) {
      return undefined;
    }

    const timeout = window.setTimeout(async () => {
      if (!selectedLotId) {
        showSnackbar('Vui lòng chọn bãi xe trước', 'warning');
        return;
      }
      try {
        const res = await lookupByRfid(rfidInput.trim(), selectedLotId);
        const sessions = res.data || [];
        if (sessions.length > 0) {
          showSnackbar('Thẻ này đang có phiên đỗ xe hoạt động. Không thể vào.', 'error');
          setRfidInput('');
          setRfidInputMode('manual');
          return;
        }
        setRfidScanned(true);
        setWorkflowTriggered(false);
      } catch (err) {
        if (err.status === 404) {
          setRfidScanned(true);
          setWorkflowTriggered(false);
        } else {
          showSnackbar(`Lỗi kiểm tra thẻ: ${err.message}`, 'error');
        }
      }
    }, 150);

    return () => window.clearTimeout(timeout);
  }, [captureInProgress, createdSessionId, creating, rfidInput, rfidInputMode, rfidScanned, selectedLotId, showSnackbar]);

  const capturePhotosAutomatically = useCallback(async () => {
    const photos = [];
    setCapturedPhotos([]);
    setCaptureInProgress(true);

    try {
      for (let index = 0; index < PHOTO_COUNT; index += 1) {
        if (index > 0) {
          await new Promise((resolve) => window.setTimeout(resolve, PHOTO_CAPTURE_DELAY_MS));
        }

        const frame = captureFrame({
          quality: SESSION_CAPTURE_JPEG_QUALITY,
          maxWidth: SESSION_CAPTURE_MAX_WIDTH,
        });
        if (!frame) {
          throw new Error('Khong chup duoc anh tu camera');
        }

        photos.push(frame);
        setCapturedPhotos([...photos]);
      }

      return photos;
    } finally {
      setCaptureInProgress(false);
    }
  }, [captureFrame]);

  const createSessionAutomatically = useCallback(async (photos) => {
    if (!selectedLotId) {
      throw new Error('Chua chon bai xe');
    }
    if (!selectedGateId || !String(selectedGateId).trim()) {
      throw new Error('Chua chon cong vao');
    }
    if (!rfidInput.trim()) {
      throw new Error('Chua co RFID');
    }
    if (!detectedPlate) {
      throw new Error('Chua nhan dien duoc bien so');
    }

    setCreating(true);
    try {
      const payload = {
        RFID: rfidInput.trim(),
        lot_id: selectedLotId,
        gate_id: selectedGateId,
        license_plate: detectedPlate.replace(/-/g, ''),
        anpr: {
          plate: detectedPlate,
          confidence: plateConfidence,
          candidates: plateCandidates,
          crop_image: plateCropImage || undefined,
        },
        media: {
          entry_images: photos,
          entry_image_taken_at: new Date().toISOString(),
        },
      };

      const result = await unifiedEntry(payload, { timeoutMs: SESSION_CREATE_TIMEOUT_MS });
      const sessionId = result.data?.session_id || '';

      setCreatedSessionId(sessionId);
      window.dispatchEvent(new CustomEvent('session-created', { detail: { sessionId, lotId: selectedLotId } }));
      showSnackbar(
        sessionId ? `Tao phien do thanh cong. Session: ${sessionId}` : 'Tao phien do thanh cong.',
        'success'
      );
    } catch (error) {
      if (error?.name === 'TimeoutError') {
        throw new Error('He thong khong phan hoi khi tao session. Vui long kiem tra backend va thu lai.');
      }
      throw error;
    } finally {
      setCreating(false);
    }
  }, [detectedPlate, plateCandidates, plateConfidence, plateCropImage, rfidInput, selectedGateId, selectedLotId, showSnackbar]);

  const handleSaveSession = useCallback(async () => {
    try {
      await createSessionAutomatically(capturedPhotos);
    } catch (error) {
      showSnackbar(error.message || 'Khong the tao phien do xe', 'error');
    }
  }, [capturedPhotos, createSessionAutomatically, showSnackbar]);

  useEffect(() => {
    if (
      !cameraActive ||
      !detectedPlate ||
      !rfidScanned ||
      workflowTriggered ||
      workflowLockRef.current ||
      captureInProgress ||
      creating ||
      createdSessionId
    ) {
      return;
    }

    workflowLockRef.current = true;
    setWorkflowTriggered(true);

    const runWorkflow = async () => {
      try {
        const photos = await capturePhotosAutomatically();
        if (unmountedRef.current) return;
        
        await new Promise((resolve) => window.setTimeout(resolve, 400));
        if (unmountedRef.current) return;
        
        await createSessionAutomatically(photos);
        
        if (!unmountedRef.current) {
          window.setTimeout(() => {
            if (!unmountedRef.current) resetForm();
          }, 2500);
        }
      } catch (error) {
        if (!unmountedRef.current) {
          showSnackbar(error.message || 'Khong the chup anh', 'error');
          setSessionError(error.message || 'Loi luu he thong');
          
          // Do not auto-reset on error, let the user read it and manually reset
        }
      } finally {
        if (!unmountedRef.current) {
          workflowLockRef.current = false;
        }
      }
    };

    runWorkflow();
  }, [
    cameraActive,
    captureInProgress,
    capturePhotosAutomatically,
    createSessionAutomatically,
    createdSessionId,
    creating,
    detectedPlate,
    resetForm,
    rfidScanned,
    showSnackbar,
    workflowTriggered,
  ]);

  const detectionModeLabel = detectionModel === DETECTION_MODE.FULL ? 'ALPR Full' : 'ALPR Nano';
  const recognitionStatus = createdSessionId
    ? 'Da tao session'
    : detectedPlate
    ? `Da khoa bien so bang ${detectionModeLabel}`
    : recognitionPaused
    ? 'Tam dung nhan dien'
    : cameraActive
    ? (rfidScanned ? `Dang tu dong nhan dien bang ${detectionModeLabel}` : 'Cho quet RFID de bat dau nhan dien')
    : 'Camera chua bat';

  const workflowStatus = createdSessionId
    ? `Session da tao: ${createdSessionId}`
    : creating
    ? 'Dang gui session len he thong'
    : captureInProgress
    ? 'Dang chup anh tu dong'
    : workflowTriggered
    ? 'Da chup xong anh, dang khoi tao session'
    : rfidScanned
    ? 'RFID da xac nhan'
    : 'Cho quet RFID';

  return (
    <Box sx={{ flex: 1, overflow: 'auto', p: 3 }}>
      <canvas ref={canvasRef} style={{ display: 'none' }} />

      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3 }}>
        <Box>
          <Typography variant="h5" fontWeight={700} sx={{ fontFamily: 'var(--font-primary)' }}>
            Kiem soat Cong ra vao
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Quet hoac nhap the RFID truoc, sau do camera se nhan dien bien so, chup 4 anh va tao session.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Chip
            icon={alprConnected ? <CheckCircle size={16} /> : <WarningCircle size={16} />}
            label={alprConnected ? 'ALPR Online' : 'ALPR Offline'}
            color={alprConnected ? 'success' : 'error'}
            size="small"
            variant="outlined"
          />
          <Chip
            label={detectionModeLabel}
            color={detectionModel === DETECTION_MODE.FULL ? 'warning' : 'default'}
            size="small"
            variant="outlined"
          />
        </Stack>
      </Box>

      <Grid container spacing={2} alignItems="stretch">
        {/* Row 1: Camera (left) | RFID + Lot/Gate (right, stacked) */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 1.5, borderRadius: 2, height: '100%', display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
              <Typography variant="subtitle1" fontWeight={600}>
                <Camera size={20} style={{ verticalAlign: 'middle', marginRight: 8 }} />
                Camera truc tiep
              </Typography>
              <Stack direction="row" spacing={1}>
                {cameraActive && (
                  <>
                    <Button
                      variant="outlined"
                      size="small"
                      color="warning"
                      onClick={pauseRecognition}
                      disabled={recognitionPaused || !!createdSessionId}
                      startIcon={<PauseCircle size={16} />}
                    >
                      Tam dung nhan dien
                    </Button>
                    <Button
                      variant="outlined"
                      size="small"
                      onClick={resumeRecognition}
                      disabled={!cameraActive || !!createdSessionId}
                      startIcon={<PlayCircle size={16} />}
                    >
                      Tiep tuc nhan dien
                    </Button>
                    <Button variant="outlined" size="small" color="error" onClick={stopCamera}>
                      Tat Camera
                    </Button>
                  </>
                )}
                {!cameraActive && !cameraError && (
                  <Button variant="outlined" size="small" onClick={startCamera}>
                    Thu lai Camera
                  </Button>
                )}
              </Stack>
            </Box>

            {cameraError && <Alert severity="error" sx={{ mb: 2 }}>{cameraError}</Alert>}

            <Box
              sx={{
                position: 'relative',
                width: '100%',
                paddingTop: '56.25%',
                backgroundColor: '#1a1a2e',
                borderRadius: 1,
                overflow: 'hidden',
              }}
            >
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                }}
              />
              {cameraActive && (
                <Box
                  sx={{
                    position: 'absolute',
                    left: `${((1 - DEFAULT_DETECTION_ROI.widthRatio) / 2) * 100}%`,
                    top: `${(DEFAULT_DETECTION_ROI.centerYRatio - DEFAULT_DETECTION_ROI.heightRatio / 2) * 100}%`,
                    width: `${DEFAULT_DETECTION_ROI.widthRatio * 100}%`,
                    height: `${DEFAULT_DETECTION_ROI.heightRatio * 100}%`,
                    border: '2px dashed rgba(255,255,255,0.7)',
                    borderRadius: 2,
                    boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.12)',
                    pointerEvents: 'none',
                  }}
                />
              )}
              {!cameraActive && (
                <Box
                  sx={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#666',
                  }}
                >
                  <Typography variant="body1">Camera chua bat</Typography>
                </Box>
              )}
              {(detecting || captureInProgress || creating) && (
                <Box
                  sx={{
                    position: 'absolute',
                    top: 8,
                    right: 8,
                    backgroundColor: 'rgba(0,0,0,0.6)',
                    borderRadius: '50%',
                    p: 0.5,
                  }}
                >
                  <CircularProgress size={20} sx={{ color: '#4caf50' }} />
                </Box>
              )}
            </Box>

            <Alert
              severity={detectedPlate ? 'success' : recognitionPaused ? 'warning' : 'info'}
              variant="outlined"
              sx={{ 
                mt: 'auto', 
                minHeight: 60, 
                display: 'flex', 
                alignItems: 'center' 
              }}
            >
              {recognitionStatus || 'Duy tri camera de nhan dien bien so'}
            </Alert>
          </Paper>
        </Grid>

        <Grid item xs={12} md={6} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Paper sx={{ p: 1.5, borderRadius: 2, flex: 1, display: 'flex', flexDirection: 'column' }}>
                <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
                  <IdentificationCard size={20} style={{ verticalAlign: 'middle', marginRight: 8 }} />
                  Quet the RFID
                </Typography>

            <TextField
              fullWidth
              size="small"
              label="Ma the RFID"
              value={rfidInput}
              onChange={(event) => {
                const nextValue = event.target.value;
                const now = Date.now();
                const nextLength = nextValue.length;
                const previousLength = previousRfidLengthRef.current;
                const delta = nextLength - previousLength;
                const elapsed = now - lastRfidInputAtRef.current;
                const looksLikeScanner = delta > 1 || (nextLength > 0 && elapsed > 0 && elapsed < 35);

                setRfidInput(nextValue);
                setRfidScanned(false);
                setWorkflowTriggered(false);
                setCreatedSessionId('');
                setSessionError(null);
                setRfidInputMode(looksLikeScanner ? 'scan' : 'manual');

                lastRfidInputAtRef.current = now;
                previousRfidLengthRef.current = nextLength;
              }}
              onKeyDown={handleRfidKeyDown}
              placeholder="Quet hoac nhap ma the"
              sx={{ mb: 2 }}
              disabled={captureInProgress || creating || !!createdSessionId}
            />

            <Stack direction="row" spacing={1}>
              <Button
                variant="contained"
                size="small"
                onClick={handleRfidScan}
                disabled={!rfidInput.trim() || captureInProgress || creating || !!createdSessionId}
                startIcon={<IdentificationCard size={16} />}
              >
                Xac nhan the
              </Button>
              <Button
                variant="outlined"
                size="small"
                onClick={() => {
                  setRfidScanned(false);
                  setRfidInput('');
                  setRfidInputMode('manual');
                  setWorkflowTriggered(false);
                  previousRfidLengthRef.current = 0;
                  lastRfidInputAtRef.current = 0;
                }}
                disabled={captureInProgress || creating}
              >
                Xoa RFID
              </Button>
            </Stack>

            <Alert
              severity={rfidScanned ? 'success' : rfidInput.trim() ? 'info' : 'warning'}
              sx={{ 
                mt: 'auto', 
                minHeight: 60, 
                display: 'flex', 
                alignItems: 'center' 
              }}
            >
              {rfidScanned ? (
                <span>
                  RFID <strong>{rfidInput}</strong> da xac nhan. He thong se tu dong tao session.
                </span>
              ) : rfidInput.trim() ? (
                'Dang nhap RFID thu cong. Bam "Xac nhan the" de tiep tuc.'
              ) : (
                'Vui long quet the hoac nhap ma RFID de tiep tuc.'
              )}
            </Alert>
          </Paper>

          <Paper sx={{ p: 1.5, borderRadius: 2, flex: 1, display: 'flex', flexDirection: 'column' }}>
                <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
                  Chon bai xe va cong
                </Typography>
            <TextField
              select
              fullWidth
              size="small"
              label="Bai xe"
              value={selectedLotId}
              onChange={(event) => setSelectedLotId(event.target.value)}
              SelectProps={{ native: true }}
              sx={{ mb: 2 }}
            >
              <option value="">-- Chon bai xe --</option>
              {lots.map((lot) => (
                <option key={lot.lot_id} value={lot.lot_id}>
                  {lot.lotName || lot.lot_id}
                </option>
              ))}
            </TextField>
            <Autocomplete
              fullWidth
              size="small"
              freeSolo
              options={entryGates.map(gate => gate.gateName || (gate.gateID ? String(gate.gateID) : ''))}
              value={selectedGateId}
              onInputChange={(event, newValue) => {
                setSelectedGateId(newValue || '');
              }}
              onChange={(event, newValue) => {
                setSelectedGateId(newValue || '');
              }}
              disabled={!selectedLotId || captureInProgress || creating}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Cong vao"
                  helperText={
                    !selectedLotId
                      ? 'Chon bai xe truoc khi chon cong'
                      : entryGates.length === 0
                      ? 'Bai xe nay chua co cong. Nhap ma thu cong de tiep tuc'
                      : 'Chon hoac nhap ma cong thuoc bai xe dang thao tac'
                  }
                />
              )}
              sx={{ mb: 2 }}
            />
            {selectedLotId && entryGates.length === 0 && (
              <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>
                Bai xe dang chon chua duoc cau hinh cong vao. Ban co the nhap ma thu cong.
              </Alert>
            )}
          </Paper>
        </Grid>

        {/* Row 2: Plate detection + Photos (left) | Status + Alerts + Reset (right) */}
        <Grid item xs={12} md={6} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Paper sx={{ p: 1.5, borderRadius: 2 }}>
            <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
              <CarSimple size={20} style={{ verticalAlign: 'middle', marginRight: 8 }} />
              Bien so nhan dien
            </Typography>

            {detectedPlate ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                {plateCropImage && (
                  <Card sx={{ width: 160, height: 80, flexShrink: 0 }}>
                    <CardMedia
                      component="img"
                      image={plateCropImage}
                      alt="Bien so"
                      sx={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  </Card>
                )}
                <Box>
                  <Typography
                    variant="h4"
                    fontWeight={800}
                    sx={{
                      fontFamily: 'monospace',
                      letterSpacing: 2,
                      backgroundColor: '#fffde7',
                      border: '2px solid #f9a825',
                      borderRadius: 1,
                      px: 2,
                      py: 0.5,
                      display: 'inline-block',
                    }}
                  >
                    {detectedPlate}
                  </Typography>
                  {plateCandidates.filter((plate) => plate !== detectedPlate).length > 0 && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                      Goi y khac: {plateCandidates.filter((plate) => plate !== detectedPlate).join(', ')}
                    </Typography>
                  )}
                </Box>
                <IconButton
                  size="small"
                  color="error"
                  onClick={resetDetection}
                  disabled={captureInProgress || creating || !!createdSessionId}
                >
                  <Trash size={18} />
                </IconButton>
              </Box>
            ) : (
              <Alert severity="info" variant="outlined">
                Camera dang tu dong nhan dien va doi vote xac nhan qua nhieu frame. Neu ket qua nano sai, bam xoa de chuyen sang model full.
              </Alert>
            )}
          </Paper>

          <Paper sx={{ p: 1.5, borderRadius: 2 }}>
            <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
              <Camera size={20} style={{ verticalAlign: 'middle', marginRight: 8 }} />
              Anh da chup ({capturedPhotos.length}/{PHOTO_COUNT})
            </Typography>

            <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
              {Array.from({ length: PHOTO_COUNT }, (_, idx) => (
                <Box
                  key={idx}
                  sx={{
                    flex: 1,
                    aspectRatio: '4 / 3',
                    position: 'relative',
                    backgroundColor: '#f5f5f5',
                    borderRadius: 1,
                    border: capturedPhotos[idx] ? '2px solid #4caf50' : '2px dashed #ccc',
                    overflow: 'hidden',
                  }}
                >
                  {capturedPhotos[idx] ? (
                    <img
                      src={capturedPhotos[idx]}
                      alt={`Anh ${idx + 1}`}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                      }}
                    />
                  ) : (
                    <Box
                      sx={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Typography variant="caption" color="text.disabled">
                        Anh {idx + 1}
                      </Typography>
                    </Box>
                  )}
                </Box>
              ))}
            </Stack>
          </Paper>
        </Grid>

        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 1.5, mb: 2, borderRadius: 2, backgroundColor: '#f8f9fa' }}>
            <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
              Trang thai
            </Typography>
            <Stack spacing={1}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                {detectedPlate ? <CheckCircle size={18} color="#4caf50" weight="fill" /> : <WarningCircle size={18} color="#ff9800" />}
                <Typography variant="body2">Nhan dien: {recognitionStatus}</Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                {rfidScanned ? <CheckCircle size={18} color="#4caf50" weight="fill" /> : <WarningCircle size={18} color="#ff9800" />}
                <Typography variant="body2">RFID: {rfidScanned ? rfidInput : 'Chua quet'}</Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                {capturedPhotos.length === PHOTO_COUNT ? <CheckCircle size={18} color="#4caf50" weight="fill" /> : <WarningCircle size={18} color="#ff9800" />}
                <Typography variant="body2">Anh: {capturedPhotos.length}/{PHOTO_COUNT}</Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                {selectedLotId ? <CheckCircle size={18} color="#4caf50" weight="fill" /> : <WarningCircle size={18} color="#ff9800" />}
                <Typography variant="body2">Bai xe: {selectedLotId || 'Chua chon'}</Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                {createdSessionId ? <CheckCircle size={18} color="#4caf50" weight="fill" /> : <WarningCircle size={18} color="#ff9800" />}
                <Typography variant="body2">Workflow: {workflowStatus}</Typography>
              </Box>
            </Stack>
          </Paper>

          <Box sx={{ minHeight: 56, mb: 1 }}>
            {createdSessionId ? (
              <Alert severity="success">
                Session da tao thanh cong: <strong>{createdSessionId}</strong>
              </Alert>
            ) : sessionError ? (
              <Alert severity="error">
                Loi luu session: <strong>{sessionError}</strong>
              </Alert>
            ) : creating ? (
              <Alert severity="info">
                Da chup xong {PHOTO_COUNT} anh. Dang luu session vao he thong...
              </Alert>
            ) : capturedPhotos.length === PHOTO_COUNT && workflowTriggered ? (
              <Alert severity="info">
                Da chup xong {PHOTO_COUNT} anh. Khoi tao luu...
              </Alert>
            ) : null}
          </Box>

          <Button
            variant="outlined"
            fullWidth
            size="medium"
            onClick={resetForm}
            startIcon={<ArrowClockwise size={18} />}
          >
            Dat lai cho xe moi
          </Button>
        </Grid>
      </Grid>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={() => setSnackbar((state) => ({ ...state, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          onClose={() => setSnackbar((state) => ({ ...state, open: false }))}
          severity={snackbar.severity}
          variant="filled"
          sx={{ width: '100%' }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
