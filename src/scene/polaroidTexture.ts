import * as THREE from 'three';

const W = 320;
const H = 384;

/**
 * Bakes a photo into an instant-film frame (paper border + inner shadow).
 * One texture per photo, shared by every instance of that photo on the tree.
 */
export function makePolaroidTexture(image: CanvasImageSource, paper: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // paper
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);

  // faint warm grain on the paper
  const grain = ctx.createLinearGradient(0, 0, W, H);
  grain.addColorStop(0, 'rgba(255,255,255,0.30)');
  grain.addColorStop(0.5, 'rgba(255,255,255,0)');
  grain.addColorStop(1, 'rgba(120,100,70,0.10)');
  ctx.fillStyle = grain;
  ctx.fillRect(0, 0, W, H);

  const pad = 18;
  const size = W - pad * 2;
  const top = pad;

  // inner shadow around the print
  ctx.save();
  ctx.shadowColor = 'rgba(60,45,25,0.35)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#000';
  ctx.fillRect(pad - 1, top - 1, size + 2, size + 2);
  ctx.restore();

  // cover-crop the source image into the square print area
  const iw = (image as HTMLImageElement).width || size;
  const ih = (image as HTMLImageElement).height || size;
  const side = Math.min(iw, ih);
  const sx = (iw - side) / 2;
  const sy = (ih - side) / 2;
  ctx.drawImage(image, sx, sy, side, side, pad, top, size, size);

  // glossy sheen across the print
  const sheen = ctx.createLinearGradient(pad, top, pad + size, top + size);
  sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
  sheen.addColorStop(0.42, 'rgba(255,255,255,0.02)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(pad, top, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
