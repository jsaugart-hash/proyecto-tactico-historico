import type { Vector3 } from 'three';
import type { SampleCollision } from '../../shared/data/plaza-collision.ts';

export function makeMinimap(canvas: HTMLCanvasElement, world: SampleCollision) {
  const map = canvas.getContext('2d')!;
  const background = document.createElement('canvas');
  background.width = canvas.width;
  background.height = canvas.height;
  const base = background.getContext('2d')!;
  const offset = 12;
  const scale = (canvas.width - 2 * offset) / 60;
  const project = (v: number) => offset + (v + 30) * scale;

  base.fillStyle = '#30362b';
  base.fillRect(0, 0, canvas.width, canvas.height);
  base.strokeStyle = '#c9aa6a20';
  for (let i = -30; i <= 30; i += 5) {
    base.beginPath();
    base.moveTo(project(i), project(-30));
    base.lineTo(project(i), project(30));
    base.moveTo(project(-30), project(i));
    base.lineTo(project(30), project(i));
    base.stroke();
  }
  base.strokeStyle = '#b1a47d70';
  base.strokeRect(offset, offset, 60 * scale, 60 * scale);
  base.lineWidth = 1.5;
  for (const { type, box } of world.colliders) {
    if (type !== 'Block') continue;
    const w = (box.max.x - box.min.x) * scale;
    const d = (box.max.z - box.min.z) * scale;
    base.fillStyle = box.max.y >= 3 ? '#867a5e' : '#655e48';
    base.fillRect(project(box.min.x), project(box.min.z), w, d);
    base.strokeStyle = '#1c211b';
    if (w > 4 && d > 4) base.strokeRect(project(box.min.x), project(box.min.z), w, d);
  }

  return (player: Vector3, heading: number) => {
    map.drawImage(background, 0, 0);
    map.save();
    map.translate(project(player.x), project(player.z));
    map.rotate(-heading);
    map.fillStyle = '#f1cc7d';
    map.strokeStyle = '#221b10';
    map.lineWidth = 1.4;
    map.beginPath();
    map.moveTo(0, 7.5);
    map.lineTo(-4.5, -4.5);
    map.lineTo(4.5, -4.5);
    map.closePath();
    map.fill();
    map.stroke();
    map.restore();
  };
}
