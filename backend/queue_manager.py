import asyncio
import uuid
from typing import Dict, List, Optional
from pydantic import BaseModel
import yt_dlp
import os
from yt_dlp.utils import DownloadError

class DownloadItem(BaseModel):
    id: str
    url: str
    title: str
    format_id: str
    status: str  # pending, downloading, completed, error
    progress: float
    speed: str
    eta: str
    desired_ext: str = "mp4"
    download_type: str = "both"
    filename: Optional[str] = None
    error: Optional[str] = None

class QueueManager:
    def __init__(self):
        self.queue: Dict[str, DownloadItem] = {}
        # We calculate active_downloads dynamically now or track it
        self.max_concurrent = 4

    @property
    def active_downloads(self):
        return sum(1 for item in self.queue.values() if item.status == 'downloading')

    def add_to_queue(self, url: str, format_id: str, title: str, desired_ext: str = "mp4", download_type: str = "both") -> str:
        item_id = str(uuid.uuid4())
        item = DownloadItem(
            id=item_id,
            url=url,
            title=title,
            format_id=format_id,
            desired_ext=desired_ext,
            download_type=download_type,
            status="pending",
            progress=0,
            speed="0",
            eta="0"
        )
        self.queue[item_id] = item
        # Try to start
        self._process_queue()
        return item_id

    def get_queue(self) -> List[DownloadItem]:
        return list(self.queue.values())

    def update_progress(self, item_id: str, d: dict):
        if item_id not in self.queue:
            return
            
        item = self.queue[item_id]
        
        # If user cancelled, don't overwrite status or process update
        if item.status == 'cancelled':
            return
        
        # Regex to strip ANSI escape codes
        import re
        ansi_escape = re.compile(r'\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])')

        if d['status'] == 'downloading':
            # Only update status if it's not already something final (though here we know it isn't cancelled)
            item.status = 'downloading'
            total = d.get('total_bytes') or d.get('total_bytes_estimate') or 0
            downloaded = d.get('downloaded_bytes') or 0
            
            if total > 0:
                item.progress = (downloaded / total) * 100
            
            raw_speed = d.get('_speed_str', 'N/A')
            raw_eta = d.get('_eta_str', 'N/A')
            
            item.speed = ansi_escape.sub('', raw_speed).strip()
            item.eta = ansi_escape.sub('', raw_eta).strip()
            
        elif d['status'] == 'finished':
            # Even if finished, check if we cancelled explicitly in the meantime (rare but possible)
            if item.status != 'cancelled':
                item.status = 'completed'
                item.progress = 100
                item.filename = d.get('filename')
                # Trigger next
                self._process_queue()
            
        if d.get('filename'):
            item.filename = d.get('filename')

    def cancel_download(self, item_id: str):
        if item_id in self.queue:
            item = self.queue[item_id]
            prev_status = item.status
            item.status = "cancelled"
            if prev_status == 'downloading':
                 # If it was downloading, we need to defer the process_queue call 
                 # until the exception handler catches it, OR we call it here but 
                 # the count checks active status.
                 pass
            self._process_queue()

    def remove_item(self, item_id: str):
        if item_id in self.queue:
            # If active, cancel first
            if self.queue[item_id].status == 'downloading':
                self.cancel_download(item_id)
            del self.queue[item_id]

    def _process_queue(self):
        # Fire and forget wrapper for async starter
        # logic: find pending items, if active < max, start them
        # We need to run this on the event loop
        try:
             loop = asyncio.get_event_loop()
             if loop.is_running():
                 loop.create_task(self._check_and_start())
        except:
             pass

    async def _check_and_start(self):
        while self.active_downloads < self.max_concurrent:
            # Find next pending
            pending = [i for i in self.queue.values() if i.status == 'pending']
            if not pending:
                break
            
            next_item = pending[0]
            # Start it
            asyncio.create_task(self.start_download(next_item.id))
            # brief yield to let status update to downloading
            await asyncio.sleep(0.1)

    async def start_download(self, item_id: str):
        if item_id not in self.queue:
            return

        item = self.queue[item_id]
        # Double check status to avoid race
        if item.status != 'pending': 
            return

        item.status = "downloading"
        
        # Define the hook
        def progress_hook(d):
            # Check the live queue for the authoritative status
            # Use safe lookup to avoid KeyError if removed
            current_item = self.queue.get(item_id)
            if not current_item or current_item.status == 'cancelled':
                print(f"Aborting download for {item_id} due to cancellation/removal.")
                raise DownloadError("Download cancelled by user")
            
            self.update_progress(item_id, d)

        # Dynamic Options based on extension and type
        ext = item.desired_ext.lower()
        d_type = item.download_type.lower()
        native_exts = ['mp4', 'mkv', 'webm']
        
        # Build format string
        # 'video' -> format_id + bestaudio/best (standard)
        # 'audio' -> if format_id is specifically an audio id, use it, else bestaudio
        if d_type == 'audio':
            # If we're coming from the audio tab, format_id is already the audio ID
            fmt_str = item.format_id if "audio" in item.format_id or item.format_id == 'bestaudio' else 'bestaudio/best'
        else: # 'video' or 'both' (though frontend splits both into video and audio)
            fmt_str = item.format_id + "+bestaudio/best" if "audio" not in item.format_id and item.format_id != 'best' else item.format_id

        ydl_opts = {
            'format': fmt_str,
            'progress_hooks': [progress_hook],
            'outtmpl': 'downloads/%(title)s.%(ext)s',
            'quiet': True,
            'no_warnings': True,
        }

        if d_type == 'audio':
            ydl_opts['postprocessors'] = [{
                'key': 'FFmpegExtractAudio',
                'preferredcodec': 'mp3' if ext == 'mp4' else ext,
                'preferredquality': '192',
            }]
        elif ext in native_exts:
            ydl_opts['merge_output_format'] = ext
        else:
            # For non-native formats (mov, avi, wmv), download as best then convert
            intermediate = 'mp4' if ext != 'webm' else 'webm'
            ydl_opts['merge_output_format'] = intermediate
            ydl_opts['postprocessors'] = [{
                'key': 'FFmpegVideoConvertor',
                'preferedformat': ext,
            }]
        
        os.makedirs('downloads', exist_ok=True)

        try:
            loop = asyncio.get_event_loop()
            await loop.run_in_executor(None, lambda: self._download_sync(ydl_opts, item.url))
            
            # Post-download check: ensure we didn't cancel during the process
            if item.status != 'cancelled':
                item.status = 'completed'
        except Exception as e:
            if "cancelled" in str(e).lower():
                item.status = 'cancelled'
                print(f"Download {item_id} cancelled by user.")
                self.cleanup_file(item.filename)
            else:
                item.status = 'error'
                item.error = str(e)
                print(f"Error downloading {item_id}: {e}")
        finally:
            # Always try to process next when one finishes/errors
            self._process_queue()

    def _download_sync(self, opts, url):
        with yt_dlp.YoutubeDL(opts) as ydl:
            ydl.download([url])

    def cleanup_file(self, filepath):
        if not filepath: return
        try:
            if os.path.exists(filepath + ".part"):
                os.remove(filepath + ".part")
            if os.path.exists(filepath):
                 os.remove(filepath)
        except:
            pass

queue_manager = QueueManager()
