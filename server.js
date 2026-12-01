import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import admin from 'firebase-admin';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Helper to get env var with or without VITE_ prefix (for compatibility)
const getEnvVar = (name) => {
  return process.env[name] || process.env[`VITE_${name}`];
};

// Initialize Firebase Admin
let firebaseAdminInitialized = false;
try {
  // Try to load service account from file first
  const serviceAccountPath = path.join(__dirname, 'firebase-service-account.json');
  
  if (fs.existsSync(serviceAccountPath)) {
    const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
    firebaseAdminInitialized = true;
    console.log('✓ Firebase Admin initialized with service account file');
  } else if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    // Try to load from environment variable (JSON string)
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
    firebaseAdminInitialized = true;
    console.log('✓ Firebase Admin initialized with env variable');
  } else if (process.env.FIREBASE_PROJECT_ID || getEnvVar('FIREBASE_PROJECT_ID')) {
    // Initialize with Application Default Credentials
    admin.initializeApp({
      projectId: process.env.FIREBASE_PROJECT_ID || getEnvVar('FIREBASE_PROJECT_ID'),
    });
    firebaseAdminInitialized = true;
    console.log('✓ Firebase Admin initialized with project ID');
  } else {
    console.warn('⚠ Firebase Admin not initialized - Telegram Mini App Google auth will not work');
    console.warn('  To enable: add firebase-service-account.json or set FIREBASE_SERVICE_ACCOUNT env var');
  }
} catch (error) {
  console.error('✗ Failed to initialize Firebase Admin:', error.message);
}

// In-memory store for auth codes (in production, use Redis or Firestore)
const authCodes = new Map();

// Clean up expired codes every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [code, data] of authCodes.entries()) {
    if (now > data.expiresAt) {
      authCodes.delete(code);
    }
  }
}, 5 * 60 * 1000);

// Log environment status on startup (without exposing keys)
console.log('Environment check:');
console.log(`  DEEPSEEK_API_KEY: ${getEnvVar('DEEPSEEK_API_KEY') ? '✓ Set' : '✗ Missing'}`);
console.log(`  GOOGLE_API_KEY: ${getEnvVar('GOOGLE_API_KEY') ? '✓ Set' : '✗ Missing'}`);
console.log(`  OPENROUTER_API_KEY: ${getEnvVar('OPENROUTER_API_KEY') ? '✓ Set' : '✗ Missing'}`);
console.log(`  Firebase Admin: ${firebaseAdminInitialized ? '✓ Ready' : '✗ Not configured'}`);

app.use(cors());
app.use(express.json());

// Map model names to API providers
const MODEL_CONFIG = {
  'DeepSeek Chat': {
    provider: 'deepseek',
    model: 'deepseek-chat',
  },
  'DeepSeek Reasoner': {
    provider: 'deepseek',
    model: 'deepseek-reasoner',
  },
  'Google Flash': {
    provider: 'google',
    model: 'gemini-1.5-flash',
  },
};

