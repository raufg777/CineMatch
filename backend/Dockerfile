FROM python:3.11-slim

WORKDIR /app

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1

COPY backend/pyproject.toml ./
COPY backend/app ./app
COPY ml/pyproject.toml ./recommender/
COPY ml/cinematch_ml ./recommender/cinematch_ml
RUN pip install --no-cache-dir ./recommender .

CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload", "--reload-dir", "/app/app"]
