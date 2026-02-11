from fastapi import FastAPI, BackgroundTasks, UploadFile, File, HTTPException
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
import uvicorn
import os
import shutil
import uuid

# Import our internal modules
from downloader import get_video_info
from queue_manager import queue_manager, DownloadItem
from converter import convert_video, TEMP_DIR

app = FastAPI()

# CORS configuration
origins = [
    "http://localhost:5173",  # Vite default port
    "http://127.0.0.1:5173",
    os.environ.get("FRONTEND_URL", "*"), # Allow specific frontend URL from environment
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins if os.environ.get("FRONTEND_URL") else ["*"],
    allow_credentials=True if os.environ.get("FRONTEND_URL") else False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Ensure required directories exist
os.makedirs("downloads", exist_ok=True)
os.makedirs("converted_videos", exist_ok=True)
os.makedirs("temp_uploads", exist_ok=True)

class AnalyzeRequest(BaseModel):
    url: str

class QueueRequest(BaseModel):
    url: str
    format_id: str
    title: str
    desired_ext: Optional[str] = "mp4"
    download_type: Optional[str] = "both" # both, video, audio

@app.get("/")
def read_root():
    return {"message": "YouTube Downloader API is running"}

@app.post("/api/analyze")
async def analyze_video(request: AnalyzeRequest):
    info = get_video_info(request.url)
    return info

@app.post("/api/queue")
async def add_to_queue(request: QueueRequest, background_tasks: BackgroundTasks):
    item_id = queue_manager.add_to_queue(request.url, request.format_id, request.title, request.desired_ext, request.download_type)
    # Manager handles concurrency now
    return {"id": item_id, "status": "queued"}

@app.post("/api/queue/{item_id}/cancel")
async def cancel_queue_item(item_id: str):
    queue_manager.cancel_download(item_id)
    return {"status": "cancelled"}

@app.delete("/api/queue/{item_id}")
async def remove_queue_item(item_id: str):
    queue_manager.remove_item(item_id)
    return {"status": "removed"}

@app.get("/api/queue")
async def get_queue():
    return queue_manager.get_queue()

@app.post("/api/convert")
def convert_video_endpoint(background_tasks: BackgroundTasks, file: UploadFile = File(...)):
    # Save uploaded file
    file_location = os.path.join(TEMP_DIR, file.filename)
    try:
        with open(file_location, "wb+") as file_object:
            shutil.copyfileobj(file.file, file_object)
    except Exception as e:
         raise HTTPException(status_code=500, detail=f"Failed to upload file: {str(e)}")

    task_id = uuid.uuid4().hex
    # Initialize task status
    from converter import conversion_tasks
    conversion_tasks[task_id] = {'status': 'queued', 'progress': 0, 'message': 'Queued for conversion...', 'output_path': None}

    # Start conversion in background
    background_tasks.add_task(convert_video, task_id, file_location)
    
    return {"task_id": task_id}


@app.get("/api/convert/{task_id}")
async def get_conversion_status(task_id: str):
    from converter import conversion_tasks
    if task_id not in conversion_tasks:
        raise HTTPException(status_code=404, detail="Task not found")
    return conversion_tasks[task_id]

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8000))
    # reload=False for production, reload=True for development
    is_dev = os.environ.get("ENV") == "development"
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=is_dev)
