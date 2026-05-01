import React, { useState, useEffect, useRef } from 'react'
import './App.css'

const ParticleBackground = ({ accent }) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let particles = [];
    let animationFrameId;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };

    class Particle {
      constructor() {
        this.reset();
      }
      reset() {
        this.x = Math.random() * canvas.width;
        this.y = Math.random() * canvas.height;
        this.vx = (Math.random() - 0.5) * 0.5;
        this.vy = (Math.random() - 0.5) * 0.5;
        this.size = Math.random() * 2;
      }
      update() {
        this.x += this.vx;
        this.y += this.vy;
        if (this.x < 0 || this.x > canvas.width) this.vx *= -1;
        if (this.y < 0 || this.y > canvas.height) this.vy *= -1;
      }
      draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fillStyle = accent === 'gold' ? 'rgba(245, 158, 11, 0.2)' : 
                        accent === 'blue' ? 'rgba(59, 130, 246, 0.2)' : 
                        'rgba(99, 102, 241, 0.2)';
        ctx.fill();
      }
    }

    const init = () => {
      particles = Array.from({ length: 80 }, () => new Particle());
    };

    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach(p => {
        p.update();
        p.draw();
      });
      animationFrameId = requestAnimationFrame(animate);
    };

    window.addEventListener('resize', resize);
    resize();
    init();
    animate();

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(animationFrameId);
    };
  }, [accent]);

  return <canvas ref={canvasRef} style={{ position: 'fixed', top: 0, left: 0, pointerEvents: 'none', zIndex: -1 }} />;
};

