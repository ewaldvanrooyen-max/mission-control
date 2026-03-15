import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { 
  MessageSquare, Users, Clock, Bot, 
  MessageCircle, Hash, Radio, Send, Loader2, X
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import GlassCard from '../components/GlassCard'
import StatusBadge from '../components/StatusBadge'
import { TEXT, COLORS, GLASS, accent } from '../lib/theme'
import { useIsMobile } from '../lib/useIsMobile'

// WolfPack accent color
const WOLF_ORANGE = '#FF9500'

// Session type definitions
type SessionType = 'main' | 'sub-agent' | 'cron' | 'group' | 'discord' | 'web' | 'other'

interface Session {
  key: string
  kind: string
  channel: string
  displayName: string
  model: string
  totalTokens: number
  contextTokens: number
  updatedAt: string | null
  label: string | null
  type: SessionType
  isActive: boolean
}

// Map session type to display info
function getSessionInfo(session: Session): { icon: typeof Bot, label: string, badge: string, color: string } {
  const key = session.key.toLowerCase()
  const displayName = session.displayName.toLowerCase()
  
  // Main session (E-man direct chat)
  if (session.type === 'main' || key.includes(':main:') || key.includes('telegram:direct')) {
    return { icon: MessageCircle, label: 'E-man Chat', badge: '👤', color: COLORS.green }
  }
  
  // Sub-agents
  if (session.type === 'sub-agent' || key.includes(':subagent:')) {
    const agentName = displayName.includes('lux') ? 'Lux' 
      : displayName.includes('max') ? 'Max' 
      : displayName.includes('jiles') ? 'Jiles' 
      : session.displayName
    return { icon: Bot, label: agentName, badge: '🤖', color: COLORS.blue }
  }
  
  // Cron jobs
  if (key.includes('cron') || session.channel === 'cron') {
    return { icon: Clock, label: session.displayName || 'Cron Job', badge: '⏰', color: COLORS.orange }
  }
  
  // Groups
  if (session.type === 'group' || key.includes(':group:') || key.includes('group')) {
    return { icon: Users, label: session.displayName || 'Group', badge: '👥', color: COLORS.purple }
  }
  
  // Discord
  if (session.type === 'discord' || key.includes('discord')) {
    return { icon: Radio, label: 'Discord', badge: '📢', color: COLORS.purple }
  }
  
  // Web
  if (session.type === 'web' || key.includes('web') || key.includes('openai')) {
    return { icon: Hash, label: 'Web Chat', badge: '🌐', color: COLORS.teal }
  }
  
  // Default
  return { icon: MessageSquare, label: session.displayName || 'Session', badge: '💬', color: COLORS.gray }
}

// Format tokens
function formatTokens(tokens: number): string {
  if (tokens >= 1000000) return `${(tokens / 1000000).toFixed(1)}M`
  if (tokens >= 1000) return `${(tokens / 1000).toFixed(1)}K`
  return tokens.toString()
}

// Time ago helper
function timeAgo(dateStr: string | null): string {
  if (!dateStr) return '—'
  const diff = Date.now() - new Date(dateStr).getTime()
  if (diff < 0) return 'future'
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  return `${days}d ago`
}

// Channel icon helper
function ChannelIcon({ channel }: { channel: string }) {
  const ch = channel.toLowerCase()
  if (ch.includes('telegram')) return <span style={{ fontSize: 10 }}>✈️</span>
  if (ch.includes('discord')) return <span style={{ fontSize: 10 }}>📢</span>
  if (ch.includes('slack')) return <span style={{ fontSize: 10 }}>💼</span>
  if (ch.includes('whatsapp')) return <span style={{ fontSize: 10 }}>💬</span>
  return <Hash size={10} style={{ opacity: 0.5 }} />
}

type FilterTab = 'all' | 'eman' | 'team' | 'crons' | 'groups'

export default function Conversations() {
  const navigate = useNavigate()
  const m = useIsMobile()
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [activeFilter, setActiveFilter] = useState<FilterTab>('all')
  const [selectedSession, setSelectedSession] = useState<Session | null>(null)
  const [sending, setSending] = useState(false)

  // Fetch sessions
  useEffect(() => {
    const fetchSessions = async () => {
      try {
        const res = await fetch('/api/sessions')
        const data = await res.json()
        setSessions(data.sessions || [])
      } catch (e) {
        console.error('Failed to fetch sessions:', e)
      } finally {
        setLoading(false)
      }
    }
    fetchSessions()
    const timer = setInterval(fetchSessions, 10000)
    return () => clearInterval(timer)
  }, [])

  // Filter sessions
  const filteredSessions = sessions.filter(s => {
    const key = s.key.toLowerCase()
    const type = s.type
    
    switch (activeFilter) {
      case 'eman':
        return type === 'main' || key.includes(':main:') || key.includes('telegram:direct')
      case 'team':
        return type === 'sub-agent' || key.includes(':subagent:')
      case 'crons':
        return key.includes('cron') || s.channel === 'cron'
      case 'groups':
        return type === 'group' || key.includes(':group:') || key.includes('group') || type === 'discord'
      default:
        return true
    }
  })

  // Stats
  const activeCount = sessions.filter(s => s.isActive).length
  const totalCount = sessions.length

  // Handle archive
  const handleArchive = async (key: string) => {
    try {
      await fetch(`/api/sessions/${encodeURIComponent(key)}/close`, { method: 'DELETE' })
      setSessions(prev => prev.filter(s => s.key !== key))
    } catch (e) {
      console.error('Failed to archive:', e)
    }
  }

  // Handle send message
  const handleSend = async (sessionKey: string, message: string) => {
    if (!message.trim() || sending) return
    setSending(true)
    try {
      const res = await fetch(`/api/sessions/${encodeURIComponent(sessionKey)}/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message })
      })
      const data = await res.json()
      if (data.ok) {
        setSelectedSession(null)
      }
    } catch (e) {
      console.error('Failed to send:', e)
    } finally {
      setSending(false)
    }
  }

  // Filter tabs
  const tabs: { key: FilterTab, label: string, icon: typeof MessageCircle, count: number }[] = [
    { key: 'all', label: 'All', icon: MessageSquare, count: totalCount },
    { key: 'eman', label: 'E-man', icon: MessageCircle, count: sessions.filter(s => s.type === 'main' || s.key.includes(':main:')).length },
    { key: 'team', label: 'Team', icon: Bot, count: sessions.filter(s => s.type === 'sub-agent' || s.key.includes(':subagent:')).length },
    { key: 'crons', label: 'Crons', icon: Clock, count: sessions.filter(s => s.key.includes('cron')).length },
    { key: 'groups', label: 'Groups', icon: Users, count: sessions.filter(s => s.type === 'group' || s.key.includes(':group:') || s.type === 'discord').length },
  ]

  return (
    <div style={{ padding: m ? 16 : 24, maxWidth: 1200, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ 
          fontSize: m ? 24 : 28, 
          fontWeight: 700, 
          color: TEXT.primary,
          marginBottom: 4,
          display: 'flex',
          alignItems: 'center',
          gap: 12
        }}>
          <span style={{ fontSize: 28 }}>🐺</span>
          Conversations
        </h1>
        <p style={{ fontSize: 13, color: TEXT.tertiary }}>
          Manage your WolfPack sessions • Active: {activeCount} / {totalCount}
        </p>
      </div>

      {/* Filter Tabs */}
      <div style={{ 
        display: 'flex', 
        gap: m ? 8 : 12, 
        marginBottom: 20,
        overflowX: 'auto',
        paddingBottom: 8
      }}>
        {tabs.map(tab => {
          const isActive = activeFilter === tab.key
          const tabAccent = accent(WOLF_ORANGE)
          return (
            <button
              key={tab.key}
              onClick={() => setActiveFilter(tab.key)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: m ? '8px 12px' : '10px 16px',
                borderRadius: 8,
                border: `1px solid ${isActive ? tabAccent.border : GLASS.border}`,
                background: isActive ? tabAccent.bg : 'transparent',
                color: isActive ? TEXT.primary : TEXT.secondary,
                fontSize: 12,
                fontWeight: 500,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s'
              }}
            >
              <tab.icon size={14} />
              {tab.label}
              <span style={{
                fontSize: 10,
                padding: '2px 6px',
                borderRadius: 10,
                background: isActive ? tabAccent.bgHover : GLASS.surface,
                color: TEXT.tertiary
              }}>
                {tab.count}
              </span>
            </button>
          )
        })}
      </div>

      {/* Sessions List */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
          <Loader2 size={24} style={{ color: WOLF_ORANGE, animation: 'spin 1s linear infinite' }} />
        </div>
      ) : filteredSessions.length === 0 ? (
        <GlassCard>
          <div style={{ textAlign: 'center', padding: 40, color: TEXT.tertiary }}>
            <MessageSquare size={32} style={{ opacity: 0.3, marginBottom: 12 }} />
            <p>No sessions found</p>
          </div>
        </GlassCard>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <AnimatePresence>
            {filteredSessions.map((session, idx) => {
              const info = getSessionInfo(session)
              const sessionAccent = accent(info.color)
              
              return (
                <motion.div
                  key={session.key}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.03 }}
                >
                  <GlassCard delay={0} noPad hover>
                    <div style={{ 
                      padding: m ? 12 : 16,
                      display: 'flex',
                      alignItems: 'center',
                      gap: m ? 12 : 16,
                      flexDirection: m ? 'column' : 'row'
                    }}>
                      {/* Icon & Badge */}
                      <div style={{ 
                        width: m ? 48 : 56, 
                        height: m ? 48 : 56, 
                        borderRadius: 12,
                        background: sessionAccent.bg,
                        border: `1px solid ${sessionAccent.border}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: m ? 20 : 24,
                        flexShrink: 0
                      }}>
                        {info.badge}
                      </div>

                      {/* Session Info */}
                      <div style={{ flex: 1, minWidth: 0, width: '100%' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <h3 style={{ 
                            fontSize: 14, 
                            fontWeight: 600, 
                            color: TEXT.primary,
                            margin: 0,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}>
                            {info.label}
                          </h3>
                          {session.isActive && <StatusBadge status="active" pulse size="sm" />}
                        </div>
                        
                        {/* Meta info row */}
                        <div style={{ 
                          display: 'flex', 
                          gap: m ? 8 : 12, 
                          flexWrap: 'wrap',
                          fontSize: 11,
                          color: TEXT.tertiary
                        }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <ChannelIcon channel={session.channel} />
                            {session.channel}
                          </span>
                          <span>•</span>
                          <span>{session.model || 'MiniMax'}</span>
                          <span>•</span>
                          <span>{formatTokens(session.totalTokens)} tokens</span>
                          <span>•</span>
                          <span style={{ color: TEXT.dim }}>{timeAgo(session.updatedAt)}</span>
                        </div>
                      </div>

                      {/* Quick Actions */}
                      <div style={{ 
                        display: 'flex', 
                        gap: 8,
                        flexShrink: 0
                      }}>
                        <button
                          onClick={() => setSelectedSession(session)}
                          title="Reply"
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 8,
                            border: `1px solid ${sessionAccent.border}`,
                            background: sessionAccent.bg,
                            color: TEXT.primary,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 14,
                            transition: 'all 0.15s'
                          }}
                        >
                          💬
                        </button>
                        <button
                          onClick={() => navigate('/costs')}
                          title="View Stats"
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 8,
                            border: `1px solid ${GLASS.border}`,
                            background: 'transparent',
                            color: TEXT.tertiary,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 14,
                            transition: 'all 0.15s'
                          }}
                        >
                          📊
                        </button>
                        <button
                          onClick={() => handleArchive(session.key)}
                          title="Archive"
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 8,
                            border: `1px solid ${GLASS.border}`,
                            background: 'transparent',
                            color: TEXT.tertiary,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 14,
                            transition: 'all 0.15s'
                          }}
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  </GlassCard>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Quick Reply Modal */}
      <AnimatePresence>
        {selectedSession && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.7)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 100,
              padding: m ? 16 : 24
            }}
            onClick={() => setSelectedSession(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={e => e.stopPropagation()}
              style={{
                background: 'rgba(30,30,35,0.95)',
                borderRadius: 16,
                border: `1px solid ${GLASS.border}`,
                width: '100%',
                maxWidth: 500,
                overflow: 'hidden'
              }}
            >
              {/* Modal Header */}
              <div style={{
                padding: 16,
                borderBottom: `1px solid ${GLASS.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ fontSize: 24 }}>{getSessionInfo(selectedSession).badge}</span>
                  <div>
                    <h3 style={{ fontSize: 14, fontWeight: 600, color: TEXT.primary, margin: 0 }}>
                      {getSessionInfo(selectedSession).label}
                    </h3>
                    <p style={{ fontSize: 11, color: TEXT.tertiary, margin: 0 }}>
                      {selectedSession.channel} • {selectedSession.model}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedSession(null)}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 6,
                    border: 'none',
                    background: 'transparent',
                    color: TEXT.tertiary,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <X size={18} />
                </button>
              </div>

              {/* Session Stats */}
              <div style={{
                padding: '12px 16px',
                borderBottom: `1px solid ${GLASS.border}`,
                display: 'flex',
                gap: 24,
                fontSize: 11,
                color: TEXT.tertiary
              }}>
                <span>Tokens: <strong style={{ color: TEXT.primary }}>{formatTokens(selectedSession.totalTokens)}</strong></span>
                <span>Context: <strong style={{ color: TEXT.primary }}>{formatTokens(selectedSession.contextTokens)}</strong></span>
                <span>Last: <strong style={{ color: TEXT.primary }}>{timeAgo(selectedSession.updatedAt)}</strong></span>
              </div>

              {/* Message Input */}
              <div style={{ padding: 16 }}>
                <MessageInput 
                  onSend={(msg) => handleSend(selectedSession.key, msg)}
                  sending={sending}
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  )
}

// Message input component
function MessageInput({ onSend, sending }: { onSend: (msg: string) => void, sending: boolean }) {
  const [text, setText] = useState('')

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault()
    if (text.trim() && !sending) {
      onSend(text)
      setText('')
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 12 }}>
      <input
        type="text"
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder="Type a message..."
        disabled={sending}
        style={{
          flex: 1,
          padding: '12px 16px',
          borderRadius: 10,
          border: `1px solid ${GLASS.border}`,
          background: 'rgba(255,255,255,0.05)',
          color: TEXT.primary,
          fontSize: 13,
          outline: 'none',
          fontFamily: 'inherit'
        }}
        onFocus={e => {
          e.target.style.borderColor = WOLF_ORANGE
          e.target.style.background = 'rgba(255,255,255,0.08)'
        }}
        onBlur={e => {
          e.target.style.borderColor = GLASS.border
          e.target.style.background = 'rgba(255,255,255,0.05)'
        }}
      />
      <button
        type="submit"
        disabled={!text.trim() || sending}
        style={{
          width: 44,
          height: 44,
          borderRadius: 10,
          border: 'none',
          background: text.trim() ? WOLF_ORANGE : GLASS.surface,
          color: text.trim() ? '#000' : TEXT.tertiary,
          cursor: text.trim() && !sending ? 'pointer' : 'not-allowed',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transition: 'all 0.15s'
        }}
      >
        {sending ? (
          <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} />
        ) : (
          <Send size={18} />
        )}
      </button>
    </form>
  )
}
