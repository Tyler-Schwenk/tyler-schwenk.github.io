FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    curl \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements and install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# spotDL, for the music library's downloads (app/music_downloads.py). in its own venv since
# it needs an older fastapi. deno is for youtube's player code, which yt-dlp has to run.
# when downloads stop working, bump it (pi/docs/services/music-library.md)
RUN python -m venv /opt/spotdl && /opt/spotdl/bin/pip install --no-cache-dir spotdl==4.5.2 yt-dlp[default] deno

# Copy application code
COPY app/ ./app/

# Create data directory
RUN mkdir -p /app/data

# Expose port
EXPOSE 8000

# Run the application
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
