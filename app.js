const modal = document.querySelector("#camera-modal");
const video = document.querySelector("#camera-video");
const cameraPreview = document.querySelector("#camera-preview");
const cameraPlaceholder = document.querySelector("#camera-placeholder");
const captureButton = document.querySelector("#capture-button");
const captureLabel = document.querySelector("#capture-label");
const shutterButton = document.querySelector("#shutter-button");
const shutterLabel = document.querySelector("#shutter-label");
const photoStrip = document.querySelector("#photo-strip");
const photoSide = document.querySelector(".photo-side");
const frameArt = document.querySelector(".frame-art");
const statusTitle = document.querySelector("#status-title");
const statusDetail = document.querySelector("#status-detail");
const stripLabel = document.querySelector("#strip-label");
const photoCaption = document.querySelector("#photo-caption");
const downloadButton = document.querySelector("#download-button");
const retakeButton = document.querySelector("#retake-button");
const inviteButton = document.querySelector("#invite-button");
const friendInput = document.querySelector("#friend-input");
const selfInput = document.querySelector("#self-input");
const toast = document.querySelector("#toast");
const cropModal = document.querySelector("#crop-modal");
const cropViewport = document.querySelector("#crop-viewport");
const cropPreview = document.querySelector("#crop-preview");
const cropZoomInput = document.querySelector("#crop-zoom");
const cropZoomValue = document.querySelector("#crop-zoom-value");
const cropProgress = document.querySelector("#crop-progress");
const confirmCropButton = document.querySelector("#confirm-crop");
const privacyNote = document.querySelector(".privacy-note");
const frameStyleInput = document.querySelector("#frame-style");
const photoFilterInput = document.querySelector("#photo-filter");

const frames = Array.from(photoStrip.querySelectorAll(".photo-row"));
const ownCellMarkup = frames.map((frame) => frame.querySelector(".empty-cell").innerHTML);
const ownPhotos = Array(4).fill(null);
const friendPhotos = Array(4).fill(null);
const inviteParams = new URLSearchParams(window.location.search);
const frameStyles = {
  desktop: { className: "frame-desktop", asset: "assets/frame-01-minimalist.png", width: 543, height: 462, slot: { x: 39, y: 86, width: 469, height: 335, split: 245, rows: [91, 82, 79, 83] } },
  night: { className: "frame-night", asset: "assets/frame-02-dark.png", width: 564, height: 462, slot: { x: 60, y: 85, width: 455, height: 323, split: 226, rows: [94, 83, 78, 68] } },
  pink: { className: "frame-pink", asset: "assets/frame-03-pink.png", width: 546, height: 458, slot: { x: 65, y: 94, width: 430, height: 306, split: 222, rows: [86, 80, 72, 68] } },
  checker: { className: "frame-checker", asset: "assets/frame-04-geometric.png", width: 564, height: 458, slot: { x: 55, y: 85, width: 453, height: 316, split: 236, rows: [88, 81, 75, 72] } },
  roses: { className: "frame-roses", asset: "assets/frame-05-gothic.png", width: 555, height: 470, slot: { x: 64, y: 96, width: 438, height: 307, split: 227, rows: [87, 77, 75, 68] } },
  cloud: { className: "frame-cloud", asset: "assets/frame-06-dreamy.png", width: 564, height: 470, slot: { x: 67, y: 102, width: 442, height: 299, split: 226, rows: [82, 77, 73, 67] } },
};
const frameOutputSize = { width: 1646, height: 2005 };
const frameChoiceButtons = Array.from(document.querySelectorAll(".frame-choice"));
const legacyFrameAliases = { classic: "desktop", rose: "pink", sage: "cloud" };
const photoFilters = {
  original: "none",
  warm: "sepia(.25) saturate(1.2) contrast(1.03)",
  mono: "grayscale(1) contrast(1.05)",
  vintage: "sepia(.2) saturate(.82) contrast(.92) brightness(1.04)",
  film90s: "sepia(.12) saturate(1.25) contrast(1.12) brightness(1.04)",
  disposable: "saturate(1.4) contrast(1.18) brightness(1.08)",
  sepia: "sepia(.72) saturate(.82) contrast(1.06) brightness(1.02)",
};
const requestedFrameStyle = inviteParams.get("frame");
frameStyleInput.value = frameStyles[requestedFrameStyle]
  ? requestedFrameStyle
  : legacyFrameAliases[requestedFrameStyle] || "desktop";
photoFilterInput.value = photoFilters[inviteParams.get("filter")] ? inviteParams.get("filter") : "original";
const isBestieJoin = inviteParams.get("join") === "bestie";
const apiUrl = new URL("./api/invites.php", window.location.href);
let inviteId = inviteParams.get("invite");
let ownerKey = inviteId ? localStorage.getItem(`photobooth-owner:${inviteId}`) : null;
let cameraStream = null;
let currentFrame = 0;
let toastTimer;
let ownStripComplete = false;
let inviteLoaded = !inviteId;
let inviteSyncTimer = null;
let inviteSyncError = "";
let pendingCrop = null;
let cropZoom = 1;
let cropPosition = { x: 0.5, y: 0.5 };
let cropDrag = null;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3200);
}

async function requestInviteApi(method, options = {}) {
  const url = new URL(apiUrl);
  if (options.id) url.searchParams.set("id", options.id);
  let response;
  const maxAttempts = method === "GET" ? 3 : 1;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      response = await fetch(url, {
        method,
        headers: method === "GET" ? undefined : { "Content-Type": "application/json" },
        body: method === "GET" ? undefined : JSON.stringify(options.body || {}),
      });
      break;
    } catch (error) {
      if (attempt === maxAttempts - 1) {
        throw new Error(`Could not connect to the PHP API at ${url.origin}. Keep XAMPP Apache running and open the app from its XAMPP URL.`);
      }
      await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
    }
  }

  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new Error("The PHP API did not return JSON. Open the app through XAMPP Apache and check MySQL setup.");
  }
  if (!response.ok) throw new Error(result.error || "The invite request failed.");
  return result;
}

