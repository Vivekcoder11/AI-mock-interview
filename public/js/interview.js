// ── Word counter ──────────────────────────────────────────────────────────
const answer = document.getElementById('answer');
const wordCount = document.getElementById('wordCount');
const voiceButton = document.getElementById('voiceButton');

function updateWordCount() {
  const words = answer.value.trim() ? answer.value.trim().split(/\s+/).length : 0;
  wordCount.textContent = `${words} ${words === 1 ? 'word' : 'words'}`;
}

answer.addEventListener('input', updateWordCount);
updateWordCount();

// ── Speech-to-text (Mic button) ───────────────────────────────────────────
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

if (!SpeechRecognition) {
  voiceButton.style.display = 'none';
} else {
  const recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'en-IN';

  let listening = false;
  let committedText = '';

  voiceButton.addEventListener('click', () => {
    if (!listening) {
      committedText = answer.value.trim();
      recognition.start();
    } else {
      recognition.stop();
    }
  });

  recognition.addEventListener('start', () => {
    listening = true;
    voiceButton.textContent = '■ Stop';
    voiceButton.classList.add('listening');
  });

  recognition.addEventListener('end', () => {
    listening = false;
    voiceButton.textContent = '🎙 Speak';
    voiceButton.classList.remove('listening');
  });

  recognition.addEventListener('result', (event) => {
    let interim = '';
    let finalChunk = '';

    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) finalChunk += `${transcript} `;
      else interim += transcript;
    }

    if (finalChunk) committedText = `${committedText} ${finalChunk}`.trim();
    answer.value = `${committedText} ${interim}`.trim();
    updateWordCount();
  });
}
