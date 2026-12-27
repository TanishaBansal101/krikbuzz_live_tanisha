const fs = require('fs');

const file = 'src/routes/index.tsx';
let code = fs.readFileSync(file, 'utf8');

const backup = file + '.voice-backup';
fs.copyFileSync(file, backup);

function replaceOnce(oldText, newText, label) {
  if (!code.includes(oldText)) {
    console.error('Could not find: ' + label);
    process.exit(1);
  }
  code = code.replace(oldText, newText);
}

replaceOnce(
  "import { useEffect, useMemo, useState } from 'react'",
  "import { useEffect, useMemo, useRef, useState } from 'react'",
  'React hooks import'
);

replaceOnce(
  "  const [tab, setTab] = useState<'feed' | 'chat'>('feed')",
  `  const [tab, setTab] = useState<'feed' | 'chat'>('feed')
  const [voiceEnabled, setVoiceEnabled] = useState(false)
  const lastSpokenSeq = useRef(0)
  const initialBallsLoaded = useRef(false)`,
  'voice state'
);

replaceOnce(
  "  const score = useMemo(() => balls.reduce((a, b) => ({",
  `  useEffect(() => {
    if (!balls.length) return

    const latest = balls.reduce(
      (max, ball) => Math.max(max, Number(ball.seq) || 0),
      0
    )

    if (!initialBallsLoaded.current) {
      lastSpokenSeq.current = latest
      initialBallsLoaded.current = true
      return
    }

    if (latest <= lastSpokenSeq.current) return
    lastSpokenSeq.current = latest

    if (!voiceEnabled || !('speechSynthesis' in window)) return

    const ball = balls.find(item => Number(item.seq) === latest)
    if (!ball?.commentary) return

    window.speechSynthesis.cancel()

    const speech = new SpeechSynthesisUtterance(ball.commentary)
    speech.lang = 'en-IN'
    speech.rate = 0.95
    speech.pitch = 1
    speech.volume = 1

    const voices = window.speechSynthesis.getVoices()
    const englishVoice = voices.find(v => v.lang.startsWith('en'))
    if (englishVoice) speech.voice = englishVoice

    window.speechSynthesis.speak(speech)
  }, [balls, voiceEnabled])

  const score = useMemo(() => balls.reduce((a, b) => ({`,
  'voice playback effect'
);

replaceOnce(
  '<button className="flex items-center gap-1.5 rounded-full border border-[#ffffff2a] px-3 py-1.5 text-xs font-semibold text-[#d7e0d8]"><Volume2 size={14} /> Commentary</button>',
  '<button onClick={() => { setVoiceEnabled(v => !v); if (voiceEnabled) window.speechSynthesis.cancel() }} aria-pressed={voiceEnabled} className="flex items-center gap-1.5 rounded-full border border-[#ffffff2a] px-3 py-1.5 text-xs font-semibold text-[#d7e0d8]"><Volume2 size={14} /> {voiceEnabled ? "Mute commentary" : "Enable voice"}</button>',
  'commentary button'
);

fs.writeFileSync(file, code);
console.log('Voice commentary added successfully!');
console.log('Backup saved at ' + backup);
