/**
 * Direct AI API calls from client
 * Uses environment variables with VITE_ prefix
 */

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

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * Helper to get env var with or without VITE_ prefix
 */
const getEnvVar = (name: string): string | undefined => {
  return import.meta.env[`VITE_${name}`] || import.meta.env[name];
};

/**
 * Call DeepSeek API directly
 */
async function callDeepSeek(messages: ChatMessage[], model: string): Promise<string> {
  const apiKey = getEnvVar('DEEPSEEK_API_KEY');
  if (!apiKey) {
    throw new Error('DEEPSEEK_API_KEY or VITE_DEEPSEEK_API_KEY is not set in .env file');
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

/**
 * Call Google Gemini API directly
 */
async function callGoogle(messages: ChatMessage[], model: string): Promise<string> {
  const apiKey = getEnvVar('GOOGLE_API_KEY');
  if (!apiKey) {
    throw new Error('GOOGLE_API_KEY or VITE_GOOGLE_API_KEY is not set in .env file');
  }
  // Common misconfiguration: user pastes OpenRouter key into GOOGLE_API_KEY
  // Avoid making a network request that will fail and leak the wrong key in the URL.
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
    let errorMessage = `Google API error: ${response.status} - ${errorText}`;
    
    // Если это ошибка API ключа, делаем более понятное сообщение
    if (response.status === 400) {
      try {
        const errorData = JSON.parse(errorText);
        if (errorData.error?.code === 400 && errorData.error?.message?.includes('API key')) {
          errorMessage = `Google API key is invalid or not configured. Please check your GOOGLE_API_KEY in .env file.`;
        }
      } catch (e) {
        // Если не удалось распарсить JSON, используем оригинальное сообщение
      }
    }
    
    throw new Error(errorMessage);
  }

  const data = await response.json();
  return data.candidates[0]?.content?.parts[0]?.text || 'No response from AI';
}

/**
 * Call OpenRouter API directly (fallback)
 */
async function callOpenRouter(messages: ChatMessage[], model: string, fallbackModel?: string): Promise<string> {
  const apiKey = getEnvVar('OPENROUTER_API_KEY');
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY or VITE_OPENROUTER_API_KEY is not set in .env file');
  }

  // Map model names to OpenRouter model IDs
  const modelMap: Record<string, string[]> = {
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
      'HTTP-Referer': window.location.origin,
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
        console.log(`[aiApi] Model ${openRouterModel} not found, trying fallback: ${modelVariants[currentIndex + 1]}`);
        return callOpenRouter(messages, model, modelVariants[currentIndex + 1]);
      }
    }
    throw new Error(`OpenRouter API error: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  return data.choices[0]?.message?.content || 'No response from AI';
}

/**
 * Main function to call AI API
 */
export async function callAI(
  message: string,
  model: string,
  userName: string,
  conversationHistory: Array<{ role: string; content: string }>,
  tasksContext?: Array<{ title: string; status?: string; time?: string; date?: string }>,
  language: string = 'ru'
): Promise<{ response: string; model: string }> {
  const modelConfig = MODEL_CONFIG[model as keyof typeof MODEL_CONFIG];
  if (!modelConfig) {
    throw new Error(`Unknown model: ${model}`);
  }

  // Получаем текущую дату для контекста
  const now = new Date();
  const currentDate = now.toLocaleDateString('ru-RU', { 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric',
    weekday: 'long'
  });
  const currentDateShort = now.toLocaleDateString('ru-RU', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });

  // Build system prompt with language support
  const isRussian = language === 'ru';
  const languageInstruction = isRussian 
    ? 'LANGUAGE: Always respond in Russian (русский язык). Use Russian for all your responses, explanations, and recommendations.'
    : 'LANGUAGE: Always respond in English. Use English for all your responses, explanations, and recommendations.';
  
  let systemPrompt = `You are a helpful AI assistant specialized in task planning, calendar management, and productivity analysis. 
${userName ? `The user's name is ${userName}. Address them by name occasionally to make the conversation more personal.` : ''}
You help users manage their tasks, schedule events, and analyze their productivity. 

${languageInstruction}

CURRENT DATE: Today is ${currentDate} (${currentDateShort}). Always use this date as reference when analyzing tasks and dates. If a task is scheduled for today or in the near future, it's current and relevant. Don't say tasks are "postponed to 2025" if we're already in 2025.

RESPONSE FORMATTING:
- ALWAYS use Markdown formatting for better readability
- Use **bold** for emphasis on important points
- Use bullet points (-) or numbered lists (1.) to structure information
- Use line breaks (\\n) between different sections or ideas
- Use headings (##) for main sections when appropriate
- Add blank lines between paragraphs for better visual separation
- Structure your response logically with clear sections

RESPONSE STYLE: Keep responses SHORT and CONCISE. Maximum 3-4 sentences per section. Be direct and actionable. Use structured format with markdown instead of long paragraphs.

IMPORTANT: Always analyze the user's ACTUAL tasks from their calendar. Base your advice on their real task list, statuses, and priorities. Don't give generic advice - personalize it based on their specific situation.`;

  // If tasks context is provided, enhance the prompt with detailed task analysis
  let enhancedMessage = message;
  
  // Проверяем, не является ли это уже специально сформированным промптом
  // (содержит специальные разделы типа "=== СТАТИСТИКА", "=== ИНСТРУКЦИЯ" и т.д.)
  const isPreFormattedPrompt = /===.*(?:СТАТИСТИКА|STATISTICS|ИНСТРУКЦИЯ|INSTRUCTIONS|ЗАДАЧИ|TASKS)/i.test(message);
  
  if (tasksContext && tasksContext.length > 0 && !isPreFormattedPrompt) {
    console.log('[aiApi] Tasks context received:', tasksContext);
    const stats = (tasksContext as any).stats || {};
    const actualTasks = tasksContext.filter((t: any) => !t.stats);
    
    console.log('[aiApi] Actual tasks (filtered):', actualTasks);
    console.log('[aiApi] Stats:', stats);
    
    const tasksInfo = actualTasks.map((task: any) => {
      const status = task.status === 'completed' ? '✅ Выполнено' : 
                     task.status === 'in-progress' ? '🔄 В процессе' : 
                     '📋 К выполнению';
      const timeInfo = task.time ? ` (${task.time})` : '';
      const dateInfo = task.date && task.date !== 'без даты' ? ` [${task.date}]` : ' [без даты]';
      return `- ${task.title} - ${status}${timeInfo}${dateInfo}`;
    }).join('\n');
    
    console.log('[aiApi] Tasks info formatted:', tasksInfo);

    const completedCount = actualTasks.filter((t: any) => t.status === 'completed').length;
    const inProgressCount = actualTasks.filter((t: any) => t.status === 'in-progress').length;
    const todoCount = actualTasks.filter((t: any) => !t.status || t.status === 'todo').length;
    const totalCount = actualTasks.length;
    const completionRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    systemPrompt += `\n\nYou have access to the user's ACTUAL tasks. Analyze them carefully and provide personalized advice based on:
- Specific task titles and their statuses
- Task priorities (tasks with time are more urgent)
- Completion rate and productivity patterns
- Tasks without dates (pending tasks that need scheduling)
- Overall task load and distribution

Always reference specific tasks by name when giving advice. Don't give generic recommendations - be specific about which tasks to focus on.`;

    const statsText = isRussian
      ? (stats.todayCount !== undefined 
          ? `\n\nСтатистика задач пользователя:\n- Задач на сегодня: ${stats.todayCount}\n- Задач без даты: ${stats.pendingCount}\n- Задач на ближайшие 7 дней: ${stats.upcomingCount}\n- Всего задач: ${stats.totalCount}\n- Выполнено сегодня: ${stats.completedToday}\n- В процессе: ${stats.inProgressToday}\n- К выполнению: ${stats.todoToday}`
          : `\n\nСтатистика:\n- Всего задач: ${totalCount}\n- Выполнено: ${completedCount} (${completionRate}%)\n- В процессе: ${inProgressCount}\n- К выполнению: ${todoCount}`)
      : (stats.todayCount !== undefined
          ? `\n\nUser task statistics:\n- Tasks today: ${stats.todayCount}\n- Tasks without date: ${stats.pendingCount}\n- Tasks in next 7 days: ${stats.upcomingCount}\n- Total tasks: ${stats.totalCount}\n- Completed today: ${stats.completedToday}\n- In progress: ${stats.inProgressToday}\n- To do: ${stats.todoToday}`
          : `\n\nStatistics:\n- Total tasks: ${totalCount}\n- Completed: ${completedCount} (${completionRate}%)\n- In progress: ${inProgressCount}\n- To do: ${todoCount}`);
    
    const instructionHeader = isRussian ? '=== АКТУАЛЬНЫЕ ЗАДАЧИ ПОЛЬЗОВАТЕЛЯ ===' : '=== USER TASKS ===';
    const instructionSection = isRussian ? '=== ИНСТРУКЦИЯ ===' : '=== INSTRUCTIONS ===';
    const instructionText = isRussian
      ? `ТЕКУЩАЯ ДАТА: ${currentDate} (${currentDateShort}). Используй эту дату как ориентир при анализе задач.

Проанализируй ЭТИ КОНКРЕТНЫЕ задачи пользователя. Дай КРАТКИЕ персонализированные рекомендации с использованием Markdown форматирования.

ОБЯЗАТЕЛЬНО:
- Отвечай ТОЛЬКО на русском языке
- **ИСПОЛЬЗУЙ MARKDOWN ФОРМАТИРОВАНИЕ**: структурируй ответ с логическими разделами
- Используй **жирный текст** для важных моментов
- Используй списки (-) для структурирования информации
- Используй переносы строк (\\n) между разными разделами или идеями
- Используй заголовки (##) для основных разделов, когда это уместно
- Добавляй пустые строки между абзацами для лучшей визуальной структуры
- Структурируй ответ логически с четкими разделами и отступами
- Указывай конкретные задачи по их названиям из списка выше
- Анализируй статусы задач (выполнено, в процессе, к выполнению)
- Учитывай задачи с временем (они более приоритетные)
- Учитывай задачи без даты (их нужно запланировать)
- Учитывай ТЕКУЩУЮ ДАТУ при анализе - не говори "отложены на 2025 год" если мы уже в 2025 году
- Будь КРАТКИМ - не пиши длинные абзацы, используй структурированный формат
- Дай конкретные рекомендации на основе их реальной ситуации

НЕ ДАВАЙ:
- Сплошной текст без форматирования и структуры
- Длинных абзацев без логических отступов
- Общих фраз без указания конкретной задачи из списка
- Неправильных дат (проверяй текущую дату: ${currentDateShort})
- Ответов на английском языке`
      : `CURRENT DATE: ${currentDate} (${currentDateShort}). Use this date as a reference when analyzing tasks.

Analyze THESE SPECIFIC user tasks. Give SHORT personalized recommendations using Markdown formatting.

REQUIRED:
- Always respond in English
- Use Markdown formatting: **bold text**, lists (-), headings (##), line breaks
- Structure your response with logical sections and indentation
- Use line breaks between different ideas or sections
- Specify specific tasks by their names from the list above
- Analyze task statuses (completed, in progress, to do)
- Consider tasks with time (they are more priority)
- Consider tasks without date (they need to be scheduled)
- Consider CURRENT DATE when analyzing - don't say "postponed to 2025" if we're already in 2025
- Be SHORT - don't write long paragraphs, use structured format
- Give specific recommendations based on their real situation

DON'T GIVE:
- Solid text without formatting
- Long paragraphs without structure
- Generic phrases without specifying a specific task from the list
- Incorrect dates (check current date: ${currentDateShort})`;
    
    enhancedMessage = `${message}\n\n${instructionHeader}\n${tasksInfo}${statsText}\n\n${instructionSection}\n${instructionText}`;
  } else if (isPreFormattedPrompt) {
    console.log('[aiApi] Message is pre-formatted, skipping standard task context enhancement');
    // Для предварительно сформированных промптов просто используем сообщение как есть
    enhancedMessage = message;
  }

  // Build messages array
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...conversationHistory.map(msg => ({
      role: msg.role as 'user' | 'assistant',
      content: msg.content,
    })),
    { role: 'user', content: enhancedMessage },
  ];
  
  // ЛОГИРОВАНИЕ: Что отправляется в ИИ
  console.log('[aiApi] ===== SENDING TO AI =====');
  console.log('[aiApi] System prompt length:', systemPrompt.length);
  console.log('[aiApi] System prompt (first 500 chars):', systemPrompt.substring(0, 500));
  console.log('[aiApi] Enhanced message length:', enhancedMessage.length);
  console.log('[aiApi] Enhanced message:', enhancedMessage);
  console.log('[aiApi] Conversation history length:', conversationHistory.length);
  console.log('[aiApi] Total messages:', messages.length);
  console.log('[aiApi] ===== END SENDING =====');

  let responseText: string;
  const triedModels: string[] = [];

  // Try primary provider first
  try {
    if (modelConfig.provider === 'deepseek') {
      triedModels.push('DeepSeek');
      responseText = await callDeepSeek(messages, modelConfig.model);
    } else if (modelConfig.provider === 'google') {
      triedModels.push('Google');
      responseText = await callGoogle(messages, modelConfig.model);
    } else {
      throw new Error(`Unknown provider: ${modelConfig.provider}`);
    }
  } catch (primaryError) {
    console.error(`Primary provider failed (${modelConfig.provider}):`, primaryError);
    
    // Try OpenRouter as fallback (only if OpenRouter API key is available)
    const openRouterKey = getEnvVar('OPENROUTER_API_KEY');
    if (!openRouterKey) {
      const errorMessage = primaryError instanceof Error ? primaryError.message : 'Unknown error';
      throw new Error(
        `Failed to get AI response. Tried: ${triedModels.join(', ')}. ${errorMessage}. OpenRouter API key is not configured.`
      );
    }
    
    try {
      console.log(`[aiApi] Falling back to OpenRouter for model: ${model}`);
      triedModels.push('OpenRouter');
      responseText = await callOpenRouter(messages, model);
      console.log(`[aiApi] OpenRouter fallback successful (${responseText?.length || 0} chars)`);
    } catch (fallbackError) {
      console.error('Fallback provider failed:', fallbackError);
      const errorMessage = primaryError instanceof Error ? primaryError.message : 'Unknown error';
      const fallbackErrorMessage = fallbackError instanceof Error ? fallbackError.message : 'Unknown error';
      throw new Error(
        `Failed to get AI response. Tried: ${triedModels.join(', ')}. Primary error: ${errorMessage}. Fallback error: ${fallbackErrorMessage}`
      );
    }
  }

  if (!responseText) {
    throw new Error('No response from AI');
  }

  return {
    response: responseText,
    model: model,
  };
}

