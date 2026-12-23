// Pintu masuk API di Vercel: semua request /api/* diteruskan ke Express (lihat vercel.json).
// Di laptop file ini tidak dipakai; backend dijalankan lewat backend/src/server.js.
import { createApp } from '../backend/src/app.js';

export default createApp();
