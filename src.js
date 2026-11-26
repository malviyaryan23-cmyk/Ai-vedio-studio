
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import RunwayML from '@runwayml/sdk';
import ffmpegPath from 'ffmpeg-static';
import { spawn } from 'node:child_process';
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { nanoid } from 'nanoid';

const app = express();
const PORT = Number(process.env.PORT || 8787);
const ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const MAX_MINUTES = Number(process.env.MAX_MINUTES_PER_JOB || 10);
const MODEL = process.env.RUNWAY_MODEL || 'seedance2_5';

app.use(cors({ origin: ORIGIN.split(',').map(s => s.trim()), credentials: false }));
app.use(express.json({ limit: '2mb' }));
app.use('/outputs', express.static(path.join(os.tmpdir(), 'ai-video-studio-outputs')));

const limiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 3, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'इस IP से अभी बहुत सारे अनुरोध आए हैं। एक घंटे बाद फिर कोशिश करें।' } });
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 7, fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(png|jpeg|webp)$/.test(file.mimetype))
});
const jobs = new Map();

function getClient() {
  if (!process.env.RUNWAYML_API_SECRET) throw new Error('Backend में RUNWAYML_API_SECRET सेट नहीं है।');
  return new RunwayML({ apiKey: process.env.RUNWAYML_API_SECRET });
}
function dataUri(file) {
  return `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
}
function splitPrompt(prompt, count) {
  const clean = prompt.trim().replace(/\s+/g, ' ');
  // Keep a stable story bible in every clip prompt; the numbered beat changes the action.
  return Array.from({ length: count }, (_, i) =>
    `Create scene ${i + 1} of ${count} in one continuous animated film. Maintain exactly the same characters, face design, body proportions, clothing, colors, and visual style throughout. Story and visual direction: ${clean}. Scene beat ${i + 1}: show the next natural moment in the same story, with clear action and cinematic camera movement. No titles, captions, logos, or watermarks.`
  );
}
async function runFfmpeg(args) {
  await new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', d => err += d.toString());
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error(err.slice(-2500) || `FFmpeg exited ${code}`)));
  });
}
async function generateJob(jobId, prompt, minutes, aspect, style, images) {
  const job = jobs.get(jobId);
  const tempDir = path.join(os.tmpdir(), `aivs-${jobId}`);
  const outputDir = path.join(os.tmpdir(), 'ai-video-studio-outputs');
  await mkdir(tempDir, { recursive: true });
  await mkdir(outputDir, { recursive: true });
  const count = minutes * 12; // 5-second clips; total target = requested minutes
  const prompts = splitPrompt(`${style} animation. ${prompt}`, count);
  const client = getClient();
  const clips = [];

  try {
    for (let i = 0; i < count; i++) {
      job.progress = Math.round((i / count) * 95);
      job.status = `सीन ${i + 1}/${count} जनरेट हो रहा है`;
      const common = { model: MODEL, promptText: prompts[i], ratio: aspect === '9:16' ? '720:1280' : '1280:720', duration: 5 };
      let task;
      if (images.length) {
        const img = images[i % images.length];
        task = await client.imageToVideo.create({ ...common, promptImage: dataUri(img) }).waitForTaskOutput();
      } else {
        task = await client.textToVideo.create(common).waitForTaskOutput();
      }
      const url = Array.isArray(task.output) ? task.output[0] : task.output;
      if (typeof url !== 'string' || !url.startsWith('http')) {
        throw new Error(`सीन ${i + 1} का वीडियो URL नहीं मिला। Provider output: ${JSON.stringify(task).slice(0, 600)}`);
      }
      const response = await fetch(url);
      if (!response.ok) throw new Error(`सीन ${i + 1} डाउनलोड नहीं हुआ (HTTP ${response.status})`);
      const buffer = Buffer.from(await response.arrayBuffer());
      const clipPath = path.join(tempDir, `clip-${String(i).padStart(3, '0')}.mp4`);
      await writeFile(clipPath, buffer);
      clips.push(clipPath);
      job.progress = Math.round(((i + 1) / count) * 95);
    }

    job.status = 'सभी सीन जुड़ रहे हैं';
    const listPath = path.join(tempDir, 'concat.txt');
    await writeFile(listPath, clips.map(p => `file '${p.replaceAll("'", "'\\''")}'`).join('\n'));
    const finalName = `${jobId}.mp4`;
    const finalPath = path.join(outputDir, finalName);
    await runFfmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', finalPath]);
    job.status = 'completed';
    job.progress = 100;
    job.videoUrl = `/outputs/${finalName}`;
  } catch (err) {
    job.status = 'failed';
    job.error = err?.message || 'Generation failed';
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

app.get('/api/health', (_req, res) => res.json({ ok: true, providerConfigured: Boolean(process.env.RUNWAYML_API_SECRET) }));
app.post('/api/generate', limiter, upload.array('images', 7), async (req, res) => {
  try {
    const prompt = String(req.body.prompt || '').trim();
    const minutes = Number(req.body.minutes || 1);
    const aspect = req.body.aspect === '9:16' ? '9:16' : '16:9';
    const style = ['3D','2D','Cinematic'].includes(req.body.style) ? req.body.style : '3D';
    if (prompt.length < 12) return res.status(400).json({ error: 'कृपया कम से कम 12 अक्षरों का स्पष्ट प्रॉम्प्ट लिखें।' });
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_MINUTES) return res.status(400).json({ error: `वीडियो अवधि 1 से ${MAX_MINUTES} मिनट के बीच होनी चाहिए।` });
    const images = req.files || [];
    if (images.some(f => !['image/png','image/jpeg','image/webp'].includes(f.mimetype))) return res.status(400).json({ error: 'केवल PNG, JPG या WEBP फोटो अपलोड करें।' });
    if (!process.env.RUNWAYML_API_SECRET) return res.status(503).json({ error: 'AI provider API key सेट नहीं है। सर्वर व्यवस्थापक को RUNWAYML_API_SECRET जोड़ना होगा।' });
    const id = nanoid(12);
    jobs.set(id, { id, status: 'queued', progress: 0, videoUrl: null, error: null });
    res.status(202).json({ jobId: id, status: 'queued', estimatedClips: minutes * 12, note: 'हर सीन लगभग 5 सेकंड का है।' });
    generateJob(id, prompt, minutes, aspect, style, images).catch(err => {
      const j = jobs.get(id); if (j) { j.status = 'failed'; j.error = err.message; }
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Server error' });
  }
});
app.get('/api/jobs/:id', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'Job नहीं मिला या सर्वर रीस्टार्ट हुआ।' });
  res.json(job);
});
app.listen(PORT, () => console.log(`AI Video Studio API listening on http://localhost:${PORT}`));
