const messagesEl = document.getElementById('messages');
const welcomePanelEl = document.getElementById('welcome-panel');
const chatForm = document.getElementById('chat-form');
const messageInput = document.getElementById('message-input');
const sendBtn = document.getElementById('send-btn');
const clearChatBtn = document.getElementById('clear-chat-btn');
const webSearchToggle = document.getElementById('web-search-toggle');
const errorBannerEl = document.getElementById('error-banner');
const promptChipsEl = document.getElementById('prompt-chips');

let previousInteractionId = null;
let isSubmitting = false;

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatInlineMarkdown(escapedText) {
  return escapedText
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

function renderMarkdownSafe(rawText) {
  const codeBlocks = [];
  const withPlaceholders = rawText.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const token = `@@CODEBLOCK_${codeBlocks.length}@@`;
    codeBlocks.push({
      lang: lang ? escapeHtml(lang) : 'código',
      code: escapeHtml(code.replace(/\n$/, '')),
    });
    return token;
  });

  const escaped = escapeHtml(withPlaceholders);
  const paragraphs = escaped
    .split(/\n{2,}/)
    .map((block) => {
      if (block.startsWith('@@CODEBLOCK_')) {
        return block;
      }
      const lines = block.split('\n');
      const isList = lines.every((line) => /^\s*[-*]\s+/.test(line));
      if (isList) {
        const items = lines
          .map((line) => `<li>${formatInlineMarkdown(line.replace(/^\s*[-*]\s+/, ''))}</li>`)
          .join('');
        return `<ul>${items}</ul>`;
      }
      return `<p>${formatInlineMarkdown(lines.join('<br />'))}</p>`;
    })
    .join('');

  return paragraphs.replace(/@@CODEBLOCK_(\d+)@@/g, (_, indexText) => {
    const block = codeBlocks[Number(indexText)];
    if (!block) return '';
    return `
      <div class="code-block">
        <div class="code-header">
          <span>${block.lang}</span>
          <button type="button" class="copy-code-btn">Copiar</button>
        </div>
        <pre><code>${block.code}</code></pre>
      </div>
    `;
  });
}

function showError(message) {
  errorBannerEl.textContent = message;
  errorBannerEl.hidden = false;
}

function clearError() {
  errorBannerEl.textContent = '';
  errorBannerEl.hidden = true;
}

function scrollToBottom() {
  const container = messagesEl.parentElement;
  container.scrollTop = container.scrollHeight;
}

function appendMessage({ role, text, sources = [] }) {
  welcomePanelEl.hidden = true;

  const article = document.createElement('article');
  article.className = `message ${role}`;

  const header = document.createElement('div');
  header.className = 'message-header';
  const senderLabel = document.createElement('strong');
  senderLabel.textContent = role === 'user' ? 'Tú' : 'CodeMentor IA';
  header.appendChild(senderLabel);

  const body = document.createElement('div');
  body.className = 'message-body';
  if (role === 'user') {
    const p = document.createElement('p');
    p.textContent = text;
    body.appendChild(p);
  } else {
    body.innerHTML = renderMarkdownSafe(text);
  }

  article.appendChild(header);
  article.appendChild(body);

  if (role === 'model' && Array.isArray(sources) && sources.length > 0) {
    const sourcesBox = document.createElement('div');
    sourcesBox.className = 'sources-box';

    const title = document.createElement('span');
    title.className = 'sources-title';
    title.textContent = 'Fuentes consultadas en la web:';
    sourcesBox.appendChild(title);

    const list = document.createElement('div');
    list.className = 'sources-list';

    for (const source of sources) {
      const link = document.createElement('a');
      link.className = 'source-link';
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = source.title || source.url;
      link.title = source.url;
      list.appendChild(link);
    }

    sourcesBox.appendChild(list);
    article.appendChild(sourcesBox);
  }

  messagesEl.appendChild(article);
  scrollToBottom();
  return article;
}

function appendLoadingIndicator() {
  const article = document.createElement('article');
  article.className = 'message model';
  article.innerHTML = `
    <div class="message-header"><strong>CodeMentor IA</strong></div>
    <div class="typing-indicator">Pensando y verificando información...</div>
  `;
  messagesEl.appendChild(article);
  scrollToBottom();
  return article;
}

async function sendMessage(rawText) {
  const message = rawText.trim();
  if (!message || isSubmitting) return;

  clearError();
  isSubmitting = true;
  sendBtn.disabled = true;

  appendMessage({ role: 'user', text: message });
  messageInput.value = '';
  adjustTextareaHeight();

  const loadingEl = appendLoadingIndicator();

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        previousInteractionId,
        useWebSearch: webSearchToggle.checked,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `Error del servidor (${response.status})`);
    }

    loadingEl.remove();
    appendMessage({
      role: 'model',
      text: data.reply,
      sources: data.sources || [],
    });

    if (data.interactionId) {
      previousInteractionId = data.interactionId;
    }
  } catch (error) {
    loadingEl.remove();
    showError(error.message || 'No se pudo conectar con el servidor.');
  } finally {
    isSubmitting = false;
    sendBtn.disabled = false;
    messageInput.focus();
  }
}

function adjustTextareaHeight() {
  messageInput.style.height = 'auto';
  messageInput.style.height = `${Math.min(messageInput.scrollHeight, 160)}px`;
}

chatForm.addEventListener('submit', (event) => {
  event.preventDefault();
  sendMessage(messageInput.value);
});

messageInput.addEventListener('input', adjustTextareaHeight);

messageInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    sendMessage(messageInput.value);
  }
});

clearChatBtn.addEventListener('click', () => {
  previousInteractionId = null;
  messagesEl.innerHTML = '';
  welcomePanelEl.hidden = false;
  clearError();
  messageInput.focus();
});

webSearchToggle.addEventListener('change', () => {
  if (webSearchToggle.checked) {
    showError('Versión disponible de pago.');
  } else {
    clearError();
  }
});

promptChipsEl.addEventListener('click', (event) => {
  const chip = event.target.closest('.chip');
  if (!chip) return;
  const prompt = chip.getAttribute('data-prompt');
  if (prompt) {
    sendMessage(prompt);
  }
});

messagesEl.addEventListener('click', async (event) => {
  const copyBtn = event.target.closest('.copy-code-btn');
  if (!copyBtn) return;

  const codeEl = copyBtn.closest('.code-block')?.querySelector('pre code');
  if (!codeEl) return;

  try {
    await navigator.clipboard.writeText(codeEl.textContent || '');
    copyBtn.textContent = 'Copiado';
    setTimeout(() => {
      copyBtn.textContent = 'Copiar';
    }, 1500);
  } catch {
    copyBtn.textContent = 'Error';
  }
});
