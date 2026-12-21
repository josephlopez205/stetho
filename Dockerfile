# Stetho: the website and the label-QA API in one container.
# Stage 1 builds the Next.js site as static files; stage 2 is the Python server that serves
# them at "/" and the models at /api/*.
#
#   python -m scripts.export_models          once, to create serve_models/
#   docker build -t stetho .
#   docker run --rm -p 8000:80 stetho        then open http://127.0.0.1:8000

FROM node:22-alpine AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build


FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    PORT=80
WORKDIR /app

COPY requirements-serve.txt .
RUN pip install --no-cache-dir -r requirements-serve.txt

COPY app/ app/
COPY serve_models/ serve_models/
COPY --from=web /web/out web/out

EXPOSE 80
CMD ["python", "-m", "app.serve"]
