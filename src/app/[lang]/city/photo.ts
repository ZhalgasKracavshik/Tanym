/**
 * Снимок города: подпись в углу и «Поделиться» на телефоне или файл на
 * компьютере. Кадр никуда не отправляется, всё делает сам браузер.
 */

const FILE = 'altynjol-city.jpg';

async function sign(shot: Blob, title: string): Promise<Blob> {
  const image = await createImageBitmap(shot);
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const pen = canvas.getContext('2d');
  if (!pen) return shot;
  pen.drawImage(image, 0, 0);
  image.close();
  const size = Math.round(Math.min(canvas.width, canvas.height) * 0.058);
  const font = getComputedStyle(document.body).fontFamily;
  const left = size * 1.1;
  const bottom = canvas.height - size * 1.1;
  pen.fillStyle = '#fff';
  pen.shadowColor = 'rgba(0, 32, 52, 0.55)';
  pen.shadowBlur = size * 0.7;
  pen.textBaseline = 'alphabetic';
  pen.font = `800 ${size}px ${font}`;
  pen.fillText(title, left, bottom - size * 0.95);
  pen.font = `700 ${Math.round(size * 0.52)}px ${font}`;
  pen.fillText('AltynJol', left, bottom);
  return new Promise((done) => canvas.toBlob((signed) => done(signed ?? shot), 'image/jpeg', 0.92));
}

/** `shared` — открылось системное окно «Поделиться», `saved` — файл скачан. */
export async function savePhoto(shot: Blob, title: string): Promise<'shared' | 'saved'> {
  const file = new File([await sign(shot, title)], FILE, { type: 'image/jpeg' });
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (error) {
      // Окно закрыли без выбора: это не сбой. На всё остальное просто скачиваем.
      if (error instanceof DOMException && error.name === 'AbortError') return 'shared';
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = FILE;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'saved';
}
