# The PDF service for hosting (Cloud Run, Fly.io, Render, a VPS...). It needs SUPABASE_URL, SUPABASE_SECRET_KEY and
# HND_SERVICE_SECRET in its environment; it does not need the Gemini key (no AI is used to make PDFs).
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY hndbank ./hndbank
ENV PORT=8790 PYTHONUNBUFFERED=1
EXPOSE 8790
USER nobody
CMD ["python", "-m", "hndbank", "serve"]