// Helper function to call DeepSeek API
async function callDeepSeek(messages, model) {
  const apiKey = getEnvVar('DEEPSEEK_API_KEY');
  if (!apiKey) {
    throw new Error('DEEPSEEK_API_KEY is not set (check DEEPSEEK_API_KEY or VITE_DEEPSEEK_API_KEY in .env)');
  }

  const modelName = model === 'deepseek-reasoner' ? 'deepseek-reasoner' : 'deepseek-chat';
  const url = 'https://api.deepseek.com/v1/chat/completions';

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: modelName,
      messages: messages,
      temperature: 0.7,
      stream: false,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`DeepSeek API error: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  return data.choices[0]?.message?.content || 'No response from AI';
}

// Helper function to call Google Gemini API
async function callGoogle(messages, model) {
  const apiKey = getEnvVar('GOOGLE_API_KEY');
  if (!apiKey) {
    throw new Error('GOOGLE_API_KEY is not set (check GOOGLE_API_KEY or VITE_GOOGLE_API_KEY in .env)');
  }
  // Common misconfiguration: user pastes OpenRouter key into GOOGLE_API_KEY
  if (apiKey.startsWith('sk-or-')) {
    throw new Error(
      'GOOGLE_API_KEY looks like an OpenRouter key (sk-or-...). Please set a valid Google Gemini API key, or rely on OpenRouter by setting OPENROUTER_API_KEY.'
    );
  }

  // Convert messages format for Gemini
  const contents = messages
    .filter(msg => msg.role !== 'system')
    .map(msg => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    }));

  // Add system message as the first user message if present
  const systemMessage = messages.find(msg => msg.role === 'system');
  if (systemMessage) {
    contents.unshift({
      role: 'user',
      parts: [{ text: systemMessage.content }],
    });
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      contents: contents,
      generationConfig: {
        temperature: 0.7,
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Google API error: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  return data.candidates[0]?.content?.parts[0]?.text || 'No response from AI';
}

// Helper function to call OpenRouter API (fallback)
async function callOpenRouter(messages, model, fallbackModel) {
  const apiKey = getEnvVar('OPENROUTER_API_KEY');
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not set (check OPENROUTER_API_KEY or VITE_OPENROUTER_API_KEY in .env)');
  }

  // Map model names to OpenRouter model IDs - try multiple variants for Google Flash
  const modelMap = {
    'DeepSeek Chat': ['deepseek/deepseek-chat'],
    'DeepSeek Reasoner': ['deepseek/deepseek-reasoner'],
    // OpenRouter model IDs for Google Gemini Flash - try multiple variants
    'Google Flash': [
      'google/gemini-2.0-flash-001',
      'google/gemini-2.5-flash',
      'google/gemini-1.5-flash',
    ],
  };

  const modelVariants = modelMap[model] || ['deepseek/deepseek-chat'];
  const openRouterModel = fallbackModel || modelVariants[0];

  const url = 'https://openrouter.ai/api/v1/chat/completions';

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      'HTTP-Referer': process.env.OPENROUTER_HTTP_REFERER || 'http://localhost:5173',
      'X-Title': 'LifeKPI',
    },
    body: JSON.stringify({
      model: openRouterModel,
      messages: messages,
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    // If 404 and we have fallback models, try the next one
    if (response.status === 404 && modelVariants.length > 1) {
      const currentIndex = modelVariants.indexOf(openRouterModel);
      if (currentIndex < modelVariants.length - 1) {
        console.log(`[server] Model ${openRouterModel} not found, trying fallback: ${modelVariants[currentIndex + 1]}`);
        return callOpenRouter(messages, model, modelVariants[currentIndex + 1]);
      }
    }
    throw new Error(`OpenRouter API error: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  return data.choices[0]?.message?.content || 'No response from AI';
}

