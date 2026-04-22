import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import { Readable } from 'stream';

const DRIVE_FOLDER_ID = process.env.DRIVE_FOLDER_ID;
const GOOGLE_API_KEY  = process.env.GOOGLE_API_KEY;
const PORT    = process.env.PORT || 3001;

const app = express();
app.use(cors());

let fileCache = [];

async function fetchFilesFromDrive() {
  const query = `'${DRIVE_FOLDER_ID}' in parents and (name contains '.gltf' or name contains '.glb') and trashed = false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name,size)&key=${GOOGLE_API_KEY}`;
  const response = await fetch(url);
  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error?.message || 'Drive API error');
  }
  const data = await response.json();
  return (data.files || [])
    .filter(f => /\.(gltf|glb)$/i.test(f.name))
    .map(f => ({ name: f.name, path: f.name, size: Number(f.size) || 0, driveId: f.id }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// List .gltf/.glb files from Google Drive
app.get('/api/files', async (_req, res) => {
  try {
    const files = await fetchFilesFromDrive();
    fileCache = files;
    res.json({ files });
  } catch (err) {
    res.status(500).json({ error: err.message, files: [] });
  }
});

// Proxy/stream file from Google Drive by filename
app.get('/gltf-files/:filename', async (req, res) => {
  try {
    if (fileCache.length === 0) {
      fileCache = await fetchFilesFromDrive();
    }

    const entry = fileCache.find(f => f.name === req.params.filename);
    if (!entry) {
      return res.status(404).json({ error: `File not found: ${req.params.filename}` });
    }

    const driveUrl = `https://drive.google.com/uc?export=download&id=${entry.driveId}`;
    const upstream = await fetch(driveUrl);

    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: `Drive returned ${upstream.status}` });
    }

    res.setHeader('Content-Type', 'model/gltf-binary');
    res.setHeader('Access-Control-Allow-Origin', '*');

    Readable.fromWeb(upstream.body).pipe(res);
  } catch (err) {
    console.error('Drive proxy error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, async () => {
  console.log(`API server running on http://localhost:${PORT}`);
  console.log(`Serving glTF files from Google Drive folder: ${DRIVE_FOLDER_ID}`);
  try {
    fileCache = await fetchFilesFromDrive();
    console.log(`Pre-loaded ${fileCache.length} file(s) from Drive`);
  } catch (err) {
    console.error('Failed to pre-load file cache:', err.message);
  }
});
