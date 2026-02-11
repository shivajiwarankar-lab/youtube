import React from 'react';
import { useNavigate } from 'react-router-dom';
import './index.css';

const Home = () => {
    const navigate = useNavigate();

    return (
        <div className="flex-center flex-col" style={{ minHeight: '100vh', gap: '2rem' }}>
            <h1 className="neon-text" style={{ fontSize: '4rem', marginBottom: '1rem', textAlign: 'center' }}>
                <span style={{ color: 'var(--secondary)' }}>Media</span>
                <span style={{ color: 'var(--primary)' }}>Tools</span>
            </h1>

            <div className="flex-center" style={{ gap: '3rem', flexWrap: 'wrap' }}>
                <div
                    className="glass-panel hover-card"
                    onClick={() => navigate('/download')}
                    style={{
                        padding: '3rem',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '1.5rem',
                        width: '300px',
                        textAlign: 'center',
                        transition: 'transform 0.3s ease, box-shadow 0.3s ease'
                    }}
                >
                    <div style={{ fontSize: '4rem' }}>📺</div>
                    <h2 style={{ color: 'var(--primary)' }}>YouTube Downloader</h2>
                    <p style={{ color: 'var(--text-muted)' }}>Download 8K/4K videos and audio from YouTube playlists and channels.</p>
                </div>

                <div
                    className="glass-panel hover-card"
                    onClick={() => navigate('/convert')}
                    style={{
                        padding: '3rem',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '1.5rem',
                        width: '300px',
                        textAlign: 'center',
                        transition: 'transform 0.3s ease, box-shadow 0.3s ease'
                    }}
                >
                    <div style={{ fontSize: '4rem' }}>🎬</div>
                    <h2 style={{ color: 'var(--secondary)' }}>Video Converter</h2>
                    <p style={{ color: 'var(--text-muted)' }}>Convert MOV, AVI, WMV, MKV, WebM, and FLV to MP4 format instantly.</p>
                </div>
            </div>
        </div>
    );
};

export default Home;
