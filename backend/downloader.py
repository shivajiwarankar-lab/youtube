import yt_dlp

def get_video_info(url: str):
    ydl_opts = {
        'quiet': True,
        'no_warnings': True,
        'extract_flat': 'in_playlist', # Just get metadata for playlists, don't download formats yet
    }

    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        try:
            info = ydl.extract_info(url, download=False)
        except Exception as e:
            return {"error": str(e)}

    # Check if playlist
    if 'entries' in info:
        # It's a playlist
        entries = []
        for entry in info['entries']:
            if entry:
                entries.append({
                    'id': entry.get('id'),
                    'title': entry.get('title'),
                    'thumbnail': entry.get('thumbnails')[0]['url'] if entry.get('thumbnails') else None,
                    'duration': entry.get('duration'),
                    'url': entry.get('url') or f"https://www.youtube.com/watch?v={entry.get('id')}"
                })
        return {
            "type": "playlist",
            "title": info.get('title'),
            "count": len(entries),
            "entries": entries
        }

    # It's a single video (existing logic)
    formats = []
    
    # We want to capture EVERYTHING available
    for f in info.get('formats', []):
        # Basic filtering to remove formats without files
        if not f.get('url'):
            continue
            
        fmt = {
            'format_id': f.get('format_id'),
            'ext': f.get('ext'),
            'resolution': f.get('resolution'),
            'filesize': f.get('filesize'),
            'filesize_approx': f.get('filesize_approx'),
            'vcodec': f.get('vcodec'),
            'acodec': f.get('acodec'),
            'fps': f.get('fps'),
            'note': f.get('format_note'),
            'type': 'video' if f.get('vcodec') != 'none' else 'audio'
        }
        
        # Add a human-readable label
        if fmt['type'] == 'video':
            res = f.get('height')
            if res:
                fmt['label'] = f"{res}p"
            else:
                fmt['label'] = "Unknown"
        else:
            fmt['label'] = "Audio Only"
            
        formats.append(fmt)

    # Sort formats: higher resolution first for video, higher bitrate for audio
    # distinct lists for easier frontend consumption
    
    return {
        "type": "video",
        "title": info.get('title'),
        "thumbnail": info.get('thumbnail'),
        "channel": info.get('uploader'),
        "duration": info.get('duration'),
        "formats": formats
    }

if __name__ == "__main__":
    # Test
    url = "https://www.youtube.com/watch?v=BaW_jenozKc"
    print(get_video_info(url))
