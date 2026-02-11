import { useState, useEffect } from 'react'
import './index.css'

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

const PlaylistView = ({ videoInfo, onDownload, onClose }) => {
    const [selected, setSelected] = useState(new Set());
    const [quality, setQuality] = useState('best'); // Format selector

    const qualityOptions = [
        { label: 'Best Quality (Video)', value: 'bestvideo+bestaudio/best' },
        { label: '4K (2160p)', value: 'bestvideo[height<=2160]+bestaudio/best[height<=2160]' },
        { label: '1080p', value: 'bestvideo[height<=1080]+bestaudio/best[height<=1080]' },
        { label: '720p', value: 'bestvideo[height<=720]+bestaudio/best[height<=720]' },
        { label: 'Audio Only (Best)', value: 'bestaudio/best' }
    ];

    const toggleSelect = (id) => {
        const newSelected = new Set(selected);
        if (newSelected.has(id)) newSelected.delete(id);
        else newSelected.add(id);
        setSelected(newSelected);
    }

    const toggleAll = () => {
        if (selected.size === videoInfo.entries.length) {
            setSelected(new Set());
        } else {
            setSelected(new Set(videoInfo.entries.map(e => e.id)));
        }
    }

    return (
        <div className="flex-col gap-4">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.05)', padding: '1rem', borderRadius: '8px' }}>
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <button className="btn-secondary" onClick={toggleAll}>
                        {selected.size === videoInfo.entries.length ? 'Deselect All' : 'Select All'}
                    </button>

                    {/* Quality Selector */}
                    <select
                        value={quality}
                        onChange={(e) => setQuality(e.target.value)}
                        className="glass-input"
                        style={{ padding: '0.5rem', width: 'auto', minWidth: '150px' }}
                    >
                        {qualityOptions.map(opt => (
                            <option key={opt.value} value={opt.value} style={{ color: '#000' }}>
                                {opt.label}
                            </option>
                        ))}
                    </select>
                </div>

                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                    <button
                        className="btn-primary"
                        disabled={selected.size === 0}
                        onClick={() => onDownload(Array.from(selected), quality)}
                    >
                        Download Selected ({selected.size})
                    </button>
                    <button
                        onClick={onClose}
                        className="btn-secondary"
                        style={{ color: '#ff0055', borderColor: 'rgba(255, 0, 85, 0.5)' }}
                    >
                        Close
                    </button>
                </div>
            </div>

            <div style={{ maxHeight: '400px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.5rem', paddingRight: '0.5rem' }}>
                {videoInfo.entries.map(entry => (
                    <div key={entry.id} className="glass-panel" style={{ display: 'flex', gap: '1rem', alignItems: 'center', padding: '0.5rem' }}>
                        <input
                            type="checkbox"
                            checked={selected.has(entry.id)}
                            onChange={() => toggleSelect(entry.id)}
                            style={{ width: '20px', height: '20px', cursor: 'pointer', accentColor: 'var(--primary)' }}
                        />
                        <img src={entry.thumbnail} style={{ width: '80px', borderRadius: '4px' }} alt="" />
                        <div style={{ flex: 1, overflow: 'hidden' }}>
                            <div style={{ whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden', fontWeight: 'bold' }}>{entry.title}</div>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{(entry.duration / 60).toFixed(1)} mins</div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    )
}

function Downloader() {
    const [url, setUrl] = useState('');
    const [videoInfo, setVideoInfo] = useState(null);
    const [loading, setLoading] = useState(false);
    const [queue, setQueue] = useState([]);
    const [activeTab, setActiveTab] = useState('video'); // 'video' or 'audio'
    const [toast, setToast] = useState(null);

    const showToast = (message, type = 'success') => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 3000);
    };

    // Fetch queue periodically
    useEffect(() => {
        const fetchQueue = async () => {
            try {
                const res = await fetch(`${API_BASE}/api/queue`);
                const data = await res.json();
                setQueue(data);
            } catch (err) {
                console.error("Failed to fetch queue", err);
            }
        };

        fetchQueue(); // initial
        const interval = setInterval(fetchQueue, 1000); // Poll every second
        return () => clearInterval(interval);
    }, []);

    const handleAnalyze = async () => {
        if (!url) return;
        setLoading(true);
        setVideoInfo(null);
        try {
            const res = await fetch(`${API_BASE}/api/analyze`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url })
            });
            const data = await res.json();
            if (data.error) {
                showToast("Error: " + data.error, 'error');
            } else {
                setVideoInfo(data);
            }
        } catch (err) {
            showToast("Failed to connect to backend", 'error');
        } finally {
            setLoading(false);
        }
    };

    const [targetExt, setTargetExt] = useState('mp4'); // Global format target
    const [downloadType, setDownloadType] = useState('video'); // video, audio, both
    const formats_list = ['mp4', 'webm', 'mkv', 'mov', 'avi', 'wmv'];

    const handleDownload = async (format, overrideUrl = null, overrideTitle = null) => {
        try {
            const commonData = {
                url: overrideUrl || url,
                title: overrideTitle || videoInfo.title,
                desired_ext: targetExt,
            };

            if (downloadType === 'both') {
                // Trigger Video Download (Video + Audio)
                await fetch(`${API_BASE}/api/queue`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        ...commonData,
                        format_id: format.format_id,
                        download_type: 'video'
                    })
                });

                // Trigger Audio Download
                // Find a decent audio format or just use 'bestaudio'
                await fetch(`${API_BASE}/api/queue`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        ...commonData,
                        format_id: 'bestaudio', // standard audio target
                        download_type: 'audio'
                    })
                });
                showToast("Video & Separate Audio added to queue!");
            } else {
                // Standard Single Download
                await fetch(`${API_BASE}/api/queue`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        ...commonData,
                        format_id: format.format_id,
                        download_type: downloadType
                    })
                });
                showToast(overrideUrl ? "Added to queue!" : "Added to queue!");
            }
        } catch (err) {
            showToast("Failed to add to queue", 'error');
        }
    };

    const handleRemove = async (itemId) => {
        try {
            await fetch(`${API_BASE}/api/queue/${itemId}`, { method: 'DELETE' });
            showToast("Removed from history", 'success');
            // Optimistic update
            setQueue(queue.filter(i => i.id !== itemId));
        } catch (err) {
            showToast("Failed to remove", 'error');
        }
    };

    const handleCancel = async (itemId) => {
        try {
            await fetch(`${API_BASE}/api/queue/${itemId}/cancel`, { method: 'POST' });
            showToast("Download cancelled", 'success');
        } catch (err) {
            showToast("Failed to cancel", 'error');
        }
    };

    const activeDownloads = queue.filter(i => ['pending', 'downloading'].includes(i.status));
    const recentDownloads = queue.filter(i => ['completed', 'cancelled', 'error'].includes(i.status));

    return (
        <div className="app-container">
            {toast && (
                <div className="toast-notification slide-in-top" style={{
                    position: 'fixed',
                    top: '20px',
                    right: '20px',
                    background: toast.type === 'error' ? 'rgba(255, 0, 85, 0.9)' : 'rgba(0, 242, 255, 0.9)',
                    color: '#fff',
                    padding: '1rem 2rem',
                    borderRadius: '12px',
                    boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
                    zIndex: 1000,
                    fontWeight: 'bold',
                    backdropFilter: 'blur(10px)',
                    border: '1px solid rgba(255,255,255,0.2)'
                }}>
                    {toast.message}
                </div>
            )}

            <header className="flex-center flex-col gap-2" style={{ marginBottom: '3rem' }}>
                <h1 className="neon-text" style={{ fontSize: '3rem', margin: 0 }}>
                    <span style={{ color: 'var(--secondary)' }}>Y</span>ou<span style={{ color: 'var(--primary)' }}>Tube</span> DL
                </h1>
                <p style={{ color: 'var(--text-muted)' }}>Premium 8K/4K Video & Audio Downloader</p>
            </header>

            {/* Input Section */}
            <div className="glass-panel flex-col gap-2" style={{ marginBottom: '2rem' }}>
                <div style={{ display: 'flex', gap: '1rem' }}>
                    <input
                        type="text"
                        className="glass-input"
                        placeholder="Paste YouTube Link here..."
                        value={url}
                        onChange={(e) => setUrl(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleAnalyze()}
                    />
                    <button className="btn-primary" onClick={handleAnalyze} disabled={loading}>
                        {loading ? 'Analyzing...' : 'Analyze'}
                    </button>
                </div>
            </div>

            {/* Configuration Selectors (Global for results) */}
            {videoInfo && (
                <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
                    {/* Target Format */}
                    <div className="glass-panel slide-up" style={{ flex: 1, padding: '1rem', display: 'flex', alignItems: 'center', gap: '1rem', border: '1px solid var(--primary)' }}>
                        <span style={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>Format:</span>
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                            {formats_list.map(ext => (
                                <button
                                    key={ext}
                                    onClick={() => setTargetExt(ext)}
                                    className={`btn-secondary`}
                                    style={{
                                        padding: '0.4rem 0.8rem',
                                        fontSize: '0.8rem',
                                        background: targetExt === ext ? 'var(--primary)' : 'rgba(255,255,255,0.05)',
                                        color: targetExt === ext ? '#000' : '#fff'
                                    }}
                                >
                                    {ext.toUpperCase()}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Download Type */}
                    <div className="glass-panel slide-up" style={{ flex: 1, padding: '1rem', display: 'flex', alignItems: 'center', gap: '1rem', border: '1px solid #ff0055' }}>
                        <span style={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>Include:</span>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            {[
                                { id: 'video', label: 'VIDEO', icon: '🎬' },
                                { id: 'audio', label: 'AUDIO', icon: '🎵' },
                                { id: 'both', label: 'BOTH (SEPARATE)', icon: '📦' }
                            ].map(type => (
                                <button
                                    key={type.id}
                                    onClick={() => {
                                        setDownloadType(type.id);
                                        // Auto switch tabs if needed
                                        if (type.id === 'audio') setActiveTab('audio');
                                        else setActiveTab('video');
                                    }}
                                    className={`btn-secondary`}
                                    style={{
                                        padding: '0.4rem 0.8rem',
                                        fontSize: '0.8rem',
                                        background: downloadType === type.id ? '#ff0055' : 'rgba(255,255,255,0.05)',
                                        color: '#fff',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.3rem'
                                    }}
                                >
                                    <span>{type.icon}</span>
                                    <span>{type.label}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '3rem' }}>

                {/* Main Content Area (Video Info) */}
                <div className="flex-col gap-4">
                    {videoInfo && videoInfo.type === 'playlist' ? (
                        /* PLAYLIST UI */
                        <div className="glass-panel slide-up">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                                <div>
                                    <h2 style={{ margin: '0 0 0.5rem 0' }}>{videoInfo.title}</h2>
                                    <p style={{ color: 'var(--text-muted)', margin: 0 }}>Playlist • {videoInfo.count} videos</p>
                                </div>
                                <div style={{ display: 'flex', gap: '1rem' }}>
                                </div>
                            </div>

                            <PlaylistView
                                videoInfo={videoInfo}
                                onClose={() => setVideoInfo(null)}
                                onDownload={(selectedIds, formatString) => {
                                    selectedIds.forEach(id => {
                                        const video = videoInfo.entries.find(v => v.id === id);
                                        if (video) {
                                            handleDownload({ format_id: formatString }, video.url, video.title);
                                        }
                                    });
                                }} />
                        </div>
                    ) : videoInfo ? (
                        /* SINGLE VIDEO UI */
                        <div className="glass-panel slide-up">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem' }}>
                                <div style={{ display: 'flex', gap: '1.5rem' }}>
                                    <img
                                        src={videoInfo.thumbnail}
                                        alt="Thumbnail"
                                        style={{ width: '200px', borderRadius: '12px', objectFit: 'cover' }}
                                    />
                                    <div>
                                        <h2 style={{ margin: '0 0 0.5rem 0' }}>{videoInfo.title}</h2>
                                        <p style={{ color: 'var(--text-muted)', margin: 0 }}>{videoInfo.channel} • {videoInfo.duration_string}</p>
                                    </div>
                                    <button
                                        onClick={() => setVideoInfo(null)}
                                        className="btn-secondary"
                                        style={{ color: '#ff0055', borderColor: 'rgba(255, 0, 85, 0.5)', padding: '0.2rem 0.5rem', fontSize: '0.8rem' }}
                                    >
                                        ✕
                                    </button>
                                </div>
                            </div>

                            {/* Format Tabs */}
                            <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.5rem' }}>
                                <button
                                    className={`btn-secondary ${activeTab === 'video' ? 'active-tab' : ''}`}
                                    style={{ background: activeTab === 'video' ? 'var(--primary)' : 'transparent', color: activeTab === 'video' ? '#000' : 'white' }}
                                    onClick={() => setActiveTab('video')}
                                >
                                    Video Formats
                                </button>
                                <button
                                    className={`btn-secondary ${activeTab === 'audio' ? 'active-tab' : ''}`}
                                    style={{ background: activeTab === 'audio' ? 'var(--primary)' : 'transparent', color: activeTab === 'audio' ? '#000' : 'white' }}
                                    onClick={() => setActiveTab('audio')}
                                >
                                    Audio Only
                                </button>
                            </div>

                            {/* Format List */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '1rem' }}>
                                {(() => {
                                    if (activeTab === 'audio') {
                                        return videoInfo.formats
                                            .filter(f => f.type === 'audio')
                                            .slice(0, 12)
                                            .map((fmt, i) => (
                                                <div key={i} className="glass-panel" style={{ padding: '1rem', textAlign: 'center', cursor: 'pointer', border: '1px solid var(--glass-border)' }} onClick={() => handleDownload(fmt)}>
                                                    <div style={{ fontWeight: 'bold', fontSize: '1.2rem', color: 'var(--primary)', marginBottom: '0.2rem' }}>AUDIO</div>
                                                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{fmt.ext.toUpperCase()}</div>
                                                    <div style={{ fontSize: '0.8rem', marginTop: '0.5rem' }}>{fmt.filesize || fmt.filesize_approx ? (Number((fmt.filesize || fmt.filesize_approx) / 1024 / 1024).toFixed(1) + ' MB') : 'Unknown'}</div>
                                                </div>
                                            ));
                                    }

                                    // Group Video by Resolution
                                    const resolutions = {};
                                    videoInfo.formats
                                        .filter(f => f.type === 'video')
                                        .forEach(f => {
                                            if (!resolutions[f.label] || (f.filesize || 0) > (resolutions[f.label].filesize || 0)) {
                                                resolutions[f.label] = f;
                                            }
                                        });

                                    return Object.values(resolutions)
                                        .sort((a, b) => {
                                            const getRes = (l) => parseInt(l) || 0;
                                            return getRes(b.label) - getRes(a.label);
                                        })
                                        .map((fmt, i) => (
                                            <div key={i} className="glass-panel resolution-card" style={{ padding: '1.5rem 1rem', textAlign: 'center', cursor: 'pointer', border: '1px solid var(--glass-border)', transition: 'all 0.2s' }} onClick={() => handleDownload(fmt)}>
                                                <div style={{ fontWeight: 'bold', fontSize: '1.5rem', color: 'var(--primary)', marginBottom: '0.2rem' }}>
                                                    {fmt.label}
                                                </div>
                                                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                                                    {downloadType === 'both' ? 'Video + Separate Mp3' : 'High Quality'}
                                                </div>
                                                <div style={{ fontSize: '0.9rem', marginTop: '0.8rem', fontWeight: 'bold' }}>
                                                    {fmt.filesize || fmt.filesize_approx ? (Number((fmt.filesize || fmt.filesize_approx) / 1024 / 1024).toFixed(1) + ' MB') : 'Estimate...'}
                                                </div>
                                            </div>
                                        ));
                                })()}
                            </div>
                        </div>
                    ) : null}
                </div>

                {/* Queue Content Area (Active Downloads) */}
                <div className="flex-col gap-2">
                    {activeDownloads.length > 0 && <h3 style={{ margin: '0 0 1rem 0' }}>Active Downloads</h3>}
                    {activeDownloads.length === 0 && <p style={{ color: 'var(--text-muted)', textAlign: 'center' }}>No active downloads</p>}

                    {activeDownloads.map((item) => (
                        <div key={item.id} className="glass-panel" style={{ padding: '1rem' }}>
                            <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginBottom: '0.5rem', fontWeight: 'bold' }}>
                                {item.title}
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.3rem' }}>
                                <span>{item.format_id}</span>
                                <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <strong style={{ color: 'var(--primary)' }}>{Math.round(item.progress)}%</strong>
                                    {item.status}
                                    <button
                                        onClick={() => handleCancel(item.id)}
                                        style={{
                                            background: 'rgba(255, 0, 85, 0.2)',
                                            border: '1px solid rgba(255, 0, 85, 0.5)',
                                            color: '#ff0055',
                                            borderRadius: '4px',
                                            padding: '2px 6px',
                                            cursor: 'pointer',
                                            fontSize: '0.7rem'
                                        }}
                                    >
                                        Cancel
                                    </button>
                                </span>
                            </div>

                            {/* Progress Bar */}
                            <div style={{ height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                                <div style={{
                                    height: '100%',
                                    width: `${item.progress}%`,
                                    background: item.status === 'error' ? 'red' : 'var(--primary)',
                                    transition: 'width 0.3s ease'
                                }}></div>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', marginTop: '0.3rem', color: 'var(--text-muted)' }}>
                                <span>{item.speed}</span>
                                <span>{item.eta}</span>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Recent Downloads Section (Bottom) */}
                {recentDownloads.length > 0 && (
                    <div className="flex-col gap-2">
                        <h3 style={{ margin: '0 0 1rem 0' }}>Recent Downloads</h3>
                        <div style={{ display: 'flex', gap: '1rem', overflowX: 'auto', paddingBottom: '1rem' }}>
                            {recentDownloads.slice().reverse().map(item => (
                                <div key={item.id} className="glass-panel" style={{ minWidth: '250px', padding: '1rem', position: 'relative' }}>
                                    <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 'bold', marginBottom: '0.5rem' }}>
                                        {item.title}
                                    </div>
                                    <div style={{ fontSize: '0.8rem', color: item.status === 'completed' ? 'var(--primary)' : 'red' }}>
                                        {item.status.toUpperCase()}
                                    </div>
                                    {item.filename && <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.2rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.filename.split('/').pop()}</div>}

                                    <button
                                        onClick={() => handleRemove(item.id)}
                                        style={{
                                            position: 'absolute',
                                            top: '10px',
                                            right: '10px',
                                            background: 'transparent',
                                            border: 'none',
                                            color: 'var(--text-muted)',
                                            cursor: 'pointer',
                                            fontSize: '1rem'
                                        }}
                                        title="Remove from history"
                                    >
                                        ✕
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

            </div>
        </div >
    )
}

export default Downloader
