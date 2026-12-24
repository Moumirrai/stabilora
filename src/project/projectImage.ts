import type { Scene } from '../scene/Scene';
import type { Project } from './project';

const PROJECT_IMAGE_SIZE = 1024;
const WATERMARK_SIZE = 780;
const WATERMARK_OPACITY = 0.3;
const IMAGE_PADDING = 40;
const PROJECT_IMAGE_INSETS = {
  top: 96,
  right: IMAGE_PADDING,
  bottom: 120,
  left: IMAGE_PADDING,
};
const FONT_FAMILY = '"Source Sans 3 Variable", sans-serif';

let logoPromise: Promise<HTMLImageElement> | undefined;

function loadLogo(): Promise<HTMLImageElement> {
  if (!logoPromise) {
    logoPromise = new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not load Stabilora logo'));
      image.src = new URL(
        `${import.meta.env.BASE_URL}stabilora.svg`,
        document.baseURI
      ).href;
    });
    logoPromise.catch(() => {
      logoPromise = undefined;
    });
  }
  return logoPromise;
}

async function loadFonts(): Promise<void> {
  if (!('fonts' in document)) return;
  await Promise.all([
    document.fonts.load(`600 30px ${FONT_FAMILY}`).catch(() => []),
    document.fonts.load(`400 18px ${FONT_FAMILY}`).catch(() => []),
  ]);
}

function fitText(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (context.measureText(text).width <= maxWidth) return text;
  let result = text;
  while (
    result.length > 1 &&
    context.measureText(`${result}…`).width > maxWidth
  ) {
    result = result.slice(0, -1);
  }
  return `${result.trimEnd()}…`;
}

function formatSavedTimestamp(savedAt: string): string {
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
}

export async function createProjectImage(
  scene: Scene,
  project: Pick<Project, 'name' | 'savedAt' | 'model'>
): Promise<Blob> {
  const [screenshot, logo] = await Promise.all([
    scene.capturePng({
      size: PROJECT_IMAGE_SIZE,
      insets: PROJECT_IMAGE_INSETS,
    }),
    loadLogo(),
    loadFonts(),
  ]);
  const modelImage = await createImageBitmap(screenshot);

  const canvas = document.createElement('canvas');
  canvas.width = PROJECT_IMAGE_SIZE;
  canvas.height = PROJECT_IMAGE_SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not create project image canvas');

  try {
    context.drawImage(modelImage, 0, 0, canvas.width, canvas.height);

    const watermarkOffset = (PROJECT_IMAGE_SIZE - WATERMARK_SIZE) / 2;
    context.save();
    context.globalAlpha = WATERMARK_OPACITY;
    context.drawImage(
      logo,
      watermarkOffset,
      watermarkOffset,
      WATERMARK_SIZE,
      WATERMARK_SIZE
    );
    context.restore();

    const foreground = getComputedStyle(document.body).color || '#f5f5f5';
    const maxTextWidth =
      PROJECT_IMAGE_SIZE -
      PROJECT_IMAGE_INSETS.left -
      PROJECT_IMAGE_INSETS.right;

    const badgeSize = 40;
    const badgeX = IMAGE_PADDING;
    const badgeY = IMAGE_PADDING;
    context.fillStyle = '#171717';
    context.beginPath();
    context.roundRect(badgeX, badgeY, badgeSize, badgeSize, 10);
    context.fill();
    context.drawImage(logo, badgeX + 7, badgeY + 7, 26, 26);

    context.fillStyle = foreground;
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    context.font = `600 30px ${FONT_FAMILY}`;
    context.fillText(
      'Stabilora',
      badgeX + badgeSize + 12,
      badgeY + badgeSize / 2
    );

    context.save();
    context.globalAlpha = 0.62;
    context.textAlign = 'right';
    context.font = `600 16px ${FONT_FAMILY}`;
    context.fillText(
      'SAVE FILE · OPEN AT STABILORA.COM',
      PROJECT_IMAGE_SIZE - IMAGE_PADDING,
      badgeY + badgeSize / 2
    );
    context.restore();

    const dateBottom = PROJECT_IMAGE_SIZE - IMAGE_PADDING;
    const dateHeight = 18;
    const nameBottom = dateBottom - dateHeight - 10;
    context.textAlign = 'left';
    context.textBaseline = 'bottom';
    context.font = `600 30px ${FONT_FAMILY}`;
    context.fillText(
      fitText(context, project.name || 'Untitled', maxTextWidth),
      IMAGE_PADDING,
      nameBottom
    );

    const loadCaseCount = project.model.loadCases?.length ?? 0;
    const loadCaseText = `${loadCaseCount} load case${loadCaseCount === 1 ? '' : 's'}`;
    const savedTimestamp = formatSavedTimestamp(project.savedAt);
    const metadata = [loadCaseText, savedTimestamp].filter(Boolean).join(' · ');
    if (metadata) {
      context.save();
      context.globalAlpha = 0.62;
      context.font = `400 ${dateHeight}px ${FONT_FAMILY}`;
      context.fillText(
        fitText(context, metadata, maxTextWidth),
        IMAGE_PADDING,
        dateBottom
      );
      context.restore();
    }
  } finally {
    modelImage.close();
  }

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not encode project image'));
    }, 'image/png');
  });
}