async function loadInvitePhotos() {
  if (!inviteId) return;
  const invite = await requestInviteApi("GET", { id: inviteId });
  ownPhotos.splice(0, 4, ...invite.hostPhotos);
  friendPhotos.splice(0, 4, ...invite.bestiePhotos);
  ownStripComplete = ownPhotos.every(Boolean);
  inviteLoaded = true;
  renderStrip();
}

function updateInviteAddress(id) {
  const url = new URL(window.location.href);
  url.searchParams.set("invite", id);
  url.searchParams.delete("join");
  window.history.replaceState({}, "", url);
}

async function saveInvitePhoto(side, frame, photo) {
  await requestInviteApi("POST", {
    body: { action: "save-photo", id: inviteId, side, frame, photo, ownerKey: side === "host" ? ownerKey : undefined },
  });
}

async function clearInviteSide(side) {
  await requestInviteApi("POST", {
    body: { action: "clear-side", id: inviteId, side, ownerKey: side === "host" ? ownerKey : undefined },
  });
}

async function refreshInvitePhotos() {
  if (!inviteId) return;
  const invite = await requestInviteApi("GET", { id: inviteId });
  let changed = false;
  invite.bestiePhotos.forEach((photo, index) => {
    if (friendPhotos[index] !== photo) {
      friendPhotos[index] = photo;
      changed = true;
    }
  });
  if (changed) renderStrip();
}

function startInviteSync() {
  if (!inviteId || isBestieJoin || inviteSyncTimer) return;
  inviteSyncTimer = window.setInterval(async () => {
    try {
      await refreshInvitePhotos();
      inviteSyncError = "";
    } catch (error) {
      if (inviteSyncError !== error.message) showToast(error.message);
      inviteSyncError = error.message;
    }
  }, 5000);
}

function initializeSharedInvite() {
  if (!inviteId) {
    if (isBestieJoin) showToast("This invite is missing its photo-sharing code. Ask your bestie to resend the link.");
    return;
  }
  loadInvitePhotos()
    .then(() => startInviteSync())
    .catch((error) => {
      inviteLoaded = false;
      renderStrip();
      showToast(error.message);
    });
}

function showCamera() {
  modal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeCamera() {
  modal.hidden = true;
  document.body.style.overflow = "";
  stopCamera();
}

function stopCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
  }
  video.srcObject = null;
}

function drawPhotoCrop(context, source, width, height, position, zoom, mirror = false) {
  const sourceWidth = source.naturalWidth || source.videoWidth;
  const sourceHeight = source.naturalHeight || source.videoHeight;
  const scale = Math.max(width / sourceWidth, height / sourceHeight) * zoom;
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  const cropX = (sourceWidth - cropWidth) * position.x;
  const cropY = (sourceHeight - cropHeight) * position.y;

  context.clearRect(0, 0, width, height);
  context.save();
  if (mirror) {
    context.translate(width, 0);
    context.scale(-1, 1);
  }
  context.drawImage(source, cropX, cropY, cropWidth, cropHeight, 0, 0, width, height);
  context.restore();
}

function cropPhoto(source, position = { x: 0.5, y: 0.5 }, zoom = 1, mirror = false) {
  const width = 1280;
  const height = 720;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  drawPhotoCrop(context, source, width, height, position, zoom, mirror);
  return canvas.toDataURL("image/jpeg", 0.9);
}

function readImageFiles(files) {
  const imageFiles = Array.from(files).filter((file) => file.type.startsWith("image/"));
  if (!imageFiles.length) {
    showToast("Choose an image file to add to your strip.");
    return Promise.resolve([]);
  }
  return Promise.all(imageFiles.slice(0, 4).map((file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => resolve({ image, src: reader.result });
      image.onerror = () => reject(new Error("That photo couldn't be opened. Please try another one."));
      image.src = reader.result;
    };
    reader.onerror = () => reject(new Error("That photo couldn't be read. Please try another one."));
    reader.readAsDataURL(file);
  })));
}

function updateCropPreview() {
  if (!pendingCrop) return;
  const source = pendingCrop.photos[pendingCrop.index].image;
  const context = cropPreview.getContext("2d");
  drawPhotoCrop(context, source, cropPreview.width, cropPreview.height, cropPosition, cropZoom);
}

function showCropPhoto() {
  cropZoom = 1;
  cropPosition = { x: 0.5, y: 0.5 };
  cropZoomInput.value = "1";
  cropZoomValue.textContent = "1.0×";
  const frameNumber = pendingCrop.frameSlots[pendingCrop.index] + 1;
  cropProgress.textContent = `Photo ${pendingCrop.index + 1} of ${pendingCrop.photos.length} · Frame ${frameNumber}`;
  confirmCropButton.textContent = pendingCrop.index < pendingCrop.photos.length - 1 ? "NEXT PHOTO" : "ADD TO STRIP";
  updateCropPreview();
}

function openCropFlow(photos, destination) {
  if (!photos.length) return;
  const targetPhotos = destination === "friend" ? friendPhotos : ownPhotos;
  const frameSlots = targetPhotos.reduce((slots, photo, index) => {
    if (!photo) slots.push(index);
    return slots;
  }, []);
  if (!frameSlots.length) {
    showToast(destination === "friend" ? "All four bestie frames are full." : "All four frames are full. Retake to start a new strip.");
    return;
  }
  if (photos.length > frameSlots.length) {
    showToast(`Only ${frameSlots.length} frame${frameSlots.length === 1 ? "" : "s"} left. Cropping photos for the open frames.`);
  }
  pendingCrop = {
    photos: photos.slice(0, frameSlots.length),
    frameSlots,
    index: 0,
    destination,
    returnToCamera: !modal.hidden,
  };
  if (pendingCrop.returnToCamera) {
    stopCamera();
    video.hidden = true;
    cameraPlaceholder.hidden = false;
    cameraPreview.hidden = true;
    modal.hidden = true;
  }
  cropModal.hidden = false;
  document.body.style.overflow = "hidden";
  showCropPhoto();
}

