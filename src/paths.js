// Căi spre folderele proiectului, corecte pe Windows, Mac și Linux.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PUBLIC_DIR = path.join(ROOT, 'public');
export const DATA_DIR = path.join(ROOT, 'data');
export const VOICE_DIR = path.join(PUBLIC_DIR, 'voice');
export const MANIFEST_FILE = path.join(ROOT, 'voice', 'manifest.json');
export const TODO_FILE = path.join(ROOT, 'voice', 'todo.json');
