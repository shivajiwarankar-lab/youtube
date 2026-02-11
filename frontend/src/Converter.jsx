import React, { useState, useEffect } from 'react';
import './index.css';

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

const Converter = () => {
    const [file, setFile] = useState(null);
    const [taskId, setTaskId] = useState(null);
    const [status, setStatus] = useState(null); // 'uploading', 'processing', 'completed', 'error'
    const [progress, setProgress] = useState(0);
    const [message, setMessage] = useState('');
    const [outputPath, setOutputPath] = useState(null);
    const [fileSize, setFileSize] = useState(null);

    const handleFileChange = (e) => {
        if (e.target.files && e.target.files[0]) {
            setFile(e.target.files[0]);
            setStatus(null);
            setMessage('');
            setOutputPath(null);
            setProgress(0);
            setFileSize(null);
        }
    };

    const handleConvert = async () => {
        if (!file) return;

        const formData = new FormData();
        formData.append('file', file);

        setStatus('uploading');
        setMessage('Uploading...');
        setProgress(0);

        try {
            const response = await fetch(`${API_BASE}/api/convert`, {
                method: 'POST',
                body: formData,
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.detail || 'Upload failed');
            }

            const data = await response.json();
            setTaskId(data.task_id);
            setStatus('processing');
            setMessage('Queued for conversion...');

        } catch (error) {
            console.error(error);
            setStatus('error');
            setMessage(`Error: ${error.message}`);
        }
    };

    // Polling effect
    useEffect(() => {
        let interval;
        if (taskId && status === 'processing') {
            interval = setInterval(async () => {
                try {
                    const res = await fetch(`${API_BASE}/api/convert/${taskId}`);
                    if (!res.ok) return;

                    const data = await res.json();

                    if (data.status === 'processing') {
                        setProgress(data.progress);
                        setMessage(data.message || 'Converting...');
                    } else if (data.status === 'completed') {
                        setStatus('completed');
                        setProgress(100);
                        setMessage(data.message);
                        setOutputPath(data.output_path);
                        setFileSize(data.file_size);
                        setTaskId(null); // Stop polling
                    } else if (data.status === 'error') {
                        setStatus('error');
                        setMessage(data.message);
                        setTaskId(null); // Stop polling
                    }
                } catch (err) {
                    console.error("Polling error", err);
                }
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [taskId, status]);

    const formatBytes = (bytes, decimals = 2) => {
        if (!+bytes) return '0 Bytes';
        const k = 1024;
        const dm = decimals < 0 ? 0 : decimals;
        const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
    }

    return (
        <div className="app-container flex-col flex-center" style={{ minHeight: '100vh', gap: '2rem' }}>
            <h1 className="neon-text" style={{ fontSize: '3rem', marginBottom: '1rem' }}>
                <span style={{ color: 'var(--secondary)' }}>Video</span>
                <span style={{ color: 'var(--primary)' }}>Converter</span>
            </h1>

            <div className="glass-panel" style={{ padding: '3rem', width: '100%', maxWidth: '600px', display: 'flex', flexDirection: 'column', gap: '2rem', alignItems: 'center' }}>
                <div
                    style={{
                        border: '2px dashed var(--glass-border)',
                        borderRadius: '12px',
                        padding: '3rem',
                        width: '100%',
                        textAlign: 'center',
                        background: 'rgba(255,255,255,0.02)',
                        cursor: 'pointer',
                        position: 'relative'
                    }}
                >
                    <input
                        type="file"
                        accept=".mov,.avi,.wmv,.mkv,.webm,.flv"
                        onChange={handleFileChange}
                        style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            width: '100%',
                            height: '100%',
                            opacity: 0,
                            cursor: 'pointer'
                        }}
                    />
                    <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>📂</div>
                    <p style={{ fontSize: '1.2rem', fontWeight: 'bold' }}>
                        {file ? file.name : "Drag & Drop or Click to Upload"}
                    </p>
                    <p style={{ color: 'var(--text-muted)' }}>
                        Supported: MOV, AVI, WMV, MKV, WebM, FLV
                    </p>
                </div>

                {(status === 'uploading' || status === 'processing') && (
                    <div style={{ width: '100%', textAlign: 'center' }}>
                        <div style={{ marginBottom: '1rem', fontSize: '1.2rem', color: 'var(--primary)' }}>
                            {message}
                        </div>

                        {status === 'processing' && (
                            <div className="spinner" style={{
                                width: '50px',
                                height: '50px',
                                border: '4px solid rgba(255, 255, 255, 0.1)',
                                borderTop: '4px solid var(--primary)',
                                borderRadius: '50%',
                                margin: '0 auto',
                                animation: 'spin 1s linear infinite'
                            }}></div>
                        )}

                        <p style={{ marginTop: '1rem', color: 'var(--text-muted)' }}>
                            {status === 'uploading' ? 'Please wait while we upload your file.' : 'This might take a moment depending on the video size.'}
                        </p>
                    </div>
                )}

                {status === 'error' && (
                    <div style={{ color: '#ff0055', textAlign: 'center', fontWeight: 'bold' }}>
                        {message}
                    </div>
                )}

                {status === 'completed' && (
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>✅</div>
                        <p style={{ color: 'var(--primary)', fontWeight: 'bold', marginBottom: '1rem', fontSize: '1.2rem' }}>Conversion Complete!</p>

                        <div className="glass-panel" style={{ background: 'rgba(0, 242, 255, 0.1)', padding: '1rem', marginTop: '1rem', textAlign: 'left' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                <span style={{ color: 'var(--text-muted)' }}>File Size:</span>
                                <span style={{ fontWeight: 'bold' }}>{formatBytes(fileSize)}</span>
                            </div>
                            <p style={{ margin: '0 0 0.5rem 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>Saved to:</p>
                            <code style={{ wordBreak: 'break-all', color: '#fff', fontSize: '0.9rem' }}>{outputPath}</code>
                        </div>

                        <button
                            className="btn-secondary"
                            style={{ marginTop: '1.5rem' }}
                            onClick={() => {
                                setFile(null);
                                setStatus(null);
                                setTaskId(null);
                            }}
                        >
                            Convert Another Video
                        </button>
                    </div>
                )}

                {!status && file && (
                    <button className="btn-primary" style={{ width: '100%', padding: '1rem', fontSize: '1.2rem' }} onClick={handleConvert}>
                        Convert to MP4
                    </button>
                )}

                <a href="/" style={{ color: 'var(--text-muted)', textDecoration: 'none', marginTop: '1rem' }}>
                    &larr; Back to Home
                </a>
            </div>
        </div>
    );
};

export default Converter;