function cancelCrop() {
  if (!pendingCrop) return;
  const returnToCamera = pendingCrop.returnToCamera;
  pendingCrop = null;
  cropModal.hidden = true;
  if (returnToCamera) {
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  } else {
    document.body.style.overflow = "";
  }
}

async function applyCurrentCrop() {
  if (!pendingCrop) return;
  const currentCrop = pendingCrop;
  const photo = currentCrop.photos[currentCrop.index];
  const croppedPhoto = cropPhoto(photo.image, cropPosition, cropZoom);
  const targetFrame = currentCrop.frameSlots[currentCrop.index];
  const destination = currentCrop.destination;
  confirmCropButton.disabled = true;
  try {
    if (inviteId) {
      const side = destination === "friend" ? "bestie" : "host";
      await saveInvitePhoto(side, targetFrame + 1, croppedPhoto);
    }
    if (pendingCrop !== currentCrop) return;

    const targetPhotos = destination === "friend" ? friendPhotos : ownPhotos;
    targetPhotos[targetFrame] = croppedPhoto;
    if (destination === "self") ownStripComplete = ownPhotos.every(Boolean);
    renderStrip();

    if (currentCrop.index < currentCrop.photos.length - 1) {
      currentCrop.index += 1;
      showCropPhoto();
      return;
    }

    const { returnToCamera } = currentCrop;
    pendingCrop = null;
    cropModal.hidden = true;
    if (returnToCamera) closeCamera();
    else document.body.style.overflow = "";
    if (destination === "friend") {
      showToast(friendPhotos.every(Boolean) ? "Your bestie’s half is in the picture!" : "Added a photo to your bestie’s next frame.");
    } else {
      showToast(ownStripComplete ? "Your half is ready!" : "Added a photo to the next frame.");
    }
  } catch (error) {
    showToast(error.message);
  } finally {
    confirmCropButton.disabled = false;
  }
}

function renderStrip() {
  frames.forEach((frame, index) => {
    const ownCell = frame.querySelector(".empty-cell");
    const friendCell = frame.querySelector(".friend-cell");
    if (ownPhotos[index]) {
      renderPhotoCell(ownCell, ownPhotos[index], `Your photo, frame ${index + 1}`);
    } else {
      renderPhotoCell(ownCell, null, "", ownCellMarkup[index]);
    }

    const friendPhoto = friendPhotos[index];
    frame.classList.toggle("has-friend-photo", Boolean(friendPhoto));
    if (friendPhoto) {
      renderPhotoCell(friendCell, friendPhoto, `Bestie photo, frame ${index + 1}`);
    } else {
      renderPhotoCell(friendCell, null, "", '<span class="friend-placeholder" aria-hidden="true">?</span>');
    }
  });

  const hasFriend = friendPhotos.some(Boolean);
  const hasInvitePair = Boolean(inviteId) || hasFriend;
  const hostComplete = ownPhotos.every(Boolean);
  const bestieComplete = friendPhotos.every(Boolean);
  const currentUserComplete = isBestieJoin ? bestieComplete : hostComplete;
  ownStripComplete = hostComplete;
  photoSide.classList.toggle("duo", hasInvitePair);
  stripLabel.textContent = hasInvitePair ? "YOUR TWO HALVES" : "YOUR HALF";
  photoCaption.textContent = hasInvitePair
    ? hostComplete && bestieComplete ? "Different places. Same little photo strip." : "Your bestie’s half is in progress."
    : hostComplete ? "Your half is ready to send across the miles." : "Your bestie’s half is waiting right here.";
  if (isBestieJoin) {
    statusTitle.textContent = bestieComplete ? "Your half is ready" : "Make your half";
    statusDetail.textContent = !inviteId
      ? "This invite link is missing its photo-sharing code."
      : !inviteLoaded ? "Loading your bestie’s photos…"
        : bestieComplete ? "Your photos are shared with your bestie." : "Fill all four frames to finish your half.";
  } else {
    statusTitle.textContent = hasInvitePair && bestieComplete ? "Together, in four frames" : hostComplete ? "Your half is ready" : "Make your half";
    statusDetail.textContent = hasInvitePair && bestieComplete ? "The cutest long-distance collab." : hostComplete ? "Send it over to your bestie." : "Fill all four frames to unlock the invite.";
  }
  captureLabel.textContent = currentUserComplete ? "TAKE NEW PHOTOS" : "TAKE YOUR HALF";
  captureButton.disabled = Boolean(inviteId && !inviteLoaded) || (isBestieJoin && !inviteId);
  inviteButton.hidden = isBestieJoin;
  inviteButton.disabled = isBestieJoin || !hostComplete || Boolean(inviteId && !inviteLoaded);
  inviteButton.title = hostComplete ? "Invite your bestie to make their half." : "Fill all four frames to unlock the invite.";
  downloadButton.hidden = isBestieJoin ? !(hostComplete && bestieComplete) : !hostComplete;
  retakeButton.hidden = !currentUserComplete;
  document.querySelector(".friend-upload").hidden = isBestieJoin;
  privacyNote.lastChild.textContent = inviteId
    ? " Photos for this invite are stored in MySQL and shared with its link."
    : " Your photos stay on this device until you create an invite.";
  updateCustomization();
}

