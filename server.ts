import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseClientConfig {
  apiKey: string;
  projectId: string;
}

function loadFirebaseConfig(): FirebaseClientConfig | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, 'utf-8');
      return JSON.parse(raw) as FirebaseClientConfig;
    }
  } catch (err) {
    console.error('Gagal membaca firebase-applet-config.json:', err);
  }
  return null;
}

const firebaseConfig = loadFirebaseConfig();

async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string; email: string; emailVerified: boolean } | null> {
  if (!firebaseConfig?.apiKey || !idToken) {
    return null;
  }
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!response.ok) {
    return null;
  }
  const data = (await response.json()) as {
    users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
  };
  const user = data.users?.[0];
  if (!user?.localId || !user?.email || !user.emailVerified) {
    return null;
  }
  return {
    uid: user.localId,
    email: user.email,
    emailVerified: Boolean(user.emailVerified),
  };
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '100kb' }));

  app.post('/api/auto-label', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Autentikasi diperlukan untuk menggunakan fitur label AI.' });
        return;
      }

      const idToken = authHeader.slice(7).trim();
      const verifiedUser = await verifyFirebaseIdToken(idToken);
      if (!verifiedUser) {
        res.status(403).json({ error: 'Token pengguna tidak valid atau email belum terverifikasi.' });
        return;
      }
      if (verifiedUser.email.toLowerCase() !== 'bayusetiadji60@guru.smp.belajar.id') {
        res.status(403).json({ error: 'Akses fitur ini hanya untuk akun administrator utama.' });
        return;
      }

      const body = req.body as { title?: unknown; description?: unknown; category?: unknown };
      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 160) : '';
      const description = typeof body.description === 'string' ? body.description.trim().slice(0, 1000) : '';
      const category = typeof body.category === 'string' ? body.category.trim().slice(0, 60) : '';

      if (!title || title.length < 2) {
        res.status(400).json({ error: 'Judul karya minimal 2 karakter diperlukan untuk analisis label AI.' });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(503).json({
          error: 'GEMINI_API_KEY belum dikonfigurasi pada server. Gunakan deteksi kata kunci otomatis atau atur kunci di Settings > Secrets.',
        });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = [
        'Analisis karya Media Pembelajaran Interaktif (MPI) berikut dan hasilkan 3 sampai 5 label/tag singkat dalam Bahasa Indonesia.',
        'Label harus ringkas (1-2 kata per label, tanpa tanda pagar #), relevan untuk guru & siswa (misalnya jenjang pendidikan seperti SD/SMP/SMA, format seperti Simulasi, Kuis Interaktif, Game Edukasi, Animasi, Eksperimen Virtual, atau topik spesifik).',
        `Judul: ${title}`,
        `Kategori: ${category || 'Umum'}`,
        `Deskripsi: ${description || 'Tidak ada deskripsi tambahan'}`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Anda adalah kurator teknologi pendidikan Indonesia yang menyusun taksonomi ringkas untuk katalog Media Pembelajaran Interaktif.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              labels: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Daftar 3 hingga 5 label singkat dalam Bahasa Indonesia.',
              },
            },
            required: ['labels'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as { labels?: unknown };
      const cleanLabels = Array.isArray(parsed.labels)
        ? parsed.labels
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.replace(/^#+/, '').trim().slice(0, 40))
            .filter((item) => item.length >= 2)
            .slice(0, 5)
        : [];

      res.json({ labels: cleanLabels });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal menghasilkan label AI.';
      console.error('Error /api/auto-label:', message);
      res.status(500).json({ error: `Gagal memproses saran label AI: ${message}` });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server berjalan pada http://0.0.0.0:${PORT}`);
  });
}

startServer();
