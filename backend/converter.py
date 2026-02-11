import ffmpeg
import os
import uuid
import re
import logging
import subprocess
import shutil

# Setup logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger('converter')
logger.setLevel(logging.DEBUG)
handler = logging.FileHandler('converter_debug.log')
handler.setFormatter(logging.Formatter('%(asctime)s - %(levelname)s - %(message)s'))
logger.addHandler(handler)

# Global dictionary to store task status
# Format: { task_id: { 'status': 'processing', 'progress': 0, 'message': '...', 'output_path': None } }
conversion_tasks = {}

TEMP_DIR = "temp_uploads"
OUTPUT_DIR = "converted_videos"
os.makedirs(TEMP_DIR, exist_ok=True)
os.makedirs(OUTPUT_DIR, exist_ok=True)

def get_video_duration(file_path):
    try:
        logger.info(f"Probing file: {file_path}")
        probe = ffmpeg.probe(file_path)
        duration = float(probe['format']['duration'])
        logger.info(f"Duration found: {duration}")
        return duration
    except Exception as e:
        logger.error(f"Error probing duration: {e}")
        return None

def parse_time_str(time_str):
    """Parses HH:MM:SS.ms string to seconds"""
    try:
        h, m, s = time_str.split(':')
        return float(h) * 3600 + float(m) * 60 + float(s)
    except Exception as e:
        logger.error(f"Failed to parse time string '{time_str}': {e}")
        return 0

def check_gpu():
    """Checks if NVIDIA GPU encoding (h264_nvenc) is available."""
    try:
        # Run ffmpeg -encoders and grep for h264_nvenc
        result = subprocess.run(['ffmpeg', '-encoders'], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        if 'h264_nvenc' in result.stdout:
            logger.info("NVIDIA GPU detected (h264_nvenc available).")
            return True
        logger.info("No NVIDIA GPU detected given current ffmpeg build.")
        return False
    except Exception as e:
        logger.error(f"Error checking GPU: {e}")
        return False

def convert_video(task_id: str, file_path: str, output_format: str = 'mp4'):
    """
    Converts a video file to the specified format using ffmpeg with progress tracking.
    Synchronous implementation to run in background thread.
    """
    try:
        logger.info(f"Starting conversion task {task_id} for {file_path}")
        conversion_tasks[task_id] = {'status': 'processing', 'progress': 0, 'message': 'Starting conversion...', 'output_path': None}
        
        filename = os.path.basename(file_path)
        name, _ = os.path.splitext(filename)
        output_filename = f"{name}.{output_format}" 
        output_path = os.path.join(OUTPUT_DIR, output_filename)
        
        # Ensure unique name if exists
        counter = 1
        while os.path.exists(output_path):
            output_filename = f"{name}_{counter}.{output_format}"
            output_path = os.path.join(OUTPUT_DIR, output_filename)
            counter += 1

        conversion_tasks[task_id]['message'] = 'Analyzing video...'
        duration = get_video_duration(file_path)
        
        if duration is None:
             logger.warning("Duration could not be determined.")
             conversion_tasks[task_id]['message'] = 'Converting (Unknown duration)...'
        else:
             logger.info(f"Total duration: {duration}s")
             conversion_tasks[task_id]['message'] = 'Converting...'

        logger.info(f"Converting to {output_path}")

        # Check for GPU
        use_gpu = check_gpu()
        
        # Define conversion function to avoid code duplication
        def run_ffmpeg(use_gpu_mode):
            if use_gpu_mode:
                conversion_tasks[task_id]['message'] = 'Converting (GPU Accelerated)...'
                # High Speed Sweet Spot: p1 (Fastest) and cq 33 (better quality balance)
                vcodec_args = ['-vcodec', 'h264_nvenc', '-preset', 'p1', '-rc', 'vbr', '-cq', '33', '-b:v', '0']
            else:
                conversion_tasks[task_id]['message'] = 'Converting (CPU Ultrafast)...'
                vcodec_args = ['-vcodec', 'libx264', '-preset', 'ultrafast', '-crf', '28']

            command = [
                'ffmpeg',
                '-i', file_path,
                *vcodec_args,
                '-acodec', 'aac',
                '-strict', 'experimental',
                '-progress', 'pipe:1',
                '-nostats',
                '-y',
                output_path
            ]
            
            with open(f"ffmpeg_{task_id}.log", "w") as log_file:
                return subprocess.run(
                    command,
                    stdout=log_file,
                    stderr=subprocess.STDOUT,
                    text=True
                )

        # Attempt conversion
        process = None
        if use_gpu:
            try:
                process = run_ffmpeg(True)
                if process.returncode != 0:
                    logger.warning("GPU conversion failed, cleaning up and falling back to CPU...")
                    if os.path.exists(output_path):
                        os.remove(output_path)
                    process = run_ffmpeg(False)
            except Exception as e:
                logger.error(f"GPU conversion crash: {e}")
                if os.path.exists(output_path):
                    os.remove(output_path)
                process = run_ffmpeg(False)
        else:
            process = run_ffmpeg(False)


        if process.returncode != 0:
            logger.error(f"FFmpeg failed with return code {process.returncode}")
            raise Exception(f"FFmpeg failed. Check ffmpeg_{task_id}.log for details.")

        file_size = os.path.getsize(output_path)
        logger.info(f"Conversion complete. File size: {file_size}")
        
        conversion_tasks[task_id] = {
            'status': 'completed', 
            'progress': 100, 
            'message': 'Conversion complete!', 
            'output_path': os.path.abspath(output_path),
            'file_size': file_size
        }
        
        return output_path

    except Exception as e:
        logger.error(f"Conversion exception: {str(e)}")
        conversion_tasks[task_id] = {'status': 'error', 'progress': 0, 'message': str(e), 'output_path': None}
        raise e
    finally:
        # Cleanup input file
        if os.path.exists(file_path):
            try:
                os.remove(file_path)
            except:
                pass