function renderPhotoCell(cell, photo, alt, placeholder = "") {
  cell.style.backgroundImage = "";
  if (!photo) {
    cell.classList.remove("has-photo");
    cell.innerHTML = placeholder;
    return;
  }
  const image = document.createElement("img");
  image.className = "frame-photo";
  image.alt = alt;
  image.src = photo;
  image.style.filter = photoFilters[photoFilterInput.value];
  cell.classList.add("has-photo");
  cell.replaceChildren(image);
}

function updateCustomization() {
  const selectedStyle = frameStyleInput.value;
  const selectedFrame = frameStyles[selectedStyle] || frameStyles.desktop;
  photoSide.classList.remove(...Object.values(frameStyles).map((frame) => frame.className));
  photoSide.classList.add(selectedFrame.className);
  frameArt.src = selectedFrame.asset;
  photoSide.style.aspectRatio = `${frameOutputSize.width} / ${frameOutputSize.height}`;
  const { slot } = selectedFrame;
  photoSide.style.setProperty("--slot-left", `${slot.x / selectedFrame.width * 100}%`);
  photoSide.style.setProperty("--slot-top", `${slot.y / selectedFrame.height * 100}%`);
  photoSide.style.setProperty("--slot-width", `${slot.width / selectedFrame.width * 100}%`);
  photoSide.style.setProperty("--slot-height", `${slot.height / selectedFrame.height * 100}%`);
  photoSide.style.setProperty("--slot-split", `${slot.split / slot.width * 100}%`);
  photoSide.style.setProperty("--slot-rows", slot.rows.map((height) => `${height / slot.height * 100}%`).join(" "));
  frameChoiceButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.frameStyle === selectedStyle));
  });
  photoSide.querySelectorAll(".frame-photo").forEach((image) => {
    image.style.filter = photoFilters[photoFilterInput.value];
  });
  video.style.filter = photoFilters[photoFilterInput.value];
  cameraPreview.style.filter = photoFilters[photoFilterInput.value];
  cropPreview.style.filter = photoFilters[photoFilterInput.value];
}

function saveCustomizationToAddress() {
  const url = new URL(window.location.href);
  url.searchParams.set("frame", frameStyleInput.value);
  url.searchParams.set("filter", photoFilterInput.value);
  window.history.replaceState({}, "", url);
}

frameStyleInput.addEventListener("change", () => {
  updateCustomization();
  saveCustomizationToAddress();
});
frameChoiceButtons.forEach((button) => {
  button.addEventListener("click", () => {
    frameStyleInput.value = button.dataset.frameStyle;
    frameStyleInput.dispatchEvent(new Event("change"));
  });
});
photoFilterInput.addEventListener("change", () => {
  updateCustomization();
  saveCustomizationToAddress();
});

async function startCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    cameraPlaceholder.querySelector("b").textContent = "Camera needs a secure connection";
    cameraPlaceholder.querySelector("small").textContent = "Use localhost or upload a photo instead.";
    showToast("Camera access needs HTTPS or localhost. You can upload photos instead.");
    return;
  }
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
    video.srcObject = cameraStream;
    await video.play();
    video.hidden = false;
    cameraPreview.hidden = true;
    cameraPlaceholder.hidden = true;
    shutterLabel.textContent = "TAKE FRAME 1";
    document.querySelector("#camera-subtitle").textContent = "Find your light, then tap for each of your four frames.";
  } catch (error) {
    const message = error.name === "NotAllowedError"
      ? "Camera permission was denied. Allow access in your browser, or upload photos."
      : "Couldn't open the camera. Try uploading photos instead.";
    cameraPlaceholder.querySelector("b").textContent = "We couldn’t open your camera";
    cameraPlaceholder.querySelector("small").textContent = "Upload a photo instead, or check your browser permissions.";
    showToast(message);
  }
}

async function takeFrame() {
  if (!cameraStream || !video.videoWidth) return;
  const side = isBestieJoin ? "bestie" : "host";
  const targetPhotos = isBestieJoin ? friendPhotos : ownPhotos;
  const photo = cropPhoto(video, { x: 0.5, y: 0.5 }, 1, true);
  if (inviteId) {
    try {
      await saveInvitePhoto(side, currentFrame + 1, photo);
    } catch (error) {
      showToast(error.message);
      return;
    }
  }
  targetPhotos[currentFrame] = photo;
  currentFrame += 1;
  ownStripComplete = ownPhotos.every(Boolean);
  renderStrip();
  document.querySelector("#camera-progress").textContent = currentFrame < 4 ? `Frame ${currentFrame + 1} of 4` : "All four frames are ready!";
  if (currentFrame < 4) {
    shutterLabel.textContent = `TAKE FRAME ${currentFrame + 1}`;
    return;
  }
  stopCamera();
  closeCamera();
  showToast(isBestieJoin ? "Your photos are saved to the shared strip!" : "Your half is ready! Send the invite across the miles.");
}

captureButton.addEventListener("click", () => {
  currentFrame = 0;
  showCamera();
  shutterLabel.textContent = "OPEN CAMERA";
  cameraPlaceholder.hidden = false;
  video.hidden = true;
  cameraPreview.hidden = true;
  document.querySelector("#camera-progress").textContent = "Frame 1 of 4";
  startCamera();
});

shutterButton.addEventListener("click", () => {
  if (cameraStream) takeFrame();
  else startCamera();
});

document.querySelector("#close-camera").addEventListener("click", closeCamera);
modal.addEventListener("click", (event) => {
  if (event.target === modal) closeCamera();
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (!cropModal.hidden) cancelCrop();
  else if (!modal.hidden) closeCamera();
});

