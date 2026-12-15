import { getCurrentWindow } from '@tauri-apps/api/window';
import { applySampleMaterial } from './material';

void applySampleMaterial(getCurrentWindow());
