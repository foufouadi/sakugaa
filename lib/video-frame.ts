import { POST_IMAGE_MAX_BYTES, POST_IMAGE_SIZE } from "@/lib/posts";

/** L'image à l'écran, en JPEG, pour la carte d'un clip proposé. Null si la vidéo n'est pas encore là. */
export async function captureFrame(video: HTMLVideoElement): Promise<Blob | null> {
    const { videoWidth, videoHeight } = video;
    if (!videoWidth || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
    const scale = Math.min(1, POST_IMAGE_SIZE / Math.max(videoWidth, videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(videoWidth * scale);
    canvas.height = Math.round(videoHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.imageSmoothingQuality = 'high';
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.7, 0.5]) {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (blob && blob.size <= POST_IMAGE_MAX_BYTES) return blob;
    }
    return null;
}