cropZoomInput.addEventListener("input", () => {
  cropZoom = Number(cropZoomInput.value);
  cropZoomValue.textContent = `${cropZoom.toFixed(1)}×`;
  updateCropPreview();
});
cropViewport.addEventListener("pointerdown", (event) => {
  if (!pendingCrop) return;
  cropDrag = { x: event.clientX, y: event.clientY };
  cropViewport.setPointerCapture(event.pointerId);
});
cropViewport.addEventListener("pointermove", (event) => {
  if (!cropDrag || !pendingCrop) return;
  const source = pendingCrop.photos[pendingCrop.index].image;
  const scale = Math.max(
    cropViewport.clientWidth / source.naturalWidth,
    cropViewport.clientHeight / source.naturalHeight,
  ) * cropZoom;
  const overflowX = Math.max(0, source.naturalWidth * scale - cropViewport.clientWidth);
  const overflowY = Math.max(0, source.naturalHeight * scale - cropViewport.clientHeight);
  if (overflowX) cropPosition.x = Math.min(1, Math.max(0, cropPosition.x - (event.clientX - cropDrag.x) / overflowX));
  if (overflowY) cropPosition.y = Math.min(1, Math.max(0, cropPosition.y - (event.clientY - cropDrag.y) / overflowY));
  cropDrag = { x: event.clientX, y: event.clientY };
  updateCropPreview();
});
cropViewport.addEventListener("pointerup", () => { cropDrag = null; });
cropViewport.addEventListener("pointercancel", () => { cropDrag = null; });
confirmCropButton.addEventListener("click", applyCurrentCrop);
document.querySelector("#cancel-crop").addEventListener("click", cancelCrop);
document.querySelector("#close-crop").addEventListener("click", cancelCrop);
cropModal.addEventListener("click", (event) => {
  if (event.target === cropModal) cancelCrop();
});

retakeButton.addEventListener("click", async () => {
  const targetPhotos = isBestieJoin ? friendPhotos : ownPhotos;
  if (inviteId) {
    try {
      await clearInviteSide(isBestieJoin ? "bestie" : "host");
    } catch (error) {
      showToast(error.message);
      return;
    }
  }
  targetPhotos.fill(null);
  ownStripComplete = ownPhotos.every(Boolean);
  renderStrip();
  currentFrame = 0;
  showCamera();
  cameraPlaceholder.hidden = false;
  video.hidden = true;
  cameraPreview.hidden = true;
  shutterLabel.textContent = "OPEN CAMERA";
  document.querySelector("#camera-progress").textContent = "Frame 1 of 4";
  startCamera();
});

friendInput.addEventListener("change", async (event) => {
  try {
    const images = await readImageFiles(event.target.files);
    openCropFlow(images, "friend");
  } catch (error) {
    showToast(error.message);
  } finally {
    event.target.value = "";
  }
});

selfInput.addEventListener("change", async (event) => {
  try {
    const images = await readImageFiles(event.target.files);
    openCropFlow(images, isBestieJoin ? "friend" : "self");
  } catch (error) {
    showToast(error.message);
  } finally {
    event.target.value = "";
  }
});

inviteButton.addEventListener("click", async () => {
  if (!ownStripComplete) {
    showToast("Fill all four frames to unlock your bestie invite.");
    return;
  }
  try {
    if (inviteId) {
      await requestInviteApi("POST", {
        body: { action: "replace-host-photos", id: inviteId, ownerKey, photos: ownPhotos },
      });
    } else {
      const invite = await requestInviteApi("POST", {
        body: { action: "create", photos: ownPhotos },
      });
      inviteId = invite.id;
      ownerKey = invite.ownerKey;
      localStorage.setItem(`photobooth-owner:${inviteId}`, ownerKey);
      inviteLoaded = true;
      updateInviteAddress(inviteId);
      renderStrip();
      startInviteSync();
    }

    const inviteUrl = new URL(window.location.href);
    inviteUrl.searchParams.set("invite", inviteId);
    inviteUrl.searchParams.set("join", "bestie");
    const shareData = {
      title: "half & half — a little photo booth for two",
      text: "I made my half of our long-distance photo booth. Come make yours!",
      url: inviteUrl.toString(),
    };
    if (navigator.share) await navigator.share(shareData);
    else {
      await navigator.clipboard.writeText(`${shareData.text} ${shareData.url}`);
      showToast("Invite copied! Send it to your bestie.");
    }
  } catch (error) {
    if (error.name !== "AbortError") showToast(error.message);
  }
});

function loadFrameCanvasImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("A frame image could not be loaded. Please reload and try again."));
    image.src = source;
  });
}

async function downloadSelectedFrame() {
  const selectedFrame = frameStyles[frameStyleInput.value] || frameStyles.desktop;
  const frameImage = await loadFrameCanvasImage(selectedFrame.asset);
  const ownImages = await Promise.all(ownPhotos.map((photo) => photo ? loadFrameCanvasImage(photo) : null));
  const friendImages = await Promise.all(friendPhotos.map((photo) => photo ? loadFrameCanvasImage(photo) : null));
  const canvas = document.createElement("canvas");
  canvas.width = frameOutputSize.width;
  canvas.height = frameOutputSize.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser could not prepare the frame download.");
  context.scale(frameOutputSize.width / selectedFrame.width, frameOutputSize.height / selectedFrame.height);
  context.drawImage(frameImage, 0, 0, selectedFrame.width, selectedFrame.height);

  const { slot } = selectedFrame;
  let rowY = slot.y;
  const drawPhoto = (image, x, y, width, height) => {
    if (!image) return;
    const coverScale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const drawnWidth = image.naturalWidth * coverScale;
    const drawnHeight = image.naturalHeight * coverScale;
    context.save();
    context.beginPath();
    context.rect(x, y, width, height);
    context.clip();
    context.filter = photoFilters[photoFilterInput.value];
    context.drawImage(image, x + (width - drawnWidth) / 2, y + (height - drawnHeight) / 2, drawnWidth, drawnHeight);
    context.restore();
  };

  slot.rows.forEach((rowHeight, index) => {
    const ownImage = ownImages[index];
    const friendImage = friendImages[index];
    drawPhoto(ownImage, slot.x, rowY, slot.split, rowHeight);
    drawPhoto(friendImage, slot.x + slot.split, rowY, slot.width - slot.split, rowHeight);
    if (friendImage) {
      context.fillStyle = "#fff";
      context.font = "14px Arial";
      context.textAlign = "right";
      context.textBaseline = "bottom";
      context.fillText(String(index + 1).padStart(2, "0"), slot.x + slot.width - 8, rowY + rowHeight - 7);
    }
    rowY += rowHeight;
  });

  const link = document.createElement("a");
  link.download = "half-and-half-photo-frame.png";
  link.href = canvas.toDataURL("image/png");
  document.body.append(link);
  link.click();
  link.remove();
  showToast("Your photo frame is downloaded and ready to share!");
}

