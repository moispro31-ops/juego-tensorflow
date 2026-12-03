window.handTracking = {
  detected: false,
  isClosed: false,
  targetX: window.innerWidth * 0.5,
  targetY: window.innerHeight * 0.65,
  opennessRatio: 1
};

function computeHandMetrics(keypoints, canvasWidth, canvasHeight, jointMode) {
  const videoEl = document.getElementById("webcam");
  const vw = videoEl.videoWidth || 640;
  const vh = videoEl.videoHeight || 480;

  const toScreenX = (kp) => (1 - kp.x / vw) * canvasWidth;
  const toScreenY = (kp) => (kp.y / vh) * canvasHeight;

  const wrist = keypoints[0];
  const indexMcp = keypoints[5];
  const pinkyMcp = keypoints[17];

  const palmX = (toScreenX(wrist) + toScreenX(indexMcp) + toScreenX(pinkyMcp)) / 3;
  const palmY = (toScreenY(wrist) + toScreenY(indexMcp) + toScreenY(pinkyMcp)) / 3;

  if (jointMode === "palm_center") {
    window.handTracking.targetX = palmX;
    window.handTracking.targetY = palmY;
  } else {
    const indexTip = keypoints[8];
    window.handTracking.targetX = toScreenX(indexTip);
    window.handTracking.targetY = toScreenY(indexTip);
  }

  const palmScale =
    Math.hypot(toScreenX(wrist) - toScreenX(indexMcp), toScreenY(wrist) - toScreenY(indexMcp)) || 60;

  const tipIndices = [8, 12, 16, 20];
  let avgTipDist = 0;
  for (const idx of tipIndices) {
    avgTipDist += Math.hypot(toScreenX(keypoints[idx]) - palmX, toScreenY(keypoints[idx]) - palmY);
  }
  avgTipDist /= tipIndices.length;

  const ratio = avgTipDist / palmScale;
  window.handTracking.opennessRatio = ratio;

  return ratio < 1.12;
}

async function initTensorFlowHandTracking(onFistTriggered) {
  const videoEl = document.getElementById("webcam");
  const camTag = document.getElementById("cam-tag");
  const startBtn = document.getElementById("start-btn");
  const statusMsg = document.getElementById("status-msg");
  const jointSelect = document.getElementById("joint-select");
  const canvas = document.getElementById("game-canvas");

  try {
    await tf.setBackend("webgl");
    await tf.ready();

    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
      audio: false
    });
    videoEl.srcObject = stream;
    await videoEl.play();

    const model = handPoseDetection.SupportedModels.MediaPipeHands;
    const detector = await handPoseDetection.createDetector(model, {
      runtime: "mediapipe",
      solutionPath: "https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240",
      maxHands: 1,
      modelType: "full"
    });

    async function detectLoop() {
      if (videoEl.readyState >= 2) {
        const hands = await detector.estimateHands(videoEl, { flipHorizontal: false });

        if (hands.length > 0 && hands[0].keypoints) {
          window.handTracking.detected = true;
          const closedNow = computeHandMetrics(
            hands[0].keypoints,
            canvas.width,
            canvas.height,
            jointSelect.value
          );
          const wasClosed = window.handTracking.isClosed;
          window.handTracking.isClosed = closedNow;

          if (closedNow && !wasClosed && typeof onFistTriggered === "function") {
            onFistTriggered();
          }

          camTag.textContent = closedNow ? "Mano: CERRADA (Puño)" : "Mano: ABIERTA";
        } else {
          window.handTracking.detected = false;
          window.handTracking.isClosed = false;
          camTag.textContent = "Sin mano detectada";
        }
      }
      requestAnimationFrame(detectLoop);
    }

    requestAnimationFrame(detectLoop);

    startBtn.disabled = false;
    startBtn.textContent = "Iniciar Partida";
    statusMsg.style.color = "#10b981";
    statusMsg.textContent = `TensorFlow.js (${tf.getBackend()}) y detector de mano listos.`;
  } catch (error) {
    console.error("Error en TensorFlow.js:", error);
    statusMsg.style.color = "#f43f5e";
    statusMsg.textContent =
      "Error al iniciar cámara o modelo TensorFlow.js. Usa Live Server / HTTPS y permite la cámara.";
    startBtn.textContent = "Cámara no disponible";
  }
}
