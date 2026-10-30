# The BoshPlus paper worker, for a server that runs it continuously:  docker run --env-file worker.env <image> watch
# worker.env holds SUPABASE_URL and SUPABASE_SECRET_KEY (the secret key: never in the app, never in git).
FROM python:3.13-slim
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng tesseract-ocr-fra \
      texlive-xetex texlive-latex-recommended texlive-fonts-recommended fonts-texgyre lmodern \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --only-binary=:all: -r requirements.txt
COPY paperworker paperworker
COPY latex latex
COPY assets assets
RUN useradd --create-home worker && mkdir -p /app/work && chown worker /app/work
USER worker
ENTRYPOINT ["python", "-m", "paperworker"]
CMD ["watch"]
