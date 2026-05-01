import os
import re
import json
import requests
import yt_dlp
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from youtube_transcript_api import YouTubeTranscriptApi
from dotenv import load_dotenv
from groq import Groq

# Load environment variables from root directory .env
load_dotenv(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), '.env'))

app = FastAPI()

# Initialize Groq Client
client = Groq(api_key=os.getenv("API_KEY"))

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class SummarizeRequest(BaseModel):
    url: str

def extract_video_id(url: str):
    regex = r"(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:[^\/\n\s]+\/\S+\/|(?:v|e(?:mbed)?)\/|\S*?[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})"
    match = re.search(regex, url)
    return match.group(1) if match else None

@app.get("/")
def home():
    return {"message": "YouTube Summarizer API is running"}

@app.post("/summarize")
async def summarize_video(request: SummarizeRequest):
    video_id = extract_video_id(request.url)
    if not video_id:
        raise HTTPException(status_code=400, detail="Invalid YouTube URL")
    
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))
    COOKIES_PATH = os.path.join(BASE_DIR, 'cookies.txt')

    try:
        import tempfile
        with tempfile.TemporaryDirectory() as tmp_dir:
            ydl_opts = {
                'skip_download': True,
                'writesubtitles': True,
                'writeautomaticsub': True,
                'subtitleslangs': ['en', 'en-US', 'en-GB', 'en.*'],
                'quiet': True,
                'cookiefile': COOKIES_PATH if os.path.exists(COOKIES_PATH) else None,
                'no_warnings': True,
                'outtmpl': os.path.join(tmp_dir, '%(id)s.%(ext)s'),
                'ignoreerrors': True,
            }
            
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(request.url, download=True)
                if info is None:
                    raise Exception("Could not fetch video metadata.")

                # Metadata extraction
                title = info.get('title', 'Unknown Title')
                thumb = info.get('thumbnail', '')
                channel = info.get('uploader', 'Unknown Channel')
                views = info.get('view_count', 0)
                video_id_res = info.get('id', video_id)
                
                # Transcript extraction
                sub_file = None
                for ext in ['.json3', '.vtt', '.srt']:
                    for f in os.listdir(tmp_dir):
                        if f.startswith(video_id_res) and f.endswith(ext):
                            sub_file = os.path.join(tmp_dir, f)
                            break
                    if sub_file: break
                
                segments = []
                if sub_file:
                    with open(sub_file, 'r', encoding='utf-8') as f:
                        content = f.read()
                    if sub_file.endswith('.json3'):
                        sub_data = json.loads(content)
                        for event in sub_data.get('events', []):
                            if 'segs' in event and 'tStartMs' in event:
                                text = "".join([s.get('utf8', '') for s in event['segs']])
                                if text.strip():
                                    segments.append({'time': event['tStartMs'] / 1000, 'text': text.strip()})
                    else:
                        current_ts = 0
                        for line in content.split('\n'):
                            line = line.strip()
                            if '-->' in line:
                                try:
                                    ts_part = line.split('-->')[0].strip()
                                    parts = ts_part.replace(',', '.').split(':')
                                    if len(parts) == 3:
                                        current_ts = int(parts[0]) * 3600 + int(parts[1]) * 60 + float(parts[2])
                                    elif len(parts) == 2:
                                        current_ts = int(parts[0]) * 60 + float(parts[1])
                                except: continue
                            elif line and not line.isdigit() and not line.startswith(('WEBVTT', 'Kind:', 'Language:', 'Style:')):
                                clean_text = re.sub(r'<[^>]+>|\w+:\S+', '', line).strip()
                                if clean_text:
                                    segments.append({'time': current_ts, 'text': clean_text})
                else:
                    try:
                        transcript = YouTubeTranscriptApi.get_transcript(video_id_res)
                        for entry in transcript:
                            segments.append({'time': entry['start'], 'text': entry['text']})
                    except Exception as yt_err:
                        raise Exception(f"Failed to find transcript. | {str(yt_err)}")

                if not segments:
                    raise Exception("No transcript data could be extracted.")

                # Create raw points summary (High-Precision 30s Chunks)
                all_text = " ".join([s['text'] for s in segments])
                summary_points = []
                for i in range(0, len(segments), 12):
                    chunk = segments[i:i+12]
                    m, s = divmod(int(chunk[0]['time']), 60)
                    summary_points.append(f"• **[{m:02d}:{s:02d}]** {' '.join([seg['text'] for seg in chunk[:10]])}...")

                summary_text = "\n\n".join(summary_points)

                # --- GROQ AI INTELLIGENCE ---
                try:
                    prompt = f"""
                    Analyze the following YouTube transcript and generate a structured strategic report.
                    Video Title: {title}
                    Transcript: {all_text[:12000]}
                    
                    Respond ONLY in the following JSON format:
                    {{
                        "overview": "A clever 2-3 sentence strategic summary of the video's core mission.",
                        "pillars": [
                            {{"title": "Pillar Name", "content": "1-2 sentences of deep insight"}},
                            {{"title": "Pillar Name", "content": "1-2 sentences of deep insight"}},
                            {{"title": "Pillar Name", "content": "1-2 sentences of deep insight"}}
                        ],
                        "verdict": "A powerful 2-sentence closing argument and final takeaway."
                    }}
                    """
                    
                    chat_completion = client.chat.completions.create(
                        messages=[{"role": "user", "content": prompt}],
                        model="llama-3.1-8b-instant",
                        response_format={"type": "json_object"}
                    )
                    
                    intel_report = json.loads(chat_completion.choices[0].message.content)
                    intel_report["complexity"] = "Genius Grade"
                    intel_report["reading_time"] = f"{max(1, int(len(all_text.split()) / 200))} min"

                except Exception as llm_err:
                    print(f"Groq API Error: {llm_err}")
                    # Fallback narrative
                    intel_report = {
                        "overview": f"A strategic summary of '{title[:50]}'.",
                        "pillars": [
                            {"title": "Information Core", "content": "The transcript contains dense information regarding the subject matter."},
                            {"title": "Strategic Content", "content": "Key details were extracted but AI synthesis was unavailable."}
                        ],
                        "verdict": "Check the timestamped notes for full context.",
                        "complexity": "Rule-Based Fallback",
                        "reading_time": "3 min"
                    }

        return {
            "video_id": video_id,
            "title": title,
            "thumbnail": thumb,
            "channel": channel,
            "views": views,
            "summary": summary_text,
            "full_transcript_length": len(all_text),
            "intel_report": intel_report
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Transcript Error: {str(e)}")