downloadButton.addEventListener("click", async (event) => {
  event.stopImmediatePropagation();
  try {
    await downloadSelectedFrame();
  } catch (error) {
    showToast(error.message);
  }
}, true);

downloadButton.addEventListener("click", () => {
  const canvas = document.createElement("canvas");
  const hasInvitePair = Boolean(inviteId) || friendPhotos.some(Boolean);
  const selectedStyle = frameStyleInput.value;
  const selectedFrame = frameStyles[selectedStyle] || frameStyles.desktop;
  const photoWidth = 680;
  const photoHeight = 190;
  const columnGap = 6;
  const rowGap = hasInvitePair ? 6 : 8;
  const stripPadding = 14;
  const cardPaddingX = 76;
  const cardTopPadding = 80;
  const headingHeight = 80;
  const footerHeight = 80;
  const cardBottomPadding = 58;
  const stripWidth = photoWidth * 2 + columnGap + stripPadding * 2;
  const stripHeight = photoHeight * 4 + rowGap * 3 + stripPadding * 2;
  const cardWidth = stripWidth + cardPaddingX * 2;
  const cardHeight = cardTopPadding + headingHeight + stripHeight + footerHeight + cardBottomPadding;
  const cardX = 50;
  const cardY = 44;
  canvas.width = cardX * 2 + cardWidth;
  canvas.height = cardY * 2 + cardHeight;
  const context = canvas.getContext("2d");
  const makeFrameFill = () => {
    let fill = selectedFrame.outer;
    if (selectedStyle === "pink" || selectedStyle === "checker") {
      const tile = document.createElement("canvas");
      tile.width = selectedStyle === "pink" ? 24 : 20;
      tile.height = tile.width;
      const tileContext = tile.getContext("2d");
      tileContext.fillStyle = selectedFrame.outer;
      tileContext.fillRect(0, 0, tile.width, tile.height);
      if (selectedStyle === "pink") {
        tileContext.fillStyle = "rgba(226,121,145,.28)";
        tileContext.fillRect(0, 0, 12, 12);
        tileContext.fillRect(12, 12, 12, 12);
      } else {
        tileContext.fillStyle = "#252326";
        tileContext.fillRect(0, 0, 10, 10);
        tileContext.fillRect(10, 10, 10, 10);
      }
      fill = context.createPattern(tile, "repeat") || selectedFrame.outer;
    } else if (selectedStyle === "night" || selectedStyle === "roses") {
      const gradient = context.createLinearGradient(0, cardY, canvas.width, canvas.height);
      gradient.addColorStop(0, selectedStyle === "night" ? "#393235" : "#392c2d");
      gradient.addColorStop(0.55, selectedFrame.outer);
      gradient.addColorStop(1, selectedStyle === "night" ? "#171516" : "#181415");
      fill = gradient;
    } else if (selectedStyle === "cloud") {
      const gradient = context.createLinearGradient(0, cardY, 0, cardY + cardHeight);
      gradient.addColorStop(0, "#eaf3ff");
      gradient.addColorStop(0.5, "#f7faff");
      gradient.addColorStop(1, "#deebff");
      fill = gradient;
    } else if (selectedStyle === "desktop") {
      const gradient = context.createLinearGradient(0, cardY, 0, cardY + cardHeight);
      gradient.addColorStop(0, "#dedcdd");
      gradient.addColorStop(0.25, "#f7f6f5");
      gradient.addColorStop(1, "#e7e5e5");
      fill = gradient;
    }
    return fill;
  };
  const frameFill = makeFrameFill();
  const roundedPath = (x, y, width, height, radius) => {
    const r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.lineTo(x + width - r, y);
    context.quadraticCurveTo(x + width, y, x + width, y + r);
    context.lineTo(x + width, y + height - r);
    context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    context.lineTo(x + r, y + height);
    context.quadraticCurveTo(x, y + height, x, y + height - r);
    context.lineTo(x, y + r);
    context.quadraticCurveTo(x, y, x + r, y);
    context.closePath();
  };
  context.fillStyle = "#f5f2eb";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.save();
  context.shadowColor = "rgba(52,43,33,.2)";
  context.shadowBlur = 32;
  context.shadowOffsetY = 14;
  roundedPath(cardX, cardY, cardWidth, cardHeight, selectedStyle === "cloud" ? 44 : 24);
  context.fillStyle = frameFill;
  context.fill();
  context.restore();

  const drawSymbol = (symbol, x, y, size, color, font = "Arial") => {
    context.fillStyle = color;
    context.font = `${size}px ${font}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(symbol, x, y);
  };
  const drawTape = (x, y, angle, color) => {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.fillStyle = color;
    context.fillRect(-120, -28, 240, 56);
    context.restore();
  };
  const drawCheckerCorner = (x, y, directionX, directionY) => {
    const square = 11;
    for (let row = 0; row < 5; row += 1) {
      for (let column = 0; column < 5; column += 1) {
        if ((row + column) % 2 === 0) {
          context.fillStyle = "#242326";
          context.fillRect(x + directionX * column * square, y + directionY * row * square, square, square);
        }
      }
    }
  };
  const drawBow = (x, y, scale = 1) => {
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    context.fillStyle = "#d87989";
    context.strokeStyle = "#a94358";
    context.lineWidth = 3;
    context.beginPath();
    context.ellipse(-22, -9, 23, 15, -0.5, 0, Math.PI * 2);
    context.ellipse(22, -9, 23, 15, 0.5, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.beginPath();
    context.moveTo(-5, 2);
    context.lineTo(-15, 34);
    context.lineTo(-2, 28);
    context.lineTo(1, 41);
    context.lineTo(8, 3);
    context.closePath();
    context.moveTo(6, 2);
    context.lineTo(22, 32);
    context.lineTo(24, 19);
    context.lineTo(36, 24);
    context.lineTo(13, 0);
    context.closePath();
    context.fill();
    context.stroke();
    context.fillStyle = "#b64c63";
    context.beginPath();
    context.arc(0, -6, 9, 0, Math.PI * 2);
    context.fill();
    context.restore();
  };
  const drawRose = (x, y, scale = 1) => {
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    context.fillStyle = "#34453a";
    context.beginPath();
    context.ellipse(-20, 25, 16, 7, -0.6, 0, Math.PI * 2);
    context.ellipse(18, 30, 17, 7, 0.6, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#6b2028";
    for (let petal = 0; petal < 9; petal += 1) {
      const angle = petal * Math.PI * 2 / 9;
      context.beginPath();
      context.ellipse(Math.cos(angle) * 13, Math.sin(angle) * 13, 12, 9, angle, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = "#a63d43";
    context.beginPath();
    context.arc(0, 0, 9, 0, Math.PI * 2);
    context.fill();
    context.restore();
  };
  const drawCloud = (x, y, scale = 1) => {
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    context.beginPath();
    context.arc(-24, 4, 17, Math.PI * 0.5, Math.PI * 1.5);
    context.arc(-7, -8, 23, Math.PI, 0);
    context.arc(16, 0, 18, Math.PI, 0);
    context.arc(32, 7, 13, Math.PI * 1.5, Math.PI * 0.5);
    context.closePath();
    context.fillStyle = "#fff";
    context.fill();
    context.lineWidth = 3;
    context.strokeStyle = "#91afe7";
    context.stroke();
    context.restore();
  };
  const drawStar = (x, y, radius, color) => {
    context.save();
    context.translate(x, y);
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(0, -radius);
    context.lineTo(radius * .16, -radius * .16);
    context.lineTo(radius, 0);
    context.lineTo(radius * .16, radius * .16);
    context.lineTo(0, radius);
    context.lineTo(-radius * .16, radius * .16);
    context.lineTo(-radius, 0);
    context.lineTo(-radius * .16, -radius * .16);
    context.closePath();
    context.fill();
    context.restore();
  };

  context.lineWidth = selectedStyle === "night" || selectedStyle === "roses" ? 8 : 4;
  context.strokeStyle = selectedStyle === "night" ? "#554c4f"
    : selectedStyle === "pink" ? "#ed9eae"
      : selectedStyle === "checker" ? "#252326"
        : selectedStyle === "roses" ? "#76585a"
          : selectedStyle === "cloud" ? "#91afe7" : "#292729";
  roundedPath(cardX + 3, cardY + 3, cardWidth - 6, cardHeight - 6, selectedStyle === "cloud" ? 42 : 22);
  context.stroke();

  if (selectedStyle === "desktop") {
    ["#d95151", "#e0b549", "#5f9a4c"].forEach((color, index) => {
      context.beginPath();
      context.fillStyle = color;
      context.arc(cardX + 29 + index * 36, cardY + 32, 13, 0, Math.PI * 2);
      context.fill();
    });
    drawStar(cardX + cardWidth - 28, cardY + 35, 29, "#252426");
    drawStar(cardX + 18, cardY + cardHeight * .42, 23, "#252426");
    drawStar(cardX + cardWidth - 20, cardY + cardHeight - 24, 29, "#252426");
    context.save();
    context.translate(cardX + 36, cardY + cardHeight - 45);
    context.fillStyle = "#fff";
    context.strokeStyle = "#161616";
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(0, 68);
    context.lineTo(16, 52);
    context.lineTo(27, 77);
    context.lineTo(39, 72);
    context.lineTo(28, 47);
    context.lineTo(51, 45);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  } else if (selectedStyle === "night") {
    drawTape(cardX + cardWidth - 174, cardY + 18, .16, "rgba(232,228,228,.8)");
    drawTape(cardX + 174, cardY + cardHeight - 12, -.12, "rgba(232,228,228,.66)");
    drawStar(cardX + 32, cardY + 32, 22, "#f1e9e9");
    drawStar(cardX + 25, cardY + cardHeight * .48, 23, "#f1e9e9");
    drawStar(cardX + cardWidth - 19, cardY + cardHeight - 30, 27, "#f1e9e9");
    drawSymbol("♡", cardX + 24, cardY + cardHeight * .63, 54, "#ece5e5");
  } else if (selectedStyle === "pink") {
    drawBow(cardX + 90, cardY + 35, 1.1);
    drawSymbol("♥", cardX + 28, cardY + cardHeight * .46, 48, "#b94c63");
    drawSymbol("♥", cardX + cardWidth - 32, cardY + cardHeight - 30, 64, "#b94c63");
    context.strokeStyle = "#ec9eaf";
    context.lineWidth = 9;
    context.setLineDash([2, 8]);
    roundedPath(cardX + 14, cardY + 14, cardWidth - 28, cardHeight - 28, 16);
    context.stroke();
    context.setLineDash([]);
  } else if (selectedStyle === "checker") {
    drawCheckerCorner(cardX + 5, cardY + 5, 1, 1);
    drawCheckerCorner(cardX + cardWidth - 60, cardY + 5, -1, 1);
    drawCheckerCorner(cardX + 5, cardY + cardHeight - 60, 1, -1);
    drawCheckerCorner(cardX + cardWidth - 60, cardY + cardHeight - 60, -1, -1);
    drawStar(cardX + cardWidth - 23, cardY + cardHeight * .55, 17, "#252326");
  } else if (selectedStyle === "roses") {
    drawSymbol("୨୧", cardX + 72, cardY + 32, 52, "#5e1820", "Georgia");
    drawRose(cardX + 20, cardY + 26, 1.05);
    drawRose(cardX + cardWidth - 22, cardY + 30, 1.05);
    drawRose(cardX + 24, cardY + cardHeight - 25, 1.08);
    drawRose(cardX + cardWidth - 22, cardY + cardHeight - 25, 1.08);
    drawSymbol("✦", cardX + cardWidth * .42, cardY + cardHeight - 25, 29, "#d8c6c1");
    drawSymbol("✦", cardX + 48, cardY + cardHeight * .67, 25, "#d8c6c1");
  } else if (selectedStyle === "cloud") {
    drawCloud(cardX + 62, cardY + 14, .8);
    drawCloud(cardX + cardWidth - 56, cardY + cardHeight - 8, .83);
    drawSymbol("ฅ^•ﻌ•^ฅ", cardX + cardWidth - 95, cardY + 33, 22, "#315189");
    drawStar(cardX + 25, cardY + cardHeight * .53, 18, "#7ca2e2");
    drawStar(cardX + cardWidth - 25, cardY + cardHeight * .83, 24, "#7ca2e2");
  }

  const stripX = cardX + cardPaddingX;
  const stripY = cardY + cardTopPadding + headingHeight;
  const firstPhotoX = stripX + stripPadding;
  const secondPhotoX = firstPhotoX + photoWidth + columnGap;

  context.fillStyle = selectedFrame.text;
  context.font = "700 13px Arial";
  context.textAlign = "left";
  context.fillText(stripLabel.textContent, stripX + 3, cardY + cardTopPadding + 17);
  context.font = "700 12px Arial";
  context.textAlign = "right";
  context.fillStyle = selectedFrame.count;
  context.fillText("01 — 04", stripX + stripWidth - 3, cardY + cardTopPadding + 17);

  context.fillStyle = selectedFrame.mat;
  context.fillRect(stripX, stripY, stripWidth, stripHeight);

  const drawPhotoLabel = (label, x, y) => {
    context.save();
    context.font = "600 21px Arial";
    context.textAlign = "left";
    context.textBaseline = "top";
    const textWidth = context.measureText(label).width;
    context.fillStyle = "rgba(244,242,242,.6)";
    context.fillRect(x + 10, y + 9, textWidth + 12, 31);
    context.fillStyle = "#1d1b1c";
    context.fillText(label, x + 16, y + 14);
    context.restore();
  };
  const drawPhoto = (src, x, y, isFriend, label = "") => new Promise((resolve) => {
    if (!src) {
      context.fillStyle = isFriend ? "#151414" : "#d7d5d5";
      context.fillRect(x, y, photoWidth, photoHeight);
      if (isFriend) {
        context.fillStyle = "#6a655e";
        context.font = "58px Georgia";
        context.textAlign = "center";
        context.fillText("?", x + photoWidth / 2, y + photoHeight / 2 + 20);
      } else {
        drawSymbol("☻", x + photoWidth * .72, y + photoHeight / 2, 70, "#343234");
      }
      if (label) drawPhotoLabel(label, x, y);
      resolve();
      return;
    }
    const image = new Image();
    image.onload = () => {
      const scale = Math.max(photoWidth / image.width, photoHeight / image.height);
      const drawnWidth = image.width * scale;
      const drawnHeight = image.height * scale;
      context.save();
      context.beginPath();
      context.rect(x, y, photoWidth, photoHeight);
      context.clip();
      context.filter = photoFilters[photoFilterInput.value];
      context.drawImage(
        image,
        x + (photoWidth - drawnWidth) / 2,
        y + (photoHeight - drawnHeight) / 2,
        drawnWidth,
        drawnHeight,
      );
      context.restore();
      if (label) drawPhotoLabel(label, x, y);
      resolve();
    };
    image.onerror = resolve;
    image.src = src;
  });

  const drawTasks = [];
  for (let index = 0; index < 4; index += 1) {
    const y = stripY + stripPadding + index * (photoHeight + rowGap);
    drawTasks.push(drawPhoto(ownPhotos[index], firstPhotoX, y, false, ownFrameLabels[index]));
    drawTasks.push(drawPhoto(friendPhotos[index], secondPhotoX, y, true));
    context.fillStyle = "rgba(255,255,255,.65)";
    context.font = "12px Arial";
    context.textAlign = "right";
    context.fillText(String(index + 1).padStart(2, "0"), stripX + stripWidth - stripPadding - 7, y + photoHeight - 8);
  }
  Promise.all(drawTasks).then(() => {
    context.font = "700 11px Arial";
    context.textAlign = "center";
    context.fillStyle = selectedFrame.text;
    context.fillText("✦ MADE APART, KEPT TOGETHER ✦", cardX + cardWidth / 2, stripY + stripHeight + 30);
    const link = document.createElement("a");
    link.download = "half-and-half-photo-frame.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
    showToast("Your photo frame is downloaded and ready to share!");
  });
});

renderStrip();

if (isBestieJoin) {
  document.querySelector("#headline").innerHTML = "Your turn<br>to join<span class=\"period\">.</span>";
  document.querySelector("#camera-subtitle").textContent = "A little camera permission, then four quick snaps.";
}

initializeSharedInvite();
