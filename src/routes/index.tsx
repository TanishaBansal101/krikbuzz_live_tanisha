import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { BallsRow, ChatMessagesRow, PredictionsRow } from '@/lib/db-types'
import { toast } from 'sonner'
import { Activity, ArrowUpRight, ChevronDown, CircleHelp, CircleUserRound, Crown, LockKeyhole, MessageCircle, Radio, Send, Sparkles, Trophy, Volume2 } from 'lucide-react'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'Krikbuzz Live · India vs Australia' },
      { name: 'description', content: 'Follow the India vs Australia match centre with a live scorecard, ball-by-ball feed, predictions and fan chat.' },
    ],
  }),
  component: MatchCentre,
})

function LoadingScreen() {
  return <main className="grid min-h-dvh place-items-center bg-background text-foreground"><div className="flex items-center gap-3 text-sm text-muted-foreground"><span className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />Opening match centre…</div></main>
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8787'
const buckets = ['0–5', '6–10', '11+']

function MatchCentre() {
  const [user, setUser] = useState<{ id: string; name: string; email: string; role: 'fan' | 'admin' } | null>(() => { try { return JSON.parse(localStorage.getItem('krikbuzz-user') || 'null') } catch { return null } })
  const [token, setToken] = useState(() => typeof window === 'undefined' ? '' : localStorage.getItem('krikbuzz-token') || '')
  const [authMode, setAuthMode] = useState<'login' | 'register' | null>(null)
  const [authName, setAuthName] = useState('')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [matchStatus, setMatchStatus] = useState('live')
  const [balls, setBalls] = useState<BallsRow[]>([])
  const [messages, setMessages] = useState<ChatMessagesRow[]>([])
  const [predictions, setPredictions] = useState<PredictionsRow[]>([])
  const [chatInput, setChatInput] = useState('')
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [asking, setAsking] = useState(false)
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<'feed' | 'chat'>('feed')
  const [voiceEnabled, setVoiceEnabled] = useState(false)
  const lastSpokenSeq = useRef(0)
  const initialBallsLoaded = useRef(false)
  const [selectedBucket, setSelectedBucket] = useState('6–10')


  const reload = async () => {
    try {
      const [b, c, p] = await Promise.all([
        fetch(`${API_URL}/api/matches/demo/balls`).then(r => { if (!r.ok) throw new Error('Match API unavailable'); return r.json() }).then(data => data.balls as BallsRow[]),
        fetch(`${API_URL}/api/matches/demo/chat`).then(r => r.json()).then(data => data as ChatMessagesRow[]),
        fetch(`${API_URL}/api/matches/demo/predictions`).then(r => r.json()).then(data => data as PredictionsRow[]),
      ])
      setBalls(b)
      setMessages([...c].reverse())
      setPredictions(p)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not load the match data.')
    }
  }

  useEffect(() => { void reload() }, [user?.id])

  useEffect(() => {
    let mounted = true
    let socket: WebSocket | null = null
    let retry: ReturnType<typeof setTimeout> | undefined
    const connect = () => {
      try {
        const since = balls.reduce((max, ball) => Math.max(max, Number(ball.seq) || 0), 0)
        socket = new WebSocket(`${API_URL.replace(/^http/, 'ws')}/ws?matchId=demo&since=${since}`)
        socket.onmessage = event => {
          if (!mounted) return
          try {
            const message = JSON.parse(String(event.data))
            if (message.type === 'replay' && Array.isArray(message.data)) setBalls(previous => [...new Map([...previous, ...message.data].map((ball: BallsRow) => [Number(ball.seq), ball])).values()].slice(-500))
            if (message.type === 'ball' && message.data) setBalls(previous => [...previous.filter(ball => Number(ball.seq) !== Number(message.data.seq)), message.data].sort((a,b) => Number(a.seq)-Number(b.seq)).slice(-500))
            if (message.type === 'chat' && message.data) setMessages(previous => previous.some(row => row.id === message.data.id) ? previous : [...previous, message.data].slice(-100))
            if (message.type === 'match-status' && message.data?.status) setMatchStatus(message.data.status)
          } catch { /* Ignore malformed event payloads and keep the UI alive. */ }
        }
        socket.onclose = () => { if (mounted) retry = setTimeout(connect, 2000) }
      } catch { retry = setTimeout(connect, 3000) }
    }
    connect()
    return () => { mounted = false; if (retry) clearTimeout(retry); socket?.close() }
  }, [])

  useEffect(() => {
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

  const score = useMemo(() => balls.reduce((a, b) => ({
    runs: a.runs + Number(b.runs) + Number(b.extras),
    wickets: a.wickets + (b.wicket ? 1 : 0),
    legal: a.legal + (b.extraType === 'wide' || b.extraType === 'no-ball' ? 0 : 1),
  }), { runs: 0, wickets: 0, legal: 0 }), [balls])
  const overs = `${Math.floor(score.legal / 6)}.${score.legal % 6}`
  const rate = score.legal ? (score.runs / (score.legal / 6)).toFixed(2) : '0.00'
  const currentOver = Math.floor(score.legal / 6) + 1
  const alreadyPicked = !!user && predictions.some(p => p.userId === user.id && Number(p.innings) === 1 && Number(p.overNumber) === currentOver)
  const recentBalls = [...balls].slice(-40).reverse()
  const leaderboard = useMemo(() => {
    const grouped = new Map<string, { name: string; points: number; picks: number }>()
    for (const p of predictions) {
      const item = grouped.get(p.userId) || { name: p.userId === user?.id ? user.displayName || 'You' : 'Fan', points: 0, picks: 0 }
      item.points += Number(p.points || 0); item.picks += 1; grouped.set(p.userId, item)
    }
    return [...grouped.values()].sort((a, b) => b.points - a.points).slice(0, 4)
  }, [predictions, user?.id, user?.displayName])

  const signIn = () => setAuthMode('login')
  const signOut = () => { localStorage.removeItem('krikbuzz-token'); localStorage.removeItem('krikbuzz-user'); setToken(''); setUser(null); toast.success('Signed out') }
  const authSubmit = async (event: FormEvent) => { event.preventDefault(); setAuthBusy(true); try { const response = await fetch(`${API_URL}/api/auth/${authMode === 'register' ? 'register' : 'login'}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: authName, email: authEmail, password: authPassword }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Authentication failed'); localStorage.setItem('krikbuzz-token', data.token); localStorage.setItem('krikbuzz-user', JSON.stringify({ ...data.user, email: authEmail })); setToken(data.token); setUser({ ...data.user, email: authEmail }); setAuthMode(null); setAuthPassword(''); toast.success(`Welcome ${data.user.name}`); await reload(); } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not sign in') } finally { setAuthBusy(false) } }
  const authHeaders = { authorization: `Bearer ${token}`, 'content-type': 'application/json' }
  const placePrediction = async () => {
    if (!user) return signIn()
    setBusy(true)
    try {
      const response = await fetch(`${API_URL}/api/matches/demo/predictions`, { method: 'POST', headers: authHeaders, body: JSON.stringify({ bucket: selectedBucket }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Prediction failed')
      await reload()
      toast.success(`Prediction locked for over ${currentOver}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Prediction could not be saved. You may already have a pick for this over.')
    } finally { setBusy(false) }
  }
  const sendChat = async (event: FormEvent) => {
    event.preventDefault()
    const text = chatInput.trim()
    if (!text) return
    if (!user) return signIn()
    setSending(true)
    try {
      const response = await fetch(`${API_URL}/api/matches/demo/chat`, { method: 'POST', headers: authHeaders, body: JSON.stringify({ text }) }); const row = await response.json(); if (!response.ok) throw new Error(row.error || 'Message failed'); setMessages(previous => [...previous, row])
      setChatInput('')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Message could not be sent.') }
    finally { setSending(false) }
  }
  const askMatch = async (event: FormEvent) => {
    event.preventDefault()
    if (!question.trim()) return
    if (!user) return signIn()
    setAsking(true); setAnswer('')
    try {
      const response = await fetch(`${API_URL}/api/matches/demo/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: question.trim() }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Could not answer'); setAnswer(data.answer)
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Match answer could not be generated.') }
    finally { setAsking(false) }
  }

  return <main className="min-h-dvh bg-background text-foreground">
    {authMode && <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"><form onSubmit={authSubmit} className="w-full max-w-sm space-y-4 rounded-2xl border border-border bg-card p-6 shadow-xl"><div className="flex items-center justify-between"><h2 className="text-xl font-black">{authMode === 'register' ? 'Create fan account' : 'Sign in to Krikbuzz'}</h2><button type="button" onClick={() => setAuthMode(null)} className="text-muted-foreground">✕</button></div>{authMode === 'register' && <input required value={authName} onChange={e => setAuthName(e.target.value)} placeholder="Full name" className="w-full rounded-xl border border-input bg-background px-3 py-3 text-sm" />}<input required type="email" value={authEmail} onChange={e => setAuthEmail(e.target.value)} placeholder="Email" className="w-full rounded-xl border border-input bg-background px-3 py-3 text-sm"/><input required minLength={8} type="password" value={authPassword} onChange={e => setAuthPassword(e.target.value)} placeholder="Password (8+ characters)" className="w-full rounded-xl border border-input bg-background px-3 py-3 text-sm"/><button disabled={authBusy} className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground disabled:opacity-60">{authBusy ? 'Please wait…' : authMode === 'register' ? 'Create account' : 'Sign in'}</button><button type="button" onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')} className="w-full text-sm text-primary">{authMode === 'login' ? 'New fan? Create an account' : 'Already registered? Sign in'}</button><p className="text-xs text-muted-foreground">Admin role is assigned only to the configured ADMIN_EMAIL account.</p></form></div>}
    <header className="sticky top-0 z-30 border-b border-border/80 bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-7">
        <a href="#top" className="flex items-center gap-2.5" aria-label="Krikbuzz Live home">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground"><Activity size={19} strokeWidth={2.5} /></div>
          <span className="text-lg font-black tracking-tight">krikbuzz<span className="text-primary">.</span><span className="ml-1 text-xs font-semibold uppercase tracking-[.16em] text-muted-foreground">live</span></span>
        </a>
        <nav className="hidden items-center gap-7 text-sm font-semibold text-muted-foreground md:flex" aria-label="Main navigation"><a className="text-foreground" href="#match">Matches</a><a href="#predictions">Predictions</a><a href="#fans">Fan zone</a></nav>
        {user ? <button onClick={signOut} className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-sm font-semibold transition hover:border-primary/50"><CircleUserRound size={17} /><span className="max-w-28 truncate">{user.name}</span></button> : <button onClick={signIn} className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition hover:brightness-95">Sign in</button>}
        {!user && <button onClick={() => setAuthMode('register')} className="ml-2 rounded-full border border-border px-3 py-2 text-xs font-bold">Join</button>}
        {user?.role === 'admin' && <div className="ml-2 flex gap-1"><button onClick={async () => { const response = await fetch(`${API_URL}/api/admin/demo/simulate`, { method: 'POST', headers: authHeaders, body: JSON.stringify({ count: 1 }) }); const data = await response.json(); if (!response.ok) toast.error(data.error); else toast.success('Admin added a delivery'); }} className="rounded-full border border-primary px-3 py-2 text-xs font-bold text-primary">Admin + ball</button><button onClick={async () => { const next = matchStatus === 'live' ? 'paused' : 'live'; const response = await fetch(`${API_URL}/api/admin/demo/status`, { method: 'POST', headers: authHeaders, body: JSON.stringify({ status: next }) }); const data = await response.json(); if (!response.ok) toast.error(data.error); else { setMatchStatus(next); toast.success(`Match ${next}`); } }} className="rounded-full border border-border px-3 py-2 text-xs font-bold">{matchStatus === 'live' ? 'Pause' : 'Resume'}</button></div>}
      </div>
    </header>

    <div id="top" className="mx-auto max-w-[1440px] px-4 pb-12 pt-5 sm:px-7 sm:pt-7">
      <h1 className="sr-only">Krikbuzz Live cricket match centre</h1>
      <div className="mb-5 flex items-center justify-between gap-3 text-xs font-semibold text-muted-foreground"><div className="flex items-center gap-2"><span className="rounded-full bg-secondary px-3 py-1.5 text-secondary-foreground">INTERNATIONAL · ODI</span><span className="hidden sm:inline">Men’s Cricket</span></div><button className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5"><span>All matches</span><ChevronDown size={14} /></button></div>
      <section id="match" className="overflow-hidden rounded-[28px] border border-border bg-card shadow-lg">
        <div className="relative overflow-hidden bg-[#142a24] px-5 pb-6 pt-5 text-[#f4f5ed] sm:px-8 sm:pb-8 sm:pt-7">
          <div className="absolute -right-12 -top-24 h-72 w-72 rounded-full border border-[#d7ebd31a]" /><div className="absolute -right-3 -top-16 h-56 w-56 rounded-full border border-[#d7ebd31a]" />
          <div className="relative flex items-center justify-between"><div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.17em] text-[#c2d5c7]"><span className="h-2 w-2 animate-pulse rounded-full bg-[#f3c84b]" /> Live match</div><button onClick={() => { setVoiceEnabled(v => !v); if (voiceEnabled) window.speechSynthesis.cancel() }} aria-pressed={voiceEnabled} className="flex items-center gap-1.5 rounded-full border border-[#ffffff2a] px-3 py-1.5 text-xs font-semibold text-[#d7e0d8]"><Volume2 size={14} /> {voiceEnabled ? "Mute commentary" : "Enable voice"}</button></div>
          <div className="relative mt-7 grid grid-cols-1 items-center gap-6 md:grid-cols-[1fr_auto_1fr] md:gap-9">
            <div className="flex items-center gap-3 sm:gap-4"><div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#f4f2e9] text-xl font-black text-[#142a24] sm:h-14 sm:w-14">IND</div><div><p className="text-sm font-bold text-[#ccd9cf]">INDIA</p><p className="mt-1 text-3xl font-black tracking-tight sm:text-5xl">{score.runs}<span className="text-[#81968a]">/{score.wickets}</span></p></div></div>
            <div className="hidden text-center md:block"><p className="text-xs font-semibold uppercase tracking-[.22em] text-[#a9bcb0]">vs</p><p className="mt-1 text-xs text-[#b7c5ba]">1st innings</p></div>
            <div className="flex items-center gap-3 sm:gap-4 md:justify-end"><div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#f4f2e9] text-xl font-black text-[#142a24] sm:h-14 sm:w-14">AUS</div><div><p className="text-sm font-bold text-[#ccd9cf]">AUSTRALIA</p><p className="mt-1 text-3xl font-black tracking-tight sm:text-5xl">Yet to bat</p></div></div>
          </div>
          <div className="relative mt-7 grid grid-cols-3 gap-2 border-t border-[#ffffff20] pt-4 sm:mt-8 sm:max-w-[540px]"><Stat label="Overs" value={`${overs} / 50`} /><Stat label="Run rate" value={rate} /><Stat label="Target" value="—" /></div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background px-4 py-3 sm:px-7"><div className="flex min-w-0 items-center gap-2 text-sm"><span className="font-bold">Narendra Modi Stadium</span><span className="text-muted-foreground">·</span><span className="truncate text-muted-foreground">Ahmedabad, India</span></div><div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground"><Radio size={15} className="text-primary" />Demo match · stored scorecard</div></div>
      </section>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_390px]">
        <div className="space-y-6">
          <section className="rounded-3xl border border-border bg-card p-4 shadow-sm sm:p-6" aria-labelledby="innings-title">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-primary">Scorecard</p><h2 id="innings-title" className="mt-1 text-xl font-black tracking-tight">India innings <span className="ml-1 text-sm font-semibold text-muted-foreground">({overs} ov)</span></h2></div><div className="rounded-full bg-secondary px-3 py-1.5 text-xs font-bold text-secondary-foreground">Run rate <span className="ml-1 tabular-nums">{rate}</span></div></div>
            <div className="grid gap-3 sm:grid-cols-2"><PlayerCard name="Rohit Sharma" role="Captain · right hand" runs={balls.filter(b => b.batter === 'Rohit Sharma').reduce((s, b) => s + Number(b.runs), 0)} accent /><PlayerCard name="Shubman Gill" role="Right hand · opening" runs={balls.filter(b => b.batter === 'Shubman Gill').reduce((s, b) => s + Number(b.runs), 0)} /></div>
            <div className="mt-5 flex items-center justify-between border-t border-border pt-4"><p className="text-xs font-bold uppercase tracking-[.14em] text-muted-foreground">This over</p><div className="flex gap-1.5">{recentBalls.slice(-6).map((ball) => <span key={ball.id} className={`grid h-8 w-8 place-items-center rounded-full text-xs font-black ${ball.wicket ? 'bg-destructive text-destructive-foreground' : Number(ball.runs) >= 4 ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'}`}>{ball.wicket ? 'W' : Number(ball.runs) + Number(ball.extras)}</span>)}{!balls.length && <span className="text-sm text-muted-foreground">Waiting for deliveries</span>}</div></div>
          </section>
          <section id="fans" className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
            <div className="flex border-b border-border px-4 sm:px-6" role="tablist" aria-label="Match conversation"><button role="tab" aria-selected={tab === 'feed'} onClick={() => setTab('feed')} className={`border-b-2 px-3 py-4 text-sm font-bold ${tab === 'feed' ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground'}`}>Ball-by-ball</button><button role="tab" aria-selected={tab === 'chat'} onClick={() => setTab('chat')} className={`flex items-center gap-2 border-b-2 px-3 py-4 text-sm font-bold ${tab === 'chat' ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground'}`}><MessageCircle size={15} /> Fan chat</button><span className="ml-auto self-center text-xs font-semibold text-muted-foreground">{tab === 'feed' ? `${balls.length} deliveries` : `${messages.length} fans talking`}</span></div>
            {tab === 'feed' ? <div className="divide-y divide-border/70">{recentBalls.map((ball) => <article key={ball.id} className="flex gap-3 px-4 py-4 sm:px-6"><div className="w-10 shrink-0 pt-0.5 text-center"><p className="text-xs font-black">{Number(ball.overNumber)}.{Number(ball.ballNumber)}</p><p className="mt-1 text-[10px] text-muted-foreground">OVER</p></div><div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-secondary text-xs font-black text-secondary-foreground">{ball.wicket ? 'W' : Number(ball.runs) + Number(ball.extras)}</div><div className="min-w-0 flex-1"><p className="text-sm leading-6">{ball.commentary}</p><p className="mt-1 text-xs text-muted-foreground">{ball.bowler} to {ball.batter}</p></div><span className="sr-only">Sequence {ball.seq}</span></article>)}{!balls.length && <p className="px-6 py-8 text-center text-sm text-muted-foreground">No deliveries have been recorded yet.</p>}</div> : <div className="p-4 sm:p-6"><div className="mb-4 flex items-center gap-2 rounded-xl bg-secondary/70 px-3 py-2 text-xs text-secondary-foreground"><Radio size={14} /> Messages save to the match room and sync live for signed-in fans.</div><div className="max-h-[390px] min-h-36 space-y-4 overflow-y-auto pr-1" aria-live="polite">{messages.map((message) => <div key={message.id} className="flex gap-3"><div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-bold">{message.userName.slice(0, 1).toUpperCase()}</div><div><div className="flex items-baseline gap-2"><span className="text-sm font-bold">{message.userName}</span><time className="text-[10px] text-muted-foreground">{new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></div><p className="mt-1 text-sm text-muted-foreground">{message.text}</p></div></div>)}{!messages.length && <div className="grid min-h-32 place-items-center text-center"><div><MessageCircle className="mx-auto text-muted-foreground" size={22} /><p className="mt-2 text-sm font-semibold">Start the match chat</p><p className="mt-1 text-xs text-muted-foreground">Share your take with other fans.</p></div></div>}</div><form onSubmit={sendChat} className="mt-4 flex gap-2 border-t border-border pt-4"><label className="sr-only" htmlFor="chat-input">Write a fan chat message</label><input id="chat-input" value={chatInput} onChange={e => setChatInput(e.target.value)} maxLength={280} placeholder={user ? 'Say something about the match…' : 'Sign in to join the chat'} className="min-w-0 flex-1 rounded-xl border border-input bg-background px-3 py-2.5 text-sm outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring" /><button disabled={sending} aria-label="Send message" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground disabled:opacity-50"><Send size={16} /></button></form><p className="mt-2 text-[11px] text-muted-foreground">Keep it respectful. Messages are saved to this demo match.</p></div>}
          </section>
        </div>

        <aside className="space-y-6">
          <section id="predictions" className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
            <div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-[.17em] text-primary">Fan predictions</p><h2 className="mt-1 text-xl font-black tracking-tight">Call the over</h2></div><div className="grid h-10 w-10 place-items-center rounded-xl bg-secondary text-secondary-foreground"><Trophy size={19} /></div></div>
            <p className="mt-2 text-sm text-muted-foreground">How many runs will India score in over {currentOver}?</p>
            <div className="mt-4 grid grid-cols-3 gap-2">{buckets.map(bucket => <button key={bucket} disabled={alreadyPicked} onClick={() => setSelectedBucket(bucket)} className={`rounded-xl border px-2 py-3 text-sm font-black transition ${selectedBucket === bucket ? 'border-primary bg-secondary text-secondary-foreground ring-1 ring-primary' : 'border-border bg-background hover:border-primary/50'} disabled:cursor-not-allowed disabled:opacity-60`}>{bucket}</button>)}</div>
            <button onClick={placePrediction} disabled={busy || alreadyPicked} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60">{alreadyPicked ? <><LockKeyhole size={15} /> Locked for over {currentOver}</> : busy ? 'Saving pick…' : <>Lock my prediction <ArrowUpRight size={16} /></>}</button>
            <p className="mt-3 text-center text-xs text-muted-foreground">10 pts exact · 3 pts one bucket away</p>
          </section>
          <section className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6"><div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[.17em] text-primary">Match leaderboard</p><h2 className="mt-1 text-xl font-black tracking-tight">Top fans</h2></div><Crown size={20} className="text-accent" /></div>{leaderboard.length ? <div className="mt-4 space-y-3">{leaderboard.map((fan, i) => <div key={`${fan.name}-${i}`} className="flex items-center gap-3"><span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-black ${i === 0 ? 'bg-accent text-accent-foreground' : 'bg-secondary text-secondary-foreground'}`}>{i + 1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{fan.name}</p><p className="text-[11px] text-muted-foreground">{fan.picks} {fan.picks === 1 ? 'pick' : 'picks'}</p></div><span className="text-sm font-black tabular-nums">{fan.points}<span className="ml-1 text-[10px] font-semibold text-muted-foreground">PTS</span></span></div>)}</div> : <div className="mt-4 rounded-2xl bg-background p-4 text-center"><Trophy size={20} className="mx-auto text-muted-foreground" /><p className="mt-2 text-sm font-semibold">Leaderboard starts here</p><p className="mt-1 text-xs text-muted-foreground">Make a pick to enter the standings.</p></div>}</section>
          <section className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6"><div className="flex items-center gap-2"><div className="grid h-9 w-9 place-items-center rounded-xl bg-secondary text-secondary-foreground"><Sparkles size={18} /></div><div><p className="text-xs font-bold uppercase tracking-[.15em] text-primary">Match intelligence</p><h2 className="text-lg font-black">Ask the match</h2></div></div><p className="mt-3 text-sm leading-6 text-muted-foreground">Answers are grounded in the deliveries and score currently stored here.</p><form onSubmit={askMatch} className="mt-4 space-y-2"><label className="sr-only" htmlFor="match-question">Ask a question about the match</label><input id="match-question" value={question} onChange={e => setQuestion(e.target.value)} placeholder="Who has scored the most?" className="w-full rounded-xl border border-input bg-background px-3 py-3 text-sm outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring" /><button disabled={asking} className="w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm font-bold transition hover:border-primary/50 disabled:opacity-60">{asking ? 'Checking match data…' : <span className="inline-flex items-center gap-2">Ask Krikbuzz <ArrowUpRight size={15} /></span>}</button></form>{answer && <div className="mt-3 rounded-xl border border-primary/20 bg-secondary/60 p-3 text-sm leading-6" aria-live="polite"><div className="mb-1 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-secondary-foreground"><CircleHelp size={13} /> From stored match data</div>{answer}</div>}<div className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground"><LockKeyhole size={12} /> Sign in required for AI answers</div></section>
          <div className="rounded-2xl border border-dashed border-border px-4 py-3 text-xs leading-5 text-muted-foreground"><span className="font-bold text-foreground">Demo scorecard.</span> Demo simulator generates persisted sample deliveries. This is not an official live cricket feed.</div>
        </aside>
      </div>
      <footer className="mt-8 flex flex-col gap-2 border-t border-border pt-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between"><span>© 2026 Krikbuzz Live · Made for the love of the game</span><span className="flex items-center gap-1.5"><Radio size={13} className="text-primary" /> Demo simulator status: {matchStatus}</span></footer>
    </div>
  </main>
}

function Stat({ label, value }: { label: string; value: string }) { return <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#a9bcb0]">{label}</p><p className="mt-1 text-lg font-black tabular-nums sm:text-xl">{value}</p></div> }
function PlayerCard({ name, role, runs, accent = false }: { name: string; role: string; runs: number; accent?: boolean }) { return <div className={`flex items-center gap-3 rounded-2xl border p-3.5 ${accent ? 'border-primary/30 bg-secondary/50' : 'border-border bg-background'}`}><div className={`grid h-10 w-10 place-items-center rounded-full text-xs font-black ${accent ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>{name.split(' ').map(w => w[0]).join('')}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{name}</p><p className="mt-0.5 text-xs text-muted-foreground">{role}</p></div><div className="text-right"><p className="text-xl font-black tabular-nums">{runs}</p><p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">runs</p></div></div> }
