FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    PORT=3456

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY main.py index.html styles.css home.js onboarding.js app.js engine.js avatars.js config.js manifest.webmanifest sw.js icon.svg icon-192.png icon-512.png ./
COPY backend ./backend

EXPOSE 3456

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-3456} --proxy-headers --forwarded-allow-ips='*'"]
