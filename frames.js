// Sample a user-selected screen recording locally. Only the selected stills leave the tab.
export async function extractFrames(file) {
  const video = document.createElement("video");
  const url = URL.createObjectURL(file);
  const wait = (event) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("Recording timed out. Try a shorter MP4.")),
        12000,
      );
      video["on" + event] = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(Error("This recording could not be read. Try an MP4 or WebM."));
      };
    });
  try {
    video.muted = true;
    const ready = wait("loadeddata");
    video.src = url;
    await ready;
    if (!Number.isFinite(video.duration) || video.duration <= 0)
      throw Error("Use a recording with a known duration.");
    const canvas = document.createElement("canvas"),
      scale = Math.min(1, 900 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d"),
      frames = [];
    for (const fraction of [0.04, 0.26, 0.5, 0.74, 0.96]) {
      const seek = wait("seeked");
      video.currentTime = video.duration * fraction;
      await seek;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      frames.push(canvas.toDataURL("image/jpeg", 0.82));
    }
    return frames;
  } finally {
    URL.revokeObjectURL(url);
  }
}