// Chat endpoint
app.post('/api/chat', async (req, res) => {
  try {
    const { uid, message, model, userName, conversationHistory, language = 'ru' } = req.body;

    console.log('[Chat] Received request:', {
      model,
      messageLength: message?.length,
      hasConversationHistory: !!conversationHistory,
      conversationHistoryLength: conversationHistory?.length || 0,
    });

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    const modelConfig = MODEL_CONFIG[model];
    if (!modelConfig) {
      console.error(`[Chat] Unknown model: ${model}`);
      return res.status(400).json({ error: `Unknown model: ${model}` });
    }

    // Check if API keys are configured
    const requiredKeys = {
      'deepseek': 'DEEPSEEK_API_KEY',
      'google': 'GOOGLE_API_KEY',
    };
    const requiredKey = requiredKeys[modelConfig.provider];
    if (requiredKey && !getEnvVar(requiredKey)) {
      console.error(`Missing API key: ${requiredKey}`);
      return res.status(500).json({
        error: 'Server configuration error',
        details: `${requiredKey} is not set in environment variables`,
        hint: `Please add ${requiredKey} or VITE_${requiredKey} to your .env file and restart the server.`,
      });
    }

    // Build system prompt with language support
    const isRussian = language === 'ru';
    const languageInstruction = isRussian 
      ? 'LANGUAGE: Always respond in Russian (русский язык). Use Russian for all your responses, explanations, and recommendations.'
      : 'LANGUAGE: Always respond in English. Use English for all your responses, explanations, and recommendations.';
    
    const systemPrompt = `You are a helpful AI assistant specialized in task planning, calendar management, and productivity analysis. 
${userName ? `The user's name is ${userName}. Address them by name occasionally to make the conversation more personal.` : ''}
You help users manage their tasks, schedule events, and analyze their productivity. 

${languageInstruction}

RESPONSE FORMATTING:
- ALWAYS use Markdown formatting for better readability
- Use **bold** for emphasis on important points
- Use bullet points (-) or numbered lists (1.) to structure information
- Use line breaks (\\n) between different sections or ideas
- Use headings (##) for main sections when appropriate
- Add blank lines between paragraphs for better visual separation
- Structure your response logically with clear sections and indentation

Keep responses concise and focused on productivity-related topics. Use structured format with markdown instead of long paragraphs.`;

    // Build messages array
    const messages = [
      { role: 'system', content: systemPrompt },
      ...(conversationHistory || []).map(msg => ({
        role: msg.role,
        content: msg.content,
      })),
      { role: 'user', content: message },
    ];

    console.log(`[Chat] Built messages array with ${messages.length} messages`);

    let responseText;
    const triedModels = [];

    // Try primary provider first
    try {
      console.log(`[Chat] Calling ${modelConfig.provider} API...`);
      if (modelConfig.provider === 'deepseek') {
        triedModels.push('DeepSeek');
        responseText = await callDeepSeek(messages, modelConfig.model);
        console.log(`[Chat] DeepSeek API response received (${responseText?.length || 0} chars)`);
      } else if (modelConfig.provider === 'google') {
        triedModels.push('Google');
        responseText = await callGoogle(messages, modelConfig.model);
        console.log(`[Chat] Google API response received (${responseText?.length || 0} chars)`);
      }
    } catch (primaryError) {
      console.error(`[Chat] Primary provider failed (${modelConfig.provider}):`, primaryError);
      console.error(`[Chat] Error details:`, {
        message: primaryError.message,
        stack: primaryError.stack,
      });
      
      // Try OpenRouter as fallback
      try {
        console.log('[Chat] Trying OpenRouter as fallback...');
        triedModels.push('OpenRouter');
        responseText = await callOpenRouter(messages, model);
        console.log(`[Chat] OpenRouter API response received (${responseText?.length || 0} chars)`);
      } catch (fallbackError) {
        console.error('[Chat] Fallback provider failed:', fallbackError);
        console.error('[Chat] Fallback error details:', {
          message: fallbackError.message,
          stack: fallbackError.stack,
        });
        
        // Return detailed error
        const errorMessage = primaryError.message || 'Unknown error';
        const hint = triedModels.length > 0 
          ? `Tried providers: ${triedModels.join(', ')}. Please check your API keys in .env file.`
          : 'Please check your API keys in .env file.';
        
        return res.status(500).json({
          error: 'Failed to get AI response',
          details: errorMessage,
          hint: hint,
          triedModels: triedModels,
        });
      }
    }

    if (!responseText) {
      console.error('[Chat] No response text received from any provider');
      return res.status(500).json({
        error: 'No response from AI',
        details: 'All providers failed or returned empty response',
        hint: 'Please check your API keys and try again.',
      });
    }

    console.log('[Chat] Sending successful response');
    res.json({
      response: responseText,
      model: model,
    });
  } catch (error) {
    console.error('[Chat] Unexpected error in endpoint:', error);
    console.error('[Chat] Error stack:', error.stack);
    res.status(500).json({
      error: 'Internal server error',
      details: error.message,
      hint: error.message?.includes('API_KEY') 
        ? 'Please check your API keys in .env file and restart the server.'
        : 'Check server logs for more details.',
    });
  }
});

// ============================================
// Telegram Mini App Auth Endpoints
// ============================================

// Generate auth code after successful Google sign-in (called from external browser)
app.post('/api/auth/generate-code', async (req, res) => {
  try {
    if (!firebaseAdminInitialized) {
      return res.status(503).json({ 
        error: 'Firebase Admin not configured',
        hint: 'Add firebase-service-account.json to project root'
      });
    }

    const { idToken } = req.body;
    if (!idToken) {
      return res.status(400).json({ error: 'idToken is required' });
    }

    // Verify the ID token
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    const uid = decodedToken.uid;

    // Generate a random 6-character code
    const code = crypto.randomBytes(3).toString('hex').toUpperCase();
    
    // Store the code with user info (expires in 5 minutes)
    authCodes.set(code, {
      uid,
      email: decodedToken.email,
      name: decodedToken.name,
      picture: decodedToken.picture,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });

    console.log(`[Auth] Generated code ${code} for user ${uid}`);

    res.json({ code });
  } catch (error) {
    console.error('[Auth] Generate code error:', error);
    res.status(401).json({ error: 'Invalid token', details: error.message });
  }
});

// Exchange auth code for custom token (called from Mini App)
app.post('/api/auth/exchange-code', async (req, res) => {
  try {
    if (!firebaseAdminInitialized) {
      return res.status(503).json({ 
        error: 'Firebase Admin not configured',
        hint: 'Add firebase-service-account.json to project root'
      });
    }

    const { code } = req.body;
    if (!code) {
      return res.status(400).json({ error: 'code is required' });
    }

    // Look up the code
    const authData = authCodes.get(code.toUpperCase());
    if (!authData) {
      return res.status(404).json({ error: 'Invalid or expired code' });
    }

    // Check if code is expired
    if (Date.now() > authData.expiresAt) {
      authCodes.delete(code.toUpperCase());
      return res.status(410).json({ error: 'Code expired' });
    }

    // Delete the code (one-time use)
    authCodes.delete(code.toUpperCase());

    // Generate a custom token
    const customToken = await admin.auth().createCustomToken(authData.uid);

    console.log(`[Auth] Exchanged code ${code} for user ${authData.uid}`);

    res.json({ 
      customToken,
      user: {
        uid: authData.uid,
        email: authData.email,
        displayName: authData.name,
        photoURL: authData.picture,
      }
    });
  } catch (error) {
    console.error('[Auth] Exchange code error:', error);
    res.status(500).json({ error: 'Failed to generate token', details: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});