function App() {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [fontType, setFontType] = useState('sans')
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'dark')
  const [accent, setAccent] = useState(localStorage.getItem('accent') || 'purple')
  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState('notes') // 'notes' or 'report'

  useEffect(() => {
    document.body.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    document.body.setAttribute('data-accent', accent);
    localStorage.setItem('accent', accent);
  }, [accent]);

  const handleSummarize = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    setResult(null)
    setSearchQuery('')
    setViewMode('notes')
    
    try {
      const response = await fetch('http://localhost:8000/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      })
      
      const data = await response.json()
      if (response.ok) {
        setResult(data)
      } else {
        setError(data.detail || 'Something went wrong')
      }
    } catch (err) {
      setError('Failed to connect to backend')
    } finally {
      setLoading(false)
    }
  }

  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');

  return (
    <main className="container animate-fade-in">
      <ParticleBackground accent={accent} />
      
      <div className="top-actions">
        <div className="palette-switcher">
          <div className={`color-dot purple ${accent === 'purple' ? 'active' : ''}`} style={{background: '#6366f1'}} onClick={() => setAccent('purple')} />
          <div className={`color-dot blue ${accent === 'blue' ? 'active' : ''}`} style={{background: '#3b82f6'}} onClick={() => setAccent('blue')} />
          <div className={`color-dot gold ${accent === 'gold' ? 'active' : ''}`} style={{background: '#f59e0b'}} onClick={() => setAccent('gold')} />
        </div>
        <button className="theme-toggle" onClick={toggleTheme}>
          {theme === 'dark' ? '☀️ Light' : '🌙 Dark'} Mode
        </button>
      </div>

      <header>
        <h1 className="title-gradient">SummarizeTube</h1>
        <p>The intelligence layer for any YouTube video transcript.</p>
      </header>

      <section className="input-section">
        <form onSubmit={handleSummarize} className="input-group">
          <input
            type="text"
            placeholder="Paste YouTube URL here..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="glass"
          />
          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? "Analyzing..." : "Summarize"}
          </button>
        </form>
        {error && <p className="error-message animate-fade-in">{error}</p>}
      </section>

      <section className="result-section">
        {loading ? (
          <div className="summary-card glass animate-fade-in">
            <div style={{ marginBottom: '2rem', textAlign: 'center' }}>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Analyzing large-scale video intelligence...</p>
            </div>
            <div className="skeleton-point"><div className="skeleton-ts"></div><div className="skeleton-text"></div></div>
            <div className="skeleton-point"><div className="skeleton-ts"></div><div className="skeleton-text" style={{width: '90%'}}></div></div>
            <div className="skeleton-point"><div className="skeleton-ts"></div><div className="skeleton-text" style={{width: '75%'}}></div></div>
          </div>
        ) : result ? (
          <div className="results-wrapper animate-fade-in">
            <div className="metadata-card glass animate-fade-up">
              <div className="thumb-container">
                <img src={result.thumbnail} alt="Video Thumbnail" />
              </div>
              <div className="meta-info">
                <span className="channel-name">{result.channel}</span>
                <h3>{result.title}</h3>
                <span className="view-count">{result.views.toLocaleString()} views</span>
              </div>
            </div>

            <div className="summary-card glass animate-fade-up">
              <div className="view-toggle">
                <button 
                  className={`toggle-btn ${viewMode === 'notes' ? 'active' : ''}`}
                  onClick={() => setViewMode('notes')}
                >
                  📝 TIMESTAMPED NOTES
                </button>
                <button 
                  className={`toggle-btn ${viewMode === 'report' ? 'active' : ''}`}
                  onClick={() => setViewMode('report')}
                >
                  🔬 INTELLIGENCE REPORT
                </button>
              </div>

              {viewMode === 'notes' ? (
                <>
                  <div className="summary-header">
                    <h2>Summary Engine</h2>
                    <div className="font-picker">
                      <button className={fontType === 'sans' ? 'active' : ''} onClick={() => setFontType('sans')}>Sans</button>
                      <button className={fontType === 'serif' ? 'active' : ''} onClick={() => setFontType('serif')}>Serif</button>
                      <button className={fontType === 'mono' ? 'active' : ''} onClick={() => setFontType('mono')}>Mono</button>
                      <button className={fontType === 'italic' ? 'active' : ''} onClick={() => setFontType('italic')}>Italic</button>
                    </div>
                  </div>

                  <div className="search-container">
                    <input 
                      type="text" 
                      placeholder="Search in summary..." 
                      className="search-input"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>

                  <div className={`summary-content font-${fontType}`}>
                    {result.summary.split('\n\n')
                      .filter(point => point.toLowerCase().includes(searchQuery.toLowerCase()))
                      .map((point, index) => {
                        const cleanPoint = point.replace('• ', '').replace(/\*\*/g, '');
                        const tsMatch = cleanPoint.match(/^\[\d{2}:\d{2}\]/);
                        const timestamp = tsMatch ? tsMatch[0] : '';
                        const text = cleanPoint.replace(timestamp, '').trim();

                        return (
                          <div 
                            key={index} 
                            className="point-item animate-fade-up" 
                            style={{ animationDelay: `${index * 0.08}s` }}
                          >
                            {timestamp && <span className="timestamp-badge">{timestamp}</span>}
                            <span>{text}</span>
                          </div>
                        );
                    })}
                  </div>
                </>
              ) : (
                <div className="report-document">
                  <section className="report-section">
                    <div className="section-label">Strategic Overview</div>
                    <div className="exec-summary">
                      {result.intel_report.overview}
                    </div>
                  </section>

                  <section className="report-section">
                    <div className="section-label">Strategic Pillars</div>
                    <div className="pillar-grid">
                      {result.intel_report.pillars.map((pillar, i) => (
                        <div key={i} className="pillar-card">
                          <h4>{pillar.title}</h4>
                          <p>{pillar.content}</p>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="report-section">
                    <div className="section-label">The Final Verdict</div>
                    <div className="verdict-box">
                      {result.intel_report.verdict}
                    </div>
                  </section>

                  <section className="report-section">
                    <div className="section-label">Dossier Metrics</div>
                    <div className="intel-grid">
                      <div className="intel-badge">
                        <span className="badge-label">Information Depth</span>
                        <span className="badge-value">{result.intel_report.complexity}</span>
                      </div>
                      <div className="intel-badge">
                        <span className="badge-label">Reading Time</span>
                        <span className="badge-value">{result.intel_report.reading_time}</span>
                      </div>
                    </div>
                  </section>
                </div>
              )}

              <div className="stats-row">
                <div className="stat-item">
                  <span className="stat-value">{result.full_transcript_length}</span>
                  <span className="stat-label">Characters Analysed</span>
                </div>
                <div className="stat-item">
                  <span className="stat-value">{result.summary.split('•').length - 1}</span>
                  <span className="stat-label">Key Points Extracted</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="empty-state">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M21 15V19C21 19.5304 20.7893 20.0391 20.4142 20.4142C20.0391 20.7893 19.5304 21 19 21H5C4.46957 21 3.96086 20.7893 3.58579 20.4142C3.21071 20.0391 3 19.5304 3 19V15" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M7 10L12 15L17 10" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M12 15V3" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <p>Ready to unlock insights. Enter a video URL above.</p>
          </div>
        )}
      </section>
    </main>
  )
}

export default App
